// C-6, pieza 3 (docs/diseno/plan/c6-menu-y-alergias.md, regla 5) · Buscar dentro del menú, las fotos de un plato y el aviso de lo que se cayó del pedido guardado; y las opciones con lo que
// llevan (grupoGuardar no borra lo que no le mandan). Función sola y navegador (teléfono y escritorio, ES/EN). Deja los platos como estaban.
// Capturas en <salida>/cap/c6b-*.png. Uso: node pruebas/correr.mjs c6-busca-menu
const ENT = require('../lib/entorno.cjs');
const path = require('path');
const { cargar } = require('../lib/ts-servidor.cjs');
const { hidratado } = require('../lib/hidratado.cjs');
const { abiertoTodoElDia } = require('../lib/negocio-nuevo.cjs'); // desde 15 min antes de cerrar, un plato no se abre
const { chromium, devices } = require('playwright');
const { Client } = require(path.join(ENT.RAIZ, 'apps/web/node_modules/pg'));
let fallas = 0, checks = 0;
const ok = (c, m, d) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}${d === undefined ? '' : ` · ${JSON.stringify(d).slice(0, 400)}`}`); } };
const B = ENT.B, BIZ = 'sabor-dominicano', CAP = path.join(ENT.S, 'cap', 'c6b-');

// La función sola.
const { buscaMenu } = cargar('apps/web/lib/busca-menu.ts', { './dieta': cargar('apps/web/lib/dieta.ts') });
const platos = { a: { id: 'a', name: 'Mofongo de chicharrón', desc: 'Plátano majado' }, b: { id: 'b', name: 'Jugo de chinola', desc: '' }, c: { id: 'c', name: 'Flan', desc: 'Con leche' } };
const secs = [{ id: '1', name: 'Platos fuertes', items: ['a'] }, { id: '2', name: 'Bebidas', items: ['b'] }, { id: '3', name: 'Postres', items: ['c', 'zz'] }];
const dic = { a: { mani: 'no' }, b: {}, c: { mani: 'si', leche: 'si' } };
const h = (q, filtros = []) => { const r = buscaMenu({ secs, platos, dicho: (id) => dic[id], q, filtros }); return r && [...r].join(); };
ok(h('') === null && h(' .,') === null, 'sin escribir nada, el menú entero');
ok(h('platano') === 'a' && h('CHICHARRÓN mof') === 'a' && h('bebidas') === 'b' && h('leche') === 'c', 'sin tildes, por el principio de cada palabra, por la descripción y por la categoría');
ok(h('fongo') === '' && h('mofongo leche') === '', 'no a medias palabras; todas las palabras a la vez');
ok(h('', ['sin-mani']) === 'a', '«Sin maní»: solo el que lo dijo; el que no ha dicho nada no sale');
ok(h('jugo', ['sin-mani']) === '' && h('', ['no-existe']) === '', 'un filtro y una palabra a la vez; un filtro que no existe no deja pasar a nadie');

(async () => {
  const A = new Client({ connectionString: ENT.DBURL }); await A.connect();
  const err = []; let br, vuelve = () => {}, antes, P;
  try {
    antes = (await A.query(`select id::text, photos, dietary, tags from items where business_id = $1 and module = 'menu' and removed_at is null order by items.id`, [BIZ])).rows;
    // Tostones: sin horario de categoría (La bandera deja de pedirse a las 4 PM) y con foto.
    P = (await A.query(`select id::text from items where business_id = $1 and name->>'es' = 'Tostones' and removed_at is null`, [BIZ])).rows[0].id;
    const conFoto = [antes.find((x) => x.id === P), ...antes.filter((x) => x.photos.length && x.id !== P)];
    const nom = (await A.query(`select name->>'es' as es, coalesce(nullif(name->>'en',''), name->>'es') as en from items where id = $1::bigint`, [P])).rows[0];
    await A.query(`update items set photos = $2, dietary = '{"mani":"no"}' where id = $1::bigint`, [P, [conFoto[0].photos[0], conFoto[1].photos[0], conFoto[2].photos[0]]]);
    vuelve = abiertoTodoElDia(BIZ); br = await chromium.launch();
    for (const [tel, lang] of [[true, 'es'], [false, 'es'], [true, 'en'], [false, 'en']]) {
      const n = `${tel ? 'tel' : 'esc'}-${lang}`, E = (a, b) => (lang === 'es' ? a : b);
      const c = await br.newContext(tel ? { ...devices['iPhone 13'] } : { viewport: { width: 1360, height: 900 }, deviceScaleFactor: 2 });
      await c.addCookies([{ name: 'tl_lang', value: lang, url: B }]);
      const p = await c.newPage(); p.on('pageerror', (e) => err.push(e.message));
      await p.goto(`${B}/n/${BIZ}?tab=menu`);
      const caja = p.getByRole('textbox', { name: E('Busca en el menú', 'Search the menu') }).locator('visible=true').first(); await hidratado(caja);
      const menu = p.locator('[data-busca-menu]').locator('visible=true').first().locator('..'); // en computadora la ficha es una sola página: los mismos platos salen también en Resumen
      const ve = (t) => menu.getByText(t, { exact: true }).locator('visible=true').count();
      const flan = E('Flan de leche', (await A.query(`select coalesce(nullif(name->>'en',''), name->>'es') as en from items where business_id = $1 and name->>'es' = 'Flan de leche'`, [BIZ])).rows[0].en);
      ok(await ve(flan) >= 1 && await ve(nom[lang]) >= 1, `${n}: el menú entero`);
      await caja.fill(nom[lang].toUpperCase()); await p.waitForTimeout(200);
      ok(await ve(nom[lang]) >= 1 && !(await ve(flan)), `${n}: al escribir queda el plato buscado y no los demás`);
      await p.screenshot({ path: `${CAP}${n}-1-busca.png` });
      await caja.fill('zzqx'); const nada = p.locator('[data-busca-nada]').locator('visible=true'); await nada.waitFor({ timeout: 5000 });
      await p.screenshot({ path: `${CAP}${n}-2-nada.png` });
      await nada.getByRole('button').click(); ok(await ve(flan) >= 1 && (await caja.inputValue()) === '', `${n}: «Ver el menú entero» lo devuelve todo`);
      await p.locator('[data-dieta=sin-mani]').locator('visible=true').first().getByRole('button').click(); await p.waitForTimeout(200);
      ok(await ve(nom[lang]) >= 1 && !(await ve(flan)) && await p.locator('[data-dieta-nota]').locator('visible=true').count() === 1, `${n}: «Sin maní» deja solo el que lo dijo, y explica qué significa`);
      ok(!(await p.locator('[data-dieta=halal]').count()), `${n}: no se ofrece un filtro que ningún plato cumple`);
      await p.screenshot({ path: `${CAP}${n}-3-filtro.png` });
      await p.getByText(nom[lang], { exact: true }).locator('visible=true').first().click();
      const g = p.locator('[data-fotos-plato="3"]').locator('visible=true').first(); await g.waitFor({ timeout: 8000 }).catch(async (e) => { await p.screenshot({ path: `${CAP}${n}-roto.png` }); throw e; });
      await g.getByRole('button', { name: E('Foto 2 de 3', 'Photo 2 of 3') }).click(); await p.waitForTimeout(700);
      ok(await g.getByRole('button', { name: E('Foto 2 de 3', 'Photo 2 of 3') }).getAttribute('aria-current') === 'true' && /url/.test(await g.getByRole('img', { name: `${nom[lang]} · 2 / 3` }).evaluate((x) => getComputedStyle(x).backgroundImage)), `${n}: las tres fotos se pasan, y la segunda carga`);
      await p.screenshot({ path: `${CAP}${n}-4-fotos.png` });
      // Lo que se cayó del pedido guardado.
      await p.evaluate(([biz, id]) => localStorage.setItem('tl-carrito-v1', JSON.stringify({ [biz]: { at: Date.now(), lines: [{ id, ch: { 999999: [0] }, q: 1, nt: '', k: {} }] } })), [BIZ, P]);
      await p.reload(); const ca = p.locator('[data-caidos]').locator('visible=true').first(); await ca.waitFor({ timeout: 8000 });
      ok((await ca.innerText()).includes(nom[lang]), `${n}: dice qué plato salió del pedido`, await ca.innerText());
      await p.screenshot({ path: `${CAP}${n}-5-caido.png` });
      await ca.getByRole('button').click(); await p.reload(); await hidratado(caja); await p.waitForTimeout(400);
      ok(!(await p.locator('[data-caidos]').count()), `${n}: cerrado, no vuelve`);
      ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${n}: nada se sale de lado`);
      await c.close();
    }
    ok(!err.length, 'sin errores en las páginas', err.slice(0, 3));
  } catch (e) { fallas++; console.log(`  ✗ se cortó: ${String(e.stack ?? e).split('\n').slice(0, 5).join(' | ')}`); } finally { vuelve();
    await br?.close().catch(() => {});
    const era = antes?.find((x) => x.id === P); if (era) await A.query(`update items set photos = $2, dietary = $3::jsonb where id = $1::bigint`, [P, era.photos, JSON.stringify(era.dietary)]);
    await A.end();
  }
  console.log(`\n${checks - fallas}/${checks} bien`);
  process.exit(fallas ? 1 : 0);
})();
