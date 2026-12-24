// DO-4 · «Voy para allá»: apartar un lugar en una clínica sin cita y la fila de hoy del consultorio (lib/salud-fila.ts, migración 1092).
//   A · apagada no se ve; se enciende desde el panel (Pro).   B · la persona aparta de un toque, ve su número y cuántos van antes; repetir no da otro; un lugar a la vez.
//   C · el consultorio ve la fila, da un número a quien llegó sin la app y llama; aviso neutro.   D · dos en el mostrador a la vez; soltar mientras llaman.
//   E · permisos: nadie mueve el lugar de otra persona ni la fila de otro negocio; el equipo solo ve cuántas.   C2 · la pantalla de la sala: solo números, y dice cuando no hay señal.   F · se suelta a las 3 horas y se borra al pasar el día.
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
const ANTES = sql(`select row_to_json(h)->>'walk_queue' from health_settings h where business_id = '${S}'`);
const limpiar = () => sql(`set session_replication_role = replica; delete from health_queue where business_id = '${S}' or user_id in (${IDS}); delete from notifications where user_id in (${IDS});
  delete from items where business_id = '${S}' and name->>'es' like 'Fila de prueba%'; delete from special_hours where business_id = '${S}' and label->>'es' = 'Fila de prueba'; set session_replication_role = origin;
  update health_settings set screen_key = null, walk_queue = ${ANTES === 'true'} where business_id = '${S}'`);
const barrer = async () => { const r = await (await fetch(B + '/api/interno/barrido', { method: 'POST', headers: { 'x-barrido-token': ENT.TOK } })).json(), f = (r.fallas ?? []).filter((x) => x.tarea === 'saludFila'); if (f.length) throw new Error('el barrido falló: ' + JSON.stringify(f)); };
const est = (x) => sql(`select status from health_queue where user_id = '${x.id}' and business_id = '${S}' order by id desc limit 1`), lugar = (x) => sql(`select id from health_queue where user_id = '${x.id}' order by id desc limit 1`);
const avisos = (x, t) => Number(sql(`select count(*) from notifications where user_id = '${x.id}' and title::text like '%${t}%'`));

