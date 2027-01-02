// 5 dic (9w-12k2) · La fila de «Tus Mandaos» y el seguimiento dicen lo que de verdad pasó con el dinero. Con los archivos REALES (mandao-cliente.ts,
// mandao-vista.ts, mandao-vuelta.ts, mandao-barrido.ts…) en UNA transacción que se deshace al final (pruebas/lib/envios-prueba.cjs); Stripe de mentira.
//   1. La fila: la cifra si se cobró algo; «Reembolsado» (nunca «$0.00») si todo se devolvió; «En curso» si sigue esperando a la otra persona o programado;
//      «Sin cobro» solo si de verdad no se cobró nada y el Mandao terminó.
//   2. Nadie lo tomó con ida y vuelta: mientras la vuelta sigue retenida (hasta 2 min) el seguimiento dice «Estamos soltando» (no «se soltó»); ya soltada,
//      el texto de siempre (vueltaRetenida y vistaSeg: lo decide el servidor, la pantalla solo lo muestra).
require('../lib/entorno.cjs');
const { preparar } = require('../lib/envios-prueba.cjs');
const { montarMandao } = require('../lib/mandao-prueba.cjs');
const { cargar } = require('../lib/ts-servidor.cjs');

let fallas = 0, checks = 0;
const ok = (c, m) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}`); } };
const t0 = Date.now();
const msg = (r) => (r && !r.ok ? r.msg.es : 'ok');

(async () => {
  let X = null;
  try {
    X = await preparar();
    const { v1, suelta, falla, atrasar, pide, P, D, asignar, indep, uIndep, punto } = X;
    const K = await montarMandao(X);
    const { M, MB, E, H, PAGOS, AVISOS, ALERTAS, CERRADAS, casa, contacto, base, pedir, legs, op } = K;
    const V = cargar('apps/web/lib/mandao-vista.ts', { './dinero-comun': cargar('apps/web/lib/dinero-comun.ts'), './zona': cargar('apps/web/lib/zona.ts', { './periodo-pro': cargar('apps/web/lib/periodo-pro.ts') }) });
    const VU = cargar('apps/web/lib/mandao-vuelta.ts', { './db': X.B });
    const dir = await casa(pide);
    const cfg = (k, v) => suelta(`insert into platform_config (key, value) values ($1, $2::jsonb) on conflict (key) do update set value = excluded.value`, [k, JSON.stringify(v)]);
    const estadoDe = async (leg) => (await v1(`select status from delivery_legs where id = $1::bigint`, [leg])).status;
    const vivos = async (leg) => (await suelta(`select id::text, idem_key as k, kind, status, failure_code as fc, pi from leg_charges where leg_id = $1::bigint and status in ('pending', 'held') order by leg_charges.id`, [leg])).rows;
    const cobro = async (id) => v1(`select status, failure_code as fc, pi from leg_charges where id = $1::bigint`, [id]);
    const seg = (numero) => M.seguimientoMandao(pide, numero);
    const nadie = async (leg) => {
      await atrasar(`update delivery_searches set started_at = now() - interval '1 hour', deadline_at = now() - interval '1 second' where leg_id = $1::bigint and ended_at is null`, [leg]);
      await D.barrerDespacho();
      return estadoDe(leg);
    };
    // La ida lleva más de 2 minutos en «nadie lo tomó» (el tiempo no corre dentro de la transacción).
    const quieta = (leg) => atrasar(`update delivery_legs set status_at = now() - interval '3 minutes' where id = $1::bigint`, [leg]);
    const pedido = async (nombre, o = {}) => {
      const c = await contacto(pide, nombre);
      const { r } = await pedir(pide, base(pide, c, dir, o));
      if (!r.ok) throw new Error(`pedir (${nombre}): ${r.msg.es}`);
      const L = await legs(r.numero);
      return { numero: r.numero, leg: L[0].id, dos: L[1]?.id ?? null, op: await op(r.numero), r };
    };
    const precioQ = async (leg) => (await v1(`select q.customer_price_cents as p from delivery_legs l join delivery_quotes q on q.id = l.quote_id where l.id = $1::bigint`, [leg])).p;
    const rechazo = { ok: false, codigo: 'card_declined', mensaje: { es: 'Tu banco rechazó la tarjeta.', en: 'Your bank declined the card.' } };
    const soltados = () => PAGOS.filter((p) => p.que === 'soltar').length;
    const retenidos = () => PAGOS.filter((p) => p.que === 'retener');
    // La verificación del banco de un cobro (payment_actions, como la deja la pasarela al pedir confirmar), viva o vencida hace 5 minutos.
    let nV = 0;
    const verificacion = async (cobroId, vencida) => {
      const c = await v1(`select pi, amount_cents as monto from leg_charges where id = $1::bigint`, [cobroId]);
      await suelta(`insert into payment_actions (pi, base_idem, idem, user_id, city_id, kind, amount_cents, expires_at)
        values ($1, $2, $3, $4::uuid, 'hzl', 'en_sesion', $5, now() + ($6 || ' minutes')::interval)
        on conflict (pi) do update set expires_at = excluded.expires_at`, [c.pi, `tramo-${cobroId}`, `tramo-${cobroId}-p${++nV}`, pide, c.monto, vencida ? '-5' : '10']);
    };
    const pide3ds = (filtro) => async (o) => (filtro(o) ? { ok: true, estado: 'accion', pi: `pi_3ds_${o.idem}` } : null);
    const ventana = (horas, largo = 2) => { const d = new Date(Date.now() + horas * 3600_000); return { desde: d.toISOString(), hasta: new Date(d.getTime() + largo * 3600_000).toISOString() }; };


    console.log('\n1. La fila dice lo que pasó');
    const fila = (e, c) => V.cobroFila(e, c);
    ok(fila('entregado', 1250).k === 'monto' && fila('entregado', 1250).es === '$12.50' && fila('entregado', 1250).en === '$12.50', 'con cobro: la cifra');
    ok(fila('cancelado', 0).k === 'reembolsado' && fila('cancelado', 0).es === 'Reembolsado' && fila('cancelado', 0).en === 'Refunded', 'todo devuelto: «Reembolsado» / «Refunded», no «$0.00»');
    ok(['entregado', 'devuelto', 'cancelado', 'sin_repartidor'].every((e) => fila(e, null).k === 'sin_cobro' && fila(e, null).es === 'Sin cobro' && fila(e, null).en === 'No charge'), 'terminado sin nada cobrado: «Sin cobro» / «No charge»');
    ok(['esperando', 'programado', 'buscando', 'va_a_recoger', 'recogiendo', 'en_camino', 'volviendo'].every((e) => fila(e, null).k === 'en_curso' && fila(e, null).es === 'En curso' && fila(e, null).en === 'In progress'),
      'en curso sin nada retenido todavía: «En curso» / «In progress», nunca «Sin cobro»');
    ok([0, null, 100, 5000].every((c) => ['entregado', 'cancelado', 'esperando'].every((e) => fila(e, c).es !== '$0.00' && fila(e, c).en !== '$0.00')), 'ningún caso dice «$0.00»');
    // De la base: un Mandao esperando a la otra persona, y otro con todo devuelto.
    const h = await pedido('Hugo Espera', { direccion: 'laPone' });
    const r = await pedido('Rosa Devuelta');
    await punto(uIndep, P.sur); const asr = await asignar(r.leg, indep); ok(asr.ok, `un repartidor lo tomó (${msg(asr)})`);
    await suelta(`update leg_charges set status = 'captured', driver_user = $2::uuid where leg_id = $1::bigint and status = 'held'`, [r.leg, uIndep]);
    await suelta(`update leg_charges set status = 'refunded', refunded_cents = amount_cents where leg_id = $1::bigint and status = 'captured'`, [r.leg]);
    const T = await M.tusMandaos(pide), todas = [...T.enCurso, ...T.anteriores];
    const fH = todas.find((x) => x.numero === h.numero), fR = todas.find((x) => x.numero === r.numero);
    ok(fH && fH.estado === 'esperando' && fH.totalCents === null && V.vistaFila(fH).cobro.k === 'en_curso', `esperando a la otra persona: «En curso» (estado ${fH?.estado}, total ${fH?.totalCents})`);
    ok(fR && fR.totalCents === 0 && V.vistaFila(fR).cobro.k === 'reembolsado', `todo devuelto: «Reembolsado» (total ${fR?.totalCents})`);
    const z = await pedido('Zoe Nadie');
    await nadie(z.leg);
    const fZ = (await M.tusMandaos(pide)).enCurso.find((x) => x.numero === z.numero);
    ok(fZ && fZ.estado === 'sin_repartidor' && V.vistaFila(fZ).cobro.k === 'sin_cobro', 'nadie lo tomó y se soltó todo: «Sin cobro»');

    console.log('\n2. Nadie lo tomó con ida y vuelta: «Estamos soltando» mientras la vuelta sigue retenida');
    const a = await pedido('Ana Vuelta', { vuelta: true });
    ok(await nadie(a.leg) === 'no_driver' && (await vivos(a.dos)).length === 1, 'nadie tomó la ida; la vuelta sigue retenida');
    const sA = await seg(a.numero), vA = { mandao: [], llamar: false, soltando: await VU.vueltaRetenida(pide, a.numero) };
    ok(sA.estado === 'sin_repartidor' && sA.vuelta && sA.retenido === false && vA.soltando === 'soltando', `el servidor dice «soltando» (retenido de la ida ${sA.retenido}, vuelta retenida ${vA.soltando})`);
    ok(V.vistaSeg(sA, null, { ...vA, soltando: vA.soltando === 'soltando' }).soltando === true && V.vistaSeg(sA, null, { mandao: [], llamar: false }).soltando === false, 'la vista lo pasa a la pantalla (y sin dato, no)');
    ok(await VU.vueltaRetenida(uIndep, a.numero) === null && await VU.vueltaRetenida(pide, 'MD-1; drop') === null, 'solo de quien pide, y con el número bien formado');
    await quieta(a.leg); await MB.barrerMandao();
    ok((await vivos(a.dos)).length === 0 && await VU.vueltaRetenida(pide, a.numero) === null, 'pasados 2 minutos el barrido la suelta: ya no hay nada retenido (el texto de siempre)');
    const sA2 = await seg(a.numero);
    ok(V.vistaSeg(sA2, null, { mandao: [], llamar: false, soltando: (await VU.vueltaRetenida(pide, a.numero)) === 'soltando' }).soltando === false, 'ya soltada: «soltando» es falso');
    // Sin vuelta: la ida se soltó y no hay nada que esperar.
    const s0 = await pedido('Sara Sola'); await nadie(s0.leg);
    ok(await VU.vueltaRetenida(pide, s0.numero) === null, 'sin vuelta: nada que soltar');
    // Revisión Opus: si soltar la vuelta falla (soltar:dejada), el barrido no la reintenta: «trabada», nunca «en unos minutos» para siempre.
    const t = await pedido('Tito Trabado', { vuelta: true }); await nadie(t.leg);
    await suelta(`update leg_charges set failure_code = 'soltar:dejada' where leg_id = $1::bigint and status in ('held', 'pending')`, [t.dos]);
    ok(await VU.vueltaRetenida(pide, t.numero) === 'trabada', 'la vuelta que el barrido ya no suelta: «trabada» (el equipo lo revisa)');
    await quieta(t.leg); await MB.barrerMandao();
    ok(await VU.vueltaRetenida(pide, t.numero) === 'trabada', 'y el barrido no la cambia a «soltando»');
  } catch (e) {
    fallas++; console.log(`  ✗ la prueba se cayó: ${e && e.stack ? e.stack.split('\n').slice(0, 4).join(' | ') : e}`);
  } finally {
    if (X) await X.cerrar();
  }
  console.log(`\n${checks - fallas}/${checks} comprobaciones · ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  process.exit(fallas ? 1 : 0);
})();
