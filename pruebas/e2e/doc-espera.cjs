// DO-3 · La lista de espera de un día lleno, en Doctores (lib/salud-espera.ts, migración 1091).
//   A · se entra solo a un día lleno, de un toque, y se sale.   B · el consultorio y el equipo ven cuántas, no quiénes.   C · se libera una hora: aviso neutro, por orden, uno por hora libre; el turno pasa a los 20 minutos.
//   D · dos a la vez por la misma hora: gana una.   E · la fila se borra al pedir la cita y al pasar el día; tope de 5; nadie quita la de otra persona.
const ENT = require('../lib/entorno.cjs');
const { chromium, devices } = require('playwright'); const { execSync } = require('child_process'); const fs = require('fs');
const OUT = ENT.S + '/cap/', B = ENT.B, S = 'centro-medico-quisqueya';
const sql = (q) => execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -At -v ON_ERROR_STOP=1 -q`, { input: q }).toString().trim();
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
const entrar = async (p, tel) => { await p.goto(B + '/entrar'); sql('delete from otp_codes'); const a = await api(p, '/api/cuenta/codigo', { telefono: tel }); await api(p, '/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba }); };
const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); console.log('  ✓', m); };
const visE = async (l) => { for (let i = 0; i < 60; i++) { const n = await l.count(); for (let k = 0; k < n; k++) if (await l.nth(k).isVisible()) return l.nth(k); await new Promise((r) => setTimeout(r, 250)); } throw new Error('no visible: ' + l + ' · ' + l.page().url()); };
const clic = async (l) => (await visE(l)).click();
const hasta = async (f, m, s = 40) => { for (let i = 0; i < s; i++) { if (await f()) return; await new Promise((r) => setTimeout(r, 1000)); } throw new Error('no pasó: ' + m); };
const idDe = (nombre, archivo) => { const M = JSON.parse(fs.readFileSync(ENT.RAIZ + '/apps/web/.next/server/server-reference-manifest.json', 'utf8')).node, e = Object.entries(M).find(([, v]) => v.exportedName === nombre && JSON.stringify(v).includes(archivo)); if (!e) throw new Error('acción sin id: ' + nombre); return e[0]; };
const accion = async (p, id, args) => { const t = await p.evaluate(async ([id, a]) => (await fetch(location.pathname, { method: 'POST', headers: { 'Next-Action': id, 'Content-Type': 'text/plain;charset=UTF-8', Accept: 'text/x-component' }, body: JSON.stringify(a) })).text(), [id, args]); const l = t.split('\n').find((x) => /^1:/.test(x)); try { return l ? JSON.parse(l.slice(2)) : null; } catch { return null; } };
const { telLibre } = require('../lib/negocio-nuevo.cjs');
const gente = ['Ana', 'Beto', 'Caro'].map((n) => { const tel = telLibre(); return { n, tel, id: sql(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, is_test) values ('+1${tel}', now(), '${n}', 'Prueba', 'hzl', true) returning id`).split('\n')[0] }; });
const [ANA, BETO, CARO] = gente, IDS = gente.map((x) => `'${x.id}'`).join(',');
const SVC = sql(`select id from items where business_id = '${S}' and module = 'svc' and sell and removed_at is null and name->>'es' = 'Consulta de medicina general'`);
const MIAS = `(details->>'vc' = 'espera' or user_id in (${IDS}))`;
const limpiar = () => sql(`set session_replication_role = replica; delete from health_waits where business_id = '${S}' or user_id in (${IDS}); delete from notifications where user_id in (${IDS});
  delete from op_private where operation_id in (select id from operations where ${MIAS}); delete from operation_lines where operation_id in (select id from operations where ${MIAS});
  delete from operation_events where operation_id in (select id from operations where ${MIAS}); delete from operations where ${MIAS}; set session_replication_role = origin`);
