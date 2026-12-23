// 22 dic · La página se queda como llegó: ninguna carga de /c/comida se cae al hidratar (error #418 de React, que la repinta entera). El fallo es del React
// que trae Next 15.5 y salía a veces: 10 a 14 de cada 200 cargas en teléfono, y 3 de 200 en /c/hogar en computadora. Por eso se carga 60 veces y no una:
// con el parche quitado, 60 cargas lo cazan 95 veces de cada 100. Guardián: reactHidrata (que el parche se instale); esto mira la app construida.
const ENT = require('../lib/entorno.cjs'), B = ENT.B, { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(), err = []; let n = 0;
  const uno = async (o, ruta, veces) => {
    const p = await (await b.newContext(o)).newPage(); p.on('pageerror', (e) => err.push(`${ruta}: ${e.message.slice(0, 120)}`));
    for (let i = 0; i < veces; i++) { const r = await p.goto(B + ruta); if (r.status() !== 200) err.push(`${ruta}: contestó ${r.status()}`); await p.waitForLoadState('networkidle'); n++; }
  };
  const tel = { viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }, pc = { viewport: { width: 1280, height: 900 } };
  await Promise.all([uno(tel, '/c/comida', 20), uno(tel, '/c/comida', 20), uno(tel, '/c/comida', 20), uno(pc, '/negocios', 10)]);
  await b.close();
  if (n !== 70 || err.length) { console.log(`  ✗ ${err.length} errores en ${n} cargas:\n    ${[...new Set(err)].slice(0, 5).join('\n    ')}`); process.exit(1); }
  console.log(`  ✓ ${n} cargas sin un error al hidratar (60 de /c/comida en teléfono, 10 de /negocios en computadora)`);
})().catch((e) => { console.log('  ✗ ' + e.message); process.exit(1); });
