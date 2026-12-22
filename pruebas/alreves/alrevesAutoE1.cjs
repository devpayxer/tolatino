// Prueba al revés del mandato E de Auto, pieza E-1 Alta del taller (21 dic): altaConServicios (regla 1: el alta crea servicios reales, relee las plantillas,
// con las reglas del panel y el candado de la persona), servicioSinPrecioOculto (dinero: un servicio sin precio de una categoría con catalog_on, o un plato o producto de plantilla a $0, nunca se vende ni sale;
// CA-2a: un caso por motor svc, menu, shop) y
// puntoBaseNuncaExacto (datos personales: el punto base del taller a domicilio nunca sale exacto). Se inyecta el defecto, el guardián debe fallar; se
// restaura. Solo textos (sin base). Lo que pasa de verdad en el servidor y en la base: pruebas/e2e/alta-auto.cjs.
const ENT = require('../lib/entorno.cjs'); // 9a · rutas del repo, salida y secretos de la corrida (nunca en el repo)
const fs = require('fs'), { execSync } = require('child_process');
const R = ENT.RAIZ;
const AD = 'apps/web/app/panel/acciones-direccion.ts', AA = 'apps/web/lib/onb/alta-auto.ts', AC = 'apps/web/lib/onb/alta-catalogo.ts', AG = 'apps/web/app/panel/acciones-sugeridos.ts', PA = 'apps/web/app/(app)/publica/acciones.ts', AO = 'apps/web/app/panel/acciones-oficios.ts', AS = 'apps/web/app/panel/acciones-servicios.ts',
  VP = 'apps/web/lib/visible-publico.ts', OF = 'apps/web/lib/oficios.ts', M = 'packages/db/migrations/0521_precio_en_toda_categoria.sql', PT = 'apps/web/lib/punto.ts',
  M22 = 'packages/db/migrations/0522_propio_sin_precio.sql', MN = 'apps/web/app/panel/acciones-menu.ts';