const TZ0 = sql(`select timezone from cities where id = 'hzl'`), ZONAS = [TZ0, 'America/Los_Angeles', 'Asia/Tokyo', 'Europe/Madrid', 'Asia/Dhaka', 'Pacific/Auckland'];
const horaDe = (z) => Number(sql(`select extract(hour from now() at time zone '${z}')::int`)), TZ = ZONAS.find((z) => horaDe(z) >= 8 && horaDe(z) <= 17), NOCHE = ZONAS.find((z) => horaDe(z) < 7 || horaDe(z) > 20); // el aviso sale de día: la prueba corre a cualquier hora
const zona = (z) => sql(`update cities set timezone = '${z}' where id = 'hzl'`), hoy = () => sql(`select (now() at time zone (select timezone from cities where id = 'hzl'))::date`);
/* Llena un día entero a todo el equipo del consultorio; con «hueco», deja 30 minutos libres desde ese minuto a UNA persona con licencia. */
sql(`delete from licenses where status_reason = 'prueba-doc-espera'`); // la semilla no trae a nadie con licencia vigente aquí
sql(`insert into licenses (business_id, kind, title, status, city_id, member_id, checked_at, expires_on, status_reason) select '${S}', 'pac', '{"es":"Prueba","en":"Test"}', 'valid', 'hzl', id, clock_timestamp(), current_date + 365, 'prueba-doc-espera' from business_members where business_id = '${S}' and kind = 'staff' and status = 'active' and takes_bookings and show_on_page
  and not exists (select 1 from licenses l join business_members m on m.id = l.member_id where l.business_id = '${S}' and l.status = 'valid' and m.takes_bookings) order by id limit 1`);
const QUIEN = sql(`select l.member_id from licenses l join business_members m on m.id = l.member_id and m.status = 'active' and m.takes_bookings where l.business_id = '${S}' and l.status = 'valid' order by 1 limit 1`);
const llenar = (ymd, hueco = null) => {
  sql(`set session_replication_role = replica; delete from operations where details->>'vc' = 'espera' and (scheduled_at at time zone '${TZ}')::date = '${ymd}'; set session_replication_role = origin`);
  const pon = (deQuien, L) => { let a = 0; for (const z of L) { while (a < z) { const d = Math.min(600, z - a); sql(`insert into operations (number, kind, city_id, business_id, user_id, member_id, status, scheduled_at, duration_min, buffer_min, details, subtotal_cents, total_cents, deposit_cents, pay_mode, confirmed_at, is_test, client_key)
    select 'C-' || nextval('operations_appt_seq'), 'appointment', 'hzl', '${S}', (select id from users where phone = '+15705550122'), m.id, 'confirmed', ('${ymd}'::date + make_interval(mins => ${a})) at time zone '${TZ}', ${d}, 0, '{"vc":"espera","rubro":"salud"}', 0, 0, 0, 'local', now(), true, gen_random_uuid()
      from business_members m where m.business_id = '${S}' and m.status = 'active' and m.id ${deQuien}`); a += d; } a = z + 30; } };
  pon(`<> '${QUIEN}'`, [1440]); pon(`= '${QUIEN}'`, hueco == null ? [1440] : [hueco, 1440]);
};
const barrer = async () => { const r = await (await fetch(B + '/api/interno/barrido', { method: 'POST', headers: { 'x-barrido-token': ENT.TOK } })).json(), f = (r.fallas ?? []).filter((x) => x.tarea === 'saludEspera'); if (f.length) throw new Error('el barrido falló: ' + JSON.stringify(f)); };
const avisos = (x) => Number(sql(`select count(*) from notifications where user_id = '${x.id}' and title::text like '%Se liberó una hora%'`));
const espera = (x, ymd) => sql(`select case when notified_at is null then 'espera' else 'avisada' end from health_waits where user_id = '${x.id}' and business_id = '${S}' and day = '${ymd}'`);

