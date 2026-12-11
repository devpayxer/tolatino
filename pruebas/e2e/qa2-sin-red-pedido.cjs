// QA2 · Clase «router.refresh() sin red» FUERA del panel: /pedido/<n> y /reserva/<n> sondean cada 15–20 s con router.refresh(); sin señal, Next no podía
// pedir el árbol, caía a una navegación del navegador y la pantalla quedaba EN BLANCO (sin texto, sin aviso). Ahora todo refresco pasa por
// refrescar(router) (lib/nativo/senal.ts), que sin red no hace nada: el seguimiento sigue a la vista. Dos pantallas, teléfono y escritorio a la vez,
// con las personas y los números de la semilla (pedido 1129 de 5705550122, reserva R-9330 de 5705550994). Solo lee.
const ENT = require('../lib/entorno.cjs');
const { chromium } = require('playwright');
const B = ENT.B;
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
let n = 0; const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); n++; console.log('  ✓', m); };
const casos = [
  ['pedido 1129 · teléfono', '5705550122', '/pedido/1129', { width: 390, height: 844 }],
  ['reserva R-9330 · escritorio', '5705550994', '/reserva/R-9330', { width: 1280, height: 800 }],
];
(async () => {
  const b = await chromium.launch();
  const res = await Promise.all(casos.map(async ([nom, tel, url, vp]) => {
    const c = await b.newContext({ viewport: vp, isMobile: vp.width < 600 }); const p = await c.newPage();
    await p.goto(B + '/entrar'); const a = await api(p, '/api/cuenta/codigo', { telefono: tel }); await api(p, '/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba });
    await p.goto(B + url); await p.waitForTimeout(1500);
    const antes = (await p.locator('body').innerText()).length;
    await c.setOffline(true); await p.waitForTimeout(24000); // ESPERA-FIJA: el sondeo de la pantalla es cada 15–20 s: el reloj de verdad es lo que se prueba
    const despues = (await p.locator('body').innerText().catch(() => '')).length;
    await c.close();
    return [nom, antes, despues];
  }));
  for (const [nom, antes, despues] of res) { ok(antes > 100, `${nom}: con red hay contenido (${antes})`); ok(despues > 100, `${nom}: 24 s sin red y la pantalla sigue ahí (${despues})`); }
  await b.close();
  console.log(`\n${n} comprobaciones`);
})().catch((e) => { console.error('FALLO', e.message); process.exit(1); });
