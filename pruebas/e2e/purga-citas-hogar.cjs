// 19 dic · Al borrar la cuenta, lo personal que una cita o una solicitud guardan DENTRO de operations.details y service_requests.form también sale
// (packages/db/mapa-de-datos.json, valores «quita:»): la dirección de la casa (casa.dir), cómo entrar (accesoNota / acceso), las notas libres (nota,
// medidas). El resto (monto, servicio, pasos, casa.id, casa.tenure) se queda y el panel del negocio abre esa cita sin error. Una cuenta de prueba
// (570-555) con una cita de Hogar, una solicitud de Hogar con nota y una urgencia de Auto ABIERTA con lugar y destino (al borrar queda cancelada); se borra por el camino real (Mi cuenta ›
// Ajustes › Borrar, con el código), pasan los 30 días (reloj movido) y corre el barrido. Después, el repaso de las cuentas YA purgadas (purga_repaso,
// 0489): una cuenta purgada con el formato viejo queda limpia y una segunda pasada no toca nada. Teléfono 390 y escritorio 1360. Base recién sembrada:
// crea lo que necesita y nada depende de otra prueba.
const ENT = require('../lib/entorno.cjs');
const { chromium } = require('playwright');
const { execSync } = require('child_process');
const { telefonoLibre } = require('../lib/telefono-libre.cjs');
const B = ENT.B, OUT = ENT.S + '/cap/';
const sql = (q) => execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -At -v ON_ERROR_STOP=1`, { input: q, stdio: ['pipe', 'pipe', 'pipe'] }).toString().trim();
const api = (p, u, b) => p.evaluate(async ([u, b]) => { const r = await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b ?? {}) }); return r.json().catch(() => ({})); }, [u, b]);
const entrar = async (p, tel) => { await p.goto(B + '/entrar'); sql(`delete from otp_codes where phone = '+1${tel}'`); const a = await api(p, '/api/cuenta/codigo', { telefono: tel }); await api(p, '/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba }); };
const barrido = () => JSON.parse(execSync(`curl -s -X POST -H 'x-barrido-token: ${ENT.TOK}' ${B}/api/interno/barrido`).toString());
const vis = async (l) => { const n = await l.count(); for (let i = 0; i < n; i++) if (await l.nth(i).isVisible()) return l.nth(i); return null; };
const clic = async (l) => { for (let i = 0; i < 40; i++) { const x = await vis(l); if (x) return x.click(); await new Promise((r) => setTimeout(r, 250)); } throw new Error('no visible: ' + l); };
const espera = async (f, v) => { for (let i = 0; i < 40; i++) { if (f() === v) return v; await new Promise((r) => setTimeout(r, 250)); } return f(); };
let n = 0; const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); n++; console.log('  ✓', m); };
const RUN = Date.now().toString(36), TAG = `pch${RUN}`;
const H = 'plomeria-rodriguez', TOMAS = '5705550222';
const CALLE = `${RUN.slice(-4)} W Oak St`, ACCESO = `Puerta del lado ${TAG}`, NOTA = `Gotea debajo del fregadero ${TAG}`, MEDIDAS = `3 x 4 pies ${TAG}`;
const LUGAR = `200 N Wyoming St ${TAG}`, REF = `Frente a la farmacia ${TAG}`, DEST = `Taller del primo ${TAG}`;

(async () => {
  const T = telefonoLibre('5705553');
  sql(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, lang, is_test) values ('+1${T}', now(), 'Rosa', 'Purga', 'hzl', 'es', true) on conflict (phone) do nothing`);
  const U = sql(`select id from users where phone = '+1${T}'`);
  // ── 0 · Lo suyo: su casa, una cita de Hogar, una solicitud de Hogar y una urgencia de Auto ──
  const DIR = sql(`insert into user_addresses (user_id, label, street, zip, geo, geo_quality, city_id, is_default) values ('${U}', 'casa', '${CALLE}', '18201', st_setsrid(st_point(-75.9775, 40.9584), 4326)::geography, 'numero', 'hzl', true) returning id`).split('\n')[0];
  const CASA = sql(`insert into user_homes (user_id, address_id, kind, tenure, access_note, is_default) values ('${U}', '${DIR}', 'casa', 'inq', '${ACCESO}', true) returning id`).split('\n')[0];
  const ITEM = sql(`select id from items where business_id = '${H}' and module = 'svc' and removed_at is null order by id limit 1`);
  const C = 'C-' + sql(`select nextval('operations_appt_seq')`).split('\n')[0];
  const DET = JSON.stringify({ svc: { es: 'Reparar fuga', en: 'Fix a leak' }, svcId: ITEM, k: 'fijo', rubro: 'hogar', sms: true, casa: { id: CASA, dir: `${CALLE}, 18201`, tenure: 'inq' }, win: 600, area: 'cocina', acceso: 'casa', accesoNota: ACCESO, landlord: true, piezas: false });
  sql(`insert into operations (number, kind, city_id, business_id, user_id, status, scheduled_at, duration_min, buffer_min, customer_note, details, subtotal_cents, total_cents, deposit_cents, pay_mode, client_key, is_test, confirmed_at, answered_at)
       values ('${C}', 'appointment', 'hzl', '${H}', '${U}', 'confirmed', now() + interval '3 days', 60, 0, '${NOTA}', '${DET}'::jsonb, 15000, 15000, 0, 'local', gen_random_uuid(), true, now(), now())`);
  const Q = 'Q-' + sql(`select nextval('service_request_seq')`);
  const FQ = JSON.stringify({ clave: require('crypto').randomUUID(), svc: { es: 'Remodelar la cocina', en: 'Kitchen remodel' }, k: 'pres', nota: NOTA, areas: ['cocina'], medidas: MEDIDAS, cuando: 'sem', casa: { dir: `${CALLE}, 18201`, tenure: 'inq' }, acceso: ACCESO });
  sql(`insert into service_requests (number, mode, user_id, city_id, category_id, rubro, home_id, form, respond_by) values ('${Q}', 'pq', '${U}', 'hzl', 'NEG-HOGAR', 'hogar', '${CASA}', '${FQ}'::jsonb, now() + interval '1 day')`);
  const E = 'E-' + sql(`select nextval('service_request_seq')`);
  const FE = JSON.stringify({ clave: require('crypto').randomUUID(), svc: { es: 'Grúa', en: 'Tow' }, k: 'grua', ek: 'u:grua', nota: NOTA, cuando: 'now', veh: { t: '2015 Toyota Corolla', mi: 90000 } });
  sql(`insert into service_requests (number, mode, user_id, city_id, category_id, rubro, form, respond_by, status, address_text, address_ref, address_geom, tow_dest)
       values ('${E}', 'em', '${U}', 'hzl', 'NEG-AUTO', 'auto', '${FE}'::jsonb, now() + interval '1 day', 'sent', '${LUGAR}', '${REF}', st_setsrid(st_point(-75.97987, 40.95613), 4326)::geography, '${DEST}')`);
  ok(sql(`select count(*) from operations where user_id = '${U}' and details ? 'accesoNota'`) === '1' && sql(`select count(*) from service_requests where user_id = '${U}' and (form ? 'nota')`) === '2', `la cuenta ${T.slice(-4)} tiene su cita ${C}, su solicitud ${Q} y su urgencia ${E}`);
  ok(sql(`select status || '|' || (respond_by > now()) from service_requests where number = '${E}'`) === 'sent|true', `la urgencia ${E} está abierta (buscando quién vaya)`);

  const br = await chromium.launch(); const err = [];
  try {
    // ── 1 · Borra su cuenta por el camino real (con el código) ──
    console.log('1 · Mi cuenta › Ajustes › Borrar mi cuenta');
    const m = await (await br.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true })).newPage();
    m.on('pageerror', (e) => err.push(e.message));
    await entrar(m, T);
    await m.goto(B + '/cuenta/ajustes/borrar'); await clic(m.getByText('Ya no la uso', { exact: true })); await clic(m.getByText('Seguir', { exact: true }));
    sql(`delete from otp_codes where phone = '+1${T}'`); await clic(m.getByText('Mandarme el código', { exact: true }));
    await m.getByText(/Sandbox: el código es \d{6}/).first().waitFor();
    const cod = (await (await vis(m.getByText(/Sandbox: el código es \d{6}/))).textContent()).match(/\d{6}/)[0];
    await (await vis(m.getByPlaceholder('482913'))).fill(cod); await clic(m.getByText('Borrar mi cuenta', { exact: true }).last());
    ok(await espera(() => sql(`select (delete_at > now() + interval '29 days')::text from users where id = '${U}'`), 'true') === 'true', 'el borrado queda programado a 30 días');
    barrido();
    ok(sql(`select count(*) from operations where user_id = '${U}' and details ? 'accesoNota'`) === '1', 'faltan 30 días: la cita sigue igual');

    // ── 2 · Pasan los 30 días: la purga por el mapa ──
    console.log('2 · Pasan los 30 días: la purga');
    sql(`update users set delete_at = now() - interval '1 minute' where id = '${U}'`);
    // DE (0556) · Una cita aceptada y por delante hace esperar a la purga (la espera entera la prueba vivo-regla): aquí el reloj también pasó para ella.
    ok(sql(`select cuenta_con_vivo('${U}')`) === 't', 'con la cita aceptada por delante, la cuenta tiene algo vivo');
    sql(`update operations set scheduled_at = scheduled_at - interval '45 days', sent_at = sent_at - interval '45 days', answered_at = answered_at - interval '45 days', confirmed_at = confirmed_at - interval '45 days' where user_id = '${U}'`);
    barrido();
    ok(sql(`select (purged_at is not null)::text from users where id = '${U}'`) === 'true', 'la purga quedó completa (purged_at)');
    const d = JSON.parse(sql(`select details from operations where number = '${C}'`));
    ok(!('accesoNota' in d) && !('dir' in d.casa), 'operations.details: sin casa.dir ni accesoNota');
    ok(d.casa.id === CASA && d.casa.tenure === 'inq' && d.svc.es === 'Reparar fuga' && d.svcId === ITEM && d.win === 600 && d.area === 'cocina' && d.acceso === 'casa', 'el resto de details sigue: casa.id, casa.tenure, servicio, ventana, área y acceso (casa o llave)');
    ok(sql(`select status || '|' || total_cents || '|' || subtotal_cents || '|' || (customer_note is null) from operations where number = '${C}'`) === 'confirmed|15000|15000|true', 'la cita: estado y montos iguales, la nota de la persona anulada');
    const fq = JSON.parse(sql(`select form from service_requests where number = '${Q}'`));
    ok(!('nota' in fq) && !('acceso' in fq) && !('medidas' in fq) && !('dir' in fq.casa), 'service_requests.form: sin nota, acceso ni casa.dir');
    ok(fq.svc.es === 'Remodelar la cocina' && fq.k === 'pres' && fq.casa.tenure === 'inq' && fq.cuando === 'sem' && fq.areas[0] === 'cocina', 'el resto del form sigue: servicio, tipo, casa.tenure, cuándo y áreas');
    const fe = JSON.parse(sql(`select form from service_requests where number = '${E}'`));
    ok(!('nota' in fe) && fe.ek === 'u:grua' && fe.svc.es === 'Grúa' && fe.veh.t === '2015 Toyota Corolla', 'la urgencia de Auto: sin la nota, con el tipo, el servicio y el vehículo');
    ok(sql(`select (address_text is null and address_ref is null and address_geom is null and tow_dest is null)::text from service_requests where number = '${E}'`) === 'true', 'la urgencia de Auto: lugar, referencia, punto y destino anulados');
    ok(sql(`select status from service_requests where number = '${E}'`) === 'cancelled', 'la urgencia de Auto que estaba abierta queda cancelada');
    for (const x of [CALLE, ACCESO, NOTA, MEDIDAS, LUGAR, REF, DEST, TAG]) ok(sql(`select count(*) from operations where user_id = '${U}' and (details::text like '%${x}%' or coalesce(customer_note, '') like '%${x}%')`) === '0'
      && sql(`select count(*) from service_requests where user_id = '${U}' and (form::text || coalesce(address_text, '') || coalesce(address_ref, '') || coalesce(tow_dest, '')) like '%${x}%'`) === '0', `ningún texto suyo queda: «${x}»`);
    ok(sql(`select count(*) from datos_purga_pendiente('${U}', null)`) === '0', 'datos_purga_pendiente: nada pendiente (las claves «quita:» incluidas)');

    // ── 3 · El panel del negocio abre esa cita sin error ──
    console.log('3 · El panel del negocio abre la cita');
    for (const [w, h, nom] of [[1360, 900, '1360'], [390, 844, '390']]) {
      const p = await (await br.newContext({ viewport: { width: w, height: h } })).newPage(); p.on('pageerror', (e) => err.push(`panel ${nom} ` + e.message));
      await entrar(p, TOMAS);
      const r = await p.goto(B + `/panel/${H}/hoy?det=cita:${C}`, { timeout: 120000 }); await p.getByText(C, { exact: false }).first().waitFor({ timeout: 60000 });
      const t = (await p.innerText('body')).replace(/\s+/g, ' ');
      ok(r.status() === 200 && !t.includes('undefined') && !t.includes(CALLE) && !t.includes(ACCESO), `panel (${nom}): abre ${C}, sin «undefined» ni la casa ni el acceso`);
      await p.screenshot({ path: OUT + `pch-panel-cita-${nom}.png`, fullPage: true });
    }

    // ── 4 · El repaso de las cuentas YA purgadas (0489) ──
    console.log('4 · El repaso de una cuenta ya purgada con el formato viejo');
    const UB = sql(`insert into users (first_name, home_city_id, lang, is_test, status, delete_at, purged_at) values ('Cuenta borrada', 'hzl', 'es', true, 'deleted', now() - interval '40 days', now() - interval '10 days') returning id`).split('\n')[0];
    sql(`insert into purge_runs (user_id, city_id, delete_at, started_at, finished_at, tables_n, rows_n, pending_n, businesses_n, media_n, ok, is_test) values ('${UB}', 'hzl', now() - interval '40 days', now() - interval '10 days', now() - interval '10 days', 10, 20, 0, 0, 0, true, true)`);
    const CB = 'C-' + sql(`select nextval('operations_appt_seq')`).split('\n')[0];
    sql(`insert into operations (number, kind, city_id, business_id, user_id, status, scheduled_at, duration_min, buffer_min, details, subtotal_cents, total_cents, deposit_cents, pay_mode, client_key, is_test)
         values ('${CB}', 'appointment', 'hzl', '${H}', '${UB}', 'done', now() - interval '20 days', 60, 0, '${JSON.stringify({ svc: { es: 'Reparar fuga', en: 'Fix a leak' }, k: 'fijo', casa: { id: CASA, dir: `${CALLE}, 18201`, tenure: 'dueno' }, accesoNota: ACCESO, pickup: 'texto', drop: null })}'::jsonb, 9000, 9000, 0, 'local', gen_random_uuid(), true)`);
    // Como si el mapa acabara de cambiar: la regla de operations vuelve a tener otra huella.
    sql(`update purga_repaso set version = repeat('0', 32), desde = null, hecho_at = null where regla = 'operations.user_id'`);
    for (let i = 0; i < 6 && sql(`select (hecho_at is null)::text from purga_repaso where regla = 'operations.user_id'`) !== 'false'; i++) barrido();
    ok(sql(`select (hecho_at is not null)::text from purga_repaso where regla = 'operations.user_id'`) === 'true', 'el repaso llegó al final y se apagó (hecho_at)');
    const db = JSON.parse(sql(`select details from operations where number = '${CB}'`));
    ok(!('accesoNota' in db) && !('dir' in db.casa) && !('drop' in db) && db.casa.tenure === 'dueno' && db.pickup === 'texto' && db.svc.es === 'Reparar fuga', 'la cuenta ya purgada: sin casa.dir, accesoNota ni drop (aunque fuera null); «pickup» de texto queda igual; el resto sigue');
    ok(sql(`select count(*) from datos_purga_pendiente('${UB}', null) x where x.tabla = 'operations'`) === '0', 'la cuenta ya purgada: nada pendiente en operations');
    const x0 = sql(`select xmin::text from operations where number = '${CB}'`);
    sql(`update purga_repaso set version = repeat('0', 32), desde = null, hecho_at = null where regla = 'operations.user_id'`);
    for (let i = 0; i < 6 && sql(`select (hecho_at is null)::text from purga_repaso where regla = 'operations.user_id'`) !== 'false'; i++) barrido();
    ok(sql(`select xmin::text from operations where number = '${CB}'`) === x0, 'una segunda pasada del repaso no toca la fila (sin nada pendiente)');
    ok(err.length === 0, 'sin errores en las páginas: ' + err.join(' | '));
    console.log(`OK (${n})`);
  } finally { sql(`update service_requests set status = 'cancelled', updated_at = now() where number = '${E}' and status = 'sent'`); await br.close(); } // si la corrida se corta antes del borrado, la urgencia abierta no queda viva
})().catch((e) => { console.error(e); process.exit(1); });
