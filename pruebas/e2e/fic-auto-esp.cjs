// B2 · La ficha de un negocio de Auto: pestaña de servicios por especialidad (mandato B), SIN cambiar el diseño de la ficha. Patrón de of4a.cjs y of-auto-esp.cjs.
// Un negocio de Auto con servicios en dos especialidades ve la lista agrupada con los dos títulos; un servicio de una especialidad de cotización ofrece
// pedir el rango con fotos, uno de taller se reserva; los datos de la especialidad salen como notas; un negocio de Hogar ve su lista igual que antes
// (sus títulos de sección contra SQL). Free y Pro; teléfono 390 y escritorio 1440 sin errores de consola. Deja la base como estaba.
const ENT = require('../lib/entorno.cjs');
const { chromium } = require('playwright'); const { execSync } = require('child_process');
const OUT = process.env.CAP_DIR ? process.env.CAP_DIR + '/' : ENT.S + '/cap/', B = ENT.B;
const PRO = 'taller-hermanos-pena', FREE = 'car-wash-la-bomba', HOG = 'plomeria-rodriguez';
const sql = (q) => execSync(`docker exec ${ENT.DB} psql -U tolatino -d tolatino -At -c "${q.replace(/"/g, '\\"').replace(/\$/g, '\\$')}"`).toString().trim();
const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); console.log('  ✓', m); };
const vis = async (l) => { const n = await l.count(); for (let i = 0; i < n; i++) if (await l.nth(i).isVisible()) return l.nth(i); return null; };
const clic = async (l) => { for (let i = 0; i < 24; i++) { const x = await vis(l); if (x) return x.click(); await new Promise((r) => setTimeout(r, 250)); } throw new Error('no visible: ' + l); };
const RES = '[data-screen-label^="Resumen"][data-screen-label$="servicios"]';
const q1 = (s) => s.replace(/'/g, "''");
// Lo que la prueba cambia (y devuelve al final): especialidades y datos de los dos talleres, y la subcategoría de tres servicios.
const guardado = {
  [PRO]: sql(`select subcategory_ids::text || '|' || coalesce(category_attrs::text, 'null') from businesses where id = '${PRO}'`),
  [FREE]: sql(`select subcategory_ids::text || '|' || coalesce(category_attrs::text, 'null') from businesses where id = '${FREE}'`),
};
const ITEMS = ['5126', '5122', '4763'];
const itemsOrig = ITEMS.map((i) => [i, sql(`select coalesce(subcategory_id, '') || '|' || coalesce(template_id::text, '') from items where id = ${i}`)]);
const restaurar = () => {
  for (const [id, v] of [[PRO, guardado[PRO]], [FREE, guardado[FREE]]]) { const [s, a] = [v.slice(0, v.indexOf('|')), v.slice(v.indexOf('|') + 1)];
    sql(`update businesses set subcategory_ids = '${s}'::text[], category_attrs = ${a === 'null' ? 'null' : `'${q1(a)}'::jsonb`} where id = '${id}'`); }
  for (const [i, v] of itemsOrig) { const [s, t] = v.split('|'); sql(`update items set subcategory_id = ${s ? `'${s}'` : 'null'}, template_id = ${t ? t : 'null'} where id = ${i}`); }
};
const nom = (id) => sql(`select name->>'es' from subcategorias_vivas where id = '${id}'`);
// Los títulos de sección que se ven (los de la lista; el bloque de especialidad y la sección comparten estilo), en orden.
const titulos = (p, sel = '[data-screen-label^="Ficha · servicios"]') => p.evaluate((sel) => { const r = [...document.querySelectorAll(sel)].find((e) => e.offsetParent !== null); if (!r) return null;
  return [...r.querySelectorAll('div.font-mono')].filter((e) => /text-\[11px\]/.test(e.className) && e.offsetParent !== null).map((e) => e.textContent.trim()); }, sel);
const botonDe = (p, nombre, sel = '[data-screen-label^="Ficha · servicios"]') => p.evaluate(([n, sel]) => { const r = [...document.querySelectorAll(sel)].find((e) => e.offsetParent !== null); if (!r) return null;
  const t = [...r.querySelectorAll('div.font-bold')].find((e) => e.textContent.trim() === n); const fila = t && t.closest('div.flex.items-center'); const b = fila && fila.lastElementChild; return b ? b.textContent.trim() : null; }, [nombre, sel]);
const alLista = (p, sel = '[data-screen-label^="Ficha · servicios"]') => p.evaluate((sel) => { const r = [...document.querySelectorAll(sel)].find((e) => e.offsetParent !== null); if (r) window.scrollTo(0, r.getBoundingClientRect().top + window.scrollY - 230); }, sel).then(() => p.waitForTimeout(400));
const abrirServicios = async (p, id) => { await p.goto(B + `/n/${id}?tab=svc`); await p.waitForLoadState('networkidle');
  for (let i = 0; i < 40; i++) { if ((await titulos(p))?.length) return; const t = await vis(p.getByRole('button', { name: /^servicios$/i })); if (t && i === 8) await t.click(); await new Promise((r) => setTimeout(r, 250)); }
  throw new Error('no salió la lista de servicios de ' + id); };
(async () => {
  const b = await chromium.launch(); const err = [];
  const ctx = async (w, h, m) => { const c = await b.newContext(m ? { viewport: { width: w, height: h }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: w, height: h } }); const p = await c.newPage();
    p.on('pageerror', (e) => err.push('pageerror ' + e.message)); p.on('console', (x) => { if (x.type() === 'error' && !/Failed to load|404|pexels|ERR_|hydrat/i.test(x.text())) err.push('console ' + x.text()); }); return p; };
  try {
    // ── Preparar: taller Pro en dos especialidades (mecánica general y carrocería, que cotiza) ──
    sql(`update businesses set subcategory_ids = array['NEG-AUTO-01','NEG-AUTO-16'], category_attrs = coalesce(category_attrs, '{}'::jsonb) || '{"esp":{"espera_sala":true,"pago_plazos":true}}'::jsonb where id = '${PRO}'`);
    sql(`update items set subcategory_id = 'NEG-AUTO-16', template_id = null where id in (5126, 5122)`);
    sql(`update businesses set subcategory_ids = array['NEG-AUTO-23','NEG-AUTO-16'] where id = '${FREE}'`);
    sql(`update items set subcategory_id = 'NEG-AUTO-16', template_id = null where id = 4763`);
    const n01 = nom('NEG-AUTO-01').toUpperCase(), n16 = nom('NEG-AUTO-16').toUpperCase(); 
    for (const [nombre, w, h, m, tag] of [['teléfono', 390, 844, true, 'm'], ['escritorio', 1440, 900, false, 'd']]) {
      console.log('— ' + nombre);
      const p = await ctx(w, h, m);
      // Pro
      await abrirServicios(p, PRO);
      const t = await titulos(p);
      ok(t.includes(n01) && t.includes(n16), `Pro (${nombre}): la lista sale agrupada con los dos títulos de especialidad (${n01}, ${n16})`);
      ok(t.indexOf(n01) < t.indexOf(n16), 'en el orden del negocio');
      ok(t.includes('DIAGNÓSTICO') && t.includes('FRENOS'), 'dentro conserva las secciones del negocio: ' + t.join(' · '));
      ok((await botonDe(p, 'Cambio de aceite y filtro')) === 'Reservar', 'un servicio de taller ofrece «Reservar»');
      ok((await botonDe(p, 'Cambio de pastillas delanteras')) === 'Cotizar', 'un servicio de carrocería (cotiza) ofrece «Cotizar»');
      ok(!!(await vis(p.getByText('Sala de espera', { exact: true }))) && !!(await vis(p.getByText('Pago a plazos', { exact: true }))), 'los datos de la especialidad salen como notas');
      ok(!(await vis(p.getByText('espera_sala'))), 'ninguna clave cruda a la vista');
      await alLista(p); await p.screenshot({ path: OUT + `fic-auto-pro-${tag}.png` });
      // Cotizar con fotos
      await clic(p.getByText('Cambio de pastillas delanteras', { exact: true }));
      await clic(p.getByRole('dialog').getByRole('button', { name: 'Cotizar', exact: true }));
      await p.waitForURL(/\/preestimado\?s=5126/, { timeout: 15000 }); ok(true, '«Cotizar» lleva al pre-estimado con fotos');
      // Servicio de cotización con precio fijo: también se reserva (hoja con las dos salidas)
      await abrirServicios(p, PRO);
      await clic(p.getByText('Lectura de códigos con escáner', { exact: true }));
      ok(!!(await vis(p.getByRole('dialog').getByRole('button', { name: 'Pedir pre-estimado' }))), 'con precio fijo, también se puede pedir el rango con fotos');
      await p.screenshot({ path: OUT + `fic-auto-hoja-${tag}.png` });
      await p.close();
      // Free
      const f = await ctx(w, h, m);
      await f.goto(B + `/n/${FREE}`); await f.waitForLoadState('networkidle');
      for (let i = 0; i < 40 && !(await titulos(f, RES)); i++) await new Promise((r) => setTimeout(r, 250));
      ok(!(await vis(f.getByRole('button', { name: /^servicios$/i }))), `Free (${nombre}): la ficha de siempre no tiene la pestaña de servicios (no cambió)`);
      ok((await botonDe(f, 'Detallado completo', RES)) === 'Cotizar', 'Free: en el resumen, lo de cotización ofrece «Cotizar»');
      ok((await botonDe(f, 'Lavado exterior', RES)) === 'Reservar', 'Free: lo de estética ofrece «Reservar»');
      await alLista(f, RES); await f.screenshot({ path: OUT + `fic-auto-free-${tag}.png` });
      await f.close();
      // Hogar: igual que antes
      const h2 = await ctx(w, h, m);
      await abrirServicios(h2, HOG);
      const th = await h2.evaluate(() => 0).then(() => titulos(h2));
      const sqlT = sql(`select upper(s.name->>'es') from item_sections s where s.business_id = '${HOG}' and s.module = 'svc' and s.removed_at is null and exists (select 1 from items i where i.section_id = s.id and i.removed_at is null) order by s.sort, s.id`).split('\n');
      ok(JSON.stringify(th) === JSON.stringify(sqlT), `Hogar (${nombre}): los títulos son los de sus secciones, sin grupos: ${th.join(' · ')}`);
      ok((await botonDe(h2, 'Cambiar grifo')) === 'Booking', 'Hogar: el botón de la fila sigue igual');
      await alLista(h2); await h2.screenshot({ path: OUT + `fic-hogar-${tag}.png` });
      await h2.close();
    }
    ok(err.length === 0, 'sin errores de consola: ' + err.join(' | '));
    console.log('OK');
  } finally { restaurar(); await b.close(); }
})().catch((e) => { console.error(e); process.exit(1); });
