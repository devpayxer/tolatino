// DO-3, decisión 6 · Suspender un consultorio por su licencia o por seguridad (lib/salud-parada.ts, migraciones 1087 a 1089).
//   A · el equipo lo suspende: sus citas por venir se cancelan y se avisa primero a quien va antes, sin decir por qué; la que se está atendiendo y las de otro consultorio siguen.
//   B · su cita dice qué pasó y le ofrece otros que aceptan su seguro.   C · quien va hoy y no la abre en 10 minutos sale en Colas; quien ya la abrió, no.
//   D · la que entró mientras se suspendía tampoco se cumple.   E · al restaurar no revive nada, y una suspensión normal no cancela.   F · quien no puede, no puede.
// Uso: node pruebas/e2e/doc-parada.cjs   (base y app arriba). Con un consultorio propio, que se quita al final.
const ENT = require('../lib/entorno.cjs');
const { chromium, devices } = require('playwright'); const { execSync } = require('child_process');
const OUT = ENT.S + '/cap/', B = ENT.B, { telLibre, equipo } = require('../lib/negocio-nuevo.cjs'), ADM = '5705550199', LECTURA = '5705550693';
const T = 'doc-parada-' + Date.now().toString(36), BASE = 'centro-medico-quisqueya', MOT = 'Prueba parada [doc-parada]';
const sql = (q) => execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -qAt -v ON_ERROR_STOP=1`, { input: q }).toString().trim();
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
const entrar = async (p, tel) => { await p.goto(B + '/entrar'); sql('delete from otp_codes'); const a = await api(p, '/api/cuenta/codigo', { telefono: tel }); await api(p, '/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba }); };
const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); console.log('  ✓', m); };
const visE = async (l) => { for (let i = 0; i < 60; i++) { const n = await l.count(); for (let k = 0; k < n; k++) if (await l.nth(k).isVisible()) return l.nth(k); await new Promise((r) => setTimeout(r, 250)); } throw new Error('no visible: ' + l); };
const espera = async (f, ms = 12000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await f()) return true; await new Promise((r) => setTimeout(r, 250)); } return false; };
const barrer = async () => { for (let i = 0; i < 40; i++) { const r = await (await fetch(B + '/api/interno/barrido', { method: 'POST', headers: { 'x-barrido-token': ENT.TOK } })).json();
  if (r.corrio) { const f = (r.fallas ?? []).filter((x) => x.tarea === 'saludParada'); if (f.length) throw new Error('el barrido falló: ' + JSON.stringify(f)); return; } await new Promise((s) => setTimeout(s, 500)); } throw new Error('el barrido no corrió'); };

const uno = (q) => sql(q).split('\n')[0], OPS = [];
const persona = (tel, n) => uno(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, is_test) values ('+1${tel}', now(), '${n}', 'Prueba', 'hzl', true) returning id`);
const cita = (u, neg, cuando, st = 'confirmed', det = null) => { const n = uno(`insert into operations (number, kind, city_id, business_id, user_id, status, status_detail, scheduled_at, duration_min, buffer_min, details, subtotal_cents, total_cents, deposit_cents, pay_mode, client_key, is_test)
  values ('C-' || nextval('operations_appt_seq'), 'appointment', 'hzl', '${neg}', '${u}', '${st}', ${det ? `'${det}'` : 'null'}, now() + interval '${cuando}', 20, 0, '{"k":"cons","rubro":"salud","para":"yo","precio":{"es":"Pregunta el precio","en":"Ask the price"},"svc":{"es":"Consulta de prueba","en":"Test visit"},"seguro":{"kind":"medicaid","insurer":"medicaid","acepta":true,"nombre":{"es":"Medicaid","en":"Medicaid"}}}', 0, 0, 0, 'local', gen_random_uuid(), true) returning number`); OPS.push(n); return n; };
const est = (n) => sql(`select status || '|' || coalesce(cancelled_by, '-') || '|' || coalesce(cancel_reason, '-') from operations where number = '${n}'`);
const avisos = (n) => sql(`select count(*) from notifications where tpl = 'sal_cita_parada' and ref_id = '${n}'`), PARADA = 'cancelled|admin|consultorio_parado';
const caso = () => sql(`select coalesce((select status || '|' || priority from queue_items where queue = 'sop' and subject_kind = 'business' and subject_id = '${T}' order by id desc limit 1), '-')`);

