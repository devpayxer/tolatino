// Prueba al revés de alcoholVentaDecidida (9al-5 · plan alcohol.md §4, §5 y §9; BQ): LA decisión de venta de alcohol. Cada caso mete un defecto en la última
// definición de lo que cuida (0442, lib/pedir.ts, lib/mercado.ts, lib/merc-publico.ts, lib/alcohol-venta.ts): un motivo que deja de preguntar a su fuente,
// los motivos fuera de orden, un parámetro que lo salte, las líneas que deciden filtradas, el candado o sus llaves abiertos, un disparador que ya no exige
// (sin levantar, que nunca corre, que sale antes, que no vuelve a decidir al cambiar la cantidad), la app que retiene sin preguntar, que filtra con otro
// predicado, el cupón que toma el alcohol, leer() que inventa «sin alcohol», decidirAlcohol que manda [] o el sustituto que no vuelve a decidir. El guardián
// tiene que fallar con SU mensaje (y solo con ese); después se restaura y vuelve a quedar limpio.
// De punta a punta: pruebas/e2e/alc9al5edad.cjs, alc9al5horas.cjs, alc9al5direccion.cjs y alc9al5recorrido.cjs.
// Corre el guardián integrado (node guardianes/run.mjs --solo alcoholVentaDecidida) si ya está en run.mjs; si no, el fragmento
// (guardianes/fragmentos/alcohol-venta.mjs), que imprime con el mismo formato.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const { archivoUltimaFn } = require('../lib/ultima-fn.cjs');
const R = ENT.RAIZ, G = 'alcoholVentaDecidida';
const M442 = 'packages/db/migrations/0442_alcohol_venta.sql', M443 = 'packages/db/migrations/0443_alcohol_entrega.sql';
// 9al-7 · 0444 redefine (misma firma, mismo cuerpo, más la pausa del equipo) la decisión, la venta del negocio y el artículo: sus casos van a 0444.
const M444 = 'packages/db/migrations/0444_alcohol_avisos_colas.sql';
// Lo que cuida vive en 0442 (alcohol_quien_lleva, en 0443; las tres que pausa el equipo, en 0444): si una migración posterior redefine una de sus
// funciones, los casos tienen que ir a ESA (se avisa en vez de probar la vieja).
for (const [fn, donde] of [['alcohol_puede_vender', M444], ['alcohol_puede_vender_op', M442], ['alcohol_negocio_venta', M444], ['alcohol_articulo_ok', M444], ['alcohol_vendible', M442],
  ['alcohol_candado_produccion', M442], ['platform_config_alcohol_abogado', M442], ['operations_alcohol_edad', M442], ['operations_alcohol_atar', M442], ['operations_alcohol_congelar', M442],
  ['operation_lines_alcohol', M442], ['operation_lines_alcohol_venta', M442], ['alcohol_quien_lleva', M443]]) { // 0443 (9al-6) la reemplaza con la RAMP: sus casos van allí
  const f = archivoUltimaFn(fn);
  if (f !== donde) { console.log(`  ✗ ${fn} se redefine en ${f}: lleva los casos de ${G} a ese archivo`); process.exit(1); }
}
const P = 'apps/web/lib/pedir.ts', MER = 'apps/web/lib/mercado.ts', AV = 'apps/web/lib/alcohol-venta.ts', PUB = 'apps/web/lib/merc-publico.ts';
const CM = 'apps/web/lib/alcohol-comun.ts', VP = 'apps/web/lib/visible-publico.ts', NV = 'apps/web/lib/novedades.ts', AP = 'apps/web/lib/apartados.ts';
// 14 dic · Integrado = método en run.mjs o fragmento que run.mjs engancha solo (cargarFragmentos): las dos formas corren con --solo.
const integrado = ((t) => new RegExp(`\\n  ${G}\\(\\) \\{`).test(t) || /\nawait cargarFragmentos\(\);\n/.test(t))(fs.readFileSync(path.join(R, 'guardianes/run.mjs'), 'utf8'));
const ORDEN = integrado ? `node guardianes/run.mjs --solo ${G}` : 'node guardianes/fragmentos/alcohol-venta.mjs';
let bien = 0, total = 0;
const caso = (ok, que, extra = '') => { total++; if (ok) bien++; console.log(`  ${ok ? '✓' : '✗'} ${que}${extra ? ' → ' + extra : ''}`); };
// [archivo, texto que se cambia (aparece UNA vez), por qué, mensaje que tiene que salir]
const casos = [
  // Los 12 motivos, cada uno sin su fuente.
  [M444, "  if alcohol_candado_produccion() then\n", "  if false and alcohol_candado_produccion() then\n", "saltar el candado de producción", "lo primero con alcohol es el candado de producción"],
  [M444, "  if b.id is null or not flag_en_ciudad('alcohol.venta', b.city_id) then\n", "  if b.id is null then\n", "vender con la bandera apagada", "apagado: la bandera alcohol.venta"],
  [M444, "  if lic is not null and prog is not null and alcohol_licencia_vigente(b.id, prog) is distinct from lic then lic := null; end if;\n", "", "programado con la licencia vencida a esa hora", "licencia: también a la hora del pedido programado"],
  [M444, " or not coalesce(nr.vende, false) then\n", " then\n", "vender sin que el negocio lo encienda", "negocio: que el negocio la haya encendido"],
  [M444, "  if b.category_id not in ('NEG-FOOD', 'NEG-MERC', 'NEG-NOCHE') or not coalesce(nr.vende, false) then\n", "  if not coalesce(nr.vende, false) then\n", "vender en cualquier categoría (la decisión)", "negocio: la categoría del negocio"],
  [M444, "   where a.q < 1 or a.q <> trunc(a.q) or not alcohol_articulo_ok(a.item, b.id, r.id, al.permiso_vino, al.permiso_rtd);\n", "   where a.q < 1 or a.q <> trunc(a.q);\n", "vender un artículo que no cumple", "articulo: alcohol_articulo_ok por línea"],
  [M444, "   where a.q < 1 or a.q <> trunc(a.q) or not", "   where a.q < 1 or not", "vender media cerveza", "articulo: alcohol_articulo_ok por línea"],
  [M444, "    if x.total > alcohol_limite_ml(r.id, x.clase, al.permiso_vino, al.permiso_rtd) then\n", "    if false then\n", "pasar el límite por pedido", "limite: alcohol_limite_ml por clase"],
  [M444, "  if not alcohol_en_horas(r.id, al.permiso_domingo, ahora, b.tz) then\n", "  if false then\n", "vender fuera de horas", "hora: alcohol_en_horas ahora"],
  [M444, "  if r.solo_tarjeta and p_pago is distinct from 'tarjeta' then\n", "  if false then\n", "pagar en efectivo con solo tarjeta", "pago: solo con tarjeta"],
  [M444, "  if p_user is null or not edad_21_vigente(p_user) then\n", "  if p_user is null then\n", "vender sin 21+", "edad: edad_21_vigente de la persona"],
  [M444, "    if not nr.entrega_equipo or not flag_en_ciudad('alcohol.entrega', b.city_id) or alcohol_quien_lleva(b.id, clases) is null then\n", "    if not nr.entrega_equipo then\n", "a domicilio sin bandera ni quién lo lleve", "modo: a domicilio con el equipo"],
  [M444, "                      else alcohol_direccion_prohibida(d.geo, d.zip, d.state, d.geo_quality) end;\n", "                      else null end;\n", "entregar en una zona sin entrega", "direccion: alcohol_direccion_prohibida"],
  [M444, "case when not found or d.state is null then", "case when not found then", "una dirección sin estado guardado", "direccion: sin dirección o sin estado guardado"],
  [M444, "    if prohibida is null and d.state is distinct from d.estado_ciudad then prohibida := jsonb_build_object('motivo', 'ubicacion', 'zona', null, 'nombre', null); end if;\n", "", "un estado que no es el de su ciudad", "direccion: el estado guardado tiene que ser el de su ciudad"],
  [M444, "  if r.un_pedido_activo and exists (select 1 from operations o where o.user_id = p_user and", "  if r.un_pedido_activo and exists (select 1 from operations o where o.user_id = o.user_id and", "el pedido activo de cualquiera", "activo: un pedido con alcohol a la vez"],
  // Las líneas que deciden, el orden y la firma.
  [M444, "   where (i.age_min > 0 or i.alcohol_class is not null or i.restricted = 'alcohol');\n", "   where false;\n", "ninguna línea decide (where false)", "las líneas que deciden son TODAS"],
  [M444, "   where (i.age_min > 0 or i.alcohol_class is not null or i.restricted = 'alcohol');\n", "   where (i.alcohol_class is not null);\n", "solo lo clasificado decide", "las líneas que deciden son TODAS"],
  [M442, "from operation_lines l where l.operation_id = o.id and l.item_id is not null and l.status = 'ok'),", "from operation_lines l where false),", "al confirmar, la operación sin sus líneas", "alcohol_puede_vender_op decide con TODAS las líneas vivas"],
  [M444, "  -- 1 · produccion\n", "  -- 1 · produccion\n  if p_excluir = -1 then return jsonb_build_object('ok', false, 'motivo', 'activo'); end if;\n", "un motivo antes de su turno", "el motivo «activo» salió de su orden"],
  [M444, "p_cuando timestamptz, p_excluir bigint)\n  returns jsonb", "p_cuando timestamptz, p_excluir bigint, p_saltar boolean default false)\n  returns jsonb", "un parámetro para saltar", "cambió de firma"],
  // El candado, sus dos llaves y las banderas.
  [M442, "c.key = 'alcohol.abogado_ok')\n$$", "c.key like 'alcohol.%')\n$$", "cualquier llave abre el candado", "alcohol_candado_produccion: cerrado fuera del sandbox"],
  [M442, "'platform_config'::regclass), 'member') then\n", "'platform_config'::regclass), 'usage') then\n", "la app escribe las llaves", "solo las escribe el dueño de platform_config"],
  [M442, "in ('alcohol.abogado_ok', 'entorno') or (tg_op = 'UPDATE' and old.key in ('alcohol.abogado_ok', 'entorno'))", "in ('alcohol.abogado_ok') or (tg_op = 'UPDATE' and old.key in ('alcohol.abogado_ok'))", "la app cambia «entorno» (abre el candado sin abogado)", "las dos llaves del candado"],
  [M442, "select tolatino_privilegios();\n", "insert into platform_config (key, value) values ('alcohol.abogado_ok', 'true');\nselect tolatino_privilegios();\n", "una migración abre el candado", "una migración pone alcohol.abogado_ok"],
  [M442, "select tolatino_privilegios();\n", "update feature_flags set enabled = true where key = 'alcohol.venta';\nselect tolatino_privilegios();\n", "una migración enciende la venta", "una migración enciende alcohol.venta"],
  [AV, "const ID = /^\\d{1,18}$/;\n", "const ID = /^\\d{1,18}$/;\nexport const sandbox = () => db().query(`update platform_config set value = '\"pruebas\"' where key = 'entorno'`);\n", "la app escribe «entorno»", "la app escribe la llave entorno"],
  [AV, "const ID = /^\\d{1,18}$/;\n", "const ID = /^\\d{1,18}$/;\nexport const ABOGADO = \"alcohol.abogado_ok\";\n", "la app nombra la llave del abogado", "la app nombra la llave alcohol.abogado_ok"],
  // El catálogo.
  [M444, "  if not flag_en_ciudad('alcohol.venta', bz.city_id) then return; end if;\n", "", "el catálogo sin la bandera", "alcohol_negocio_venta no revisa la bandera"],
  [M444, "bz.category_id not in ('NEG-FOOD', 'NEG-MERC', 'NEG-NOCHE')", "bz.category_id not in ('NEG-FOOD', 'NEG-MERC', 'NEG-NOCHE', 'NEG-SALUD')", "el catálogo de otra categoría (una farmacia)", "alcohol_negocio_venta no revisa la categoría"],
  [M444, "  select coalesce((\n    select i.business_id = p_business and i.removed_at is null and i.status = 'live' and i.sell and not i.in_store_only\n       and i.restricted = 'alcohol' and i.age_min = 21 and i.alcohol_class is not null and i.alcohol_ml is not null\n       and coalesce(i.shop_kind, 'unid') <> 'peso' and not i.ebt\n       and alcohol_limite_ml(p_rule, i.alcohol_class, p_vino, p_rtd) > 0\n      from items i where i.id = p_item), false)\n", "  select p_item is not null\n", "alcohol_articulo_ok vacía", "alcohol_articulo_ok perdió una condición"],
  [M444, "       and coalesce(i.shop_kind, 'unid') <> 'peso' and not i.ebt\n", "       and not i.ebt\n", "alcohol por peso", "alcohol_articulo_ok perdió una condición"],
  [M442, "cross join lateral alcohol_negocio_venta(i.business_id) v", "cross join lateral (select 1::bigint as regla, true as vino, true as rtd) v", "el artículo suelto sin la venta del negocio", "alcohol_vendible (un artículo suelto)"],
  // La base lo vuelve a exigir.
  [M442, "    raise exception 'alcohol: el pedido % no se puede vender (%)', new.operation_id, coalesce(d->>'motivo', '?') using errcode = '23514', hint = 'alc_venta';\n", "    null;\n", "al confirmar, un «no» que no levanta", "operation_lines_alcohol_venta: cada línea vuelve a preguntar"],
  [M442, "  d := alcohol_puede_vender_op(new.operation_id);\n", "  if true then return null; end if;\n  d := alcohol_puede_vender_op(new.operation_id);\n", "al confirmar, salir sin preguntar", "operation_lines_alcohol_venta: cada línea vuelve a preguntar"],
  [M442, "  for each row when (new.alcohol_class is not null and new.status = 'ok') execute function operation_lines_alcohol_venta();", "  for each row when (false) execute function operation_lines_alcohol_venta();", "el disparador diferido que nunca corre", "falta el disparador operation_lines_alcohol_venta"],
  [M442, "  for each row when (new.alcohol_class is not null and new.status = 'ok') execute function operation_lines_alcohol_venta();", "  for each row when (new.alcohol_class is not null) execute function operation_lines_alcohol_venta();", "una línea que sale (vuelta sin ID) vuelve a decidir y el pedido no cierra", "falta el disparador operation_lines_alcohol_venta"],
  [M442, "after insert or update of qty, item_id, status on operation_lines deferrable", "after insert on operation_lines deferrable", "cambiar la cantidad sin volver a decidir", "falta el disparador operation_lines_alcohol_venta"],
  [M442, "    from operations o where o.id = p_op\n", "    from operations o where o.id = p_op and current_setting('tl.alc_venta', true) is null\n", "la marca «ya decidido» que la app podría escribir", "vuelve la marca tl.alc_venta"],
  [M442, "or i.restricted = 'alcohol') and i.alcohol_class is null then\n", "or i.restricted = 'alcohol') and i.alcohol_class is null and false then\n", "un 21+ sin clase entra (and false)", "operation_lines_alcohol: un 21+ sin clase nunca entra"],
  [M442, " and a.operation_id is null and a.user_id = new.user_id;\n", " and a.operation_id is null;\n", "atar la declaración de otra persona", "operations_alcohol_atar ata la declaración de ESA persona"],
  [M442, "  if new.alcohol_license_id is null or new.alcohol_license_id is distinct from alcohol_licencia_vigente(new.business_id, now()) then\n", "  if new.alcohol_license_id is null then\n", "la operación con otra licencia", "operations_alcohol_edad no exige la licencia vigente"],
  [M442, "  if new.user_id is null or not edad_21_vigente(new.user_id) then\n", "  if new.user_id is null then\n", "la operación con alcohol sin 21+", "operations_alcohol_edad no exige 21+"],
  [M442, "  if new.kind not in ('order', 'market_order') then\n", "  if true then return new; end if;\n  if new.kind not in ('order', 'market_order') then\n", "la operación sale antes de exigir (if true then return new)", "operations_alcohol_edad sale antes de exigir"],
  [M442, "    if old.alcohol then return new; end if;\n", "    return new;\n", "ponerle alcohol después", "operations_alcohol_edad no exige que no se le pone alcohol después"],
  [M442, "create or replace function operations_alcohol_congelar() returns trigger language plpgsql as $$\nbegin\n", "create or replace function operations_alcohol_congelar() returns trigger language plpgsql as $$\nbegin\n  if acceso_es_dueno() then return new; end if;\n", "la dueña de la base cambia la licencia del pedido", "operations_alcohol_congelar: la licencia"],
  [M442, "before update of alcohol_license_id, alcohol_rule_id, alcohol_ml, alcohol_attestation_id on operations", "before update of alcohol_license_id on operations", "cambiar la regla o los ml del pedido sin disparador", "falta el disparador operations_alcohol_congelar"],
  // Quién lo lleva.
  [M443, "delivery_drivers d where d.business_id = p_business and d.kind = 'fixed' and d.status = 'active' and d.user_id is not null\n                              and repartidor_puede_alcohol(d.user_id, p_business))", "delivery_drivers d where d.business_id = p_business and d.status = 'active' and d.user_id is not null\n                              and repartidor_puede_alcohol(d.user_id, p_business))", "contar un independiente", "alcohol_quien_lleva solo cuenta repartidores fijos"],
  [M443, "                              and repartidor_puede_alcohol(d.user_id, p_business))\n              then 'repartidor' end", "                              )\n              then 'repartidor' end", "llevarlo sin la constancia RAMP", "solo un repartidor del negocio con la RAMP vigente"],
  [M443, "create or replace function alcohol_quien_lleva(p_business text, p_clases text[])", "create or replace function alcohol_quien_lleva(p_business text) returns text language sql stable as $$ select 'repartidor' $$;\ncreate or replace function alcohol_quien_lleva(p_business text, p_clases text[])", "otra firma de quién lo lleva", "alcohol_quien_lleva tiene una sola firma"],
  // EL predicado y el catálogo de la app.
  [CM, "or ${a}.alcohol_class is not null or ${a}.restricted = 'alcohol', false)`;", "or ${a}.alcohol_class is not null, false)`;", "«es alcohol» sin lo marcado alcohol", "esAlcoholSql no es EL predicado"],
  [CM, "`coalesce(${a}.age_min > 0 or ${a}.alcohol_class is not null or ${a}.restricted = 'alcohol', false)`", "`(${a}.age_min > 0 or ${a}.alcohol_class is not null or ${a}.restricted = 'alcohol')`", "«es alcohol» que puede ser null (esconde el pan)", "esAlcoholSql no es EL predicado"],
  [AV, "(av.regla is not null and alcohol_articulo_ok(${a}.id, ${a}.business_id, av.regla, av.vino, av.rtd))", "(av.regla is not null)", "el catálogo sin alcohol_articulo_ok", "alcoholOkSql y VENTA_NEGOCIO_SQL"],
  [P, "i.age_min as edad,", "i.age_min as edad, i.age_min = 0 as sin_edad,", "otro filtro de edad en el menú", "un filtro de alcohol que no pasa por esAlcoholSql"],
  [P, "nosell: !i.sell || i.tienda || !i.alc_ok || i.tax === null,", "nosell: !i.sell || i.tienda || i.tax === null,", "el menú deja pedir el alcohol que no se vende", "el menú (menuPublico y crearPedido)"],
  // El cupón.
  [P, "const baseCupon = L.filter((x) => !x.it.es_alc).reduce(", "const baseCupon = L.filter(() => true).reduce(", "filtro () => true", "el cupón toma solo lo que no es alcohol"],
  [P, "cuponDe(c, b.id, p.cupon, userId, baseCupon)", "cuponDe(c, b.id, p.cupon, userId, sub)", "el cupón toma el subtotal con alcohol", "el cupón toma solo lo que no es alcohol"],
  [P, "const tax = impuestoConDescuento(impNoAlcohol, baseCupon, desc) + impAlcohol;", "const tax = impuestoConDescuento(impNoAlcohol + impAlcohol, sub, desc);", "el descuento rebaja el impuesto del alcohol", "el cupón toma solo lo que no es alcohol"],
  // La app: comida.
  [P, "    if (!AL.ok) { await c.query(\"rollback\"); return no(AL.msg.es,", "    if (AL.ok === null) { await c.query(\"rollback\"); return no(AL.msg.es,", "seguir aunque diga que no", "crearPedido: si la decisión dice que no"],
  [P, "numero: num, alcohol: conAlcohol, cartera, regla:", "numero: num, cartera, regla:", "retener sin el vendedor", "crearPedido pasa alcohol a retenerPedido"],
  [P, "insert into operations (alcohol, alcohol_license_id,", "insert into operations (alcohol_license_id,", "el alcohol fuera del INSERT", "crearPedido pone alcohol en el INSERT"],
  [P, "    if (conAlcohol && modo === \"delivery\"", "    if (false && modo === \"delivery\"", "alcohol en la puerta", "no se deja en la puerta"],
  [P, "    const A = errorAlcohol(e);\n    if (A) return no(A.es, A.en, { alcohol: { motivo: A.motivo, items: [] } });\n", "", "lo que la base rechaza al confirmar es un 500", "crearPedido: lo que la base rechaza al confirmar"],
  // La app: mercado.
  [MER, "    const AL = await decidirAlcohol(c, {", "    const AL = await (async (..._: unknown[]) => ({ ok: true as const, alcohol: false as const }))(c, {", "el mercado retiene sin preguntar", "crearPedidoMercado pregunta decidirAlcohol"],
  [MER, "lineas: L.map((x) => ({ item: x.it.id, q: x.q })), modo,", "lineas: L.filter((x) => x.it.tax > 0).map((x) => ({ item: x.it.id, q: x.q })), modo,", "el mercado decide con parte del carrito", "crearPedidoMercado manda a decidirAlcohol TODAS"],
  [MER, "tipo: \"merc\", alcohol: conAlcohol, regla:", "tipo: \"merc\", regla:", "el mercado retiene sin el vendedor", "crearPedidoMercado pasa alcohol a retenerPedido"],
  [MER, "(i.sell and not i.in_store_only and ${alcoholOkSql(\"i\")} and i.status = 'live' and not ${AGOTADO_SQL(\"i\", \"$2\")})", "(i.sell and not i.in_store_only and true and i.status = 'live' and not ${AGOTADO_SQL(\"i\", \"$2\")})", "opciones del mercado con alcohol que no se vende", "los dos filtros del mercado"],
  [MER, "(i.sell and not i.in_store_only and ${alcoholOkSql(\"i\")} and i.status = 'live' and not ${AGOTADO_SQL(\"i\", \"$3\")})", "(i.sell and not i.in_store_only and true and i.status = 'live' and not ${AGOTADO_SQL(\"i\", \"$3\")})", "pedir en el mercado alcohol que no se vende", "los dos filtros del mercado"],
  [MER, " and ${alcoholOkSql(\"items\")}))", " and true))", "sustituto de alcohol que no se vende", "un sustituto de alcohol solo si la base lo vende"],
  [MER, "      if (!A.ok) throw new SinAlcohol(A.msg);\n", "", "el sustituto sin volver a decidir", "aceptar un sustituto de alcohol vuelve a decidir"],
  [MER, "      ...(aNombreDe ? { aNombreDe } : {}) });\n", "      });\n", "el extra por peso a otro vendedor", "el extra por peso se retiene a nombre del mismo vendedor"],
  [MER, "    const A = errorAlcohol(e);\n    if (A) return { ...no(A.es, A.en), alcohol: { motivo: A.motivo, items: [] } };\n", "", "el mercado: lo que la base rechaza al confirmar es un 500", "crearPedidoMercado: lo que la base rechaza al confirmar"],
  [PUB, "i.in_store_only or not i.sell or not ao.ok or ", "i.in_store_only or not i.sell or ", "la tienda pública vende el alcohol que no se vende", "la tienda pública pinta el alcohol"],
  // decidirAlcohol, leer() y la edad.
  [AV, "JSON.stringify(lineas), p.modo", "JSON.stringify([]), p.modo", "decidirAlcohol manda []", "decidirAlcohol manda a la base las líneas tal como vienen"],
  [AV, "&& Number.isFinite(l.q)).map(", "&& Number.isInteger(l.q) && l.q > 0).map(", "decidirAlcohol se calla la media cerveza", "decidirAlcohol manda a la base las líneas tal como vienen"],
  [AV, "  if (UUID.test(p.userId)) await c.query(`select pg_advisory_xact_lock(hashtext('alcohol-activo:' || $1))`, [p.userId]);\n", "", "dos pedidos «activos» a la vez (sin candado)", "decidirAlcohol toma el candado de la persona"],
  [AV, "  if (x.ok === true && x.alcohol !== true) return { ok: true, alcohol: false };", "  if (x.alcohol !== true) return { ok: true, alcohol: false };", "leer() trata todo como sin alcohol", "leer(): «sin alcohol» solo si la base lo dijo"],
  [AV, "esMotivoAlcohol(x.motivo) ? x.motivo : \"produccion\";", "esMotivoAlcohol(x.motivo) ? x.motivo : \"edad\";", "lo que no se entiende pide la edad", "leer(): «sin alcohol» solo si la base lo dijo"],
  [AV, "if (typeof fecha !== \"string\" || !FECHA.test(fecha)) return", "if (typeof fecha !== \"string\") return", "adivinar la fecha", "solo como AAAA-MM-DD"],
  [AV, "and ${esAlcoholSql(\"i\")}) as alc", "and i.alcohol_class is not null) as alc", "la edad solo para lo clasificado", "edadAlPedir pregunta la edad por EL predicado"],
  [VP, " and not coalesce(${i}.age_min > 0 or ${i}.alcohol_class is not null or ${i}.restricted = 'alcohol', false) and ${i}.status = 'live'`;", " and ${i}.status = 'live'`;", "la tienda pública vende alcohol (restricted sin 21+)", "ARTICULO_TIENDA_VIVO deja pasar alcohol"],
  [VP, "${i}.alcohol_class is not null or ${i}.restricted = 'alcohol', false) and ${i}.status = 'live'`;", "${i}.alcohol_class is not null, false) and ${i}.status = 'live'`;", "la tienda con otro predicado (sin restricted)", "ARTICULO_TIENDA_VIVO deja pasar alcohol"],
  [VP, "export const PLATO_VIVO =", 'import { esAlcoholSql } from "./alcohol-venta";\nexport const PLATO_VIVO =', "la ficha pública carga lo del servidor (alcohol-venta)", "la ficha pública no carga lib/alcohol-venta.ts"],
  [NV, 'import { esAlcoholSql } from "./alcohol-comun";', 'import { esAlcoholSql } from "./alcohol-venta";', "novedades toma «es alcohol» de alcohol-venta", "esAlcoholSql se importa de lib/alcohol-comun.ts"],
  [AV, "export { esAlcoholSql };", "export const esAlcoholSql = (a: string) => `(${a}.alcohol_class is not null)`;", "una segunda definición de «es alcohol» en alcohol-venta", "esAlcoholSql vive solo en lib/alcohol-comun.ts"],
  [NV, ' and not ${esAlcoholSql("items")} and removed_at is null and (module', " and removed_at is null and (module", "una oferta en un artículo de alcohol", "guardarNovedad pone una oferta en un artículo de alcohol"],
  [NV, ' and not ${esAlcoholSql("i")} and (i.module', " and (i.module", "el editor de ofertas ofrece alcohol", "itemsNovedad ofrece alcohol"],
  [AP, ' and not ${esAlcoholSql("items")} and status = \'live\' order by items.id for update', " and status = 'live' order by items.id for update", "un apartado guarda alcohol", "un apartado guarda alcohol"],
  [AV, "  if (!h.startsWith(\"alc_\")) return null;\n", "", "errorAlcohol traduce cualquier error", "errorAlcohol traduce las pistas alc_*"],
];
const correr = () => {
  try { execSync(ORDEN, { cwd: R, stdio: 'pipe' }); return []; }
  catch (e) { return String(e.stderr).split('\n').filter((x) => x.trim().startsWith(`[${G}]`)); }
};
console.log(`al revés de ${G} con: ${ORDEN}`);
const limpio0 = correr();
if (limpio0.length) { console.log(`  ✗ el guardián ya falla ANTES de meter defectos: ${limpio0[0].trim().slice(0, 200)}`); process.exit(1); }
for (const [f, a, b, que, msg] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8');
  const veces = orig.split(a).length - 1;
  if (veces !== 1) { total++; console.log(`  ✗ «${que}»: el texto a cambiar aparece ${veces} veces en ${f} (tiene que ser una): ${a.trim().slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let lineas; try { lineas = correr(); } finally { fs.writeFileSync(ruta, orig); }
  const l = lineas.find((x) => x.includes(msg));
  const otros = lineas.filter((x) => !x.includes(msg));
  // Rojo por SU motivo (y solo por ese) y verde al deshacer.
  const despues = correr();
  caso(!!l && !otros.length && !despues.length, `${G} al revés (${path.basename(f)}: «${que}»)`,
    !l ? (lineas.length ? 'otro mensaje: ' + lineas[0].trim().slice(0, 160) : 'el guardián no falló')
      : otros.length ? 'además falló por otro motivo: ' + otros[0].trim().slice(0, 160)
        : despues.length ? 'al deshacer sigue rojo: ' + despues[0].trim().slice(0, 160) : l.trim().slice(0, 200));
}
let limpio = true;
if (!require('../lib/alreves-fin.cjs')(R, { mostrar: true })) limpio = false;
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === total && limpio ? 0 : 1);
