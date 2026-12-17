// 9n · Portada y mosaicos de la página de una categoría en el Super Admin, después de la decisión del fundador del 17 dic: la página nueva de la categoría
// (C-018 → C-021, la misma carcasa para las 17) ya no lleva portada ni fotos en los mosaicos, así que el Catálogo ya NO ofrece «Portada de la página» ni
// «Mosaicos de la página» (ni sus acciones), y lo que el equipo había subido SE GUARDA (nada se borra). De punta a punta, en el Super Admin (escritorio 1360 y
// teléfono 390) y en la página pública (390 y 1360):
// 1. Precondición propia: una portada y un mosaico «del equipo» guardados en categories.page_admin (como los dejaba el Catálogo de antes).
// 2. El Super Admin abre la categoría: no hay «Portada de la página» ni «Mosaicos de la página», ni sus selectores de foto; queda «Ver la página de la categoría».
// 3. Lo guardado sigue igual después de abrir el Catálogo (page_admin no cambia; nada se borra).
// 4. La página pública no pinta esas fotos y sigue sirviendo; en Comida, «Por país» (que sale de categories.page) sigue con sus banderas.
// 5. La base sigue imponiendo que page_admin solo lleve «hero» y «tiles» con fotos de nuestro almacén (categories_page_admin_portada_propia).
// Al final, page_admin de las dos categorías vuelve a lo que tenía al empezar.
const ENT = require('../lib/entorno.cjs');
const { chromium } = require('playwright'); const { execSync } = require('child_process');
const { entrarComo, medios } = require('../lib/negocio-nuevo.cjs');
const B = ENT.B, OUT = ENT.OUT;
const sql = (q) => execSync(`docker exec ${ENT.DB} psql -U tolatino -d tolatino -qAt -c "${q.replace(/"/g, '\\"').replace(/\$/g, '\\$')}"`, { stdio: ['pipe', 'pipe', 'pipe'] }).toString().trim();
let n = 0; const ok = (x, m) => { if (!x) throw new Error('ASSERT ' + m); n++; console.log('  ✓', m); };
const slug = (s) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const shot = async (p, nombre) => { await p.waitForTimeout(400); await p.screenshot({ path: OUT + 'cat9n3-' + nombre, fullPage: true }); };
const CAT = 'NEG-EDU', FIE = 'NEG-FIESTA', MOS = 'e:bautizo', ADM = '5705550199';
const TEL = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'es-US' }, ESC = { viewport: { width: 1360, height: 900 }, locale: 'es-US' };
const lit = (s) => s.replace(/'/g, "''");

(async () => {
  const antes = { [CAT]: sql(`select coalesce(page_admin, '{}'::jsonb)::text from categories where id = '${CAT}'`), [FIE]: sql(`select coalesce(page_admin, '{}'::jsonb)::text from categories where id = '${FIE}'`) };
  // 1 · Lo que el equipo dejó guardado con el Catálogo de antes (direcciones de nuestro almacén, como las escribía la base).
  const HERO = '/medios/n/9e0c5a11-0c1a-4b6e-9d2f-3a5b7c9e1f20.jpg', TILE = '/medios/n/4f2d8b33-7a1e-4c5d-8e9f-0a1b2c3d4e5f.jpg';
  sql(`update categories set page_admin = '{"hero":"${HERO}"}'::jsonb where id = '${CAT}'`);
  sql(`update categories set page_admin = '{"tiles":{"${MOS}":"${TILE}"}}'::jsonb where id = '${FIE}'`);
  const guardado = () => [sql(`select page_admin::text from categories where id = '${CAT}'`), sql(`select page_admin::text from categories where id = '${FIE}'`)].join(' | ');
  const G0 = guardado();
  ok(G0.includes(HERO) && G0.includes(TILE), 'precondición: una portada y un mosaico del equipo guardados en page_admin');
  const SLUG = slug(sql(`select short->>'es' from categories where id = '${CAT}'`)), SLUGF = slug(sql(`select short->>'es' from categories where id = '${FIE}'`));
  const b = await chromium.launch(); const err = [], abiertas = [];
  const mk = async (o, tel) => { const cx = await b.newContext(o); abiertas.push(cx); await medios(cx); const p = await cx.newPage(); p.on('pageerror', (e) => err.push(e.message)); p.on('console', (x) => { if (x.type() === 'error' && !/Failed to load|404|pexels|ERR_|status of 40/.test(x.text())) err.push('console: ' + x.text()); }); if (tel) await entrarComo(p, tel); return p; };
  try {
    const a = await mk(ESC, ADM), am = await mk(TEL, ADM), v = await mk(TEL, null), ve = await mk(ESC, null);

    console.log('2 · El Super Admin ya no ofrece la portada ni los mosaicos');
    for (const [p, quien] of [[a, '1360'], [am, '390']]) for (const c of [CAT, FIE]) {
      await p.goto(B + '/admin/catalogo?c=' + c); await p.getByText('ACTIVA POR CIUDAD', { exact: true }).first().waitFor();
      const txt = (await p.locator('body').innerText()).toUpperCase();
      ok(!txt.includes('PORTADA DE LA PÁGINA') && !txt.includes('MOSAICOS DE LA PÁGINA'), `${c} (${quien}): sin «Portada de la página» ni «Mosaicos de la página»`);
      ok(await p.locator('input[type="file"][aria-label="Elegir la foto de portada"], input[type="file"][aria-label="Elegir la foto del mosaico"]').count() === 0, `${c} (${quien}): sin el selector de foto de la portada ni el de los mosaicos`);
      ok(await p.getByText(/^(Cambiar foto|Poner de portada|Volver a la de fábrica|Poner en el mosaico|Volver a la original)$/).count() === 0, `${c} (${quien}): sin «Cambiar foto», «Poner de portada», «Volver a la de fábrica» ni los botones de los mosaicos`);
      ok(await p.getByText('Ver la página de la categoría', { exact: true }).count() === 1, `${c} (${quien}): queda «Ver la página de la categoría»`);
    }
    await shot(a, 'admin-1360.png'); await shot(am, 'admin-390.png');

    console.log('3 · Lo guardado se guarda');
    ok(guardado() === G0, 'page_admin de las dos categorías sigue igual después de abrir el Catálogo (nada se borra)');

    console.log('4 · La página pública no pinta esas fotos');
    for (const [p, quien] of [[v, '390'], [ve, '1360']]) for (const s of [SLUG, SLUGF]) {
      const r = await p.goto(B + '/c/' + s); await p.locator('[data-resultados]').first().waitFor();
      ok(r.status() === 200 && await p.locator('h1').count() === 1, `/c/${s} (${quien}): la página sirve`);
      const html = await p.content();
      ok(!html.includes(HERO.slice(0, 40)) && !html.includes(TILE.slice(0, 40)), `/c/${s} (${quien}): no pinta la portada ni el mosaico guardados`);
    }
    await ve.goto(B + '/c/comida?tab=pais'); await ve.locator('[data-tl="FilaIconos"]').first().waitFor();
    ok(await ve.locator('[data-tl="FilaIconos"] img[src*="/assets/flags/"], [data-tl="FilaIconos"] img[srcset*="flags"]').count() > 0, 'Comida › «Por país» sigue con sus banderas (salen de categories.page)');
    await shot(ve, 'comida-pais-1360.png');

    console.log('5 · La base solo deja fotos de nuestro almacén');
    let fallo = '';
    try { sql(`update categories set page_admin = '{"hero":"https://ejemplo.com/a.jpg"}'::jsonb where id = '${CAT}'`); } catch (e) { fallo = String(e.stderr ?? e); }
    ok(/categories_page_admin_portada_propia/.test(fallo), 'una dirección de afuera en la portada la rechaza la base');
    fallo = '';
    try { sql(`update categories set page_admin = '{"title":{"es":"x"}}'::jsonb where id = '${CAT}'`); } catch (e) { fallo = String(e.stderr ?? e); }
    ok(/categories_page_admin_portada_propia/.test(fallo), 'page_admin no admite otra clave que «hero» y «tiles»');
    fallo = '';
    try { sql(`update categories set page_admin = '{"tiles":{"${MOS}":"https://ejemplo.com/a.jpg"}}'::jsonb where id = '${FIE}'`); } catch (e) { fallo = String(e.stderr ?? e); }
    ok(/categories_page_admin_portada_propia/.test(fallo), 'una dirección de afuera en un mosaico la rechaza la base');
    ok(guardado() === G0, 'y lo guardado no cambió');

    ok(err.length === 0, 'sin errores de página ni de consola' + (err.length ? ': ' + err.slice(0, 3).join(' | ') : ''));
    console.log(`\n${n} comprobaciones en verde`);
  } finally {
    sql(`update categories set page_admin = '${lit(antes[CAT])}'::jsonb where id = '${CAT}'`);
    sql(`update categories set page_admin = '${lit(antes[FIE])}'::jsonb where id = '${FIE}'`);
    for (const c of abiertas) await c.close().catch(() => {});
    await b.close().catch(() => {});
  }
})().catch((e) => { console.error('✗', e.message); process.exit(1); });
