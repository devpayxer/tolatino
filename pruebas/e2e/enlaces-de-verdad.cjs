// 2 ene · Lo que solo lleva a otra pantalla es un enlace de verdad: abre aunque se toque antes de que la app arranque. Un botón ahí no hace nada (CPU 4x: 24 de 24 toques perdidos en el logo).
//   1) Sin el código de la app (ningún trozo llega: el peor momento posible), cada uno abre su pantalla. Con botones, sale roja.
//   2) Con la app arrancada, el mismo toque abre sin recargar la página y deja UNA entrada en el historial.
// El teléfono va con su identidad de verdad: con la de una computadora, el servidor manda otra cabecera y la pantalla se mueve al arrancar.
const ENT = require('../lib/entorno.cjs');
const PW = require('playwright'); const { execSync } = require('child_process');
const { hidratado } = require('../lib/hidratado.cjs');
const B = ENT.B, FL = 'cliente.limpio', sql = (q) => execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -At -v ON_ERROR_STOP=1 -q`, { input: q }).toString().trim();
let n = 0; const malas = []; const ok = (c, m) => { n++; if (!c) { malas.push(m); console.log('  ✗', m); } };
const TEL = { ...PW.devices['Pixel 7'], locale: 'es-US' }, PC = { viewport: { width: 1440, height: 900 }, locale: 'es-US' };
// [pantalla, qué es, selector, a dónde va, solo en: t teléfono · c computadora]
const L = [
  ['/negocios', 'el logo', '.lc-logo', /^\/$/], ['/negocios', 'avisos', '.lc-top a.lc-red', /^\/entrar\?volver=/], ['/negocios', 'entrar', '.lc-top a.lc-b1', /^\/entrar$/],
  ['/negocios', 'barra · Comunidad', '.lc-nav a:nth-child(3)', /^\/comunidad$/, 't'], ['/negocios', 'barra · Eventos', '.lc-nav a:nth-child(4)', /^\/eventos$/, 't'], ['/negocios', 'barra · Yo', '.lc-nav a:nth-child(5)', /^\/entrar$/, 't'],
  ['/negocios', 'menú · Eventos', '.lc-men a:nth-child(3)', /^\/eventos$/, 'c'], ['/negocios', 'un recomendado', '.lc-reco a', /^\/n\//], ['/negocios', 'publica tu negocio', '.lc-publi a', /^\/publica/],
  ['/', 'el buscador', '[data-abre-buscar]', /^\/buscar/], ['/', 'ver todo · hoy', '[data-bloque=hoy] .lc-st a', /^\/comunidad\/hoy$/], ['/', 'una novedad de hoy', '.lc-hoy', /^\/n\//],
  ['/', 'ver todo · barrio', '[data-bloque=comunidad] .lc-st a', /^\/comunidad$/], ['/', 'el mapa', '.lc-cerab', /^\/mapa/], ['/', 'un negocio en el mapa', '.lc-cermm a.lc-pin', /^\/n\//],
  ['/buscar?q=pollo', 'un plato', '[data-plato]', /^\/n\//],
  ['/n/gruas-el-primo', 'la urgencia', '.lcs-emer', /^\/emergencia\?r=auto&b=gruas-el-primo$/], ['/n/gruas-el-primo', 'sabe el precio antes', '.lcs-antes', /^\/n\/gruas-el-primo\/(preestimado|presupuestos|pieza)\?s=/],
  ['/n/academia-baile-sabor', 'sus fotos', '.lcn-nfo', /^\/n\/academia-baile-sabor\/fotos/], ['/n/academia-baile-sabor', '¿es tu negocio?', '.lcn-tuyo', /^\/recuperar\/academia-baile-sabor$/],
  ['/comunidad', 'entrar', '.lc-gde', /^\/entrar\?volver=%2Fcomunidad$/], ['/comunidad', 'hoy en el barrio', '.lc-dosb2 .lc-b2', /^\/comunidad\/hoy$/],
];
(async () => {
  const antes = sql(`select enabled || '|' || scope || '|' || cities::text from feature_flags where key = '${FL}'`).split('|'), br = await PW[process.env.MOTOR || 'chromium'].launch();
  try {
    sql(`update feature_flags set enabled = true, scope = 'all', cities = '{}' where key = '${FL}'`);
    for (const [ap, op] of [['t', TEL], ['c', PC]]) for (const [de, que, sel, va, solo] of L) {
      if (solo && solo !== ap) continue;
      const k = `${ap === 't' ? 'teléfono' : 'computadora'} · ${de} · ${que}`, ruta = (p) => { const u = new URL(p.url()); return u.pathname + u.search; };
      const llega = (p) => p.waitForURL((u) => va.test(u.pathname + u.search), { timeout: 12000, waitUntil: 'commit' }).then(() => true, () => false);
      const c = await br.newContext(op), p = await c.newPage();
      await p.route(/\/_next\/static\/.*\.js/, (r) => r.abort());
      await p.goto(B + de); const a = p.locator(`${sel}:visible`).first();
      // El pin del mapa necesita la medida de la pantalla para colocarse: hay uno desde el servidor; si no lo hay, lo dice.
      if (!(await a.waitFor({ timeout: 8000 }).then(() => true, () => false))) { ok(false, `${k}: no está en la pantalla`); await c.close(); continue; }
      await a.click({ timeout: 8000 }).catch((e) => ok(false, `${k}: no se deja tocar (${String(e.message).split('\n')[0]})`));
      ok(await llega(p), `${k}: antes de arrancar no abre (sigue en ${ruta(p)})`); await c.close();
      const d = await br.newContext(op), q = await d.newPage(); await q.goto(B + de); const b = q.locator(`${sel}:visible`).first(); await hidratado(b);
      await q.evaluate(() => { window.__misma = true; }); const h = await q.evaluate(() => history.length);
      await b.click(); ok(await llega(q), `${k}: arrancada no abre (sigue en ${ruta(q)})`);
      await q.waitForTimeout(400); const r = await q.evaluate(() => [history.length, window.__misma === true]);
      ok(r[0] === h + 1, `${k}: una entrada en el historial (${h} → ${r[0]})`); ok(r[1], `${k}: no recarga la página`); await d.close();
    }
  } finally { sql(`update feature_flags set enabled = ${antes[0]}, scope = '${antes[1]}', cities = '${antes[2]}' where key = '${FL}'`); await br.close(); }
  if (malas.length) { console.error(`✗ enlaces-de-verdad: ${malas.length} de ${n}`); process.exit(1); }
  console.log(`✓ enlaces-de-verdad: ${n} comprobaciones`);
})().catch((e) => { console.error('✗ enlaces-de-verdad:', e.message); process.exit(1); });
