// 24 dic (Va-1h) · En la hoja de un carro, «Para tu estado y tu carro a cambio»: se calcula, dice que es un estimado, no cambia el total del anuncio y dice cuándo no hay dato.
// Teléfono en español y computadora en inglés, con capturas p1h-*.png. Imprime ✓ / ✗. Uso: node pruebas/e2e/autos-para-ti-pantalla.cjs
const ENT = require('../lib/entorno.cjs');
const { chromium } = require('playwright'); const { execSync } = require('child_process');
const B = ENT.B, OUT = ENT.S + '/cap/', NEG = 'autos-el-cibao', VIN = '2HGFC2F56GATL0001';
const sql = (q) => execSync(`docker exec ${ENT.DB} psql -U tolatino -d tolatino -At -c "${q.replace(/"/g, '\\"').replace(/\$/g, '\\$')}"`).toString().trim();
const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); console.log('  ✓', m); };
const usd = (c) => '$' + Math.round(c / 100).toLocaleString('en-US');
(async () => {
  require('fs').mkdirSync(OUT, { recursive: true });
  const [item, precio, cargo, otd, trade] = sql(`select v.item_id || '|' || v.price_cents || '|' || v.doc_fee_cents || '|' || v.otd_cents || '|' || coalesce(s.trade, false) from vehicle_listings v join dealer_settings s on s.business_id = v.business_id where v.business_id = '${NEG}' and v.vin = '${VIN}' and v.status = 'lot'`).split('|');
  ok(Number(item) > 0 && trade === 'true', 'el Civic de la semilla está en el lote y el dealer recibe carros');
  const nj = Math.round((Number(precio) - 200000) * 6625 / 100000), total = Number(precio) + nj + Number(cargo) - 200000;
  const b = await chromium.launch(), err = [];
  try {
    for (const [es, vp, n] of [[true, { width: 390, height: 844 }, 'tel'], [false, { width: 1360, height: 900 }, 'pc']]) {
      const ctx = await b.newContext({ viewport: vp, deviceScaleFactor: 2 }); await ctx.addCookies([{ name: 'tl_lang', value: es ? 'es' : 'en', url: B }]);
      const p = await ctx.newPage(); p.on('pageerror', (e) => err.push(e.message));
      await p.goto(`${B}/n/${NEG}?item=${item}`); const caja = p.locator('[data-screen-label="Carro · para ti"]').first(); await caja.waitFor(); await caja.scrollIntoViewIfNeeded();
      await caja.locator('select').selectOption('NJ'); await caja.locator('input').fill('2000'); await caja.getByRole('button', { name: es ? 'Calcular' : 'Calculate' }).click();
      await caja.getByText(es ? 'Total estimado para ti' : 'Estimated total for you').waitFor(); const t = await caja.innerText();
      ok(t.includes(usd(total)) && t.includes(es ? '6.625 %' : '6.625%') && t.includes(usd(nj)), `${n}: New Jersey con $2,000 a cambio: ${usd(total)}`);
      ok(t.includes(es ? 'el precio del anuncio no cambia' : 'price does not change') && t.includes('18:24-7.4'), `${n}: dice que es un estimado, con su fuente`);
      const puerta = await p.locator('[data-screen-label="Carro · en la puerta"]').first().innerText(); ok(puerta.includes(usd(Number(otd))), `${n}: el total del anuncio sigue en ${usd(Number(otd))}`);
      ok(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), `${n}: nada se sale de la pantalla`);
      await caja.scrollIntoViewIfNeeded(); await p.screenshot({ path: `${OUT}p1h-${n}.png` }); await caja.screenshot({ path: `${OUT}p1h-${n}-caja.png` });
      await caja.locator('select').selectOption('TX'); ok(!(await caja.innerText()).includes(usd(total)), `${n}: al cambiar de estado la cuenta de antes se va`);
      await caja.getByRole('button', { name: es ? 'Calcular' : 'Calculate' }).click(); await caja.getByText(es ? 'Todavía no tenemos el impuesto de ese estado' : 'We do not have that state’s tax yet').waitFor(); ok(true, `${n}: sin dato de Texas, lo dice`);
      await ctx.close();
    }
    ok(err.length === 0, `sin errores en la página ${err.slice(0, 2).join(' | ')}`);
  } finally { await b.close(); }
})().then(() => process.exit(0), (e) => { console.log('  ✗', String(e.message).slice(0, 600)); process.exit(1); });
