// QA2 · Una ficha de Fiestas cuyo servicio dura una fracción de hora (45 min = 0.75 h, 30 min = 0.5 h) cargaba con «Application error» (500):
// la consulta leía la duración con ::int y la base rechaza «0.75». Ahora la lee como número; el paquete corto dice «45 MIN», no «0.75 HORAS».
// Tres fichas de la semilla lo tienen (fiestas-magicas, mariachi-real-hazleton, hora-loca-tropical). Solo lee: no cambia nada.
const ENT = require('../lib/entorno.cjs');
const { chromium } = require('playwright');
const B = ENT.B;
let n = 0; const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); n++; console.log('  ✓', m); };
(async () => {
  const b = await chromium.launch(); const err = [];
  for (const [vp, tag] of [[{ width: 390, height: 844 }, 'm'], [{ width: 1280, height: 800 }, 'd']]) {
    const c = await b.newContext({ viewport: vp, isMobile: tag === 'm' }); const p = await c.newPage();
    p.on('pageerror', (e) => err.push(tag + ' ' + e.message));
    for (const id of ['fiestas-magicas', 'mariachi-real-hazleton', 'hora-loca-tropical']) {
      const r = await p.goto(B + '/n/' + id); await p.waitForTimeout(800);
      const t = await p.locator('body').innerText();
      ok(r.status() === 200 && !/Application error/i.test(t), `${tag} · /n/${id} carga (${r.status()})`);
      ok(!/\b0\.\d+ (HORAS|HOURS)\b/i.test(t), `${tag} · ${id} no dice «0.x HORAS»`);
    }
    await c.close();
  }
  ok(!err.length, 'sin errores de página: ' + (err.join(' · ') || 'ninguno'));
  await b.close();
  console.log(`\n${n} comprobaciones`);
})().catch((e) => { console.error('FALLO', e.message); process.exit(1); });
