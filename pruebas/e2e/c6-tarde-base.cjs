// S-89 (plan docs/diseno/plan/s89-pedido-que-no-queda-listo.md) · Un pedido o un encargo aceptado que llega a su hora sin estar listo, y el listo que nadie recoge: con los
// archivos REALES contra la base y el simulador de pagos, sin servidor. Comprueba el reloj (negocio, cliente, equipo y cierre solo), la otra hora (dos veces, la acepta quien
// pidió, la puede rechazar), el dinero (vuelve todo, una vez; lo que nadie recogió se queda), los permisos por dueño del pedido y las carreras. Uso: node pruebas/e2e/c6-tarde-base.cjs
const ENT = require('../lib/entorno.cjs');
const { cargarApp } = require('../lib/ts-servidor.cjs');
const crypto = require('crypto');
if (!ENT.DBURL) { console.error('✗ falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); process.exit(1); }
let fallas = 0, checks = 0;
const ok = (c, m, d) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}`, d === undefined ? '' : JSON.stringify(d)?.slice(0, 700)); } };
const RUN = crypto.randomBytes(4).toString('hex'), B = `tarde-${RUN}`, B2 = `tarde2-${RUN}`, TZ = 'America/New_York';
const D = cargarApp('apps/web/lib/db.ts'), db = D.db();
const q = async (s, v = []) => (await db.query(s, v)).rows, q1 = async (s, v = []) => (await q(s, v))[0];
const PAS = cargarApp('apps/web/lib/pagos/pasarela.ts', { 'apps/web/lib/db.ts': D });
const S = { 'apps/web/lib/db.ts': D, 'apps/web/lib/pagos/pasarela.ts': PAS, 'apps/web/lib/vista-equipo.ts': { soloLectura: () => false, vistaEquipo: () => null }, 'apps/web/lib/cuenta.ts': { mismoOrigen: async () => true, yo: async () => null } };
const L = (f) => cargarApp(`apps/web/lib/${f}.ts`, S);
const T = L('pedido-tarde'), CX = L('pedido-cancelar'), PEDIR = L('pedir'), PED = L('pedidos'), AYU = L('ayuda'), MARG = L('margenes'), MC = L('margenes-calculo'), CIE = L('cierre-cliente'), ENCS = L('encargos'), ADM = L('admin-pedidos-cierre'), VIVO = L('panel-vivo');
const persona = async (n) => { const id = (await q1(`insert into users (phone, first_name, last_name) values ($1, $2, 'Tarde') returning id::text`, [await require('../lib/telefono-libre.cjs').telNuevo(q1), n])).id; await q(`update users set home_city_id = 'hzl' where id = $1::uuid`, [id]); return id; };
const est = (n) => q1(`select o.id::text, o.status, o.stage, o.cancelled_by as por, o.cancel_reason as motivo, o.details as det, (select p.status from payments p where p.operation_id = o.id order by p.id desc limit 1) as pago,
  (select p.amount_cents from payments p where p.operation_id = o.id order by p.id desc limit 1) as cobro, (select p.refunded_cents from payments p where p.operation_id = o.id order by p.id desc limit 1) as ref,
  (select count(*)::int from refunds r join payments p on p.id = r.payment_id where p.operation_id = o.id) as devs from operations o where o.number = $1`, [n]);
const avisos = (n, tpl) => q(`select title, body, user_id::text as uid from notifications where ref_id = $1 and tpl = $2 order by id`, [n, tpl]);
const alerta = async (n, pre = 'listo') => (await q1(`select (select x.action from money_alert_notes x where x.alert_id = a.id order by x.at desc, x.id desc limit 1) as ult, a.detail from money_alerts a where a.kind = 'listo_stuck' and a.subject_id = $2 || ':' || (select id from operations where number = $1)`, [n, pre]));
const mueve = async (n, f) => { const c = await db.connect(); try { await c.query('begin'); await c.query('set local session_replication_role = replica'); await f(c, (await c.query('select id from operations where number = $1', [n])).rows[0].id); await c.query('commit'); } finally { c.release(); } };
// El pedido era para hace `min` minutos (los avisos ya mandados se corren igual).
const era = (n, min) => mueve(n, async (c, id) => {
  await c.query(`update operations set ready_at = now() - make_interval(mins => $2::int), promised_at = now() - make_interval(mins => $2::int), scheduled_at = case when exists (select 1 from operation_encargos e where e.operation_id = operations.id) then now() - make_interval(mins => $2::int) else scheduled_at end where id = $1`, [id, min]);
  await c.query(`update operation_encargos set fecha = (now() at time zone '${TZ}')::date, prep_from = now() - interval '2 days', cancel_until = now() - interval '2 days' where operation_id = $1`, [id]); });
const avisado = (n, min) => mueve(n, (c, id) => c.query(`update operation_delays set warned_at = now() - make_interval(mins => $2::int) where operation_id = $1`, [id, min]));
const otraFue = (n, min) => mueve(n, (c, id) => c.query(`update operation_delays set new_at = now() - make_interval(mins => $2::int), proposed_at = now() - make_interval(mins => $2::int + 60) where operation_id = $1`, [id, min]));
const listoHace = (n, min) => mueve(n, async (c, id) => { await c.query(`update operation_events set at = now() - make_interval(mins => $2::int) where operation_id = $1 and kind = 'ready'`, [id, min]); await c.query(`update operations set ready_at = least(ready_at, now() - make_interval(mins => $2::int)), promised_at = least(promised_at, now() - make_interval(mins => $2::int)), scheduled_at = least(scheduled_at, now() - make_interval(mins => $2::int)) where id = $1`, [id, min]); });
const recordado = (n, min) => mueve(n, (c, id) => c.query(`insert into notif_once (key, at) values ('ord_sin_recoger:' || $1::text, now() - make_interval(mins => $2::int)) on conflict (key) do update set at = excluded.at`, [id, min]));
// Hasta cuándo se le guarda: dentro de `min` minutos (negativo: ya pasó).
const guarda = (n, min) => mueve(n, (c, id) => c.query(`update operation_delays set hold_until = now() + make_interval(mins => $2::int) where operation_id = $1`, [id, min]));
const DD = (n) => mueve(n, (c, id) => c.query(`insert into drive_deliveries (operation_id, business_id, city_id, attempt, external_delivery_id, status) select o.id, o.business_id, o.city_id, 1, 'tl-prueba-' || o.id, 'created' from operations o where o.id = $1`, [id]));
const barre = async () => { try { await T.barrerPedidosTarde(); return true; } catch (e) { return String(e.message); } };

// COM-26 · Como el panel: se manda la hora que decía el botón.
const propon = async (b, n, u, min) => T.proponerHora(b, n, u, min, (await T.tardeDelPanel(b, n))?.propone?.find((o) => o.min === min)?.at ?? null);
(async () => {
  try {
    const RC = await MARG.reglaCargos(db, 'hzl');
    for (const b of [B, B2]) {
      await q(`insert into businesses (id, city_id, category_id, name, status, modules_on, geo, address) values ($1, 'hzl', 'NEG-FOOD', $2, 'active', '{menu,pedidos}', st_geogfromtext('POINT(-75.9746 40.9584)'), '1 W Broad St, Hazleton, PA 18201')`, [b, `Cocina ${b}`]);
      await q(`insert into business_stats_cache (business_id, plan) values ($1, 'pro') on conflict (business_id) do update set plan = 'pro'`, [b]);
      for (let d = 0; d < 7; d++) await q(`insert into business_hours (business_id, module, weekday, open, ranges) values ($1, '', $2, true, '[["00:00","00:00"]]')`, [b, d]);
      await q(`insert into delivery_settings (business_id, pickup, delivery, pay_card, pay_cash_delivery, fee_cents, free_over_cents, min_order_cents, zone_mi, travel_min, last_delivery_min) values ($1, true, true, true, true, 400, 20000, 1500, 3, 15, 30)
        on conflict (business_id) do update set delivery = true, pay_card = true, pay_cash_delivery = true, fee_cents = 400, min_order_cents = 1500, zone_mi = 3, travel_min = 15`, [b]);
      await q(`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, simulated) values ($1, $2, 'enabled', true, true, true)`, [b, `acct_sim_${b}`]);
      await q(`insert into encargo_settings (business_id, city_id, dias_max, efectivo) values ($1, 'hzl', 30, true)`, [b]);
    }
    const U = await persona('Pide'), U2 = await persona('Otra'), DU = await persona('Duena');
    for (const b of [B, B2]) await q(`insert into business_members (business_id, user_id, kind, status, display_name) values ($1, $2, 'owner', 'active', 'Dueña')`, [b, DU]);
    const sec = (await q1(`insert into item_sections (business_id, module, name) values ($1, 'menu', '{"es":"Todo","en":"All"}') returning id::text`, [B])).id;
    const item = async (es) => (await q1(`insert into items (business_id, module, section_id, name, price_cents, tax_pct, channels) values ($1, 'menu', $2::bigint, $3::jsonb, 2000, 6, '{pick,dlv}') returning id::text`, [B, sec, JSON.stringify({ es, en: es })])).id;
    const POLLO = await item('Pollo'), PASTEL = await item('Pastel');
    await q(`insert into item_encargo (item_id, business_id, city_id, enabled, lead_days, campos) values ($1::bigint, $2, 'hzl', true, 2, '[]'::jsonb)`, [PASTEL, B]);
    const CASA = (await q1(`insert into user_addresses (user_id, label, street, apt, zip, city_id, is_default, geo, geo_quality) values ($1::uuid, 'casa', '118 E Broad St', '3B', '18201', 'hzl', true, st_geogfromtext('POINT(-75.9746 40.9584)'), 'numero') returning id::text`, [U])).id;
    const TAX = (await q1(`select tasa_articulo($1::bigint, 'hzl')::float as t`, [POLLO])).t;
    const pide = async (o = {}) => { // o: envio, efectivo, enc, sinAceptar
      const ef = !!o.efectivo, k = MC.cargosDe(RC, 2000, !ef), envio = o.envio ? 400 : 0, tax = Math.round(2000 * TAX / 100);
      await q(`update operations set sent_at = sent_at - interval '1 day' where user_id = $1::uuid and kind = 'order' and sent_at > now() - interval '1 day'`, [U]); // el tope de 24 horas lo prueba c4a-plazo
      const r = await PEDIR.crearPedido(U, { negocio: B, lineas: [{ item: o.enc ? PASTEL : POLLO, ch: {}, q: 1 }], cuando: 'asap', clave: crypto.randomUUID(), modo: o.envio ? 'delivery' : 'pickup', ...(o.envio ? { direccion: CASA } : {}),
        pago: ef ? { tipo: 'efectivo' } : { tipo: 'tarjeta', pm: 'pm_sim_visa_4242' }, regla: RC.regla, visto: { envio, propina: 0, total: 2000 + tax + envio + k.servicio + k.pequeno }, ...(o.enc ? { encargo: o.enc } : {}) }, 'pruebas');
      if (!r.ok) throw new Error(`no entró: ${r.msg.es}`);
      if (!o.sinAceptar) { const a = await PED.cambiarPaso(B, r.numero, 'aceptar', DU); if (!a.ok) throw new Error(`no se aceptó: ${a.msg.es}`); await L('cobros').cobrarOperacion((await est(r.numero)).id); }
      return r.numero; };

    console.log('1 · El pedido del día: negocio, cliente, cancelar');
    let n = await pide(), x = await est(n);
    ok(x.status === 'confirmed' && x.pago === 'captured', 'aceptado y cobrado', x);
    ok((await T.tardeDelCliente(U, n)) === null && (await T.tardeDelPanel(B, n)) === null && !(await CX.cancelarTardeCliente(U, n)).ok, 'antes de su hora: nada que decidir y no se cancela por aquí');
    ok(!(await propon(B, n, DU, 15)).ok, 'antes de su hora no se propone otra');
    await era(n, 1); ok((await barre()) === true, 'el barrido corre'); let a = await avisos(n, 'biz_tarde');
    ok(a.length === 1 && a[0].uid === DU && a[0].body.includes(`#${n}`) && (await avisos(n, 'ord_tardando')).length === 0, `a su hora se entera el negocio: «${a[0]?.body}»`, a);
    ok((await PED.pedidoNegocio(B, n)).vaTarde === true && /^Va tarde · era para las? /.test((await PED.pedidoNegocio(B, n)).s.es), 'la lista del panel dice que va tarde', (await PED.pedidoNegocio(B, n)).s);
    const cv = await VIVO.esperanRespuesta(B, ['pedidos'], 60).catch((e) => String(e)); ok(cv?.solos?.pedidos === 1, 'y suena en el panel abierto', cv);
    await era(n, 16); await barre(); a = await avisos(n, 'ord_tardando'); let t = await T.tardeDelCliente(U, n);
    ok(a.length === 1 && a[0].uid === U && t && !t.puede && t.desde && t.sola, `a los 15 min, el cliente: «${a[0]?.body}»`, [a, t]);
    ok(!(await CX.cancelarTardeCliente(U, n)).ok && (await est(n)).status === 'confirmed', 'a los 16 min todavía no se cancela');
    ok((await T.seguirEsperando(U, n)).ok && (await T.tardeDelCliente(U, n)).espera && (await T.tardeDelPanel(B, n)).espera, '«Seguir esperando»: lo ven los dos');
    await barre(); ok((await avisos(n, 'biz_tarde')).length === 1 && (await avisos(n, 'ord_tardando')).length === 1, 'los avisos salen una vez');
    await era(n, 31); ok((await T.tardeDelCliente(U, n)).puede, 'a los 30 min puede cancelar, aunque dijo que esperaba');
    ok(!(await CX.cancelarTardeCliente(U2, n)).ok && (await T.tardeDelCliente(U2, n)) === null && !(await T.seguirEsperando(U2, n)).ok && (await T.tardeDelPanel(B2, n)) === null && !(await propon(B2, n, DU, 15)).ok && !(await T.cerrarNoRecogido({ negocio: B2, userId: DU }, n)).ok, 'otra persona u otro negocio: nada');
    const dos = await Promise.all([CX.cancelarTardeCliente(U, n), CX.cancelarTardeCliente(U, n), CX.cancelarTardeSolo(n)]); x = await est(n);
    ok(dos.some((r) => r.ok) && x.status === 'cancelled' && x.por === 'user' && x.motivo === 'sin_listo' && x.pago === 'refunded' && x.ref === x.cobro && x.devs === 1, 'dos toques y el reloj a la vez: se cancela una vez y vuelve todo, una vez', [dos, x]);
    ok((await avisos(n, 'ord_cx_tarde')).length === 1 && (await avisos(n, 'biz_cx_tarde')).length === 1, `los dos se enteran: «${(await avisos(n, 'ord_cx_tarde'))[0]?.body}» · «${(await avisos(n, 'biz_cx_tarde'))[0]?.body}»`);
    const c1 = await CIE.cierreDelCliente(U, n); ok(c1?.tarde?.m === 'sin_listo' && c1.tarde.por === 'user' && /\$/.test(c1.dinero.es) && (await PED.pedidoNegocio(B, n)).cierreTarde?.por === 'user', 'su página y el panel dicen qué pasó y qué volvió', c1);
    ok((await q1(`select count(*)::int as n from audit_entries where action = 'pedido.cancelar_tarde' and target_id = $1`, [x.id])).n === 1, 'queda en la auditoría');
    ok(!(await PED.cambiarPaso(B, n, 'listo', DU)).ok, 'cancelado ya no se marca listo');

    console.log('2 · La otra hora');
    n = await pide(); await era(n, 5); await barre(); let p = await T.tardeDelPanel(B, n);
    ok(p.propone.length === 6 && p.propone.every((o) => /^(las?|el) /.test(o.hora.es)), 'el panel ofrece horas ya calculadas', p.propone);
    ok(!(await propon(B, n, DU, 7)).ok && !(await propon(B, n, DU, 'x')).ok && !(await propon(B, n, DU, 1440)).ok, 'una hora que no está en la lista, no');
    // COM-26 · El botón decía una hora y, entre medias, la lista avanzó cinco minutos: se manda la que decía. Lo que no salió en la lista, no.
    const o30 = p.propone.find((o) => o.min === 30), hace = (o, m) => new Date(Date.parse(o.at) - m * 60000).toISOString(), malas = [undefined, null, '', 'x', hace(o30, 20), hace(o30, 3), hace(o30, -10), '2020-01-01T10:00:00.000Z'], res = [];
    for (const v of malas) res.push((await T.proponerHora(B, n, DU, 30, v)).ok); ok(res.every((r) => !r) && !(await T.tardeDelPanel(B, n)).nueva, 'sin la hora que se vio, o con una que no estaba, no se propone nada', res);
    { const m = await pide(); await era(m, 5); const pm = await T.tardeDelPanel(B, m), v = hace(pm.propone.find((o) => o.min === 30), 5), rv = await T.proponerHora(B, m, DU, 30, v), g = await q1(`select d.new_at from operation_delays d join operations o on o.id = d.operation_id where o.number = $1`, [m]);
      ok(rv.ok && g?.new_at?.toISOString() === v, 'la lista ya avanzó cinco minutos: se guarda la hora que decía el botón', [rv, v, g]); }
    const r1 = await propon(B, n, DU, 30); t = await T.tardeDelCliente(U, n);
    ok(r1.ok && t.nueva && !t.acepto && t.puede && (await avisos(n, 'ord_otra_hora')).length === 1, `el cliente la ve y puede decir que no: «${(await avisos(n, 'ord_otra_hora'))[0]?.body}»`, [r1, t]);
    ok(!(await propon(B, n, DU, 30)).ok, 'otra encima, no: primero pasa la que propuso');
    ok(!(await T.aceptarHora(U, n, '2020-01-01 10:00')).ok && !(await T.aceptarHora(U2, n, t.visto)).ok, 'acepta solo quien pidió y solo la hora que vio');
    ok((await T.aceptarHora(U, n, t.visto)).ok && !(await T.aceptarHora(U, n, t.visto)).ok, 'la acepta, una vez'); t = await T.tardeDelCliente(U, n);
    ok(t.acepto && !t.puede && !(await CX.cancelarTardeCliente(U, n)).ok && (await avisos(n, 'biz_otra_hora_ok')).length === 1, 'aceptada: ya no se cancela y el negocio lo sabe', t);
    await era(n, 200); await avisado(n, 190); await barre(); ok((await est(n)).status === 'confirmed', 'con la otra hora por llegar, el reloj viejo no lo cancela');
    await otraFue(n, 16); ok((await T.tardeDelCliente(U, n)).puede, 'pasó también la otra: puede cancelar otra vez');
    { // Con entrega, aceptar otra hora de salida mueve la de llegada en las tres pantallas, y una segunda propuesta no suma el viaje dos veces (COM-11).
      const nd = await pide({ envio: true }), et = async () => (await q1(`select (o.details->'eta'->>'d1')::int as d1, (o.details->'eta'->>'d2')::int as d2, extract(hour from d.new_at at time zone c.timezone)::int * 60 + extract(minute from d.new_at at time zone c.timezone)::int as sale,
        extract(hour from o.ready_at at time zone c.timezone)::int * 60 + extract(minute from o.ready_at at time zone c.timezone)::int as listo from operations o join cities c on c.id = o.city_id left join operation_delays d on d.operation_id = o.id where o.number = $1`, [nd]));
      const m = (a, b) => (a - b + 1440) % 1440, a0 = await et(), viaje = m(a0.d1, a0.listo), ancho = m(a0.d2, a0.d1);
      const acepta = async (min) => { const r = await propon(B, nd, DU, min); if (!r.ok) throw new Error(r.msg.es); const antes = await et(); if (!(await T.aceptarHora(U, nd, (await T.tardeDelCliente(U, nd)).visto)).ok) throw new Error('no la aceptó'); return [antes, await et()]; };
      await mueve(nd, (c, id) => c.query(`update operations set promised_at = now() - interval '5 minutes' where id = $1`, [id])); const [p1, e1] = await acepta(30);
      ok(p1.d1 === a0.d1 && m(e1.d1, e1.sale) === viaje && m(e1.d2, e1.d1) === ancho, 'con entrega: al aceptar, la llegada es la salida nueva más el viaje; antes de aceptar no se mueve', [a0, p1, e1]);
      const hh = (x) => `${Math.floor(x / 60) % 12 || 12}:${String(x % 60).padStart(2, '0')}`, pv = await PEDIR.pedidoDe(U, nd, 'es'), pn = await PED.pedidoNegocio(B, nd);
      ok(pn.entrega.llega.startsWith(hh(e1.d1)) && pv.entrega.llega.startsWith(hh(e1.d1)), 'el panel y el cliente leen la misma llegada', [pn.entrega.llega, pv.entrega.llega]);
      await otraFue(nd, 1); const [, e2] = await acepta(45); ok(m(e2.d1, e2.sale) === viaje && m(e2.d2, e2.d1) === ancho, 'la segunda vez tampoco se alarga el viaje', e2); }
    { // Listo para recoger: su página dice hasta cuándo se guarda y qué pasa después, desde el primer momento (COM-12).
      const nl = await pide(); ok((await T.guardaDelCliente(U, nl)) === null, 'antes de estar listo no dice hasta cuándo se guarda'); if (!(await PED.cambiarPaso(B, nl, 'listo', DU)).ok) throw new Error('no se marcó listo');
      const g = await T.guardaDelCliente(U, nl); ok(/^Te lo guardan hasta /.test(g?.es) && /no se devuelve/.test(g.es) && /not refunded/.test(g.en) && (await T.guardaDelCliente(U2, nl)) === null, `listo: «${g?.es}»; solo a quien pidió`, g); }
    await barre(); ok((await avisos(n, 'biz_tarde')).length === 2 && (await avisos(n, 'ord_tardando')).length === 1, 'y se vuelve a avisar, por la hora nueva', [await avisos(n, 'biz_tarde'), await avisos(n, 'ord_tardando')]);
    ok((await propon(B, n, DU, 10)).ok, 'puede proponer una segunda'); await otraFue(n, 1); ok(!(await propon(B, n, DU, 10)).ok, 'una tercera, no');
    ok((await PED.cambiarPaso(B, n, 'listo', DU)).ok && (await T.tardeDelCliente(U, n)) === null && !(await CX.cancelarTardeCliente(U, n)).ok, 'marcado listo: ya no se cancela por tarde');

    console.log('3 · Nadie contesta: el equipo y el cierre solo');
    n = await pide(); await era(n, 61); await barre();
    let al = await alerta(n); ok(al && al.ult == null && al.detail.es.includes(`#${n}`), `a los 60 min, el equipo: «${al?.detail.es}»`, al);
    const staff = { cities: [], id: DU, puede: () => true }; ok((await ADM.pedidosSinCerrar(staff)).some((z) => z.num === n), 'sale en Transacciones');
    await era(n, 200); await barre(); ok((await est(n)).status === 'confirmed', 'si el aviso al negocio acaba de salir, todavía no se cancela');
    await avisado(n, 31); await barre(); x = await est(n);
    ok(x.status === 'cancelled' && x.por === 'system' && x.motivo === 'sin_listo' && x.pago === 'refunded' && x.ref === x.cobro && x.devs === 1, 'a las 3 h se cancela solo y vuelve todo', x);
    await barre(); al = await alerta(n); ok(al.ult === 'resuelta_sola' && (await est(n)).devs === 1, 'la alerta se cierra sola y nada se repite', al);
    ok((await q1(`select count(*)::int as n from operations where business_id = $1 and cancelled_by in ('user', 'system') and cancel_reason = 'sin_listo'`, [B])).n === 2 && Number((await q1(`select cancelados from tasa_cancelacion_negocio($1, 30)`, [B]).catch(() => ({}))).cancelados ?? -1) >= 2, 'cuentan en la tasa del negocio', await q(`select * from tasa_cancelacion_negocio($1, 30)`, [B]).catch((e) => e.message));

    console.log('4 · Con entrega y en efectivo');
    n = await pide({ envio: true }); await era(n, 31); await barre(); ok((await T.tardeDelCliente(U, n))?.puede && (await CX.cancelarTardeCliente(U, n)).ok, 'sin salir a los 30 min: se cancela'); x = await est(n);
    ok(x.motivo === 'sin_listo' && x.ref === x.cobro, 'vuelve también el envío', x);
    n = await pide({ envio: true }); await PED.cambiarPaso(B, n, 'encamino', DU); await era(n, 300); await barre(); ok((await T.tardeDelCliente(U, n)) === null && !(await CX.cancelarTardeCliente(U, n)).ok && (await est(n)).status === 'confirmed' && !(await avisos(n, 'biz_tarde')).length, 'en camino: ya no es de este reloj');
    n = await pide({ efectivo: true }); await era(n, 31); ok((await CX.cancelarTardeCliente(U, n)).ok, 'en el local también se cancela'); x = await est(n); ok(x.status === 'cancelled' && x.devs === 0 && /No se te cobró/.test((await CIE.cierreDelCliente(U, n)).dinero.es), 'y dice que no se cobró nada', await CIE.cierreDelCliente(U, n));

    n = await pide({ envio: true }); ok(!(await PED.cambiarPaso(B, n, 'listo', DU)).ok, 'sin DoorDash, un delivery del día no se marca listo'); await DD(n); ok(!(await T.tardeDelPanel(B, n))?.propone?.length, 'con DoorDash pedido no se propone otra hora');
    ok((await PED.cambiarPaso(B, n, 'listo', DU)).ok, 'con DoorDash, sí: la comida espera al Dasher'); await era(n, 200); await barre(); t = await T.tardeDelCliente(U, n);
    ok((await est(n)).status === 'confirmed' && t.dd && t.puede && !(await avisos(n, 'biz_tarde')).length && /DoorDash todavía no lo recoge/.test((await avisos(n, 'ord_tardando'))[0]?.body) && !!(await alerta(n)), 'el retraso es de DoorDash: no se cancela solo, no regaña al negocio y lo ve el equipo', [t, await avisos(n, 'ord_tardando')]);
    n = await pide({ envio: true }); await DD(n); await era(n, 200); await avisado(n, 100).catch(() => 0); await barre(); await avisado(n, 100); await mueve(n, (c, id) => c.query('update drive_deliveries set support_at = now() where operation_id = $1', [id])); await barre();
    ok((await est(n)).status === 'confirmed' && !(await q1(`select tried_at from operation_delays where operation_id = (select id from operations where number = $1)`, [n])).tried_at, 'con el viaje en soporte, el reloj no insiste');

    console.log('5 · El encargo con fecha');
    const f = await PEDIR.fechasEncargo(B, [{ item: PASTEL, q: 1 }], { userId: U }), dia = { fecha: f.dias[2].fecha, hora: '12:00' };
    n = await pide({ enc: dia }); await era(n, 31); await barre(); t = await T.tardeDelCliente(U, n);
    ok((await avisos(n, 'biz_tarde')).length === 1 && (await avisos(n, 'ord_tardando')).length === 1 && t.puede, 'a los 30 min el cliente lo sabe y puede cancelar', t);
    p = await T.tardeDelPanel(B, n); // De madrugada, «mañana a la misma hora» que ayer a las 11:31 PM es hoy: se compara el instante, no la palabra.
    const mm = await q1(`select extract(epoch from (o.scheduled_at + interval '1 day') - now())::int as s from operations o where o.number = $1`, [n]), hoyLocal = (await q1(`select ((now() + make_interval(secs => $1::int)) at time zone '${TZ}')::date = (now() at time zone '${TZ}')::date as v`, [mm.s])).v;
    ok(p.propone.some((o) => o.min === 1440 && /^el /.test(o.hora.es) === !hoyLocal), 'puede proponer mañana a la misma hora', p.propone);
    const antes = await pide({ enc: dia }); await era(antes, -120); p = await T.tardeDelPanel(B, antes); ok(p.propone.length && p.propone.every((o) => o.min >= 120) && !(await propon(B, antes, DU, 60)).ok, 'antes de su hora solo se ofrecen horas después de la prometida', p.propone);
    await era(n, 61); await barre(); ok(!(await alerta(n)), 'al equipo no a la hora'); await era(n, 181); await barre(); ok(!!(await alerta(n)) && (await est(n)).status === 'confirmed', 'sí a las 3 horas, y sigue vivo');
    await era(n, 24 * 60 + 1); await avisado(n, 24 * 60); await barre(); x = await est(n); ok(x.status === 'cancelled' && x.por === 'system' && x.ref === x.cobro && x.devs === 1, 'a las 24 h se cancela solo y vuelve todo', x);
    await mueve(n, (c, id) => c.query(`update operations set updated_at = now() - interval '1 hour' where id = $1`, [id])); await ENCS.barrerEncargosSinDevolver(); ok((await est(n)).devs === 1, 'el barrido de los encargos no devuelve otra vez');

    console.log('6 · Listo y nadie lo recoge');
    n = await pide(); await era(n, 0); await PED.cambiarPaso(B, n, 'listo', DU); let s = await T.sinRecogerDelPanel(B, n);
    ok(s && !s.puede && !(await T.cerrarNoRecogido({ negocio: B, userId: DU }, n)).ok, 'recién listo no se puede cerrar', s);
    const CIERRA = () => T.cerrarNoRecogido({ negocio: B, userId: DU }, n), rec = async () => (await avisos(n, 'ord_sin_recoger')).length, vence = async () => { await recordado(n, 61); await guarda(n, -1); };
    await barre(); ok((await rec()) === 0, 'recién listo no se le recuerda'); await listoHace(n, 16); ok(!(await CIERRA()).ok, 'sin habérselo recordado, no se cierra'); await barre(); await barre(); s = await T.sinRecogerDelPanel(B, n);
    ok((await rec()) === 1 && s.hasta && s.mas && !s.puede && !(await CIERRA()).ok, `a los 15 min se le recuerda, una vez: «${(await avisos(n, 'ord_sin_recoger'))[0]?.body}»`, s);
    await listoHace(n, 61); await recordado(n, 46); await barre(); await barre(); ok((await rec()) === 2, 'a la hora, otra vez'); await guarda(n, 29); await barre(); await barre(); ok((await rec()) === 3 && (await est(n)).status === 'confirmed' && !(await CIERRA()).ok, 'media hora antes de cerrar, la última; antes de la hora que se le dijo nadie lo cierra');
    const m1 = await T.guardarMas(B, n, DU), m2 = await T.guardarMas(B2, n, DU); s = await T.sinRecogerDelPanel(B, n); ok(m1.ok && !m2.ok && (await rec()) === 4 && !s.puede, 'el negocio le da más tiempo y se le dice; otro negocio no puede', [m1, m2, s]);
    await T.guardarMas(B, n, DU); await T.guardarMas(B, n, DU); ok(!(await T.guardarMas(B, n, DU)).ok, 'tres veces como mucho'); await guarda(n, -1); await recordado(n, 20); ok(!(await CIERRA()).ok, 'ni con la hora cumplida, si se le recordó hace un momento'); await vence(); s = await T.sinRecogerDelPanel(B, n); ok(s.puede, 'cumplida la hora, sí', s);
    let ay = await AYU.ayudaDePedido(U, n); ok(ay.puede && ay.soloNoListo, 'y puede decir «No estaba listo»', ay);
    const cr = await Promise.all([T.cerrarNoRecogido({ negocio: B, userId: DU }, n), T.cerrarNoRecogido({ negocio: B, userId: DU }, n)]); x = await est(n);
    ok(cr.every((r) => r.ok) && x.status === 'cancelled' && x.por === 'business' && x.motivo === 'no_recogido' && x.pago === 'captured' && x.ref === 0 && x.devs === 0 && !x.det.cxTarde && !x.det.cxNeg, 'el negocio lo cierra: lo cobrado se queda', [cr, x]);
    ok((await q1(`select count(*)::int as n from operation_events where operation_id = $1::bigint and kind = 'not_collected'`, [x.id])).n === 1 && (await avisos(n, 'ord_no_recogido')).length === 1, `una vez, y se le dice: «${(await avisos(n, 'ord_no_recogido'))[0]?.body}»`);
    ok(!(await CX.cancelarTardeCliente(U, n)).ok && !(await CX.cancelarTardeSolo(n)).ok && (await est(n)).ref === 0, 'después nadie lo «cancela» para que vuelva el dinero');
    ay = await AYU.ayudaDePedido(U, n); ok(ay.puede && ay.noRecogido && !(await AYU.pedirAyuda(U, n, { reason: 'frio', items: [] })).ok && (await AYU.pedirAyuda(U, n, { reason: 'nolisto', wants: 'devolver' })).ok, 'puede pedir ayuda porque no estaba listo; otros motivos, no', ay);
    n = await pide(); await era(n, 0); await PED.cambiarPaso(B, n, 'listo', DU); await listoHace(n, 25 * 60); await barre(); ok((await est(n)).status === 'confirmed' && (await rec()) === 1, 'un día después sin haberle recordado: primero se le recuerda');
    await vence(); await barre(); x = await est(n); ok(x.status === 'cancelled' && x.por === 'system' && x.motivo === 'no_recogido' && x.ref === 0, 'después se cierra solo, sin devolver', x);
    n = await pide(); await era(n, 0); await PED.cambiarPaso(B, n, 'listo', DU); await listoHace(n, 40); await barre(); await vence(); ok((await AYU.pedirAyuda(U, n, { reason: 'nolisto' })).ok && !(await T.cerrarNoRecogido({ negocio: B, userId: DU }, n)).ok, 'con la ayuda abierta no se cierra');
    await barre(); ok((await est(n)).status === 'confirmed' && !!(await alerta(n, 'reco_')), 'ni sola: lo mira el equipo', await alerta(n, 'reco_'));
    await AYU.responderAyuda(B, n, 'Sí estaba, te esperamos', DU).catch((e) => console.log(e.message)); ok(!(await T.cerrarNoRecogido({ negocio: B, userId: DU }, n)).ok, 'recién contestada, el cliente todavía puede pasarla al equipo');
    await mueve(n, async (c, id) => { await c.query(`update help_requests set reply_at = now() - interval '25 hours' where operation_id = $1`, [id]); await c.query(`update operation_delays set tried_at = now() - interval '2 hours' where operation_id = $1`, [id]); }); await barre(); x = await est(n);
    ok(x.status === 'cancelled' && x.motivo === 'no_recogido' && (await alerta(n, 'reco_')).ult === 'resuelta_sola', 'un día después de contestada, se cierra solo y la alerta también', x);
    // Con alcohol dentro: la comida se cobra y el alcohol vuelve al estante, con su parte de vuelta, una vez.
    n = await pide(); await era(n, 0); await PED.cambiarPaso(B, n, 'listo', DU); await listoHace(n, 40); const CERV = await item('Cerveza'); await q(`update items set stock_mode = 'qty', stock_left = 5 where id = $1::bigint`, [CERV]);
    await mueve(n, async (c, id) => { await c.query('update operations set alcohol = true where id = $1', [id]); await c.query(`insert into operation_lines (operation_id, item_id, name, qty, unit_price_cents, line_total_cents, tax_pct, status, alcohol_class, alcohol_ml) select operation_id, $2::bigint, '{"es":"Cerveza","en":"Beer"}'::jsonb, 2, 400, 800, 6, 'ok', 'cerveza', 355 from operation_lines where operation_id = $1 limit 1`, [id, CERV]); });
    await barre(); ok(/solo vuelve lo del alcohol/.test((await avisos(n, 'ord_sin_recoger'))[0]?.body) && !(await T.guardarMas(B, n, DU)).ok, 'con alcohol se lo dice, y no se guarda de un día para otro'); await vence(); const alz = await Promise.all([CIERRA(), CIERRA()]); await barre(); x = await est(n);
    ok(alz.every((r) => r.ok) && x.motivo === 'no_recogido' && x.ref === 848 && x.devs === 1 && (await q1(`select stock_left::int as n from items where id = $1::bigint`, [CERV])).n === 7 && (await q1(`select count(*)::int as n from operation_lines where operation_id = $1::bigint and returned_at is not null`, [x.id])).n === 1, `el alcohol vuelve al estante y se devuelve su parte: «${alz[0].dinero?.es}»`, [alz, x]);
    // Ya le habían devuelto parte a mano: el alcohol no se devuelve dos veces.
    n = await pide(); await era(n, 0); await PED.cambiarPaso(B, n, 'listo', DU); await listoHace(n, 40);
    await mueve(n, async (c, id) => { await c.query('update operations set alcohol = true where id = $1', [id]); await c.query(`insert into operation_lines (operation_id, item_id, name, qty, unit_price_cents, line_total_cents, tax_pct, status, alcohol_class, alcohol_ml) select operation_id, $2::bigint, '{"es":"Cerveza","en":"Beer"}'::jsonb, 2, 400, 800, 6, 'ok', 'cerveza', 355 from operation_lines where operation_id = $1 limit 1`, [id, CERV]); });
    const pid = (await q1(`select p.id::text from payments p join operations o on o.id = p.operation_id where o.number = $1`, [n])).id; await L('cobros').devolverPago({ paymentId: pid, centavos: 500, por: 'business', actorId: DU, motivo: 'Cerveza', idem: `t-${n}-${RUN}` });
    await barre(); await vence(); const dv = await CIERRA(); x = await est(n); ok(dv.ok && x.ref === 848, 'con $5 ya devueltos a mano, vuelve solo lo que falta del alcohol', [dv, x]);
    n = await pide({ efectivo: true }); await era(n, 0); await PED.cambiarPaso(B, n, 'listo', DU); await listoHace(n, 40); await barre(); await vence(); const e1 = await T.cerrarNoRecogido({ negocio: B, userId: DU }, n); ok(e1.ok && /No se cobró nada/.test(e1.dinero.es), 'el que se pagaba en el local: nada que cobrar', e1);
    n = await pide(); await era(n, 0); await PED.cambiarPaso(B, n, 'listo', DU); await listoHace(n, 40); await barre(); await vence(); const car = await Promise.all([PED.cambiarPaso(B, n, 'entregado', DU), T.cerrarNoRecogido({ negocio: B, userId: DU }, n)]); x = await est(n);
    ok(car.filter((r) => r.ok).length === 1 && ['done', 'cancelled'].includes(x.status), 'entregado y «nadie lo recogió» a la vez: gana uno', [car, x.status]);

    // Un encargo: el mismo día y al siguiente; se guarda hasta el cierre del día siguiente.
    n = await pide({ enc: dia }); await era(n, 0); await PED.cambiarPaso(B, n, 'listo', DU); await listoHace(n, 61); await barre(); const minHoy = (await q1(`select floor(extract(epoch from (now() at time zone '${TZ}') - date_trunc('day', now() at time zone '${TZ}')) / 60)::int as m`)).m; await recordado(n, Math.min(50, Math.max(0, minHoy - 1))) /* recordado hoy, también de madrugada */; await barre(); ok((await rec()) === 1, 'un encargo: el mismo día, un recordatorio');
    ok((await q1(`select hold_until > now() + interval '40 hours' as v from operation_delays where operation_id = $1::bigint`, [(await est(n)).id])).v, 'y se guarda hasta el día siguiente'); await recordado(n, 24 * 60); await barre(); await barre(); ok((await rec()) === 2 && (await est(n)).status === 'confirmed', 'al día siguiente, otro');
    // Analítica del equipo: lo cobrado de un encargo que nadie recogió se queda, así que cuenta en lo vendido por encargo.
    const ANA = L('admin-analitica'), bru = async () => (await ANA.dinero({ cities: [] }, 30)).encargos.bruto, b0 = await bru(), enc0 = await est(n);
    ok((await CIERRA()).ok || (await vence(), (await CIERRA()).ok), 'el encargo se cierra: nadie lo recogió'); x = await est(n);
    const tot = (await q1(`select total_cents as t from operations where number = $1`, [n])).t; ok(x.motivo === 'no_recogido' && (await bru()) === b0 - tot + (x.cobro - x.ref) && x.cobro > x.ref, 'y lo que se quedó sigue contando en lo vendido por encargo', [b0, await bru(), tot, x, enc0.status]);
    // El cierre del local: de 11 a 9 con descanso de 3 a 5, domingo cerrado (2 ene 2027 es sábado).
    await q(`update business_hours set ranges = '[["11:00","15:00"],["17:00","21:00"]]', open = weekday <> 0 where business_id = $1`, [B2]);
    const cie = async (d, k = 1) => (await q1(`select to_char(cierre_del_local($1, $2::timestamp at time zone '${TZ}', $3) at time zone '${TZ}', 'YYYY-MM-DD HH24:MI') as v`, [B2, d, k])).v;
    const cs = [await cie('2027-01-02 14:00'), await cie('2027-01-02 20:58'), await cie('2027-01-02 14:00', 2), await cie('2027-01-02 21:30'), await cie('2027-01-05 14:00', 2)];
    ok(JSON.stringify(cs) === JSON.stringify(['2027-01-02 21:00', '2027-01-02 21:00', '2027-01-04 21:00', '2027-01-04 21:00', '2027-01-06 21:00']), 'el cierre del día, sin contar el descanso; el del siguiente día que abre', cs);
    const gu = async (d, dias, alc = false, b = B2) => (await q1(`select to_char(guarda_sin_recoger($1, $2::timestamp at time zone '${TZ}', $3, 24, $4) at time zone '${TZ}', 'YYYY-MM-DD HH24:MI') as v`, [b, d, dias, alc])).v;
    const gs = [await gu('2027-01-05 14:00', 1), await gu('2027-01-05 21:05', 1), await gu('2027-01-05 21:05', 2), await gu('2027-01-05 21:05', 1, true), await gu('2027-01-05 14:00', 1, true, B), await gu('2027-01-06 01:00', 1, true, B), await gu('2027-01-03 14:00', 1)];
    ok(JSON.stringify(gs) === JSON.stringify(['2027-01-05 21:00', '2027-01-05 22:05', '2027-01-06 21:00', '2027-01-05 22:05', '2027-01-06 05:00', '2027-01-06 05:00', '2027-01-04 21:00']), 'listo después de cerrar no espera a mañana, y el alcohol no pasa la noche ni donde nunca cierran', gs);
    ok((await q1(`select cierre_del_local($1, now()) as v`, [B])).v === null, 'uno que nunca cierra: no hay cierre (vale el plazo)');

    console.log('6b · A domicilio: nadie pasa por él');
    n = await pide({ envio: true }); await era(n, 25); const REP = await persona('Repa'), drv = (await q1(`insert into delivery_drivers (business_id, city_id, user_id, display_name, kind, status) values ($1, 'hzl', $2::uuid, 'Beto', 'fixed', 'active') returning id::text`, [B, REP])).id;
    const asigna = (min) => mueve(n, async (c, id) => { await c.query('update operations set driver_id = $2::bigint where id = $1', [id, drv]); await c.query(`insert into operation_events (operation_id, kind, actor, at) values ($1, 'driver_assigned', 'member', now() - make_interval(mins => $2::int))`, [id, min]); });
    const nl = async () => (await avisos(n, 'biz_rep_no_llega')).length;
    await asigna(9); await barre(); ok((await nl()) === 0, 'asignado hace 9 minutos: todavía no'); await mueve(n, (c, id) => c.query(`update operation_events set at = now() - interval '11 minutes' where operation_id = $1 and kind = 'driver_assigned'`, [id])); await barre(); await barre();
    ok((await nl()) === 1, `a los 10 minutos, al negocio, una vez: «${(await avisos(n, 'biz_rep_no_llega'))[0]?.body}»`);
    await era(n, 31); await barre(); ok((await T.tardeDelCliente(U, n)).puede && (await avisos(n, 'ord_tardando')).length === 1, 'con repartidor que no llega, el cliente puede cancelar a los 30 minutos'); await era(n, 61); await barre(); ok(!!(await alerta(n)), 'al equipo, a la hora');
    await era(n, 181); await avisado(n, 180); await barre(); x = await est(n); ok(x.status === 'cancelled' && x.ref === x.cobro, 'a las 3 horas se cancela solo y vuelve todo', x);

    console.log('7 · Nadie contestó un pedido que se paga en el local');
    n = await pide({ efectivo: true, sinAceptar: true }); await mueve(n, (c, id) => c.query(`update operations set respond_by = now() - interval '1 minute' where id = $1`, [id])); await PED.vencer({ numero: n }); await PED.vencer({ numero: n });
    a = await avisos(n, 'ord_exp'); ok((await est(n)).status === 'expired' && a.length === 1, `se le dice, una vez: «${a[0]?.body}»`, a);

    console.log('8 · Sin punto en el mapa: el negocio o la casa de quien pide');
    const suelto = async () => PEDIR.crearPedido(U, { negocio: B, lineas: [{ item: POLLO, ch: {}, q: 1 }], cuando: 'asap', clave: crypto.randomUUID(), modo: 'delivery', direccion: CASA, pago: { tipo: 'tarjeta', pm: 'pm_sim_visa_4242' }, regla: RC.regla, visto: { envio: 400, propina: 0, total: 1 } }, 'pruebas');
    const retenidos = async () => (await q1('select (select count(*) from sim_intents)::int as s, (select count(*) from operations where user_id = $1::uuid)::int as o', [U])), r0 = await retenidos();
    await q(`update businesses set geo = null where id = $1`, [B]); let sp = await suelto(), mf = await PEDIR.menuPublico(B, 'es', U);
    ok(!sp.ok && sp.msg.es === 'Este negocio todavía no puede entregar a domicilio.' && sp.msg.en === "This business can't deliver yet.", 'el negocio sin punto y la casa bien ubicada: lo dice del negocio, no de su dirección', sp);
    ok(!!mf && !mf.estado.modes.includes('delivery') && mf.estado.modes.includes('pickup') && !mf.estado.dlv, 'y ni la página ni Pagar ofrecen la entrega; recoger sigue', mf?.estado?.modes);
    await q(`update businesses set geo = st_geogfromtext('POINT(-75.9746 40.9584)') where id = $1`, [B]); await q(`update user_addresses set geo = null where id = $1::uuid`, [CASA]); sp = await suelto();
    ok(!sp.ok && /^No encontramos tu dirección en el mapa/.test(sp.msg.es), 'al revés, la casa sin punto: ahí sí se le pide revisar su dirección', sp); ok(JSON.stringify(await retenidos()) === JSON.stringify(r0), 'en ninguno se retuvo ni se guardó nada');
  } catch (e) { fallas++; console.log('  ✗ excepción:', e && e.stack || e); }
  finally { await db.query(`update businesses set status = 'suspended' where id = any($1::text[])`, [[B, B2]]).catch(() => undefined); await db.end().catch(() => undefined); }
  console.log(`\n${fallas ? '✗' : '✓'} c6-tarde-base: ${checks - fallas}/${checks}`);
  process.exit(fallas ? 1 : 0);
})();