(async () => {
  limpiar(); zona(TZ); const b = await chromium.launch(), err = [], M = { ...devices['iPhone 13'], viewport: { width: 390, height: 844 } }, D = { viewport: { width: 1440, height: 900 } };
  const abre = async (tel, o) => { const p = await (await b.newContext(o)).newPage(); await entrar(p, tel); p.on('pageerror', (e) => err.push(e.message)); return p; };
  const foto = (p, n) => p.screenshot({ path: OUT + `doces-${n}.png`, fullPage: true });
  const ESPERAR = idDe('esperarDia', 'consulta/acciones'), PEDIR = idDe('pedirConsulta', 'consulta/acciones'), HORAS = idDe('horasDeConsulta', 'consulta/acciones'), QUITAR = idDe('esperaSaludQuitar', 'acciones-alertas');
  try {
    const m = await abre(ANA.tel, M), be = await abre(BETO.tel, D), ca = await abre(CARO.tel, M);
    await m.goto(B + `/n/${S}/consulta?s=${SVC}`); const H0 = await accion(m, HORAS, [S, SVC, 'any', 0]), libres = H0.dias.filter((d) => d.i >= 2 && !d.off), DIA = libres[0], LIBRE = libres[1];
    const h1 = (await accion(m, HORAS, [S, SVC, 'any', DIA.i])).sl.filter((h) => h.free).map((h) => h.m), HUECO = h1.find((x) => x % 60 === 0);
    console.log('A · Entrar y salir de la lista'); llenar(DIA.ymd);
    let r = await accion(m, ESPERAR, [S, SVC, 'any', LIBRE.ymd, true]); ok(r?.ok === false && /ya tiene horas/.test(r.msg.es), 'un día con horas no se espera'); r = await accion(m, ESPERAR, [S, SVC, 'any', '2020-01-01', true]); ok(r?.ok === false, 'ni un día que pasó');
    await m.goto(B + `/n/${S}/consulta?s=${SVC}`);
    await clic(m.getByRole('radio', { name: /No tengo seguro/ })); await clic(m.getByText('Para mí', { exact: true })); await clic(m.getByRole('button', { name: 'Continuar' }));
    const caja = await visE(m.locator('[data-pieza="lista-de-espera"]')), chip = caja.getByRole('button', { name: new RegExp(` ${DIA.num}$`) }); await clic(chip); await visE(caja.getByText(/Estás en la lista/)); ok(espera(ANA, DIA.ymd) === 'espera', 'Ana toca el día lleno y queda en la lista'); await caja.scrollIntoViewIfNeeded(); await foto(m, 'paciente-m');
    await clic(chip); await hasta(() => espera(ANA, DIA.ymd) === '', 'sale'); await caja.getByText(/Estás en la lista/).waitFor({ state: 'detached' }); ok(true, 'otro toque y sale: la fila se borra'); await clic(chip); await hasta(() => espera(ANA, DIA.ymd) === 'espera', 'vuelve a entrar');
    const t0 = sql(`select asked_at from health_waits where user_id = '${ANA.id}'`); r = await accion(m, ESPERAR, [S, SVC, 'any', DIA.ymd, true]); ok(r.ok && sql(`select asked_at from health_waits where user_id = '${ANA.id}'`) === t0, 'repetirlo no pierde el turno');
    await be.goto(B + `/n/${S}/consulta?s=${SVC}`); await ca.goto(B + `/n/${S}/consulta?s=${SVC}`); r = await accion(be, ESPERAR, [S, SVC, 'any', DIA.ymd, true]); ok(r.ok, 'Beto, segundo'); r = await accion(ca, ESPERAR, [S, SVC, 'any', DIA.ymd, true]); ok(r.ok, 'Caro, tercera');

    console.log('B · El consultorio y el equipo'); const con = await abre('5705550244', D); await con.goto(B + `/panel/${S}/hoy`); await visE(con.getByText('3 personas esperan una hora')); const tx = await con.locator('body').innerText(); ok(!/Ana P|Beto|Caro/.test(tx), 'Hoy dice cuántas, no quiénes'); await foto(con, 'panel-d');
    const conM = await (await b.newContext({ ...M, storageState: await con.context().storageState() })).newPage(); await conM.goto(B + `/panel/${S}/hoy`); await visE(conM.getByText('3 personas esperan una hora')); await foto(conM, 'panel-m');
    const ad = await abre('5705550199', D); await ad.goto(B + `/admin/negocios/${S}?tab=oper`); await visE(ad.getByText(/En lista de espera ahora: 3/)); ok(true, 'el equipo ve el conteo'); await foto(ad, 'admin-d');

    console.log('C · Se libera una hora');
    await barrer(); await m.waitForTimeout(1500); ok(avisos(ANA) === 0, 'con el día lleno no se avisa a nadie');
    llenar(DIA.ymd, HUECO);
    zona(NOCHE); await barrer(); await m.waitForTimeout(1500); zona(TZ); ok(avisos(ANA) === 0, 'de noche no sale');
    await hasta(async () => { await barrer(); return avisos(ANA) === 1; }, 'avisa a la primera');
    await barrer(); await m.waitForTimeout(1500); ok(avisos(ANA) === 1 && avisos(BETO) === 0 && avisos(CARO) === 0, 'una hora, un aviso: solo a la primera');
    const n = sql(`select coalesce(title::text, '') || coalesce(body::text, '') || coalesce(href, '') || coalesce(ref_id, '') from notifications where user_id = '${ANA.id}'`); ok(!/quisqueya|consultorio|doctor|Consulta|\/n\//i.test(n), 'el aviso no dice de dónde es, ni en el enlace');
    sql(`update health_waits set notified_at = now() - interval '21 minutes' where user_id = '${ANA.id}'`); await hasta(async () => { await barrer(); return avisos(BETO) === 1; }, 'pasa a la segunda'); ok(avisos(CARO) === 0 && avisos(ANA) === 1, 'a los 20 minutos, a la siguiente');
    await m.goto(B + '/cuenta/avisos'); await visE(m.getByText(/TE AVISAMOS · SI YA NO HAY HORA/)); await foto(m, 'avisos-m'); await be.context().addCookies([{ name: 'tl_lang', value: 'en', url: B }]); await be.goto(B + '/cuenta/avisos'); await visE(be.getByText(/A TIME OPENED UP/)); await foto(be, 'avisos-d'); ok(true, 'Avisos lo enseña, ES y EN; pasado su turno, dice qué hacer si ya no hay hora');
    sql(`update users set health_hidden = true where id = '${ANA.id}'`); await m.reload(); await visE(m.getByText('Una hora que esperas')); ok(!/Quisqueya/.test(await m.locator('body').innerText()), 'con «Ocultar lo de Doctores», sin el nombre'); sql(`update users set health_hidden = false where id = '${ANA.id}'`);
    await clic(m.getByRole('button', { name: 'Ver las horas' })); await m.waitForURL(/\/consulta\?.*dia=/); ok(true, '«Ver las horas» abre ese servicio');

    console.log('D · Dos a la vez por la misma hora');
    const H = await accion(m, HORAS, [S, SVC, 'any', 0]), i = H.dias.find((d) => d.ymd === DIA.ymd).i, cual = (await accion(m, HORAS, [S, SVC, 'any', i])).sl.filter((h) => h.free);
    ok(cual.length === 1, 'queda una hora'); await be.goto(B + `/n/${S}/consulta?s=${SVC}`);
    const f = () => ({ svc: SVC, con: 'any', i, m: cual[0].m, seg: 'none', para: 'yo', sms: false, clave: require('crypto').randomUUID() }), [x, y] = await Promise.all([accion(m, PEDIR, [S, f()]), accion(be, PEDIR, [S, f()])]);
    ok([x, y].filter((z) => z?.ok).length === 1 && [x, y].find((z) => !z?.ok)?.hora === true, 'gana una; a la otra se le pide otra hora'); const gana = x.ok ? ANA : BETO, pierde = x.ok ? BETO : ANA, pp = x.ok ? be : m;

    console.log('E · Se borra'); ok(espera(gana, DIA.ymd) === '' && espera(pierde, DIA.ymd) === 'avisada', 'quien ya pidió su cita deja de esperar');
    r = await accion(pp, ESPERAR, [S, SVC, 'any', DIA.ymd, true]); ok(r?.ok && espera(pierde, DIA.ymd) === 'espera', 'la otra vuelve a la fila');
    r = await accion(gana === ANA ? m : be, ESPERAR, [S, SVC, 'any', DIA.ymd, true]); ok(r?.ok, 'con cita propia puede esperar otra (la de su hijo)'); await barrer(); await m.waitForTimeout(1500); ok(espera(gana, DIA.ymd) === 'espera', 'y el barrido no se la quita');
    sql(`update health_waits set asked_at = asked_at - interval '1 day' where user_id = '${gana.id}'`); await hasta(async () => { await barrer(); return espera(gana, DIA.ymd) === ''; }, 'si la cita es de después, sale de la fila');
    // Quien no puede pedir en línea: el consultorio solo ve a sus pacientes, o apagó las citas. Ni entra a la lista ni recibe el aviso.
    const NUEVOS = sql(`select new_patients from health_settings where business_id = '${S}'`); llenar(DIA.ymd, HUECO); const antes = avisos(CARO); sql(`update health_waits set notified_at = null where user_id = '${CARO.id}'; update health_settings set new_patients = false where business_id = '${S}'`);
    try { await barrer(); await m.waitForTimeout(1500); ok(avisos(CARO) === antes, 'si solo atienden a sus pacientes, no se avisa a quien no lo es'); } finally { sql(`update health_settings set new_patients = ${NUEVOS === 't'} where business_id = '${S}'`); }
    sql(`update businesses set modules_off = coalesce(modules_off, '{}') || '{"citas":{"reason":"prueba"}}' where id = '${S}'`);
    try { await barrer(); await m.waitForTimeout(1500); ok(avisos(CARO) === antes, 'con las citas en línea apagadas, tampoco'); } finally { sql(`update businesses set modules_off = modules_off - 'citas' where id = '${S}'`); }
    llenar(DIA.ymd);
    const w = sql(`select id from health_waits where user_id = '${CARO.id}'`); await pp.goto(B + '/cuenta/avisos'); r = await accion(pp, QUITAR, [w]); ok(r?.ok === false && espera(CARO, DIA.ymd) === 'espera', 'nadie quita la espera de otra persona');
    await ca.goto(B + '/cuenta/avisos'); await clic(ca.getByRole('button', { name: 'Quitar' })); await hasta(() => espera(CARO, DIA.ymd) === '', 'se quita desde Avisos'); ok(true, 'la suya sí, desde Avisos');
    sql(`insert into health_waits (user_id, business_id, item_id, day) select '${CARO.id}', '${S}', ${SVC}, '${hoy()}'::date + 20 + g from generate_series(1, 5) g`); await ca.goto(B + `/n/${S}/consulta?s=${SVC}`); r = await accion(ca, ESPERAR, [S, SVC, 'any', DIA.ymd, true]); ok(r?.ok === false && /hasta 5/.test(r.msg.es), 'tope: 5 días a la vez');
    sql(`update health_waits set day = '${hoy()}'::date - 1 where user_id = '${CARO.id}' and day = '${hoy()}'::date + 21`); await hasta(async () => { await barrer(); return sql(`select count(*) from health_waits where user_id = '${CARO.id}'`) === '4'; }, 'el día que pasó se borra'); ok(true, 'pasado el día, la fila se borra');
    ok(err.length === 0, 'sin errores en la página: ' + err.join(' · '));
  } finally { sql(`update cities set timezone = '${TZ0}' where id = 'hzl'`); limpiar(); sql(`delete from licenses where status_reason = 'prueba-doc-espera'`); await b.close(); }
})().catch((e) => { console.error(e.message || e); process.exit(1); });
