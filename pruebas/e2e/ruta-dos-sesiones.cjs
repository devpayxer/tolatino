// 26 dic · El mismo repartidor con dos sesiones abiertas (su teléfono con la app y una pestaña): la pestaña, al refrescarse, pedía sola el token de la entrega y anulaba el del teléfono,
// que dejaba de compartir sin decirlo; el cliente perdía al repartidor. Ahora lo decide el servidor (lib/ruta.ts reanudar) por la última posición recibida. Se fuerza cada caso:
// el refresco de la otra, recargar la misma, tocar «Compartir» en la otra, y la otra callada un rato (nunca se queda sin nadie). Lo casual (los 8 s del refresco) no decide nada aquí.
const ENT = require('../lib/entorno.cjs');
require('../lib/negocio-nuevo.cjs').sinTopeDePedidos('5705550122');
const { chromium } = require('playwright'); const { execSync } = require('child_process');
const B = ENT.B;
const sql = (q) => execSync(`docker exec ${ENT.DB} psql -U tolatino -d tolatino -At -c "${q.replace(/"/g, '\\"').replace(/\$/g, '\\$')}"`, { stdio: ['pipe', 'pipe', 'pipe'] }).toString().trim();
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
const entrar = async (p, tel) => { await p.goto(B + '/entrar'); sql(`delete from otp_codes where phone = '+1${tel}'`); const a = await api(p, '/api/cuenta/codigo', { telefono: tel }); const r = await api(p, '/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba }); if (!r.ok) throw new Error('no entró ' + tel); };
let n = 0; const ok = (x, m) => { if (!x) throw new Error('ASSERT ' + m); n++; console.log('  ✓', m); };
const espera = async (f, ms = 20000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await f()) return true; await new Promise((r) => setTimeout(r, 300)); } return false; };
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
const vis = async (l) => { const k = await l.count(); for (let i = 0; i < k; i++) if (await l.nth(i).isVisible()) return l.nth(i); return null; };
const clic = async (l) => { for (let i = 0; i < 40; i++) { const x = await vis(l); if (x) return x.click(); await dormir(250); } throw new Error('no visible: ' + l + ' · la página dice: ' + (await l.page().locator('body').innerText().catch(() => '')).replace(/\s+/g, ' ').slice(0, 300)); };
const BIZ = 'sabor-dominicano', P = '/panel/' + BIZ, DUENO = '5705550133', JUAN = '5705550144', MARI = '5705550122';
const U = (tel) => `(select id from users where phone = '+1${tel}')`;
const track = (num, c) => sql(`select ${c} from delivery_tracks t join operations o on o.id = t.operation_id where o.number = '${num}' order by t.id desc limit 1`);
const AND = 'Mozilla/5.0 (Linux; Android 14; Pixel 6a) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36';
const rot = (app, plat) => ` TLApp/${app}/${plat}/1.0.0 (7)`;
const punto = (i) => ({ latitude: 40.95500 + i * 0.00024, longitude: -75.97818, accuracy: 8 });
const PUENTE = `if (window === window.top) {
  window.__puente = []; window.__cbs = {};
  const M = (n, ms) => ({ name: n, methods: ms.map((x) => ({ name: x, rtype: x === 'addListener' ? 'callback' : 'promise' })) });
  if (/Android/.test(navigator.userAgent)) window.androidBridge = { postMessage: (m) => window.__puente.push(m) };
  else window.webkit = { messageHandlers: { bridge: { postMessage: (m) => window.__puente.push(m) } } };
  window.__ruta = { activo: false };
  window.Capacitor = { PluginHeaders: [M('TLRuta', ['empezar', 'detener', 'estado', 'permiso']), M('TLPantalla', ['mantener', 'brillo', 'ajustes', 'linterna', 'fijar', 'soltar', 'fijada']),
      M('Share', ['share']), M('Haptics', ['notification', 'impact']), M('TLReporte', ['anotar', 'leer', 'ultimaCaptura', 'agitar', 'cierres', 'addListener', 'removeListener']),
      M('SplashScreen', ['hide']), M('App', ['addListener', 'exitApp']), M('AppLauncher', ['openUrl']), M('PushNotifications', ['checkPermissions', 'requestPermissions', 'register', 'addListener', 'removeAllListeners'])],
    nativePromise: (p, m, o) => { window.__puente.push({ p, m, o });
      if (p === 'TLRuta') {
        if (m === 'empezar') { window.__ruta = { activo: true, entrega: o.entrega, pendientes: 0, sinSenal: false }; return Promise.resolve({ estado: 'ok' }); }
        if (m === 'detener') { window.__ruta = { activo: false }; return Promise.resolve(); }
        if (m === 'estado') return Promise.resolve(window.__ruta);
        if (m === 'permiso') return Promise.resolve({ estado: 'concedido' });
      }
      if (p === 'TLPantalla' && m === 'fijar') { window.__fijada = true; return Promise.resolve({ ok: true }); }
      if (p === 'TLPantalla' && m === 'fijada') return Promise.resolve({ fijada: !!window.__fijada });
      if (p === 'TLPantalla' && m === 'linterna') return Promise.resolve({ ok: false });
      if (p === 'TLReporte' && m === 'leer') return Promise.resolve({ lineas: [] });
      if (p === 'TLReporte' && m === 'cierres') return Promise.resolve({ cierres: [] });
      if (p === 'PushNotifications' && m === 'checkPermissions') return Promise.resolve({ receive: 'denied' });
      return Promise.resolve({}); },
    nativeCallback: (p, m, o, cb) => { window.__puente.push({ p, m, o }); return 'cb' + Math.random(); },
  };
}`;
const llamadas = async (p, plug, met) => (await p.evaluate(() => window.__puente || [])).filter((x) => x.p === plug && x.m === met);
const postRuta = async (req, token, cuerpo) => { for (let i = 0; ; i++) { await dormir(1150); const r = await req.post(B + '/api/ruta/posicion', { headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, data: cuerpo }); let j = {}; try { j = await r.json(); } catch {} if (r.status() !== 429 || i >= 4) return { st: r.status(), ...j }; } };

