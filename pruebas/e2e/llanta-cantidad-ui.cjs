// 20 dic (cierre corto de Auto, decisión CT) · La cantidad en la PANTALLA del Booking de Auto, con un navegador real (teléfono 390×844 y escritorio
// 1440×900) contra el servidor servido (PRUEBAS_URL) y la base de pruebas (PRUEBAS_DB_CONT). Crea SU taller-servicio «por goma» y uno sin unidad en un
// taller de la semilla (taller-hermanos-pena), su cuenta con vehículo (teléfono 555 libre) y, al terminar, lo retira (sell = false, removed_at = now(),
// cita cancelada, vehículo retirado, sesión cerrada): nada se borra.
//   1. El servicio con unidad muestra el selector «¿Cuántas llantas?»; el servicio sin unidad, no.
//   2. Por defecto 4; la línea dice «4 × $25 = $100».
//   3. Al cambiar a 2 la línea y el total salen del servidor (2 × $25 = $50). No deja pasar del tope (6).
//   4. Se envía: la cita guarda 2 llantas y su total es 2 × precio (la base), la línea lleva qty 2; la cita del cliente y el detalle del panel dicen
//      «2 llantas»; la cita vieja (sin cantidad) no muestra nada raro.
// Capturas (si PRUEBAS_CAP_LLANTA trae una carpeta): llanta-booking-telefono.png, llanta-booking-escritorio.png, llanta-cita-telefono.png, llanta-panel-telefono.png.
// Uso: PRUEBAS_URL=http://localhost:3237 PRUEBAS_DB_CONT=tlprueba-db-1 node pruebas/e2e/llanta-cantidad-ui.cjs
const path = require('path');
const ENT = require('../lib/entorno.cjs');
const tel = require('../lib/telefono-libre.cjs');
const { chromium } = require('playwright');
const { Client } = require(path.join(__dirname, '..', '..', 'apps/web/node_modules/pg'));

const B = ENT.B, T = 'taller-hermanos-pena', DUENO = '5705550211', PRECIO = 2500;
const CAP = process.env.PRUEBAS_CAP_LLANTA || '';
let n = 0, fallas = 0;
const ok = (x, m) => { n++; if (x) console.log('  ✓', m); else { fallas++; console.log('  ✗', m); } };
const parte = (m) => console.log(`\n${m}`);

