// C-6, pieza 2 (docs/diseno/plan/c6-menu-y-alergias.md, regla 5) · Dieta, envío y tiempo en la categoría Comida, y dieta en Buscar › Platos: solo sale lo declarado, y dos dietas a la vez
// se cumplen en el MISMO plato. Función sola, base y navegador (teléfono y escritorio, ES/EN). Deja los platos como estaban. Capturas en <salida>/cap/c6f-*.png.
// Uso: node pruebas/correr.mjs c6-filtros-dieta
const ENT = require('../lib/entorno.cjs');
const path = require('path');
const { chromium, devices } = require('playwright');
const { Client } = require(path.join(ENT.RAIZ, 'apps/web/node_modules/pg'));
let fallas = 0, checks = 0;
const ok = (c, m, d) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}${d === undefined ? '' : ` · ${JSON.stringify(d).slice(0, 400)}`}`); } };
const B = ENT.B, BIZ = 'sabor-dominicano', CAP = path.join(ENT.S, 'cap', 'c6f-');

(async () => {
  const A = new Client({ connectionString: ENT.DBURL }); await A.connect();
  const err = []; let br, antes;
  try {
    const plato = async (n) => (await A.query(`select id::text, dietary from items where business_id = $1 and name->>'es' = $2 and removed_at is null`, [BIZ, n])).rows[0];
    antes = [await plato('Tostones'), await plato('Flan de leche')];
    const pon = (i, d) => A.query(`update items set dietary = $2::jsonb where id = $1::bigint`, [antes[i].id, JSON.stringify(d)]);
    // Uno es halal y el otro dice «sin sésamo»; ninguno las dos.
    await pon(0, { halal: 'si' }); await pon(1, { sesamo: 'no', leche: 'si' });
    br = await chromium.launch();
    const abre = async (tel, lang) => {
      const c = await br.newContext(tel ? { ...devices['iPhone 13'] } : { viewport: { width: 1360, height: 900 }, deviceScaleFactor: 2 });
      await c.addCookies([{ name: 'tl_lang', value: lang, url: B }]);
      const p = await c.newPage(); p.on('pageerror', (e) => err.push(e.message)); return p;
    };
    const p = await abre(false, 'es');
    const slug = 'comida';
    const lista = async (f) => { await p.goto(`${B}/c/${slug}?f=${f}`); await p.waitForLoadState('networkidle').catch(() => {}); return (await p.locator(`a[href*="/n/${BIZ}"]`).locator('visible=true').count()) > 0; };
    ok(await lista('dieta-halal'), 'halal: sale el negocio que tiene un plato declarado halal');
    await p.screenshot({ path: `${CAP}esc-es-1-halal.png` });
    ok(await lista('dieta-sin-sesamo'), 'sin sésamo: sale por su otro plato');
    ok(!(await lista('dieta-halal,dieta-sin-sesamo')), 'las dos a la vez: no sale, porque ningún plato declara las dos');
    await pon(0, { halal: 'si', sesamo: 'no' });
    ok(await lista('dieta-halal,dieta-sin-sesamo'), 'cuando un mismo plato declara las dos, sale');
    ok(!(await lista('dieta-sin-soya')), 'lo que nadie ha dicho no sale');
    await A.query(`update items set removed_at = now() where id = $1::bigint`, [antes[0].id]);
    ok(!(await lista('dieta-halal')), 'un plato quitado no cuenta');
    await A.query(`update items set removed_at = null where id = $1::bigint`, [antes[0].id]);
    const con = (await A.query(`select b.id from businesses b join delivery_settings d on d.business_id = b.id where b.city_id = (select city_id from businesses where id = $1) and b.category_id = 'NEG-FOOD' and b.status = 'active' and d.delivery and b.filter_values @> '{delivery}' and d.prep_min + d.travel_min <= 45`, [BIZ])).rows.length;
    await p.goto(`${B}/c/${slug}?f=llega45`); const t = await p.locator('body').innerText();
    ok(con === 0 || /Llega en 45 min o menos/.test(t), 'tiempo: se puede elegir cuando alguien lo cumple', { con });
    await p.context().close();

    for (const [tel, lang] of [[true, 'es'], [false, 'es'], [true, 'en'], [false, 'en']]) {
      const n = `${tel ? 'tel' : 'esc'}-${lang}`, E = (a, b) => (lang === 'es' ? a : b), q = await abre(tel, lang);
      await q.goto(`${B}/buscar?q=${E('tostones', 'tostones')}&tab=itm`);
      const chip = q.locator('[data-dieta=halal]').locator('visible=true').first(); await chip.waitFor({ timeout: 15000 });
      const filas = () => q.locator('[data-screen-label="APP-BUSCAR · pestaña platos y servicios"]').innerText();
      const a = await filas(); await ((await q.locator('[data-lc]').count()) ? chip : chip.getByRole('button')).click(); await q.waitForURL(/id=halal/, { timeout: 15000 }); await q.waitForTimeout(500);
      const d = await filas(); ok(/Tostones/i.test(d) && d.length <= a.length && !/Pica pollo/i.test(d), `${n}: «Halal» deja solo el plato que lo declara`, d.slice(0, 300));
      { const nums = [...d.matchAll(/^(?:Todos|All|Comida|Food) (\d+)$/gm)].map((x) => +x[1]), pla = (d.match(/Tostones/gi) || []).length; ok(nums.length >= 1 && nums[0] < +(a.match(/^(?:Todos|All) (\d+)$/m)?.[1] ?? 0) && nums.every((x) => x === nums[0]), `${n}: los números cuentan lo filtrado (${nums} de ${a.match(/^(?:Todos|All) (\d+)$/m)?.[1]}; ${pla})`, d.slice(0, 200)); }
      await q.screenshot({ path: `${CAP}${n}-2-buscar.png` });
      ok(!(await q.locator('[data-dieta=sin-soya]').count()), `${n}: no se ofrece lo que ningún plato declara`);
      ok(await q.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${n}: nada se sale de lado`);
      await q.goto(`${B}/c/${slug}?f=dieta-halal`); await q.waitForLoadState('networkidle').catch(() => {});
      ok(/Halal/.test(await q.locator('body').innerText()), `${n}: el filtro puesto se ve en la categoría`); await q.screenshot({ path: `${CAP}${n}-3-categoria.png` });
      await q.context().close();
    }
    ok(!err.length, 'sin errores en las páginas', err.slice(0, 3));
  } catch (e) { fallas++; console.log(`  ✗ se cortó: ${String(e.stack ?? e).split('\n').slice(0, 5).join(' | ')}`); } finally {
    await br?.close().catch(() => {});
    for (const x of antes ?? []) await A.query(`update items set dietary = $2::jsonb, removed_at = null where id = $1::bigint`, [x.id, JSON.stringify(x.dietary)]);
    await A.end();
  }
  console.log(`\n${checks - fallas}/${checks} bien`);
  process.exit(fallas ? 1 : 0);
})();