// Lo que toca de la semilla (Configuración, la bandera, el horario, la entrega y la pausa del negocio): se guarda antes y se devuelve al salir, pase lo que pase.
const CLAVES = `('ubic_cada_s', 'ubic_min_m', 'ubic_cliente_desde', 'ubic_retener_dias', 'ubic_vel_max_mps', 'ubic_vieja_s')`;
const DE = [['feature_flags', "key = 'app.ubicacion_vivo'", 'enabled'], ['business_hours', `business_id = '${BIZ}' and module = ''`, 'ranges, open'], ['menu_settings', `business_id = '${BIZ}'`, 'pause_until'], ['businesses', `id = '${BIZ}'`, 'modules_off'],
  ['delivery_settings', `business_id = '${BIZ}'`, 'delivery, pickup, pay_cash_delivery, pay_card, ask_tip, zone_mi, fee_cents, free_over_cents, min_order_cents, travel_min, last_delivery_min, who, external_app, auto_accept, proof, pickup_code']];
const LLAVE = { feature_flags: 't.key = x.key', business_hours: 't.business_id = x.business_id and t.module = x.module and t.weekday = x.weekday', menu_settings: 't.business_id = x.business_id', businesses: 't.id = x.id', delivery_settings: 't.business_id = x.business_id' };
const filas = (t, w) => sql(`select coalesce(jsonb_agg(to_jsonb(t)), '[]') from ${t} t where ${w}`);
const antes = DE.map(([t, w]) => filas(t, w)), config = filas('platform_config', `key in ${CLAVES}`), lit = (x) => `'${x.replace(/'/g, "''")}'::jsonb`;
process.on('exit', () => {
  const q = [`delete from platform_config where key in ${CLAVES}`, `insert into platform_config select * from jsonb_populate_recordset(null::platform_config, ${lit(config)})`,
    ...DE.map(([t, , c], i) => `update ${t} t set ${c.split(', ').map((k) => `${k} = x.${k}`).join(', ')} from jsonb_populate_recordset(null::${t}, ${lit(antes[i])}) x where ${LLAVE[t]}`)];
  try { execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -q -1 -v ON_ERROR_STOP=1`, { input: q.join(';\n') + ';\n', stdio: ['pipe', 'pipe', 'pipe'] }); } catch (e) { console.error('no se devolvió la semilla:', String(e.stderr || e.message).slice(0, 400)); process.exitCode = 1; }
});

(async () => {
  sql(`update feature_flags set enabled = true where key = 'app.ubicacion_vivo'`);
  sql(`insert into platform_config (key, value) values ('ubic_cada_s', '5'::jsonb), ('ubic_min_m', '5'::jsonb) on conflict (key) do update set value = excluded.value`);
  sql(`delete from platform_config where key in ('ubic_cliente_desde', 'ubic_retener_dias', 'ubic_vel_max_mps', 'ubic_vieja_s')`);
  sql(`update business_hours set ranges='[["00:00","00:00"]]'::jsonb, open=true where business_id='${BIZ}' and module=''`);
  sql(`update delivery_settings set delivery=true, pickup=true, pay_cash_delivery=true, pay_card=false, ask_tip=true, zone_mi=3, fee_cents=300, free_over_cents=4000, min_order_cents=0, travel_min=15, last_delivery_min=0, who='team', external_app=null, auto_accept=false, proof=false, pickup_code=false where business_id='${BIZ}'`); // 9b-3 · sin código de recogida ni prueba (la semilla 0063 los enciende en el sandbox; neg9n prueba esos caminos)
  sql(`update businesses set modules_off = modules_off - 'delivery' where id='${BIZ}'`);
  sql(`update items set sold_out = false, stock_left = greatest(stock_left, stock_par), stock_day = null where business_id='${BIZ}'`); sql(`update menu_settings set pause_until = null where business_id='${BIZ}'`);
  sql(`update operations set respond_by = now() - interval '1 minute' where user_id = ${U(MARI)} and status = 'pending'`);
  sql(`update operations set driver_id = null where driver_id in (select id from delivery_drivers where business_id = '${BIZ}') and status = 'confirmed'`);
  sql(`update delivery_drivers set status = 'removed', removed_at = now(), online = false, invite_code = null where business_id = '${BIZ}' and status <> 'removed'`);
  sql(`insert into delivery_drivers (business_id, user_id, display_name, phone, vehicle, status, online, online_at, accepted_at) values ('${BIZ}', ${U(JUAN)}, 'Juan Repartidor', '+1${JUAN}', 'moto', 'active', true, now(), now())`);
  const br = await chromium.launch(), errs = [];
  const pagina = async (k, w, o = {}) => {
    const cx = await br.newContext({ viewport: { width: w, height: w > 500 ? 900 : 844 }, deviceScaleFactor: w > 500 ? 1 : 2, userAgent: o.ua, locale: 'es-US', hasTouch: !!o.dedo, isMobile: !!o.dedo, ...(o.geo ? { geolocation: o.geo, permissions: ['geolocation'] } : {}) });
    if (o.puente) await cx.addInitScript(PUENTE);
    const p = await cx.newPage(); p.on('pageerror', (e) => errs.push(`${k}: ${e.message}`));
    p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load|404|pexels|ERR_|net::|status of 4/.test(m.text())) errs.push(`${k} console: ${m.text()}`); });
    return p;
  };
  const pedir = async (m) => {
    await m.goto(B + '/n/' + BIZ); await m.evaluate(() => { localStorage.setItem('tl-carrito-v1', JSON.stringify({ 'sabor-dominicano': { at: Date.now(), lines: [{ id: '7', ch: {}, q: 1, nt: '', k: {} }] } })); localStorage.setItem('tl-modo-v1', JSON.stringify({ 'sabor-dominicano': 'delivery' })); });
    await m.goto(B + '/n/' + BIZ + '/pagar'); await m.getByText(/Casa · /).first().waitFor();
    await m.locator('[data-screen-label="Checkout · barra"]').getByText(/^Enviar pedido/).click(); await m.waitForURL(/\/pedido\/\d+$/); return m.url().split('/').pop();
  };
  const det = (d) => d.locator('aside[data-screen-label="Panel v2 · detalle"]');
  const aceptarYAsignar = async (d, num) => {
    await d.goto(B + P + '/hoy?det=ped:' + num); await clic(det(d).getByText('Aceptar', { exact: true })); await d.waitForTimeout(800);
    await d.goto(B + P + '/hoy?det=ped:' + num); await clic(det(d).getByText('Asignar', { exact: true })); await d.getByText(/Asignado a Juan/).first().waitFor();
  };

  if (sql(`select count(*) from user_addresses where user_id = (select id from users where phone = '+1${MARI}') and removed_at is null and is_default`) === '0')
    sql(`insert into user_addresses (user_id, label, street, apt, zip, city_id, is_default, geo, geo_quality) select id, 'casa', '118 E Broad St', '', '18201', 'hzl', true, st_geogfromtext('POINT(-75.9746 40.9584)'), 'numero' from users where phone = '+1${MARI}'`);
  sql(`update user_addresses set drop_pref = null where user_id = ${U(MARI)} and removed_at is null and is_default`);
  const m = await pagina('cliente', 390), d = await pagina('negocio', 1360), a = await pagina('teléfono (la app)', 390, { ua: AND + rot('delivery', 'android'), puente: true });
  const w = await pagina('otra pestaña', 390, { geo: punto(0) }), anon = (await br.newContext()).request;
  await entrar(m, MARI); await entrar(d, DUENO); await entrar(a, JUAN); await entrar(w, JUAN);
  const num = await pedir(m); await aceptarYAsignar(d, num);
  const hash = () => track(num, 'token_hash'), banda = (p, re) => p.locator('[data-banda="ubicacion"]').getByText(re), OTRO = /se comparte desde otro teléfono o pestaña/;
  const manda = (tk, i) => postRuta(anon, tk, { fuente: 'app', p: [{ t: Date.now(), lat: punto(i).latitude, lng: punto(i).longitude, acc: 6 }] });
  const tokens = async () => (await llamadas(a, 'TLRuta', 'empezar')).map((x) => x.o.token);
  // Lo que contesta el servidor cuando una página pide el token: { sola | tocó, contestó }.
  const pedidas = (p) => { const L = []; p.on('response', async (r) => { const b = r.request().postData() ?? ''; if (!r.request().headers()['next-action'] || !(b === `["${num}"]` || b.startsWith(`["${num}",true`) || b.startsWith(`["${num}",false`))) return; L.push({ sola: !b.startsWith(`["${num}",true`), dio: /"token":/.test(await r.text().catch(() => '')) }); }); return L; };
  const deW = pedidas(w), deA = pedidas(a);

  console.log('1 · La otra pestaña se abre y se refresca mientras el teléfono comparte');
  await a.goto(B + '/repartidor?p=' + num); await clic(a.getByRole('button', { name: 'Voy por el pedido' }));
  ok(await espera(async () => (await tokens()).length === 1), 'el teléfono empieza con su token'); const t1 = (await tokens())[0], h1 = hash();
  await w.goto(B + '/repartidor?p=' + num); ok(await espera(() => deW.length > 0), 'la otra pestaña pregunta sola por la entrega');
  ok(deW.every((x) => x.sola && !x.dio) && hash() === h1, 'recién dado y sin posiciones todavía, el servidor no se lo quita al teléfono');
  await banda(w, OTRO).waitFor({ timeout: 15000 }); ok(true, 'y la otra lo dice: se comparte desde otro teléfono o pestaña');
  const r1 = await manda(t1, 1); ok(r1.st === 200 && r1.aceptadas === 1, `el token del teléfono sigue valiendo (${JSON.stringify(r1)})`);
  sql(`update delivery_tracks set token_at = now() - interval '10 minutes' where token_hash = '${h1}'`); // el token ya es viejo: ahora manda la última posición recibida
  const n0 = deW.length; await w.reload(); ok(await espera(() => deW.length > n0) && deW.every((x) => !x.dio) && hash() === h1, 'con posiciones llegando, tampoco al refrescarse');
  ok((await manda(t1, 2)).aceptadas === 1, 'y el teléfono sigue mandando');

  console.log('2 · Recargar la misma: vuelve sola y al momento');
  await a.goto(B + '/repartidor?p=' + num); ok(await espera(async () => (await tokens()).length === 1 && hash() !== h1, 8000), 'el teléfono se reabre y recibe otro token sin esperar');
  const t2 = (await tokens())[0], h2 = hash(); ok((await manda(t2, 3)).aceptadas === 1 && (await manda(t1, 3)).st === 410, 'el nuevo sirve y el anterior no');

  console.log('3 · La persona toca «Compartir» en la otra');
  await banda(w, OTRO).waitFor({ timeout: 25000 }); await clic(w.locator('[data-banda="ubicacion"]').getByText('Compartir', { exact: true }));
  ok(await espera(() => hash() !== h2), 'tocarlo sí la toma'); const h3 = hash(); await banda(w, /Compartiendo tu ubicación · Entrega #/).waitFor({ timeout: 15000 });
  await w.reload(); ok(await espera(() => hash() !== h3, 10000), 'y al recargar esa pestaña vuelve sola, al momento'); const h3b = hash(); await banda(w, /Compartiendo tu ubicación · Entrega #/).waitFor({ timeout: 15000 });
  ok((await manda(t2, 4)).st === 410, 'el del teléfono deja de servir'); await a.evaluate(() => { window.__ruta = { activo: false }; }); // lo que hace el nativo con un 410
  await banda(a, OTRO).waitFor({ timeout: 30000 }); ok(hash() === h3b && deA.filter((x) => x.sola).slice(-1)[0]?.dio === false, 'el teléfono lo dice y no se la quita de vuelta solo');

  console.log('4 · La otra se calla: no se queda sin nadie');
  await w.context().close(); await dormir(1500); const antes = (await tokens()).length;
  sql(`set session_replication_role = replica; update delivery_positions set received_at = now() - interval '5 minutes' where operation_id = (select id from operations where number = '${num}'); update delivery_tracks set token_at = now() - interval '5 minutes' where token_hash = '${h3b}'`);
  ok(await espera(async () => (await tokens()).length > antes && hash() !== h3b, 30000), 'tras un rato sin posiciones, el teléfono la toma solo, sin recargar ni tocar nada');
  await banda(a, /Compartiendo tu ubicación · Entrega #/).waitFor({ timeout: 15000 }); ok((await manda((await tokens()).slice(-1)[0], 5)).aceptadas === 1, 'y el cliente vuelve a tener su posición');

  console.log('5 · Una página que no puede compartir no se lleva la entrega');
  const s = await pagina('sin permiso', 390, { dedo: true }); await entrar(s, JUAN); const deS = pedidas(s), h5 = hash();
  await s.goto(B + '/repartidor?p=' + num); await banda(s, OTRO).waitFor({ timeout: 20000 }); ok(hash() === h5, 'sin permiso de ubicación, dice que se comparte desde el teléfono');
  await clic(s.locator('[data-banda="ubicacion"]').getByText('Compartir', { exact: true })); await dormir(2500); ok(hash() === h5 && (await manda((await tokens()).slice(-1)[0], 6)).st === 200, 'ni tocando «Compartir» se la quita al que sí puede');
  await a.context().close(); await dormir(1000);
  sql(`set session_replication_role = replica; update delivery_positions set received_at = now() - interval '5 minutes' where operation_id = (select id from operations where number = '${num}'); update delivery_tracks set token_at = now() - interval '5 minutes' where token_hash = '${h5}'`);
  const n5 = deS.length; ok(await espera(() => deS.length > n5, 40000), 'con el teléfono callado vuelve a preguntar');
  await banda(s, /no estás compartiendo tu ubicación/).waitFor({ timeout: 20000 }); ok(hash() === h5 && deS.every((x) => !x.dio), 'sigue sin llevársela y no dice que comparte');

  console.log('6 · Una computadora no la toma sola; un teléfono sí');
  await s.context().close(); const k = await pagina('computadora', 1360, { geo: punto(0) }); await entrar(k, JUAN); const deK = pedidas(k);
  await k.goto(B + '/repartidor?p=' + num); ok(await espera(() => deK.length > 1, 40000), 'la computadora, con ubicación, pregunta más de una vez');
  ok(hash() === h5 && deK.every((x) => !x.dio), 'y no la toma sola aunque nadie comparta'); await banda(k, /no estás compartiendo tu ubicación/).waitFor({ timeout: 15000 });
  // El WebKit del CI no siempre dice que la pantalla se toca con el dedo; un iPhone o un iPad de verdad sí (lo mismo que anota a11y9c). Si no lo dice, se le pone lo que dice el de verdad.
  const f = await pagina('teléfono nuevo', 390, { geo: punto(1), dedo: true }); await entrar(f, JUAN); const dice = await f.evaluate(() => [navigator.maxTouchPoints ?? null, matchMedia('(pointer: coarse)').matches]);
  console.log(`  · lo que dice el motor del toque: ${JSON.stringify(dice)}`);
  if (!(dice[0] > 0 && dice[1])) await f.addInitScript(() => { Object.defineProperty(navigator, 'maxTouchPoints', { get: () => 5 }); const m = window.matchMedia.bind(window); window.matchMedia = (q) => (q === '(pointer: coarse)' ? { matches: true, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} } : m(q)); }); await f.goto(B + '/repartidor?p=' + num);
  ok(await espera(() => hash() !== h5, 20000), 'un teléfono nuevo, sin la app, la toma solo'); await banda(f, /Compartiendo tu ubicación · Entrega #/).waitFor({ timeout: 15000 });
  await banda(k, OTRO).waitFor({ timeout: 25000 }); const h6 = hash(); await clic(k.locator('[data-banda="ubicacion"]').getByText('Compartir', { exact: true })); ok(await espera(() => hash() !== h6), 'tocando «Compartir», la computadora sí');

  // ── Restaurar ──
  sql(`update operations set status = 'cancelled', cancelled_by = 'business', cancelled_at = now() where number = '${num}' and status = 'confirmed'`);
  ok(errs.length === 0, 'sin errores en las páginas: ' + errs.join(' | '));
  await br.close(); console.log(`\nOK ruta-dos-sesiones · ${n} comprobaciones`);
})().catch(async (e) => { console.error(e); process.exit(1); });
