// 30 dic (LV, MF) · La app nueva del cliente (cliente.limpio): Buscar, el selector de ciudad y la ciudad que todavía no abre.
//   1 · Apagado, Buscar es la de siempre. 2 · Buscar: explorar, sugerencias al escribir, resultados, quitar lo entendido, pestañas, orden, recientes y sin resultados.
//   3 · En la computadora el buscador de la cabecera abre la página. 4 · Ciudad: buscar un lugar, barrio, distancia con su conteo, guardar y pedir una ciudad.
//   5 · En la lista de categoría la hoja de ciudad conserva su forma (las dos hojas de estilo a la vez). 6 · Pronto. El interruptor vuelve a como estaba en finally.
const ENT = require('../lib/entorno.cjs');
const { chromium } = require('playwright');
const { hidratado } = require('../lib/hidratado.cjs');
const { execSync } = require('child_process');
const B = ENT.B, sql = (q) => execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -qAt -v ON_ERROR_STOP=1`, { input: q, stdio: ['pipe', 'pipe', 'pipe'] }).toString().trim();
let n = 0; const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); n++; console.log('  ✓', m); };

(async () => {
  const antes = sql(`select enabled from feature_flags where key = 'cliente.limpio'`), pronto = sql(`select id || '|' || name from cities where status = 'soon' order by id limit 1`).split('|');
  if (!antes || !pronto[1]) throw new Error('precondición: falta el interruptor cliente.limpio (migración 1471) o una ciudad por abrir');
  // «Abierto ahora» no puede depender de la hora en que corre: de noche cierran todas. Una barbería abre 24 horas mientras dura la prueba, y vuelve a su horario al final.
  const BARB = 'barberia-el-primo', horas = sql(`select coalesce(jsonb_agg(to_jsonb(h)), '[]')::text from business_hours h where business_id = '${BARB}'`);
  if (horas === '[]') throw new Error(`precondición: ${BARB} sin horario en la semilla`);
  const br = await chromium.launch(), err = [];
  const pagina = async (w, lang = 'es') => { const c = await br.newContext({ viewport: { width: w, height: w < 700 ? 844 : 900 }, locale: lang + '-US', ...(w < 700 ? { isMobile: true, hasTouch: true } : {}) }); await c.addCookies([{ name: 'tl_lang', value: lang, url: B }]); const p = await c.newPage(); p.on('pageerror', (e) => err.push(`${w} ${p.url()} ${e.message}`)); return p; };
  const ve = async (p, ruta) => { await p.goto(B + ruta, { waitUntil: 'load' }); await hidratado(p.locator('[data-lc] button:visible').first()); };
  const sale = (p) => p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  const pone = (v) => sql(`update feature_flags set enabled = ${v} where key = 'cliente.limpio'`);
  try {
    pone(false); const a = await pagina(390); await a.goto(B + '/buscar'); await a.locator('input').first().waitFor(); ok(await a.locator('[data-lc]').count() === 0, 'apagado: Buscar es la de siempre'); await a.context().close();
    pone(true);
    // 2 · Buscar
    sql(`update business_hours set open = true, ranges = '[["00:00", "00:00"]]' where business_id = '${BARB}' and module = ''`);
    const m = await pagina(390), caja = m.locator('.lc-bq-caja input');
    await ve(m, '/buscar'); ok(await m.locator('.lc-bq a[href^="/c/"], .lc-bq .lc-cats button, .lc-bq .lc-cats a').count() === 8 && await m.locator('.lc-bq a[href="/negocios"]').count() === 1 && await sale(m) <= 0, 'Buscar vacío: siete categorías y «Todas», sin salirse de ancho');
    await caja.fill('barber'); await m.locator('.lc-bq-sug button, .lc-bq-sug a').first().waitFor(); ok(true, 'Buscar: sugiere al escribir');
    await caja.fill('barbería abierta ahora'); await caja.press('Enter'); await m.waitForURL(/q=barber/); await m.locator('.lc-bq-ente').waitFor(); await m.locator('.lc-bq-tarjs .lc-filn').first().waitFor();
    ok(/abierto ahora/i.test(await m.locator('.lc-bq-ente').innerText()) && await m.locator('.lc-bq-tarjs .lc-filn').count() > 0, 'Buscar: dice lo que entendió y trae negocios'); ok(await m.locator('.lc-bq-tarjs .lc-filn .lc-cer').count() === 0, 'Buscar: «abierto ahora» no trae ninguno cerrado');
    ok(await m.locator('.lc-bq-tabs button, .lc-bq-tabs a').count() >= 2 && await sale(m) <= 0, 'Buscar: pestañas con sus números');
    ok(await m.locator('.lc-bq-filtros').count() === 0, 'Buscar: en «Todo» no hay filtros'); await m.locator('.lc-bq-tabs button').nth(1).click(); await m.waitForURL(/tab=biz/); await m.locator('.lc-bq-filtros button').first().click(); await m.locator('.lc-hoja').waitFor(); ok(await m.locator('.lc-bq-radio').count() >= 3, 'Buscar: el orden se elige en su hoja'); await m.keyboard.press('Escape'); await m.locator('.lc-hoja').waitFor({ state: 'detached' });
    await m.locator('.lc-bq-ente').getByRole('button', { name: /abierto ahora/i }).click(); await m.waitForFunction(() => !/abierto ahora/i.test(document.querySelector('.lc-bq-ente')?.textContent ?? '')); ok(true, 'Buscar: lo entendido se quita de un toque');
    await ve(m, '/buscar'); ok(/barber/i.test(await m.locator('.lc-bq').innerText()) && await m.getByRole('button', { name: 'Borrar', exact: true }).count() > 0, 'Buscar: guarda lo último que buscaste, y se borra');
    await ve(m, '/buscar?q=zzqxv'); ok(await m.locator('.lc-bq').getByText(/zzqxv/).count() > 0 && await m.locator('.lc-bq-tarjs .lc-filn').count() === 0, 'Buscar: sin resultados lo dice y ofrece salidas');
    const e = await pagina(1440, 'en'); await ve(e, '/buscar?q=tacos'); ok(/Businesses/.test(await e.locator('.lc-bq').innerText()) && !/Negocios|Entendimos/.test(await e.locator('.lc-bq').innerText()) && await sale(e) <= 0, 'Buscar en inglés y en computadora');
    // 3 · Computadora: el buscador de la cabecera
    const d = await pagina(1440); await ve(d, '/negocios'); const bu = d.locator('[data-abre-buscar]'); await hidratado(bu); await bu.click(); await d.waitForURL('**/buscar'); await d.locator('.lc-bq-caja input').waitFor(); ok(true, 'computadora: el buscador de arriba abre la página de Buscar');
    { // 3a · El teclado en las sugerencias: el foco se queda en la caja y la caja dice cuál está elegida
      const c = d.locator('.lc-bq-caja input'), op = d.locator('[role=listbox] [role=option]'), sel = d.locator('[role=option][aria-selected=true]');
      const elegida = () => c.evaluate((e) => { const x = document.getElementById(e.getAttribute('aria-activedescendant') ?? ''); return x && x.getAttribute('aria-selected') === 'true' ? [...document.querySelectorAll('[role=option]')].indexOf(x) : -1; });
      ok(await c.getAttribute('role') === 'combobox' && await c.getAttribute('aria-expanded') === 'false', 'teclado: la caja es un cuadro con lista, cerrada');
      await c.fill('mofongo'); await op.nth(1).waitFor(); const total = await op.count();
      ok(await c.getAttribute('aria-expanded') === 'true' && await c.evaluate((e) => document.getElementById(e.getAttribute('aria-controls'))?.getAttribute('role')) === 'listbox' && await elegida() === -1, `teclado: abierta, con ${total} opciones y ninguna elegida`);
      await c.press('ArrowDown'); await sel.waitFor(); ok(await elegida() === 0, 'teclado: la primera flecha elige «Buscar …»');
      await c.press('ArrowDown'); await d.waitForTimeout(100); ok(await elegida() === 1 && await sel.count() === 1 && await c.evaluate((e) => e === document.activeElement), 'teclado: la segunda, la primera sugerencia; el foco sigue en la caja');
      for (let i = 0; i < total + 2; i++) await c.press('ArrowDown'); await d.waitForTimeout(100); ok(await elegida() === total - 1, 'teclado: abajo del todo se queda en la última');
      ok(await sel.evaluate((e) => { const x = e.getBoundingClientRect(); return x.top >= 0 && x.bottom <= innerHeight; }), 'teclado: la elegida se ve');
      for (let i = 0; i < total + 2; i++) await c.press('ArrowUp'); await d.waitForTimeout(100); ok(await elegida() === 0, 'teclado: arriba del todo, «Buscar …»');
      await c.press('Escape'); await op.first().waitFor({ state: 'detached' }); ok(await c.inputValue() === '' && await c.getAttribute('aria-expanded') === 'false', 'teclado: Escape cierra y quita lo escrito');
      await d.waitForTimeout(300); await c.click(); await c.fill('mofongo'); await op.nth(1).waitFor(); await c.press('ArrowDown'); await c.press('Enter'); await d.waitForURL(/\/buscar\?q=mofongo/); ok(true, 'teclado: Enter en «Buscar …» busca lo escrito');
      await ve(d, '/buscar'); await c.click(); await c.fill('mofongo'); await op.nth(1).waitFor(); await c.press('ArrowDown'); await c.press('ArrowDown'); await sel.waitFor(); await c.press('Enter'); await d.waitForURL(/\/n\//); ok(true, 'teclado: Enter en una sugerencia la abre');
    }
    // 3b · Los accesos de Negocios traen negocios (abrían Buscar vacío)
    for (const [l, k] of [['Verificados', 'ver'], ['Con cita en línea', 'cita'], ['Va a tu casa', 'casa'], ['Sin cita', 'walk'], ['Pago en línea', 'online']]) { await ve(d, '/negocios'); await d.locator('.lc-chips').getByRole('link', { name: l, exact: true }).click(); await d.waitForURL('**/buscar?f=' + k); await d.locator('.lc-bq-tarjs .lc-filn').first().waitFor(); ok(await d.locator('.lc-bq-ente button').count() === 1, `acceso «${l}»: trae negocios y se puede quitar`); }
    // 4 · Ciudad
    await ve(m, '/'); const abre = async (p) => { const b = p.locator('[data-encabezado-app]').getByRole('button', { name: /Hazleton/ }).last(); await hidratado(b); await b.click(); /* un toque antes de que React conecte se pierde (WebKit) */ const h = p.locator('[data-ciudad] .lc-cib, .lc-hoja .lc-cib').first(); await h.waitFor(); return p.locator('.lc-hoja'); };
    let h = await abre(m); ok(await h.locator('.lc-opps button').count() >= 2 && await h.locator('.lc-props button').count() >= 3, 'ciudad: barrios y distancias');
    const conteo = () => h.locator('[data-conteo]').innerText(), c0 = await conteo(); await h.locator('.lc-props button[aria-pressed=false]').first().click(); await m.waitForFunction((x) => document.querySelector('[data-conteo]').innerText !== x, c0); ok(true, `ciudad: otra distancia, otro conteo (${await conteo()})`);
    const mi = (await h.locator('.lc-props button[aria-pressed=true]').innerText()).trim(); await h.locator('.lc-cipie .lc-gde').click(); await h.waitFor({ state: 'detached' }); h = await abre(m); ok((await h.locator('.lc-props button[aria-pressed=true]').innerText()).trim() === mi, `ciudad: queda guardada (${mi})`);
    await h.locator('.lc-cib input').fill('Scranton'); await h.locator('[data-resultados] button').first().waitFor(); ok(true, 'ciudad: busca un lugar'); await h.locator('.lc-cib button').click();
    await h.locator('.lc-pide').click(); await h.locator('.lc-pedir input').first().waitFor(); ok(await h.locator('.lc-cipie .lc-gde').isDisabled(), 'ciudad: pedir una ciudad espera el lugar y el teléfono'); await m.keyboard.press('Escape');
    // 5 · Las dos hojas de estilo a la vez
    const forma = async (p) => { const x = await abre(p); const r = await x.evaluate((el) => ['.lc-opps button', '.lc-props button', '.lc-fila', '.lc-punto', '.lc-mapar', '.lc-aro', '.lc-cir'].map((q) => { const y = el.querySelector(q); if (!y) return null; const s = getComputedStyle(y); return [q, s.position, s.display, s.borderRadius, s.backgroundColor, s.height, s.borderTopWidth].join(' '); })); await p.keyboard.press('Escape'); return r; };
    await ve(d, '/'); const f1 = await forma(d); await ve(d, '/c/comida'); await d.waitForTimeout(300); const f2 = await forma(d); ok(JSON.stringify(f1) === JSON.stringify(f2), `ciudad: se ve igual sobre la lista (${f2.filter((x, i) => x !== f1[i]).join(' | ') || 'idéntica'})`);
    // 6 · Pronto
    for (const w of [390, 1440]) { const p = await pagina(w); await ve(p, '/'); const x = await abre(p); await x.locator('[data-proxima]', { hasText: pronto[1] }).click(); await p.locator('[data-screen-label="APP-CIUDAD-PRONTO"]').waitFor(); ok(await p.locator('.lc-pr h1').innerText() !== '' && await p.locator('[data-avisame]').isVisible() && await sale(p) <= 0, `${w}: ${pronto[1]} todavía no abre, con «Avísame»`); }
    ok(!err.length, `sin errores en las páginas (${err.slice(0, 3).join(' | ') || 'ninguno'})`);
  } finally {
    sql(`update business_hours h set open = (x->>'open')::boolean, ranges = x->'ranges' from jsonb_array_elements('${horas}'::jsonb) x where h.business_id = '${BARB}' and h.module = x->>'module' and h.weekday = (x->>'weekday')::int`);
    pone(antes === 't'); await br.close(); }
  console.log(`${n} comprobaciones`);
})().catch((e) => { console.error('FALLO', e.message); process.exit(1); });
