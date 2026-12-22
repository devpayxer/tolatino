// 20 dic · La hoja «Agregar tarjeta / Método de pago» (apps/web/app/(app)/pago/MetodoPago.tsx), en el teléfono (390×844) y en escritorio (1440×900).
// Un solo cuerpo y un solo role=dialog (antes se pintaba dos veces, una oculta, y el campo seguro de Stripe quedaba en la copia oculta: en el teléfono la
// caja «TARJETA» salía vacía). Con el simulador (lo que corre el CI): los errores salen bajo su campo y 4242 queda como «Visa ·· 4242». Con Stripe (si el
// servidor corre con llaves de prueba): Stripe.js se suplanta con un doble (page.route) y cada campo seguro queda VISIBLE dentro de la ventana.
// Datos propios: la prueba de Pro de Sabor Dominicano (su fila de antes se guarda y se devuelve) y las tarjetas que agrega Pedro (quitadas al final).
const ENT = require('../lib/entorno.cjs'); // 9a · rutas del repo, salida y secretos de la corrida (nunca en el repo)
const { chromium } = require('playwright'); const { execSync } = require('child_process');
const OUT = ENT.S + '/cap/', B = ENT.B, BIZ = 'sabor-dominicano', P = '/panel/' + BIZ;
const sql = (q) => execSync(`docker exec ${ENT.DB} psql -U tolatino -d tolatino -At -c "${q.replace(/"/g, '\\"').replace(/\$/g, '\\$')}"`).toString().trim();
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
const entrar = async (p, tel) => { await p.goto(B + '/entrar'); sql(`delete from otp_codes where phone = '+1${tel}'`); const a = await api(p, '/api/cuenta/codigo', { telefono: tel }); await api(p, '/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba }); };
const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); console.log('  ✓', m); };
const PEDRO = "(select id from users where phone='+15705550133')";
// Lo de antes: la fila de la prueba de Pro y el plan del caché (se devuelven tal cual al terminar).
const SUB0 = sql(`select coalesce((select row_to_json(s)::text from subscriptions s where business_id = '${BIZ}'), '')`);
const PLAN0 = sql(`select coalesce((select plan from business_stats_cache where business_id = '${BIZ}'), '')`);
const T0 = sql(`select now()::text`);
// Las tarjetas activas de Pedro se apartan (quitadas, no borradas) para que la hoja abra vacía; al final vuelven tal cual.
const PM0 = sql(`select coalesce(string_agg(id::text, ','), '') from payment_methods where user_id = ${PEDRO} and status = 'active'`);
if (PM0) sql(`update payment_methods set status = 'removed' where id in (${PM0})`);
const enPrueba = () => { sql(`delete from subscriptions where business_id = '${BIZ}'`); sql(`insert into subscriptions (business_id, status, trial_started_at, trial_ends_at, payer_user_id) values ('${BIZ}', 'trial', now() - interval '25 days', now() + interval '5 days' - interval '1 hour', ${PEDRO})`); };
const restaurar = () => { try {
  sql(`delete from subscriptions where business_id = '${BIZ}'`);
  if (SUB0) sql(`insert into subscriptions select * from json_populate_record(null::subscriptions, '${SUB0.replace(/'/g, "''")}'::json)`);
  if (PLAN0) sql(`update business_stats_cache set plan = '${PLAN0}' where business_id = '${BIZ}'`);
  sql(`update payment_methods set status = 'removed' where user_id = ${PEDRO} and status = 'active' and created_at >= '${T0}'`);
  if (PM0) sql(`update payment_methods set status = 'active' where id in (${PM0})`);
} catch (e) { console.error('restaurar:', e.message); } };
// El doble de Stripe.js: define window.Stripe; cada mount() mete una entrada marcada (data-doble) en su caja y avisa «ready» y «change» como Stripe.
const DOBLE = `window.Stripe = function (pk, o) { window.__stripe = { pk: pk, locale: o && o.locale, pm: null };
  return { elements: function () { return { create: function (t) { var h = {}, i = null, emit = function (e, x) { (h[e] || []).forEach(function (f) { f(x); }); };
    return { on: function (e, f) { (h[e] = h[e] || []).push(f); }, destroy: function () { if (i) i.remove(); i = null; },
      mount: function (el) { i = document.createElement('input'); i.setAttribute('data-doble', t); i.style.cssText = 'width:100%;border:0;outline:0;background:transparent;font:600 14.5px sans-serif';
        i.addEventListener('input', function () { var v = i.value.replace(/\\D/g, ''), n = t === 'cardNumber' ? 16 : t === 'cardExpiry' ? 4 : 3;
          emit('change', { complete: v.length >= n, empty: !v, brand: t === 'cardNumber' ? (/^4/.test(v) ? 'visa' : 'unknown') : undefined, error: t === 'cardNumber' && /^1/.test(v) && v.length >= 4 ? { message: 'Número inválido (doble)' } : undefined }); });
        el.appendChild(i); setTimeout(function () { emit('ready', {}); }, 60); } }; } }; },
    createPaymentMethod: function (x) { window.__stripe.pm = { tipo: x.type, nombre: x.billing_details.name, postal: x.billing_details.address.postal_code };
      return Promise.resolve({ error: { message: 'Doble de Stripe: sin red' } }); },
    handleNextAction: function () { return Promise.resolve({ error: { message: 'doble' } }); }, confirmCardPayment: function () { return Promise.resolve({ error: { message: 'doble' } }); } }; };`;