(async () => {
  const C = new Client({ connectionString: ENT.DBURL });
  await C.connect();
  const q = async (t, p) => (await C.query(t, p)).rows;
  const v1 = async (t, p) => (await q(t, p))[0];
  const t0 = await tel.telNuevo((x, p) => v1(x, p));
  const yo = (await v1(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, is_test) values ($1, now(), 'Prueba', 'Llantas', 'hzl', true) returning id::text as id`, [t0])).id;
  await q(`insert into user_vehicles (user_id, year, make, model, veh_type, size, is_default) values ($1::uuid, 2017, 'toyota', 'Corolla', 's', 's', true)`, [yo]);
  const svc = async (nombre, k, a) => (await v1(`insert into items (business_id, module, name, price_cents, svc_kind, duration_min, svc_attrs, sell, status) values ($1, 'svc', $2::jsonb, $3, $4, 45, $5::jsonb, true, 'live') returning id::text as id`,
    [T, JSON.stringify({ es: nombre, en: nombre }), PRECIO, k, JSON.stringify(a)])).id;
  const gomaId = await svc('Prueba llantas por goma UI', 'goma', {}), fijoId = await svc('Prueba aceite sin unidad UI', 'fijo', {});
  let restaurado = false;
  const restaurar = async () => {
    if (restaurado) return; restaurado = true;
    try {
      await q(`update items set sell = false, removed_at = now() where id in ($1::bigint, $2::bigint)`, [gomaId, fijoId]);
      await q(`update operations set status = 'cancelled', cancelled_by = 'system', cancelled_at = now() where user_id = $1::uuid and status in ('pending', 'confirmed')`, [yo]);
      await q(`update user_vehicles set removed_at = now() where user_id = $1::uuid and removed_at is null`, [yo]);
      await q(`update sessions set signed_out_at = now() where user_id = $1::uuid and signed_out_at is null`, [yo]);
    } catch (e) { console.log('  ✗ no se pudo dejar la base como estaba:', e.message); fallas++; }
  };
  for (const sg of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(sg, () => { restaurar().finally(() => process.exit(130)); });

  const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
  const entrar = async (p, telefono) => {
    await p.goto(B + '/entrar', { waitUntil: 'domcontentloaded', timeout: 180000 });
    await q(`delete from otp_codes where phone = $1`, ['+1' + telefono]);
    const a = await api(p, '/api/cuenta/codigo', { telefono });
    await api(p, '/api/cuenta/verificar', { telefono, codigo: a.codigoPrueba });
  };
  const sinInsignia = (p) => p.addStyleTag({ content: 'nextjs-portal, [data-nextjs-toast], [data-nextjs-dev-tools-button] { display: none !important; }' });
  const foto = async (p, nombre) => { if (CAP) { await sinInsignia(p); await p.screenshot({ path: path.join(CAP, nombre), fullPage: false }); } };
  // El servidor de desarrollo hidrata tarde: se vuelve a tocar hasta que la línea cambia (cada intento espera su respuesta, sin pausas fijas).
  const tocar = async (pg, boton, re) => {
    const linea = pg.locator('[data-cant-total]:visible').filter({ hasText: re }).first();
    for (let i = 0; i < 40; i++) { await boton.click(); try { await linea.waitFor({ timeout: 3000 }); return true; } catch { /* aún no hidrata */ } }
    return false;
  };
  const br = await chromium.launch();
  try {
    const tel10 = t0.replace(/^\+1/, '');
    const movil = await br.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    const p = await movil.newPage();
    await entrar(p, tel10);

    parte('1. El selector sale solo en el servicio con unidad');
    await p.goto(B + `/n/${T}/visita?s=${fijoId}`, { waitUntil: 'domcontentloaded', timeout: 180000 });
    await p.getByText('Prueba aceite sin unidad UI').first().waitFor({ timeout: 180000 });
    ok((await p.locator('[data-cant]:visible').count()) === 0 && (await p.getByText('¿CUÁNTAS LLANTAS?').count()) === 0, 'el servicio sin unidad no muestra selector');
    await p.goto(B + `/n/${T}/visita?s=${gomaId}`, { waitUntil: 'domcontentloaded', timeout: 180000 });
    await p.locator('[data-cant]:visible').first().waitFor({ timeout: 180000 });
    ok(await p.getByText('¿CUÁNTAS LLANTAS?').first().isVisible(), 'el servicio por goma muestra «¿Cuántas llantas?»');

    parte('2. Por defecto 4');
    const lin = () => p.locator('[data-cant-total]:visible').first();
    await p.locator('[data-cant-total]:visible').filter({ hasText: /4 × \$25 = \$100/ }).first().waitFor({ timeout: 120000 });
    ok(/4 × \$25 = \$100/.test(await lin().innerText()), `la línea dice «${await lin().innerText()}»`);

    parte('3. Cambiar a 2 y el tope');
    const menos = p.locator('[data-cant]:visible').first().getByRole('button', { name: 'Uno menos' }), mas = p.locator('[data-cant]:visible').first().getByRole('button', { name: 'Uno más' });
    await tocar(p, menos, /3 × \$25 = \$75/); await menos.click();
    await p.locator('[data-cant-total]:visible').filter({ hasText: /2 × \$25 = \$50/ }).first().waitFor({ timeout: 120000 });
    ok(/2 × \$25 = \$50/.test(await lin().innerText()), `con 2 la línea dice «${await lin().innerText()}»`);
    ok((await p.locator('body').innerText()).includes('$50'), 'y el total de la barra es $50');
    await foto(p, 'llanta-booking-telefono.png');
    for (let i = 0; i < 8; i++) await mas.click();
    await p.locator('[data-cant-total]:visible').filter({ hasText: /6 × \$25 = \$150/ }).first().waitFor({ timeout: 120000 });
    ok(/6 × \$25 = \$150/.test(await lin().innerText()), `no pasa del tope: ${await lin().innerText()}`);
    for (let i = 0; i < 4; i++) await menos.click();
    await p.locator('[data-cant-total]:visible').filter({ hasText: /2 × \$25 = \$50/ }).first().waitFor({ timeout: 120000 });

    parte('4. Se envía con 2');
    const sigue = p.locator('button:visible, [role="button"]:visible', { hasText: 'Continuar' }).first();
    await sigue.click();
    const libre = p.locator('[role="radio"]:visible:not([aria-disabled="true"])').filter({ hasText: /^\d{1,2}:\d{2} (AM|PM)$/ }).first();
    await libre.waitFor({ timeout: 180000 });
    await libre.click();
    await p.locator('[role="radio"][aria-checked="true"]:visible').filter({ hasText: /^\d{1,2}:\d{2} (AM|PM)$/ }).first().waitFor({ timeout: 30000 });
    await sigue.click();
    ok(await p.getByText('CANTIDAD').first().isVisible() && await p.getByText('2 llantas').first().isVisible(), 'el resumen dice «2 llantas»');
    await p.locator('button:visible, [role="button"]:visible', { hasText: /Confirmar cita|Enviar solicitud/ }).first().click();
    await p.waitForURL(/\/cita\/C-\d+/, { timeout: 180000 });
    const num = /\/cita\/(C-\d+)/.exec(p.url())[1];
    const fila = await v1(`select o.id::text as id, o.total_cents, o.details->>'n' as n, o.details->>'u' as u, (select l.qty from operation_lines l where l.operation_id = o.id and l.item_id = $2::bigint order by l.id limit 1) as qty from operations o where o.number = $1`, [num, gomaId]);
    ok(fila && fila.n === '2' && fila.u === 'goma' && Number(fila.qty) === 2, `la base guarda 2 llantas (n ${fila && fila.n}, qty ${fila && fila.qty})`);
    ok(fila && Number(fila.total_cents) === 2 * PRECIO, `el total de la cita es 2 × precio (${fila && fila.total_cents})`);
    await p.getByText('2 llantas').first().waitFor({ timeout: 120000 });
    ok(await p.getByText('2 llantas').first().isVisible(), 'la cita del cliente dice «2 llantas»');
    await foto(p, 'llanta-cita-telefono.png');

    parte('5. El panel del negocio');
    const dueno = await br.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    const d = await dueno.newPage();
    await entrar(d, DUENO);
    await d.goto(B + `/panel/${T}/hoy?det=cita:${num}`, { waitUntil: 'domcontentloaded', timeout: 180000 });
    await d.getByText('2 llantas').first().waitFor({ timeout: 180000 });
    ok(await d.getByText('2 llantas').first().isVisible(), 'el detalle del panel dice «2 llantas»');
    await foto(d, 'llanta-panel-telefono.png');

    parte('6. Una cita de antes (sin cantidad) no muestra nada raro');
    const vieja = await v1(`select o.number from operations o where o.id = $1::bigint`, [fila.id]);
    await q(`update operations set details = details - 'n' - 'u' where id = $1::bigint`, [fila.id]);
    await p.goto(B + `/cita/${vieja.number}`, { waitUntil: 'domcontentloaded', timeout: 180000 });
    await p.getByText('Prueba llantas por goma UI').first().waitFor({ timeout: 180000 });
    const txt = await p.locator('body').innerText();
    ok(!/\b\d+ (llantas?|tires?|ejes?|sensores)\b/.test(txt) && !/undefined|NaN/.test(txt), 'sin cantidad guardada la cita no la muestra ni dice undefined o NaN');

    parte('7. Escritorio');
    const esc = await br.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
    const e = await esc.newPage();
    await entrar(e, tel10);
    await e.goto(B + `/n/${T}/visita?s=${gomaId}`, { waitUntil: 'domcontentloaded', timeout: 180000 });
    await e.locator('[data-cant]:visible').first().waitFor({ timeout: 180000 });
    await e.locator('[data-cant-total]:visible').filter({ hasText: /4 × \$25 = \$100/ }).first().waitFor({ timeout: 120000 });
    ok(true, 'en escritorio el selector sale con 4 por defecto');
    await tocar(e, e.locator('[data-cant]:visible').first().getByRole('button', { name: 'Uno menos' }), /3 × \$25 = \$75/);
    await e.locator('[data-cant-total]:visible').filter({ hasText: /3 × \$25 = \$75/ }).first().waitFor({ timeout: 120000 });
    ok(true, 'y al bajar a 3 el total es 3 × $25 = $75');
    await foto(e, 'llanta-booking-escritorio.png');
  } catch (err) { fallas++; console.log('  ✗ excepción:', (err && err.stack) || err); }
  await restaurar();
  await br.close();
  await C.end();
  console.log(`\n${fallas ? '✗' : '✓'} llanta-cantidad-ui: ${n - fallas}/${n}`);
  process.exit(fallas ? 1 : 0);
})();
