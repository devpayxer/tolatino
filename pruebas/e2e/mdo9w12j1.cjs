// 5 dic (9w-12j1) · El dinero y las salidas del Mandao de quien lo pide. De punta a punta con los archivos REALES (apps/web/lib/mandao-cliente.ts,
// mandao-barrido.ts, mandao-vista.ts, mandao-avisos.ts, reparto-envios.ts, repartidor-dinero.ts; pruebas/lib/mandao-prueba.cjs) en UNA transacción que se
// deshace al final (pruebas/lib/envios-prueba.cjs). Stripe, la ruta y el proveedor de SMS son de mentira (mandao-prueba.cjs); el despacho es el real (X.D).
//   1. Ida y vuelta con la ida en «nadie lo tomó»: la vuelta suelta lo retenido (a los 2 minutos, el barrido) y «Intentar de nuevo» / «Programarlo» la
//      vuelven a retener (antes que la ida, con su precio en el botón); el intento que no pasa la suelta ya; el banco que pide verificar la vuelta.
//   2. La verificación del banco que nadie terminó: «Programarlo», al pedir, «Intentar de nuevo», la propina y la dirección que pone la otra persona.
//   3. El largo de la ventana al programar otra vez (la app y la base, con su tope de Configuración).
//   4. El SMS del link dice lo que de verdad pasó (falló, en camino, le llegó).
//   5. «Tus Mandaos»: «Sin cobro» en vez de «$0».
//   6. «Cancelar» dice lo cobrado de verdad (el repartidor se aleja entre las dos lecturas: sale gratis y lo dice).
//   7. Lo retenido 6 días alerta antes de vencer (y se cierra sola); el cobro que nunca llegó a Stripe va a la consulta a las 24 horas.
// Uso: DATABASE_URL=… node pruebas/e2e/mdo9w12j1.cjs   (por defecto lee la de $PRUEBAS_SECRETOS, como las demás pruebas)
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
    const dir = await casa(pide);
    // 9w-12l1 (B-1) · Cada Mandao manda SU link por SMS (antes solo con «la pone la otra persona»): esta prueba pide varios Mandaos a las mismas personas
    // en el día y no prueba los topes de SMS (son de mdo9w12h2 y mdo9w12l1): se suben a su máximo de Configuración.
    await X.suelta(`insert into platform_config (key, value) values ('mandao_sms_persona_dia', '50'::jsonb), ('mandao_sms_destino_dia', '10'::jsonb), ('mandao_sms_destino_semana', '30'::jsonb)
      on conflict (key) do update set value = excluded.value`);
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

    console.log('\n1. Ida y vuelta con la ida en «nadie lo tomó»');
    const a = await pedido('Ana Vuelta', { vuelta: true, propinaCents: 200 });
    const p1 = await precioQ(a.leg), p2 = await precioQ(a.dos);
    const v0 = await vivos(a.dos);
    ok(!!a.dos && await estadoDe(a.dos) === 'scheduled' && v0.length === 1 && v0[0].status === 'held', 'pedido con vuelta: la vuelta (tramo 2) programada y retenida');
    ok(await nadie(a.leg) === 'no_driver' && (await vivos(a.leg)).length === 0 && (await vivos(a.dos)).length === 1, 'nadie tomó la ida: lo de la ida se soltó y la vuelta sigue retenida');
    await MB.barrerMandao();
    const sA0 = await seg(a.numero);
    ok((await vivos(a.dos)).length === 1 && sA0.sinRepartidor && sA0.sinRepartidor.precioCents === p1 + 200,
      `los primeros 2 minutos la vuelta sigue retenida (tiempo para intentar de nuevo): el botón dice ${sA0.sinRepartidor?.precioCents} (ida + propina)`);
    await quieta(a.leg);
    const s0 = soltados();
    await MB.barrerMandao();
    const vA = await cobro(v0[0].id);
    ok(vA.status === 'released' && soltados() === s0 + 1 && (await vivos(a.dos)).length === 0 && await estadoDe(a.dos) === 'scheduled',
      `pasados 2 minutos el barrido suelta la vuelta (antes: retenida ~7 días) y la vuelta sigue programada (${vA.status}, ${vA.fc})`);
    await MB.barrerMandao();
    ok(soltados() === s0 + 1, 'otra vuelta del barrido no suelta nada más');
    const sA = await seg(a.numero), precioA = p1 + 200 + p2;
    ok(sA.sinRepartidor && sA.sinRepartidor.precioCents === precioA, `«Intentar de nuevo · ${sA.sinRepartidor?.precioCents}»: ida + propina + vuelta (lo que se vuelve a retener)`);
    // La cotización de la vuelta ya venció (con la misma tarifa): se retiene igual, con la llave de «otra vez».
    await atrasar(`update delivery_quotes set expires_at = now() - interval '1 hour' where id in (select quote_id from delivery_legs where operation_id = $1::bigint)`, [a.op]);
    const r0 = await M.reintentarMandao(pide, a.numero, p1 + 200);
    ok(!r0.ok && r0.precioCents === precioA && await estadoDe(a.leg) === 'no_driver', `con el precio de antes (sin la vuelta) no se mueve ni se cobra nada: «${msg(r0)}»`);
    const nR = retenidos().length;
    const r1 = await M.reintentarMandao(pide, a.numero, precioA);
    const R1 = retenidos().slice(nR), vA1 = await vivos(a.dos), iA1 = await vivos(a.leg);
    ok(r1.ok && ['searching', 'offered'].includes(await estadoDe(a.leg)) && vA1.length === 1 && vA1[0].status === 'held' && /^tramo:mdo-otra:[0-9a-f-]{36}:v:0$/.test(vA1[0].k)
      && iA1.length === 2 && iA1.every((c) => c.status === 'held'), `«Intentar de nuevo»: la ida busca, y se retuvieron otra vez la vuelta (${vA1[0]?.k.slice(-4)}), la ida y la propina`);
    ok(R1.length === 3 && R1[0].meta.leg === a.dos && R1[1].meta.leg === a.leg, 'la vuelta se retiene ANTES que la ida (mientras el banco la verifica, la ida no se ofrece)');
    await MB.barrerMandao();
    ok((await vivos(a.dos)).length === 1 && (await vivos(a.dos))[0].status === 'held', 'con la ida otra vez buscando, el barrido no toca la vuelta');
    // Otra vez nadie: la vuelta de ESE intento también se suelta; el siguiente intento lleva otra llave.
    ok(await nadie(a.leg) === 'no_driver', 'otra vez nadie tomó la ida');
    await quieta(a.leg); await MB.barrerMandao();
    ok((await vivos(a.dos)).length === 0 && (await cobro(vA1[0].id)).status === 'released', 'la vuelta del intento anterior también se suelta');
    // El intento que no pasa (el banco rechaza la ida con la vuelta ya retenida): la vuelta se suelta en el acto (no a los 2 minutos).
    H.alRetener = async (o) => (o.meta.leg === a.leg && o.meta.kind === 'leg' ? rechazo : null);
    const s1 = soltados();
    const r2 = await M.reintentarMandao(pide, a.numero, precioA);
    H.alRetener = null;
    ok(!r2.ok && /No se te cobró nada/.test(msg(r2)) && await estadoDe(a.leg) === 'no_driver' && (await vivos(a.dos)).length === 0 && (await vivos(a.leg)).length === 0 && soltados() === s1 + 1,
      `el banco rechaza la ida: vuelve a «nadie lo tomó» y la vuelta recién retenida se suelta ya: «${msg(r2)}»`);
    // El banco pide verificar la vuelta: la ida busca SIN dinero (no se ofrece); confirmada, el siguiente toque sigue con la misma llave.
    H.alRetener = pide3ds((o) => o.meta.leg === a.dos);
    const r3 = await M.reintentarMandao(pide, a.numero, precioA);
    H.alRetener = null;
    const vA3 = await vivos(a.dos);
    ok(r3.ok && await estadoDe(a.leg) === 'searching' && (await vivos(a.leg)).length === 0 && vA3.length === 1 && vA3[0].status === 'pending' && !!vA3[0].pi,
      'el banco pide verificar la vuelta: queda pendiente con su intento y la ida espera sin dinero');
    ok(!(await v1(`select count(*)::int as n from delivery_offers where leg_id = $1::bigint and status = 'open'`, [a.leg])).n, 'sin dinero retenido, ninguna oferta abierta');
    H.alRetener = async (o) => (o.meta.leg === a.dos ? { ok: true, estado: 'retenido', pi: vA3[0].pi } : null);
    const r3b = await M.reintentarMandao(pide, a.numero, precioA);
    H.alRetener = null;
    const vA3b = await vivos(a.dos);
    ok(r3b.ok && vA3b.length === 1 && vA3b[0].status === 'held' && vA3b[0].k === vA3[0].k && (await vivos(a.leg)).every((c) => c.status === 'held') && (await vivos(a.leg)).length === 2,
      'confirmada en la hoja: la misma llave retiene la vuelta (un solo cobro) y sigue con la ida y la propina');
    // «Programarlo» antes de los 2 minutos: la retención de la vuelta de al pedir se queda (no se cobra otra vez) y el precio es el de la ida.
    const b = await pedido('Beto Programa', { vuelta: true });
    const vB = (await vivos(b.dos))[0];
    await nadie(b.leg);
    const sB = await seg(b.numero), pB = await precioQ(b.leg);
    ok(sB.sinRepartidor && sB.sinRepartidor.precioCents === pB, `con la vuelta todavía retenida, el botón dice solo la ida (${pB})`);
    const pr = await M.programarMandao(pide, b.numero, ventana(5), pB);
    const vB2 = await vivos(b.dos);
    ok(pr.ok && pr.estado === 'programado' && await estadoDe(b.leg) === 'scheduled' && vB2.length === 1 && vB2[0].id === vB.id && vB2[0].status === 'held' && (await vivos(b.leg)).length === 1,
      'programado: la ida retenida otra vez y la vuelta con su retención de al pedir (la misma)');
    await quieta(b.leg); await MB.barrerMandao();
    ok((await vivos(b.dos)).length === 1, 'con la ida programada, el barrido no suelta la vuelta');

    // Revisión de 9w-12j1 (regla 14) · La carrera con el barrido: la persona toca «Intentar de nuevo» con la vuelta todavía retenida (el botón dice solo la
    // ida) y, entre esa lectura y mover la ida, el barrido suelta la vuelta. Antes: la ida salía a buscar con la vuelta SIN dinero. Ahora no se mueve nada.
    const rc0 = await pedido('Rita Carrera', { vuelta: true });
    await nadie(rc0.leg);
    const pR = (await seg(rc0.numero)).sinRepartidor.precioCents, vR = (await vivos(rc0.dos))[0];
    const dbR = X.B.db, nRet = retenidos().length;
    let cruzado = 0;
    X.B.db = () => ({ query: async (q, p) => {
      const r = await dbR().query(q, p);
      if (!cruzado && /'guardada', exists/.test(q)) { cruzado = 1; X.B.db = dbR; await quieta(rc0.leg); cruzado += await M.soltarVueltaSinIda(rc0.op); }
      return r;
    } });
    let rr;
    try { rr = await M.reintentarMandao(pide, rc0.numero, pR); } finally { X.B.db = dbR; }
    ok(cruzado === 2 && !rr.ok && /vuelta cambió/.test(msg(rr)) && /return trip changed/.test(rr.msg.en) && await estadoDe(rc0.leg) === 'no_driver' && retenidos().length === nRet
      && (await cobro(vR.id)).status === 'released' && (await vivos(rc0.leg)).length === 0,
      `el barrido soltó la vuelta entre el precio y el toque: la ida NO sale a buscar y nada se retiene: «${msg(rr)}» (${await estadoDe(rc0.leg)}, ${retenidos().length - nRet} retenciones)`);
    const pR2 = (await seg(rc0.numero)).sinRepartidor.precioCents;
    const rr2 = await M.reintentarMandao(pide, rc0.numero, pR2);
    ok(pR2 > pR && rr2.ok && (await vivos(rc0.dos)).length === 1 && (await vivos(rc0.dos))[0].status === 'held' && (await vivos(rc0.leg)).every((c) => c.status === 'held') && (await vivos(rc0.leg)).length >= 1,
      `con el precio de ahora (${pR2}: con la vuelta) sí: la ida busca con la ida y la vuelta retenidas`);
    // Lo mismo con «Programarlo»: la vuelta se está soltando (marcada) cuando llega el toque.
    const rc1 = await pedido('Rosa Carrera', { vuelta: true });
    await nadie(rc1.leg);
    const pS = (await seg(rc1.numero)).sinRepartidor.precioCents, vS = (await vivos(rc1.dos))[0], nRet2 = retenidos().length;
    cruzado = 0;
    X.B.db = () => ({ query: async (q, p) => {
      const r = await dbR().query(q, p);
      if (!cruzado && /'guardada', exists/.test(q)) { cruzado = 1; X.B.db = dbR; await suelta(`update leg_charges set failure_code = 'soltar:0' where id = $1::bigint`, [vS.id]); }
      return r;
    } });
    let rs;
    try { rs = await M.programarMandao(pide, rc1.numero, ventana(5), pS); } finally { X.B.db = dbR; }
    ok(cruzado === 1 && !rs.ok && /vuelta cambió/.test(msg(rs)) && await estadoDe(rc1.leg) === 'no_driver' && retenidos().length === nRet2,
      `«Programarlo» con la vuelta marcada para soltar en medio: no se programa ni se retiene nada: «${msg(rs)}»`);

    console.log('\n2. La verificación del banco que nadie terminó');
    // «Programarlo» con la verificación abandonada: antes quedaba programado sin retención.
    const c = await pedido('Caro Verifica');
    await nadie(c.leg);
    H.alRetener = pide3ds(() => true);
    const rc = await M.programarMandao(pide, c.numero, ventana(6), await precioQ(c.leg));
    H.alRetener = null;
    const cC = (await vivos(c.leg))[0];
    ok(rc.ok && rc.estado === 'programado' && await estadoDe(c.leg) === 'scheduled' && cC?.status === 'pending' && !!cC.pi, 'el banco pide verificar al programar: programado con el cobro pendiente');
    await MB.barrerMandao();
    ok(await estadoDe(c.leg) === 'scheduled', 'sin verificación registrada, el barrido no toca nada');
    await verificacion(cC.id, false);
    await MB.barrerMandao();
    ok(await estadoDe(c.leg) === 'scheduled' && (await cobro(cC.id)).status === 'pending', 'con la verificación viva (la persona todavía puede confirmar), nada cambia');
    await verificacion(cC.id, true);
    const sC = soltados();
    await MB.barrerMandao();
    const avC = AVISOS.find((x) => x[1] === 'mandao_cancelado' && x[3]?.unaVez === `mdo-verif:${c.op}`);
    ok(await estadoDe(c.leg) === 'cancelled' && (await v1(`select status from operations where id = $1::bigint`, [c.op])).status === 'cancelled' && (await cobro(cC.id)).status === 'failed' && soltados() > sC,
      'vencida: el Mandao se cancela sin cargo y se suelta el intento (nunca queda programado sin retención)');
    ok(!!avC && /No se te cobró nada/.test(avC[2].cargo.es) && /not charged/.test(avC[2].cargo.en), `y se avisa: «${avC?.[2].cargo.es}»`);
    const nAv = AVISOS.length;
    await MB.barrerMandao();
    ok(AVISOS.length === nAv, 'otra vuelta del barrido no avisa otra vez');
    // Al pedir (programado) con la verificación abandonada.
    H.alRetener = pide3ds(() => true);
    const d = await pedido('Dora Pide', { cuando: 'later', ventana: ventana(30) });
    H.alRetener = null;
    const cD = (await vivos(d.leg))[0];
    ok(d.r.ok && await estadoDe(d.leg) === 'scheduled' && cD?.status === 'pending', 'al pedir, el banco pide verificar: el Mandao espera con el cobro pendiente');
    await verificacion(cD.id, true);
    await MB.barrerMandao();
    ok(await estadoDe(d.leg) === 'cancelled' && (await cobro(cD.id)).status === 'failed' && AVISOS.some((x) => x[3]?.unaVez === `mdo-verif:${d.op}`), 'vencida: se cancela sin cargo y se avisa');
    // «Intentar de nuevo» con la verificación abandonada: el tramo buscaba sin dinero (sin búsqueda que venza): vuelve a «nadie lo tomó».
    const e = await pedido('Eli Reintenta', { propinaCents: 300 });
    await nadie(e.leg);
    const pE = (await precioQ(e.leg)) + 300;
    H.alRetener = pide3ds((o) => o.meta.kind === 'leg');
    const re = await M.reintentarMandao(pide, e.numero, pE);
    H.alRetener = null;
    const cE = (await vivos(e.leg))[0];
    ok(re.ok && await estadoDe(e.leg) === 'searching' && cE?.status === 'pending', '«Intentar de nuevo»: el banco pide verificar, el tramo busca sin dinero');
    await verificacion(cE.id, true);
    await MB.barrerMandao();
    const sE = await seg(e.numero);
    ok(await estadoDe(e.leg) === 'no_driver' && (await cobro(cE.id)).status === 'failed' && (await vivos(e.leg)).length === 0 && sE.sinRepartidor && sE.sinRepartidor.precioCents === pE,
      'vencida: vuelve a «nadie lo tomó» sin nada retenido y se puede intentar otra vez');
    const re2 = await M.reintentarMandao(pide, e.numero, pE);
    ok(re2.ok && (await vivos(e.leg)).length === 2 && (await vivos(e.leg)).every((x) => x.status === 'held'), 'el siguiente intento retiene con su llave nueva');
    // Solo la propina: el viaje sigue con su dinero; la propina abandonada se suelta.
    ok(await nadie(e.leg) === 'no_driver', 'otra vez nadie');
    H.alRetener = pide3ds((o) => o.meta.kind === 'tip');
    await M.reintentarMandao(pide, e.numero, pE);
    H.alRetener = null;
    const tE = (await vivos(e.leg)).find((x) => x.kind === 'tip');
    await verificacion(tE.id, true);
    await MB.barrerMandao();
    const lE = await vivos(e.leg);
    ok((await cobro(tE.id)).status === 'failed' && lE.length === 1 && lE[0].kind === 'leg' && lE[0].status === 'held' && ['searching', 'offered'].includes(await estadoDe(e.leg)),
      'la propina abandonada se suelta y el viaje sigue con su retención');
    // La dirección que pone la otra persona (fuera de sesión): «verificar» cancela en el acto, sin cargo, y avisa.
    const f = await pedido('Fito Link', { direccion: 'laPone' });
    const tok = K.tokenDelSms(), dev = 'dispositivo-9w12j1-0001';
    const vl = await E.verLink(tok, dev);
    H.alRetener = pide3ds(() => true);
    const nPf = PAGOS.length;
    const al = await E.actuarLink(tok, dev, { lugar: X.lugar(P.oeste, '45 W Broad St') });
    H.alRetener = null;
    ok(vl.ok && al.ok && await estadoDe(f.leg) === 'cancelled' && (await vivos(f.leg)).length === 0 && AVISOS.some((x) => x[1] === 'mandao_cancelado' && x[3]?.unaVez === `mdo-verif:${f.op}`),
      `la otra persona pone su dirección y el banco pide verificar sin quien pidió en la app: se cancela sin cargo y se avisa (${vl.ok}/${al.ok}${al.ok ? '' : ' ' + JSON.stringify(al).slice(0, 120)}, ${await estadoDe(f.leg)}, ${(await vivos(f.leg)).length} vivos, ${PAGOS.length - nPf} a la pasarela)`);

    console.log('\n3. El largo de la ventana al programar otra vez');
    const g = await pedido('Gabi Ventana');
    await nadie(g.leg);
    const pG = await precioQ(g.leg);
    const rg = await M.programarMandao(pide, g.numero, ventana(5, 3), pG);
    ok(!rg.ok && /hasta 120 minutos/.test(msg(rg)) && await estadoDe(g.leg) === 'no_driver', `una ventana de 3 horas no se programa: «${msg(rg)}»`);
    const w3 = ventana(5, 3);
    const sqlG = await falla(`select mandao_programar($1::bigint, $2::uuid, $3::timestamptz, $4::timestamptz)`, [g.leg, pide, w3.desde, w3.hasta]);
    ok(/mandao: la ventana es de hasta 120 minutos/.test(sqlG ?? ''), `la base tampoco: «${sqlG}»`);
    await cfg('mandao_programar_ventana_max_min', 60);
    const rg2 = await M.programarMandao(pide, g.numero, ventana(5, 2), pG);
    ok(!rg2.ok && /hasta 60 minutos/.test(msg(rg2)), `con el tope de Configuración en 60, 2 horas tampoco: «${msg(rg2)}»`);
    // Revisión de 9w-12j1 · Lo que la hoja ofrece es lo que la base acepta: el largo sale del servidor (antes la hoja mandaba siempre 2 horas: ninguna pasaba).
    const sG = await seg(g.numero), vG = V.vistaSeg(sG, null, { mandao: [], llamar: false });
    const wG = V.ventanaISO('2027-01-15', 10, sG.sinRepartidor.ventanaMin), wG2 = V.ventanaISO('2027-03-14', 10, 90), wG0 = V.ventanaISO('2027-01-15', 10);
    ok(sG.sinRepartidor.ventanaMin === 60 && vG.otraVez.ventanaMin === 60 && await M.ventanaProgramarMin() === 60 && wG && new Date(wG.hasta) - new Date(wG.desde) === 3600_000 && wG.desde === '2027-01-15T15:00:00.000Z'
      && wG2 && new Date(wG2.hasta) - new Date(wG2.desde) === 5400_000 && wG0 && new Date(wG0.hasta) - new Date(wG0.desde) === 7200_000 && V.ventanaISO('2027-01-15', 10, 600) === null,
      `con el tope en 60, la hoja ofrece y manda ventanas de ${sG.sinRepartidor.ventanaMin} minutos (${wG?.desde} → ${wG?.hasta}); sin tope dicho, 2 horas`);
    const rg3 = await M.programarMandao(pide, g.numero, ventana(5, 1), pG);
    ok(rg3.ok && await estadoDe(g.leg) === 'scheduled', 'una hora, sí');
    await cfg('mandao_programar_ventana_max_min', 120);
    ok(await M.ventanaProgramarMin() === 120, 'con el tope de fábrica, 2 horas');
    const fueraLim = await falla(`insert into platform_config (key, value) values ('mandao_programar_ventana_max_min', '600'::jsonb) on conflict (key) do update set value = excluded.value`);
    const valeCfg = (await v1(`select cfg_int('mandao_programar_ventana_max_min') as v`)).v;
    ok(!!fueraLim || valeCfg <= 120, `el tope tiene sus límites (30–120): ${fueraLim ? 'la base no deja 600' : `cfg_int lo deja en ${valeCfg}`}`);
    await cfg('mandao_programar_ventana_max_min', 120);

    console.log('\n4. El SMS del link dice lo que de verdad pasó');
    await cfg('mandao_sms_destino_dia', 10); // cuatro links al mismo teléfono en el día (el tope de fábrica es 3)
    H.smsEstado = 'fallo';
    const h = await pedido('Hugo Sms', { cuando: 'counterpart' });
    const sH = await seg(h.numero), vH = V.vistaSeg(sH, null, { mandao: [], llamar: false });
    ok(h.r.linkNo && /no le llegó/.test(h.r.linkNo.es) && /didn't reach/.test(h.r.linkNo.en), `al pedir: el link existe pero el mensaje no le llegó: «${h.r.linkNo?.es}»`);
    ok(sH.link === 'vivo' && sH.linkSms === 'fallo' && sH.linkNo && /Reenviar link/.test(sH.linkNo.es) && vH.linkVivo && vH.linkSms === 'fallo' && vH.linkNo,
      'el seguimiento, con el link vivo y su SMS fallido, lo dice (antes: «Le llegó el link»)');
    const mh = await M.mandarLink(pide, h.numero);
    ok(!mh.ok && /no le llegó/.test(msg(mh)), `«Reenviar link» con el SMS que vuelve a fallar no dice «listo»: «${msg(mh)}»`);
    H.smsEstado = 'entregado';
    const mh2 = await M.mandarLink(pide, h.numero);
    const sH2 = await seg(h.numero), vH2 = V.vistaSeg(sH2, null, { mandao: [], llamar: false });
    ok(mh2.ok && sH2.linkSms === 'entregado' && sH2.linkNo === null && vH2.linkSms === 'entregado', 'le llegó: el seguimiento lo dice solo cuando el proveedor lo confirma');
    H.smsEstado = null;
    const mh3 = await M.mandarLink(pide, h.numero);
    ok(mh3.ok && (await seg(h.numero)).linkSms === 'en_camino', `en camino (el proveedor no ha confirmado): «Le mandamos el link», nunca «Le llegó» (${msg(mh3)})`);
    // Lo que se le pasó al proveedor (el de mentira lo guarda como el real, con su origen; el seguimiento lo lee de ahí).
    const oH = K.SMS.filter((x) => x.tpl === 'mandao_link' && x.origen?.kind === 'telefono' && x.origen?.id === `mandao:${h.op}`).length;
    ok(oH === 4, `cada SMS queda atado a su Mandao (${oH} de mandao:${h.op})`);

    console.log('\n5. «Tus Mandaos»: «Sin cobro», no «$0»');
    const T = await M.tusMandaos(pide);
    const todas = [...T.enCurso, ...T.anteriores];
    const fE = todas.find((x) => x.numero === e.numero), fC = todas.find((x) => x.numero === c.numero), fG = todas.find((x) => x.numero === g.numero);
    ok(fC && fC.totalCents === null && V.vistaFila(fC).cobro.k === 'sin_cobro', `cancelado sin cargo: «Sin cobro» (totalCents ${fC?.totalCents})`);
    ok(fG && fG.totalCents > 0 && /^\$\d/.test(V.vistaFila(fG).cobro.es), `con algo retenido: la cifra (${fG && V.vistaFila(fG).cobro.es})`);
    const z = await pedido('Zoe Nadie');
    await nadie(z.leg);
    const fZ = (await M.tusMandaos(pide)).enCurso.find((x) => x.numero === z.numero);
    ok(fZ && fZ.estado === 'sin_repartidor' && fZ.totalCents === null && V.vistaFila(fZ).cobro.k === 'sin_cobro', 'nadie lo tomó y lo retenido se soltó: «Sin cobro» (antes «$0.00»)');
    void fE;

    console.log('\n6. «Cancelar» dice lo cobrado de verdad');
    const j = await pedido('Juli Cancela');
    await punto(uIndep, P.sur);
    const aj = await asignar(j.leg, indep);
    await atrasar(`update delivery_legs set accepted_at = now() - interval '5 minutes' where id = $1::bigint`, [j.leg]);
    await punto(uIndep, P.norte);
    const tarifa = (await v1(`select r.cancel_cents as c from delivery_legs l join delivery_quotes q on q.id = l.quote_id join delivery_rates r on r.id = q.rate_id where l.id = $1::bigint`, [j.leg])).c;
    ok(aj.ok && (await seg(j.numero)).cancelar.cargoCents === tarifa && tarifa > 0, `el repartidor va hacia la recogida: cancelar cuesta ${tarifa} ¢`);
    // Entre la primera lectura (el cargo que vio) y la segunda (los tramos que cobran), el repartidor se aleja: la cancelación sale gratis.
    const dbReal = X.B.db;
    let metido = false;
    X.B.db = () => ({ query: async (q, p) => { if (!metido && /mandao_cancel_cobra\(l\.id\) > 0 order by l\.seq/.test(q)) { metido = true; await punto(uIndep, P.sur); } return dbReal().query(q, p); } });
    let cj;
    try { cj = await M.cancelarMandao(pide, j.numero, tarifa, X.randomUUID()); } finally { X.B.db = dbReal; }
    const nCj = (await v1(`select count(*)::int as n from leg_charges where leg_id = $1::bigint and kind = 'cancel'`, [j.leg])).n;
    ok(metido && cj.ok && cj.cargoCents === 0 && nCj === 0 && await estadoDe(j.leg) === 'cancelled',
      `el repartidor se alejó entre las dos lecturas: se canceló gratis y la respuesta lo dice (cargoCents ${cj?.cargoCents}; antes ${tarifa} sin cobro)`);
    // Control: con el cargo de verdad, la respuesta dice lo cobrado.
    const k = await pedido('Kike Cobra');
    await punto(uIndep, P.sur);
    await asignar(k.leg, indep);
    await atrasar(`update delivery_legs set accepted_at = now() - interval '5 minutes' where id = $1::bigint`, [k.leg]);
    await punto(uIndep, P.norte);
    const ck = await M.cancelarMandao(pide, k.numero, tarifa, X.randomUUID());
    const cK = await v1(`select coalesce(sum(amount_cents), 0)::int as s from leg_charges where leg_id = $1::bigint and kind = 'cancel' and status = 'captured'`, [k.leg]);
    ok(ck.ok && ck.cargoCents === tarifa && cK.s === tarifa, `con el cargo cobrado: la respuesta dice ${ck.cargoCents} y se cobró ${cK.s}`);

    console.log('\n7. Lo retenido que vence y el cobro que nunca llegó a Stripe');
    const hold = (await vivos(b.leg)).find((x) => x.status === 'held');
    await atrasar(`update leg_charges set held_at = now() - interval '6 days 1 hour' where id = $1::bigint`, [hold.id]);
    await MB.barrerMandao();
    const alV = ALERTAS.find((x) => x.kind === 'hold_stuck' && x.sujeto === `mdo-vence:${hold.id}`);
    ok(!!alV && /6 días/.test(alV.x.detalle.es) && /6 days/.test(alV.x.detalle.en) && alV.x.monto > 0, `lo retenido 6 días alerta antes de que Stripe lo venza: «${alV?.x.detalle.es.slice(0, 110)}…»`);
    const otra = (await vivos(b.dos))[0];
    ok(!ALERTAS.some((x) => x.sujeto === `mdo-vence:${otra.id}`), 'lo retenido hace menos de 6 días no alerta');
    // La alerta (como la deja money_alerts) se cierra sola cuando el cobro deja de estar retenido.
    await suelta(`insert into money_alerts (kind, subject_id, amount_cents, detail) values ('hold_stuck', $1, 1, '{}'::jsonb) on conflict do nothing`, [`mdo-vence:${hold.id}`]);
    await MB.barrerMandao();
    ok(!CERRADAS.some((x) => x.sujeto === `mdo-vence:${hold.id}`), 'mientras sigue retenido, la alerta sigue abierta');
    await K.RD.soltarCobro(hold.id);
    await MB.barrerMandao();
    ok(CERRADAS.some((x) => x.kind === 'hold_stuck' && x.sujeto === `mdo-vence:${hold.id}`), 'ya suelto: la alerta se cierra sola');
    // El cobro que nació y nunca llegó a Stripe (el proceso se cortó antes): a las 24 horas, a la consulta por su dato.
    // (Una propina: cuelga del cobro vivo de su tramo, como la que se pide después.)
    const z1 = await pedido('Zoe Corte'), z2 = await pedido('Zara Corte');
    const viejo = (await v1(`insert into leg_charges (leg_id, kind, operation_id, payer_user, amount_cents, driver_cents, platform_cents, idem_key, simulated)
      values ($1::bigint, 'tip', $2::bigint, $3::uuid, 100, 100, 0, 'tramo:prueba-9w12j1-viejo', true) returning id::text`, [z1.leg, z1.op, pide])).id;
    const nuevo = (await v1(`insert into leg_charges (leg_id, kind, operation_id, payer_user, amount_cents, driver_cents, platform_cents, idem_key, simulated)
      values ($1::bigint, 'tip', $2::bigint, $3::uuid, 100, 100, 0, 'tramo:prueba-9w12j1-nuevo', true) returning id::text`, [z2.leg, z2.op, pide])).id;
    await atrasar(`update leg_charges set created_at = now() - interval '25 hours' where id = $1::bigint`, [viejo]);
    await atrasar(`update leg_charges set created_at = now() - interval '23 hours' where id = $1::bigint`, [nuevo]);
    await MB.barrerMandao();
    const cv = await cobro(viejo), cn = await cobro(nuevo);
    const laConsulta = (await suelta(`select c.id::text from leg_charges c where c.status = 'pending' and c.pi is null and c.failure_code is not null and c.created_at <= now() - make_interval(hours => 24)`)).rows.map((x) => x.id);
    ok(cv.status === 'pending' && cv.fc === 'corte:sin_respuesta' && laConsulta.includes(viejo), 'el pendiente sin intento de hace 25 horas queda para la consulta por su dato (barrerPagos › resolverCobroTramo)');
    ok(cn.status === 'pending' && cn.fc === null, 'el de hace 23 horas no se toca todavía');
  } catch (e) {
    fallas++; console.log(`  ✗ la prueba se cayó: ${e && e.stack ? e.stack.split('\n').slice(0, 4).join(' | ') : e}`);
  } finally {
    if (X) await X.cerrar();
  }
  console.log(`\n${checks - fallas}/${checks} comprobaciones · ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  process.exit(fallas ? 1 : 0);
})();
