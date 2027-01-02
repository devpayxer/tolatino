// 30 dic (LV, MF) · La app nueva del cliente (cliente.limpio), sección 1: el marco, Inicio, Negocios, la lista de categoría y el mapa. Buscar y Ciudad van en cliente-limpio-buscar.cjs.
//   1 · Apagado: ninguna pantalla nueva ni su hoja viajan. 2 · Encendido, en 390, 820 y 1440, ES y EN: cada pantalla es la nueva, no se sale de ancho, tiene un solo h1 y ningún botón sin nombre.
//   3 · Negocios: las 17 categorías con cuántos hay, las intenciones y publicar. 4 · Lista: filtrar en la hoja y en la columna, ordenar, quitar, páginas, vacío, buscar aquí, volver.
//   5 · Mapa: elegir un pin, ver y cerrar su tarjeta, acercar, filtrar, lista y mapa en el teléfono, cambiar el radio. 6 · Super Admin: el interruptor sale en Sistema.
// Solo lee lo que hay en la base (cuenta desde ella); el interruptor vuelve a como estaba en finally.
const ENT = require('../lib/entorno.cjs');
const { chromium } = require('playwright');
const { entrarComo } = require('../lib/negocio-nuevo.cjs');
const { hidratado } = require('../lib/hidratado.cjs');
const { execSync } = require('child_process');
const B = ENT.B, sql = (q) => execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -qAt -v ON_ERROR_STOP=1`, { input: q, stdio: ['pipe', 'pipe', 'pipe'] }).toString().trim();
let n = 0; const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); n++; console.log('  ✓', m); };
const PAG = [['/', 'APP-HOME'], ['/negocios', 'APP-NEG-HOME'], ['/c/comida', 'APP-NEG-CAT'], ['/c/hogar', 'APP-NEG-CAT'], ['/mapa?cat=comida&ctx=1', 'APP-NEG-MAPA']];

(async () => {
  const antes = sql(`select enabled from feature_flags where key = 'cliente.limpio'`);
  if (!antes) throw new Error('precondición: falta el interruptor cliente.limpio (migración 1471)');
  const br = await chromium.launch(), err = [];
  const pagina = async (w, lang = 'es') => {
    const c = await br.newContext({ viewport: { width: w, height: w < 700 ? 844 : 900 }, locale: lang + '-US', ...(w < 700 ? { isMobile: true, hasTouch: true } : {}) });
    await c.addCookies([{ name: 'tl_lang', value: lang, url: B }]);
    const p = await c.newPage(); p.on('pageerror', (e) => err.push(`${w} ${p.url()} ${e.message}`)); return p;
  };
  const ve = async (p, ruta) => { await p.goto(B + ruta, { waitUntil: 'load' }); await p.locator('[data-pantalla], [data-screen-label^="APP-NEG-MAPA"]').first().waitFor(); };
  const pone = (v) => sql(`update feature_flags set enabled = ${v} where key = 'cliente.limpio'`);
  try {
    // 1 · Apagado
    pone(false);
    const a = await pagina(390);
    for (const [r] of PAG) { const css = []; const f = async (x) => { if (/\.css/.test(x.url())) css.push(x.text().catch(() => '')); }; a.on('response', f); await ve(a, r); a.off('response', f);
      ok(await a.locator('[data-lc]').count() === 0 && !(await Promise.all(css)).some((t) => /\.lc-(barra|riel|rejl|pag)\b/.test(t)), `apagado: ${r} es la de siempre y no baja la hoja nueva`); }
    // 2 · Encendido
    pone(true);
    await Promise.all([[390, 'es'], [390, 'en'], [820, 'es'], [1440, 'es'], [1440, 'en']].map(async ([w, l]) => {
      const p = await pagina(w, l);
      // 31 dic · El logo es el del sitio, no solo el nombre: el globo cargado y «To’Latino» en Sora, en una línea.
      { await ve(p, '/'); const g = await p.locator('[data-cabecera-nueva] .lc-logo').evaluate(async (e) => { const i = e.querySelector('img'), t = e.querySelector('[data-marca]'); await i?.decode(); return { alto: i?.naturalWidth > 0 && i.getBoundingClientRect().height, texto: t?.textContent, letra: t && getComputedStyle(t).fontFamily, caja: e.getBoundingClientRect().height }; });
        ok(g.alto >= 20 && g.texto === 'To’Latino' && /^Sora/.test(g.letra) && g.caja <= 48, `${w} ${l}: la cabecera lleva el logo del sitio (${JSON.stringify(g)})`); }
      for (const [r, k] of PAG) {
        await ve(p, r); await hidratado(p.locator(`[data-lc][data-pantalla="${k}"] :is(button, a):visible`).first());
        const x = await p.evaluate(() => { const v = (e) => { const c = e.getBoundingClientRect(); return c.width > 0 && c.height > 0 && getComputedStyle(e).visibility !== 'hidden'; }, L = [...document.querySelectorAll('[data-lc] button, [data-lc] a')].filter(v);
          return { d: document.documentElement.scrollWidth - innerWidth, h1: [...document.querySelectorAll('h1')].filter(v).length, mudos: L.filter((e) => !(e.getAttribute('aria-label') || e.textContent || '').trim()).map((e) => e.outerHTML.slice(0, 90)), ll: /\{\w+\}|undefined|NaN/.test(document.body.innerText) }; });
        ok(x.d <= 0 && x.h1 === 1 && !x.mudos.length && !x.ll, `${w} ${l} ${r}: nueva, sin salirse de ancho, un título y todo con nombre (${JSON.stringify(x)})`);
      }
      await p.context().close();
    }));
    // 2b · Sin foto no hay cuadro vacío; el precio de una oferta se ve entero; la última línea lleva uno o dos datos.
    for (const w of [390, 1440]) { const p = await pagina(w); await ve(p, '/'); const r = await p.evaluate(() => { const L = (q) => [...document.querySelectorAll('[data-pantalla="APP-HOME"] ' + q)];
      return { vacias: L('.lc-tf, .lc-afo').filter((e) => !e.querySelector('video, .lc-sinf')).length, cajas: L('.lc-tf, .lc-afo').length, ofertas: L('.lc-tf > i').length,
        cortados: L('.lc-tf > i').filter((b) => { const t = (b.querySelector('[aria-hidden]') ?? b).innerText, c = b.closest('.lc-tarj').getBoundingClientRect(), x = b.getBoundingClientRect(); return /…|\.\.\./.test(t) || !t.trim() || b.scrollWidth > b.clientWidth + 1 || x.right > c.right + 1 || x.left < c.left; }).map((b) => b.innerText) }; });
      ok(r.cajas > 0 && !r.vacias && !r.cortados.length, `${w}: toda caja lleva foto o ilustración y ninguna oferta se corta ni lleva puntos (${JSON.stringify(r)})`); await p.context().close(); }
    // La foto se rompe con una dirección propia que no existe: el corredor contesta él mismo las de internet y cortarlas aquí no llega a ninguna.
    { const p = await pagina(390); await ve(p, '/'); const f = p.locator('.lc-afo img, .lc-tf img').first(); await f.waitFor({ state: 'attached' }); await hidratado(f); // la de un evento o la de un negocio: otras pruebas dejan eventos sin portada delante
      await f.evaluate((i) => { i.removeAttribute('srcset'); i.loading = 'eager'; i.src = '/no-existe-esta-foto.jpg'; });
      await p.waitForFunction(() => getComputedStyle(document.querySelector('.lc-afo img, .lc-tf img')).visibility === 'hidden'); ok(true, 'una foto que no carga se esconde y deja ver la ilustración'); await p.context().close(); }
    // 2c · Super Admin: sin orden guardado enseña el orden que sale en el Inicio (la fila de la ciudad vuelve a como estaba).
    { const fila = sql(`select coalesce(blocks::text, '') from city_home_config where city_id = 'hzl'`); sql(`update city_home_config set blocks = '[]' where city_id = 'hzl'`);
      try { const c = await br.newContext({ viewport: { width: 1360, height: 900 } }), p = await c.newPage(); await entrarComo(p, '5705550199'); await p.goto(B + '/admin/textos/home?c=hzl'); await p.locator('[data-home-ciudad="hzl"]').waitFor();
        const t = await p.locator('body').innerText(), i = t.indexOf('BLOQUES DEL INICIO'), L = ['Categorías', 'Abierto ahora', 'Hoy en el barrio', 'Esta semana', 'El barrio está hablando', 'Publica'].map((x) => t.indexOf(x, i));
        ok(i >= 0 && L.every((x, k) => x > 0 && (!k || x > L[k - 1])), `Super Admin: el orden que enseña es el que sale (${L.join(', ')})`); await c.close();
      } finally { if (fila) sql(`update city_home_config set blocks = '${fila.replace(/'/g, "''")}'::jsonb where city_id = 'hzl'`); } }
    // 3 · Negocios
    const m = await pagina(390), d = await pagina(1440);
    await ve(m, '/negocios'); const cats = m.locator('[data-pantalla="APP-NEG-HOME"] a[href^="/c/"]');
    const hrefs = [...new Set(await cats.evaluateAll((L) => L.map((x) => x.getAttribute('href').split('?')[0])))];
    ok(hrefs.length === 17, `Negocios: las 17 categorías (${hrefs.length})`);
    { const x = m.locator('.lc-catg a').first(); ok(/^\/c\/comida/.test(await x.getAttribute('href')) && await x.locator('b').innerText() === 'Comida', 'Negocios: Comida va primero y con su nombre corto'); }
    ok(await m.locator('[data-pantalla="APP-NEG-HOME"] .lc-catg small').evaluateAll((L) => L.every((e) => e.clientHeight < parseFloat(getComputedStyle(e).fontSize) * 2 && e.scrollWidth <= e.clientWidth + 1)), 'Negocios: cada categoría se describe en una línea que cabe');
    ok(await m.locator('[data-pantalla="APP-NEG-HOME"] a[href*="/publica"], [data-pantalla="APP-NEG-HOME"] button:has-text("Publicar mi negocio")').count() > 0, 'Negocios: publicar gratis está');
    // 4 · Lista
    await ve(m, '/c/comida'); const cuenta = async (p) => +(await p.locator('[data-resultados]').getAttribute('data-resultados')), todos = await cuenta(m);
    ok(todos > 0 && await m.locator('[data-lista] [data-tl="TarjetaCategoria"]').count() > 0, `lista: ${todos} negocios con su tarjeta`);
    ok(await m.locator('[data-lista] [data-tl="TarjetaCategoria"]').evaluateAll((L) => L.every((e) => e.querySelectorAll('a[href^="/n/"]').length === 1)), 'lista: cada tarjeta es un enlace a su página');
    { const ab = await m.locator('[data-lista] .lc-tarj').evaluateAll((L) => L.map((e) => !e.querySelector('.lc-tf > em')));
      ok(ab.length > 1 && ab.every((x, i) => !i || ab[i - 1] || !x), `lista: en Relevancia los abiertos van primero (${ab.filter(Boolean).length} de ${ab.length})`); }
    const bf = m.locator('.lc-chips button').first(); await hidratado(bf); await bf.click();
    const hoja = m.locator('[data-tl="HojaFiltros"]'); await hoja.waitFor(); ok(true, 'lista: «Filtros» abre su hoja en el teléfono');
    ok(await hoja.locator('.lc-b2').innerText() === 'Borrar todo', 'lista: «Borrar todo» está aunque no haya nada marcado');
    { const L = await m.locator('[data-lista] .lc-tb').evaluateAll((T) => T.map((e) => e.lastElementChild.textContent)), R = L.filter((x) => /recoger|pickup/i.test(x)); ok(R.length > 0 && R.every((x) => /^Para recoger, \d+ min$|^Delivery .*, recoger \d+ min$/.test(x)), `lista: recoger se dice de una sola forma (${R.length})`); }
    const op = hoja.locator('a.lc-opp').filter({ has: m.locator('small') }).first(), cuantos = +(await op.locator('small').innerText()); await op.click(); await m.waitForURL(/f=/);
    await m.waitForFunction((q) => +document.querySelector('[data-resultados]').dataset.resultados === q, cuantos); ok(true, `lista: el filtro deja los ${cuantos} que decía`);
    await hoja.locator('button.lc-gde').click(); await hoja.waitFor({ state: 'detached' });
    await m.locator('[data-tl="ChipsMarcados"] a').first().click(); await m.waitForFunction((q) => +document.querySelector('[data-resultados]').dataset.resultados === q, todos); ok(true, 'lista: quitar el filtro marcado los trae todos');
    await ve(d, '/c/comida'); await d.locator('[data-tl="ColumnaFiltros"]').waitFor(); /* un iPad se pinta primero a 820 (lib/ancho.ts) y vuelve a pintarse al medir: se espera su columna */ ok(await d.locator('[data-tl="ColumnaFiltros"]').isVisible(), 'lista: en la computadora los filtros van en su columna');
    const s = d.locator('[data-tl="OrdenarMenu"] select'); await hidratado(s); await s.selectOption('near'); await d.waitForURL(/orden=near/); await d.locator('[data-pro-primero]').waitFor(); ok(true, 'lista: ordenar por cercanía, y dice que los destacados van primero');
    if (await d.locator('[data-tl="Paginacion"]').count()) { await d.locator('[data-tl="Paginacion"]').getByText('Siguiente', { exact: true }).click(); await d.waitForURL(/p=2/); await d.locator('[data-tl="Paginacion"]').getByText(/Página 2 de/).waitFor(); ok(true, 'lista: la página 2 abre'); }
    await ve(d, '/c/comida?f=lugar-cafe,oferta,noche,dieta-sin-gluten'); if (await cuenta(d) === 0) { ok(await d.locator('.lc-nada').isVisible() && await d.locator('.lc-nada a').count() === 2, 'lista: sin resultados lo dice, con borrar todo y recomendar'); }
    await ve(m, '/c/comida'); await m.locator('.lc-bmen input[name=q]').fill('café'); await m.keyboard.press('Enter'); await m.waitForURL(/\/buscar\?cat=comida&q=caf/); ok(true, 'lista: buscar dentro de la categoría');
    // 5 · Mapa
    await ve(m, '/mapa?cat=comida&ctx=1'); const pin = m.locator('.lc-pinb'); await pin.first().waitFor(); ok(await pin.count() > 0, `mapa: ${await pin.count()} pines`);
    const cajaMapa = await m.locator('.lc-mapa').boundingBox(); ok(cajaMapa.height > 500 && cajaMapa.width === await m.evaluate(() => innerWidth), 'mapa: en el teléfono ocupa la pantalla');
    const buen = pin.filter({ hasText: /./ }), ven = await m.evaluate(() => ({ w: innerWidth, h: innerHeight })); let abierto = false; /* lejos de los bordes y de los botones, al ancho que sea (a 390×844: x < 320, y < 640) */ for (let i = 0; i < await buen.count() && !abierto; i++) { const c = await buen.nth(i).boundingBox(); if (c && c.x > 20 && c.x + c.width < ven.w - 70 && c.y > 200 && c.y < ven.h - 204) { await buen.nth(i).click(); abierto = true; } }
    ok(abierto && await m.locator('.lc-mpc').isVisible(), 'mapa: tocar un pin abre su tarjeta');
    { const f = m.locator('.lc-mpc .lc-filn'), id = await f.getAttribute('data-negocio'); await f.click(); await m.waitForURL('**/n/' + id); ok(true, 'mapa: la tarjeta abre el negocio'); await m.goBack(); await pin.first().waitFor(); }
    // El pin que está justo en el centro (otras pruebas dejan negocios ahí) no se mueve al acercar, y así debe ser: se miran todos los demás que siguen a la vista.
    const lugares = () => pin.evaluateAll((L) => L.map((e) => [e.getAttribute('aria-label'), e.style.left + ' ' + e.style.top])), centro = /^calc\(50% \+ 0px\) calc\(50% \+ 0px\)$/, l0 = await lugares(), unico = (n) => l0.filter((x) => x[0] === n).length === 1;
    await m.getByRole('button', { name: 'Acercar' }).click(); await m.waitForTimeout(400);
    { const l1 = await lugares(), siguen = l0.filter(([n, s]) => unico(n) && !centro.test(s) && l1.some((x) => x[0] === n)), quietos = siguen.filter(([n, s]) => l1.some((x) => x[0] === n && x[1] === s)); ok(siguen.length > 0 && !quietos.length, `mapa: acercar mueve los pines (${siguen.length}${quietos.length ? `, quietos: ${quietos.map((x) => x[0])}` : ''})`); } await m.getByRole('button', { name: 'Volver a mi punto' }).click();
    await m.getByRole('button', { name: 'Abierto ahora', exact: true }).click(); await m.waitForURL(/m=|abierto|open/); ok(true, `mapa: filtra (${m.url().split('?')[1]})`);
    // El mapa de una categoría se abre dentro de su lista, con los filtros puestos, y «Volver» sale de la categoría.
    for (const p of [m, d]) {
      const movil = p === m; await ve(p, '/negocios'); await p.locator('.lc-catg a[href="/c/comida"]').click(); await p.waitForURL('**/c/comida'); const abre = p.locator('[data-abre-mapa]:visible'); await hidratado(abre); await abre.click(); await p.waitForURL('**/c/comida?ver=mapa'); await p.locator('.lc-mapw .lc-pinb').first().waitFor();
      const c = await p.locator('.lc-mapw').boundingBox(); ok(movil ? c.width === await p.evaluate(() => innerWidth) && !(await p.locator('.lc-rejl').isVisible()) : await p.locator('.lc-rejl .lc-tarj').first().isVisible() && await p.locator('.lc-filc').isVisible(), `lista ${movil ? 390 : 1440}: el mapa se abre ahí mismo${movil ? '' : ', junto a los filtros y las tarjetas'}`);
      ok(await p.locator('.lc-mapw .lc-pinb:not([data-on]) > span').evaluateAll((L) => L.length > 0 && L.every((e) => getComputedStyle(e).color === (e.parentElement.dataset.ce === undefined ? 'rgb(21, 23, 26)' : 'rgb(94, 100, 107)'))), 'las notas del mapa: negro si está abierto, gris si está cerrado, ninguna en morado');
      if (movil) ok(!(await p.locator('.lc-acr').isVisible()), 'nada se monta sobre el mapa');
      const n0 = await p.locator('.lc-mapw .lc-pinb').count(); await p.locator('.lc-chips a', { hasText: 'Delivery' }).click(); await p.waitForURL((u) => /f=delivery/.test(u.search) && /ver=mapa/.test(u.search)); await p.waitForFunction((x) => document.querySelectorAll('.lc-mapw .lc-pinb').length < x, n0); ok(true, 'filtrar no cierra el mapa y cambia los pines');
      await p.locator('[data-abre-mapa]:visible').click(); await p.waitForURL('**/c/comida?f=delivery'); await p.locator('.lc-mapw').waitFor({ state: 'detached' }); ok(await p.locator('.lc-rejl .lc-tarj').first().isVisible(), '«Lista» vuelve a la lista con el filtro');
    }
    await ve(m, '/mapa'); await m.locator('.lc-flot').click(); ok(await m.locator('.lc-filn').first().isVisible() && !(await m.locator('.lc-mapa').isVisible()), 'mapa de toda la ciudad: «Lista» cambia a la lista'); await m.locator('.lc-flot').click(); ok(await m.locator('.lc-mapa').isVisible(), 'mapa: y «Mapa» vuelve');
    // 5b · Cómo se navega (el modelo aprobado): entrar, volver a donde estabas, del filtro al mapa y otra vez a la lista con el filtro, y las hojas de idioma y de la cuenta.
    await m.addInitScript(() => { const o = Element.prototype.animate; window.__pasos = []; Element.prototype.animate = function (k, x) { window.__pasos.push(String(k?.[0]?.transform)); return o.call(this, k, x); }; });
    await ve(m, '/'); await hidratado(m.locator('.lc-nav button').first()); const pasos = () => m.evaluate(() => window.__pasos.join(' '));
    await m.locator('.lc-nav button').nth(1).click(); await m.waitForURL('**/negocios'); await m.locator('.lc-catg a').first().waitFor(); ok(await pasos() === '', 'navegar: la barra cambia de sección sin deslizar');
    await m.evaluate(() => scrollTo(0, 500)); await m.waitForFunction(() => scrollY === 500); await m.locator('.lc-catg a').nth(8).click(); await m.waitForURL('**/c/**'); await m.locator('.lc-ata h1').waitFor();
    await m.waitForFunction(() => window.__pasos.length === 1); ok(await pasos() === 'translateX(26px)', 'navegar: la categoría entra desde la derecha'); await m.locator('.lc-ata .lc-red').first().click(); await m.waitForURL('**/negocios');
    await m.waitForFunction(() => scrollY === 500 && window.__pasos.length === 2); ok(/-26px\)$/.test(await pasos()), 'navegar: «Volver» regresa por la izquierda y a donde estabas');
    await ve(m, '/'); await hidratado(m.locator('.lc-idi')); await m.locator('.lc-idi').click(); await m.locator('[data-hoja="idioma"] button[lang="en"]').click(); await m.locator('.lc-idi', { hasText: 'EN' }).waitFor(); ok(true, 'navegar: el idioma se elige en su hoja');
    { const c = await br.newContext({ viewport: { width: 390, height: 844 } }), p = await c.newPage(); await entrarComo(p, '5705550199'); await ve(p, '/'); await hidratado(p.locator('.lc-inic')); await p.locator('.lc-inic').click(); const h = p.locator('[data-hoja="menu"]'); await h.waitFor();
      ok(await h.locator('.lc-fila').count() >= 9, `la cuenta abre su hoja (${await h.locator('.lc-fila').count()} filas)`); await h.locator('.lc-salir').click(); await p.getByText('¿Cerrar sesión?').waitFor(); ok(true, 'cerrar sesión pregunta antes'); await p.locator('.lc-hoja .lc-b2').click(); await h.locator('.lc-fila', { hasText: 'Guardados' }).click(); await p.waitForURL('**/cuenta/guardados'); ok(true, 'la hoja de la cuenta lleva a Guardados'); await c.close(); }
    { const n0 = await d.goto(B + '/').then(() => d.locator('[data-bloque="mini-mapa"] .lc-pin').count()); if (n0) { const q = d.locator('[data-bloque="mini-mapa"] .lc-pin').first(); await hidratado(q); await q.click(); await d.waitForURL('**/n/**'); ok(true, `Cerca de ti: ${n0} pines que abren su negocio`); } }
    await ve(d, '/mapa'); await d.locator('.lc-pinb').first().waitFor(); ok(await d.locator('.lc-mapa').isVisible() && await d.locator('.lc-filn').first().isVisible(), 'mapa: en la computadora van juntos la lista y el mapa');
    await d.locator('[data-radio]').click(); await d.getByRole('dialog').first().waitFor(); ok(true, 'mapa: cambiar el radio abre el selector de ciudad');
    ok(!err.length, `sin errores en las páginas (${err.slice(0, 3).join(' | ') || 'ninguno'})`);
  } finally { pone(antes === 't'); await br.close(); }
  console.log(`${n} comprobaciones`);
})().catch((e) => { console.error('FALLO', e.message); process.exit(1); });
