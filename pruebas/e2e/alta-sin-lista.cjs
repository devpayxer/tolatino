// 25 dic (COM-37, COM-38, COM-39) · Un negocio de comida sin platos sugeridos: el paso 3 invita a escribir los suyos (no promete una lista), se puede publicar sin ninguno y entonces
//   «Para empezar a recibir clientes» pide el menú, una sola vez y con su enlace; al guardar un plato ese paso se va. La fecha de Pro cambia con el idioma, también al recargar.
// 26 dic (COM-40, COM-41, COM-42) · Con la lista encendida y cocinando en casa: el paso 3 habla de platos; la vista previa dice, como su página, que todavía no recibe pedidos; y «Lo que falta» de Hoy
//   nombra el permiso y el precio, con su enlace, en teléfono (ES) y computadora (EN); con el permiso en revisión y el plato con precio, esos pasos se van.
// Uso: node pruebas/e2e/alta-sin-lista.cjs. Capturas solo con PRUEBAS_CAPTURAS=<carpeta>.
const ENT = require('../lib/entorno.cjs'), fs = require('fs'), path = require('path'), { chromium } = require('playwright');
const N = require('../lib/negocio-nuevo.cjs'), { hastaD1, direccionE1 } = require('../lib/alta-hasta-d1.cjs');
const B = ENT.B, FP = ENT.rec('fotos') + '/', CAP = process.env.PRUEBAS_CAPTURAS || '', sql = N.sql;
if (CAP) fs.mkdirSync(CAP, { recursive: true });
const D1 = '[data-screen-label^="ONB-NEG-D1"]'; let n = 0, f = 0;
const ok = (c, m, d = '') => { n++; if (!c) f++; console.log(`  ${c ? '✓' : `✗`} ${m}${c ? '' : ` → ${d}`}`); };
(async () => {
  const br = await chromium.launch(), prendido = sql(`select catalog_on from categories where id = 'NEG-FOOD'`) === 't';
  try { try {
    if (prendido) sql(`update categories set catalog_on = false where id = 'NEG-FOOD'`); // el alta de siempre, sin la lista del Catálogo
    const tel = N.telLibre(), ctx = await br.newContext({ viewport: { width: 393, height: 852 }, deviceScaleFactor: CAP ? 2 : 1, isMobile: true, hasTouch: true }); await N.medios(ctx);
    const p = await ctx.newPage(), foto = async (k) => { if (!CAP) return; await p.screenshot({ path: path.join(CAP, `${k}-tel.png`) }); await p.setViewportSize({ width: 1366, height: 860 }); await p.waitForTimeout(700); await p.screenshot({ path: path.join(CAP, `${k}-esc.png`) }); await p.setViewportSize({ width: 393, height: 852 }); await p.waitForTimeout(400); };
    const todo = async () => (await p.locator('body').innerText()).replace(/\s+/g, ' ');
    await hastaD1(p, B, tel, 'Comida y Bebidas', ['Comida casera'], `Sin lista ${tel.slice(-4)}`, [], { marca: false });
    let t = await todo();
    ok(await p.locator(`${D1} [role=checkbox]`).count() === 0, 'esta especialidad no trae sugeridos (si los trae, elige otra para esta prueba)');
    ok(/Escribe tus platos con «Agregar otro»/.test(t) && !/EN LA LISTA|Marca lo que haces|no sale en esta lista/i.test(t), 'sin sugeridos: invita a escribir los platos y no promete una lista', t.slice(0, 500));
    ok(await p.locator(D1).getByText('Agregar otro', { exact: true }).isVisible(), 'y «Agregar otro» está ahí'); await foto('menu-vacio');
    await p.getByText('Seguir', { exact: true }).last().click(); await p.locator('[data-screen-label^="ONB-NEG-E1"]').first().waitFor(); await direccionE1(p); await p.waitForTimeout(400);
    const leyes = p.locator('[role=checkbox]').filter({ hasText: /ley/i }); if (await leyes.count()) await leyes.first().click();
    await p.getByText('Seguir', { exact: true }).last().click(); await p.waitForTimeout(900);
    await p.locator('input[type=file]').nth(1).setInputFiles([FP + 'portada.jpg', FP + 'galeria.png']); await p.locator('[aria-label="Quitar foto"]').first().waitFor({ timeout: 20000 }); await p.waitForTimeout(800);
    await p.locator('text=/^Publicar · /').last().click(); await p.getByText('PUBLICADA', { exact: true }).first().waitFor({ timeout: 20000 });
    const id = sql(`select b.id from businesses b join users u on u.id = b.owner_user_id where u.phone = '+1${tel}'`), sigue = p.locator('[data-sigue-auto]');
    await p.getByText(/PRO GRATIS HASTA/).first().waitFor(); t = await todo(); const s = await sigue.innerText();
    ok(s.split('Agrega tu menú').length === 2 && /Sin ellos nadie te puede pedir/.test(s) && !/Pon el precio/.test(s), 'publicada sin platos: pide el menú, una vez, y no pide precios que no hay', s);
    const MES = 'ENE|FEB|MAR|ABR|MAY|JUN|JUL|AGO|SEP|OCT|NOV|DIC', MON = 'JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC';
    const es = new RegExp(`PRO GRATIS HASTA EL \\d+ (${MES}) `), en = new RegExp(`PRO FREE UNTIL (${MON}) \\d+ `);
    ok(es.test(t), 'la fecha de Pro, en español', t.match(/PRO GRATIS.{0,40}/)?.[0]); await foto('publicada-sin-menu');
    await p.getByText('ES', { exact: true }).filter({ visible: true }).first().click(); await p.getByText(/PRO FREE UNTIL/).first().waitFor(); t = await todo();
    ok(en.test(t) && /Add your menu/.test(t), 'al cambiar a inglés, la fecha y el paso cambian', t.match(/PRO FREE.{0,40}/)?.[0]);
    await p.reload(); await p.getByText(/PRO FREE UNTIL/).first().waitFor(); t = await todo(); ok(en.test(t), 'al recargar, la misma fecha', t.match(/PRO FREE.{0,40}/)?.[0]);
    await p.getByText('EN', { exact: true }).filter({ visible: true }).first().click(); await p.getByText(/PRO GRATIS HASTA/).first().waitFor(); t = await todo(); ok(es.test(t), 'y de vuelta a español', t.match(/PRO GRATIS.{0,40}/)?.[0]);
    await sigue.getByText('Agrega tu menú').click(); await p.waitForURL(new RegExp(`/panel/${id}/vendes/menu`)); ok(true, 'el paso lleva al menú de su panel');
    sql(`insert into items (business_id, module, name, price_cents, sell, status) values ('${id}', 'menu', '{"es":"Mole","en":"Mole"}', 1200, true, 'live')`);
    await p.goto(`${B}/publica`); await p.getByText('PUBLICADA', { exact: true }).first().waitFor(); ok(!/Agrega tu menú/.test(await todo()), 'con un plato guardado, ese paso ya no sale');
  } catch (e) { n++; f++; console.log('✗ excepción:', String(e.message).slice(0, 500)); }
  const hecho = [];
  try {
    sql(`update categories set catalog_on = true where id = 'NEG-FOOD'`); const SUB = sql(`select id from subcategories where category_id = 'NEG-FOOD' and name->>'es' = 'Comida casera'`), K = `zz_casa_${Date.now()}`;
    if (sql(`with x as (insert into subcategory_profiles (subcategory_id, family, cta, kinds) select '${SUB}', key, 'pedir', '{}' from catalog_families where category_id = 'NEG-FOOD' and status = 'on' and not exists (select 1 from subcategory_profiles where subcategory_id = '${SUB}') order by key limit 1 returning 1) select count(*) from x`) === '1') hecho.push(`delete from subcategory_profiles where subcategory_id = '${SUB}'`);
    sql(`insert into service_templates (subcategory_id, key, name, module, unit, sort) values ('${SUB}', '${K}', '{"es":"Plato de prueba","en":"Test dish"}', 'menu', 'u', 0)`); // 27 dic · Se borra (antes quedaba apagada): plantilla-producto cuenta las filas de la lista y encontraba una de más.
    hecho.unshift(`update items set template_id = null where template_id in (select id from service_templates where key = '${K}'); delete from catalogo_frases where template_id in (select id from service_templates where key = '${K}'); delete from service_templates where key = '${K}'`);
    const tel = N.telLibre(), ctx = await br.newContext({ viewport: { width: 393, height: 852 }, deviceScaleFactor: CAP ? 2 : 1, isMobile: true, hasTouch: true }); await N.medios(ctx);
    const p = await ctx.newPage(), foto = async (q, k) => { if (CAP) { await q.waitForTimeout(500); await q.screenshot({ path: path.join(CAP, `${k}.png`), fullPage: true }); } }, todo = async (q = p) => (await q.locator('body').innerText()).replace(/\s+/g, ' ');
    await hastaD1(p, B, tel, 'Comida y Bebidas', ['Comida casera'], `Casa ${tel.slice(-4)}`, [], { marca: false });
    let t = await todo(); ok(/Platos comunes en tu especialidad/.test(t) && !/Servicios comunes/.test(t), 'COM-40: el paso 3 habla de platos', t.slice(0, 400)); await foto(p, 'com40-platos');
    const c1 = p.locator(`${D1} [role=checkbox]`).filter({ hasText: 'Plato de prueba' }).first(); if (await c1.getAttribute('aria-checked') !== 'true') await c1.click();
    await p.locator('text=/^Seguir( · .*)?$/').last().click(); await p.locator('[data-screen-label^="ONB-NEG-E1"]').first().waitFor();
    await p.getByText('Cocino en mi casa', { exact: true }).filter({ visible: true }).first().click(); const dir = p.getByPlaceholder('312 N Wyoming St'); if (await dir.count()) await dir.fill('412 N Wyoming St'); await p.locator('[data-leyes-comida]').click();
    await p.getByText('Seguir', { exact: true }).last().click(); await p.waitForTimeout(900);
    await p.locator('input[type=file]').nth(1).setInputFiles([FP + 'portada.jpg', FP + 'galeria.png']); await p.locator('[aria-label="Quitar foto"]').first().waitFor({ timeout: 20000 }); await p.waitForTimeout(800);
    t = await p.locator('body').textContent(); ok(/Todavía no recibe pedidos/.test(t) && !/Pides en la app|Ordenar/.test(t), 'COM-42: la vista previa no promete pedidos'); await foto(p, 'com42-vista');
    await p.locator('text=/^Publicar · /').last().click(); await p.getByText('PUBLICADA', { exact: true }).first().waitFor({ timeout: 20000 });
    const id = sql(`select b.id from businesses b join users u on u.id = b.owner_user_id where u.phone = '+1${tel}'`);
    ok(sql(`select permiso_vigente('${id}', 'licencia_alimentos_casa')::text`) === 'false', 'recién publicada, sin permiso');
    await p.goto(`${B}/panel/${id}/hoy`); await p.getByText('LO QUE FALTA').first().waitFor(); t = await todo();
    ok(/Te falta un permiso: /.test(t) && /Pon el precio a tu plato/.test(t), 'COM-41: Hoy nombra el permiso y el precio', t.slice(0, 700)); await foto(p, 'com41-hoy-tel');
    const est = await ctx.storageState(), cc = await br.newContext({ viewport: { width: 1366, height: 860 }, deviceScaleFactor: CAP ? 2 : 1, storageState: est }); await cc.addCookies([{ name: 'tl_lang', value: 'en', url: B }]); const pc = await cc.newPage();
    await pc.goto(`${B}/panel/${id}/hoy`); await pc.getByText('WHAT’S LEFT').first().waitFor(); t = await todo(pc); ok(/You need a permit: /.test(t) && /Set the price of your dish/.test(t), 'en inglés y en computadora, igual', t.slice(0, 700)); await foto(pc, 'com41-hoy-comp');
    await p.getByText('Pon el precio a tu plato').filter({ visible: true }).first().click(); await p.waitForURL(new RegExp(`/panel/${id}/vendes/menu`)); await p.goto(`${B}/panel/${id}/hoy`);
    await p.getByText(/^Te falta un permiso: /).filter({ visible: true }).first().click(); await p.waitForURL(new RegExp(`/panel/${id}/pagina/lic`)); ok(true, 'cada paso lleva a su sitio');
    sql(`update items set price_cents = 900 where business_id = '${id}'`); sql(`insert into licenses (business_id, kind, title, number, status, city_id) values ('${id}', 'comida_casera', '{}'::jsonb, 'PRUEBA-1', 'review', 'hzl')`);
    await p.goto(`${B}/panel/${id}/hoy`); await p.waitForTimeout(1200); t = await todo(); ok(!/Te falta un permiso|Pon el precio a tu/.test(t), 'con el precio puesto y el permiso en revisión, esos pasos se van', t.slice(0, 700));
  } catch (e) { n++; f++; console.log('✗ excepción (con lista):', String(e.message).slice(0, 700)); }
  finally { for (const x of hecho) try { sql(x); } catch (e) { console.error('sin quitar:', String(e.message).slice(0, 200)); } if (!prendido) sql(`update categories set catalog_on = false where id = 'NEG-FOOD'`); }
  } finally { if (prendido) sql(`update categories set catalog_on = true where id = 'NEG-FOOD'`); await br.close(); }
  console.log(`\nalta-sin-lista: ${n - f}/${n}`); process.exit(f ? 1 : 0);
})();
