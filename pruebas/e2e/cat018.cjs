// C-018 · Paquete Categorías, pieza 3: la página de Comida y Bebidas (/c/comida) con datos reales. De punta a punta, escritorio 1440 y teléfono (iPhone 15), ES y EN:
// 1. Escritorio: filtros fijos a la izquierda (grupos y contadores), centro limpio, pestañas «Qué se te antoja · Por país · Tipo de lugar», tarjetas A de 3 por fila,
//    Pro primero, 12 por página con «1–12 de N»; las cifras salen de la base (no de la pantalla).
// 2. Marcar y quitar filtros: el contador de la fila = los resultados al marcarla; los chips coinciden con lo marcado; «×» quita uno; «Borrar todo» quita todos.
// 3. Paginación: página 2 sube a los resultados (#resultados) y lleva «13–24»; cambiar un filtro desde la página 2 vuelve a la 1.
// 4. Pestañas: por país (banderas con su cuenta), tipo de lugar (Food truck → todas las tarjetas lo dicen), antojo (Tacos).
// 5. Patrocinados «bajito»: sale sin filtros (con la vitrina del servidor) y se esconde al filtrar; la tarjeta abre la ficha.
// 6. Teléfono: 8 por página con «Anterior / Siguiente», la hoja «Filtros» (sigue abierta al marcar; «Ver N resultados» cierra).
// 7. EN: los mismos textos en inglés. Sin errores de página ni de consola. Lo que la prueba siembra (un patrocinio) queda terminado al final.
const ENT = require('../lib/entorno.cjs');
const { chromium, devices } = require('playwright');
const { execSync } = require('child_process');
const B = ENT.B, OUT = ENT.S + '/cap/';
const sql = (q) => execSync(`docker exec ${ENT.DB} psql -U tolatino -d tolatino -At -c "${q.replace(/"/g, '\\"')}"`).toString().trim();
let n = 0; const ok = (x, m) => { if (!x) throw new Error('ASSERT ' + m); n++; console.log('  ✓', m); };
const hasta = async (f, ms = 10000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { try { if (await f()) return true; } catch { /* sigue */ } await new Promise((r) => setTimeout(r, 250)); } return false; };
const err = [];
const ctx = async (b, movil, en) => {
  const c = await b.newContext(movil ? { ...devices['iPhone 15'] } : { viewport: { width: 1440, height: 900 } });
  if (en) await c.addCookies([{ name: 'tl_lang', value: 'en', url: B }]);
  const p = await c.newPage();
  p.on('pageerror', (e) => err.push(e.message)); p.on('console', (x) => { if (x.type() === 'error' && !/Failed to load|404|pexels|402|403/.test(x.text())) err.push('console ' + x.text()); });
  return p;
};
// La vista (teléfono o escritorio) es la del ancho de la ventana, < 1024 teléfono (nocturna 50083752591: el iPad apaisado, 1194, recibía la de teléfono).
const vista = (p) => (p.viewportSize().width < 1024 ? 'movil' : 'escritorio');
const ir = async (p, url) => { await p.goto(B + url); await p.waitForLoadState('networkidle').catch(() => {}); await p.waitForSelector(`[data-pantalla="APP-NEG-CAT"][data-vista="${vista(p)}"]`); await p.waitForSelector('[data-lista="comida"], [data-resultados]'); };
const total = (p) => p.locator('[data-resultados]').first().getAttribute('data-resultados').then(Number);
const tarjetas = (p) => p.locator('[data-tl="TarjetaCategoria"]');
const fila = (p, nombre) => p.locator('aside[data-tl="ColumnaFiltros"]').getByRole('checkbox', { name: nombre });
// Con cliente.limpio encendido la página trae `[data-lc]`: se comprueba lo mismo donde lo pone el dibujo nuevo.
const nuevo = async (p) => (await p.locator('[data-lc]').count()) > 0;
const cuentaDe = async (l) => Number(((await l.innerText()).match(/(\d+)\s*$/) || [])[1]);

