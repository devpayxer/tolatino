// 8e · Lo nativo de cada app — de punta a punta (Playwright, teléfono 390 y escritorio 1360) contra :3100 (servir8f.sh).
// Seguridad · S-10 · La entrega no depende solo del punto que manda el teléfono — de punta a punta (Playwright, teléfono 390 y escritorio 1360).
// Un pedido a domicilio (el negocio NO pide prueba): Juan empieza la entrega y su teléfono manda posiciones normales → ninguna señal. Después llega un
// lote con la marca de ubicación simulada de Android y un salto de lugar imposible → quedan dos señales (sin posición, solo inserción), UNA incidencia
// «ubicacion» abierta y en la cola del Super Admin; el lote no se guarda distinto (las posiciones buenas siguen entrando). Al entregar, la pantalla dice
// que la prueba es obligatoria en esta entrega y «Entregado» espera la prueba; la base tampoco cierra sin ella. Con el código del cliente, se entrega.
const ENT = require('../lib/entorno.cjs');
require('../lib/negocio-nuevo.cjs').sinTopeDePedidos('5705550122'); // lo que Marisol pidió en otras pruebas no cuenta en su tope de hoy (24 dic)
const { chromium } = require('playwright'); const { execSync } = require('child_process');
const S = ENT.S, OUT = S + '/cap/', B = ENT.B;
const sql = (q) => execSync(`docker exec ${ENT.DB} psql -U tolatino -d tolatino -At -c "${q.replace(/"/g, '\\"').replace(/\$/g, '\\$')}"`, { stdio: ['pipe', 'pipe', 'pipe'] }).toString().trim();
const sqlErr = (q) => { try { sql(q); return ''; } catch (e) { return String(e.stderr || e.message); } };
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
const entrar = async (p, tel) => { await p.goto(B + '/entrar'); sql(`delete from otp_codes where phone = '+1${tel}'`); const a = await api(p, '/api/cuenta/codigo', { telefono: tel }); const r = await api(p, '/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba }); if (!r.ok) throw new Error('no entró ' + tel); };
let n = 0; const ok = (x, m) => { if (!x) throw new Error('ASSERT ' + m); n++; console.log('  ✓', m); };
const espera = async (f, ms = 20000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await f()) return true; await new Promise((r) => setTimeout(r, 300)); } return false; };
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
const vis = async (l) => { const k = await l.count(); for (let i = 0; i < k; i++) if (await l.nth(i).isVisible()) return l.nth(i); return null; };
const clic = async (l) => { for (let i = 0; i < 40; i++) { const x = await vis(l); if (x) return x.click(); await dormir(250); } throw new Error('no visible: ' + l + ' · la página dice: ' + (await l.page().locator('body').innerText().catch(() => '')).replace(/\s+/g, ' ').slice(0, 300)); };
const BIZ = 'sabor-dominicano', P = '/panel/' + BIZ, DUENO = '5705550133', JUAN = '5705550144', MARI = '5705550122';
const U = (tel) => `(select id from users where phone = '+1${tel}')`;
const op = (num, c) => sql(`select ${c} from operations where number = '${num}'`);
const senales = (num, c = "string_agg(kind, ',' order by kind)") => sql(`select ${c} from delivery_location_signals where operation_id = (select id from operations where number = '${num}')`);
const punto = (i) => ({ latitude: 40.95500 + i * 0.00024, longitude: -75.97818, accuracy: 8 });
const postRuta = async (req, token, cuerpo) => { for (let i = 0; ; i++) { await dormir(1150); const r = await req.post(B + '/api/ruta/posicion', { headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, data: cuerpo }); let j = {}; try { j = await r.json(); } catch {} if (r.status() !== 429 || i >= 4) return { st: r.status(), ...j }; } };

