// Panel nuevo (panel.limpio) · Delivery: «Cobrar según la distancia» (hasta 5 tramos) y «Qué hace quien viene a recoger» (sin teléfonos ni enlaces). Teléfono (ES) y computadora (EN).
// Uso: node pruebas/correr.mjs comida-envio-panel-ui · Capturas en <salida>/cap/envio-panel-*.png
const ENT = require('../lib/entorno.cjs'), path = require('path'), { chromium, devices } = require('playwright');
let fallas = 0, checks = 0;
const ok = (c, m, d) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}${d === undefined ? '' : ` · ${JSON.stringify(d).slice(0, 500)}`}`); } };
const U = ENT.B, CAP = path.join(ENT.S, 'cap', 'envio-panel-'), FL = ['panel.limpio', 'comida.tramos_envio'];
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
const vis = (p, t) => p.getByText(t).locator('visible=true').first(), boton = (p, n) => p.getByRole('button', { name: n, exact: true }).locator('visible=true').first();
const hasta = async (f, m) => { for (let k = 0; k < 75; k++) { const x = await f(); if (x) return x; await new Promise((r) => setTimeout(r, 200)); } throw new Error(m); };
const NOTA = 'Entra por la puerta de atrás y pregunta en la caja.', NO = 'Sin teléfonos ni enlaces: para eso tienen el botón de llamarte.';
(async () => {
  let br, K; const err = [];
  try {
    K = await require('../lib/comida-local.cjs')('envpanel', 'Cocina de envíos', FL);
    const { B, DU, q, q1, flag } = K;
    await flag('comida.tramos_envio', ['hzl']);
    await q(`update feature_flags set enabled = true, scope = 'all' where key = 'panel.limpio'`);
    await K.plato('Taco', 'Taco', 500);
    const dueno = await q1(`select phone as tel from users where id = $1`, [DU]);
    const fila = () => q1(`select tramos, pickup_note->>'es' as nota from delivery_settings where business_id = $1`, [B]);

    br = await chromium.launch();
    const abre = async (movil, lang) => { const c = await br.newContext(movil ? devices['iPhone 13'] : { viewport: { width: 1360, height: 900 }, deviceScaleFactor: 2 }); await c.addCookies([{ name: 'tl_lang', value: lang, url: U }]);
      const pg = await c.newPage(); pg.on('pageerror', (e) => err.push(e.message)); await pg.goto(`${U}/entrar`); await q('delete from otp_codes where phone = $1', [dueno.tel]);
      const t = dueno.tel.replace(/^\+1/, ''), a = await api(pg, '/api/cuenta/codigo', { telefono: t }); await api(pg, '/api/cuenta/verificar', { telefono: t, codigo: a.codigoPrueba }); return pg; };
    const foto = async (pg, n) => { await pg.waitForTimeout(400); await pg.screenshot({ path: `${CAP}${n}.png`, fullPage: true }); };
    const tel = await abre(true, 'es'), comp = await abre(false, 'en'), P = `${U}/panel/${B}/entrega`;
    const llena = async (pg, mi, fee, min) => { await pg.getByLabel('¿Hasta cuántas millas?').fill(mi); await pg.getByLabel('Lo que cobras por llevarlo').fill(fee); await pg.getByLabel('Pedido mínimo').fill(min); await pg.getByRole('dialog').getByRole('button', { name: 'Guardar', exact: true }).click(); };

    console.log('Envío por distancia'); await tel.goto(P); const sw = tel.getByRole('switch', { name: 'Cobrar según la distancia' }); await sw.waitFor(); await vis(tel, 'Hasta dónde llevas').waitFor();
    await sw.click(); await hasta(async () => (await fila()).tramos?.length === 1, 'no encendió'); await vis(tel, 'Hasta 5 millas').waitFor();
    ok(!(await tel.getByText('Hasta dónde llevas').locator('visible=true').count()), 'encendido: un tramo con lo de antes; la zona y el costo de un solo precio ya no salen');
    await boton(tel, 'Agregar tramo').click(); await llena(tel, '4', '4.99', '15'); await vis(tel, 'Tramo 2: tiene que llegar más lejos que el anterior.').waitFor(); ok((await fila()).tramos.length === 1, 'un tramo más corto que el anterior se dice en la hoja y no se guarda');
    await llena(tel, '7', '4.99', '15'); await hasta(async () => (await fila()).tramos.length === 2, 'no agregó'); await vis(tel, 'De 5 a 7 millas').waitFor(); await vis(tel, /de \$3 a \$4\.99 de delivery según la distancia/).waitFor(); ok(true, 'agregado, y «Así lo ve el cliente» lo dice'); await foto(tel, 'tramos-tel');
    await boton(tel, 'Agregar tramo').click(); await tel.getByRole('dialog').waitFor(); await tel.goBack(); await hasta(async () => !(await tel.getByRole('dialog').count()), 'atrás no cerró la hoja'); ok(/\/entrega/.test(tel.url()) && await tel.getByRole('switch', { name: 'Cobrar según la distancia' }).count() === 1, '«atrás» con la hoja abierta la cierra y se queda en Delivery');
    for (const mi of ['8', '9', '10']) { await boton(tel, 'Agregar tramo').click(); await llena(tel, mi, '5.99', '20'); await vis(tel, `a ${mi} millas`).waitFor(); }
    await vis(tel, 'Ya tienes los 5 tramos.').waitFor(); ok(!(await tel.getByRole('button', { name: 'Agregar tramo' }).count()), 'con cinco no caben más');
    await comp.goto(P); await vis(comp, 'Up to 5 ranges, in a straight line from your restaurant.').waitFor(); await vis(comp, '9 to 10 miles').waitFor(); ok(true, 'computadora, en inglés'); await foto(comp, 'tramos-comp');
    await tel.getByRole('button', { name: 'Cambiar', exact: true }).last().click(); await boton(tel, 'Quitar este tramo').click(); await hasta(async () => (await fila()).tramos.length === 4, 'no quitó'); ok(true, 'se quita un tramo');
    await sw.click(); await hasta(async () => (await fila()).tramos === null, 'no apagó'); await vis(tel, 'Hasta dónde llevas').waitFor(); ok(true, 'apagado: un solo precio otra vez');

    console.log('Qué hace quien viene a recoger'); const campo = tel.getByLabel('Qué hace quien viene a recoger'), guarda = () => campo.locator('xpath=ancestor::form').getByRole('button', { name: 'Guardar' }).click();
    ok(await campo.getAttribute('maxlength') === '200', 'hasta 200 letras');
    await campo.fill(NOTA); await guarda(); await hasta(async () => (await fila()).nota === NOTA, 'no guardó la nota'); ok(true, 'se guarda');
    for (const [mala, que] of [['Llámame al 570 555 0134 al llegar', 'un teléfono'], ['Mira el mapa en www.mifonda.com antes de venir', 'un enlace']]) {
      await tel.goto(P); await campo.fill(mala); await guarda(); await vis(tel, NO).waitFor(); ok((await fila()).nota === NOTA, `con ${que} no se guarda y se dice por qué`); }
    await foto(tel, 'recoger-error-tel');
    const larga = 'Entra por la puerta de la calle Broad, '.repeat(6).slice(0, 180).trim(); await tel.goto(P); await campo.fill(larga); await guarda(); await hasta(async () => (await fila()).nota === larga, 'no guardó la larga'); ok(true, 'una de más de 120 letras entra entera');

    console.log('Apagado'); await q(`update feature_flags set enabled = false where key = 'panel.limpio'`); await tel.goto(P); await vis(tel, 'Cómo llegan tus pedidos. La usa Menú.').waitFor();
    ok(!(await tel.getByRole('switch', { name: 'Cobrar según la distancia' }).count()), 'con el panel de antes no cambia nada');
    ok(!err.length, 'sin errores de JavaScript', err);
  } catch (e) { fallas++; console.log(`  ✗ ${e.stack || e.message}`); }
  finally { if (br) await br.close(); if (K) await K.fin(); }
  console.log(`\n${fallas ? '✗' : '✓'} comida-envio-panel-ui: ${checks - fallas}/${checks}`); process.exit(fallas ? 1 : 0);
})();