// El error está debajo de su campo: su caja empieza por debajo del final del campo y antes de lo siguiente.
const debajo = async (h, err, campo) => { const e = await h.getByText(err).first().boundingBox(), c = await campo.boundingBox(); return !!e && !!c && e.y >= c.y + c.height - 1 && e.y - (c.y + c.height) < 40; };

const ronda = async (b, nombre, vp) => {
  enPrueba();
  const ctx = await b.newContext({ viewport: vp, deviceScaleFactor: 2, isMobile: vp.width < 600, hasTouch: vp.width < 600 }), p = await ctx.newPage(); globalThis.__p = [p];
  const err = []; p.on('pageerror', (e) => err.push(e.message));
  await p.route('https://js.stripe.com/v3/', (r) => r.fulfill({ status: 200, contentType: 'application/javascript', body: DOBLE }));
  await entrar(p, '5705550133');
  await p.goto(B + P + '/cobros/plan'); await p.getByRole('button', { name: 'Seguir con Pro' }).first().click();
  const h = p.locator('[data-screen-label="Método de pago"]'); await h.waitFor();
  const dlg = p.locator('[role="dialog"][aria-label="Método de pago"]');
  ok(await dlg.count() === 1 && await dlg.isVisible(), `${nombre}: hay EXACTAMENTE un diálogo «Método de pago» y se ve`);
  // El tamaño REAL de la ventana, no el pedido: en la nocturna cada dispositivo cambia el ancho (dispositivo-precarga) y la hoja se mide contra él.
  vp = p.viewportSize();
  const caja = await dlg.boundingBox();
  if (vp.width >= 1024) ok(Math.round(caja.width) === 560 && caja.y > 0, `${nombre}: ventana de 560 centrada (${Math.round(caja.width)} px)`);
  else ok(Math.round(caja.width) === vp.width && Math.round(caja.y + caja.height) === vp.height, `${nombre}: hoja abajo, a todo lo ancho`);
  if (await h.getByText('Agregar tarjeta de crédito o débito').count()) await h.getByText('Agregar tarjeta de crédito o débito').click();
  const stripe = await h.locator('[data-stripe="numero"]').count() > 0;
  const num = stripe ? h.locator('[data-stripe="numero"]') : h.getByLabel('Número de la tarjeta');
  // Número, vence, CVC y código postal van en UN bloque: el error sale pegado bajo el bloque (como en la hoja de pago de Stripe), no bajo cada celda.
  const bloque = h.locator('[data-bloque-tarjeta]');
  await p.screenshot({ path: OUT + `hoja-vacia-${nombre}.png` });
  if (stripe) {
    const e = h.locator('input[data-doble="cardNumber"]'); await e.waitFor({ timeout: 15000 });
    const bb = await e.boundingBox();
    ok(!!bb && await e.isVisible() && bb.y >= caja.y && bb.y + bb.height <= caja.y + caja.height && bb.width > 100, `${nombre} · Stripe: el campo del número está VISIBLE dentro de la ventana`);
    ok(await h.locator('input[data-doble="cardExpiry"]').isVisible() && await h.locator('input[data-doble="cardCvc"]').isVisible(), `${nombre} · Stripe: vence y CVC, cada uno en su caja`);
    ok(await h.getByText(/Sandbox de Stripe: usa 4242/).count() === 1, `${nombre} · Stripe: la nota del sandbox de Stripe (llave pk_test_)`);
    await e.fill('1234'); await h.getByText('Número inválido (doble)').waitFor();
    ok(await debajo(h, 'Número inválido (doble)', bloque) && await bloque.evaluate((e) => /border-danger/.test(e.className)), `${nombre} · Stripe: el error del número sale bajo el bloque de la tarjeta, que se marca en rojo`);
    await p.screenshot({ path: OUT + `hoja-stripe-error-${nombre}.png` });
    await e.fill('4242424242424242'); await h.locator('input[data-doble="cardExpiry"]').fill('1230'); await h.locator('input[data-doble="cardCvc"]').fill('123');
    ok(await bloque.getByText('VISA', { exact: true }).count() === 1, `${nombre} · Stripe: la insignia de la marca sale del evento change, dentro del bloque`);
    ok(await h.getByText('Falta: el código postal', { exact: true }).count() === 1, `${nombre} · Stripe: el botón dice exactamente qué falta`);
    await h.getByLabel('Código postal').fill('18201'); await h.getByLabel('Nombre en la tarjeta').fill('Pedro Prueba');
    await p.screenshot({ path: OUT + `hoja-stripe-${nombre}.png` });
    await h.getByText('Usar esta tarjeta', { exact: true }).click(); await h.getByText('Doble de Stripe: sin red').waitFor();
    const pm = await p.evaluate(() => window.__stripe);
    ok(pm.pm && pm.pm.tipo === 'card' && pm.pm.postal === '18201' && pm.pm.nombre === 'Pedro Prueba' && pm.locale === 'es', `${nombre} · Stripe: el PaymentMethod lleva el nombre y el código postal; Stripe en español`);
  } else {
    await num.fill('1234567890123456'); await h.getByText('No reconocemos esta tarjeta. Revisa el número.').waitFor();
    ok(await debajo(h, 'No reconocemos esta tarjeta. Revisa el número.', bloque) && await bloque.evaluate((e) => /border-danger/.test(e.className)), `${nombre}: el error del número sale bajo el bloque de la tarjeta, que se marca en rojo`);
    ok(await h.getByText('Falta: el número', { exact: true }).count() === 1, `${nombre}: el botón dice «Falta: el número»`);
    await num.fill('4242424242424242'); await h.getByLabel('Vence').fill('1330'); await h.getByText('El mes va del 01 al 12.').waitFor();
    ok(await debajo(h, 'El mes va del 01 al 12.', h.getByLabel('Vence')) && await bloque.evaluate((e) => /border-danger/.test(e.className)), `${nombre}: el error de la fecha sale bajo su campo y el bloque se marca en rojo`);
    await p.screenshot({ path: OUT + `hoja-error-${nombre}.png` });
    await h.getByLabel('Vence').fill('1230'); await h.getByLabel('CVC').fill('123');
    ok(await h.getByText('Falta: el código postal', { exact: true }).count() === 1, `${nombre}: «Falta: el código postal»`);
    await h.getByLabel('Código postal').fill('18201'); await h.getByLabel('Nombre en la tarjeta').fill('Pedro Prueba');
    await p.screenshot({ path: OUT + `hoja-llena-${nombre}.png` });
    await h.getByText('Usar esta tarjeta', { exact: true }).click(); await h.waitFor({ state: 'detached' });
    await p.getByText(/primer cobro el/).first().waitFor();
    ok(sql(`select count(*) from payment_methods where user_id = ${PEDRO} and last4 = '4242' and status = 'active' and created_at >= '${T0}'`) !== '0', `${nombre}: la tarjeta quedó guardada (marca y últimos 4)`);
    ok(await p.getByText(/^Visa ·· 4242$/i).first().isVisible(), `${nombre}: la pantalla queda con «VISA ·· 4242» (el panel lo pone en mayúsculas)`);
    await p.getByText('Cambiar a anual · 2 meses gratis', { exact: true }).first().click(); await h.waitFor();
    ok(await dlg.count() === 1 && await h.getByText(/Visa ·· 4242/).first().isVisible(), `${nombre}: la hoja abre en TUS TARJETAS con «Visa ·· 4242»`);
    await p.screenshot({ path: OUT + `hoja-lista-${nombre}.png` });
    await h.getByRole('button', { name: 'Cerrar' }).last().click(); await h.waitFor({ state: 'detached' });
  }
  ok(!err.length, `${nombre}: sin errores en la página` + (err.length ? ' · ' + err.join(' | ') : ''));
  await ctx.close();
};

(async () => {
  const b = await chromium.launch();
  try {
    await ronda(b, 'telefono', { width: 390, height: 844 });
    await ronda(b, 'escritorio', { width: 1440, height: 900 });
  } finally { await b.close(); restaurar(); }
  console.log('tarjeta-hoja: OK');
})().catch(async (e) => { console.error(e); restaurar(); process.exit(1); });