(async () => {
  equipo(LECTURA);
  sql(`insert into businesses select (jsonb_populate_record(b, jsonb_build_object('id', '${T}', 'name', 'Consultorio Prueba Parada', 'owner_user_id', null, 'phone', null, 'status', 'active'))).* from businesses b where b.id = '${BASE}'`);
  const t1 = telLibre(), t2 = telLibre(), U1 = persona(t1, 'Ana'), U2 = persona(t2, 'Berto'), U3 = persona(telLibre(), 'Carla');
  const b = await chromium.launch(), err = [], M = { ...devices['iPhone 13'], viewport: { width: 390, height: 844 } }, D = { viewport: { width: 1440, height: 900 } };
  const abre = async (tel, o) => { const p = await (await b.newContext(o)).newPage(); await entrar(p, tel); p.on('pageerror', (e) => err.push(e.message)); return p; };
  const foto = (p, n) => p.screenshot({ path: OUT + `docpa-${n}.png`, fullPage: true });
  const ad = await abre(ADM, D);
  try {
    const lejos = cita(U1, T, '6 days'), hoy1 = cita(U1, T, '4 minutes'), hoy2 = cita(U2, T, '2 minutes'), pend = cita(U3, T, '3 days', 'pending'), ahora = cita(U3, T, '-5 minutes', 'confirmed', 'in'), paso = cita(U3, T, '-3 hours'), otro = cita(U3, BASE, '40 days');
    console.log('A · Suspender');
    const menu = async (p) => { await p.goto(B + `/admin/negocios/${T}`); };
    await menu(ad); await (await visE(ad.getByRole('button', { name: 'Suspender por licencia o seguridad', exact: true }))).click(); await visE(ad.getByText(/esas citas no vuelven/)); await foto(ad, 'admin-d');
    let cap = null; ad.on('request', (q) => { if (!cap && q.method() === 'POST' && q.headers()['next-action'] && (q.postData() || '').includes(MOT)) cap = { id: q.headers()['next-action'], body: q.postData(), url: q.url() }; });
    await ad.getByRole('textbox').last().fill(MOT); await (await visE(ad.getByRole('button', { name: 'Suspender y cancelar citas', exact: true }))).click(); await visE(ad.getByText(/Se cancelaron 4 citas/));
    ok([lejos, hoy1, hoy2, pend].every((n) => est(n) === PARADA), 'las cuatro por venir quedan canceladas por To’Latino');
    ok(est(ahora).startsWith('confirmed') && est(paso).startsWith('confirmed') && est(otro).startsWith('confirmed'), 'la que se atiende, la que ya pasó y la de otro consultorio siguen');
    ok(await espera(() => [lejos, hoy1, hoy2, pend].every((n) => avisos(n) === '1')), 'un aviso por cita');
    ok(sql(`select string_agg(ref_id, ',' order by id) from notifications where tpl = 'sal_cita_parada' and ref_id in ('${[lejos, hoy1, hoy2, pend].join("','")}')`) === [hoy2, hoy1, pend, lejos].join(','), 'primero quien va antes');
    const av = sql(`select string_agg(title || ' ' || body, ' / ' order by id) from notifications where tpl = 'sal_cita_parada' and ref_id in ('${hoy2}', '${lejos}')`);
    ok(/Tu cita (de hoy|del [a-zé]+ \d+ de [a-z]+) cambió/.test(av) && !/Parada|consultorio|licencia|suspend|segur|m[eé]dic|Consulta/i.test(av), `el aviso no dice con quién ni por qué: «${av}»`);
    ok(sql(`select status || '|' || (safety_stop_at is not null) from businesses where id = '${T}'`) === 'suspended|true' && sql(`select count(*) from audit_entries where target_id = '${T}' and action = 'negocio.suspender_seguridad' and after->>'citas_canceladas' = '4'`) === '1', 'queda la marca y la auditoría');

    console.log('B · Su cita');
    const p1 = await abre(t1, M); await p1.goto(B + `/cita/${lejos}`); await visE(p1.getByText('Tu cita cambió')); await visE(p1.getByText(/No es por algo que hiciste/)); await foto(p1, 'cita');
    const txt = await p1.innerText('body'); ok(!/licencia|suspendid|seguridad/i.test(txt) && await p1.getByText('Buscar otra hora').count() === 0, 'no dice por qué ni ofrece otra hora ahí');
    const L = await p1.locator('[data-parada] a').evaluateAll((a) => a.map((x) => x.getAttribute('href').slice(3))); ok(L.length >= 1 && L.length <= 3 && !L.includes(T), `ofrece otros cerca (${L.length})`);
    ok(L.every((x) => sql(`select status = 'active' and category_attrs->'ins' ? 'medicaid' and 'cita' = any(filter_values) from businesses where id = '${x}'`) === 't'), 'todos dan cita y aceptan su seguro');
    const en = await abre(t1, D); await en.context().addCookies([{ name: 'tl_lang', value: 'en', url: B }]); await en.goto(B + `/cita/${lejos}`); await visE(en.getByText('Your appointment changed')); await visE(en.getByText('Search more')); await foto(en, 'cita-en-d'); ok(true, 'en inglés y en computadora');

    console.log('C · Llamar a quien va hoy');
    await barrer(); ok(caso() === '-', 'antes de 10 minutos, nada en Colas');
    await p1.goto(B + `/cita/${hoy1}`); await visE(p1.getByText('Tu cita cambió'));
    sql(`update operations set cancelled_at = now() - interval '11 minutes' where number in ('${[lejos, hoy1, hoy2, pend].join("','")}')`); await barrer();
    ok(caso() === 'open|alta', 'a los 10 minutos, un caso con prioridad');
    const q = sql(`select id from queue_items where queue = 'sop' and subject_id = '${T}' and status = 'open'`); await ad.goto(B + `/admin/colas?cola=sop&caso=${q}`); await visE(ad.getByText(/Berto Prueba/)); await foto(ad, 'cola-d');
    ok(await ad.getByText(/Ana Prueba/).count() === 0 && await ad.getByText(/Carla Prueba/).count() === 0, 'solo quien va hoy y no la ha abierto'); ok(!/Consulta de prueba|Medicaid/.test(await ad.innerText('body')), 'sin el servicio ni el seguro');
    await (await visE(ad.getByRole('button', { name: 'Ya hablé con Berto Prueba', exact: true }))).click(); await ad.getByRole('textbox').last().fill(MOT); await (await visE(ad.getByRole('button', { name: 'Guardar', exact: true }))).click();
    ok(await espera(() => caso() === 'decided|alta'), 'al hablarle, el caso se cierra solo'); ok(sql(`select count(*) from audit_entries where action = 'cita.parada_llamada' and after->>'cita' = '${hoy2}'`) === '1', 'y queda en la auditoría');

    console.log('D · La que entró a la vez');
    const tarde = cita(U2, T, '4 days'); await barrer(); ok(est(tarde) === PARADA && avisos(tarde) === '1', 'el barrido la cancela y avisa'); await barrer(); ok(avisos(tarde) === '1', 'una sola vez');

    console.log('E · Restaurar');
    await menu(ad); await visE(ad.getByText(/Fue por licencia o seguridad/)); await (await visE(ad.getByRole('button', { name: /^Restaurar/ }))).click(); await ad.getByRole('textbox').last().fill(MOT); await (await visE(ad.getByRole('button', { name: 'Confirmar', exact: true }))).click();
    ok(await espera(() => sql(`select status || '|' || (safety_stop_at is null) from businesses where id = '${T}'`) === 'active|true'), 'vuelve y la marca se quita'); ok(est(lejos) === PARADA, 'la cita no revive');
    await p1.goto(B + `/cita/${lejos}`); await visE(p1.getByRole('button', { name: 'Pedirla otra vez' })); await foto(p1, 'cita-volvio'); ok((await (await visE(p1.getByRole('button', { name: 'Pedirla otra vez' }))).boundingBox()).height >= 44 && await p1.getByText('DINERO', { exact: true }).count() === 0, 'pero puede pedirla otra vez (el botón se toca bien y no hay una tarjeta de dinero vacía)');
    const viva = cita(U2, T, '5 days'); sql(`update businesses set status = 'suspended', status_at = now() where id = '${T}'`); await barrer(); ok(est(viva).startsWith('confirmed'), 'una suspensión normal no cancela lo aceptado');

    console.log('F · Permisos');
    const le = await abre(LECTURA, D); await menu(le); ok(await le.getByRole('button', { name: 'Suspender por licencia o seguridad' }).count() === 0, 'quien solo mira no ve el botón');
    if (!cap) throw new Error('no se vio la petición');
    await le.evaluate(async (x) => { await fetch(x.url, { method: 'POST', headers: { 'next-action': x.id, 'content-type': 'text/plain;charset=UTF-8', accept: 'text/x-component' }, body: x.body }); }, cap);
    ok(sql(`select safety_stop_at is null from businesses where id = '${T}'`) === 't' && est(viva).startsWith('confirmed'), 'y si repite la petición, el servidor no la hace');
    ok(err.length === 0, `sin errores en la página: ${err.join(' | ')}`);
    console.log('OK');
  } catch (e) { console.error(String(e.stack || e).slice(0, 900)); await foto(ad, 'fallo').catch(() => {}); process.exitCode = 1; } finally {
    await b.close(); const N = OPS.join("','");
    sql(`set session_replication_role = replica; delete from notifications where ref_kind = 'appointment' and ref_id in ('${N}'); delete from queue_items where business_id = '${T}'; delete from operation_events where operation_id in (select id from operations where number in ('${N}'));
      delete from operations where number in ('${N}'); delete from business_stats_cache where business_id = '${T}'; delete from businesses where id = '${T}'; set session_replication_role = origin`);
  }
})();
