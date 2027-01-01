// 30 dic (MF) · Boletos con la app nueva (cliente.limpio encendido), en teléfono 390 y computadora 1440, contra el simulador de pagos:
// escoger (existencias, mesa, extra solo con mesa, código) · apartar · pagar (el total es el del servidor) · la orden con su QR real · cambiar un nombre ·
// transferir, recibir con el teléfono al que se mandó (otro no puede) y deshacer · cancelar un boleto (el monto que se lee es el que se devuelve) ·
// Mis boletos y el boleto · en inglés · otra cuenta no abre lo ajeno · y con el interruptor apagado, la pantalla de siempre.
// Deja el interruptor y los datos como estaban (evento de prueba cancelado y sus boletos anulados). Ninguna fecha depende del día en que corre.
const ENT = require('../lib/entorno.cjs');
const { chromium } = require('playwright'); const { execSync } = require('child_process'); const crypto = require('crypto');
const jsQR = require(ENT.rec('jsqr/package/dist/jsQR.js'));
const B = ENT.B, OUT = ENT.S + '/cap/';
const sql = (q) => execSync(`docker exec ${ENT.DB} psql -U tolatino -d tolatino -At -c "${q.replace(/"/g, '\\"').replace(/\$/g, '\\$')}"`, { stdio: ['pipe', 'pipe', 'pipe'] }).toString().trim();
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
const entrar = async (p, tel) => { await p.goto(B + '/entrar'); sql('delete from otp_codes'); const a = await api(p, '/api/cuenta/codigo', { telefono: tel }); await api(p, '/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba }); };
let n = 0; const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); n++; console.log('  ✓', m); };
const espera = async (f, ms = 15000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await f()) return true; await new Promise((r) => setTimeout(r, 200)); } return false; };
const texto = async (p) => (await p.innerText('body')).replace(/\s+/g, ' ');
const contiene = (p, t, ms) => espera(async () => (await texto(p)).includes(t), ms);
const vis = async (l) => { const k = await l.count(); for (let i = 0; i < k; i++) if (await l.nth(i).isVisible()) return l.nth(i); return null; };
const clic = async (l) => { let x = null; await espera(async () => (x = await vis(l)) && await x.isEnabled()); if (!x) throw new Error('no visible: ' + l + ' · la página dice: ' + (await texto(l.page())).slice(0, 400)); await x.click(); };
const btn = (p, name) => p.getByRole('button', { name, exact: typeof name === 'string' });
const uid = (tel) => sql(`select id from users where phone = '+1${tel}'`);
// Lo que se sale de lado, en px; si hay, dice qué elemento (en WebKit no se puede mirar en la máquina de trabajo).
const { perfil } = require('../lib/perfil.cjs');
const { desborde: quien, quieta } = require('../lib/desborde.cjs'); // al cambiar de pantalla la nueva entra deslizando 26 px (limpio/Pasos.tsx): se mide ya quieta
const desborde = async (p) => { await quieta(p); const d = await quien(p); if (d.exceso > 0) console.log(`  · desborde +${d.exceso}px: ${d.quien.join(' | ') || '(nada visible)'}`); return d.exceso; };
async function leerQR(p, sel) {
  const d = await p.evaluate((s) => { const g = document.querySelector(s)?.querySelector('svg[role="img"]'), t = g?.querySelector('path'); return t ? { d: t.getAttribute('d'), vb: g.getAttribute('viewBox') } : null; }, sel);
  if (!d) return null;
  const sz = Number(d.vb.split(' ')[2]), sc = 6, N = sz * sc, px = new Uint8ClampedArray(N * N * 4).fill(255);
  for (const m of d.d.matchAll(/M(\d+) (\d+)h1v1h-1z/g)) for (let a = 0; a < sc; a++) for (let b = 0; b < sc; b++) { const i = ((+m[2] * sc + a) * N + (+m[1] * sc + b)) * 4; px[i] = px[i + 1] = px[i + 2] = 0; }
  return jsQR(px, N, N)?.data ?? null;
}
const TAG = `[lcb ${Date.now().toString(36)}]`, C1 = '5705550122', C2 = '5705550299', C3 = '5705550288', ADM = '5705550199', NEG = 'la-terraza-night', FL = 'cliente.limpio';

