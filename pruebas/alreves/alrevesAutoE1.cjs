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
const M36 = 'packages/db/migrations/0536_gratis_en_todos_los_motores.sql';
const M24 = require('../lib/ultima-fn.cjs').archivoUltimaFn('perfil_fuerza'), M31 = 'packages/db/migrations/0531_gratis_lo_marca_el_negocio.sql', PGN = 'apps/web/app/panel/[id]/[[...r]]/page.tsx', E = 'moduloConEditor';
const A = 'altaConServicios', D = 'servicioSinPrecioOculto', P = 'puntoBaseNuncaExacto';
// [guardián, archivo, texto, defecto, ¿debe caer? (por defecto sí)]
const casos = [
  // altaConServicios
  [A, AC, 'sort, subcategory_id, template_id, is_extra,\n', 'sort,\n'], // filas sin subcategoría ni plantilla
  [A, AC, "where t.status = 'on' and", 'where'], // también las plantillas apagadas por el Super Admin
  [A, AC, '.filter((i) => ID.test(i) && porId.has(i))', '.filter((i) => ID.test(i))'], // confía en los ids de la pantalla
  // CA-5 · el alta común (toda categoría con catalog_on) y «Agregar» del panel
  [A, AC, 'join subcategorias_vivas v on v.category_id = $1 and', 'join subcategorias_vivas v on'], // plantillas de otra categoría
  [A, AC, '  if (!p || !p.kinds.includes(k) || !kindsDe(cat).includes(k)) return null;', '  if (!p) return null;'], // svc · una forma que el perfil o el motor no admiten
  [A, AC, "  if (!(await catalogoOn(c, x.cat, true))) no(", "  if (!(await catalogoOn(c, x.cat))) no("], // sin «for share»: alguien la apaga a la vez
  [A, AC, '  if (ya) return { ok: true, nuevo: false, id: ya.id };\n', ''], // doble toque, dos filas
  [A, AC, '.find((x) => x.id === String(tpl) && x.mod === mod)', '.find((x) => x.id === String(tpl))'], // una plantilla de otro módulo
  [A, AG, 'await accesoPanel(negocio, "cat")', 'await accesoPanel(negocio, "ver")'], // sin permiso de «Lo que vendes»
  [A, PA, '  if (catOn) creados = await altaCatalogo(c, {', '  if (false) creados = await altaCatalogo(c, {'], // la categoría encendida vuelve a no crear filas
  [A, PA, 'promo: promoOk ? promo!.code : null } } };', 'promo: promoOk ? promo!.code : null } }, ...(auto ? {} : { items: its }) };'], // la categoría encendida vuelve al JSON
  [A, AA, '    if (!p || !p.kinds.includes(t.k)) continue;', '    if (!p) continue;'], // una forma de cobrar que el perfil no admite
  [A, AA, 'if (Object.keys(esp).length) { const r = await espAplicar(c, x.negocio, esp);', 'if (Object.keys(esp).length) { const r = { ok: true as const }; await c.query("update businesses set category_attrs = category_attrs where id = $1", [x.negocio]);'], // esp a mano
  [A, AA, "  await c.query(`insert into booking_policies (business_id) values ($1) on conflict (business_id) do nothing`, [x.negocio]);\n", ''], // sin booking_policies
  [A, PA, "    await c.query(`select pg_advisory_xact_lock(hashtext('publicar:' || $1::text))`, [me.id]);\n", ''], // sin el candado: dos toques, dos negocios
  [A, PA, '  if (auto && !subIds.length) return no(', '  if (false && !subIds.length) return no('], // un taller sin especialidad
  [A, PA, 'promo: promoOk ? promo!.code : null } } };', 'promo: promoOk ? promo!.code : null } }, items: its };'], // Auto vuelve al JSON
  [A, PA, '.filter((x) => !(auto && Object.hasOwn(CHIP_ESP, x))).map(claveAmenidad)', '.map(claveAmenidad)'], // «Sala de espera» vuelve a amenities
  [A, AO, 'const r = await espAplicar(c, a.negocio.id, esp);', 'const r = await espAplicar(c, a.negocio.id, esp); const _copia = MARCAS_TALLER;'], // una copia de la regla en el panel
  // servicioSinPrecioOculto
  [D, AC, 'r.descr, 0, r.dur,', "r.descr, case when r.mod = 'svc' then 100 else 0 end, r.dur,"], // svc · el alta inventa un precio
  [D, AC, 'r.descr, 0, r.dur,', "r.descr, case when r.mod = 'menu' then 100 else 0 end, r.dur,"], // menu · el alta inventa un precio al plato
  [D, AC, "coalesce(r.unit, 'u'), r.sk, false,", "coalesce(r.unit, 'u'), r.sk, r.mod = 'shop',"], // shop · el alta deja el producto a la venta
  [D, AC, "coalesce(r.unit, 'u'), r.sk, false,", "coalesce(r.unit, 'u'), r.sk, true,"], // el alta lo deja a la venta (todo módulo)
  [D, AC, '  const ids = s0 ? await ponerFilas(', '  await c.query(`insert into items (business_id, module, sell) values ($1, $2, true)`, [negocio, mod]);\n  const ids = s0 ? await ponerFilas('], // «Agregar» del panel lo deja a la venta
  [D, AA, '  await insertarFilas(c, x.negocio, filas, ', '  await c.query("select 1", []); void (c, x.negocio, filas, '], // Auto crea sus filas por otro camino
  [D, OF, 'precio = Number(cents) > 0 || gratis === true || (k === "diag" && Number(x.alt) > 0) ||', 'precio = true ||'], // «tener precio» sin precio
  [D, OF, '  if (cat !== "NEG-AUTO") return precio;\n', ''], // F · Transporte y Fiestas: «cotiza» con su precio nunca podría salir (le pide el rango de Auto)
  [D, VP, "'svc' and ${CON_PRECIO_CATALOGO(i)} and ", "'svc' and "], // svc · la ficha y Buscar muestran un servicio a $0
  // 22 dic · Las solicitudes, los planes, la zona y El Compa: un servicio sin precio tampoco se ofrece ni da un estimado de $0
  [D, 'apps/web/lib/solicitudes.ts', "i.svc_kind = 'pres' and i.removed_at is null and i.sell and i.status = 'live' and ${CONTROL_OK(\"i\")} and ${CON_PRECIO_CATALOGO(\"i\")}", "i.svc_kind = 'pres' and i.removed_at is null and i.sell and i.status = 'live' and ${CONTROL_OK(\"i\")}"], // candidatos de Hogar
  [D, 'apps/web/lib/solicitudes.ts', "${CAND_SERVICIO[modo]} and ${CONTROL_OK(\"i\")} and ${CON_PRECIO_CATALOGO(\"i\")}", "${CAND_SERVICIO[modo]} and ${CONTROL_OK(\"i\")}"], // candidatos de Auto
  [D, 'apps/web/lib/solicitudes.ts', " and ${CON_PRECIO_CATALOGO(\"d\")}", ""], // el diagnóstico o la visita que se ofrece
  [D, 'apps/web/lib/planes.ts', " and ${CON_PRECIO_CATALOGO(\"i\")}", ""], // un plan sin precio
  // S-1 · Belleza tiene su filtro (ficha, Buscar, lista y reserva), y el precio de cada persona o silla cuenta igual
  [D, VP, "SERVICIO_BELLEZA = (i: string) => `${i}.module = 'svc' and ${CON_PRECIO_CATALOGO(i)} and ", "SERVICIO_BELLEZA = (i: string) => `${i}.module = 'svc' and "],
  [D, 'apps/web/lib/citas.ts', 'cents: h.cents ?? s.cents })).filter(precio)', 'cents: h.cents ?? s.cents }))'],
  [D, 'apps/web/lib/citas.ts', '=> !s.cat || h.cents > 0 || (h.cents === 0 && s.gratis);', '=> !s.cat || h.cents >= 0;'],
  [D, 'apps/web/lib/citas.ts', 'if (!cents && (base > 0 || (s.cat && !s.gratis))) return null;', ''], // una opción que resta lo deja en $0
  [D, 'apps/web/lib/citas.ts', '(s.cat && !s.gratis)', 'false'], // en $0 solo lo que el negocio marcó «Gratis»
  [D, 'apps/web/lib/citas.ts', 'base > 0 || (s.cat', '(s.cat'], // una opción que resta deja en $0 un servicio propio
  [D, 'apps/web/lib/citas.ts', 'quien.id, !!cam)', 'quien.id, true)'], // S-1b · una reserva nueva se salta la regla del precio
  [D, 'apps/web/lib/citas.ts', 'if (cents < 0) return null;', ''], // S-1b · el servicio con sus opciones baja de $0
  [D, 'apps/web/lib/citas.ts', 'return { cents, dur: Math.max(5, Math.min(600, dur))', 'return { cents: Math.max(0, cents), dur: Math.max(5, Math.min(600, dur))'], // S-1b · el total se recorta
  [D, 'apps/web/lib/citas.ts', 'if (!calc) { await c.query("rollback"); return no("Con esas opciones', 'if (false) { await c.query("rollback"); return no("Con esas opciones'], // S-1b · al enviar no se mira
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
  [A, AC, '  if (!ver || !formaCobrable(cat, k, a0, forma)) return null;', '  if (!ver) return null;'], // svc · el alta la crea y queda oculta para siempre
  [A, AC, '.rows.filter((t) => (t.mod === "svc" ? formaCobrable(cat, t.k, t.a, t.forma) : t.mod === editorDe(cat)));', '.rows;'], // svc · Publica y el panel la sugieren
  [A, AC, '  if (rubroSvc(cat) === "fe" && forma === "gratis") return ver(0).ok;', '  if (rubroSvc(cat) === "fe" && forma === "gratis") return ver(0).ok;\n  if (ver(0).ok) return true;'], // P-0 · todo lo que el motor admite a $0 se sugiere, no solo lo gratis de Iglesias
  [A, AC, '!rub || (rub === "fe" && (FE.formas as Record<string, string>)[forma ?? ""] !== k)', '!rub'], // P-0 · una plantilla de Iglesias con la forma de otra
  [A, AC, 'return v.ok && v.k === k && v.cents > 0; });', 'return v.ok && v.k === k; });'], // svc · «gratis» (a $0) cuenta como forma con precio
  [D, VP, "price_cents <= 0 and (${i}.subcategory_id is not null or ${i}.template_id is not null) and not (coalesce(", "price_cents <= 0 and ${i}.subcategory_id like 'NEG-AUTO-%' and not (coalesce("], // svc · otra vez solo Auto
  [D, VP, "price_cents <= 0 and (${i}.subcategory_id is not null or ${i}.template_id is not null) and not (coalesce(", "price_cents <= 0 and coalesce(catalogo_encendido(${i}.subcategory_id, ${i}.template_id), false) and not (coalesce("], // E · apagar la categoría deja salir y reservar a $0
  [D, M, "           where s.id = coalesce(sub, (select t.subcategory_id from service_templates t where t.id = tpl)));", "           where s.id = sub);"], // svc · uno con plantilla y sin subcategoría sale a $0
  [D, M, "  return (select c.catalog_on from subcategories s join categories c", "  return (select c.catalog_on from subcategorias_vivas s join categories c"], // la vista: una subcategoría apagada deja salir lo suyo a $0
  [D, VP, "(case when exists (select 1 from items ic", "(case when ${b}.category_id = 'NEG-AUTO' and exists (select 1 from items ic"], // los conteos, otra vez solo Auto
  [D, VP, "(case when exists (select 1 from items ic", "(case when (select ct.catalog_on from categories ct where ct.id = ${b}.category_id) and exists (select 1 from items ic"], // E · los conteos cambian al apagar la categoría
  [A, AA, '  if (!filas.length) no(', '  if (!filas.length) return no('], // un «no» que devuelve en vez de lanzar (confirma media alta)
  [D, AO, ' && p?.visible !== false && !tienePrecio(cat, v.v.k, v.v.cents, v.v.dur, v.v.a, gratis))\n', ' && false)\n'], // editar lo deja visible sin precio
  [D, AS, '      if (x && !tienePrecio(x.cat, x.k, x.cents, x.dur, x.a, x.gratis)) return no(', '      if (false) return no('], // «Mostrar» lo deja reservable a $0
  [D, M24, "and not (i.price_cents <= 0 and", "and not (i.price_cents < 0 and"], // la fuerza cuenta lo que no se ve
  [D, M24, "price_cents <= 0 and (i.subcategory_id is not null or i.template_id is not null) and", "price_cents <= 0 and i.subcategory_id like 'NEG-AUTO-%' and"], // la fuerza, otra vez con Auto escrito
  [D, M24, "case when (case when exists (select 1 from items i", "case when (case when b.category_id = 'NEG-AUTO' and exists (select 1 from items i"], // la fuerza solo cuenta filas en Auto
  [D, M24, "case when (case when exists (select 1 from items i", "case when (case when (select ct.catalog_on from categories ct where ct.id = b.category_id) and exists (select 1 from items i"], // E · la fuerza cambia al apagar la categoría
  [D, M24, "exists (select 1 from categories k where k.id = b.category_id and k.counts_loose_rows)", "exists (select 1 from catalog_families cf where cf.category_id = b.category_id)"], // CA-7a · cargar el catálogo de una categoría cambia la cuenta de sus negocios
  [D, 'apps/web/lib/visible-publico.ts', "exists (select 1 from categories k where k.id = ${b}.category_id and k.counts_loose_rows)", "exists (select 1 from catalog_families cf where cf.category_id = ${b}.category_id)"], // y en el panel
  [D, 'apps/web/lib/visitas.ts', ' and not i.is_extra and (${conPre ? "true" : CON_PRECIO_CATALOGO("i")})`, [id, negocio]', ' and not i.is_extra`, [id, negocio]'], // la reserva toma un servicio a $0
  [D, 'apps/web/lib/visitas.ts', 'if (f.pre && !pre) { await c.query("rollback");', 'if (false) { await c.query("rollback");'], // la reserva sin precio entra con un pre-estimado que no vale
  [D, AS, '      if (x && !tienePrecio(cat, k ?? x.k, cents2, dur, k ? (attrs as Attrs) : x.a, gratis)) return no(', '      if (false) return no('], // servicioGuardar lo deja a la venta a $0
  [D, AS, "(i.subcategory_id is not null or i.template_id is not null) for update of i`, [a.negocio.id, itemId])).rows[0];\n      if (x && !tienePrecio(x.cat,", "i.subcategory_id is not null for update of i`, [a.negocio.id, itemId])).rows[0];\n      if (x && !tienePrecio(x.cat,"], // servicioVisible no ve el que solo tiene plantilla
  [D, AS, "    if (itemId !== \"new\" && p?.visible !== false && ID.test(itemId)) {", "    if (cat === \"NEG-AUTO\" && itemId !== \"new\" && p?.visible !== false && ID.test(itemId)) {"], // servicioGuardar, otra vez solo Auto
  [D, AO, "    if (sub !== null && p?.visible !== false && !tienePrecio(cat, v.v.k, v.v.cents, v.v.dur, v.v.a, gratis))\n", "    if (cat === \"NEG-AUTO\" && sub !== null && p?.visible !== false && !tienePrecio(cat, v.v.k, v.v.cents, v.v.dur, v.v.a, gratis))\n"], // oficioGuardar, otra vez solo Auto
  [D, OF, "(con && !tienePrecio(cat, s.k, s.cents, s.dur, s.a, s.gratis) ?", "(rubro === \"auto\" && s.sub && !tienePrecio(cat, s.k, s.cents, s.dur, s.a, s.gratis) ?"], // «Pon el precio» solo en Auto
  // 22 dic · CZ (0531): «Gratis» lo marca el negocio, nunca un $0 a secas
  [D, AO, 'gratis = marca && v.v.cents === 0 && puedeGratis(rub, v.v.k);', 'gratis = v.v.cents === 0 && puedeGratis(rub, v.v.k);'], // un $0 a secas queda «Gratis» sin que el dueño lo marque
  [D, AO, 'gratis = marca && v.v.cents === 0 && puedeGratis(rub, v.v.k);', 'gratis = marca;'], // cualquier forma, y con precio
  [D, VP, ' and not ${i}.is_free and not ((', ' and not (coalesce(${i}.svc_kind, \'\') = \'pres\') and not (('], // un presupuesto a $0 sale sin la marca
  [D, AC, 'unit, shop_kind, sell, sort, subcategory_id, template_id, is_extra,\n', 'unit, shop_kind, sell, is_free, sort, subcategory_id, template_id, is_extra,\n'], // el alta la marca sola
  [D, M24, ' and not i.is_free and not ((', ' and i.svc_kind <> \'pres\' and not (('], // la fuerza cuenta un presupuesto a $0 sin la marca
  // 24 dic · KE: solo en Doctores, «se cotiza» y «gratis con tu seguro» con algún seguro salen sin precio. Un defecto por límite, en la regla, en el panel y en la base.
  [D, VP, " and bk.category_id = 'NEG-SALUD')))`;", ")))`;"], // otra categoría
  [D, VP, " and bk.category_id = 'NEG-SALUD')))`;", " and bk.category_id in ('NEG-SALUD', 'NEG-HOGAR'))))`;"], // una más
  [D, VP, " and (${i}.svc_attrs->'seg'->>0) is not null)", ")"], // sin motivo: «gratis con tu seguro» sin ningún seguro
  [D, VP, "(coalesce(${i}.svc_kind, '') = 'cotiza' or (", "(coalesce(${i}.svc_kind, '') in ('cotiza', 'cons', 'proc') or ("], // precio 0 a secas: una consulta o un precio fijo
  [D, OF, '(cat === "NEG-SALUD" && (k === "cotiza"', '((k === "cotiza"'], // el panel, en otra categoría
  [D, OF, 'Array.isArray(x.seg) && x.seg[0] != null', 'true'], // el panel, sin motivo
  [D, OF, '(cat === "NEG-SALUD" && (k === "cotiza"', '(cat === "NEG-SALUD" && (k === "cons" || k === "cotiza"'], // el panel, una consulta a $0
  [D, M24, " and bk.category_id = 'NEG-SALUD')", ")"], // la fuerza, en otra categoría
  [D, M36, 'if new.price_cents > 0 or new.module', 'if new.price_cents < 0 or new.module'], // con precio sigue «Gratis»: bajarlo a $0 lo publica sin que el dueño lo diga
  [D, M36, "'$[*].o[*].p ? (@ != 0)'", "'$[*].o[*].p ? (@ > 999999)'"], // una opción con precio deja «Gratis» puesto: la página dice gratis y cobra la opción
  [D, M36, "    new.deposit_cents := 0;\n", ''], // lo gratis guarda depósito
  [D, M36, "when (new.price_cents > 0) execute function staff_gratis_sin_precio", "when (new.price_cents < 0) execute function staff_gratis_sin_precio"], // el precio de una persona no la apaga
  // P (0536) · «Gratis» en todos los motores y la regla única del total
  [D, M36, "when 'NEG-BELL' then k in ('', 'fijo', 'cons')", "when 'NEG-BELL' then k in ('')"], // la base apaga el «Gratis» que el editor de Belleza acaba de guardar
  [D, 'apps/web/lib/oficios-texto.ts', 'noche: ["lista", "mesa"]', 'noche: ["lista", "mesa", "vip"]'], // el panel marca lo que la base apaga
  [D, AS, '(p?.gratis === undefined ? antesG : p.gratis === true) && puedeG && cents === 0;', 'puedeG && cents === 0;'], // un $0 a secas queda «Gratis»
  [D, AS, '    if (rubroDe(cat)) return no(', '    if (false) return no('], // el camino genérico escribe en Auto y Hogar
  [D, AS, '      if (mal) return no(mal.es, mal.en);', ''], // se guarda un servicio que una opción deja en $0
  [D, AO, '    if (mal) return no(mal.es, mal.en);', ''], // y al bajar el precio de uno con opciones
  [D, 'apps/web/lib/total-servicio.ts', 'cambios.every((p) => p >= 0) ? 0 : null;', 'cambios.every((p) => p >= 0) ? 0 : 0;'], // la regla vuelve a recortar
  [D, 'apps/web/lib/visitas.ts', '  if (unit === null) return null;\n', ''], // el motor sigue sin total
  [D, 'apps/web/lib/viajes.ts', 'bags: 0, boxes: 0, tot: s.cents };', 'bags: 0, boxes: 0, tot: Math.max(0, s.cents) };'], // otro motor recorta un total
  [D, 'apps/web/lib/fiestas-reservas.ts', '  return { qty, horas, tot, dur, vis };', '  return { qty, horas, tot: Math.max(0, tot), dur, vis };'],
  [D, 'apps/web/app/(app)/n/[id]/Oficios.tsx', 'const conOp = totalSinRecorte(base, cambios)', 'const conOp = Math.max(0, base)'], // la ficha dice «Gratis» de un total que no vale
  [D, 'apps/web/lib/noche-reservas.ts', 'case when i.is_free then 0 else coalesce(i.deposit_cents, 0) end as dep', 'coalesce(i.deposit_cents, 0) as dep'], // una mesa gratis retiene
  [D, 'apps/web/lib/inscripciones.ts', 'case when i.is_free then 0 else coalesce(i.deposit_cents, 0) end as mat', 'coalesce(i.deposit_cents, 0) as mat'], // un curso gratis retiene
  // DG (0536) · el tope del depósito, por estado
  [D, 'apps/web/lib/visitas.ts', "    const auto = pol.auto, ymd = fecha(x.hoy, i);", "    const auto = pol.auto, ymd = fecha(x.hoy, i), tope = Math.floor(calc.cents / 3);"], // vuelve un tope escrito en el motor
  [D, 'apps/web/app/(app)/n/[id]/visita/Visita.tsx', '  const dep = warr ? 0 : depositoVer(op, sDep, total, auto ? null : v.casa);', '  let dep = warr ? 0 : depositoVer(op, sDep, total, auto ? null : v.casa); if (!auto && total > 100000) dep = Math.min(dep, total);'], // y en la pantalla
  [D, 'apps/web/lib/total-servicio.ts', 'if (L.some((r) => !r)) return "cero";', 'if (L.some((r) => !r)) return [];'], // un estado sin regla queda sin tope
  [D, 'apps/web/lib/total-servicio.ts', 'r.on && !!e && r.scope === e', 'r.scope === e'], // una regla apagada sigue contando
  [D, 'apps/web/lib/oficios-publico.ts', 'e?.neg, casa ? { estado: e?.casa } : null', 'e?.neg'], // el estado de la casa del cliente no cuenta
  [D, 'apps/web/lib/visitas.ts', 'await topesDeposito(c, negocio, casa?.id ?? null)', '[]'], // se retiene sin mirar la regla
  // 22 dic · la revisión de P: el código postal de ningún estado, «Gratis» en mesas y cursos, y el precio que cambió
  [D, 'apps/web/lib/visitas.ts', 'if (quien.cuenta && !warr && faltaZip(', 'if (false && faltaZip('], // un código postal inventado reserva sin depósito
  [D, 'apps/web/app/(app)/n/[id]/visita/Visita.tsx', ': zipM || compatCasa', ': compatCasa'], // la pantalla no lo dice al elegir la casa
  [D, M36, ' order by c.id limit 1), estado_de_zip3(p_zip))', ' order by c.id limit 1))'], // un vecino fuera de las ciudades de la app, sin estado
  [D, AS, '{ ...sinCobros(p?.a), dep: 0, plan_n: 0 }', 'sinCobros(p?.a)'], // una mesa o un curso «Gratis» no se guarda
  [D, 'apps/web/lib/total-servicio.ts', '(visto === true && !esGratis(s) ?', '(false ?'], // nadie avisa del precio nuevo
  [D, 'apps/web/lib/noche-reservas.ts', 'precioCambio(f.vistoGratis, s)', 'null as { es: string; en: string } | null'], // un motor no lo mira
  [D, 'apps/web/app/(app)/n/[id]/fiesta/Booking.tsx', 'vistoGratis: esGratis(s), ', ''], // una pantalla no lo manda
  [D, M36, 'revoke insert, update, delete on deposit_rules from tolatino_app;', ''], // la app puede cambiar la regla
  [D, 'apps/web/lib/total-servicio.ts', '  if (s.gratis) return 0;', '  if (false) return 0;'], // «Gratis» retiene depósito
  // 22 dic · A y B: el lote del panel
  [D, MN, 'updated_at = now() where ${w} and not ${SIN_PRECIO}`', 'updated_at = now() where ${w}`'], // A · «+$1» pone a $1.00 un plato que el dueño dejó sin precio
  [D, MN, "channels = '{dlv,pick}', updated_at = now() where ${w} and not ${CATALOGO_SIN_PRECIO}`", "channels = '{dlv,pick}', updated_at = now() where ${w}`"], // B · un producto a $0 tumba el lote entero
  [D, MN, 'return r.ok && fuera ? { ...r, fuera, aviso: pon() } : r;', 'return r;'], // A y B · nadie dice cuántas quedaron fuera
  // 22 dic · H: cada motor que reserva
  ...['citas-salud', 'fiestas-reservas', 'viajes', 'noche-reservas', 'inscripciones'].map((f) => [D, `apps/web/lib/${f}.ts`, ' and ${CON_PRECIO_CATALOGO("i")}`', '`']),
  // 22 dic · G: solo lo que el panel sabe editar
  [E, 'apps/web/lib/catalogo-kinds.ts', '(ed && (ed === "menu" ? main === "menu" : permitidos.includes("shop")) ? [ed] : [])', '(permitidos.includes("shop") ? ["shop" as const] : [])'], // plantillas de tienda en Belleza o Salud
  [E, AC, '"svc" : editorDe(x.cat);', '"svc" : (m?.mods ?? []).includes("shop") ? "shop" : null;'], // lo escrito a mano en Belleza cae en una tienda sin editor
  [E, AC, ' : t.mod === editorDe(cat)));', ' : true));'], // se sugiere un producto que nadie puede editar
  [E, AC, '.filter((i) => i.mod === "svc" || i.mod === editorDe(i.cat));', ';'], // «Lo que sigue» manda a una pantalla sin editor
  [E, PGN, 'const editor = editorDe(d.cat), menu', 'const editor = d.cat === "NEG-FOOD" ? "menu" as const : null, menu'], // el panel, por otra lista
  [E, MN, 'return editorDe(k ?? "") ?? "menu";', 'return k === "NEG-MERC" ? "shop" : "menu";'], // las acciones, por otra lista
  [E, 'scripts/catalogo/generar.mjs', '[EDITOR] : [])];', '[EDITOR] : MOD.mods.includes("shop") ? ["shop"] : [])];'], // el generador admite más
  // puntoBaseNuncaExacto
  [P, PA, 'conBase = autoCasa || hogarCasa;', 'conBase = autoCasa;'], // H-3 · el oficio de Hogar a domicilio, con su casa exacta
  [P, PA, 'if (hogarCasa && !pt) throw', 'if (false) throw'], // H-3 · Hogar a domicilio publicado sin punto y sin decirlo
  [P, PA, 'op === "home" || conBase, zona, tel,', 'op === "home", zona, tel,'], // el taller a domicilio con su casa exacta en el mapa
  [P, PA, 'op === "casa" ? null : d.addr.trim() || null', 'd.addr.trim() || null'], // guarda la dirección de su casa
  [P, PT, 'when ${x}.works_from_home then round(st_y(${x}.geo::geometry) / ${ZONA_GRADOS}) * ${ZONA_GRADOS}', 'when ${x}.works_from_home then st_y(${x}.geo::geometry)'], // sin redondeo
  [P, 'apps/web/app/admin/acciones-negocios.ts', 'if (casa) return E2(', 'if (false) return E2('], // H-3 · el equipo escribe la calle de su casa
  [P, AD, "category_id in ('NEG-AUTO', 'NEG-HOGAR')", "category_id = 'NEG-AUTO'"], // H-3 · Hogar guarda la calle de su casa
  [P, AD, 'const address = b.casa ? null : `${calle}, ${zip}`;', 'const address = `${calle}, ${zip}`;'], // «Dirección y mapa» guarda su casa
  [P, AD, "(category_id in ('NEG-AUTO', 'NEG-HOGAR') and (works_from_home or operation = 'casa')) as casa", "false as casa"], // no distingue al taller a domicilio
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
