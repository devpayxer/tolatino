// Equipo E-4 (docs/diseno/plan/carril-equipo.md) · Nada queda a nombre de quien ya no está: quitar (pasar, dejar por asignar, cancelar), soltar sin quitar, salirse, y las vías sin pantalla.
// Acciones reales del panel con sesiones reales; datos propios, vale dos veces seguidas. Uso: node pruebas/e2e/equipo-quitar.cjs
const crypto = require('crypto');
const { panelAcciones } = require('../lib/panel-acciones.cjs');
const P = panelAcciones(), { q1, db } = P;
let malas = 0;
const ok = (c, m, x) => { if (c) return console.log('  ✓', m); malas++; console.log('  ✗', m + (x === undefined ? '' : ' · ' + JSON.stringify(x))); };
(async () => {
  try {
    const u = {}; for (const k of ['duena', 'luz', 'meche', 'ana', 'estela', 'solo', 'jefa', 'c1', 'c2']) u[k] = await P.persona(k);
    const N = (await P.negocio('NEG-BELL', u.duena, 'Salón Quitar')).id;
    await db.query(`insert into business_hours (business_id, weekday, open, ranges, module) select $1, d, true, '[["00:00","24:00"]]'::jsonb, '' from generate_series(0, 6) d on conflict do nothing`, [N]);
    const m = {}, pon = async (k, L) => { m[k] = await P.equipoCon(N, u[k], L, k[0].toUpperCase() + k.slice(1)); await q1(`update business_members set show_on_page = true, takes_bookings = true, same_as_business_hours = true where id = $1::uuid returning id`, [m[k]]); };
    for (const [k, L] of [['meche', ['ord']], ['ana', ['ord']], ['estela', ['ord']], ['solo', ['ord']], ['jefa', ['team']]]) await pon(k, L);
    let h = 0;
    const cita = async (mid, st = 'confirmed', cli = 'c1', o = {}) => { const num = `C-${crypto.randomInt(1e8, 1e9)}`; h += 60;
      await q1(`insert into operations (number, kind, city_id, business_id, user_id, member_id, status, status_detail, pay_mode, details, scheduled_at, duration_min, client_key, respond_by) values ($1, 'appointment', 'hzl', $2, $3, $4::uuid, $5, $6, 'app', '{"svc":{"es":"Corte","en":"Cut"}}'::jsonb, ((now() at time zone 'America/New_York')::date + 3 + time '08:00' + make_interval(mins => $7)) at time zone 'America/New_York', 30, gen_random_uuid(), now() + interval '5 hours') returning id`, [num, N, u[cli], mid, st, o.det ?? null, h]);
      return num; };
    const de = async (num) => (await q1(`select o.status as st, o.member_id::text as mid, (select status from change_proposals p where p.operation_id = o.id order by p.id desc limit 1) as prop, (select count(*)::int from cita_relevos r where r.operation_id = o.id) as rel from operations o where o.number = $1`, [num]));
    const E = P.equipo, C = P.accion('app/panel/acciones-citas'), R = P.accion('lib/citas-relevo'), como = (k) => P.sesion(u[k]);
    const act = async (k) => (await q1(`select status from business_members where id = $1::uuid`, [m[k]])).status;
    const leLlego = async (num, tpl) => (await q1(`select count(*)::int as n from notifications where ref_id = $1 and tpl = $2 and user_id = any($3::uuid[])`, [num, tpl, [u.c1, u.c2]])).n;

    // 1 · Sin elegir no se quita; y se ve lo que tiene
    const a1 = await cita(m.meche), a2 = await cita(m.meche, 'pending', 'c2'), a3 = await cita(m.meche);
    await q1(`insert into change_proposals (operation_id, kind, proposed, side, respond_by) select id, 'time', '{"ymd":"2030-01-01","m":600}'::jsonb, 'business', now() + interval '1 day' from operations where number = $1 returning id`, [a3]);
    await como('duena');
    let r = await E.equipoTiene(N, m.meche); ok(r?.citas === 3 && r.clientes === 2 && r.empezadas === 0 && r.aQuien.some((p) => p.id === m.ana), 'antes de quitar se ve: 3 citas de 2 clientes, y a quién dárselas', r);
    // 1b · Quitar sin elegir (unión con Belleza): queda saliendo, con su acceso cortado, hasta que no le quede ninguna
    await pon('luz', ['ord']); const l1 = await cita(m.luz), l2 = await cita(m.luz, 'confirmed', 'c2', { det: 'work' });
    const luz = () => q1(`select status as st, leaving is not null as sale, takes_bookings as recibe, cardinality(panel_access) as partes, exists (select 1 from equipo_hoy e where e.member_id = m.id) as hoy from business_members m where id = $1::uuid`, [m.luz]);
    await como('jefa'); r = await E.equipoQuitar(N, m.luz); ok(!r.ok && !(await luz()).sale, 'quien no tiene lo que Luz tiene tampoco la puede sacar sin elegir', r);
    await como('duena'); r = await E.equipoQuitar(N, m.luz); let z = await luz();
    ok(r.ok && r.saliendo && z.st === 'active' && z.sale && !z.recibe && z.partes === 0 && !z.hoy, 'sin elegir: queda saliendo, no recibe citas y ya no es del equipo', [r, z]);
    ok((await de(l1)).mid === m.luz && (await de(l1)).st === 'confirmed', 'sus citas siguen en pie, para decidirlas una por una');
    await como('luz'); ok((await P.accion('lib/panel').accesoPanel(N, 'ord')) === null, 'su panel de este negocio ya no abre'); await como('duena');
    r = await E.equipoPermisos(N, m.luz, ['ord']); ok(!r.ok && (await luz()).partes === 0, 'a quien está saliendo no se le devuelve el acceso', r);
    r = await E.equipoMostrar(N, m.luz, true); ok(!r.ok, 'ni vuelve a salir en la página', r);
    const TS = P.accion('lib/equipo-salida').terminarSalidas; await q1(`update operations set status = 'cancelled' where number = $1 returning id`, [l1]); await TS(N);
    ok((await luz()).st === 'active', 'con un trabajo empezado todavía no sale: no quedaría nadie a quien preguntarle');
    await q1(`update operations set status_detail = 'done', status = 'done' where number = $1 returning id`, [l2]); await TS(N); z = await luz(); ok(z.st === 'removed' && !z.sale, 'cerrada la última, sale del equipo', z);
    // 1c · Si quien está saliendo pasa a ser dueño, ya no sale, y la baja a medias no se la lleva
    const V2 = (await P.negocio('NEG-BELL', u.duena, 'Salón Cambia')).id, e2 = await P.equipoCon(V2, u.estela, ['ord'], 'Estela');
    const e2c = `C-${crypto.randomInt(1e8, 1e9)}`; await q1(`insert into operations (number, kind, city_id, business_id, user_id, member_id, status, pay_mode, details, scheduled_at, duration_min, client_key) values ($1, 'appointment', 'hzl', $2, $3, $4::uuid, 'confirmed', 'app', '{"svc":{"es":"Corte","en":"Cut"}}'::jsonb, now() + interval '3 days', 30, gen_random_uuid()) returning id`, [e2c, V2, u.c1, e2]);
    r = await E.equipoQuitar(V2, e2); ok(r.ok && r.saliendo, 'Estela queda saliendo del otro negocio', r);
    { const c = await db.connect(); try { await c.query('begin'); await c.query(`select 1 from businesses where id = $1 for update`, [V2]); await P.accion('lib/negocio-cambios').ponerDueno(c, V2, u.estela, 'transfer', null); await c.query('commit'); } catch (x) { await c.query('rollback'); throw x; } finally { c.release(); } }
    await q1(`update operations set status = 'cancelled' where number = $1 returning id`, [e2c]); await TS(V2);
    z = await q1(`select m.status as st, m.leaving is not null as sale, exists (select 1 from equipo_hoy e where e.member_id = m.id and e.kind = 'owner') as hoy from business_members m where id = $1::uuid`, [e2]); ok(z.st === 'active' && !z.sale && z.hoy, 'ya es la dueña: tiene su panel y no la saca la baja a medias', z);
    // 2 · Pasarlas
    r = await E.equipoQuitar(N, m.meche, { que: 'pasar', a: m.ana }); ok(r.ok && r.hecho.pasadas === 3 && (await act('meche')) === 'removed', 'pasárselas a Ana y quitar a Meche', r);
    let x = [await de(a1), await de(a2), await de(a3)]; ok(x.every((z) => z.mid === m.ana), 'las tres son de Ana', x);
    ok(x[0].st === 'confirmed' && x[1].st === 'pending' && x[2].prop === 'declined', 'la confirmada sigue confirmada, la pendiente pendiente y la hora propuesta se cierra', x);
    await R.barrerRelevos(a1); await R.barrerRelevos(a1); ok((await leLlego(a1, 'cita_pasada')) === 1, 'al cliente se le dice una sola vez quién lo atiende');
    // 3 · Por asignar
    const b1 = await cita(m.ana, 'confirmed', 'c2');
    r = await E.equipoQuitar(N, m.ana, { que: 'soltar' }); ok(r.ok && r.hecho.sueltas === 4, 'dejarlas por asignar', r);
    x = await de(b1); ok(x.mid === null && x.st === 'confirmed' && x.rel === 1, 'la cita sigue en pie, sin nadie', x);
    ok(!(await q1(`select 1 as x from operations o join business_members z on z.id = o.member_id where o.business_id = $1 and z.status <> 'active' and o.status in ('pending', 'change_proposed', 'confirmed')`, [N])), 'nada vivo a nombre de quien se fue');
    await R.barrerRelevos(b1); ok((await leLlego(b1, 'cita_por_asignar')) === 0, 'con tiempo por delante, el aviso espera a que se asigne');
    x = (await P.accion('lib/citas-panel').citasVivas(N)).find((z) => z.numero === b1); ok(x?.porAsignar === true && x.st === 'ok', 'Hoy la recibe marcada «por asignar», aunque sea para otro día', x);
    r = await C.citaPasar(N, b1, m.estela); ok(!r.ok, 'por asignar no se «pasa»: se asigna', r);
    r = await C.citaResponder(N, a2, 'confirmar'); ok(!r.ok && (await de(a2)).st === 'pending', 'no se confirma sin decir quién la atiende', r);
    r = await C.citaParaAsignar(N, b1); ok(r.ok && r.L.some((p) => p.id === m.estela) && !r.L.some((p) => p.id === m.ana), 'se ofrece a quien está libre, no a quien se fue', r);
    r = await C.citaAsignar(N, b1, m.meche); ok(!r.ok, 'no se le pone a quien ya no está', r);
    r = await C.citaAsignar(N, b1, m.estela); ok(r.ok && (await de(b1)).mid === m.estela && (await leLlego(b1, 'cita_pasada')) === 1, 'se le asigna a Estela y al cliente se le dice', r);
    r = await C.citaAsignar(N, b1, m.solo); ok(!r.ok, 'la que ya tiene persona no se «asigna» otra vez', r);
    r = await C.citaAsignar(N, a2, m.estela); r = await C.citaResponder(N, a2, 'confirmar'); ok(r.ok && (await de(a2)).st === 'confirmed', 'ya con alguien, se confirma', r);
    // 4 · La base no deja poner a quien no está
    let e = null; try { await db.query(`update operations set member_id = $2::uuid where number = $1`, [b1, m.meche]); } catch (z) { e = z; } ok(/cita_sin_quien/.test(String(e?.message)), 'la base rechaza una cita viva a nombre de quien no está', String(e?.message));
    // 5 · Permisos: quien maneja el equipo sin llevar Hoy no decide citas; quien no lo maneja, nada
    await como('jefa'); r = await E.equipoQuitar(N, m.solo, { que: 'soltar' }); ok(!r.ok, 'quien no tiene lo que esa persona tiene no la quita', r);
    await q1(`update business_members set panel_access = '{}' where id = $1::uuid returning id`, [m.estela]);
    r = await E.equipoQuitar(N, m.estela, { que: 'cancelar' }); ok(!r.ok && (await act('estela')) === 'active' && (await de(b1)).st === 'confirmed', 'sin Hoy no decide qué pasa con las citas', r);
    await como('solo'); r = await E.equipoTiene(N, m.estela); ok(r === null, 'quien no maneja el equipo no ve lo que tiene otra persona', r);
    // 6 · Soltar sin quitar (dejó de abrir Hoy)
    await como('duena'); r = await E.equipoSoltar(N, m.estela, { que: 'pasar', a: m.solo }); ok(r.ok && r.hecho.pasadas === 2 && (await act('estela')) === 'active' && (await de(b1)).mid === m.solo, 'sin quitarla, sus citas pasan a otra persona', r);
    // 7 · Un trabajo empezado no se deja a medias
    const t1 = await cita(m.solo, 'confirmed', 'c1', { det: 'work' });
    r = await E.equipoQuitar(N, m.solo, { que: 'soltar' }); ok(!r.ok && (await act('solo')) === 'active', 'con un trabajo empezado, primero se cierra o se pasa', r);
    await q1(`update operations set status_detail = null where number = $1 returning id`, [t1]);
    // 8 · Cancelar
    r = await E.equipoQuitar(N, m.solo, { que: 'cancelar' }); ok(r.ok && r.hecho.canceladas >= 3 && (await de(t1)).st === 'cancelled' && (await leLlego(t1, 'cita_biz_cx')) === 1, 'cancelarlas: se cancelan y se avisa', r);
    // 8b · Con dinero de por medio: se ve, y sin Cobros no se cancela (payments está protegida por fila: antes se leía sin decir quién pide y siempre salía «sin dinero»)
    await pon('ana', ['ord']); await q1(`update business_members set panel_access = '{team,ord}' where id = $1::uuid returning id`, [m.jefa]);
    const d1 = await cita(m.ana);
    await q1(`insert into payments (operation_id, user_id, business_id, city_id, kind, method, stripe_payment_intent, amount_cents, held_cents, fee_cents, status, held_at, captured_at, simulated) select id, user_id, business_id, city_id, 'deposit', 'card', 'pi_sim_' || md5(random()::text), 1000, 1000, 0, 'captured', now(), now(), true from operations where number = $1 returning id`, [d1]);
    await como('duena'); r = await E.equipoTiene(N, m.ana); ok(r?.conDinero === 1 && r.silla === 0, 'se ve que una tiene dinero de por medio', r);
    await como('jefa'); r = await E.equipoQuitar(N, m.ana, { que: 'cancelar' }); ok(!r.ok && /Cobros/.test(r.mensaje.es) && (await de(d1)).st === 'confirmed' && (await act('ana')) === 'active', 'sin Cobros no se cancela una cita con depósito', r);
    r = await E.equipoQuitar(N, m.ana, { que: 'pasar', a: m.estela }); ok(r.ok && (await de(d1)).mid === m.estela, 'pasarla sí: el depósito sigue en la cita', r);
    // 9 · Salirse
    await como('duena'); await E.equipoSoltar(N, m.estela, { que: 'soltar' }); const s1 = await cita(m.estela);
    const hilo = await P.accion('lib/mensajes').enviarCliente(u.c1, N, 'Hola'); await q1(`update chat_threads set assigned_user_id = $2::uuid where id = $1::bigint returning id`, [hilo.id, u.estela]);
    await como('duena'); r = await E.equipoSalir(N); ok(!r.ok, 'quien es dueño no puede salirse', r);
    await como('estela'); r = await E.equipoSalir(N); ok(r.ok && (await act('estela')) === 'removed' && (await de(s1)).mid === null, 'Estela sale por su cuenta y su cita queda por asignar', r);
    ok((await q1(`select assigned_user_id as a from chat_threads where id = $1::bigint`, [hilo.id])).a === null, 'su conversación queda para el equipo');
    ok(!!(await q1(`select 1 as x from notifications where user_id = $1 and tpl = 'biz_equipo_salio' and body::text like '%1%'`, [u.duena])), 'la dueña lo sabe, con cuántas citas quedan');
    r = await P.accion('lib/panel').accesoPanel(N, 'ord'); ok(r === null, 'su panel de este negocio ya no abre', r);
    r = await E.equipoSalir(N); ok(!r.ok, 'dos veces no hace nada', r);
    // 10 · Una vía sin pantalla (reclamo, unión, cuenta borrada): lo mismo, y con la cita cerca se avisa ya
    await pon('meche', ['ord']); const z1 = await cita(m.meche); await q1(`update operations set scheduled_at = now() + interval '5 hours' where number = $1 returning id`, [z1]);
    await q1(`update business_members set status = 'removed', removed_reason = 'claim', removed_at = now() where id = $1::uuid returning id`, [m.meche]);
    ok((await de(z1)).mid === null, 'por un reclamo, también se suelta', await de(z1)); await R.barrerRelevos(z1); await R.barrerRelevos(z1); ok((await leLlego(z1, 'cita_por_asignar')) === 1, 'y al cliente se le dice, una vez');
    // 10b · Revisión del 24 dic: por asignar no se marca «Llegó» ni «No llegó»; si nadie la tomó y su hora pasó, se cancela y se devuelve
    // `real`: el cobro existe en la pasarela simulada; sin él, la devolución la rechaza (como un cobro que el banco ya no deja devolver)
    const pago = async (num, real = true) => { const pi = 'pi_sim_eq_' + num.replace(/\W/g, '');
      if (real) await q1(`insert into sim_intents (id, amount_cents, destination, status, captured_cents, card) values ($1, 1000, $2, 'succeeded', 1000, 'pm_sim_visa_4242') returning id`, [pi, 'acct_sim_' + N]);
      return q1(`insert into payments (operation_id, user_id, business_id, city_id, kind, method, stripe_payment_intent, amount_cents, held_cents, fee_cents, status, card_brand, card_last4, held_at, captured_at, simulated) select id, user_id, business_id, city_id, 'deposit', 'card', $2, 1000, 1000, 0, 'captured', 'visa', '4242', now(), now(), true from operations where number = $1 returning id::text`, [num, pi]); };
    const hace2 = (num, h) => q1(`update operations set scheduled_at = now() - make_interval(hours => $2) where number = $1 returning id`, [num, h]);
    await pon('meche', ['ord']); const w1 = await cita(m.meche); await pago(w1); await como('duena');
    r = await E.equipoSoltar(N, m.meche, { que: 'soltar' }); await hace2(w1, 1);
    r = await C.citaResponder(N, w1, 'nollego'); ok(!r.ok && (await de(w1)).st === 'confirmed', 'sin nadie, no se marca «No llegó» (se quedaría el depósito)', r);
    r = await C.citaResponder(N, w1, 'llego'); ok(!r.ok, 'ni «Llegó»', r);
    r = await C.citaAsignar(N, w1, m.meche); ok(r.ok, 'aunque la hora pasó, se dice quién la atendió', r); r = await C.citaResponder(N, w1, 'llego'); ok(r.ok, 'y entonces sí se marca', r);
    const w2 = await cita(m.meche); await E.equipoTiene(N, m.meche); await hace2(w2, 1);
    r = await E.equipoQuitar(N, m.meche, { que: 'soltar' }); ok(!r.ok && (await act('meche')) === 'active', 'una de una hora que ya pasó se marca primero', r);
    const w3 = await cita(m.meche); await pago(w3); await hace2(w3, 200); await hace2(w2, 200);
    await q1(`update business_members set status = 'removed', removed_reason = 'claim', removed_at = now() where id = $1::uuid returning id`, [m.meche]);
    await R.barrerRelevos(w3); x = await de(w3); const pg = await q1(`select p.status, p.refunded_cents as d from payments p join operations o on o.id = p.operation_id where o.number = $1`, [w3]);
    ok(x.st === 'cancelled' && pg.d === 1000, 'por asignar y su hora pasó hace mucho: se cancela y se devuelve completa', [x, pg]);
    const dd = (await P.db.query(`select d.idem_key as k, d.status as st from refund_dues d join operations o on o.id = d.operation_id where o.number = $1`, [w3])).rows, rr = (await q1(`select count(*)::int as n from refunds r join payments p on p.id = r.payment_id join operations o on o.id = p.operation_id where o.number = $1`, [w3])).n;
    ok(dd.length === 1 && dd[0].k === `cbx-${w3}` && dd[0].st === 'done' && rr === 1, 'una sola deuda y una sola devolución', [dd, rr]);
    const w4 = await cita(null); await pago(w4); await q1(`update operations set status_detail = 'work' where number = $1 returning id`, [w4]); await hace2(w4, 200);
    await q1(`insert into cita_relevos (operation_id, business_id, city_id, de_member, causa) select id, business_id, city_id, $2::uuid, 'salio' from operations where number = $1 returning id`, [w4, m.meche]);
    await R.barrerRelevos(w4); x = await de(w4); ok(x.st === 'confirmed' && (await q1(`select p.refunded_cents as d from payments p join operations o on o.id = p.operation_id where o.number = $1`, [w4])).d === 0, 'un trabajo ya empezado no se cancela solo ni se devuelve: lo decide el negocio', x);
    // 10c · Una devolución que no sale: queda anotada, la persona no se quita, y al volver el dinero sí
    await pon('ana', ['ord']); await como('duena'); const f1 = await cita(m.ana); await pago(f1, false);
    r = await E.equipoQuitar(N, m.ana, { que: 'cancelar' }); ok(!r.ok && (await act('ana')) === 'active', 'cancelarlas con una devolución que la pasarela rechaza: no se quita y se dice', r);
    await R.barrerRelevos(); r = await E.equipoQuitar(N, m.ana, { que: 'cancelar' }); ok(!r.ok && /devolución/.test(r.mensaje.es) && (await act('ana')) === 'active', 'con una devolución sin salir, la persona no se quita (tampoco al segundo intento)', r);
    r = await E.equipoQuitar(N, m.ana); ok(r.ok && r.saliendo && (await act('ana')) === 'active', 'sin elegir queda saliendo: pierde el acceso y espera a que la devolución salga', r);
    await q1(`update payments set status = 'refunded', refunded_cents = amount_cents where operation_id = (select id from operations where number = $1) returning id`, [f1]);
    await q1(`update refund_dues set next_at = now() - interval '1 minute', created_at = now() - interval '5 minutes' where operation_id = (select id from operations where number = $1) returning id`, [f1]); await P.accion('lib/devolucion-sola').barrerDeudas();
    await TS(N); ok((await act('ana')) === 'removed', 'al volver el dinero, sí');
    // 10c2 · Quien cancela tarde una cita por asignar no pierde el depósito: quien la llevaba se fue
    await pon('luz', ['ord']); const k1 = await cita(m.luz), k2 = await cita(m.luz); await pago(k1); await pago(k2); await hace2(k1, -1); await hace2(k2, -1); for (const k of [k1, k2]) await q1(`update operations set deposit_cents = 1000, sent_at = now() - interval '9 days', answered_at = now() - interval '8 days', confirmed_at = now() - interval '8 days' where number = $1 returning id`, [k]);
    await como('duena'); await q1(`update operations set member_id = null where number = $1 returning id`, [k1]); await q1(`insert into cita_relevos (operation_id, business_id, city_id, de_member, causa) select id, business_id, city_id, $2::uuid, 'soltada' from operations where number = $1 returning id`, [k1, m.luz]);
    const cx = P.accion('lib/citas-flujo').citaCliente, vuelto = async (n) => (await q1(`select p.refunded_cents as d from payments p join operations o on o.id = p.operation_id where o.number = $1`, [n])).d;
    r = await cx(u.c1, k1, 'cancelar', undefined, 'user', 0); ok(r.ok && (await vuelto(k1)) === 1000, 'por asignar y a una hora: cancelar devuelve todo', r);
    r = await cx(u.c1, k2, 'cancelar', undefined, 'user', 1000); ok(r.ok && (await vuelto(k2)) === 0, 'con quien la atiende, a una hora, sigue la regla de siempre', r);
    // 10c3 · Una cita suya ya cancelada cuya devolución se debe: queda saliendo hasta que el dinero salga
    const k3 = await cita(m.luz); await pago(k3, false); r = await E.equipoQuitar(N, m.luz); ok(r.ok && r.saliendo, 'Luz queda saliendo', r);
    r = await P.accion('lib/citas-negocio').cancelarCitaNegocio(N, k3, 'No podemos', u.duena, true); await TS(N); ok((await de(k3)).st === 'cancelled' && (await act('luz')) === 'active', 'cancelada su última cita con la devolución rechazada, todavía no sale', r);
    await q1(`update refund_dues set status = 'done', done_at = now() where operation_id = (select id from operations where number = $1) returning id`, [k3]); await q1(`update payments set status = 'refunded', refunded_cents = amount_cents where operation_id = (select id from operations where number = $1) returning id`, [k3]);
    await TS(N); ok((await act('luz')) === 'removed', 'cuando el dinero sale, sale ella también');
    // 10d · El archivo de sus datos no trae los avisos del negocio que ya no puede ver
    await q1(`insert into notifications (user_id, tpl, title, body, ref_kind, ref_id, member_id) select $1::uuid, 'biz_cita', '{"es":"x","en":"x"}', '{"es":"Rosa pidió","en":"Rosa"}', 'business', $2, $3::uuid returning id`, [u.ana, N, m.ana]).catch((e) => ok(false, 'sembrar el aviso', String(e.message)));
    const Q = (await P.accion('lib/datos/exportar').datosDeCuenta(u.ana)).find((z) => z.tabla === 'notifications'), fila = await db.query(Q.sql, Q.args); ok(!fila.rows.some((z) => z.member_id === m.ana), 'su archivo de datos no trae avisos de un negocio donde ya no está');
    // 11 · Quitar a alguien no vende dos veces: la cita por asignar guarda su lugar en «Cualquiera», y elegir a una persona sigue igual
    const V = (await P.negocio('NEG-BELL', u.duena, 'Salón Lugar')).id;
    await db.query(`insert into business_hours (business_id, weekday, open, ranges, module) select $1, d, true, '[["00:00","24:00"]]'::jsonb, '' from generate_series(0, 6) d on conflict do nothing`, [V]);
    const svc = (await q1(`insert into items (business_id, module, name, price_cents, duration_min, sell, status) values ($1, 'svc', '{"es":"Corte","en":"Cut"}', 3000, 30, true, 'live') returning id::text`, [V])).id, v = {};
    for (const k of ['meche', 'ana', 'estela']) { v[k] = await P.equipoCon(V, u[k], ['ord'], k); await q1(`update business_members set show_on_page = true, takes_bookings = true, same_as_business_hours = true where id = $1::uuid returning id`, [v[k]]); }
    await q1(`update business_members set takes_bookings = false where business_id = $1 and kind = 'owner' returning id`, [V]);
    const hace = (k) => db.query(`insert into staff_services (member_id, item_id) values ($1::uuid, $2::bigint)`, [v[k], svc]); await hace('meche'); await hace('ana');
    const HC = P.accion('lib/citas').horasCita, libreA = async (con) => (await HC(V, { svc, opts: {}, adds: [], con, i: 3 }))?.grupos.flatMap((g) => g.sl).find((z) => z.m === 600)?.free;
    const cv = `C-${crypto.randomInt(1e8, 1e9)}`;
    await q1(`insert into operations (number, kind, city_id, business_id, user_id, member_id, status, pay_mode, details, scheduled_at, duration_min, client_key) values ($1, 'appointment', 'hzl', $2, $3, $4::uuid, 'confirmed', 'app', jsonb_build_object('svcId', $5::text, 'svc', '{"es":"Corte","en":"Cut"}'::jsonb), ((now() at time zone 'America/New_York')::date + 3 + time '10:00') at time zone 'America/New_York', 30, gen_random_uuid()) returning id`, [cv, V, u.c1, v.meche, svc]);
    ok((await libreA('any')) === true, 'con Meche ocupada, a las 10 queda Ana');
    await como('duena'); r = await E.equipoQuitar(V, v.meche, { que: 'soltar' }); ok(r.ok && r.hecho.sueltas === 1, 'Meche sale y su cita de las 10 queda por asignar', r);
    ok((await libreA('any')) === false, 'a las 10 «Cualquiera» ya no ofrece: Ana es para la cita por asignar'); ok((await libreA(v.ana)) === true, 'quien pide a Ana la sigue viendo');
    await hace('estela'); ok((await libreA('any')) === true, 'con una persona más, vuelve a haber lugar');
    await C.citaAsignar(V, cv, v.ana); ok((await de(cv)).mid === v.ana && (await libreA('any')) === true, 'asignada a Ana, queda el lugar de la otra');
  } catch (e) { malas++; console.log('  ✗', String(e?.stack ?? e).slice(0, 900)); }
  finally { await P.cerrarSesiones().catch(() => undefined); await db.end().catch(() => undefined); }
  console.log(malas ? `✗ equipo-quitar: ${malas} fallo(s)` : 'OK equipo-quitar'); process.exit(malas ? 1 : 0);
})();
