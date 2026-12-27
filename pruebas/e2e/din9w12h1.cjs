// 5 dic (9w-12h1) · Dinero y despacho del cierre de 9w-12, de punta a punta contra la base de pruebas, con los archivos REALES (apps/web/lib/mandao-barrido.ts,
// repartidor-dinero.ts, mandao-cliente.ts, reparto-envios.ts, repartidor-ofertas.ts; pruebas/lib/envios-prueba.cjs y mandao-prueba.cjs) en UNA transacción
// que se deshace al final. Stripe es de mentira (mandao-prueba.cjs: retiene y cobra; H.alRetener cambia su respuesta) y las alertas de dinero y los avisos
// se anotan (no salen). Lo que hace repTramoPaso (app/repartidor/acciones.ts) se llama igual que allí: «Nadie recibe» → retenerVuelta; «Devuelto» →
// trasDevolver y asentarEntrega (guardián vueltaSeCobra mira que acciones.ts lo haga).
//   1. La vuelta al origen se cobra y se paga (plan §3.6; auditoría del triángulo, caso 12): un Mandao con vuelta, nadie recibe → al «Nadie recibe» se
//      retiene a quien lo pidió (fuera de sesión, con la tarjeta del Mandao) lo del repartidor de la cotización, sin cargo de To'Latino; al «Devuelto», se
//      cobra al repartidor que la hizo y su libro dice return_pay (y el viaje); quien pidió recibe su aviso, una vez; repetir no cobra dos veces.
//   2. La vuelta del pedido (tramo 2) que la base cancela al devolver la ida: PRIMERO lo que pasaba (su cobro seguía retenido: D2, confirmado aquí) y
//      después trasDevolver lo suelta; sin el toque (se cortó), la red del barrido de pagos (canceladosPorSoltar) lo encuentra y lo suelta.
//   3. Sin el toque: el barrido del Mandao retiene y cobra la vuelta (y la asienta).
//   4. Lo que no se puede cobrar: tarjeta rechazada, banco que pide verificar (se suelta), cuenta que se está borrando → nada al repartidor por su cuenta y
//      UNA alerta de dinero vuelta:<tramo>; sin respuesta del banco → sin alerta, y el barrido la reintenta con la MISMA llave y la cobra.
//   5. Quien pide no lleva lo suyo (0288, M5): ni candidato (uno, tres, directa) ni reasignable; con una cuenta fusionada, aceptar una oferta suya dice «ese
//      envío es tuyo»; la otra persona con cuenta y el miembro del negocio de un Envío tampoco son candidatos; los demás sí (control).
// Uso: DATABASE_URL=… node pruebas/e2e/din9w12h1.cjs   (por defecto lee la de $PRUEBAS_SECRETOS, como las demás pruebas)
require('../lib/entorno.cjs');
const { preparar } = require('../lib/envios-prueba.cjs');
const { montarMandao } = require('../lib/mandao-prueba.cjs');
const { cargar } = require('../lib/ts-servidor.cjs');
const { candadoCon } = require('../lib/candado-tramo.cjs');

