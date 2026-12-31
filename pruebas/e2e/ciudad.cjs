const ENT = require('../lib/entorno.cjs'); // 9a · rutas del repo, salida y secretos de la corrida (nunca en el repo)
const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); console.log('  ✓', m); }; // 9b-1 · antes solo imprimía: la corrida la contaba «en verde con 0 ✓»
const { chromium } = require('playwright');
const { hidratado } = require('../lib/hidratado.cjs');
// 31 dic · Los dos diseños del cliente (interruptor cliente.limpio): `[data-lc]` en la página = el nuevo. Se comprueba lo mismo en los dos.
const esNuevo = async (p) => (await p.locator('[data-lc]').count()) > 0;
const OUT = ENT.S + '/cap/';
(async () => {
  const b = await chromium.launch();
  const errores = [];
  // Teléfono
  const m = await b.newContext({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const p = await m.newPage();
  p.on('pageerror', e => errores.push('m: ' + e.message));
  p.on('console', x => { if (x.type() === 'error' && !/teselas|Failed to load resource/.test(x.text())) errores.push('m console: ' + x.text()); });
  await p.goto(ENT.B + '/');
  const nuevo = await esNuevo(p);
  // En el diseño nuevo el botón de la ciudad del encabezado dice el radio en su nombre («Cambiar dónde buscas: …, 5 mi»).
  const abreCab = async (pg, re, m) => { const x = await hidratado(pg.locator('[data-abre-ciudad]')); await pg.waitForFunction((s) => new RegExp(s).test(document.querySelector('[data-abre-ciudad]')?.getAttribute('aria-label') ?? ''), re.source, { timeout: 8000 }).catch(() => {}); const a = await x.getAttribute('aria-label'); if (!re.test(a)) throw new Error('ASSERT ' + m + ' (encabezado: «' + a + '»)'); await x.click(); };
  const radioPuesto = async (pg, r) => (await pg.locator('.lc-props button[aria-pressed="true"]').textContent()) === r;
  const hoja = (pg) => pg.locator(nuevo ? '.lc-hc' : 'div[style*="overflow-y: auto"]').first();
  if (nuevo) await abreCab(p, /, 5 mi/, 'el encabezado mide 5 mi');
  else await p.getByText('5 MI', { exact: true }).click();
  await p.getByText('¿Dónde buscas?').waitFor(); ok(true, 'teléfono: «5 MI» abre «¿Dónde buscas?»');
  await p.waitForTimeout(900);
  await p.screenshot({ path: OUT + 'm1-sheet.png' });
  // North End + 10 mi
  await p.getByText('North End', { exact: true }).click();
  await p.getByText('10 mi', { exact: true }).click();
  await p.waitForTimeout(800);
  await hoja(p).evaluate(e => e.scrollTop = 380);
  await p.screenshot({ path: OUT + 'm2-north10.png' });
  await hoja(p).evaluate(e => e.scrollTop = 900);
  await p.waitForTimeout(300);
  await p.screenshot({ path: OUT + 'm3-ciudades.png' });
  // búsqueda de lugar
  await hoja(p).evaluate(e => e.scrollTop = 0);
  await p.getByLabel('Dirección, barrio, ciudad o código postal', { exact: true }).fill('free');
  await p.waitForTimeout(800);
  await p.screenshot({ path: OUT + 'm4-buscar-lugar.png' });
  await p.getByLabel('Dirección, barrio, ciudad o código postal', { exact: true }).fill('');
  // aplicar
  if (nuevo) { ok(await radioPuesto(p, '10 mi'), 'teléfono: queda puesto «10 mi»'); await p.getByRole('button', { name: /^Ver \d+ negocios$/ }).click(); }
  else await p.getByRole('button', { name: /negocios a 10 mi/ }).click().catch(async () => { await p.getByText(/negocios a 10 mi/).click(); });
  await p.waitForTimeout(1500);
  await p.screenshot({ path: OUT + 'm5-inicio-north10.png' });
  // pedir ciudad sin cuenta
  if (nuevo) await abreCab(p, /, 10 mi/, 'el encabezado ya mide 10 mi');
  else await p.getByText('10 MI', { exact: true }).click();
  await p.getByText('Avísame cuando llegue a mi zona').first().click();
  await p.getByPlaceholder('Ej. Bethlehem, PA').fill('Bethlehem, PA');
  await p.getByPlaceholder('(570) 555-0142').fill('5705550199');
  await p.screenshot({ path: OUT + 'm6-pedir.png' });
  await p.getByText('Avísame', { exact: true }).last().click();
  await p.getByText('Anotamos').waitFor({ timeout: 5000 }); ok(true, 'pedir la ciudad sin cuenta: «Anotamos»');
  await p.screenshot({ path: OUT + 'm7-pedido-listo.png' });
  // Elegir Allentown → Pronto
  await p.getByRole('button', { name: 'Volver' }).click();
  // 16 dic · El pie de la web también lista las ciudades («Dónde estamos»): los clics del selector van dentro de su ventana.
  // En el nuevo, una ciudad que viene se toca y lleva de una vez a su página (no hay «Ver Allentown» aparte).
  if (nuevo) { await p.getByRole('dialog', { name: '¿Dónde buscas?' }).locator('[data-proxima]', { hasText: 'Allentown, PA' }).click(); await p.locator('[data-screen-label="APP-CIUDAD-PRONTO"]', { hasText: 'Allentown' }).waitFor(); }
  else {
    await p.getByRole('dialog', { name: '¿Dónde buscas?' }).getByText('Allentown, PA').first().click();
    await p.waitForTimeout(600);
    await p.getByText('Ver Allentown').click();
  }
  await p.waitForTimeout(1500);
  await p.screenshot({ path: OUT + 'm8-pronto.png', fullPage: true });
  // Escritorio
  const d = await b.newContext({ viewport: { width: 1280, height: 860 }, deviceScaleFactor: 2 });
  const q = await d.newPage();
  q.on('pageerror', e => errores.push('d: ' + e.message));
  await q.goto(ENT.B + '/negocios');
  if (nuevo) await abreCab(q, /Hazleton, PA/, 'escritorio: el encabezado dice Hazleton, PA');
  else await q.getByText(/Hazleton, PA/).first().click();
  await q.getByText('¿Dónde buscas?').waitFor(); ok(true, 'escritorio: el selector abre desde Negocios');
  await q.waitForTimeout(900);
  await q.screenshot({ path: OUT + 'd1-pop.png' });
  await q.getByText('The Heights', { exact: true }).click();
  await q.getByText('2 mi', { exact: true }).click();
  await q.waitForTimeout(900);
  await q.screenshot({ path: OUT + 'd2-heights2.png' });
  if (nuevo) { ok(await radioPuesto(q, '2 mi'), 'escritorio: queda puesto «2 mi»'); await q.getByRole('button', { name: /^Ver \d+ negocios$/ }).click(); }
  else await q.getByText(/negocios a 2 mi/).last().click();
  await q.waitForTimeout(1500);
  await q.screenshot({ path: OUT + 'd3-negocios-heights2.png' });
  if (nuevo) {
    await abreCab(q, /Hazleton, PA.*\b2 mi/, 'escritorio: el encabezado mide 2 mi');
    const prox = q.getByRole('dialog', { name: '¿Dónde buscas?' }).locator('[data-proxima]', { hasText: 'Reading, PA' });
    await prox.waitFor();
    await q.screenshot({ path: OUT + 'd4-pop-reading.png' });
    await prox.click();
    await q.locator('[data-screen-label="APP-CIUDAD-PRONTO"]').waitFor();
  } else {
    await q.getByText(/Hazleton, PA/).first().click();
    await q.getByRole('dialog', { name: '¿Dónde buscas?' }).getByText('Reading, PA').first().click();
    await q.waitForTimeout(700);
    await q.screenshot({ path: OUT + 'd4-pop-reading.png' });
    await q.getByText('Ver Reading').last().click();
  }
  await q.waitForTimeout(1500);
  await q.screenshot({ path: OUT + 'd5-pronto.png', fullPage: true });
  // Sin contar el pie (que siempre lista Reading en «Dónde estamos») ni los datos de la página en sus scripts.
  ok(/Reading/.test(await q.evaluate(() => { const c = document.body.cloneNode(true); c.querySelectorAll('script, style, [data-pie-legal]').forEach((f) => f.remove()); return c.textContent; })), 'escritorio: «Ver Reading» lleva a Reading');
  ok(!errores.length, `sin errores en las páginas (${errores.join(' | ').slice(0, 300) || 'ninguno'})`);
  await b.close();
})().catch(e => { console.error('FALLO', e.message); process.exit(1); });
