// TIE-0 (S1, S2, S3, S5 y S6; docs/diseno/plan/tiendas-completa.md, decisión FL) · La página de una tienda en el navegador (teléfono 390 y escritorio), ES y EN:
// lo agotado sale atenuado y sin poder apartarse; lo de 21+, «solo en la tienda» y lo en plan (con el plan apagado) salen con su precio y sin botón; todas las
// fotos del producto; los días de cambio en la nota y en la hoja. Crea su negocio y sus productos; al terminar lo suspende.
const ENT = require('../lib/entorno.cjs');
const { chromium } = require('playwright'); const { execSync } = require('child_process');
const crypto = require('crypto');
const OUT = ENT.S + '/cap/', B = ENT.B, RUN = crypto.randomBytes(3).toString('hex'), N = `tie0u-${RUN}`;
const sql = (q) => execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -v ON_ERROR_STOP=1 -qAt`, { input: q }).toString().trim().split('\n')[0];
const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); console.log('  ✓', m); };
const vis = async (l) => { const n = await l.count(); for (let i = 0; i < n; i++) if (await l.nth(i).isVisible()) return l.nth(i); return null; };
const espera = async (l) => { for (let i = 0; i < 48; i++) { const x = await vis(l); if (x) return x; await new Promise((r) => setTimeout(r, 250)); } throw new Error('no visible: ' + l); };
(async () => {
  let b;
  try {
    sql(`insert into businesses (id, city_id, category_id, name, status, modules_on, address, phone) values ('${N}', 'hzl', 'NEG-TIENDA', 'Boutique Prueba ${RUN}', 'active', '{shop,pedidos}', '12 W Broad St', '+15705550999')`);
    sql(`insert into business_stats_cache (business_id, plan) values ('${N}', 'pro') on conflict (business_id) do update set plan = 'pro'`);
    for (let d = 0; d < 7; d++) sql(`insert into business_hours (business_id, module, weekday, open, ranges) values ('${N}', '', ${d}, true, '[["09:00","18:00"]]')`);
    sql(`insert into retail_settings (business_id, returns_days, layaway) values ('${N}', 30, false)`);
    const FOTOS = sql(`select array_to_string(array(select distinct photos[1] from items where photos[1] is not null order by 1 limit 3), ',')`).split(',').filter(Boolean);
    const item = (es, en, cents, o = {}) => sql(`insert into items (business_id, module, name, descr, price_cents, tax_pct, sell, status, stock_mode, stock_left, shop_kind, age_min, in_store_only, sold_out, sold_out_until, sold_out_at, photos, sort)
      values ('${N}', 'shop', '{"es":"${es}","en":"${en}"}', '{"es":"","en":""}', ${cents}, 6, true, 'live', 'qty', 8, ${o.k ? `'${o.k}'` : 'null'}, ${o.edad ?? 0}, ${!!o.tienda}, ${!!o.ago}, 'manual', ${o.ago ? 'now()' : 'null'}, '{${(o.fotos ?? []).join(',')}}', ${o.sort ?? 0}) returning id::text`);
    const BOLSO = item('Bolso de piel', 'Leather bag', 4500, { fotos: FOTOS, sort: 1 }), CARTERA = item('Cartera', 'Wallet', 3200, { ago: true, sort: 2 });
    item('Vino de la casa', 'House wine', 1800, { edad: 21, tienda: true, sort: 3 }); item('Jeans de tiro alto', 'High-rise jeans', 3900, { tienda: true, sort: 4 }); item('Vestido de quince', 'Quinceañera dress', 28000, { k: 'plan', sort: 5 });
    b = await chromium.launch(); const err = [];
    for (const [cual, opt] of [['m', { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }], ['d', { viewport: { width: 1360, height: 900 }, deviceScaleFactor: 2 }]]) {
      const p = await (await b.newContext(opt)).newPage();
      p.on('pageerror', (e) => err.push(e.message)); p.on('console', (x) => { if (x.type() === 'error' && !/Failed to load|404|pexels|ERR_/.test(x.text())) err.push('console ' + x.text()); });
      const foto = async (n, full = true) => { await p.waitForTimeout(900); ok(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), `sin desborde (${n}-${cual})`); await p.screenshot({ path: `${OUT}tie0-${n}-${cual}.png`, fullPage: full }); };
      await p.goto(`${B}/n/${N}?tab=shop`); const F = p.locator('[data-screen-label="Ficha · tienda"]'); await espera(F);
      ok(!!(await vis(F.getByText(/Cambios con el recibo: hasta 30 días\./))), `la nota dice los días de cambio (${cual})`);
      const fila = F.locator('[data-menu="c"] > div').filter({ hasText: 'Cartera' }).first();
      ok(/AGOTADO/.test(await fila.innerText()) && (await fila.getByRole('button').count()) === 0, `lo agotado sale atenuado y sin botón (${cual})`);
      await fila.click({ force: true }); ok((await p.locator('[data-screen-label="Tienda · artículo"]').count()) === 0, `tocarlo no abre la hoja (${cual})`);
      const V = F.locator('[data-screen-label="Tienda · se compra en la tienda"]'), tx = await V.innerText();
      ok(/Vino de la casa/.test(tx) && /\$18/.test(tx) && /21\+ · SOLO EN LA TIENDA/.test(tx) && /Jeans de tiro alto/.test(tx) && /Vestido de quince/.test(tx) && /identificación/.test(tx), `21+, solo en la tienda y lo en plan salen con su precio (${cual})`);
      ok((await V.getByRole('button').count()) === 0 && !/Cartera|Bolso/.test(tx), `sin nada que tocar para apartarlo (${cual})`);
      await V.scrollIntoViewIfNeeded(); await foto('ficha');
      await p.goto(`${B}/n/${N}?tab=shop&producto=${BOLSO}`); const H = p.locator('[data-screen-label="Tienda · artículo"]'); await espera(H);
      ok((await H.locator('[data-cambios]').innerText()) === 'Cambios con el recibo: hasta 30 días.', `la hoja dice los días de cambio (${cual})`);
      if (FOTOS.length > 1) ok((await H.locator(`[data-fotos="${FOTOS.length}"] [role="img"]`).count()) === FOTOS.length && !!(await vis(H.getByText(`${FOTOS.length} FOTOS`))), `las ${FOTOS.length} fotos del producto (${cual})`);
      await foto('hoja', false);
      await p.goto(`${B}/n/${N}?tab=shop&producto=${CARTERA}`); await espera(H);
      ok(await (await espera(H.getByRole('button', { name: 'Apartar', exact: true }))).isDisabled() && /AGOTADO/.test(await H.innerText()) && !/Cuántos|Te lo guardan/.test(await H.innerText()), `por su enlace, la hoja de lo agotado no deja apartar (${cual})`);
      await foto('agotado', false);
    }
    const en = await (await b.newContext({ viewport: { width: 390, height: 844 } })).newPage(); await en.context().addCookies([{ name: 'tl_lang', value: 'en', url: B }]);
    await en.goto(`${B}/n/${N}?tab=shop`); ok(!!(await espera(en.locator('[data-screen-label="Ficha · tienda"]'))), 'la tienda abre en inglés'); const te = await en.locator('[data-screen-label="Ficha · tienda"]').innerText();
    ok(/Bought in store/.test(te) && /21\+ · IN STORE ONLY/.test(te) && /Exchanges with receipt: up to 30 days\./.test(te) && /SOLD OUT/.test(te), 'en inglés, lo mismo');
    // El artículo 11 no entra y se dice: antes borraba el primero callado. (El vestido en plan no cuenta: diez ya apartados y el bolso por agregar.)
    const DIEZ = Array.from({ length: 10 }, (_, i) => item(`Pulsera ${i + 1}`, `Bracelet ${i + 1}`, 1000, { sort: 10 + i }));
    const q = await (await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 })).newPage(); await q.goto(`${B}/n/${N}?tab=shop`);
    await q.evaluate(([k, v]) => localStorage.setItem(k, v), [`tl-apartado-${N}`, JSON.stringify(DIEZ.map((x) => ({ item: x, qty: 1 })))]);
    await q.goto(`${B}/n/${N}?tab=shop&producto=${BOLSO}`); const HQ = q.locator('[data-screen-label="Tienda · artículo"]'); ok(!!(await espera(HQ)), 'la hoja del bolso abre'); await (await espera(HQ.getByRole('button', { name: 'Apartar', exact: true }))).click();
    ok(!!(await espera(HQ.getByText(/hasta 10 artículos distintos/))), 'el artículo 11 se avisa en la hoja'); await q.screenshot({ path: `${OUT}tie0-lleno-m.png` });
    ok(JSON.stringify(await q.evaluate((k) => JSON.parse(localStorage.getItem(k)).map((x) => x.item), `tl-apartado-${N}`)) === JSON.stringify(DIEZ), 'el artículo 11 no entra, se dice y los diez siguen');
    // Una licorera: nada se aparta y los días de cambio están en 0 (lo que queda al guardar cualquier otro ajuste).
    sql(`update retail_settings set returns_days = 0 where business_id = '${N}'; update items set status = 'hidden' where business_id = '${N}' and not in_store_only`);
    const l = await (await b.newContext({ viewport: { width: 390, height: 844 } })).newPage(); await l.goto(`${B}/n/${N}?tab=shop`); const FL = l.locator('[data-screen-label="Ficha · tienda"]'); ok(!!(await espera(FL)), 'la licorera abre'); const tl = await FL.innerText();
    ok(/Vino de la casa/.test(tl) && !/Te lo guardan|Pagas en la caja|Puedes pagar/.test(tl), 'si nada se aparta, la nota no promete apartar');
    ok(/Pregunta en la tienda si acepta cambios\./.test(tl) && !/no acepta/.test(tl), 'con 0 días manda a preguntar: no dice «no acepta» en nombre de la tienda');
    ok(!err.length, 'sin errores en la consola' + (err.length ? ': ' + err.slice(0, 3).join(' | ') : ''));
    console.log('\nTODO BIEN');
  } catch (e) { console.log('  ✗ ' + (e.stack || e)); process.exitCode = 1; }
  finally { if (b) await b.close(); try { sql(`update businesses set status = 'suspended' where id = '${N}'`); } catch { /* ya no estaba */ } }
})();