(async () => {
  // ── Preparar (solo esta base) ──
  sql(`update feature_flags set enabled = true where key = 'app.ubicacion_vivo'`);
  sql(`insert into platform_config (key, value) values ('ubic_cada_s', '5'::jsonb), ('ubic_min_m', '5'::jsonb) on conflict (key) do update set value = excluded.value`);
  sql(`delete from platform_config where key in ('ubic_cliente_desde', 'ubic_retener_dias', 'ubic_vel_max_mps', 'ubic_vieja_s')`);
  sql(`update business_hours set ranges='[["00:00","00:00"]]'::jsonb, open=true where business_id='${BIZ}' and module=''`);
  sql(`update delivery_settings set delivery=true, pickup=true, pay_cash_delivery=true, pay_card=false, ask_tip=true, zone_mi=3, fee_cents=300, free_over_cents=4000, min_order_cents=0, travel_min=15, last_delivery_min=0, who='team', external_app=null, auto_accept=false, proof=false, pickup_code=false where business_id='${BIZ}'`);
  sql(`update businesses set modules_off = modules_off - 'delivery' where id='${BIZ}'`);
  sql(`update items set sold_out = false, stock_left = greatest(stock_left, stock_par), stock_day = null where business_id='${BIZ}'`); sql(`update menu_settings set pause_until = null where business_id='${BIZ}'`);
  sql(`update operations set respond_by = now() - interval '1 minute' where user_id = ${U(MARI)} and status = 'pending'`);
  sql(`update operations set driver_id = null where driver_id in (select id from delivery_drivers where business_id = '${BIZ}') and status = 'confirmed'`);
  sql(`update delivery_drivers set status = 'removed', removed_at = now(), online = false, invite_code = null where business_id = '${BIZ}' and status <> 'removed'`);
  sql(`insert into delivery_drivers (business_id, user_id, display_name, phone, vehicle, status, online, online_at, accepted_at) values ('${BIZ}', ${U(JUAN)}, 'Juan Repartidor', '+1${JUAN}', 'moto', 'active', true, now(), now())`);
  if (sql(`select count(*) from user_addresses where user_id = ${U(MARI)} and removed_at is null and is_default`) === '0')
    sql(`insert into user_addresses (user_id, label, street, apt, zip, city_id, is_default, geo, geo_quality) select id, 'casa', '118 E Broad St', '', '18201', 'hzl', true, st_geogfromtext('POINT(-75.9746 40.9584)'), 'numero' from users where phone = '+1${MARI}'`);
  // Precondición propia (CI 50083752591, anchos 3/8): dlv2f4, antes en la misma parte, deja la Casa de Marisol con «déjalo en la puerta» guardado; el
  // pedido salía «en la puerta», donde solo vale la foto (sin el campo del código), y la prueba esperaba el código. Aquí se entrega en la mano.
  sql(`update user_addresses set drop_pref = null where user_id = ${U(MARI)} and removed_at is null and drop_pref is not null`);
  const br = await chromium.launch(), errs = [];
  const pagina = async (k, w, o = {}) => {
    const cx = await br.newContext({ viewport: { width: w, height: w > 500 ? 900 : 844 }, deviceScaleFactor: w > 500 ? 1 : 2, locale: 'es-US', ...(o.geo ? { geolocation: o.geo, permissions: ['geolocation'] } : {}) });
    const p = await cx.newPage(); p.on('pageerror', (e) => errs.push(`${k}: ${e.message}`)); return p;
  };
  const det = (d) => d.locator('aside[data-screen-label="Panel v2 · detalle"]');
  try {
    const m = await pagina('cliente', 390), d = await pagina('negocio', 1360), j = await pagina('repartidor', 390, { geo: punto(0) });
    await entrar(m, MARI); await entrar(d, DUENO); await entrar(j, JUAN);
    await m.goto(B + '/n/' + BIZ); await m.evaluate(() => { localStorage.setItem('tl-carrito-v1', JSON.stringify({ 'sabor-dominicano': { at: Date.now(), lines: [{ id: '7', ch: {}, q: 1, nt: '', k: {} }] } })); localStorage.setItem('tl-modo-v1', JSON.stringify({ 'sabor-dominicano': 'delivery' })); });
    await m.goto(B + '/n/' + BIZ + '/pagar'); await m.getByText(/Casa · /).first().waitFor();
    await m.locator('[data-screen-label="Checkout · barra"]').getByText(/^Enviar pedido/).click(); await m.waitForURL(/\/pedido\/\d+$/); const n1 = m.url().split('/').pop();
    await d.goto(B + P + '/hoy?det=ped:' + n1); await clic(det(d).getByText('Aceptar', { exact: true })); await d.waitForTimeout(800);
    await d.goto(B + P + '/hoy?det=ped:' + n1); await clic(det(d).getByText('Asignar', { exact: true })); await d.getByText(/Asignado a Juan/).first().waitFor();
    ok(op(n1, "mode||'|'||(driver_id is not null)") === 'delivery|true', `pedido #${n1} a domicilio, asignado a Juan (el negocio no pide prueba)`);
    // Juan empieza: el token llega a su teléfono.
    let token = null; await j.route('**/api/ruta/posicion', async (rt) => { const hh = await rt.request().allHeaders(); if (hh.authorization) token = hh.authorization.slice(7); await rt.continue(); });
    await j.goto(B + '/repartidor?p=' + n1); await clic(j.getByRole('button', { name: 'Voy por el pedido' }));
    ok(await espera(() => /^[A-Za-z0-9_-]{43}$/.test(token ?? ''), 30000), 'la entrega empieza y el teléfono manda con su token');
    const anon = (await br.newContext()).request;
    // (1) Posiciones normales (como las del nativo): ninguna señal.
    const t0 = Date.now();
    const bien = await postRuta(anon, token, { fuente: 'app', p: [1, 2, 3].map((i) => ({ t: t0 + i * 1000, lat: punto(i).latitude, lng: punto(i).longitude, acc: 5 + i, vel: 4 })) });
    ok(bien.st === 200 && bien.aceptadas >= 1, 'un lote normal se guarda');
    ok(senales(n1, 'count(*)') === '0', 'un lote normal no deja ninguna señal');
    // (2) La marca de simulada y un salto de ~5,5 km en 2 s: señales, sin cambiar lo que se guarda (la del salto se descarta como siempre).
    const t1 = Date.now() + 4000;
    const raro = await postRuta(anon, token, { fuente: 'app', p: [{ t: t1, lat: punto(5).latitude, lng: punto(5).longitude, acc: 5, vel: 4, sim: true }, { t: t1 + 2000, lat: punto(5).latitude + 0.05, lng: punto(5).longitude, acc: 5, vel: 4, sim: true }] });
    ok(raro.st === 200 && raro.aceptadas === 1 && raro.rechazadas === 1, 'el lote con la ubicación que no cuadra: la buena entra, la del salto no (como antes)');
    ok(senales(n1) === 'salto,simulada', 'quedan las señales «salto» y «simulada»');
    ok(senales(n1, "bool_and(rider_user_id = " + U(JUAN) + ") and bool_and(source = 'app')") === 't', 'las señales son de Juan y del teléfono');
    ok(sql(`select count(*) from information_schema.columns where table_name = 'delivery_location_signals' and (data_type = 'USER-DEFINED' or column_name ~ '^(lat|lng|geom|geo)$')`) === '0', 'las señales no guardan posición');
    ok(/es solo de inserción/.test(sqlErr(`update delivery_location_signals set n = 2 where operation_id = (select id from operations where number = '${n1}')`)), 'las señales no se editan (solo inserción)');
    ok(/es solo de inserción/.test(sqlErr(`delete from delivery_location_signals where operation_id = (select id from operations where number = '${n1}')`)), 'las señales no se borran');
    const inc = sql(`select i.id||'|'||i.status||'|'||(i.driver_user = ${U(JUAN)}) from delivery_incidents i where i.operation_id = (select id from operations where number = '${n1}') and i.kind = 'ubicacion'`);
    ok(/^\d+\|open\|true$/.test(inc), 'una incidencia «ubicacion» abierta para el equipo');
    ok(sql(`select priority from queue_items where queue = 'entrega' and subject_kind = 'delivery_incident' and subject_id = '${inc.split('|')[0]}' and status = 'open'`) === 'alta', 'la incidencia está en la cola del Super Admin (alta)');
    // Otro lote raro: no abre otra incidencia (una por entrega) y respeta el tope por minuto.
    await postRuta(anon, token, { fuente: 'app', p: [{ t: t1 + 9000, lat: punto(6).latitude, lng: punto(6).longitude, acc: 5, sim: true }] });
    ok(sql(`select count(*) from delivery_incidents where operation_id = (select id from operations where number = '${n1}') and kind = 'ubicacion'`) === '1' && senales(n1, 'count(*)') === '2', 'otro lote en el mismo minuto: ni otra incidencia ni otra fila');
    // (3) Al entregar: la prueba es obligatoria en esta entrega.
    await clic(j.getByRole('button', { name: 'Recogí, voy en camino' })); await clic(j.getByRole('button', { name: 'Llegué' })); await clic(j.getByRole('button', { name: /^Cobrar \$/ }));
    await j.getByText('PRUEBA DE ENTREGA · OBLIGATORIA EN ESTA ENTREGA').first().waitFor();
    const entregar = j.getByRole('button', { name: /^Cobré \$.* · Entregado$/ });
    ok(await (await vis(entregar)).isDisabled(), '«Entregado» espera la foto o el código del cliente');
    await j.screenshot({ path: OUT + 's10-prueba-m.png', fullPage: true });
    ok(/senales_sin_prueba|señales de ubicación sin la prueba/.test(sqlErr(`update operations set status = 'done', stage = 'delivered', done_at = now() where number = '${n1}'`)), 'la base tampoco cierra la entrega con señales sin la prueba');
    const cod = sql(`select cliente from delivery_codes where operation_id = (select id from operations where number = '${n1}')`);
    await j.getByLabel('O EL CÓDIGO DEL CLIENTE · 4 NÚMEROS').fill(cod); await clic(entregar); await j.getByText(/Entregado\. Gracias/).first().waitFor();
    ok(op(n1, 'status') === 'done' && sql(`select count(*) from delivery_proofs where operation_id = (select id from operations where number = '${n1}') and kind = 'codigo'`) === '1', 'con el código del cliente se entrega (y queda la prueba)');
    // El Super Admin la ve en Repartidores con su nombre.
    const ad = await pagina('admin', 1360); await entrar(ad, '5705550199'); await ad.goto(B + '/admin/repartidores/' + sql(`select id from users where phone = '+1${JUAN}'`));
    ok(await espera(async () => /Señales de ubicación que no cuadran en la entrega/.test(await ad.locator('body').innerText().catch(() => ''))), 'el Super Admin ve la incidencia en la ficha del repartidor');
    await ad.screenshot({ path: OUT + 's10-admin-d.png', fullPage: true });
    ok(errs.length === 0, 'sin errores de página' + (errs.length ? ': ' + errs.join(' | ') : ''));
    console.log(`\n${n} comprobaciones · seg10 OK`);
  } finally { await br.close(); }
})().catch((e) => { console.error('✗', e.message); process.exit(1); });