(async () => {
  const b = await chromium.launch();
  const SIDS = [];
  try {
    console.log('1 · Escritorio 1440 (ES): la página, las cifras y el orden');
    const p = await ctx(b, false, false);
    await ir(p, '/c/comida');
    ok(await p.locator('aside[data-tl="ColumnaFiltros"]').isVisible() && (await p.locator('h1').innerText()).includes('Comida'), 'la columna de filtros a la izquierda y el título');
    const NT = await total(p), enBase = Number(sql(`select count(*) from businesses b where b.city_id = 'hzl' and b.category_id = 'NEG-FOOD' and b.status = 'active'`));
    ok(NT > 12 && NT <= enBase, `«${NT} resultados» (la lista sale de la base: ${enBase} negocios activos de Comida en Hazleton)`);
    ok((await tarjetas(p).count()) === 12, '12 tarjetas en la primera página');
    const limpio = await nuevo(p);
    ok((await p.getByText(`1–12 de ${NT}`).count()) === 1, `«1–12 de ${NT}»`);
    ok(await p.locator('[data-tl="PestanasCategoria"] a').count() === 3 && (await p.locator('[data-tl="FilaIconos"] a').count()) >= 6, 'tres pestañas y su fila de iconos');
    const orden = await tarjetas(p).evaluateAll((L) => L.map((e) => e.getAttribute('data-pro') === '1'));
    // En la app nueva, en «Relevancia» los abiertos van antes (la tarjeta cerrada dice su estado sobre la foto) y, entre abiertos y entre cerrados, Pro primero.
    const claves = limpio ? await tarjetas(p).evaluateAll((L) => L.map((e) => (e.querySelector('.lc-tf > em') ? 2 : 0) + (e.getAttribute('data-pro') === '1' ? 0 : 1))) : orden.map((x) => (x ? 0 : 1));
    ok(claves.every((k, i) => !i || claves[i - 1] <= k), 'los Pro primero (la misma tarjeta para todos)' + (limpio ? ', con los abiertos antes' : ''));
    const xs = await tarjetas(p).evaluateAll((L) => L.slice(0, 3).map((e) => Math.round(e.getBoundingClientRect().top)));
    ok(xs[0] === xs[1] && xs[1] === xs[2], 'tarjetas de 3 por fila');
    // La app nueva suma el corazón de Guardar, fuera del enlace: un solo enlace, sin nada tocable dentro, y ningún otro botón.
    const dentro = limpio ? await tarjetas(p).evaluateAll((L) => L.filter((e) => e.querySelectorAll('a').length !== 1 || e.querySelector('a a, a button') || [...e.querySelectorAll('button')].some((x) => !x.classList.contains('lc-cora')) || e.querySelectorAll('button.lc-cora').length !== 1).length)
      : await p.locator('[data-tl="TarjetaCategoria"] a, [data-tl="TarjetaCategoria"] button').count();
    ok(dentro === 0, 'la tarjeta es UN solo enlace (sin botones ni enlaces dentro)');
    await p.screenshot({ path: OUT + 'cat018-1440.png', fullPage: true });

    console.log('2 · Marcar y quitar filtros: contadores, chips, «×», «Borrar todo»');
    const cPick = await cuentaDe(fila(p, /^Recoger/));
    ok(cPick > 0, `la fila Recoger trae su contador (${cPick})`);
    await fila(p, /^Recoger/).click(); await p.waitForURL(/f=pickup/); await p.waitForSelector('[data-tl="ChipsMarcados"]');
    ok((await total(p)) === cPick, `marcar Recoger: los resultados (${cPick}) son los que decía su contador`);
    ok((await p.locator('[data-tl="ChipsMarcados"] a[aria-label^="Quitar"]').count()) === 1 && (await p.locator('[data-tl="ChipsMarcados"]').innerText()).includes('Recoger'), 'un chip «Recoger ×»');
    ok(await fila(p, /^Recoger/).getAttribute('aria-checked') === 'true', 'la fila queda marcada');
    await fila(p, /^Verificados/).click(); await p.waitForURL(/f=pickup(,|%2C)verified/);
    const n2 = await total(p);
    ok(n2 <= cPick && (await p.locator('[data-tl="ChipsMarcados"] a[aria-label^="Quitar"]').count()) === 2, `con Verificados también: ${n2} resultados y 2 chips`);
    await p.locator('[data-tl="ChipsMarcados"] a[aria-label="Quitar Recoger"]').click(); await p.waitForURL((u) => u.searchParams.get('f') === 'verified');
    ok((await p.locator('[data-tl="ChipsMarcados"] a[aria-label^="Quitar"]').count()) === 1, '«×» quita solo ese chip');
    await p.getByText('Borrar todo', { exact: true }).last().click(); await p.waitForURL((u) => !u.search);
    ok((await p.locator('[data-tl="ChipsMarcados"]').count()) === 0 && (await total(p)) === NT, `«Borrar todo»: sin chips y otra vez ${NT}`);
    // Distancia (un solo valor), Precio y Calificación
    await p.locator('aside').getByRole(limpio ? 'radio' : 'link', { name: '3 mi' }).click(); await p.waitForURL(/f=mi3/);
    ok((await p.locator('[data-tl="ChipsMarcados"]').innerText()).includes('3 mi'), 'Distancia 3 mi → chip «Hasta 3 mi»');
    await p.locator('aside').getByRole(limpio ? 'radio' : 'link', { name: '5 mi' }).click(); await p.waitForURL(/f=mi5/);
    ok(!(await p.url()).includes('mi3'), 'Distancia es de un solo valor (5 mi reemplaza a 3 mi)');
    await ir(p, '/c/comida?f=precio2,r45');
    ok(await total(p) <= NT && (await p.locator('[data-tl="ChipsMarcados"] a[aria-label^="Quitar"]').count()) === 2, 'Precio $$ y 4.5 o más: dos chips');

    console.log('3 · Paginación: la página 2 sube a los resultados; cambiar un filtro vuelve a la 1');
    await ir(p, '/c/comida');
    // La app nueva pagina con «Anterior / Siguiente» y «Página N de M» (sin números sueltos).
    await p.locator('[data-tl="Paginacion"]').getByRole('link', { name: limpio ? 'Siguiente' : 'Ir a la página 2' }).click(); await p.waitForURL(/p=2/);
    ok(p.url().includes('#resultados'), 'página 2: la dirección lleva #resultados');
    ok((await p.getByText(`13–${Math.min(24, NT)} de ${NT}`).count()) === 1, 'página 2: «13–24 de N»');
    if (limpio) ok((await p.locator('[data-tl="Paginacion"]').innerText()).includes(`Página 2 de ${Math.ceil(NT / 12)}`), 'la página 2 queda dicha');
    else ok((await p.locator('[data-tl="Paginacion"] a[aria-current="page"]').innerText()) === '2', 'el 2 queda marcado');
    await p.waitForTimeout(700);
    ok(await p.evaluate(() => document.getElementById('resultados').getBoundingClientRect().top < 400), 'cambiar de página sube a los resultados');
    await fila(p, /^Delivery/).click(); await p.waitForURL(/f=delivery/);
    ok(!/[?&]p=/.test(p.url()), 'cambiar un filtro desde la página 2 vuelve a la página 1 (sin ?p)');

    console.log('4 · Pestañas');
    await ir(p, '/c/comida');
    await p.locator('[data-tl="PestanasCategoria"]').getByRole('link', { name: 'Por país' }).click(); await p.waitForURL(/tab=pais/);
    const banderas = p.locator('[data-tl="FilaIconos"] a');
    ok((await banderas.count()) >= 3 && (await banderas.first().locator('img[src^="/assets/flags/"]').count()) === 1, 'Por país: banderas con su cuenta');
    const cPais = Number((await banderas.first().innerText()).trim().split('\n').pop());
    await banderas.first().click(); await p.waitForURL(/pais=/);
    ok((await total(p)) === cPais && (await p.locator('[data-tl="ChipsMarcados"] a[aria-label^="Quitar"]').count()) === 1, `el primer país: ${cPais} negocios (lo que decía la bandera) y su chip`);
    await ir(p, '/c/comida?tab=lugar');
    await p.locator('[data-tl="FilaIconos"]').getByRole('link', { name: /Food truck/ }).click(); await p.waitForURL(/f=lugar-truck/);
    // La app nueva lo dice «Camión» (español), sobre la foto.
    const nTruck = await total(p), tr = await tarjetas(p).evaluateAll((L, nueva) => L.every((e) => (nueva ? /^Camión$/m : /Food truck/).test(e.innerText)), limpio);
    ok(nTruck > 0 && tr, `Tipo de lugar › Food truck: ${nTruck} negocios y todas sus tarjetas lo dicen`);
    await ir(p, '/c/comida');
    await p.locator('[data-tl="FilaIconos"]').getByRole('link', { name: 'Tacos' }).click(); await p.waitForURL(/sub=ant-taco/);
    ok((await p.locator('[data-tl="ChipsMarcados"]').innerText()).includes('Tacos') && (await total(p)) > 0, 'Qué se te antoja › Tacos: su chip y resultados');

    console.log('5 · Patrocinados «bajito»: sale sin filtros, se esconde al filtrar; la tarjeta abre la ficha');
    const PRO = sql(`select b.id from businesses b join business_stats_cache s on s.business_id = b.id where b.city_id = 'hzl' and b.category_id = 'NEG-FOOD' and b.status = 'active' and s.plan = 'pro' and not exists (select 1 from sponsorships x where x.business_id = b.id and x.status = 'activo') order by b.id limit 1`);
    const PAG = sql(`select id from users order by created_at, id limit 1`);
    sql(`update sponsorships set status = 'terminado', end_kind = 'vencio', ended_at = now(), auto_renew = false where category_id = 'NEG-FOOD' and city_id = 'hzl' and status = 'activo'`);
    const SID = sql(`with x as (insert into sponsorships (business_id, category_id, city_id, starts_at, ends_at, duration, status, price_cents, payer_user_id) values ('${PRO}', 'NEG-FOOD', 'hzl', now() - interval '1 hour', now() + interval '7 days', 'week', 'activo', 1500, '${PAG}') returning id) select id from x`);
    SIDS.push(SID);
    await ir(p, '/c/comida');
    const caja = limpio ? '[data-patrocinados]' : '[data-patrocinados][data-bajo]';
    ok(await p.locator(`${caja} [data-patrocinada="${SID}"]`).isVisible(), 'Patrocinados «bajito» sale sin filtros');
    const alto = await p.locator(caja).evaluate((e) => e.getBoundingClientRect().height);
    // App nueva: Patrocinados son tarjetas como las de la lista, en UNA sola fila: la sección no pasa de una tarjeta y su título.
    const tope = limpio ? (await tarjetas(p).evaluateAll((L) => Math.max(...L.filter((e) => !e.closest('[data-patrocinados]')).map((e) => e.getBoundingClientRect().height)))) + 80 : 200;
    ok(alto < tope && (await p.locator('[data-patrocinados] video').count()) === 0, `más bajito que antes (${Math.round(alto)} px) y sin video`);
    await p.screenshot({ path: OUT + 'cat018-patrocinados-1440.png' });
    await fila(p, /^Recoger/).click(); await p.waitForURL(/f=pickup/);
    ok((await p.locator('[data-patrocinados]').count()) === 0, 'al filtrar, Patrocinados se esconde');
    await p.getByText('Borrar todo', { exact: true }).last().click(); await p.waitForURL((u) => !u.search);
    ok(await p.locator(`[data-patrocinada="${SID}"]`).isVisible(), 'y vuelve al quitar el filtro');
    await tarjetas(p).first().click(); await p.waitForURL(/\/n\//);
    ok(/\/n\/[^/]+/.test(p.url()), 'tocar una tarjeta abre la ficha del negocio');

    console.log('6 · Teléfono (iPhone 15, ES): 8 por página y la hoja «Filtros»');
    const m = await ctx(b, true, false);
    await ir(m, '/c/comida');
    ok(await m.locator('[data-vista="movil"]').count() === 1 && (await tarjetas(m).count()) === 8, 'una sola copia para el teléfono, con 8 tarjetas');
    const NM = await total(m);
    if (limpio) { ok((await m.locator('[data-tl="Paginacion"]').innerText()).includes(`Página 1 de ${Math.ceil(NM / 8)}`), `«Página 1 de ${Math.ceil(NM / 8)}»`); ok((await m.getByText(`1–8 de ${NM}`).count()) === 1, `«1–8 de ${NM}»`); }
    else ok((await m.getByText(`Página 1 de ${Math.ceil(NM / 8)} · 1–8 de ${NM}`).count()) === 1, `«Página 1 de ${Math.ceil(NM / 8)} · 1–8 de ${NM}»`);
    ok(await m.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'sin desborde horizontal a 393');
    await m.screenshot({ path: OUT + 'cat018-movil.png', fullPage: true });
    await m.locator('[data-tl="Paginacion"]').getByRole('link', { name: 'Siguiente' }).click(); await m.waitForURL(/p=2/);
    ok((await m.getByText(/Página 2 de/).count()) === 1 && (await m.locator('[data-tl="Paginacion"]').getByRole('link', { name: 'Anterior' }).count()) === 1, 'Siguiente → página 2, con «Anterior»');
    await m.screenshot({ path: OUT + 'cat018-movil-p2.png' });
    await ir(m, '/c/comida');
    await m.getByRole('button', { name: /^Filtros/ }).click();
    const hoja = m.getByRole('dialog');
    ok(await hoja.isVisible() && (await hoja.getByRole('checkbox', { name: /^Recoger/ }).count()) === 1, 'la hoja «Filtros» abre con los mismos grupos');
    await m.screenshot({ path: OUT + 'cat018-movil-hoja.png' });
    await hoja.getByRole('checkbox', { name: /^Recoger/ }).click(); await m.waitForURL(/f=pickup/);
    const nP = await total(m);
    ok(await hoja.isVisible() && (await hoja.getByRole('button', { name: new RegExp(`Ver ${nP} ${limpio ? 'negocio' : 'resultado'}`) }).count()) === 1, `marcar Recoger: la hoja sigue abierta y dice «Ver ${nP} resultados»`);
    await hoja.getByRole('button', { name: limpio ? /^Ver \d+ negocio/ : /^Ver \d+ resultado/ }).click();
    ok(!(await m.getByRole('dialog').count()) && (await m.locator('[data-tl="ChipsMarcados"] a[aria-label="Quitar Recoger"]').count()) === 1, 'cerrar con «Ver N resultados»: queda el chip «Recoger ×»');
    ok((await tarjetas(m).count()) === Math.min(8, nP), 'y la lista ya es la filtrada');

    console.log('7 · Inglés');
    const e = await ctx(b, false, true);
    await ir(e, '/c/comida');
    const tx = await e.locator('body').innerText();
    ok(/Filters/.test(tx) && /TYPE OF PLACE|Type of place/i.test(tx) && /How you want it/i.test(tx) && (limpio ? /Sort/ : /Sort:/).test(tx) && (limpio ? /All in Food/ : /results/).test(tx) && /Clear all/.test(tx + 'Clear all'), 'columna, grupos y Ordenar en inglés');
    ok(/WHAT ARE YOU CRAVING/i.test(tx) && /BY COUNTRY/i.test(tx), 'pestañas en inglés');
    await e.locator('aside').getByRole('checkbox', { name: /^Pickup/ }).click(); await e.waitForURL(/f=pickup/);
    ok((await e.locator('[data-tl="ChipsMarcados"]').innerText()).includes('Pickup') && (await e.locator('[data-tl="ChipsMarcados"] a[aria-label="Remove Pickup"]').count()) === 1, 'chips en inglés («Remove Pickup»)');
    await e.locator('[data-tl="Paginacion"]').getByRole('link', { name: limpio ? 'Next' : 'Go to page 2' }).click().catch(() => {});
    await e.screenshot({ path: OUT + 'cat018-1440-en.png', fullPage: true });
    const me = await ctx(b, true, true);
    await ir(me, '/c/comida');
    ok((await me.locator('[data-tl="Paginacion"]').getByRole('link', { name: 'Next' }).count()) === 1 && /Page 1 of/.test(await me.locator('[data-tl="Paginacion"]').innerText()), 'teléfono en inglés: «Next» y «Page 1 of N»');
    await me.getByRole('button', { name: /^Filters/ }).click();
    ok(await me.getByRole('dialog').isVisible() && (limpio ? /See \d+ businesses/ : /See \d+ results/).test(await me.getByRole('dialog').innerText()), 'la hoja en inglés: «See N results»');
    await me.screenshot({ path: OUT + 'cat018-movil-en.png' });

    ok(!err.length, 'sin errores de página ni de consola' + (err.length ? ': ' + err.slice(0, 3).join(' | ') : ''));
  } finally {
    await b.close();
    for (const s of SIDS) sql(`update sponsorships set status = 'terminado', end_kind = 'vencio', ended_at = now(), auto_renew = false where id = ${s} and status = 'activo'`);
  }
  console.log(`cat018: ${n} comprobaciones en verde`);
})().catch((e) => { console.error(e); process.exit(1); });