let fallas = 0, checks = 0;
const ok = (c, m) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}`); } };
const t0 = Date.now();

(async () => {
  let X = null;
  try {
    X = await preparar();
    const { v1, suelta, atrasar, pide, otroUsuario, indep, uIndep, otroRep, uOtroRep, asignar, foto, E, D, NEG, P, lugar, usuario, conPapeles } = X;
    const K = await montarMandao(X);
    // 9w-12l1 (B-1) · Cada Mandao manda SU link por SMS (antes solo con «la pone la otra persona»): esta prueba pide varios Mandaos a las mismas personas
    // en el día y no prueba los topes de SMS (son de mdo9w12h2 y mdo9w12l1): se suben a su máximo de Configuración.
    await X.suelta(`insert into platform_config (key, value) values ('mandao_sms_persona_dia', '50'::jsonb), ('mandao_sms_destino_dia', '10'::jsonb), ('mandao_sms_destino_semana', '30'::jsonb)
      on conflict (key) do update set value = excluded.value`);
    const { M, PAS, H, PAGOS, contacto, base, pedir, legs, cobros, capturar } = K;
    // El dinero y el barrido del Mandao REALES, con las alertas de dinero y los avisos anotados (una alerta por sujeto, como money_alerts).
    const ALERTAS = [], AVISOS = [], vistas = new Set();
    const alerta = async (kind, sujeto, x) => { if (vistas.has(`${kind}:${sujeto}`)) return false; vistas.add(`${kind}:${sujeto}`); ALERTAS.push({ kind, sujeto, x }); return true; };
    const DA = { alertar: alerta, alertarOReabrir: alerta, alertarOtroMonto: async () => {}, cerrarAlertaSola: async () => {} };
    const AV = { avisar: async (u, tpl, v, o) => { if (o?.unaVez && AVISOS.some((a) => a.o?.unaVez === o.unaVez)) return false; AVISOS.push({ u, tpl, v, o }); return true; } };
    const SUELTAS = [];
    // 9w-12k1 · Lo retenido de un tramo se suelta SOLO por soltarTramoConCandado (el real), con ESTE repartidor-dinero.ts (pruebas/lib/candado-tramo.cjs).
    const CANDADO = candadoCon(X.B, () => RD);
    const RD = cargar('apps/web/lib/repartidor-dinero.ts', { './cobro-queda': cargar('apps/web/lib/cobro-queda.ts'), './db': X.B, './admin': { auditar: async () => {} }, './cobro-fuera': { SIN_RESPUESTA: new Set(['sin_respuesta']), VIEJO: { es: 'viejo', en: 'old' } },
      './pagos/pasarela': { pasarela: PAS }, './pagos/verificacion': { pideVerificar: () => null },
      './cobros': { soltarSuelta: async (pi) => { SUELTAS.push(pi); return { e: 'liberada' }; }, capturaSinRespuesta: () => false, HORAS_LLAVE_STRIPE: 24, llaveDe: (a) => a },
      './dinero-alertas': DA, './avisos': AV, './repartidor-ofertas': CANDADO });
    const MB = cargar('apps/web/lib/mandao-barrido.ts', { './db': X.B, './fotos-privadas': { borrarConVariantes: async () => {} }, './medios': { mediosListos: () => false },
      './barrido-uno': cargar('apps/web/lib/barrido-uno.ts', { './db': X.B }), './mandao-cliente': M, './repartidor-dinero': RD, './dinero-alertas': DA, './avisos': AV, './repartidor-ofertas': CANDADO });
    const dir = await K.casa(pide);
    const rosa = await contacto(pide, 'Rosa Gómez');
    // La red del barrido de pagos tal como la corre barrerPagos (paso «cancelados»).
    const redCancelados = async () => { const L = await RD.canceladosPorSoltar(); for (const t of L) await RD.sinRepartidorDetalle(t); return L; };
    const cobroDe = async (leg, kind) => (await suelta(`select c.id::text, c.status, c.amount_cents as monto, c.driver_cents as drv_c, c.platform_cents as plat, c.payer_user::text as quien,
      c.driver_user::text as drv, c.idem_key as k, c.failure_code as fc from leg_charges c where c.leg_id = $1::bigint and c.kind = $2 order by c.id desc limit 1`, [leg, kind])).rows[0] ?? null;
    const libro = async (leg, kind) => (await v1(`select coalesce(sum(amount_cents), 0)::int as s, count(*)::int as n from driver_ledger where leg_id = $1::bigint and kind = $2`, [leg, kind]));
    const pagoQ = async (leg) => (await v1(`select q.driver_pay_cents as p from delivery_legs l join delivery_quotes q on q.id = l.quote_id where l.id = $1::bigint`, [leg])).p;
    const rep = (u) => ({ userId: u, papel: 'driver' });
    // Hasta la puerta y, pasados 5 minutos, «Nadie recibe» (la base exige los 5 minutos: se atrasa la hora guardada, solo en la prueba).
    const nadieRecibe = async (leg, drv, u, o = {}) => {
      const a = await asignar(leg, drv); if (!a.ok) throw new Error(`asignar: ${a.msg.es}`);
      for (const [p, x] of [['at_pickup'], ['foto-recogida'], ['picked_up', { bolsa: { revisados: 1, total: 1 } }], ['at_dropoff']]) {
        if (p === 'foto-recogida') { const f = await E.pruebaTramo(u, leg, 'recogida', await foto(u, { leg })); if (!f.ok) throw new Error(`foto: ${f.msg.es}`); continue; }
        // 9w-12i1 · La geocerca (0290): el punto fresco del repartidor en el lugar del paso, como lo manda su teléfono.
        if (p === 'at_pickup' || p === 'at_dropoff') await X.enElLugar(u, leg, p === 'at_pickup' ? 'pickup' : 'dropoff');
        const r = await E.moverTramo(rep(u), leg, p, x); if (!r.ok) throw new Error(`${p}: ${r.msg.es}`);
      }
      await capturar(leg);
      await atrasar(`update delivery_legs set at_dropoff_at = now() - interval '6 minutes' where id = $1::bigint`, [leg]);
      // 9w-12i1 · «Nadie recibe» exige un intento de contacto desde «Llegué» (un mensaje fijo) y seguir en la puerta.
      await X.intento(u, leg); await X.enElLugar(u, leg, 'dropoff');
      const r = await E.moverTramo(rep(u), leg, 'returning'); if (!r.ok) throw new Error(`returning: ${r.msg.es}`);
      if (o.toque !== false) await MB.retenerVuelta(leg);
    };
    const devuelto = async (leg, u, o = {}) => {
      const f = await E.pruebaTramo(u, leg, 'devuelto', await foto(u, { leg })); if (!f.ok) throw new Error(`foto devuelto: ${f.msg.es}`);
      await X.enElLugar(u, leg, 'pickup');
      const r = await E.moverTramo(rep(u), leg, 'returned'); if (!r.ok) throw new Error(`returned: ${r.msg.es}`);
      if (o.antes) await o.antes();
      if (o.toque !== false) { await MB.trasDevolver(leg); await RD.asentarEntrega(leg); }
    };
    // Lo que el toque no alcanzó: el barrido toma lo quieto más de 2 minutos (la hora del estado, atrasada solo en la prueba).
    const quieto = (leg) => atrasar(`update delivery_legs set status_at = now() - interval '3 minutes' where id = $1::bigint`, [leg]);

    console.log('\n1. Un Mandao con vuelta: nadie recibe, vuelve al origen y la vuelta se cobra y se paga');
    const { r: m1 } = await pedir(pide, base(pide, rosa, dir, { vuelta: true }));
    ok(m1.ok, `pedido con vuelta: ${m1.ok ? m1.numero : m1.msg.es}`);
    const [a1, b1] = await legs(m1.numero);
    ok(b1 && (await cobroDe(b1.id, 'leg'))?.status === 'held', 'al pedir se retuvieron los dos tramos (la ida y la vuelta del pedido)');
    await nadieRecibe(a1.id, indep, uIndep);
    const v1c = await cobroDe(a1.id, 'return'), q1 = await pagoQ(a1.id);
    const ret1 = PAGOS.filter((p) => p.que === 'retener' && p.meta?.kind === 'return');
    ok(v1c?.status === 'held' && v1c.monto === q1 && v1c.drv_c === q1 && v1c.plat === 0 && v1c.quien === pide, `«Nadie recibe»: retenida la vuelta a quien pidió, ${q1} ¢ (lo del repartidor de la cotización), sin cargo de To'Latino`);
    ok(ret1.length === 1 && ret1[0].fuera === true && !ret1[0].guardar && ret1[0].idem === `tramo-${v1c.id}`, 'fuera de sesión (la persona no está en la app), con la tarjeta del Mandao y su llave');
    ok(v1c.k === `tramo:mdo-vuelta:${a1.id}` && (await MB.retenerVuelta(a1.id)) === 'retenida' && PAGOS.filter((p) => p.que === 'retener' && p.meta?.kind === 'return').length === 1, 'otra vez (doble toque, barrido): la misma, sin retener dos veces');
    ok((await libro(a1.id, 'return_pay')).n === 0, 'volviendo todavía no se paga (se cobra al «Devuelto», con su foto)');
    await devuelto(a1.id, uIndep, { antes: async () => {
      ok((await cobroDe(b1.id, 'leg'))?.status === 'held' && (await legs(m1.numero))[1].status === 'cancelled', 'D2 confirmado: la base canceló la vuelta del pedido y su cobro SEGUÍA retenido (nadie lo soltaba)');
    } });
    const v1d = await cobroDe(a1.id, 'return');
    ok(v1d.status === 'captured' && v1d.drv === uIndep, '«Devuelto»: la vuelta cobrada al repartidor que la hizo');
    const lr = await libro(a1.id, 'return_pay'), ld = await libro(a1.id, 'delivery_pay');
    ok(lr.n === 1 && lr.s === q1 && ld.n === 1, `su libro: return_pay ${lr.s} ¢ (la vuelta) y delivery_pay (la ida)`);
    ok((await cobroDe(b1.id, 'leg'))?.status === 'released', 'y la vuelta del pedido (tramo 2), cancelada, quedó suelta');
    const av = AVISOS.filter((a) => a.tpl === 'mandao_vuelta');
    ok(av.length === 1 && av[0].u === pide && av[0].v.numero === m1.numero && /^\$\d/.test(av[0].v.monto), `quien pidió recibe su aviso (mandao_vuelta: ${av[0]?.v.monto ?? '—'})`);
    const caps = PAGOS.filter((p) => p.que === 'capturar').length;
    await MB.trasDevolver(a1.id); await RD.asentarEntrega(a1.id);
    ok(PAGOS.filter((p) => p.que === 'capturar').length === caps && (await libro(a1.id, 'return_pay')).n === 1 && AVISOS.filter((a) => a.tpl === 'mandao_vuelta').length === 1, 'repetir el «Devuelto» no cobra, no asienta ni avisa dos veces');
    ok((await M.seguimientoMandao(pide, m1.numero))?.pagado.tramosCents >= q1, 'lo pagado del Mandao cuenta la vuelta');
    ok(ALERTAS.length === 0, 'sin alertas de dinero');

    console.log('\n2 y 3. Sin el toque: el barrido del Mandao cobra la vuelta y la red de pagos suelta la vuelta del pedido');
    const { r: m2 } = await pedir(pide, base(pide, rosa, dir, { vuelta: true }));
    const [a2, b2] = await legs(m2.numero);
    await nadieRecibe(a2.id, otroRep, uOtroRep, { toque: false });
    ok(!(await cobroDe(a2.id, 'return')), 'el toque de «Nadie recibe» se cortó: sin retener la vuelta');
    await devuelto(a2.id, uOtroRep, { toque: false });
    ok((await RD.canceladosPorSoltar()).length === 0, 'la red no toca lo que acaba de pasar (menos de 2 minutos: el toque puede estar en curso)');
    await quieto(a2.id); await quieto(b2.id);
    await MB.barrerMandao();
    const v2 = await cobroDe(a2.id, 'return');
    ok(v2?.status === 'captured' && v2.drv === uOtroRep && (await libro(a2.id, 'return_pay')).n === 1, 'el barrido del Mandao la retuvo, la cobró a Omar y la asentó');
    const L2 = await redCancelados();
    ok(L2.includes(b2.id) && (await cobroDe(b2.id, 'leg'))?.status === 'released', 'la red del barrido de pagos encontró la vuelta del pedido cancelada y la soltó');
    ok((await redCancelados()).length === 0, 'otra vuelta de la red: nada que soltar');

    console.log('\n4. Lo que no se puede cobrar');
    const caso = async (nombre, alRetener, o = {}) => {
      const { r } = await pedir(pide, base(pide, rosa, dir));
      const [a] = await legs(r.numero);
      if (o.antes) await o.antes();
      H.alRetener = async (x) => (x.meta?.kind === 'return' ? alRetener(x) : null);
      try { await nadieRecibe(a.id, indep, uIndep); await devuelto(a.id, uIndep); } finally { H.alRetener = null; }
      return a.id;
    };
    const t4 = await caso('rechazada', async () => ({ ok: false, codigo: 'card_declined', mensaje: { es: 'Tu banco rechazó la tarjeta.', en: 'Your bank declined the card.' } }));
    ok((await cobroDe(t4, 'return'))?.status === 'failed' && (await libro(t4, 'return_pay')).n === 0, 'tarjeta rechazada: la vuelta no se cobra (fallida) y nada entra solo al libro');
    ok(ALERTAS.filter((a) => a.sujeto === `vuelta:${t4}` && a.kind === 'gateway_review').length === 1 && /ajuste/.test(ALERTAS.find((a) => a.sujeto === `vuelta:${t4}`).x.detalle.es), 'UNA alerta de dinero vuelta:<tramo>: una persona decide el ajuste al repartidor');
    const nR = PAGOS.filter((p) => p.que === 'retener' && p.meta?.leg === t4).length;
    await MB.trasDevolver(t4); await quieto(t4); await MB.barrerMandao();
    ok(PAGOS.filter((p) => p.que === 'retener' && p.meta?.leg === t4).length === nR && ALERTAS.filter((a) => a.sujeto === `vuelta:${t4}`).length === 1, 'el rechazo no se reintenta (ni el toque ni el barrido) y la alerta sigue siendo una');
    const t5 = await caso('verificar', async (x) => ({ ok: true, estado: 'accion', pi: `pi_sim_${x.idem}`, secreto: 'x' }));
    ok(['released', 'failed'].includes((await cobroDe(t5, 'return'))?.status) && SUELTAS.some((p) => p.includes(`tramo-`)) && ALERTAS.some((a) => a.sujeto === `vuelta:${t5}`), 'el banco pide verificar sin la persona: se suelta (no queda colgada) y una alerta');
    const t6 = await caso('borrando', async () => null, { antes: () => atrasar(`update users set delete_at = now() + interval '30 days' where id = $1::uuid`, [pide]) });
    ok(!(await cobroDe(t6, 'return')) && ALERTAS.some((a) => a.sujeto === `vuelta:${t6}` && /borrando/.test(a.x.detalle.es)), 'la cuenta de quien pidió se está borrando: no se retiene nada (fuera de sesión) y una alerta');
    await atrasar(`update users set delete_at = null where id = $1::uuid`, [pide]);
    let veces = 0;
    const t7 = await caso('sin respuesta', async () => (++veces <= 2 ? { ok: false, codigo: 'sin_respuesta', mensaje: { es: 'El banco no respondió.', en: 'No answer.' } } : null));
    const c7 = await cobroDe(t7, 'return');
    ok(c7?.status === 'pending' && !ALERTAS.some((a) => a.sujeto === `vuelta:${t7}`), 'sin respuesta del banco: pendiente y sin alerta (todavía no se sabe)');
    await quieto(t7); await MB.barrerMandao();
    const r7 = PAGOS.filter((p) => p.que === 'retener' && p.meta?.leg === t7 && p.meta?.kind === 'return');
    ok((await cobroDe(t7, 'return'))?.status === 'captured' && r7.length === 3 && r7.every((p) => p.idem === r7[0].idem) && (await libro(t7, 'return_pay')).n === 1, 'el barrido la reintenta con la MISMA llave, la cobra y la asienta');
    // Revisión de 9w-12h1 · Sin respuesta y, un día después, la consulta lo cierra FALLIDO (resolverCobroTramo): nadie alertaba. La red del barrido sí.
    const t8 = await caso('sin respuesta y la consulta lo cierra', async () => ({ ok: false, codigo: 'sin_respuesta', mensaje: { es: 'El banco no respondió.', en: 'No answer.' } }));
    ok((await cobroDe(t8, 'return'))?.status === 'pending' && !ALERTAS.some((a) => a.sujeto === `vuelta:${t8}`), 'sin respuesta: pendiente, sin alerta');
    await atrasar(`update leg_charges set status = 'failed', failure_code = 'consulta:fallido' where leg_id = $1::bigint and kind = 'return' and status = 'pending'`, [t8]);
    await quieto(t8); await MB.barrerMandao(); await MB.barrerMandao();
    ok((await cobroDe(t8, 'return'))?.status === 'failed' && (await libro(t8, 'return_pay')).n === 0 && ALERTAS.filter((a) => a.sujeto === `vuelta:${t8}`).length === 1, 'la consulta la cerró fallida: el barrido deja UNA alerta vuelta:<tramo> (el repartidor no se queda sin cobrar en silencio)');
    ok((await MB.retenerVuelta(a1.id)) === 'cobrada' && (await MB.retenerVuelta(b1.id)) === 'nada', 'control: una vuelta ya cobrada es «cobrada»; un tramo que no volvió, «nada»');

    console.log('\n5. Quien pide no lleva lo suyo (0288)');
    // Marta (quien pide) también es independiente con papeles, en línea, junto a la recogida.
    await suelta(`insert into driver_profiles (user_id, city_id, display_name, vehicle_make, vehicle_model, vehicle_color, online, last_geom)
      values ($1, 'hzl', 'Marta Prueba', 'Kia', 'Rio', 'Rojo', true, st_setsrid(st_makepoint($2, $3), 4326)::geography)`, [pide, P.norte.lng, P.norte.lat]);
    const marta = (await v1(`insert into delivery_drivers (kind, user_id, display_name, status) values ('independent', $1, 'Marta Prueba', 'active') returning id::text`, [pide])).id;
    await conPapeles(pide);
    await suelta(`select repartidor_punto($1::uuid, $2, $3)`, [pide, P.norte.lat, P.norte.lng]);
    await suelta(`update delivery_drivers set online = true where id = $1::bigint`, [marta]);
    const { r: m5 } = await pedir(pide, base(pide, rosa, dir));
    const [a5] = await legs(m5.numero);
    await D.cancelarOfertasDe?.(a5.id);
    const cand = async (leg, fase) => (await suelta(`select user_id::text as u from despacho_candidatos($1::bigint, $2)`, [leg, fase])).rows.map((x) => x.u);
    // La oferta que se abrió al pedir se cierra (vuelve a «buscando») para mirar las fases desde cero.
    await atrasar(`update delivery_offer_targets set outcome = 'expired', decided_at = now() where outcome is null and offer_id in (select id from delivery_offers where leg_id = $1::bigint and status = 'open')`, [a5.id]);
    await atrasar(`update delivery_offers set status = 'expired' where leg_id = $1::bigint and status = 'open'`, [a5.id]);
    await atrasar(`update delivery_legs set status = 'searching' where id = $1::bigint and status = 'offered'`, [a5.id]);
    ok((await v1(`select status from delivery_legs where id = $1::bigint`, [a5.id])).status === 'searching', 'el Mandao de Marta, buscando repartidor');
    const enUno = await cand(a5.id, 'uno'), enTres = await cand(a5.id, 'tres'), enDir = await cand(a5.id, 'directa');
    ok(!enUno.includes(pide) && !enTres.includes(pide) && !enDir.includes(pide), `Marta no es candidata de su propio Mandao (uno, tres ni directa)`);
    ok(enTres.includes(uIndep) || enDir.includes(uIndep), 'control: Inés (otra persona) sí');
    // Control de que la regla es la que la saca: si el mismo Mandao fuera de otra persona, Marta SÍ sería candidata (en línea, cerca y con papeles).
    const op5 = (await v1(`select operation_id::text as o from delivery_legs where id = $1::bigint`, [a5.id])).o;
    const partes5 = (await suelta(`select role, user_id::text as u from shipment_parties where operation_id = $1::bigint`, [op5])).rows;
    await atrasar(`update shipments set requested_by = $2::uuid where operation_id = $1::bigint`, [op5, uOtroRep]);
    await atrasar(`update shipment_parties set user_id = case when role = 'requester' then $3::uuid end where operation_id = $1::bigint and user_id = $2::uuid`, [op5, pide, uOtroRep]);
    const siAjeno = await cand(a5.id, 'tres');
    await atrasar(`update shipments set requested_by = $2::uuid where operation_id = $1::bigint`, [op5, pide]);
    for (const x of partes5) if (x.u) await atrasar(`update shipment_parties set user_id = $3::uuid where operation_id = $1::bigint and role = $2`, [op5, x.role, x.u]);
    ok(siAjeno.includes(pide) && !(await cand(a5.id, 'tres')).includes(pide), 'control: si ese Mandao fuera de otra persona, Marta sí sería candidata (la regla es la que la saca)');
    ok((await v1(`select despacho_es_suyo($1::bigint, $2::uuid) as s`, [a5.id, pide])).s === true && (await v1(`select despacho_es_suyo($1::bigint, $2::uuid) as s`, [a5.id, uIndep])).s === false, 'despacho_es_suyo: suyo para quien pidió, no para otra persona');
    const re = await D.reasignarTramo(X.STAFF, a5.id, 'Prueba: a quien lo pidió', marta);
    ok(!re.ok, `el equipo tampoco se lo puede reasignar: «${re.ok ? '' : re.msg.es}»`);
    // Con una cuenta FUSIONADA: Omar recibe una oferta del Mandao de Marta y, antes de aceptar, se le junta la cuenta de Marta: ya es «la misma persona».
    const { r: m6 } = await pedir(pide, base(pide, rosa, dir));
    const [a6] = await legs(m6.numero);
    if ((await v1(`select status from delivery_legs where id = $1::bigint`, [a6.id])).status === 'offered') await suelta(`select despacho_vencer()`).catch(() => null);
    await D.conectar?.(pide, false);
    await suelta(`update delivery_drivers set online = false where id = $1::bigint`, [marta]);
    const of6 = await D.reasignarTramo(X.STAFF, a6.id, 'Prueba: a Omar', otroRep);
    ok(of6.ok && of6.oferta, 'control: el equipo se la ofrece a Omar (no es suyo)');
    await atrasar(`update users set merged_into = $1::uuid where id = $2::uuid`, [uOtroRep, pide]);
    const ac6 = await D.aceptarTramo(uOtroRep, of6.oferta);
    ok(!ac6.ok && /Ese envío es tuyo/.test(ac6.msg.es), `con la cuenta de quien pidió fusionada en la suya, aceptar dice «${ac6.ok ? 'aceptó' : ac6.msg.es}»`);
    ok((await v1(`select status from delivery_legs where id = $1::bigint`, [a6.id])).status !== 'accepted', 'y el tramo no quedó aceptado');
    await atrasar(`update users set merged_into = null where id = $1::uuid`, [pide]);
    // La otra persona con cuenta (Nora) y el miembro del negocio de un Envío: tampoco.
    const { r: m7 } = await pedir(pide, base(pide, rosa, dir));
    const [a7] = await legs(m7.numero);
    await atrasar(`update shipment_parties set user_id = $1::uuid where operation_id = (select operation_id from delivery_legs where id = $2::bigint) and role <> 'requester'`, [uIndep, a7.id]);
    ok((await v1(`select despacho_es_suyo($1::bigint, $2::uuid) as s`, [a7.id, uIndep])).s === true, 'la otra persona con cuenta (ve el código) es «suyo»');
    const neg = await E.crearEnvio({ userId: otroUsuario, negocio: NEG }, { tipo: 'deliver', paga: 'business', que: 'Un traje', categoria: 'ropa', tamano: 'bag', valorCents: 0, cuando: 'asap', direccionLaPone: 'requester',
      acepto: true, lista: X.lista, otra: { nombre: 'Ana Ruiz', telefono: X.telOtra(4242), lugar: lugar(P.norte) }, clave: require('crypto').randomUUID() }).catch((e) => ({ ok: false, msg: { es: String(e.message) } }));
    if (neg.ok) {
      const [n1] = (await suelta(`select id::text from delivery_legs where operation_id = $1::bigint order by seq`, [neg.id])).rows;
      await atrasar(`insert into business_members (business_id, user_id, kind, display_name, panel_access, status) values ($1, $2::uuid, 'staff', 'Omar Prueba', '{pedidos}', 'active')`, [NEG, uOtroRep]);
      ok((await v1(`select despacho_es_suyo($1::bigint, $2::uuid) as s`, [n1.id, uOtroRep])).s === true && (await v1(`select despacho_es_suyo($1::bigint, $2::uuid) as s`, [n1.id, uIndep])).s === false,
        'el Envío de un negocio: «suyo» para quien tiene algo del panel de ese negocio; no para otro independiente');
    } else ok(false, `crear el Envío del negocio: ${neg.msg?.es}`);
  } catch (e) {
    fallas++; console.log(`  ✗ la prueba se cortó: ${e.stack ?? e}`);
  } finally {
    if (X) await X.cerrar();
  }
  console.log(`\n${fallas ? '✗' : '✓'} din9w12h1: ${checks - fallas}/${checks} comprobaciones · ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  process.exit(fallas ? 1 : 0);
})();
