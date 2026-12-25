/* 24 dic · Una persona del equipo sin foto sale con sus iniciales, no con un cuadro vacío: en Equipo, en «Con quién» de la tarjeta de cita y al reservar. Teléfono y computadora. */
const { chromium } = require('playwright');
const { B, OUT } = require('../lib/entorno.cjs');
let n = 0; const ok = (x, m) => { if (!x) throw new Error('ASSERT ' + m); n++; console.log('  ✓', m); };
const hasta = async (f, ms = 15000) => { const t = Date.now(); while (Date.now() - t < ms) { try { if (await f()) return true; } catch { /* sigue */ } await new Promise((r) => setTimeout(r, 250)); } return false; };
(async () => {
  const br = await chromium.launch();
  try {
    for (const [nom, vp] of [['telefono', { width: 390, height: 844 }], ['computadora', { width: 1440, height: 950 }]]) {
      const c = await br.newContext({ viewport: vp, deviceScaleFactor: 2 }); await c.addCookies([{ name: 'tl_lang', value: 'es', url: B }]);
      const p = await c.newPage(), errs = []; p.on('pageerror', (e) => errs.push(e.message));
      const ve = (t) => hasta(async () => (await p.getByText(t, { exact: true }).filter({ visible: true }).count()) > 0);
      await p.goto(B + '/n/barberia-el-primo?tab=staff'); console.log(nom);
      ok(await ve('LB') && await ve('KR'), 'Equipo: Luis Batista es LB y Kelvin Rosario es KR');
      if (vp.width > 1000) await p.locator('[id*=staff]').first().scrollIntoViewIfNeeded().catch(() => {}); await p.waitForTimeout(600); await p.screenshot({ path: `${OUT}/iniciales-equipo-${nom}.png` });
      await p.goto(B + '/n/centro-medico-quisqueya?tab=staff'); ok(await ve('YR'), 'Dra. Yesenia Rosario es YR, sin el tratamiento');
      await p.goto(B + '/n/barberia-el-primo'); if (vp.width < 1000) await p.getByRole('button', { name: 'Booking', exact: true }).filter({ visible: true }).last().click();
      const quien = p.getByRole('radio', { name: 'Luis' }).filter({ visible: true }).first();
      ok(await hasta(async () => (await quien.innerText()).includes('LB')), 'en la tarjeta de cita, «Con quién» trae sus iniciales'); await quien.scrollIntoViewIfNeeded(); await p.waitForTimeout(500); await p.screenshot({ path: `${OUT}/iniciales-reservar-${nom}.png` });
      ok(!errs.length, 'sin errores en la pantalla ' + errs.join(' · ')); await c.close();
    }
  } finally { await br.close(); }
  console.log(`\n${n} comprobaciones: iniciales del equipo`); process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
