// C-6, pieza 8 (docs/diseno/plan/c6-menu-y-alergias.md, regla 14) · La entrada a «Leer tu menú de una foto» en el panel: apagada no sale ni se puede empezar; encendida, se abre en
// teléfono y computadora y se vuelve al menú. Leer, revisar y agregar: c6-carta-base. Enciende carta_foto y lo deja como estaba. Capturas en <salida>/cap/c6p-*.png.
// Uso: node pruebas/correr.mjs c6-carta-ui
const ENT = require('../lib/entorno.cjs');
const path = require('path');
const { hidratado } = require('../lib/hidratado.cjs');
const { chromium, devices } = require('playwright');
const { Client } = require(path.join(ENT.RAIZ, 'apps/web/node_modules/pg'));
let fallas = 0, checks = 0;
const ok = (c, m, d) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}${d === undefined ? '' : ` · ${JSON.stringify(d).slice(0, 500)}`}`); } };
const B = ENT.B, BIZ = 'sabor-dominicano', CAP = path.join(ENT.S, 'cap', 'c6p-'), NOM = 'Tostones';
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);

(async () => {
  const A = new Client({ connectionString: ENT.DBURL }); await A.connect();
  const err = [], ES = 'Leer tu menú de una foto', EN = 'Read your menu from a photo';
  let br, antes = false;
  const FLAG = (on) => A.query(`update feature_flags set enabled = $1 where key = 'carta_foto'`, [on]);
  try {
    antes = (await A.query(`select enabled from feature_flags where key = 'carta_foto'`)).rows[0].enabled;
    br = await chromium.launch();
    const abre = async (tel, lang, dueno) => {
      const c = await br.newContext({ ...(tel ? devices['iPhone 13'] : { viewport: { width: 1360, height: 900 }, deviceScaleFactor: 2 }) });
      await c.addCookies([{ name: 'tl_lang', value: lang, url: B }]);
      const p = await c.newPage(); p.on('pageerror', (e) => err.push(e.message));
      if (dueno) { await p.goto(`${B}/entrar`); await A.query(`delete from otp_codes where phone = '+15705550133'`); const a = await api(p, '/api/cuenta/codigo', { telefono: '5705550133' }); await api(p, '/api/cuenta/verificar', { telefono: '5705550133', codigo: a.codigoPrueba }); }
      return p;
    };
    const ver = async (p, det, txt) => { await p.goto(`${B}/panel/${BIZ}/vendes/menu${det}`); const l = p.getByText(txt, { exact: false }).locator('visible=true').first(); await hidratado(l); return l; };
    const boton = (p, n) => p.getByRole('button', { name: n, exact: true }).locator('visible=true');

    const t = await abre(true, 'es', true);
    await FLAG(false);
    await ver(t, '', NOM); ok(!(await t.getByText(ES).count()), 'apagado: el menú no la ofrece');
    await t.goto(`${B}/panel/${BIZ}/vendes/menu?det=carta`); await t.getByRole('button', { name: /mano/ }).locator('visible=true').first().waitFor();
    ok(await t.getByText(/no está disponible ahora/).locator('visible=true').count() > 0, 'apagado, por su dirección: lo dice y deja escribirlos a mano');
    await FLAG(true);
    for (const [p, lang, n] of [[t, 'es', 'tel-es'], [await abre(false, 'en', true), 'en', 'esc-en']]) {
      await ver(p, '', NOM);
      const f = p.getByText(lang === 'es' ? ES : EN, { exact: true }).locator('visible=true').first(); await f.waitFor(); await f.scrollIntoViewIfNeeded(); await p.screenshot({ path: `${CAP}${n}-1-menu.png` });
      await f.click(); await p.waitForURL(/det=carta/, { timeout: 15000 }).catch(() => {}); await p.getByText(lang === 'es' ? 'Agregar fotos' : 'Add photos', { exact: true }).locator('visible=true').first().waitFor();
      ok(new URL(p.url()).searchParams.get('det') === 'carta', `${n}: se abre desde el menú`);
      await p.screenshot({ path: `${CAP}${n}-2-fotos.png` });
      ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${n}: nada se sale de la pantalla`);
    }
    ok(!err.length, 'sin errores en las páginas', err.slice(0, 3));
  } catch (e) { fallas++; console.log(`  ✗ se cortó: ${String(e.stack ?? e).split('\n').slice(0, 5).join(' | ')}`); } finally {
    await br?.close().catch(() => {}); await FLAG(antes); await A.end();
  }
  console.log(`\n${checks - fallas}/${checks} bien`);
  process.exit(fallas ? 1 : 0);
})();