const A = 'altaConServicios', D = 'servicioSinPrecioOculto', P = 'puntoBaseNuncaExacto';
// [guardián, archivo, texto, defecto, ¿debe caer? (por defecto sí)]
const casos = [
  // altaConServicios
  [A, AC, 'sort, subcategory_id, template_id)\n     select', 'sort)\n     select'], // filas sin subcategoría ni plantilla
  [A, AC, "where t.status = 'on' and", 'where'], // también las plantillas apagadas por el Super Admin
  [A, AC, '.filter((i) => ID.test(i) && porId.has(i))', '.filter((i) => ID.test(i))'], // confía en los ids de la pantalla
  // CA-5 · el alta común (toda categoría con catalog_on) y «Agregar» del panel
  [A, AC, 'join subcategorias_vivas v on v.category_id = $1 and', 'join subcategorias_vivas v on'], // plantillas de otra categoría
  [A, AC, '  if (!p || !p.kinds.includes(k) || !kindsDe(cat).includes(k)) return null;', '  if (!p) return null;'], // svc · una forma que el perfil o el motor no admiten
  [A, AC, "  if (!(await catalogoOn(c, x.cat, true))) no(", "  if (!(await catalogoOn(c, x.cat))) no("], // sin «for share»: alguien la apaga a la vez
  [A, AC, "  if ((await c.query(`select 1 from items where business_id = $1 and template_id = $2::bigint and removed_at is null`, [negocio, tpl])).rowCount) return { ok: true, nuevo: false };\n", ''], // doble toque, dos filas
  [A, AC, '.find((x) => x.id === String(tpl) && x.mod === mod)', '.find((x) => x.id === String(tpl))'], // una plantilla de otro módulo
  [A, AG, 'await accesoPanel(negocio, "cat")', 'await accesoPanel(negocio, "ver")'], // sin permiso de «Lo que vendes»
  [A, PA, '  if (catOn) creados = await altaCatalogo(c, {', '  if (false) creados = await altaCatalogo(c, {'], // la categoría encendida vuelve a no crear filas
  [A, PA, '...(auto || catOn ? {} : { items: productos })', '...(auto ? {} : { items: productos })'], // la categoría encendida vuelve al JSON
  [A, AA, '    if (!p || !p.kinds.includes(t.k)) continue;', '    if (!p) continue;'], // una forma de cobrar que el perfil no admite
  [A, AA, 'if (Object.keys(esp).length) { const r = await espAplicar(c, x.negocio, esp);', 'if (Object.keys(esp).length) { const r = { ok: true as const }; await c.query("update businesses set category_attrs = category_attrs where id = $1", [x.negocio]);'], // esp a mano
  [A, AA, "  await c.query(`insert into booking_policies (business_id) values ($1) on conflict (business_id) do nothing`, [x.negocio]);\n", ''], // sin booking_policies
  [A, PA, "    await c.query(`select pg_advisory_xact_lock(hashtext('publicar:' || $1::text))`, [me.id]);\n", ''], // sin el candado: dos toques, dos negocios
  [A, PA, '  if (auto && !subIds.length) return no(', '  if (false && !subIds.length) return no('], // un taller sin especialidad
  [A, PA, '...(auto || catOn ? {} : { items: productos })', 'items: productos'], // Auto vuelve al JSON
  [A, PA, '.filter((x) => !(auto && Object.hasOwn(CHIP_ESP, x))).map(claveAmenidad)', '.map(claveAmenidad)'], // «Sala de espera» vuelve a amenities
  [A, AO, 'const r = await espAplicar(c, a.negocio.id, esp);', 'const r = await espAplicar(c, a.negocio.id, esp); const _copia = MARCAS_TALLER;'], // una copia de la regla en el panel
  // servicioSinPrecioOculto
  [D, AC, 'r.descr, 0, r.dur,', "r.descr, case when r.mod = 'svc' then 100 else 0 end, r.dur,"], // svc · el alta inventa un precio
  [D, AC, 'r.descr, 0, r.dur,', "r.descr, case when r.mod = 'menu' then 100 else 0 end, r.dur,"], // menu · el alta inventa un precio al plato
  [D, AC, "coalesce(r.unit, 'u'), r.sk, false,", "coalesce(r.unit, 'u'), r.sk, r.mod = 'shop',"], // shop · el alta deja el producto a la venta
  [D, AC, "coalesce(r.unit, 'u'), r.sk, false,", "coalesce(r.unit, 'u'), r.sk, true,"], // el alta lo deja a la venta (todo módulo)
  [D, AC, "coalesce($9, 'u'), $10, false,", "coalesce($9, 'u'), $10, true,"], // «Agregar» del panel lo deja a la venta
  [D, AA, '  await insertarFilas(c, x.negocio, filas, ', '  await c.query("select 1", []); void (c, x.negocio, filas, '], // Auto crea sus filas por otro camino
  [D, OF, ': k === "diag" ? c || Number(x.alt) > 0 : c;', ': true;'], // «tener precio» sin precio
  [D, VP, "'svc' and ${CON_PRECIO_CATALOGO(i)} and ", "'svc' and "], // svc · la ficha y Buscar muestran un servicio a $0
  [D, VP, "'live' and not ((${i}.template_id is not null or ${i}.subcategory_id is not null) and ${i}.price_cents <= 0)`;\n/* 9t · Mercados", "'live'`;\n/* 9t · Mercados"], // menu · un plato de plantilla a $0 sale
  [D, VP, "'live' and not ((${i}.template_id is not null or ${i}.subcategory_id is not null) and ${i}.price_cents <= 0)`;\nexport const ARTICULO_TIENDA_VIVO", "'live' and not ((${i}.template_id is not null or ${i}.subcategory_id is not null) and ${i}.price_cents < 0)`;\nexport const ARTICULO_TIENDA_VIVO"], // shop · un producto de plantilla a $0 sale en Mercados
  // Arreglo de CA-5 (hallazgos 1 y 2: lo propio del alta, sin plantilla) · un caso por motor
  [D, VP, "'live' and not ((${i}.template_id is not null or ${i}.subcategory_id is not null) and ${i}.price_cents <= 0)`;\n/* 9t · Mercados", "'live' and not (${i}.template_id is not null and ${i}.price_cents <= 0)`;\n/* 9t · Mercados"], // menu · un plato propio del alta a $0 sale
  [D, VP, "'live' and not ((${i}.template_id is not null or ${i}.subcategory_id is not null) and ${i}.price_cents <= 0)`;\nexport const ARTICULO_TIENDA_VIVO", "'live' and not (${i}.template_id is not null and ${i}.price_cents <= 0)`;\nexport const ARTICULO_TIENDA_VIVO"], // shop · un producto propio del alta a $0 sale
  [A, AC, 'filas.push({ sub: sub0!, tpl: null, mod: modC!,', 'filas.push({ sub: null as unknown as string, tpl: null, mod: modC!,'], // menu/shop/svc · lo propio del alta sin subcategoría: ninguna regla lo oculta a $0
  [D, M22, "  for each row when ((new.template_id is not null or new.subcategory_id is not null) and new.module in ('menu', 'shop'))", "  for each row when (new.template_id is not null and new.module in ('menu', 'shop'))"], // menu/shop · la base deja vender a $0 lo propio del alta
  [D, M22, 'price_cents, template_id, subcategory_id, module, removed_at on items', 'price_cents, template_id, module, removed_at on items'], // la base no mira cuando cambia la subcategoría
  [D, M22, "    raise exception 'Este producto no tiene precio: no se vende hasta que tenga precio.' using errcode = 'check_violation';\n", '    null;\n'], // la base ya no rechaza nada
  [D, MN, 'restricted, sort, subcategory_id)', 'restricted, sort)'], // duplicar un plato del alta: la copia sale a $0
  // Arreglo de CA-5 (hallazgo 3) · una forma que solo puede ser gratis (nunca tendría precio) no se sugiere ni se crea
  [A, AC, '  if (!ver || !formaCobrable(cat, k, a0)) return null;', '  if (!ver) return null;'], // svc · el alta la crea y queda oculta para siempre
  [A, AC, '.rows.filter((t) => t.mod !== "svc" || formaCobrable(cat, t.k, t.a));', '.rows;'], // svc · Publica y el panel la sugieren
  [A, AC, 'return v.ok && v.k === k && v.cents > 0; });', 'return v.ok && v.k === k; });'], // svc · «gratis» (a $0) cuenta como forma con precio
  [D, VP, "and catalogo_encendido(${i}.subcategory_id, ${i}.template_id), false)`;", "and ${i}.subcategory_id like 'NEG-AUTO-%', false)`;"], // svc · otra vez solo Auto
  [D, M, "           where s.id = coalesce(sub, (select t.subcategory_id from service_templates t where t.id = tpl)));", "           where s.id = sub);"], // svc · uno con plantilla y sin subcategoría sale a $0
  [D, M, "  return (select c.catalog_on from subcategories s join categories c", "  return (select c.catalog_on from subcategorias_vivas s join categories c"], // la vista: una subcategoría apagada deja salir lo suyo a $0
  [D, VP, "case when coalesce((select ct.catalog_on from categories ct where ct.id = ${b}.category_id), false) and exists", "case when ${b}.category_id = 'NEG-AUTO' and exists"], // los conteos, otra vez solo Auto
  [A, AA, '  if (!filas.length) no(', '  if (!filas.length) return no('], // un «no» que devuelve en vez de lanzar (confirma media alta)
  [D, AO, ' && p?.visible !== false && !tienePrecio(v.v.k, v.v.cents, v.v.dur, v.v.a)\n', ' && false\n'], // editar lo deja visible sin precio
  [D, AS, '      if (x && !tienePrecio(x.k, x.cents, x.dur, x.a)) return no(', '      if (false) return no('], // «Mostrar» lo deja reservable a $0
  [D, M, "and not coalesce(i.price_cents <= 0 and", "and not coalesce(i.price_cents < 0 and"], // la fuerza cuenta lo que no se ve
  [D, M, "and catalogo_encendido(i.subcategory_id, i.template_id), false))", "and i.subcategory_id like 'NEG-AUTO-%', false))"], // la fuerza, otra vez con Auto escrito
  [D, M, "case when coalesce((select ct.catalog_on from categories ct where ct.id = b.category_id), false) and exists", "case when b.category_id = 'NEG-AUTO' and exists"], // la fuerza solo cuenta filas en Auto
  [D, M, "i.template_id), false))", "i.template_id)))"], // sin el coalesce: un servicio propio sin subcategoría no cuenta (JS y SQL cuentan distinto)
  [D, 'apps/web/lib/visitas.ts', ' and not i.is_extra and (${conPre ? "true" : CON_PRECIO_CATALOGO("i")})`, [id, negocio]', ' and not i.is_extra`, [id, negocio]'], // la reserva toma un servicio a $0
  [D, 'apps/web/lib/visitas.ts', 'if (f.pre && !pre) { await c.query("rollback");', 'if (false) { await c.query("rollback");'], // la reserva sin precio entra con un pre-estimado que no vale
  [D, AS, '      if (x && !tienePrecio(x.k, cents2, dur, x.a)) return no(', '      if (false) return no('], // servicioGuardar lo deja a la venta a $0
  [D, AS, "and i.module = 'svc' and (i.subcategory_id is not null or i.template_id is not null)\n            and coalesce(catalogo_encendido(i.subcategory_id, i.template_id), false) for update of i`, [a.negocio.id, itemId])).rows[0];\n      if (x && !tienePrecio(x.k, x.cents,", "and i.module = 'svc' and i.subcategory_id is not null\n            and coalesce(catalogo_encendido(i.subcategory_id, i.template_id), false) for update of i`, [a.negocio.id, itemId])).rows[0];\n      if (x && !tienePrecio(x.k, x.cents,"], // «Mostrar» uno con plantilla y sin subcategoría
  [D, AS, "    if (itemId !== \"new\" && p?.visible !== false && ID.test(itemId)) {", "    if (cat === \"NEG-AUTO\" && itemId !== \"new\" && p?.visible !== false && ID.test(itemId)) {"], // servicioGuardar, otra vez solo Auto
  [D, AO, "    if (sub !== null && p?.visible !== false && !tienePrecio(v.v.k, v.v.cents, v.v.dur, v.v.a)\n", "    if (cat === \"NEG-AUTO\" && sub !== null && p?.visible !== false && !tienePrecio(v.v.k, v.v.cents, v.v.dur, v.v.a)\n"], // oficioGuardar, otra vez solo Auto
  [D, OF, "(con && !tienePrecio(s.k, s.cents, s.dur, s.a) ?", "(rubro === \"auto\" && s.sub && !tienePrecio(s.k, s.cents, s.dur, s.a) ?"], // «Pon el precio» solo en Auto
  // puntoBaseNuncaExacto
  [P, PA, 'op === "home" || autoCasa, zona, tel,', 'op === "home", zona, tel,'], // el taller a domicilio con su casa exacta en el mapa
  [P, PA, 'op === "casa" ? null : d.addr.trim() || null', 'd.addr.trim() || null'], // guarda la dirección de su casa
  [P, PT, 'when ${x}.works_from_home then round(st_y(${x}.geo::geometry) / ${ZONA_GRADOS}) * ${ZONA_GRADOS}', 'when ${x}.works_from_home then st_y(${x}.geo::geometry)'], // sin redondeo
  [P, AD, 'const address = b.casa ? null : `${calle}, ${zip}`;', 'const address = `${calle}, ${zip}`;'], // «Dirección y mapa» guarda su casa
  [P, AD, "(category_id = 'NEG-AUTO' and (works_from_home or operation = 'casa')) as casa", "false as casa"], // no distingue al taller a domicilio
  [P, AD, 'works_from_home = works_from_home or $5::boolean, ', ''], // no lo deja «desde casa»
  [A, AA, 'export const _no = 1;', 'export const _no = 1;', false], // (relleno, se reemplaza abajo)
];
casos[casos.length - 1] = [A, AA, 'import "server-only";', 'import "server-only";\n// un comentario', false]; // control: un comentario no cae
let bien = 0;
for (const [g, f, a, b, debeCaer = true] of casos) {
  const ruta = `${R}/${f}`, orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { console.log(`  ✗ ${g}: no encontré el texto a cambiar en ${f}: ${a.slice(0, 60)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let falla = false, out = '';
  try { execSync(`node guardianes/run.mjs --solo ${g}`, { cwd: R, stdio: 'pipe' }); } catch (e) { falla = true; out = String(e.stderr).split('\n').find((l) => l.includes('[')) || ''; }
  fs.writeFileSync(ruta, orig);
  const ok = falla === debeCaer;
  console.log(`  ${ok ? '✓' : '✗'} ${g} ${debeCaer ? 'al revés' : 'no cae (control)'} (${f.split('/').pop()}: ${b.slice(0, 40).replace(/\n/g, ' ')})${out ? ' → ' + out.trim().slice(0, 130) : ''}`); if (ok) bien++;
}
let limpio = require('../lib/alreves-fin.cjs')(R);
console.log(`${bien}/${casos.length} casos como se esperaba · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === casos.length && limpio ? 0 : 1);