(async () => {
  const antes = sql(`select enabled from feature_flags where key = '${FL}'`), ADMID = uid(ADM);
  const pon = (x) => sql(`update feature_flags set enabled = ${x} where key = '${FL}'`);
  const limpiar = () => {
    sql(`update ticket_transfers set status = 'cancelled' where status = 'pending' and ticket_id in (select id from tickets where event_id in (select id from events where title->>'es' like '%[lcb %'))`);
    sql(`update ticket_holds set status = 'released' where status = 'held' and event_id in (select id from events where title->>'es' like '%[lcb %')`);
    sql(`update tickets set status = 'void', void_reason = 'prueba' where status = 'valid' and event_id in (select id from events where title->>'es' like '%[lcb %')`);
    sql(`update events set status = 'cancelled', cancelled_at = now(), cancelled_by = 'admin', cancel_reason = 'prueba' where title->>'es' like '%[lcb %' and status <> 'cancelled'`);
  };
  limpiar(); pon(true);
  const tarjeta = (tel) => { const u = uid(tel); sql(`update payment_methods set is_default = false where user_id = '${u}'`); sql(`insert into payment_methods (user_id, stripe_pm_id, brand, last4, exp, is_default, status, simulated) values ('${u}', 'pm_sim_visa_4242_${crypto.createHash('md5').update(tel + '4242').digest('hex').slice(0, 8)}', 'visa', '4242', '12/30', true, 'active', true) on conflict (stripe_pm_id) do update set is_default = true, status = 'active'`); };
  const tk = JSON.stringify([{ id: 'gen', n: { es: 'General', en: 'General' }, s: { es: '', en: '' }, p: 1500, cap: 12, off: false }]);
  const mt = JSON.stringify([{ id: 'pista', z: { es: 'Mesa · Pista', en: 'Table · Dance floor' }, seats: 4, min: 12000, dep: 4000, cap: 2 }]);
  const ad = JSON.stringify([{ id: 'cum', n: { es: 'Detalle de cumpleaños', en: 'Birthday setup' }, s: { es: '', en: '' }, p: 3500, kind: 'detalle', mesa: true }]);
  const EV = sql(`insert into events (slug, city_id, business_id, format, title, start_date, start_min, end_min, entry, status, submitted_at, approved_at, approved_by, doors_before_min, created_by, min_age, tickets_cfg, tables_cfg, addons_cfg)
    values ('', 'hzl', '${NEG}', 'noche', '{"es":"Noche nueva ${TAG}","en":"New night ${TAG}"}', (now() at time zone 'America/New_York')::date + 6, 1200, 1380, 'tickets', 'live', now(), now(), '${ADMID}', 60, '${ADMID}', 21, '${tk}'::jsonb, '${mt}'::jsonb, '${ad}'::jsonb) returning id`).split('\n')[0];
  sql(`select evt_sincronizar_fechas(${EV})`);
  const F = sql(`select id from event_dates where event_id = ${EV}`), SLUG = sql(`select slug from events where id = ${EV}`), GEN = sql(`select id from ticket_types where event_id = ${EV} and cfg_key = 'gen'`);
  sql(`insert into discount_codes (event_id, city_id, business_id, code, kind, value, uses_max) values (${EV}, 'hzl', '${NEG}', 'NUEVA10', 'pct', 10, 5)`);
  const br = await chromium.launch();
  const perfiles = []; /* con perfil en disco: sin él, el WebKit de Playwright no reabre nada sin señal */ const persona = async (tel, w) => { const c = await perfil(br, { viewport: { width: w, height: w < 700 ? 844 : 1000 }, isMobile: w < 700, hasTouch: w < 700 }), p = await c.newPage(); perfiles.push(c); p.fallos = []; p.on('pageerror', (e) => p.fallos.push(e.message)); await entrar(p, tel); return p; };
  try {
    const p1 = await persona(C1, 390); tarjeta(C1);
    // 1 · Escoger
    await p1.goto(`${B}/eventos/${SLUG}/boletos?fecha=${F}`);
    ok(await espera(async () => !!(await vis(p1.locator('[data-eventos-nuevo] h1', { hasText: 'Escoge tus boletos' })))), 'escoger: la pantalla nueva, con su título');
    ok((await vis(btn(p1, 'Escoge un boleto'))) && !(await (await vis(btn(p1, 'Escoge un boleto'))).isEnabled()), 'sin escoger nada, el botón no sigue');
    const extra = p1.locator('[data-extra] input'); ok(await extra.isDisabled() && (await texto(p1)).includes('Solo con mesa'), 'el extra «Solo con mesa» no se marca sin mesa');
    const mas = p1.locator(`[data-tipo="${GEN}"]`).getByRole('button', { name: 'Uno más' });
    await clic(mas); await clic(mas); await p1.locator('[data-mesa] input').check(); await extra.check();
    await p1.fill('input[aria-label="Código de descuento"]', 'noexiste'); await clic(btn(p1, 'Aplicar'));
    ok(await contiene(p1, 'Ese código no existe para este evento.'), 'un código que no existe: lo dice el servidor');
    await p1.fill('input[aria-label="Código de descuento"]', 'nueva10'); await clic(btn(p1, 'Aplicar'));
    ok(await contiene(p1, 'NUEVA10 aplicado. Pagas $3 menos.') && !!(await vis(p1.getByRole('button', { name: /^Continuar \$102$/ }))), 'el código: $3 menos y el total $102, del servidor');
    // 30 dic · Sin foto, el icono del afiche se salía a la esquina de la pantalla y tapaba la barra: tiene que quedar dentro de su sitio.
    const dentro = (p, caja) => p.evaluate((s) => { const c = document.querySelector(s), i = c?.querySelector('.lc-sinf'); if (!i) return false; const a = c.getBoundingClientRect(), b = i.getBoundingClientRect(); return b.width > 0 && b.left >= a.left - 1 && b.right <= a.right + 1 && b.top >= a.top - 1 && b.bottom <= a.bottom + 1; }, caja);
    ok(await dentro(p1, '.lc-evm0'), 'sin foto, el icono se queda en el sitio del afiche');
    ok(await desborde(p1) <= 0, 'escoger no se desborda en el teléfono');
    await p1.screenshot({ path: OUT + 'lcb-escoger-m.png', fullPage: true });
    await clic(p1.getByRole('button', { name: /^Continuar/ })); await p1.waitForURL(/\/eventos\/pagar\//);
    const H = p1.url().split('/').pop();
    ok(sql(`select status || '|' || total_cents || '|' || discount_cents from ticket_holds where id = '${H}'`) === 'held|10200|300', 'apartado en el servidor: $102 con $3 de descuento');
    // 2 · Pagar
    ok(await contiene(p1, 'Te guardamos los boletos') && /\b[0-8]:\d\d\b/.test(await texto(p1)), 'pagar: el tiempo que quedan guardados');
    ok(await contiene(p1, 'Visa 4242') && await contiene(p1, 'sin identificación no entras') && await contiene(p1, 'Depósito, 4 entradas incluidas'), 'pagar: la tarjeta, la línea de ID (21+) y el depósito de la mesa');
    await p1.locator('[data-screen-label="Pago · nombres"] input').first().fill('Marisol P');
    ok(await desborde(p1) <= 0, 'pagar no se desborda en el teléfono');
    await p1.screenshot({ path: OUT + 'lcb-pagar-m.png', fullPage: true });
    // La hoja de las tarjetas, con el dibujo nuevo: la que se va a cobrar sale escogida, se puede agregar otra y volver sin cambiar nada
    await clic(p1.locator('[data-screen-label="Pago · método de pago"]').getByText('Cambiar', { exact: true }));
    const HT = p1.locator('[data-screen-label="Método de pago"]').last(); await HT.waitFor({ timeout: 10000 });
    { const suya = HT.locator('[data-tarjeta]').filter({ has: p1.locator('input:checked') }); ok(await suya.count() === 1 && /visa\W+4242/i.test(await suya.innerText()) && await HT.getByRole('button', { name: 'Listo', exact: true }).isEnabled(), 'tarjetas: la suya sale escogida en la hoja nueva'); }
    await clic(HT.getByRole('button', { name: /^Agregar tarjeta/ })); await HT.getByLabel('Código postal').waitFor({ timeout: 10000 });
    { const G = HT.locator('.lc-gde').last(); const vacia = await G.isDisabled(); await HT.locator('input[autocomplete="cc-number"]').pressSequentially('4242'); await HT.getByRole('button', { name: /^Falta / }).waitFor({ timeout: 5000 }); ok(vacia && await G.isDisabled(), 'tarjetas: agregar no deja seguir vacía, y a medias dice lo que falta'); }
    await clic(HT.getByRole('button', { name: 'Volver', exact: true })); await clic(HT.getByRole('button', { name: 'Listo', exact: true })); await HT.waitFor({ state: 'detached', timeout: 10000 });
    const pagar = await vis(p1.getByRole('button', { name: /^Pagar \$102$/ })); ok(!!pagar, 'el botón dice el total: «Pagar $102»');
    await pagar.evaluate((el) => { el.click(); el.click(); }); await p1.waitForURL(/\/eventos\/orden\/B-/, { timeout: 20000 });
    const O = p1.url().split('/').pop(), OP = `(select id from operations where number = '${O}')`;
    ok(sql(`select count(*) from operations where kind = 'tickets' and client_key = '${H}'`) === '1' && sql(`select status || '|' || amount_cents from payments where operation_id = ${OP}`) === 'captured|10200', 'doble toque en Pagar: una orden y un cobro de $102');
    // 3 · La orden
    const COD = sql(`select string_agg(code, ',' order by id) from tickets where operation_id = ${OP}`).split(',');
    ok(await contiene(p1, '¡Listo, vas!') && await contiene(p1, 'Marisol P') && await p1.locator('[data-boleto]').count() === 3, 'la orden: «¡Listo, vas!», el nombre y los tres códigos');
    ok(await dentro(p1, '.lc-bolf'), 'y en cada boleto también');
    const QR = await leerQR(p1, `[data-boleto="${COD[0]}"]`); ok(/^TL1\.[a-f0-9]{8}\.\d+\.\d+\.1\.1\./.test(QR ?? ''), 'el QR de la pantalla se lee y es el firmado');
    ok(await contiene(p1, 'Pagado con Visa 4242') && await contiene(p1, 'Si el evento se cancela, te devolvemos todo.'), 'el recibo y la política están a la vista');
    await p1.locator('.lc-bolq').first().click(); ok(await espera(async () => !!(await vis(p1.locator('[role="dialog"][aria-label="Código QR grande"] .lc-qrg')))), 'tocar el código lo abre grande');
    await p1.locator('.lc-qrg').click(); ok(await espera(async () => !(await p1.locator('.lc-qrg').count())), 'y se cierra al tocarlo');
    ok(await desborde(p1) <= 0, 'la orden no se desborda en el teléfono');
    await p1.screenshot({ path: OUT + 'lcb-orden-m.png', fullPage: true });
    // 4 · Cambiar el nombre del boleto que se toca
    const tarj = (c) => p1.locator(`[data-boleto="${c}"]`);
    await tarj(COD[1]).getByRole('button', { name: 'Cambiar nombre' }).click();
    await p1.fill('input[aria-label="Nombre en el boleto"]', 'Daisy T'); await clic(btn(p1, 'Guardar'));
    ok(await espera(() => sql(`select coalesce(holder_name, '') from tickets where code = '${COD[1]}'`) === 'Daisy T') && sql(`select coalesce(holder_name, '') from tickets where code = '${COD[0]}'`) === 'Marisol P', 'cambia el nombre del boleto tocado y no el del otro');
    // 5 · Transferir, y recibir con el teléfono bueno
    const enviar = async (cod, tel) => { await tarj(cod).getByRole('button', { name: 'Transferir', exact: true }).click(); await p1.fill('input[aria-label="Teléfono de la persona"]', tel); await clic(btn(p1, 'Enviar boleto')); return espera(() => sql(`select count(*) from ticket_transfers x join tickets t on t.id = x.ticket_id where t.code = '${cod}' and x.status = 'pending'`) === '1'); };
    ok(await enviar(COD[1], C2) && await contiene(p1, 'Enviados, esperando que los reciban') && await contiene(p1, 'A ••99.'), 'transferir manda el boleto tocado y la orden lo dice, sin el teléfono entero');
    ok(!(await texto(p1)).includes('5550299'), 'la orden no enseña el teléfono de la otra persona');
    const enlace = () => sql(`select href from notifications where user_id = '${uid(C2)}' and tpl = 'bol_transfer_in' and created_at > now() - interval '5 minutes' order by id desc limit 1`).split('/').pop();
    ok(await espera(() => !!enlace()), 'a quien lo recibe le llega el enlace en sus avisos'); const TOKEN = enlace();
    const p3 = await persona(C3, 390); await p3.goto(`${B}/eventos/recibir/${TOKEN}`);
    ok(await contiene(p3, 'Este boleto se mandó a otro teléfono') && !(await vis(btn(p3, 'Recibir boleto'))), 'otro teléfono no lo puede recibir');
    ok((await p3.goto(`${B}/eventos/orden/${O}`)).status() === 404 && (await p3.goto(`${B}/cuenta/boletos/${COD[0]}`)).status() === 404 && (await p3.goto(`${B}/eventos/pagar/${H}`)).status() === 404, 'otra cuenta no abre la orden, el boleto ni el pago ajenos (404)');
    const p2 = await persona(C2, 1440); await p2.goto(`${B}/eventos/recibir/${TOKEN}`);
    ok(await contiene(p2, 'Te lo manda') && await contiene(p2, 'Este boleto es para ti') && !/\d{7}/.test((await p2.locator('[data-pantalla="APP-EVT-RECIBIR"]').innerText()).replace(/\D+/g, ' ')), 'recibir: quién lo manda, sin su teléfono');
    await p2.screenshot({ path: OUT + 'lcb-recibir-d.png', fullPage: true });
    await clic(btn(p2, 'Recibir boleto')); await p2.waitForURL(/\/cuenta\/boletos\/TL-/, { timeout: 15000 });
    ok(sql(`select holder_user_id from tickets where code = '${p2.url().split('/').pop()}'`) === uid(C2) && await contiene(p2, 'Transferir este boleto'), 'recibido: ya es de esa cuenta y se abre con su código');
    ok(/^TL1\./.test(await leerQR(p2, '[data-pantalla="USR-BOLETO"]') ?? ''), 'el boleto recibido trae un QR que se lee');
    await p2.goto(`${B}/cuenta/boletos`); ok(await contiene(p2, 'te lo mandaron') && await contiene(p2, 'Recibido') && await desborde(p2) <= 0, 'Mis boletos de quien lo recibió: «te lo mandaron», sin desborde en computadora');
    // 6 · Deshacer
    await p1.reload(); ok(await enviar(COD[0], C2), 'se manda otro boleto'); await clic(btn(p1, 'Deshacer'));
    ok(await espera(() => sql(`select x.status from ticket_transfers x join tickets t on t.id = x.ticket_id where t.code = '${COD[0]}' order by x.id desc limit 1`) === 'cancelled'), 'Deshacer: vuelve a ti mientras nadie lo reciba');
    // 7 · Cancelar: el monto que se lee es el que se devuelve
    await p1.goto(`${B}/eventos/orden/${O}`); await clic(p1.getByRole('button', { name: 'Ayuda', exact: true })); await clic(p1.getByRole('button', { name: /^Cancelar mis boletos/ }));
    ok(await contiene(p1, '¿Cuáles cancelas?') && await contiene(p1, 'Te devolvemos'), 'cancelar: escoger cuáles y cuánto vuelve');
    const cajas = p1.locator('[role="group"][aria-label="Boletos a cancelar"] label'); ok(await cajas.count() === 2 && await cajas.locator('input:checked').count() === 0 && await btn(p1, 'Escoge').isDisabled(), 'cancelar entra sin nada marcado y el botón no sigue'); await cajas.filter({ hasText: COD[0] }).locator('input').check();
    const dev = await vis(p1.getByRole('button', { name: /^Devolver \$/ })), monto = Math.round(Number((await dev.innerText()).replace(/[^\d.]/g, '')) * 100);
    ok(monto > 0 && monto < 1350, `el botón dice lo que vuelve ($${(monto / 100).toFixed(2)}, menos el cargo de servicio)`);
    await p1.screenshot({ path: OUT + 'lcb-cancelar-m.png' }); await dev.click();
    ok(await espera(() => sql(`select coalesce(sum(r.amount_cents), 0) from refunds r join payments p on p.id = r.payment_id where p.operation_id = ${OP}`) === String(monto)), 'se devuelve exactamente lo que decía el botón');
    ok(sql(`select status from tickets where code = '${COD[0]}'`) === 'refunded' && sql(`select status from tickets where code = '${COD[2]}'`) === 'valid', 'solo se cancela el boleto escogido; la mesa sigue');
    // 8 · Mis boletos y el boleto, y en inglés
    await p1.goto(`${B}/cuenta/boletos`); ok(await contiene(p1, 'Noche nueva') && await espera(async () => await p1.locator('[data-boleto] .lc-bolq').count() >= 1), 'Mis boletos: la orden con el código a la vista');
    await tarj(COD[2]).getByRole('button', { name: 'Cambiar nombre' }).click(); await p1.fill('input[aria-label="Nombre en el boleto"]', 'Camila R'); await clic(btn(p1, 'Guardar'));
    ok(await espera(() => sql(`select coalesce(holder_name, '') from tickets where code = '${COD[2]}'`) === 'Camila R') && await espera(async () => /Camila R/.test(await tarj(COD[2]).innerText())), 'desde Mis boletos se cambia el nombre, y la tarjeta lo dice');
    await tarj(COD[2]).getByRole('button', { name: 'Transferir', exact: true }).click(); ok(!!(await vis(p1.locator('input[aria-label="Teléfono de la persona"]'))) || await espera(async () => !!(await vis(p1.locator('input[aria-label="Teléfono de la persona"]')))), 'y se abre la hoja de transferir'); await clic(btn(p1, 'Cerrar'));
    await p1.screenshot({ path: OUT + 'lcb-mis-m.png', fullPage: true });
    await clic(btn(p1, /^Pasados/)); await p1.waitForURL(/f=pasados/); ok(await contiene(p1, 'Boletos'), 'Pasados se abre');
    await p1.goto(`${B}/cuenta/boletos/${COD[2]}`); ok(await contiene(p1, '4 entradas') && await contiene(p1, 'Si no hay señal, el código funciona igual.'), 'el boleto de la mesa: 4 entradas y qué hacer en la puerta');
    // 8b · Sin señal: el mismo boleto sale de lo guardado en el teléfono, con el diseño nuevo y el código que firma el servidor
    ok(await contiene(p1, 'Guardado en este teléfono', 20000), 'el boleto queda guardado en este teléfono');
    const FIRMADO = await leerQR(p1, '.lc-bolq'), SS = '[data-lc][data-pantalla="USR-BOLETO-SIN-SENAL"]';
    ok(!!FIRMADO && await espera(() => p1.evaluate(() => caches.open('tl-boletos-v1').then((c) => c.match('/cuenta/boletos/sin-conexion')).then((r) => !!r)), 20000), 'y la pantalla sin señal también');
    // Que la cáscara esté guardada no basta: el service worker la deja antes de activarse (como en evt6h, se espera a que esté activo y lleve la página).
    ok(await espera(() => p1.evaluate(() => navigator.serviceWorker.getRegistration('/cuenta/boletos').then((r) => !!(r && r.active) && !!navigator.serviceWorker.controller)), 20000), 'el service worker de Mis boletos está activo y lleva la página');
    let alRecargar = ''; await p1.context().setOffline(true); /* se vuelve a abrir la misma dirección, como en evt6h: page.reload sin señal revienta el WebKit de Playwright («internal error») */ await p1.goto(p1.url()).catch((e) => { alRecargar = e.message.split('\n')[0]; });
    const sale = await espera(async () => await p1.locator(SS).count() === 1, 20000) && await espera(async () => !!(await leerQR(p1, SS)));
    if (!sale) console.log(`  · sin señal se quedó en ${p1.url()} · ${alRecargar} · pantallas: ${await p1.locator(SS).count()} · «${(await texto(p1).catch(() => '')).slice(0, 200)}»`);
    if (!sale) { await p1.context().setOffline(false);
      for (const [que, limpio] of [['nuevo', true], ['de siempre', false]]) { pon(limpio); const n = await persona(C1, 390), u = `${B}/cuenta/boletos/${COD[2]}`; await n.goto(u); await espera(() => n.evaluate(() => navigator.serviceWorker.getRegistration('/cuenta/boletos').then((r) => !!(r && r.active) && !!navigator.serviceWorker.controller)), 20000); /* espera-sin-comprobar: sonda */ await new Promise((r) => setTimeout(r, 4000));
        const d = await n.evaluate(async () => { const r = await (await caches.open('tl-boletos-v1')).match('/cuenta/boletos/sin-conexion'); return { regs: (await navigator.serviceWorker.getRegistrations()).map((x) => x.scope + ' ' + x.active?.scriptURL), ctl: navigator.serviceWorker.controller?.scriptURL, r: r && { s: r.status, red: r.redirected, t: r.type, largo: (await r.text()).length, h: [...r.headers].filter(([k]) => k !== 'date') } }; }).catch((x) => x.message);
        await n.context().setOffline(true); let e = ''; await n.goto(u).catch((x) => { e = x.message.split('\n')[0]; }); console.log('SONDA evt', que, n.url(), e, JSON.stringify(d)); await n.context().setOffline(false); } }
    ok(sale, 'sin señal, al recargar: el boleto con el diseño nuevo');
    ok(await leerQR(p1, SS) === FIRMADO && await contiene(p1, COD[2]), 'su código se lee y es el mismo que firmó el servidor');
    ok(await p1.locator(`${SS} .lc-bolt`).first().evaluate((x) => parseFloat(getComputedStyle(x).borderTopLeftRadius)) >= 12 && await desborde(p1) <= 0, 'con sus estilos y sin desborde');
    await p1.screenshot({ path: OUT + 'lcb-sin-senal-m.png', fullPage: true }); await clic(p1.locator(`${SS} .lc-bolq`)); await new Promise((r) => setTimeout(r, 400)); await p1.screenshot({ path: OUT + 'lcb-sin-senal-grande-m.png' });
    await p1.goto(`${B}/cuenta/boletos`).catch(() => undefined); ok(await espera(async () => await p1.locator(`${SS} [data-boleto], ${SS} .lc-bolq, ${SS} button`).count() >= 1), 'la lista sin señal también abre');
    await p1.screenshot({ path: OUT + 'lcb-sin-senal-lista-m.png', fullPage: true }); await p1.context().setOffline(false);
    await p1.context().addCookies([{ name: 'tl_lang', value: 'en', url: B }]);
    await p1.goto(`${B}/eventos/orden/${O}`); ok(await contiene(p1, 'You are going!') && await contiene(p1, 'Tap the code to see it big') && !/Ayuda con|Agregar a mi|Recibo/.test(await texto(p1)), 'la orden en inglés, sin restos en español');
    ok(!p1.fallos.length && !p2.fallos.length && !p3.fallos.length, `ninguna pantalla lanzó un error (${[...p1.fallos, ...p2.fallos, ...p3.fallos].join(' | ')})`);
    // 9 · Apagado: la de siempre
    pon(false); await p2.goto(`${B}/eventos/${SLUG}/boletos?fecha=${F}`);
    ok(await contiene(p2, 'POR PERSONA') && await p2.locator('[data-eventos-nuevo]').count() === 0, 'con el interruptor apagado sale la pantalla de siempre');
    console.log(`\n✓ evt-limpio-boletos: ${n} comprobaciones`);
  } finally { for (const c of perfiles) await c.close().catch(() => undefined); await br.close(); pon(antes === 't'); limpiar(); }
})().catch((e) => { console.error('✗', e.message); process.exit(1); });