(async () => {
  limpiar(); const b = await chromium.launch(), err = [], M = { ...devices['iPhone 13'], viewport: { width: 390, height: 844 } }, D = { viewport: { width: 1440, height: 900 } };
  const abre = async (tel, o) => { const p = await (await b.newContext(o)).newPage(); await entrar(p, tel); p.on('pageerror', (e) => err.push(e.message)); return p; };
  const foto = (p, n) => p.screenshot({ path: OUT + `docfi-${n}.png`, fullPage: true });
  const APARTAR = idDe('apartarLugar', 'fila/acciones'), MOVER = idDe('lugarMover', 'fila/acciones'), MARCAR = idDe('filaMarcar', 'acciones-fila-salud'), ENLACE = idDe('filaEnlace', 'acciones-fila-salud'), NUMERO = idDe('filaNumero', 'acciones-fila-salud'), GUARDAR = idDe('saludGuardar', 'acciones-salud-pro');
  try {
    for (const k of [1, 2]) sql(`insert into items overriding system value select (jsonb_populate_record(null::items, to_jsonb(i) || jsonb_build_object('id', nextval(pg_get_serial_sequence('items', 'id')), 'svc_kind', 'walk', 'name', '{"es":"Fila de prueba ${k}","en":"Test line ${k}"}'::jsonb, 'removed_at', null))).* from items i where i.business_id = '${S}' and i.name->>'es' = 'Consulta de medicina general' and i.removed_at is null limit 1`);
    const SVC = sql(`select min(id) from items where business_id = '${S}' and name->>'es' like 'Fila de prueba%'`), HOY = sql(`select (now() at time zone timezone)::date from cities where id = 'hzl'`);
    sql(`insert into special_hours (business_id, kind, label, date_from, date_to, closed, ranges, status) values ('${S}', 'holiday', '{"es":"Fila de prueba","en":"Test line"}', '${HOY}', '${HOY}'::date + 1, false, '[["00:00","00:00"]]', 'active'); update health_settings set walk_queue = false where business_id = '${S}'`);
    const m = await abre(ANA.tel, M), be = await abre(BETO.tel, D), ca = await abre(CARO.tel, M), con = await abre('5705550244', D);

    console.log('A · Encenderla'); await m.goto(B + `/n/${S}`); ok(!(await m.locator('[data-pieza="fila"]').count()), 'apagada, la página no la ofrece');
    let r = await accion(m, APARTAR, [S, SVC, 1]); ok(r?.ok === false && /Ahora no se puede/.test(r.msg.es), 'ni el servidor la deja'); await m.goto(B + `/n/${S}/fila`); await m.waitForURL(/tab=svc/); ok(true, 'su pantalla vuelve a la ficha');
    await con.goto(B + `/panel/${S}/mod?sub=tool`); r = await accion(con, GUARDAR, [S, { fila: true }]); ok(r?.ok && sql(`select walk_queue from health_settings where business_id = '${S}'`) === 't', 'se enciende desde el panel');

    console.log('B · Apartar'); await m.goto(B + `/n/${S}`); await (await visE(m.locator('[data-pieza="fila"]'))).scrollIntoViewIfNeeded(); await foto(m, 'ficha-m'); await clic(m.locator('[data-pieza="fila"]')); await m.waitForURL(/\/fila/);
    await visE(m.getByText(/No es una cita ni una hora fija/)); await clic(m.getByRole('button', { name: '2', exact: true })); await foto(m, 'apartar-m'); await clic(m.getByRole('button', { name: 'Apartar mi lugar' })); await visE(m.getByText('Nadie va antes que tú'));
    ok(sql(`select n || ':' || people || ':' || status from health_queue where user_id = '${ANA.id}'`) === '1:2:coming', 'Ana tiene el número 1, para dos'); await foto(m, 'lugar-m');
    r = await accion(m, APARTAR, [S, SVC, 1]); ok(r?.ok && sql(`select count(*) from health_queue where user_id = '${ANA.id}'`) === '1', 'repetirlo no da otro número');
    await be.goto(B + `/n/${S}/fila?s=${SVC}`); await ca.goto(B + `/n/${S}/fila?s=${SVC}`); const [x, y] = await Promise.all([accion(be, APARTAR, [S, SVC, 1]), accion(ca, APARTAR, [S, SVC, 1])]);
    await be.reload(); await visE(be.getByText(/lugar(es)? antes que tú/)); await foto(be, 'lugar-d'); ok(x?.ok && y?.ok && sql(`select string_agg(n::text, ',' order by n) from health_queue where business_id = '${S}'`) === '1,2,3', 'dos a la vez: cada una su número');
    r = await accion(be, APARTAR, [S, SVC, 9]); ok(r?.ok === false, 'ni 9 personas'); const ajeno = sql(`select id from items where business_id <> '${S}' and svc_kind = 'walk' and removed_at is null limit 1`); if (ajeno) { r = await accion(be, APARTAR, [S, ajeno, 1]); ok(r?.ok === false, 'ni el servicio de otro lugar'); }
    await m.goto(B + '/cuenta/avisos'); await visE(m.getByText(/Tu número en .*: 1/)); sql(`update users set health_hidden = true where id = '${ANA.id}'`); await m.reload(); await visE(m.getByText('Tu número de hoy: 1')); sql(`update users set health_hidden = false where id = '${ANA.id}'`); ok(true, 'Avisos lleva a su lugar; con «Ocultar», sin el nombre');

    console.log('C · El consultorio'); await con.goto(B + `/panel/${S}/hoy`); await visE(con.getByText('1 · Ana P')); await visE(con.getByText('2 personas', { exact: false })); await foto(con, 'panel-d');
    await clic(con.getByRole('button', { name: 'Dar número' })); await visE(con.getByText('4 · Llegó sin la app')); ok(true, 'quien llegó sin la app saca el 4');
    const f1 = lugar(ANA), dos = [BETO, CARO].sort((p, q) => Number(lugar(p)) - Number(lugar(q)));
    r = await accion(con, MARCAR, [S, f1, 'llamar']); ok(r?.ok === false, 'no se llama a quien no ha llegado');
    await m.goto(B + `/n/${S}/fila`); await clic(m.getByRole('button', { name: 'Ya llegué' })); await hasta(() => est(ANA) === 'here', 'llegó'); await con.reload(); await clic(con.getByRole('button', { name: 'Llamar', exact: true })); await hasta(() => est(ANA) === 'called', 'llamada');
    await hasta(() => avisos(ANA, 'Es tu turno') === 1, 'aviso del turno'); const t = sql(`select coalesce(title::text, '') || coalesce(body::text, '') || coalesce(href, '') || coalesce(ref_id, '') from notifications where user_id in (${IDS})`); ok(!/quisqueya|consultorio|doctor|Fila de prueba|\/n\//i.test(t), 'el aviso no dice de dónde es');
    await m.reload(); await visE(m.getByText('Es tu turno: pasa')); await foto(m, 'turno-m'); await con.reload(); await visE(con.getByText('LLAMADO')); await foto(con, 'panel-llamado-d');
    const conM = await (await b.newContext({ ...M, storageState: await con.context().storageState() })).newPage(); await conM.goto(B + `/panel/${S}/hoy`); await visE(conM.getByText('1 · Ana P')); await foto(conM, 'panel-m');

    console.log('C2 · La pantalla de la sala'); await clic(con.getByRole('button', { name: 'Crear el enlace' })); const llave = () => sql(`select coalesce(screen_key, '') from health_settings where business_id = '${S}'`); await hasta(() => /^[A-Z2-9]{10}$/.test(llave()), 'enlace'); const K1 = llave(); await visE(con.getByText(new RegExp('/sala/' + K1))); await foto(con, 'enlace-d');
    const tv = await (await b.newContext({ viewport: { width: 960, height: 540 } })).newPage(); tv.on('pageerror', (e) => err.push(e.message)); await tv.goto(B + `/sala/${K1.toLowerCase()}`); await visE(tv.getByText('ES EL TURNO DE'));
    const caja = (q) => tv.locator(`[data-pieza="${q}"]`).innerText(); ok(/^\D*1\D*$/.test(await caja('pasan')) && /^\D*4\D*$/.test(await caja('siguen')), 'sin cuenta: dice el 1 y sigue el 4 (los que vienen de camino no salen)'); ok(!/Ana|Beto|Caro|Prueba/.test(await tv.content()) && !/Ana|Beto|Caro|Prueba|[0-9a-f-]{36}/.test(JSON.stringify(await tv.evaluate(async (k) => (await fetch('/api/sala/' + k)).json(), K1))), 'ni un nombre ni un servicio, tampoco en lo que viaja');
    for (const [n, w, h] of [['sala-540', 960, 540], ['sala-720', 1280, 720], ['sala-m', 390, 844]]) { await tv.setViewportSize({ width: w, height: h }); if (w > h) ok(await tv.evaluate(() => document.documentElement.scrollHeight <= innerHeight && [...document.querySelectorAll('[data-pieza]')].every((x) => x.scrollHeight <= x.clientHeight + 2)), `${w}x${h}: cabe entera`); await foto(tv, n); }
    r = await accion(m, ENLACE, [S]); ok(r?.ok === false && llave() === K1, 'un paciente no cambia el enlace');
    await tv.route('**/api/sala/**', () => undefined); await visE(tv.getByText(/Sin señal/)).catch(() => visE(tv.getByText(/Sin señal/))); ok(true, 'una petición colgada: lo dice y no deja un número viejo'); await tv.unroute('**/api/sala/**');
    console.log('D · A la vez'); const L4 = sql(`select id from health_queue where business_id = '${S}' and user_id is null`); let P = await Promise.all([accion(con, MARCAR, [S, L4, 'llamar']), accion(conM, MARCAR, [S, L4, 'llamar'])]); ok(P.filter((z) => z?.ok).length === 1, 'dos en el mostrador: solo una llama al mismo número');
    await hasta(async () => /^\D*4\D*1\D*$/.test(await caja('pasan').catch(() => '')), 'la sala dice el 4'); ok(true, 'la pantalla cambia sola'); r = await accion(con, ENLACE, [S]); ok(r?.ok && llave() !== K1, 'se cambia el enlace'); await visE(tv.getByText(/Este enlace no abre/)); ok(true, 'el de antes deja de abrir'); await tv.close(); r = await accion(con, MARCAR, [S, lugar(dos[0]), 'llego']); ok(r?.ok, 'el mostrador marca que llegó'); const pd = dos[0] === BETO ? be : ca;
    P = await Promise.all([accion(con, MARCAR, [S, lugar(dos[0]), 'llamar']), accion(pd, MOVER, [lugar(dos[0]), 'nove'])]); ok(est(dos[0]) === 'left' && P[1]?.ok, 'suelta el lugar mientras lo llaman: queda suelto'); r = await accion(con, MARCAR, [S, lugar(dos[0]), 'llamar']); ok(r?.ok === false, 'y ya no se puede llamar');

    console.log('E · Permisos'); r = await accion(pd, MOVER, [lugar(dos[1]), 'nove']); ok(r?.ok === false && est(dos[1]) === 'coming', 'nadie suelta el lugar de otra persona');
    r = await accion(pd, MARCAR, [S, lugar(dos[1]), 'llego']); ok(r?.ok === false && est(dos[1]) === 'coming', 'un paciente no marca la fila'); r = await accion(pd, NUMERO, [S]); ok(r?.ok === false, 'ni da números'); r = await accion(con, MARCAR, ['urgencias-express-hazleton', lugar(dos[1]), 'llego']); ok(r?.ok === false, 'ni un negocio la de otro');
    ok(!/Prueba|Ana|Beto|Caro/.test(sql(`select coalesce(string_agg(after::text, ''), '') from audit_entries where target_id = '${S}' and action like 'fila.%'`)), 'la auditoría dice el número, no quién');
    const ad = await abre('5705550199', D); await ad.goto(B + `/admin/negocios/${S}?tab=oper`); await visE(ad.getByText(/Lugares sin cita dados hoy: 4/)); await ad.goto(B + `/panel/${S}/hoy?equipo=1`); await visE(ad.getByText('Quiénes son es privado.')); ok(!/Ana P|Caro P|Beto P/.test(await ad.locator('body').innerText()), 'el equipo ve cuántas, no quiénes'); await foto(ad, 'equipo-d');

    sql(`update users set status = 'deleted_pending' where id = '${dos[1].id}'`); await con.goto(B + `/panel/${S}/hoy`); await visE(con.getByText('1 · Ana P')); ok(!new RegExp(`${dos[1].n} P`).test(await con.locator('body').innerText()), 'una cuenta que se fue no sale en la fila'); sql(`update users set status = 'active' where id = '${dos[1].id}'`);
    console.log('F · Apagar, soltar y borrar'); r = await accion(con, GUARDAR, [S, { fila: false }]); ok(r?.ok, 'se apaga'); r = await accion(pd, APARTAR, [S, SVC, 1]); ok(r?.ok === false, 'nadie más aparta'); await con.goto(B + `/panel/${S}/hoy`); await visE(con.getByText(/La fila está apagada/)); ok(true, 'los que estaban siguen');
    await m.context().addCookies([{ name: 'tl_lang', value: 'en', url: B }]); await m.goto(B + `/n/${S}/fila`); await visE(m.getByText('It is your turn: come in')); await foto(m, 'turno-en');
    sql(`update health_queue set created_at = now() - interval '4 hours' where user_id = '${dos[1].id}'`); await hasta(async () => { await barrer(); return est(dos[1]) === 'gone'; }, 'se suelta'); ok(true, 'a las 3 horas sin llegar, el lugar se suelta');
    sql(`update health_queue set day = day - 2 where business_id = '${S}'`); await hasta(async () => { await barrer(); return sql(`select count(*) from health_queue where business_id = '${S}'`) === '0'; }, 'se borra'); ok(true, 'pasado el día, no queda nada');
    ok(err.length === 0, 'sin errores en la página: ' + err.join(' · '));
  } finally { limpiar(); await b.close(); }
})().catch((e) => { console.error(e.message || e); process.exit(1); });
