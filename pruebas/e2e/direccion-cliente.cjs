// 22 dic · La dirección de un cliente y cómo entrar a su casa llegan al negocio con la misma regla que el lugar del carro (lib/lugar-auto.ts direccionCita): con la
// cita confirmada, completas; mientras espera, la zona aproximada y las millas; cuando termina, nada; y nunca en la vista de solo lectura del equipo. Se mira lo
// SERVIDO (el HTML y los datos que lleva), no solo lo que se pinta:
//   1 · Una cita de Hogar: pendiente, confirmada, vista del equipo, terminada, no llegó, cancelada y vencida.   2 · Un presupuesto a tres negocios (Hoy y
//   detalle), con su cita pendiente y confirmada: solo el elegido.   3 · Una urgencia: antes y después de tomarla, y terminada.   4 · La visita de un plan.
//   5 · Una fiesta en casa del cliente y una mudanza.   6 · La purga: la nota de entrada se borra a los días de Configuración en la cita, la urgencia y el plan
//   cancelado; la de la casa de la persona se queda.   7 · Capturas del panel en teléfono (390).
// Base recién sembrada: crea su cliente, su casa y sus filas; al terminar todo queda cancelado (nada se borra).
const ENT = require('../lib/entorno.cjs');
const { chromium } = require('playwright'); const fs = require('fs'), crypto = require('crypto'); const { execSync } = require('child_process');
const { telefonoLibre } = require('../lib/telefono-libre.cjs');
const B = ENT.B, OUT = ENT.S + '/cap/', H = 'plomeria-rodriguez', H2 = 'hermanos-diaz-multiservicios', H3 = 'destapes-express', FI = 'salon-imperial', MU = 'mudanzas-el-primo';
const sql = (q) => execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -At -v ON_ERROR_STOP=1`, { input: q, stdio: ['pipe', 'pipe', 'pipe'] }).toString().trim();
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
const entrar = async (p, tel) => { await p.goto(B + '/entrar'); sql(`delete from otp_codes where phone = '+1${tel}'`); const a = await api(p, '/api/cuenta/codigo', { telefono: tel }); await api(p, '/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba }); };
const barrido = () => execSync(`curl -s -X POST -H 'x-barrido-token: ${ENT.TOK}' ${B}/api/interno/barrido`);
let n = 0, mal = 0; const ok = (x, m) => { n++; if (!x) mal++; console.log(`  ${x ? '✓' : '✗'} ${m}`); };
const T = crypto.randomBytes(3).toString('hex'), CALLE = `${100 + crypto.randomInt(800)} Calle ${T} St`, DIR = `${CALLE}, 18201`, NOTA = `La llave ${T} va bajo la maceta`, DESTINO = `77 Destino${T} Ave, Hazleton`;
const J = (o) => JSON.stringify(o).replace(/'/g, "''");

(async () => {
  const tel = telefonoLibre('5705553'), telE = telefonoLibre('5705556');
  const U = sql(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, lang, is_test) values ('+1${tel}', now(), 'Rosa', 'Casa', 'hzl', 'es', true) returning id`).split('\n')[0];
  const E = sql(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, lang, is_test) values ('+1${telE}', now(), 'Ana', 'Equipo', 'hzl', 'es', true) returning id`).split('\n')[0];
  sql(`insert into staff_members (user_id, role, cities, status, added_by) values ('${E}', 'admin', '{}', 'active', '${E}'); insert into staff_mfa_pruebas (phone, note) values ('+1${telE}', 'direccion-cliente') on conflict do nothing`);
  const DI = sql(`insert into user_addresses (user_id, label, street, zip, geo, geo_quality, city_id, is_default) select '${U}', 'casa', '${CALLE}', '18201', st_setsrid(st_point(st_x(geo::geometry), st_y(geo::geometry) + 0.02), 4326)::geography, 'numero', 'hzl', true from businesses where id = '${H}' returning id`).split('\n')[0];
  const CASA = sql(`insert into user_homes (user_id, address_id, kind, tenure, access_note, is_default) values ('${U}', '${DI}', 'casa', 'inq', '${NOTA}', true) returning id`).split('\n')[0];
  const item = (b) => sql(`select id from items where business_id = '${b}' and module = 'svc' and removed_at is null order by id limit 1`);
  const cita = (st, extra = {}, neg = H) => { const c = 'C-' + sql(`select nextval('operations_appt_seq')`);
    const det = { svc: { es: 'Reparar fuga', en: 'Fix a leak' }, svcId: item(H), k: 'fijo', rubro: 'hogar', sms: false, casa: { id: CASA, dir: DIR, tenure: 'inq' }, win: 720, area: 'cocina', acceso: 'llave', accesoNota: NOTA, ...extra };
    sql(`insert into operations (number, kind, city_id, business_id, user_id, status, scheduled_at, duration_min, buffer_min, details, subtotal_cents, total_cents, deposit_cents, pay_mode, client_key, is_test, respond_by, confirmed_at)
         values ('${c}', 'appointment', 'hzl', '${neg}', '${U}', '${st}', now() + interval '3 days', 120, 0, '${J(det)}'::jsonb, 15000, 15000, 0, 'local', gen_random_uuid(), true, now() + interval '1 day', case when '${st}' = 'confirmed' then now() end)`); return c; };
  const estado = (c, st, det = null) => sql(`update operations set status = '${st}', status_detail = ${det ? `'${det}'` : 'null'}, confirmed_at = coalesce(confirmed_at, now()), done_at = case when '${st}' = 'done' then now() end, cancelled_at = case when '${st}' = 'cancelled' then now() end where number = '${c}'`);
  const sol = (mode, pre, form, negs, em) => { const num = pre + sql(`select nextval('service_request_seq')`);
    const id = sql(`insert into service_requests (number, mode, user_id, city_id, category_id, rubro, home_id, form, respond_by) values ('${num}', '${mode}', '${U}', 'hzl', 'NEG-HOGAR', 'hogar', '${CASA}', '${J({ clave: crypto.randomUUID(), svc: { es: 'Arreglo', en: 'Repair' }, casa: { dir: DIR, tenure: 'inq' }, cuando: 'sem', ...form })}'::jsonb, now() + interval '${em ? '30 minutes' : '1 day'}') returning id`).split('\n')[0];
    negs.forEach((b, i) => sql(`insert into request_targets (request_id, business_id, item_id, sort) values (${id}, '${b}', ${item(b)}, ${i})`)); return { num, id }; };
  const limpiar = () => sql(`update service_requests set status = 'cancelled' where user_id = '${U}' and status in ('sent', 'answered');
    update plan_subscriptions set status = 'cancelled', cancelled_at = now() where user_id = '${U}' and status <> 'cancelled';
    update operations set status = 'cancelled', cancelled_by = 'system', cancelled_at = now() where user_id = '${U}' and status in ('pending', 'change_proposed', 'confirmed');
    update user_homes set removed_at = now() where user_id = '${U}'; update user_addresses set removed_at = now() where user_id = '${U}'; update staff_members set status = 'removed' where user_id = '${E}'`);
  const br = await chromium.launch(), err = [];
  try {
    const tele = async (t) => { const p = await (await br.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'es-US' })).newPage(); p.on('pageerror', (e) => err.push(e.message)); await entrar(p, t); return p; };
    const p1 = await tele('5705550222'), p2 = await tele('5705550233'), pf = await tele('5705550311'), pm = await tele('5705550344'), eq = await tele(telE);
    // Lo que manda el servidor (el HTML con sus datos), sin pintar nada.
    const servido = (p, u) => p.evaluate(async (u) => { const r = await fetch(u); return r.status + '\n' + (await r.text()); }, B + u);
    const panel = (p, det, neg = H, q = '') => servido(p, `/panel/${neg}/hoy?det=${det}${q}`);
    const nada = (t) => t.startsWith('200') && !t.includes(T), todo = (t) => t.includes(CALLE) && t.includes(NOTA), zona = (t) => /Zona aproximada · \d+(\.\d)? mi/.test(t.replace(/<!-- -->/g, ''));

    console.log('1 · Una cita de Hogar');
    const C = cita('pending');
    let h = await panel(p1, `cita:${C}`);
    ok(nada(h) && h.includes(C) && zona(h), 'pendiente: la zona aproximada y las millas; ni la calle ni cómo entrar van en lo servido');
    ok(!/No estará|CÓMO ENTRAR/.test(h), 'pendiente: tampoco dice si habrá alguien en casa');
    await p1.goto(`${B}/panel/${H}/hoy?det=cita:${C}`); await p1.getByText('Zona aproximada').first().waitFor(); await p1.waitForTimeout(900); await p1.screenshot({ path: OUT + 'dir-cita-antes-390.png', fullPage: true });
    ok(nada(await servido(p1, `/panel/${H}/hoy`)), 'Hoy, con la cita pendiente: sin la dirección');
    estado(C, 'confirmed'); h = await panel(p1, `cita:${C}`);
    ok(todo(h), 'confirmada: la dirección completa y cómo entrar');
    await p1.goto(`${B}/panel/${H}/hoy?det=cita:${C}`); await p1.getByText(CALLE).first().waitFor(); await p1.waitForTimeout(900); await p1.screenshot({ path: OUT + 'dir-cita-despues-390.png', fullPage: true });
    ok(!(await panel(p2, `cita:${C}`, H2)).includes(T), 'otro negocio no la ve');
    h = await panel(eq, `cita:${C}`, H, '&equipo=1');
    ok(nada(h) && h.includes('FRANJA') && /VISTA DEL EQUIPO|TEAM VIEW/.test(h), 'la vista del equipo, con la cita confirmada: sin la calle ni cómo entrar');
    for (const [st, d, q] of [['done', null, 'terminada'], ['done', 'noshow', 'no llegó'], ['cancelled', null, 'cancelada'], ['expired', null, 'vencida'], ['declined', null, 'rechazada']]) { estado(C, st, d); h = await panel(p1, `cita:${C}`); ok(nada(h) && h.includes('FRANJA') && !zona(h), `${q}: nada de la casa`); }
    ok(nada(await servido(p1, `/panel/${H}/clientes?f=all&q=${C}`)), 'la lista de citas: sin la dirección');

    console.log('2 · Un presupuesto a tres negocios');
    const Q = sol('pq', 'Q-', { k: 'pres', nota: 'Cambiar la tubería', areas: ['cocina'] }, [H, H2, H3]);
    for (const [p, b] of [[p1, H], [p2, H2]]) {
      h = await servido(p, `/panel/${b}/hoy`); ok(nada(h) && h.includes(Q.num) && zona(h), `${b} · Hoy: la solicitud con su zona, sin la dirección`);
      h = await panel(p, `sol:${Q.num}`, b); ok(nada(h) && zona(h) && h.includes('Cambiar la tubería'), `${b} · detalle: la zona, sin la dirección`);
    }
    await p1.goto(`${B}/panel/${H}/hoy?det=sol:${Q.num}`); await p1.getByText('Zona aproximada').first().waitFor(); await p1.waitForTimeout(900); await p1.screenshot({ path: OUT + 'dir-solicitud-390.png', fullPage: true });
    const CQ = cita('pending', { pre: { num: Q.num, lo: 10000, hi: 20000 } });
    sql(`update service_requests set status = 'used', operation_id = (select id from operations where number = '${CQ}') where id = ${Q.id}; update request_targets set status = case when business_id = '${H}' then 'used' else 'closed' end, answered_at = now(), reply = '{"lo":10000,"hi":20000}' where request_id = ${Q.id}`);
    ok(nada(await panel(p1, `sol:${Q.num}`)), 'elegido, con la cita pendiente: sin la dirección');
    estado(CQ, 'confirmed');
    ok((await panel(p1, `sol:${Q.num}`)).includes(CALLE), 'elegido, con la cita confirmada: la dirección');
    ok(nada(await panel(p2, `sol:${Q.num}`, H2)), 'el que no fue elegido: nada');
    ok(nada(await panel(eq, `sol:${Q.num}`, H, '&equipo=1')), 'la vista del equipo: nada');
    estado(CQ, 'done'); ok(nada(await panel(p1, `sol:${Q.num}`)), 'terminada la cita: nada');

    console.log('3 · Una urgencia');
    const EM = sol('em', 'E-', { k: 'emer', ek: 'e:fuga', nota: 'Sale agua', acceso: NOTA, cuando: 'now' }, [H, H2], true);
    ok(nada(await panel(p1, `sol:${EM.num}`)) && nada(await panel(p2, `sol:${EM.num}`, H2)), 'antes de tomarla: ni la dirección ni cómo entrar, a ninguno');
    const CE = cita('confirmed', { k: 'emer', emer: { num: EM.num, ek: 'e:fuga', eta: 30 } });
    sql(`update service_requests set status = 'taken', accepted_business_id = '${H}', accepted_at = now(), operation_id = (select id from operations where number = '${CE}') where id = ${EM.id}; update request_targets set status = case when business_id = '${H}' then 'taken' else 'lost' end, answered_at = now() where request_id = ${EM.id}`);
    ok(todo(await panel(p1, `sol:${EM.num}`)) && todo(await panel(p1, `cita:${CE}`)), 'quien la tomó: la dirección y cómo entrar, en la urgencia y en su cita');
    ok(nada(await panel(p2, `sol:${EM.num}`, H2)), 'el que la perdió: nada'); ok(nada(await panel(eq, `sol:${EM.num}`, H, '&equipo=1')), 'la vista del equipo: nada');
    estado(CE, 'done'); ok(nada(await panel(p1, `sol:${EM.num}`)) && nada(await panel(p1, `cita:${CE}`)), 'terminada: nada');

    console.log('4 · La visita de un plan');
    const PL = 'PL-' + sql(`select nextval('plan_seq')`);
    sql(`with o as (insert into operations (number, kind, city_id, business_id, user_id, status, scheduled_at, details, subtotal_cents, total_cents, pay_mode, confirmed_at, client_key, is_test)
           values ('${PL}', 'plan', 'hzl', '${H}', '${U}', 'confirmed', now() + interval '20 days', '${J({ svc: { es: 'Plan', en: 'Plan' }, svcId: item(H), dow: 1, nth: 1, win: 600, casa: { dir: DIR, tenure: 'inq' } })}'::jsonb, 3900, 3900, 'app', now(), gen_random_uuid(), true) returning id)
         insert into plan_subscriptions (operation_id, business_id, user_id, city_id, item_id, home_id, price_cents, dow, nth, window_m, charge_day, first_visit_on, next_visit_on, next_charge_on, access, payment_method)
         select id, '${H}', '${U}', 'hzl', ${item(H)}, '${CASA}', 3900, 1, 1, 600, 5, current_date + 20, current_date + 20, current_date + 20, '${NOTA}', 'pm_sim_visa_4242' from o`);
    const CP = cita('confirmed', { k: 'plan', plan: PL });
    h = await servido(p1, `/panel/${H}/hoy`); ok(nada(h) && h.includes(PL), 'Hoy, con los planes y sus visitas: sin la dirección');
    ok(todo(await panel(p1, `cita:${CP}`)), 'la visita confirmada: la dirección y cómo entrar');
    estado(CP, 'done'); ok(nada(await panel(p1, `cita:${CP}`)), 'la visita terminada: nada');

    console.log('5 · Una fiesta en casa del cliente y una mudanza');
    const otra = (kind, num, neg, det) => { sql(`insert into operations (number, kind, city_id, business_id, user_id, status, scheduled_at, duration_min, details, subtotal_cents, total_cents, deposit_cents, pay_mode, client_key, is_test, respond_by, party_size)
      values ('${num}', '${kind}', 'hzl', '${neg}', '${U}', 'pending', now() + interval '1 day', 120, '${J(det)}'::jsonb, 0, 0, 0, 'none', gen_random_uuid(), true, now() + interval '20 hours', 2)`); return num; };
    const FN = otra('party', 'F-' + sql(`select nextval('party_seq')`), FI, { svc: { es: 'Decoración', en: 'Decor' }, svcId: item(FI), k: 'fijo', e: null, g: 50, qty: 1, donde: { k: 'casa', id: DI, t: DIR, mi: 1.4 }, terms: { cancel: 30 } });
    h = await panel(pf, `fiesta:${FN}`, FI); ok(nada(h) && h.includes(FN) && zona(h), 'fiesta pendiente: la zona y las millas');
    estado(FN, 'confirmed'); ok((await panel(pf, `fiesta:${FN}`, FI)).includes(CALLE), 'fiesta confirmada: la dirección');
    estado(FN, 'done'); ok(nada(await panel(pf, `fiesta:${FN}`, FI)), 'fiesta terminada: nada');
    const VN = otra('trip', 'V-' + sql(`select nextval('trip_seq')`), MU, { svc: { es: 'Mudanza', en: 'Move' }, svcId: item(MU), k: 'cotiza', adults: 0, kids: 0, quote: true, pickup: { id: DI, t: DIR }, drop: DESTINO, fotos: 0 });
    h = await panel(pm, `viaje:${VN}`, MU); ok(h.startsWith('200') && h.includes(VN) && !h.includes(CALLE) && !h.includes('77 Destino') && /La dirección se ve al confirmar|Zona aproximada/.test(h), 'mudanza pendiente: ni dónde recoger ni a qué número va');
    estado(VN, 'confirmed'); h = await panel(pm, `viaje:${VN}`, MU); ok(h.includes(CALLE) && h.includes(DESTINO), 'mudanza confirmada: las dos direcciones');
    estado(VN, 'done'); ok(nada(await panel(pm, `viaje:${VN}`, MU)), 'mudanza terminada: nada');

    console.log('6 · La purga de cómo entrar');
    const dias = +sql(`select cfg_int('sp_notas_purga_dias')`), viva = cita('confirmed'), reciente = cita('confirmed'); estado(reciente, 'done');
    sql(`update operations set done_at = now() - interval '${dias + 1} days' where number in ('${CE}', '${CP}')`);
    const tiene = (c) => sql(`select (details ? 'accesoNota')::text from operations where number = '${c}'`);
    for (let i = 0; i < 30 && tiene(CE) === 'true'; i++) { barrido(); if (tiene(CE) === 'true') await new Promise((r) => setTimeout(r, 3000)); } // el barrido de citas pasa por aquí una vez por minuto
    ok(tiene(CE) === 'false' && tiene(CP) === 'false', `a los ${dias} días de terminar, la cita ya no guarda cómo entrar`);
    ok(sql(`select (form ? 'acceso')::text || '|' || (form#>>'{casa,dir}' is not null)::text from service_requests where id = ${EM.id}`) === 'false|true', 'ni la urgencia de la que nació');
    ok(tiene(viva) === 'true' && tiene(reciente) === 'true', 'una cita viva y una recién terminada la conservan');
    // Lo que va una vez por hora (la urgencia que nadie tomó y el plan cancelado): las mismas dos sentencias del código, contra esta base.
    const EN = sol('em', 'E-', { k: 'emer', ek: 'e:fuga', nota: '', acceso: NOTA, cuando: 'now' }, [H], true);
    sql(`update service_requests set status = 'nobody', updated_at = now() - interval '${dias + 1} days' where id = ${EN.id}; update plan_subscriptions set status = 'cancelled', cancelled_at = now() - interval '${dias + 1} days' where user_id = '${U}'`);
    const src = fs.readFileSync(ENT.RAIZ + '/apps/web/lib/citas-flujo.ts', 'utf8'), fn = src.slice(src.indexOf('ultimaEntrada = Date.now();'));
    const S2 = [...fn.matchAll(/query\(`(update (?:service_requests|plan_subscriptions)[\s\S]*?)`\)/g)].slice(0, 2).map((m) => m[1].replaceAll('${DIAS_ENTRADA}', `make_interval(days => cfg_int('sp_notas_purga_dias'))`));
    ok(S2.length === 2 && S2.every((x) => !x.includes('${')), 'las dos sentencias de la hora están en el código'); for (const x of S2) sql(x);
    ok(sql(`select (form ? 'acceso')::text from service_requests where id = ${EN.id}`) === 'false' && sql(`select count(*) from plan_subscriptions where user_id = '${U}' and access is not null`) === '0', 'la urgencia que nadie tomó y el plan cancelado, sin cómo entrar');
    ok(sql(`select access_note from user_homes where id = '${CASA}'`) === NOTA, 'la nota que la persona guardó en su casa sigue: es suya');
    ok(err.length === 0, 'sin errores en las páginas ' + err.join(' | ').slice(0, 300));
  } catch (e) { mal++; console.log('  ✗ excepción:', (e && e.stack) || e); } finally { limpiar(); await br.close(); }
  console.log(`\n${mal ? '✗' : '✓'} direccion-cliente: ${n - mal}/${n}`); process.exit(mal ? 1 : 0);
})();
