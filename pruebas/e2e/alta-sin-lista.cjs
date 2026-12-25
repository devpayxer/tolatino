// 25 dic (COM-37, COM-38, COM-39) · Un negocio de comida sin platos sugeridos: el paso 3 invita a escribir los suyos (no promete una lista), se puede publicar sin ninguno y entonces
//   «Para empezar a recibir clientes» pide el menú, una sola vez y con su enlace; al guardar un plato ese paso se va. La fecha de Pro cambia con el idioma, también al recargar.
// Uso: node pruebas/e2e/alta-sin-lista.cjs. Capturas solo con PRUEBAS_CAPTURAS=<carpeta>.
const ENT = require('../lib/entorno.cjs'), fs = require('fs'), path = require('path'), { chromium } = require('playwright');
const N = require('../lib/negocio-nuevo.cjs'), { hastaD1, direccionE1 } = require('../lib/alta-hasta-d1.cjs');
const B = ENT.B, FP = ENT.rec('fotos') + '/', CAP = process.env.PRUEBAS_CAPTURAS || '', sql = N.sql;
if (CAP) fs.mkdirSync(CAP, { recursive: true });
const D1 = '[data-screen-label^="ONB-NEG-D1"]'; let n = 0, f = 0;
const ok = (c, m, d = '') => { n++; if (!c) f++; console.log(`  ${c ? '✓' : `✗`} ${m}${c ? '' : ` → ${d}`}`); };
(async () => {
  const br = await chromium.launch(), prendido = sql(`select catalog_on from categories where id = 'NEG-FOOD'`) === 't';
  try {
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
  finally { if (prendido) sql(`update categories set catalog_on = true where id = 'NEG-FOOD'`); await br.close(); }
  console.log(`\nalta-sin-lista: ${n - f}/${n}`); process.exit(f ? 1 : 0);
})();
