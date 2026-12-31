// B1 · Servicios de Auto › la página de categoría por familia (fila «Qué necesitas», «Desde $», filtros sin conteo 0 escondidos). Patrón de cat021.cjs.
// «Desde $» con la regla de la ficha (lib/oficios-texto.ts desdeDe). Solo lectura: no cambia datos. Se corre con PRUEBAS_URL=… PRUEBAS_DB_CONT=… (como of-auto-sug.cjs).
const ENT = require('../lib/entorno.cjs');
const { chromium } = require('playwright'); const { execSync } = require('child_process');
const B = ENT.B, OUT = process.env.CAP_DIR ? process.env.CAP_DIR + '/' : ENT.S + '/cap/';
const sql = (q) => execSync(`docker exec ${ENT.DB} psql -U tolatino -d tolatino -At -c "${q.replace(/"/g, '\\"').replace(/\$/g, '\\$')}"`).toString().trim();
let n = 0; const ok = (x, m) => { if (!x) throw new Error('ASSERT ' + m); n++; console.log('  ✓', m); };
const err = [];
// Solo se descarta lo que falla en OTRO origen (fotos externas) o el favicon, mirando la dirección del mensaje; un aviso de la propia página (hidratación incluida) cuenta.
const ajeno = (x) => { try { const u = new URL(x.location().url); return u.origin !== new URL(B).origin || /\/favicon/.test(u.pathname); } catch { return false; } };
const ctx = async (b, movil) => {
  const c = await b.newContext(movil ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  await require('../lib/negocio-nuevo.cjs').medios(c); // las fotos de los negocios no están en el servidor de la prueba: se sirven de mentira (no se toca el filtro de errores)
  const p = await c.newPage();
  p.on('pageerror', (e) => err.push(e.message)); p.on('console', (x) => { if (x.type() === 'error' && !ajeno(x)) err.push('console ' + x.text() + ' ' + ((x.location() || {}).url || '')); });
  return p;
};
const vista = (p) => (p.viewportSize().width < 1024 ? 'movil' : 'escritorio');
const ir = async (p, url) => { await p.goto(B + url); await p.waitForLoadState('networkidle').catch(() => {}); await p.waitForSelector(`[data-pantalla="APP-NEG-CAT"][data-vista="${vista(p)}"]`); await p.waitForSelector('[data-resultados]'); };
const total = (p) => p.locator('[data-resultados]').first().getAttribute('data-resultados').then(Number);
const aside = (p) => p.locator('aside[data-tl="ColumnaFiltros"]');
const desborda = (p) => p.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
(async () => {
  const b = await chromium.launch();
  try {
    const p = await ctx(b, false), m = await ctx(b, true);
    // Familias con negocios vivos de Auto en la ciudad de la prueba (SQL), en el orden de la fila.
    const ORDEN = ['taller', 'rapido', 'domicilio', 'llantas', 'estetica', 'cotiza', 'cristales', 'urgencia', 'piezas', 'flota'];
    const filas = sql(`select p.family, count(distinct b.id) from businesses b join subcategory_profiles p on p.subcategory_id = any(b.subcategory_ids) join subcategorias_vivas v on v.id = p.subcategory_id where b.category_id = 'NEG-AUTO' and b.status = 'active' group by 1`).split('\n').filter(Boolean).map((l) => l.split('|'));
    const conNeg = ORDEN.filter((f) => filas.some(([k, c]) => k === f && Number(c) > 0));
    console.log('· /c/auto');
    await ir(p, '/c/auto');
    ok(await p.locator('[data-tl="FilaIconos"]').count() >= 1, 'hay fila de iconos');
    const rotulos = await p.locator('[data-tl="FilaIconos"] a').allInnerTexts();
    ok(rotulos.length >= 1 && rotulos.length <= conNeg.length, `la fila «Qué necesitas» sale con familias (${rotulos.length} de ${conNeg.length} con negocios en el SQL)`);
    ok(/QU[ÉE] NECESITAS/i.test(await p.locator('body').innerText()), 'la primera pestaña es «Qué necesitas»');
    ok(await p.locator('[data-icono^="ac-"]').count() === rotulos.length, 'cada familia lleva su ícono ac-<familia>');
    // Elegir una familia deja solo negocios de sus subcategorías (contra SQL).
    const fam = conNeg[0], N0 = await total(p);
    const quedan = Number(sql(`select count(*) from businesses b where b.category_id = 'NEG-AUTO' and b.status = 'active' and exists (select 1 from subcategory_profiles p where p.family = '${fam}' and p.subcategory_id = any(b.subcategory_ids))`));
    await ir(p, `/c/auto?need=${fam}`);
    const N1 = await total(p);
    ok(N1 > 0 && N1 <= N0 && N1 <= quedan, `con «${fam}» quedan ${N1} (SQL: ${quedan} en la ciudad y radio ≥ lo mostrado, antes ${N0})`);
    const ids = await p.locator('[data-tl="TarjetaCategoria"]').evaluateAll((a) => [...new Set(a.map((x) => x.getAttribute('data-negocio') || x.getAttribute('href').slice(3).split('?')[0]))]);
    const fuera = ids.filter((id) => sql(`select count(*) from businesses b where b.id = '${id}' and exists (select 1 from subcategory_profiles p where p.family = '${fam}' and p.subcategory_id = any(b.subcategory_ids))`) !== '1');
    ok(ids.length > 0 && fuera.length === 0, `todos los negocios de la lista son de la familia (${ids.length}, fuera: ${fuera.length})`);
    // Con una familia elegida no queda a la vista ningún filtro en 0.
    const conteos = await aside(p).getByRole('checkbox').evaluateAll((cs) => cs.map((c) => ({ t: (c.textContent || '').trim(), marcado: c.getAttribute('aria-checked') === 'true', n: ((c.textContent || '').trim().match(/(\d+)\s*$/) || [])[1] })));
    const SIEMPRE = /Abierto ahora|Open now|Verificados|Verified|o más|& up/; // las que el código marca «siempre»
    const ceros = conteos.filter((c) => c.n === '0' && !c.marcado && !SIEMPRE.test(c.t));
    ok(conteos.length > 0 && ceros.length === 0, `con la familia elegida no queda ningún filtro en 0 (${conteos.length} a la vista)` + (ceros.length ? ': ' + JSON.stringify(ceros.slice(0, 3)) : ''));
    // «Desde $» = lo mismo que calcula la ficha: el servicio visible más barato con precio, sin lo que se cotiza, por hora, planes, grúa y emergencia; el lavado cuenta con su precio chico y las opciones, con la más barata (SQL).
    await ir(p, '/c/auto');
    const tj = await p.locator('[data-tl="TarjetaCategoria"]').evaluateAll((ts) => ts.map((t) => ({ id: t.getAttribute('data-negocio') || (t.getAttribute('href') || '').slice(3).split('?')[0], d: (t.textContent.match(/Desde \$([\d,.]+)/) || [])[1] })).filter((x) => x.d));
    ok(tj.length > 0, `hay tarjetas con «Desde $» (${tj.length})`);
    const mal = tj.filter((x) => Math.round(parseFloat(x.d.replace(/,/g, '')) * 100) !== Number(sql(`select min(d.c) from (select case when i.svc_kind = 'lav' and jsonb_typeof(i.svc_attrs->'sz') = 'array' then (i.svc_attrs->'sz'->>0)::int else i.price_cents end + coalesce((select sum((select min((o->>'p')::int) from jsonb_array_elements(g->'o') o)) from jsonb_array_elements(coalesce(i.svc_opts, '[]'::jsonb)) g), 0)::int as c from items i where i.business_id = '${x.id}' and i.module = 'svc' and i.removed_at is null and i.sell and i.status = 'live' and not i.is_extra and coalesce(i.svc_kind, 'fijo') <> all(array['cotiza', 'hora', 'plan', 'grua', 'emer'])) d where d.c > 0`)));
    ok(mal.length === 0, `«Desde $» = el de la ficha (el mínimo de sus servicios visibles con la regla común) (${tj.length} tarjetas, distintas: ${mal.length})`);
    ok(!(await desborda(p)), 'escritorio 1440: sin desborde');
    // Otra categoría sigue con su fila de siempre.
    await ir(p, '/c/hogar');
    ok(await p.locator('[data-icono^="hc-"]').count() >= 5 && await p.locator('[data-icono^="ac-"]').count() === 0, 'Hogar: su fila de siempre (íconos hc-), sin íconos de Auto');
    await ir(p, '/c/belleza');
    ok(await p.locator('[data-icono^="ac-"]').count() === 0, 'Belleza: sin íconos de Auto');
    console.log('· teléfono 390');
    await ir(m, '/c/auto'); ok(await m.locator('[data-vista="movil"]').count() === 1, 'teléfono: una copia');
    ok(!(await desborda(m)), 'teléfono 390: sin desborde'); await m.screenshot({ path: OUT + 'cat-auto-fam-movil.png' });
    await ir(m, `/c/auto?need=${fam}`); ok(!(await desborda(m)), 'teléfono con familia: sin desborde');
    ok(err.length === 0, 'sin errores de página ni de consola' + (err.length ? ': ' + err[0].slice(0, 120) : ''));
    console.log(`\ncat-auto-fam · ${n} comprobaciones en verde`);
  } finally { await b.close(); }
})().catch((e) => { console.error('✗', e.message); process.exit(1); });
