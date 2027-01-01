const ENT = require('../lib/entorno.cjs'); const pw = require('playwright'); const { execSync } = require('child_process'); const B = ENT.B; const fs = require('fs'), os = require('os');
const sql = (q) => execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -qAt`, { input: q }).toString().trim();
(async () => {
  const antes = sql(`select enabled from feature_flags where key = 'cliente.limpio'`); sql(`update feature_flags set enabled = true where key = 'cliente.limpio'`);
  try {
    const br = await pw.chromium.launch(), motor = br.browserType().name();
    const opc = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };
    for (const como of ['efimero', 'en disco']) {
      const c = como === 'efimero' ? await br.newContext(opc) : await pw[motor].launchPersistentContext(fs.mkdtempSync(os.tmpdir() + '/tl-'), opc);
      await c.addCookies([{ name: 'tl_lang', value: 'es', url: B }, { name: 'tl_ancho', value: '390', url: B }]);
      const p = await c.newPage(); const fechas = new Map(); p.on('response', (r) => { const u = new URL(r.url()).pathname; if (u.startsWith('/_next/static/')) fechas.set(u, [...(fechas.get(u) ?? []), r.headers().date]); });
      await p.goto(B + '/', { waitUntil: 'load' }); await p.waitForTimeout(7000);
      const ya = new Map([...fechas].map(([u, f]) => [u, f[0]]));
      await p.locator('.lc-nav button').filter({ hasText: 'Negocios' }).click(); await p.waitForURL((u) => u.pathname === '/negocios'); await p.waitForTimeout(3000);
      const usados = await p.evaluate(() => performance.getEntriesByType('resource').map((e) => new URL(e.name).pathname).filter((u) => /\/_next\/static\/.*\.(js|css)$/.test(u)));
      const otraVez = [...fechas].filter(([u, f]) => ya.get(u) && f.some((x) => x !== ya.get(u))).map(([u, f]) => `${u.split('/').pop().slice(0, 18)} ${f.map((x) => x.slice(17, 25)).join('→')}`);
      const nuevos = [...fechas.keys()].filter((u) => !ya.has(u));
      console.log('SONDA vel', motor, como, 'adelantados/cargados', ya.size, 'usados', usados.length, 'pedidos otra vez', otraVez.length, otraVez.slice(0, 4).join(' ; '), 'nuevos', nuevos.length);
      await c.close();
    }
    await br.close();
  } finally { sql(`update feature_flags set enabled = ${antes === 't'} where key = 'cliente.limpio'`); }
  console.log('  ✓ sonda');
})().catch((e) => { console.log('SONDA error', e.message); process.exit(1); });
