// Un plato fuera de su hora se abre siempre (24 dic; antes, tocarlo no hacía nada): dice cuándo se sirve y su botón queda apagado; ni la hoja ni el «+» lo meten en el pedido. Igual el agotado.
// Teléfono y computadora, ES/EN. Deja los platos como estaban. Capturas en <salida>/cap/c6h-*.png. Uso: node pruebas/correr.mjs c6-fuera-hora
const ENT = require('../lib/entorno.cjs');
const path = require('path');
const { hidratado } = require('../lib/hidratado.cjs');
const { chromium, devices } = require('playwright');
const { Client } = require(path.join(ENT.RAIZ, 'apps/web/node_modules/pg'));
let fallas = 0, checks = 0;
const ok = (c, m, d) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}${d === undefined ? '' : ` · ${JSON.stringify(d).slice(0, 400)}`}`); } };
const B = ENT.B, BIZ = 'sabor-dominicano', CAP = path.join(ENT.S, 'cap', 'c6h-');
(async () => {
  const A = new Client({ connectionString: ENT.DBURL }); await A.connect();
  const err = []; let br, antes = [];
  try {
    antes = (await A.query(`select id::text, name->>'es' as es, coalesce(nullif(name->>'en',''), name->>'es') as en, avail, av, sold_out, sold_out_until, sold_out_at from items where business_id = $1 and module = 'menu' and removed_at is null and name->>'es' in ('Tostones', 'Flan de leche')`, [BIZ])).rows;
    const T = antes.find((x) => x.es === 'Tostones'), F = antes.find((x) => x.es === 'Flan de leche');
    const { dow } = (await A.query(`select extract(dow from (now() at time zone c.timezone)::date)::int as dow from businesses b join cities c on c.id = b.city_id where b.id = $1`, [BIZ])).rows[0]; // una vez, en la hora de su ciudad
    // Solo el día de ayer, de 11 AM a 3 PM: hoy queda fuera de su hora a cualquier hora que corra la prueba.
    const ayer = (dow + 6) % 7, D = [['DOM', 'SUN'], ['LUN', 'MON'], ['MAR', 'TUE'], ['MIÉ', 'WED'], ['JUE', 'THU'], ['VIE', 'FRI'], ['SÁB', 'SAT']][ayer];
    await A.query(`update items set avail = 'own', av = $2::jsonb where id = $1::bigint`, [T.id, JSON.stringify({ d: [ayer], f: 660, t: 900 })]);
    await A.query(`update items set sold_out = true, sold_out_until = 'manual' where id = $1::bigint`, [F.id]);
    br = await chromium.launch();
    for (const [tel, lang] of [[true, 'es'], [false, 'es'], [true, 'en'], [false, 'en']]) {
      const n = `${tel ? 'tel' : 'esc'}-${lang}`, E = (a, b) => (lang === 'es' ? a : b);
      const c = await br.newContext(tel ? { ...devices['iPhone 13'] } : { viewport: { width: 1360, height: 900 }, deviceScaleFactor: 2 });
      await c.addCookies([{ name: 'tl_lang', value: lang, url: B }]);
      const p = await c.newPage(); p.on('pageerror', (e) => err.push(e.message));
      await p.goto(`${B}/n/${BIZ}?tab=menu`);
      const caja = p.getByRole('textbox', { name: E('Busca en el menú', 'Search the menu') }).locator('visible=true').first(); await hidratado(caja);
      const abre = async (nom) => { await caja.fill(nom); await p.locator('[data-busca-menu]').locator('visible=true').first().locator('..').getByText(nom, { exact: true }).locator('visible=true').first().click();
        const d = p.getByRole('dialog', { name: nom }).locator('visible=true').first(); await d.waitFor({ timeout: 8000 }); return d; };
      let d = await abre(T[lang]); const b = d.locator('[data-no-se-pide]').getByRole('button'), dice = (await b.innerText()).trim();
      ok(dice === E(`Se sirve de 11 AM a 3 PM · ${D[0]}`, `Served from 11 AM to 3 PM · ${D[1]}`) && await b.isDisabled(), `${n}: fuera de su hora se abre, dice cuándo se sirve y no se agrega`, dice);
      ok(!(await d.getByRole('button', { name: E('Uno más', 'One more') }).count()), `${n}: sin contador`);
      await p.waitForTimeout(400); await p.screenshot({ path: `${CAP}${n}-1-hora.png` });
      const sale = await b.evaluate((x) => x.scrollWidth <= x.clientWidth + 1); ok(sale, `${n}: el motivo cabe en el botón`);
      await p.goto(`${B}/n/${BIZ}?tab=menu`); await hidratado(caja);
      d = await abre(F[lang]); ok((await d.locator('[data-no-se-pide]').innerText()).trim() === E('Agotado hoy', 'Sold out today'), `${n}: el agotado también se abre y lo dice`);
      ok(!(await p.evaluate(() => localStorage.getItem('tl-carrito-v1') ?? '')).includes(T.id), `${n}: nada entró al pedido`);
      await c.close();
    }
    ok(!err.length, 'sin errores en las páginas', err.slice(0, 3));
  } catch (e) { fallas++; console.log(`  ✗ se cortó: ${String(e.stack ?? e).split('\n').slice(0, 5).join(' | ')}`); } finally {
    await br?.close().catch(() => {});
    for (const x of antes) await A.query(`update items set avail = $2, av = $3::jsonb, sold_out = $4, sold_out_until = $5, sold_out_at = $6 where id = $1::bigint`, [x.id, x.avail, x.av == null ? null : JSON.stringify(x.av), x.sold_out, x.sold_out_until, x.sold_out_at]);
    await A.end();
  }
  console.log(`\n${checks - fallas}/${checks} bien`);
  process.exit(fallas ? 1 : 0);
})();
