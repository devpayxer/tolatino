// 24 dic (E-6 · docs/diseno/plan/carril-equipo.md) · «Mis citas»: quien solo abre las suyas ve y mueve las suyas y nada más. Acciones, base y barrido reales, con sesiones reales.
//   lo que sale del servidor, llave por llave; cada paso que no le toca; la carrera de perder la cita a mitad; los avisos, una vez cada uno; la pantalla en teléfono y computadora.
// Datos propios (vale dos veces seguidas). Uso: node pruebas/e2e/mis-citas.cjs   (PRUEBAS_CAPTURAS=<carpeta> guarda las pantallas)
const ENT = require('../lib/entorno.cjs'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const { panelAcciones } = require('../lib/panel-acciones.cjs');
const P = panelAcciones(), { q1, db } = P, B = ENT.B, CAP = process.env.PRUEBAS_CAPTURAS || '';
if (CAP) fs.mkdirSync(CAP, { recursive: true });
let malas = 0;
const ok = (c, m, x) => { if (c) return console.log('  ✓', m); malas++; console.log('  ✗', m + (x === undefined ? '' : ' · ' + JSON.stringify(x))); };
const crudo = async (f) => { const k = await db.connect(); try { return await f(k); } finally { k.release(); } };
(async () => {
  const negocios = []; let br;
  try {
    const Q = P.accion('lib/citas-quien'), MI = P.accion('app/panel/acciones-mias'), PC = P.accion('app/panel/acciones-citas'), E = P.equipo, EP = P.accion('lib/equipo-partes'), PN = P.accion('lib/panel');
    const u = {}; for (const [k, n] of [['duena', 'Rosa'], ['ana', 'Ana'], ['luis', 'Luis'], ['jefa', 'Carmen'], ['cli', 'Marta'], ['otra', 'Julia']]) u[k] = await P.persona(n);
    const nuevo = async (cat, nombre, subs = null) => { const n = await P.negocio(cat, u.duena, nombre); negocios.push(n.id);
      await q1(`update business_members set panel_access = '{all}' where id = $1::uuid returning id`, [n.miembro]); await q1(`update businesses set modules_on = '{svc,citas}', owner_user_id = $2, subcategory_ids = coalesce($3::text[], subcategory_ids) where id = $1 returning id`, [n.id, u.duena, subs]); return n.id; };
    // Lo de «dentro de un rato» no pasa de la medianoche de la ciudad: mañana no se puede marcar, y la prueba corre a cualquier hora.
    const hoyMismo = async (min) => (min <= 0 || min > 60 ? min : Math.max(0, Math.min(min, (await q1(`select floor(extract(epoch from (date_trunc('day', now() at time zone timezone) + interval '1 day') - (now() at time zone timezone)) / 60)::int - 1 as m from cities where id = 'hzl'`)).m)));
    const cita = async (n, mid, enMin, o = {}) => { const min = await hoyMismo(enMin), num = 'C-' + (await q1(`select nextval('operations_appt_seq')::text as n`)).n;
      await q1(`insert into operations (number, kind, city_id, business_id, user_id, member_id, status, status_detail, scheduled_at, duration_min, buffer_min, details, subtotal_cents, total_cents, deposit_cents, pay_mode, confirmed_at, answered_at, done_at, customer_note, client_key, is_test)
        values ($1, 'appointment', 'hzl', $2, $3, $4, $5, $6, date_trunc('minute', now()) + make_interval(mins => $7), 45, 0, $8::jsonb, 7777, 7777, 0, 'local', now(), now(), case when $5 = 'done' then now() - make_interval(days => $10) end, $9, gen_random_uuid(), true) returning id`,
        [num, n, u.cli, mid, o.st ?? 'confirmed', o.paso ?? null, min, JSON.stringify({ svc: { es: 'Corte y barba', en: 'Haircut and beard' }, sms: true, opts: [{ g: { es: 'Largo', en: 'Length' }, o: { es: 'Corto', en: 'Short' }, p: 1234 }], ...(o.det ?? {}) }), o.nota ?? 'Soy alérgica al látex', o.dias ?? 0]); return num; };
    const est = (n) => q1(`select status, status_detail as d, member_id::text as mid from operations where number = $1`, [n]);
    const S = await nuevo('NEG-BELL', 'Barbería El Corte'), como = (k) => P.sesion(u[k]), marca = async (k, n, num, paso, a) => { await como(k); return MI.miCitaMarcar(n, num, paso, a); };

    // Dar el puesto
    const ana = await P.equipoCon(S, u.ana, [], 'Ana Ruiz'), luis = await P.equipoCon(S, u.luis, ['own'], 'Luis Paz'), jefa = await P.equipoCon(S, u.jefa, ['ord', 'team'], 'Carmen Gil');
    await crudo((k) => k.query(`update business_members set same_as_business_hours = true where business_id = $1`, [S]));
    await como('jefa'); let r = await E.equipoPermisos(S, ana, ['own']);
    ok(r.ok && (await q1(`select panel_access as p from business_members where id = $1::uuid`, [ana])).p.join() === 'own', 'quien lleva «Hoy y pedidos» y Equipo puede dar «Mis citas»', r);
    r = await E.equipoPermisos(S, ana, ['ord', 'own']); ok(r.ok && (await q1(`select panel_access as p from business_members where id = $1::uuid`, [ana])).p.join() === 'ord', '«Mis citas» no se guarda junto a «Hoy y pedidos»', r);
    await E.equipoPermisos(S, ana, ['own']);
    const E2 = (a) => a, puesto = (cat, reservado) => EP.puestos({ cat, evt: false, dlv: false, reservado }, E2).find((p) => p.k === 'profesional');
    ok(puesto('NEG-BELL', false).partes.join() === 'own' && puesto('NEG-SALUD', true).partes.join() === 'own' && puesto('NEG-PRO', true).partes.join() === 'own' && !puesto('NEG-NINOS', true), '«Profesional» son sus citas, también en Doctores y abogados; en Niños no hay');
    const D = await nuevo('NEG-SALUD', 'Consultorio Sol'), doc = await P.equipoCon(D, u.ana, ['own'], 'Dra. Ana Ruiz'), pend = await P.equipoCon(D, u.luis, [], 'Luis Paz');
    await como('duena'); r = await E.equipoPermisos(D, pend, ['ord', 'own']); ok(!r.ok && /Mis citas/.test(r.mensaje.es), 'en Doctores, pedir las dos no salta la espera de «Hoy y pedidos»', r);
    r = await E.equipoPermisos(D, pend, ['own']); ok(r.ok, 'y «Mis citas» sola sí se puede dar', r);

    // Qué ve
    const mia = await cita(S, ana, 30), deLuis = await cita(S, luis, 40), pendiente = await cita(S, ana, 50, { st: 'pending' }), hecha = await cita(S, ana, -1500, { st: 'done', dias: 1 }), vieja = await cita(S, ana, -14000, { st: 'done', dias: 9 }), cancelada = await cita(S, ana, 60, { st: 'cancelled' });
    let L = await Q.misCitas(S, u.ana);
    ok(L.vivas.map((x) => x.numero).join() === mia && L.hechas.map((x) => x.numero).join() === hecha, 've la suya confirmada y la terminada hace un día; ni la de Luis, ni la pendiente, ni la cancelada, ni la de hace nueve días', L);
    const f = await Q.miCita(S, u.ana, mia);
    ok(Object.keys(f).sort().join() === 'aprobado,ausente,desde,dia,dir,dur,entrada,m,nota,numero,pasos,pide,reservado,st,svc,tel,veh,viva,who,ymd' && f.ausente === null && !/7777|1234|deposit|total|cents/.test(JSON.stringify(f)), 'del servidor salen solo las llaves de la lista, sin un precio', f);
    ok(f.who === 'Marta S.' && f.tel && f.nota === 'Soy alérgica al látex' && f.pide[0].es === 'Corto', 'nombre corto, teléfono, nota y lo que pidió', f);
    const h = await Q.miCita(S, u.ana, hecha); ok(!h.tel && !h.nota && !h.dir && !h.pide.length && !h.pasos.length, 'terminada: ya sin teléfono, nota ni dirección', h);
    for (const n of [deLuis, pendiente, vieja, cancelada, 'C-1', "C-1' or 1=1"]) ok((await Q.miCita(S, u.ana, n)) === null, `la que no es suya o no toca no existe (${n === deLuis ? 'de Luis' : n === pendiente ? 'pendiente' : n === vieja ? 'vieja' : n === cancelada ? 'cancelada' : 'inventada'})`);
    ok((await Q.miCita(D, u.ana, mia)) === null && !(await Q.misCitas(S, u.otra)).vivas.length, 'ni por otro negocio, ni para quien no es del equipo');
    const sal = await cita(D, doc, 30, { det: { rubro: 'salud' }, nota: 'Dolor en el pecho' }), fs1 = await Q.miCita(D, u.ana, sal);
    ok(fs1.reservado && !fs1.nota && !fs1.pide.length && !/pecho/.test(JSON.stringify(fs1)), 'en Doctores no sale lo que el paciente escribió', fs1);
    const H = await nuevo('NEG-HOGAR', 'Plomería Paz'), hl = await P.equipoCon(H, u.luis, ['own'], 'Luis Paz'), casa = await cita(H, hl, 20, { det: { rubro: 'hogar', win: 999, casa: { dir: '112 W Oak St, 18201', tenure: 'dueno' }, acceso: 'llave', accesoNota: 'Llave bajo la maceta' } });
    let fc = await Q.miCita(H, u.luis, casa); ok(/112 W Oak/.test(fc.dir ?? '') && /maceta/.test(fc.entrada ?? '') && fc.pasos.join() === 'camino,llegue', 'a domicilio y confirmada: la dirección y cómo entrar', fc);

    // HGR-64 · Qué aprobó el cliente: los nombres, sin un precio; ni lo rechazado, ni lo que espera, ni lo de una versión anterior, ni al terminar.
    ok(Array.isArray(fc.aprobado) && !fc.aprobado.length && !f.aprobado.length, 'sin nada aprobado, no dice nada');
    const aprueba = async (num) => { const o = await q1(`select id::text, city_id from operations where number = $1`, [num]), est = async (v, st) => (await q1(`insert into estimates (operation_id, city_id, version, status, labor_rate_cents, parts_tax_bp, labor_tax_bp, base_cents, answered_at) values ($1::bigint, $2, $3, $4, 8800, 0, 0, 0, now()) returning id::text`, [o.id, o.city_id, v, st])).id;
      const li = (e, t, en, dec, x = false) => q1(`insert into estimate_lines (estimate_id, operation_id, urgency, title, why, parts_cents, labor_hours, line_total_cents, is_extra, decision, decided_at) values ($1::bigint, $2::bigint, 'soon', $3::jsonb, '{"es":"Porque gotea","en":"It drips"}', 4321, 1, 7654, $4, $5, case when $5::text is not null then now() end) returning id`, [e, o.id, JSON.stringify({ es: t, en }), x, dec]);
      const v1 = await est(1, 'superseded'), v2 = await est(2, 'answered'); await li(v1, 'Versión vieja', 'Old version', 'ok'); await li(v2, 'Cambiar la llave', 'Replace the faucet', 'ok'); await li(v2, 'Pintar el techo', 'Paint the ceiling', 'no'); await li(v2, 'Tubo nuevo', 'New pipe', 'ok', true); await li(v2, 'Algo sin contestar', 'Unanswered', null, true); };
    await aprueba(casa); await crudo((k) => k.query(`update operations set status_detail = 'work' where number = $1`, [casa])); fc = await Q.miCita(H, u.luis, casa);
    ok(JSON.stringify(fc.aprobado) === JSON.stringify([{ es: 'Cambiar la llave', en: 'Replace the faucet' }, { es: 'Tubo nuevo', en: 'New pipe' }]) && !/4321|7654|8800|cents|gotea/.test(JSON.stringify(fc)), 'quien va a la casa ve lo que el cliente aprobó, solo el nombre', fc);
    ok((await Q.miCita(H, u.ana, casa)) === null, 'y quien no la lleva, nada');
    const casaFin = await cita(H, hl, -1500, { st: 'done', dias: 1, det: { rubro: 'hogar' } }); await aprueba(casaFin); ok(!(await Q.miCita(H, u.luis, casaFin)).aprobado.length, 'terminada, ya no sale');
    await aprueba(sal); ok(!(await Q.miCita(D, u.ana, sal)).aprobado.length, 'en Doctores, tampoco');
    const casaVer = await cita(H, hl, 25, { paso: 'work', det: { rubro: 'hogar' } }); await aprueba(casaVer); // la que se mira en pantalla

    // Qué mueve
    r = await marca('ana', S, deLuis, 'llego'); ok(!r.ok && /no existe/.test(r.mensaje.es) && (await est(deLuis)).d === null, 'la de Luis no la mueve: para ella no existe', r);
    for (const p of ['confirmar', 'otra', 'nopuedo', 'nollego', 'terminada', 'noseguro', 'recibido', 'entregado', 'inventado']) { r = await marca('ana', S, mia, p); ok(!r.ok && (await est(mia)).status === 'confirmed' && (await est(mia)).d === null, `no puede «${p}»`, r); }
    await como('ana');
    for (const [n, t] of [['citaResponder', () => PC.citaResponder(S, mia, 'llego')], ['citaResponder (cerrar)', () => PC.citaResponder(S, mia, 'terminada')], ['citaCancelar', () => PC.citaCancelar(S, mia, 'x')], ['citaProponer', () => PC.citaProponer(S, mia, '2027-01-04', 600)], ['citaPasar', () => PC.citaPasar(S, mia, luis)], ['citaCambioResponder', () => PC.citaCambioResponder(S, mia, 'aceptar')]]) { const x = await t(); ok(x && x.ok !== true && (await est(mia)).status === 'confirmed', `las acciones de «Hoy y pedidos» le están cerradas: ${n}`, x); }
    const lejos = await cita(S, ana, 200); r = await marca('ana', S, lejos, 'llego'); ok(!r.ok && /temprano/.test(r.mensaje.es), '«Ya llegó», desde una hora antes', r);
    r = await marca('ana', S, mia, 'llego'); ok(r.ok && (await est(mia)).d === 'live', 'marca «Ya llegó» en la suya', r);
    ok(!!(await q1(`select 1 as x from audit_entries where target_id = $1 and action = 'cita.llego' and actor_id = $2::text and after->>'cita' = $3`, [S, u.ana, mia])), 'y queda con su nombre en la auditoría');
    r = await marca('ana', S, mia, 'terminada'); ok(!r.ok && (await est(mia)).status === 'confirmed', 'cerrarla no', r);
    await como('duena'); r = await PC.citaResponder(S, mia, 'terminada'); ok(r.ok && (await est(mia)).status === 'done', 'la cierra quien lleva «Hoy y pedidos»', r);
    r = await marca('jefa', S, deLuis, 'llego'); ok(!r.ok, 'por esta puerta entra solo quien tiene «Mis citas»', r);
    r = await marca('luis', H, casa, 'camino'); ok(r.ok && (await est(casa)).d === 'road', 'a domicilio: «Voy en camino»', r);
    await crudo((k) => k.query(`update operations set scheduled_at = now() - interval '10 minutes' where number = $1`, [casa]));
    r = await marca('luis', H, casa, 'nadie'); ok(!r.ok && /Llegué/.test(r.mensaje.es) && (await est(casa)).d === 'road', '«No había nadie» sin haber llegado, no', r);
    r = await marca('luis', H, casa, 'llegue'); ok(r.ok && (await est(casa)).d === 'in', '«Llegué»', r);
    fc = await Q.miCita(H, u.luis, casa); ok(fc.ausente && !fc.ausente.puede && /Espera hasta/.test(fc.ausente.no?.es ?? ''), 'recién llegado, su pantalla dice hasta cuándo esperar', fc.ausente);
    await crudo((k) => k.query(`update operations set scheduled_at = now() - interval '40 minutes', details = jsonb_set(details, '{t_in}', to_jsonb(now() - interval '40 minutes')) where number = $1`, [casa])); await crudo((k) => k.query('begin').then(() => k.query(`set local session_replication_role = replica`)).then(() => k.query(`update operation_events set at = now() - interval '40 minutes' where kind = 'arrived' and operation_id = (select id from operations where number = $1)`, [casa])).then(() => k.query('commit')));
    // El cliente dejó cómo entrar: «No pude entrar» pide lo mismo que en «Hoy y pedidos», y desde aquí se puede dar todo.
    fc = await Q.miCita(H, u.luis, casa); ok(fc.ausente?.llamo === false && fc.ausente.puede && fc.pasos.includes('nadie'), 'su pantalla sabe que hay que llamar y decir por qué', fc.ausente);
    r = await marca('luis', H, casa, 'nadie'); ok(!r.ok && /llamar al cliente desde la app, elegir por qué/.test(r.mensaje.es) && (await est(casa)).d === 'in', 'con el toque solo no se marca', r);
    await como('ana'); r = await MI.miCitaLlamar(H, casa); ok(!r.ok && !r.tel, 'quien no lleva esa parte no la llama', r);
    const ajena = await cita(H, null, 25, { det: { rubro: 'hogar', win: 999, casa: { dir: '9 E Pine St, 18201', tenure: 'dueno' }, acceso: 'llave', accesoNota: 'x' } });
    await como('luis'); r = await MI.miCitaLlamar(H, ajena); ok(!r.ok && !r.tel && (await q1(`select count(*)::int as n from operation_events where kind = 'called' and operation_id = (select id from operations where number = $1)`, [ajena])).n === 0, 'ni él la de otro: no sale el teléfono ni queda anotado', r);
    r = await MI.miCitaLlamar(H, casa); ok(r.ok && /^\+1\d{10}$/.test(r.tel) && (await Q.miCita(H, u.luis, casa)).ausente.llamo === true, 'llama a su cliente desde aquí y queda anotado', r);
    const lugar = (await q1(`insert into media (id, owner_kind, owner_id, url, uploaded_by, status, private) select i, 'user', $1::text, '/api/medios/privada/' || i, $1::uuid, 'visible', true from (select gen_random_uuid() as i) x returning id::text`, [u.luis])).id;
    r = await marca('luis', H, casa, 'nadie', { motivo: 'llave', nota: 'La llave no estaba bajo la maceta', foto: lugar }); const an = await q1(`select title from notifications where user_id = $1 and tpl = 'biz_cita_nadie' and ref_id = $2`, [u.duena, casa]);
    ok(r.ok && (await est(casa)).d === 'noshow' && /Luis Paz/.test(JSON.stringify(an ?? '')), '«No había nadie» cierra la cita y la dueña sabe quién lo marcó', [r, an]);
    fc = await Q.miCita(H, u.luis, casa); ok(fc && !fc.dir && !fc.entrada && !fc.tel, 'y la dirección se apaga', fc);

    // Perderla a mitad
    const carrera = await cita(S, ana, 35);
    await crudo(async (k) => { await k.query('begin'); await k.query(`select pg_advisory_xact_lock(hashtext('cita:' || $1))`, [S]); const va = marca('ana', S, carrera, 'llego'); await new Promise((z) => setTimeout(z, 700));
      await k.query(`update operations set member_id = $2::uuid where number = $1`, [carrera, luis]); await k.query('commit'); r = await va; });
    ok(!r.ok && (await est(carrera)).d === null, 'se la pasan a Luis mientras toca: su toque no entra', r);
    const c2 = await cita(S, ana, 36);
    await crudo(async (k) => { await k.query('begin'); await k.query(`select pg_advisory_xact_lock(hashtext('cita:' || $1))`, [S]); const va = marca('ana', S, c2, 'llego'); await new Promise((z) => setTimeout(z, 700));
      await db.query(`update business_members set panel_access = '{}' where id = $1::uuid`, [ana]); await k.query('commit'); r = await va; });
    ok(!r.ok && (await est(c2)).d === null && (await Q.miCita(S, u.ana, c2)) === null, 'y si le quitan el puesto mientras toca, tampoco', r);
    await crudo((k) => k.query(`update business_members set panel_access = '{own}' where id = $1::uuid`, [ana]));
    await crudo((k) => k.query(`update business_members set panel_off_at = now(), panel_off_by = $2::uuid, panel_off_reason = 'Prueba' where id = $1::uuid`, [ana, u.duena])); ok((await Q.miCita(S, u.ana, c2)) === null && !(await marca('ana', S, c2, 'llego')).ok, 'suspendida por To’Latino: nada'); await crudo((k) => k.query(`update business_members set panel_off_at = null, panel_off_by = null, panel_off_reason = null where id = $1::uuid`, [ana]));
    const renta = await P.equipoCon(S, u.otra, ['own'], 'Julia renta'); await crudo((k) => k.query(`update business_members set kind = 'renter' where id = $1::uuid`, [renta])); const cr = await cita(S, renta, 33);
    const deAna = await cita(S, ana, 34), J = async () => (await Q.misCitas(S, u.otra)).vivas.map((x) => x.numero), abreR = (p) => crudo((k) => k.query(`update business_members set panel_access = $2::text[] where id = $1::uuid`, [renta, p]));
    ok((await Q.miCita(S, u.otra, cr))?.numero === cr && (await marca('otra', S, cr, 'llego')).ok && (await Q.miCita(S, u.otra, deAna)) === null, 'quien renta un espacio ve y marca las suyas, no las de los demás');
    // S-118 · Tenga lo que tenga guardado, de ese negocio abre lo suyo: ni todo Hoy, ni Mensajes, ni Cobros, ni Equipo.
    await abreR(['ord', 'pay', 'msg', 'team', 'evt', 'dlv', 'pac', 'cat', 'page']); const abreAhora = (await q1(`select partes from equipo_hoy where member_id = $1::uuid`, [renta])).partes; ok(abreAhora.join() === 'own', `con todo guardado, abre solo lo suyo (${abreAhora.join()})`);
    ok((await J()).join() === cr && !(await q1(`select equipo_hoy_puede($1, $2::uuid, '{ord,pay,msg,team,cat,page}') as x`, [S, u.otra])).x && (await Q.miCita(S, u.otra, deAna)) === null, 'y su lista sigue siendo la suya');
    { const FL = P.accion('lib/citas-flujo'); for (const paso of ['confirmar', 'cancelar', 'rechazar', 'nollego', 'terminada']) { const antesE = await est(deAna), x = await FL.citaPaso(S, deAna, paso, u.otra); if (x.ok || JSON.stringify(await est(deAna)) !== JSON.stringify(antesE)) throw new Error(`renta: ${paso} movió la cita de otra persona`); } ok(true, 'ni mueve, cancela ni cierra la de otra persona'); }
    await abreR(['all']); ok((await q1(`select cardinality(partes) as n from equipo_hoy where member_id = $1::uuid`, [renta])).n === 0, 'y «todo» no vale para quien renta');

    // Avisos, una vez cada uno
    const av = async (k, num) => (await db.query(`select tpl from notifications where user_id = $1 and ref_id = $2 and tpl like 'mi\\_cita%' order by id`, [u[k], num])).rows.map((x) => x.tpl.slice(8)).join();
    const barre = async () => { for (let i = 0; i < 12; i++) { await Q.avisarMisCitas(); if (!(await q1(`select count(*)::int as n from cita_avisos_cola q join operations o on o.id = q.operation_id where o.business_id = any($1::text[])`, [negocios])).n) return; } };
    const cambia = (sql, v) => crudo((k) => k.query(sql, v));
    await barre(); const a1 = await cita(S, ana, 3000); await barre(); await barre();
    ok((await av('ana', a1)) === 'nueva', 'una cita nueva, una vez', await av('ana', a1));
    const cu = await q1(`select title, body, href, member_id::text as m from notifications where user_id = $1 and ref_id = $2`, [u.ana, a1]); ok(/Corte y barba/.test(cu.body) && !/Marta|7777/.test(cu.title + cu.body) && cu.href.endsWith(`/citas?det=mia:${a1}`) && cu.m === ana, 'con día, hora y servicio; sin el cliente ni el precio', cu);
    await cambia(`update operations set scheduled_at = scheduled_at + interval '1 hour' where number = $1`, [a1]); await cambia(`update operations set scheduled_at = scheduled_at + interval '1 hour' where number = $1`, [a1]); await barre(); await barre();
    ok((await av('ana', a1)) === 'nueva,hora', 'movida dos veces en un minuto: un aviso', await av('ana', a1));
    await cambia(`update operations set scheduled_at = scheduled_at + interval '1 hour' where number = $1`, [a1]); await barre(); ok((await av('ana', a1)) === 'nueva,hora,hora', 'movida otra vez después: otro', await av('ana', a1));
    await cambia(`update operations set member_id = $2::uuid where number = $1`, [a1, luis]); await barre(); await barre();
    ok((await av('ana', a1)) === 'nueva,hora,hora,fuera' && (await av('luis', a1)) === 'nueva', 'pasa a Luis: a ella le sale de su agenda y a él le entra', [await av('ana', a1), await av('luis', a1)]);
    await cambia(`update operations set status = 'cancelled', cancelled_at = now() where number = $1`, [a1]); await barre(); ok((await av('luis', a1)) === 'nueva,fuera', 'cancelada: sale de la suya', await av('luis', a1));
    const a2 = await cita(S, ana, 3100, { st: 'pending' }); await barre(); ok((await av('ana', a2)) === '', 'pendiente: nada todavía'); await cambia(`update operations set status = 'confirmed' where number = $1`, [a2]); await barre(); ok((await av('ana', a2)) === 'nueva', 'al confirmarse, sí');
    const a3 = await cita(S, jefa, 3200); await barre(); ok((await av('jefa', a3)) === '', 'a quien lleva «Hoy y pedidos» no se le repite: ya recibe los del negocio');
    await cambia(`delete from cita_avisos_cola q using operations o where o.id = q.operation_id and o.business_id = $1`, [S]); const a4 = await cita(S, jefa, 3300); await barre();
    await cambia(`update business_members set panel_access = '{own}' where id = $1::uuid`, [jefa]); await cambia(`update operations set scheduled_at = scheduled_at + interval '2 hours' where number = $1`, [a4]); await barre();
    ok((await av('jefa', a4)) === 'hora', 'quien recibe «Mis citas» con citas de antes: la que se mueve dice que cambió, no que es nueva', await av('jefa', a4)); await cambia(`update business_members set panel_access = '{ord,team}' where id = $1::uuid`, [jefa]);
    // La misma vuelta otra vez (un envío que falló a medias): lo que ya salió no se repite.
    const b1 = await cita(S, ana, 3500); await barre(); await cambia(`update operations set member_id = $2::uuid where number = $1`, [b1, luis]);
    const cola = await q1(`select q.operation_id::text as op, q.v, q.desde::text as desde from cita_avisos_cola q join operations o on o.id = q.operation_id where o.number = $1`, [b1]); await barre();
    await cambia(`delete from cita_avisada where operation_id = $1::bigint and user_id = $2::uuid`, [cola.op, u.luis]); await cambia(`insert into cita_avisada (operation_id, user_id, member_id, hora) select $1::bigint, $2::uuid, $3::uuid, scheduled_at from operations where id = $1::bigint`, [cola.op, u.ana, ana]);
    await cambia(`insert into cita_avisos_cola (operation_id, v, intentos, desde) values ($1::bigint, $2, 1, $3::timestamptz)`, [cola.op, cola.v, cola.desde]); await barre();
    ok((await av('ana', b1)) === 'nueva,fuera' && (await av('luis', b1)) === 'nueva', 'un reintento no repite lo que ya salió', [await av('ana', b1), await av('luis', b1)]);
    // Se la quitan mientras el primer aviso está saliendo: el cambio no se pierde aunque quien la recibe no tenga «Mis citas».
    const b2 = await cita(S, ana, 3600); const v0 = (await q1(`select q.v from cita_avisos_cola q join operations o on o.id = q.operation_id where o.number = $1`, [b2])).v; await cambia(`update operations set member_id = $2::uuid where number = $1`, [b2, jefa]);
    ok((await q1(`select q.v from cita_avisos_cola q join operations o on o.id = q.operation_id where o.number = $1`, [b2])).v > v0, 'un cambio con el aviso todavía saliendo se cuenta'); await barre();
    // Pasa a llevar «Hoy y pedidos» y la sigue atendiendo: no se le dice que salió de su agenda.
    const b3 = await cita(S, ana, 3700); await barre(); await cambia(`update business_members set panel_access = '{ord}' where id = $1::uuid`, [ana]); await cambia(`update operations set scheduled_at = scheduled_at + interval '1 hour' where number = $1`, [b3]); await barre();
    ok((await av('ana', b3)) === 'nueva', 'quien la sigue atendiendo y ya abre Hoy no recibe «salió de tu agenda»', await av('ana', b3)); await cambia(`update business_members set panel_access = '{own}' where id = $1::uuid`, [ana]);
    const a5 = await cita(D, doc, 3000, { det: { rubro: 'salud' } }); await barre(); const t5 = await q1(`select title || body as t from notifications where user_id = $1 and ref_id = $2 and tpl = 'mi_cita_nueva'`, [u.ana, a5]); ok(t5 && !/Corte/.test(t5.t) && /Cita/.test(t5.t), 'en Doctores el aviso no dice el servicio', t5);
    await como('luis'); r = await P.acciones.avisoNegocio(S, 'citas', false); const a6 = await cita(S, luis, 3400); await barre(); ok(r.ok && (await av('luis', a6)) === '', 'puede apagar los suyos', r); r = await P.acciones.avisoNegocio(S, 'pedidos', false); ok(!r.ok, 'y solo los suyos', r); await P.acciones.avisoNegocio(S, 'citas', true);
    ok(!(await q1(`select 1 as x from operation_events e join operations o on o.id = e.operation_id where o.number = $1 limit 1`, [a6])), 'avisar no toca la cita');

    // La pantalla
    const c3 = await cita(S, ana, 45);
    br = await chromium.launch(); const errores = [];
    for (const [k, vp] of [['telefono', { viewport: { width: 393, height: 852 }, isMobile: true, hasTouch: true }], ['escritorio', { viewport: { width: 1440, height: 900 } }]]) {
      const cx = await br.newContext({ ...vp, deviceScaleFactor: CAP ? 2 : 1 }); await cx.addCookies([{ name: 'tl_s', value: await P.sesion(u.ana), url: B }]);
      const p = await cx.newPage(); p.on('pageerror', (e) => errores.push(e.message.slice(0, 160))); const foto = async (n) => { if (CAP) { await p.waitForTimeout(500); await p.screenshot({ path: path.join(CAP, `mis-citas-${n}-${k}.png`), fullPage: true }); } };
      const vis = (l) => l.filter({ visible: true }).first().waitFor({ timeout: 20000 }).then(() => true, () => false);
      await p.goto(`${B}/panel/${S}`); await p.waitForURL(/\/citas$/, { timeout: 20000 });
      ok(await vis(p.getByText('Solo las que atiendes tú.')), `abre su negocio y cae en Mis citas (${k})`); const t = await p.locator('body').innerText(); ok(!/\$\s?\d/.test(t) && !/Clientes\n/.test(t), `sin un precio en toda la pantalla (${k})`, (t.match(/.{20}\$\s?\d.{10}/) ?? [])[0]); await foto('lista');
      await p.goto(`${B}/panel/${S}/citas?det=mia:${c2}`); ok((await vis(p.getByRole('button', { name: 'Ya llegó' }))) && (await vis(p.getByText('Soy alérgica al látex', { exact: false }))), `la cita con su botón (${k})`); await foto('cita');
      { const cl = await br.newContext({ ...vp, deviceScaleFactor: CAP ? 2 : 1 }); await cl.addCookies([{ name: 'tl_s', value: await P.sesion(u.luis), url: B }]); const pl = await cl.newPage();
        for (const [l, k1, a1] of [['es', 'TRABAJO APROBADO', 'Cambiar la llave · Tubo nuevo'], ['en', 'APPROVED WORK', 'Replace the faucet · New pipe']]) { await cl.addCookies([{ name: 'tl_lang', value: l, url: B }]); await pl.goto(`${B}/panel/${H}/citas?det=mia:${casaVer}`);
          ok(await vis(pl.getByText(a1, { exact: false })), `quien va a la casa lee qué aprobó el cliente (${l}, ${k})`); const tl = await pl.locator('body').innerText(); ok(new RegExp(k1).test(tl) && !/\$\s?\d/.test(tl), `con su rótulo y sin un precio (${l}, ${k})`); if (CAP) { await pl.waitForTimeout(500); await pl.screenshot({ path: path.join(CAP, `mis-citas-aprobado-${l}-${k}.png`), fullPage: true }); } }
        await cl.close(); }
      for (const x of [`hoy`, `clientes`]) { await p.goto(`${B}/panel/${S}/${x}`); ok(!(await p.locator('body').innerText()).includes('Luis Paz') && !/\/(clientes)$/.test(p.url()) === (x === 'hoy') , `/${x} no le enseña las de los demás (${k})`, p.url()); }
      await p.goto(`${B}/panel/${S}/hoy?det=cita:${deLuis}`); await p.waitForTimeout(800); const tb = await p.locator('body').innerText(); ok(!tb.includes(deLuis) && !/\$77/.test(tb), `un enlace viejo al detalle del negocio no abre nada (${k})`);
      await p.goto(`${B}/panel/${S}/citas?det=mia:${deLuis}`); ok(await vis(p.getByText('Esta cita ya no está en tu agenda')), `ni la de Luis escrita a mano (${k})`);
      if (k === 'telefono') { await p.goto(`${B}/panel/${S}/citas?det=mia:${c3}`); await p.getByRole('button', { name: 'Ya llegó' }).filter({ visible: true }).first().click(); let v = false; for (let i = 0; i < 40 && !v; i++) { await p.waitForTimeout(250); v = (await est(c3)).d === 'live'; } ok(v, 'tocar «Ya llegó» en la pantalla la marca'); }
      { const cz = await cita(S, ana, 44); await p.goto(`${B}/panel/${S}/citas?det=mia:${cz}`); await vis(p.getByRole('button', { name: 'Ya llegó' })); await cambia(`update operations set member_id = $2::uuid where number = $1`, [cz, luis]); ok(await p.getByText('Esta cita ya no está en tu agenda').filter({ visible: true }).first().waitFor({ timeout: 25000 }).then(() => true, () => false), `abierta y se la pasan a Luis: se borra sola de su pantalla (${k})`); }
      const cd = await br.newContext({ ...vp, deviceScaleFactor: CAP ? 2 : 1 }); await cd.addCookies([{ name: 'tl_s', value: await P.sesion(u.duena), url: B }]); const pd = await cd.newPage(); await pd.goto(`${B}/panel/${S}/pagina/equipo?det=per:${ana}`);
      ok(await vis(pd.getByText('Ve solo las citas que atiende', { exact: false })), `la dueña lee lo que esa persona verá (${k})`); if (CAP) { await pd.waitForTimeout(500); await pd.screenshot({ path: path.join(CAP, `mis-citas-puesto-${k}.png`), fullPage: true }); }
      await pd.goto(`${B}/panel/${S}/citas`); ok(await pd.waitForURL(/\/hoy$/, { timeout: 15000 }).then(() => true, () => false), `quien las ve todas va a Hoy (${k})`);
    }
    ok(!errores.length, 'sin errores en la pantalla', errores);
  } finally {
    await br?.close().catch(() => undefined);
    for (const n of negocios) { await crudo(async (k) => { await k.query(`update operations set status = 'cancelled' where business_id = $1 and status in ('pending', 'confirmed')`, [n]); await k.query(`update businesses set status = 'closed' where id = $1`, [n]); }).catch(() => undefined); }
    await P.cerrarSesiones().catch(() => undefined); await db.end().catch(() => undefined);
  }
  console.log(malas ? `✗ mis-citas: ${malas} fallas` : '✓ mis-citas');
  process.exit(malas ? 1 : 0);
})().catch((e) => { console.error('✗', e.stack || e); process.exit(1); });
