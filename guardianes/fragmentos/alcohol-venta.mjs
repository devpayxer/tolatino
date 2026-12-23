// 9al-5 (BQ; plan docs/diseno/plan/alcohol.md §4, §5 y §9) · Fragmento del guardián alcoholVentaDecidida: LA decisión de venta (alcohol_puede_vender, 0442)
// y quién la pregunta. Lo integra Fable en guardianes/run.mjs como método, igual que alcoholLicencia; mientras tanto corre solo:
// «node guardianes/fragmentos/alcohol-venta.mjs» (sale 1 con las líneas «[alcoholVentaDecidida] …», el mismo formato de run.mjs).
// Al revés: pruebas/alreves/alrevesAlcoholVenta.cjs (usa run.mjs --solo alcoholVentaDecidida si ya está integrado).
// Se engancha solo: guardianes/run.mjs carga cada .mjs de guardianes/fragmentos y registra su única función exportada (14 dic).
//
// Afirma:
// (1) La ÚLTIMA alcohol_puede_vender tiene la firma de 0442 (solo datos del pedido) y devuelve sus 12 motivos EN ESTE ORDEN: produccion, apagado, licencia,
//     negocio, articulo, limite, hora, pago, edad, modo, direccion, activo; el primero es el candado y cada motivo pregunta a su fuente. Las líneas que
//     deciden son las de EL predicado de «es alcohol» (de 21+, con clase o marcado alcohol); la categoría del negocio; la cantidad entera; el estado
//     guardado de la dirección contra el de su ciudad. alcohol_puede_vender_op pregunta con las líneas vivas de la operación.
// (2) El candado: legal_entorno() <> 'pruebas' y sin la llave alcohol.abogado_ok; las DOS llaves (alcohol.abogado_ok y entorno) solo las escribe el dueño
//     de la tabla, ninguna migración pone la de abogado, nada en apps/web escribe ninguna de las dos; las banderas nacen apagadas y ninguna migración las
//     enciende.
// (3) El catálogo: alcohol_negocio_venta (los motivos 1 a 4 de UN negocio, una vez por consulta) y alcohol_articulo_ok por fila, con su cuerpo entero;
//     alcohol_vendible usa las dos.
// (4) La base lo vuelve a exigir: operations_alcohol_edad (21+, licencia, regla; no se le pone alcohol después), operations_alcohol_atar (la declaración de
//     ESA persona), operations_alcohol_congelar (licencia, regla, ml y declaración no cambian), operation_lines_alcohol (21+ sin clase nunca; alcohol solo
//     en una operación con alcohol), operation_lines_alcohol_venta (diferida: al insertar y al cambiar cantidad, artículo o estado; siempre pregunta y
//     siempre levanta; una línea que sale —out, removed— no vuelve a decidir), business_alcohol_rules de solo inserción; nadie los quita.
// (5) alcohol_quien_lleva: una sola firma (text, text[]); solo repartidores FIJOS del negocio y nunca con la regla que exige RAMP (hasta 0443).
// (6) La app: EL predicado de TypeScript (esAlcoholSql) es el mismo de la base, nunca null; el menú, el mercado (opciones, al pedir, sustitutos) y la tienda
//     pública filtran con él y con alcoholOkSql (la venta del negocio una vez por consulta); el cupón no toma el alcohol; crearPedido y crearPedidoMercado
//     preguntan decidirAlcohol ANTES de retener, deshacen si no, pasan alcohol a retenerPedido, lo ponen en el INSERT y traducen lo que la base rechaza al
//     confirmar (errorAlcohol); aceptar un sustituto de alcohol vuelve a decidir; el extra por peso pasa aNombreDe; decidirAlcohol manda las líneas tal
//     cual con el candado de la persona; leer() no inventa «sin alcohol» y lo que no se entiende no vende; la fecha entra solo AAAA-MM-DD; la tienda
//     (ARTICULO_TIENDA_VIVO), las ofertas (novedades) y los apartados excluyen alcohol con EL predicado.
export const NOMBRE = "alcoholVentaDecidida";

export const MOTIVOS_EN_ORDEN = ["produccion", "apagado", "licencia", "negocio", "articulo", "limite", "hora", "pago", "edad", "modo", "direccion", "activo"];
// EL predicado de «es alcohol» (0442, las líneas que deciden; lib/alcohol-comun.ts › esAlcoholSql es el mismo con su alias).
export const ES_ALCOHOL = "i.age_min > 0 or i.alcohol_class is not null or i.restricted = 'alcohol'";
// La llave «entorno» (la que decide legal_entorno y, con ella, el candado) escrita en un texto de la app.
const LLAVE_ENTORNO = /'entorno'|"entorno"/;

export function alcoholVentaDecidida({ readFileSync, readdirSync, existsSync, falla, ultimaFn, sinComent }) {
  const G = NOMBRE, DIR = "packages/db/migrations", M442 = `${DIR}/0442_alcohol_venta.sql`;
  if (!existsSync(M442)) return falla(G, M442, 0, "(venta) falta la migración de la decisión de venta (0442)");
  const migs = readdirSync(DIR).filter((x) => x.endsWith(".sql")).sort();
  const sinSqlComent = (t) => t.replace(/--.*$/gm, "");
  const todo = migs.map((f) => sinSqlComent(readFileSync(`${DIR}/${f}`, "utf8"))).join("\n");
  const despues = migs.filter((f) => f > "0442").map((f) => sinSqlComent(readFileSync(`${DIR}/${f}`, "utf8"))).join("\n");
  const sp = (t) => sinSqlComent(t ?? "").replace(/\s+/g, " ");
  const todoSp = todo.replace(/\s+/g, " ");

  // ── (1) LA decisión ──
  const firmas = [...todo.matchAll(/create or replace function alcohol_puede_vender\(([^)]*)\)/g)];
  const firma = firmas.length ? firmas[firmas.length - 1][1].replace(/\s+/g, " ").trim() : "";
  if (firma !== "p_business text, p_user uuid, p_lineas jsonb, p_modo text, p_pago text, p_direccion uuid, p_cuando timestamptz, p_excluir bigint")
    falla(G, M442, 0, `(venta) alcohol_puede_vender cambió de firma (${firma || "no está"}): solo datos del pedido, ningún parámetro que salte un motivo`);
  const pv = sp(ultimaFn("alcohol_puede_vender"));
  if (!pv) return falla(G, M442, 0, "(venta) falta alcohol_puede_vender");
  let antes = -1;
  for (const m of MOTIVOS_EN_ORDEN) {
    const i = pv.indexOf(`'motivo', '${m}'`);
    if (i < 0) { falla(G, M442, 0, `(venta) alcohol_puede_vender ya no devuelve el motivo «${m}»`); continue; }
    if (i < antes) falla(G, M442, 0, `(venta) alcohol_puede_vender: el motivo «${m}» salió de su orden (produccion, apagado, licencia, negocio, articulo, limite, hora, pago, edad, modo, direccion, activo)`);
    antes = Math.max(antes, i);
  }
  const VACIO = "if jsonb_array_length(items) = 0 then return jsonb_build_object('ok', true, 'alcohol', false); end if;", vacio = pv.indexOf(VACIO);
  const candado = pv.indexOf("if alcohol_candado_produccion() then return jsonb_build_object('ok', false, 'motivo', 'produccion'");
  if (vacio < 0 || candado < 0 || candado < vacio || /return jsonb_build_object\('ok', true/.test(pv.slice(vacio + VACIO.length, candado)))
    falla(G, M442, 0, "(venta) alcohol_puede_vender: lo primero con alcohol es el candado de producción (nada vende antes)");
  if (!pv.includes(`join items i on i.id = a.item where (${ES_ALCOHOL}); select coalesce(jsonb_agg(a.item::text order by a.item), '[]'::jsonb) into items from jsonb_to_recordset(lin)`))
    falla(G, M442, 0, `(venta) alcohol_puede_vender: las líneas que deciden son TODAS las de EL predicado de «es alcohol» (${ES_ALCOHOL}), sin otro filtro`);
  for (const [re, que] of [
    [/not flag_en_ciudad\('alcohol\.venta', b\.city_id\)/, "apagado: la bandera alcohol.venta de la ciudad del negocio"],
    [/lic := alcohol_licencia_vigente\(b\.id, ahora\);/, "licencia: alcohol_licencia_vigente ahora"],
    [/alcohol_licencia_vigente\(b\.id, prog\) is distinct from lic then lic := null;/, "licencia: también a la hora del pedido programado"],
    [/r := alcohol_regla\(al\.state, al\.type_key\);/, "licencia: la regla del tipo de licencia"],
    [/nr := alcohol_negocio_regla\(b\.id\);/, "negocio: la versión vigente de business_alcohol_rules"],
    [/if b\.category_id not in \('NEG-FOOD', 'NEG-MERC', 'NEG-NOCHE'\) (or|then) /, "negocio: la categoría del negocio (comida, mercado, vida nocturna)"],
    [/not coalesce\(nr\.vende, false\) then return jsonb_build_object\('ok', false, 'motivo', 'negocio'/, "negocio: que el negocio la haya encendido"],
    [/where a\.q < 1 or a\.q <> trunc\(a\.q\) or not alcohol_articulo_ok\(a\.item, b\.id, r\.id, al\.permiso_vino, al\.permiso_rtd\);/, "articulo: alcohol_articulo_ok por línea y la cantidad entera"],
    [/if x\.total > alcohol_limite_ml\(r\.id, x\.clase, al\.permiso_vino, al\.permiso_rtd\) then/, "limite: alcohol_limite_ml por clase"],
    [/if not alcohol_en_horas\(r\.id, al\.permiso_domingo, ahora, b\.tz\) then/, "hora: alcohol_en_horas ahora"],
    [/if prog is not null and not alcohol_en_horas\(r\.id, al\.permiso_domingo, prog, b\.tz\) then/, "hora: y a la hora programada"],
    [/if r\.solo_tarjeta and p_pago is distinct from 'tarjeta' then/, "pago: solo con tarjeta si la regla lo pide"],
    [/if p_user is null or not edad_21_vigente\(p_user\) then/, "edad: edad_21_vigente de la persona"],
    [/if not nr\.entrega_equipo or not flag_en_ciudad\('alcohol\.entrega', b\.city_id\) or alcohol_quien_lleva\(b\.id, clases\) is null then/, "modo: a domicilio con el equipo, la bandera alcohol.entrega y quién lo lleva"],
    [/if not nr\.pickup then return jsonb_build_object\('ok', false, 'motivo', 'modo'/, "modo: para recoger encendido"],
    [/else return jsonb_build_object\('ok', false, 'motivo', 'modo', 'dato', jsonb_build_object\('modo', p_modo\)/, "modo: otro modo no vende"],
    [/where a\.id = p_direccion and a\.user_id = p_user and a\.removed_at is null;/, "direccion: la dirección de ESA persona"],
    [/prohibida := case when not found or d\.state is null then jsonb_build_object\('motivo', 'ubicacion'/, "direccion: sin dirección o sin estado guardado no hay entrega"],
    [/else alcohol_direccion_prohibida\(d\.geo, d\.zip, d\.state, d\.geo_quality\) end;/, "direccion: alcohol_direccion_prohibida con el estado guardado"],
    [/if prohibida is null and d\.state is distinct from d\.estado_ciudad then prohibida := jsonb_build_object\('motivo', 'ubicacion'/, "direccion: el estado guardado tiene que ser el de su ciudad"],
    [/if r\.un_pedido_activo and exists \(select 1 from operations o where o\.user_id = p_user and o\.business_id = b\.id and o\.alcohol and o\.status in \('pending', 'confirmed'\)/, "activo: un pedido con alcohol a la vez si la regla lo pide"],
  ]) if (!re.test(pv)) falla(G, M442, 0, `(venta) alcohol_puede_vender: ${que}`);
  if (/current_setting|platform_config|feature_flags/.test(pv)) falla(G, M442, 0, "(venta) alcohol_puede_vender lee un ajuste o un interruptor fuera del candado y flag_en_ciudad");
  const pop = sp(ultimaFn("alcohol_puede_vender_op"));
  if (!/select alcohol_puede_vender\(o\.business_id, o\.user_id,/.test(pop) || !/case when o\.pay_mode = 'app' then 'tarjeta' else 'efectivo' end/.test(pop) || !/o\.id\) from operations o where o\.id = p_op/.test(pop))
    falla(G, M442, 0, "(venta) alcohol_puede_vender_op pregunta lo mismo con lo guardado de la operación (fuera de la app no es tarjeta)");
  if (!pop.includes("(select coalesce(jsonb_agg(jsonb_build_object('item', l.item_id::text, 'q', l.qty)), '[]'::jsonb) from operation_lines l where l.operation_id = o.id and l.item_id is not null and l.status = 'ok'),"))
    falla(G, M442, 0, "(venta) alcohol_puede_vender_op decide con TODAS las líneas vivas de la operación");

  // ── (2) El candado, sus dos llaves y las banderas ──
  const cp = sp(ultimaFn("alcohol_candado_produccion"));
  if (cp.trim() !== "select legal_entorno() <> 'pruebas' and not exists (select 1 from platform_config c where c.key = 'alcohol.abogado_ok')")
    falla(G, M442, 0, "(venta) alcohol_candado_produccion: cerrado fuera del sandbox hasta que una migración ponga alcohol.abogado_ok (y nada más)");
  const pa = sp(ultimaFn("platform_config_alcohol_abogado"));
  if (!pa.includes("if (coalesce(case when tg_op = 'DELETE' then old.key else new.key end, '') in ('alcohol.abogado_ok', 'entorno') or (tg_op = 'UPDATE' and old.key in ('alcohol.abogado_ok', 'entorno')))"))
    falla(G, M442, 0, "(venta) las dos llaves del candado (alcohol.abogado_ok y entorno) están cubiertas al crear, cambiar, renombrar y borrar");
  if (!/not pg_has_role\(current_user, \(select c\.relowner from pg_class c where c\.oid = 'platform_config'::regclass\), 'member'\) then raise exception/.test(pa))
    falla(G, M442, 0, "(venta) las llaves del candado solo las escribe el dueño de platform_config (una migración), nunca la app");
  if (!/create trigger platform_config_alcohol_abogado before insert or update or delete on platform_config for each row execute function platform_config_alcohol_abogado\(\);/.test(todo))
    falla(G, M442, 0, "(venta) falta el disparador platform_config_alcohol_abogado");
  if (/(insert into|update) platform_config\b[^;]*alcohol\.abogado_ok/i.test(todo))
    falla(G, DIR, 0, "(venta) una migración pone alcohol.abogado_ok: eso lo decide el fundador con el visto del abogado (plan §4.8), en su propia migración revisada");
  if (!/\('alcohol\.venta', false, true,/.test(todo) || !/\('alcohol\.entrega', false, true,/.test(todo))
    falla(G, M442, 0, "(venta) las banderas alcohol.venta y alcohol.entrega nacen apagadas (F1)");
  if (/update feature_flags set[^;]*enabled\s*=\s*true[^;]*'alcohol\.(venta|entrega)'|\('alcohol\.(venta|entrega)', true/i.test(todo))
    falla(G, DIR, 0, "(venta) una migración enciende alcohol.venta o alcohol.entrega: se encienden por ciudad desde el Super Admin, no en una migración (F1)");
  // Nada de la app escribe las llaves del candado (la base ya lo rechaza; aquí no se intenta).
  const web = [];
  const recorrer = (d) => { for (const e of readdirSync(d, { withFileTypes: true })) { if (e.name === "node_modules" || e.name.startsWith(".")) continue; const r = `${d}/${e.name}`; if (e.isDirectory()) recorrer(r); else if (/\.(ts|tsx|mjs|js)$/.test(e.name)) web.push(r); } };
  if (existsSync("apps/web")) recorrer("apps/web");
  for (const f of web) {
    const t = readFileSync(f, "utf8");
    if (t.includes("alcohol.abogado_ok")) falla(G, f, 0, "(venta) la app nombra la llave alcohol.abogado_ok: solo una migración revisada la pone");
    for (const m of t.matchAll(/(insert into|update|delete from) platform_config\b[^`;]*/gi)) if (LLAVE_ENTORNO.test(m[0])) falla(G, f, 0, "(venta) la app escribe la llave entorno de platform_config (decide legal_entorno y el candado)");
  }

  // ── (3) El catálogo: la venta del negocio una vez por consulta y el artículo por fila ──
  const nv = sp(ultimaFn("alcohol_negocio_venta"));
  if (!/create or replace function alcohol_negocio_venta\(p_business text\) returns table \(regla bigint, vino boolean, rtd boolean\) language plpgsql stable as/.test(todoSp))
    falla(G, M442, 0, "(venta) alcohol_negocio_venta: una fila (regla, vino, rtd) por negocio o ninguna");
  for (const [re, que] of [[/if alcohol_candado_produccion\(\) then return; end if;/, "el candado"], [/if not flag_en_ciudad\('alcohol\.venta', bz\.city_id\) then return; end if;/, "la bandera"],
    [/lic := alcohol_licencia_vigente\(bz\.id, now\(\)\); if lic is null then return; end if;/, "la licencia vigente"], [/r := alcohol_regla\(al\.state, al\.type_key\); if r\.id is null then return; end if;/, "la regla"],
    [/if bz\.category_id not in \('NEG-FOOD', 'NEG-MERC', 'NEG-NOCHE'\) or not coalesce\(nr\.vende, false\) or not \(nr\.pickup or nr\.entrega_equipo\) then return; end if;/, "la categoría y el negocio encendido (recoger o a domicilio)"]])
    if (!re.test(nv)) falla(G, M442, 0, `(venta) alcohol_negocio_venta no revisa ${que}`);
  if ((nv.match(/return next;/g) ?? []).length !== 1 || !/regla := r\.id; vino := al\.permiso_vino; rtd := al\.permiso_rtd; return next; end/.test(nv))
    falla(G, M442, 0, "(venta) alcohol_negocio_venta da su fila solo al final, después de todos los motivos");
  const ao = sp(ultimaFn("alcohol_articulo_ok"));
  if (!ao.includes("select i.business_id = p_business and i.removed_at is null and i.status = 'live' and i.sell and not i.in_store_only and i.restricted = 'alcohol' and i.age_min = 21 and i.alcohol_class is not null and i.alcohol_ml is not null and coalesce(i.shop_kind, 'unid') <> 'peso' and not i.ebt and alcohol_limite_ml(p_rule, i.alcohol_class, p_vino, p_rtd) > 0 from items i where i.id = p_item), false)"))
    falla(G, M442, 0, "(venta) alcohol_articulo_ok perdió una condición (del negocio, vivo, a la venta, no solo en la tienda, clasificado, no por peso, sin EBT, con límite)");
  if (!sp(ultimaFn("alcohol_vendible")).includes("select alcohol_articulo_ok(i.id, i.business_id, v.regla, v.vino, v.rtd) from items i cross join lateral alcohol_negocio_venta(i.business_id) v where i.id = p_item"))
    falla(G, M442, 0, "(venta) alcohol_vendible (un artículo suelto) pregunta alcohol_negocio_venta y alcohol_articulo_ok");

  // ── (4) La base lo vuelve a exigir ──
  for (const [nombre, tabla, re] of [
    ["operations_alcohol_edad", "operations", /create trigger operations_alcohol_edad before insert or update of alcohol on operations for each row when \(new\.alcohol\) execute function operations_alcohol_edad\(\);/],
    ["operations_alcohol_atar", "operations", /create trigger operations_alcohol_atar after insert on operations for each row when \(new\.alcohol_attestation_id is not null\) execute function operations_alcohol_atar\(\);/],
    ["operations_alcohol_congelar", "operations", /create trigger operations_alcohol_congelar before update of alcohol_license_id, alcohol_rule_id, alcohol_ml, alcohol_attestation_id on operations for each row execute function operations_alcohol_congelar\(\);/],
    ["operation_lines_alcohol", "operation_lines", /create trigger operation_lines_alcohol before insert or update of item_id on operation_lines for each row execute function operation_lines_alcohol\(\);/],
    ["operation_lines_alcohol_venta", "operation_lines", /create constraint trigger operation_lines_alcohol_venta after insert or update of qty, item_id, status on operation_lines deferrable initially deferred for each row when \(new\.alcohol_class is not null and new\.status = 'ok'\) execute function operation_lines_alcohol_venta\(\);/],
    ["business_alcohol_rules_antes", "business_alcohol_rules", /create trigger business_alcohol_rules_antes before insert on business_alcohol_rules for each row execute function business_alcohol_rules_antes\(\);/],
    ["business_alcohol_rules_inmutable", "business_alcohol_rules", /create trigger business_alcohol_rules_inmutable before update or delete on business_alcohol_rules for each row execute function reparto_solo_insercion\(\);/],
  ]) {
    if (!re.test(todoSp)) falla(G, M442, 0, `(venta) falta el disparador ${nombre} (o cambió cuándo corre)`);
    if (new RegExp(`drop trigger (?:if exists )?${nombre} on ${tabla};(?![\\s\\S]*create (?:constraint )?trigger ${nombre} )`, "i").test(despues) || new RegExp(`alter table (?:if exists )?${tabla} disable trigger (?:all|${nombre})`, "i").test(despues))
      falla(G, DIR, 0, `(venta) una migración posterior quita ${nombre}`);
  }
  const oe = sp(ultimaFn("operations_alcohol_edad"));
  for (const [re, que] of [[/if new\.user_id is null or not edad_21_vigente\(new\.user_id\) then raise exception/, "21+ vigente de quien pide"],
    [/if new\.alcohol_license_id is null or new\.alcohol_license_id is distinct from alcohol_licencia_vigente\(new\.business_id, now\(\)\) then raise exception/, "la licencia vigente del negocio"],
    [/if r\.id is null or new\.alcohol_rule_id is distinct from r\.id then raise exception/, "la regla de su licencia"],
    [/if tg_op = 'UPDATE' then if old\.alcohol then return new; end if; raise exception 'alcohol: un pedido nace con o sin alcohol; no se le pone después[^']*' using errcode = '23514', hint = 'alc_congelado'; end if;/, "que no se le pone alcohol después"]])
    if (!re.test(oe)) falla(G, M442, 0, `(venta) operations_alcohol_edad no exige ${que}`);
  if ((oe.match(/return new;/g) ?? []).length !== 3 || /if true\b|if false\b/.test(oe))
    falla(G, M442, 0, "(venta) operations_alcohol_edad sale antes de exigir (solo la dueña de la base, un pedido que ya era con alcohol y el final)");
  if (!sp(ultimaFn("operations_alcohol_atar")).includes("update age_attestations a set operation_id = new.id where a.id = new.alcohol_attestation_id and a.operation_id is null and a.user_id = new.user_id;"))
    falla(G, M442, 0, "(venta) operations_alcohol_atar ata la declaración de ESA persona, una vez");
  const oc = sp(ultimaFn("operations_alcohol_congelar"));
  if (!["alcohol_license_id", "alcohol_rule_id", "alcohol_ml", "alcohol_attestation_id"].every((k) => oc.includes(`(old.${k} is not null and new.${k} is distinct from old.${k})`)) || !/hint = 'alc_congelado'/.test(oc) || /acceso_es_dueno|if true\b|if false\b/.test(oc))
    falla(G, M442, 0, "(venta) operations_alcohol_congelar: la licencia, la regla, los ml y la declaración del pedido no cambian (para nadie)");
  const ol = sp(ultimaFn("operation_lines_alcohol"));
  const PRED_L = "(coalesce(i.age_min, 0) > 0 or i.alcohol_class is not null or i.restricted = 'alcohol')";
  if (!ol.includes(`if ${PRED_L} and i.alcohol_class is null then raise exception`) || !ol.includes(`if ${PRED_L} and not coalesce((select o.alcohol from operations o where o.id = new.operation_id), false) then raise exception`)
    || (ol.match(/hint = 'alc_linea'/g) ?? []).length !== 2 || (ol.match(/return new;/g) ?? []).length !== 3)
    falla(G, M442, 0, "(venta) operation_lines_alcohol: un 21+ sin clase nunca entra y el alcohol solo en una operación con alcohol");
  const ov = sp(ultimaFn("operation_lines_alcohol_venta"));
  if (!ov.includes("begin if acceso_es_dueno() then return null; end if; d := alcohol_puede_vender_op(new.operation_id); if not coalesce((d->>'ok')::boolean, false) then raise exception")
    || !/hint = 'alc_venta'; end if; return null; end$/.test(ov.trim()) || (ov.match(/return null;/g) ?? []).length !== 2 || /current_setting|set_config|tl\./.test(ov))
    falla(G, M442, 0, "(venta) operation_lines_alcohol_venta: cada línea vuelve a preguntar alcohol_puede_vender_op al confirmar y un «no» levanta (sin atajos ni marcas)");
  if (/tl\.alc_venta/.test(despues + sinSqlComent(readFileSync(M442, "utf8")))) falla(G, M442, 0, "(venta) vuelve la marca tl.alc_venta («ya decidido»): la app podría escribirla");

  // ── (5) Quién lo lleva ──
  const firmasQL = new Set([...todo.matchAll(/create or replace function alcohol_quien_lleva\(([^)]*)\)/g)].map((m) => m[1].replace(/\s+/g, " ").trim()));
  if (firmasQL.size !== 1 || !firmasQL.has("p_business text, p_clases text[]")) falla(G, DIR, 0, `(venta) alcohol_quien_lleva tiene una sola firma (text, text[]); hay ${[...firmasQL].join(" | ") || "ninguna"}`);
  const ql = sp(ultimaFn("alcohol_quien_lleva"));
  if (!/delivery_drivers d where d\.business_id = p_business and d\.kind = 'fixed' and d\.status = 'active'/.test(ql))
    falla(G, M442, 0, "(venta) alcohol_quien_lleva solo cuenta repartidores fijos y activos del negocio (un independiente no lleva alcohol por esta vía)");
  // 0443 (9al-6) la reemplaza con la misma firma: la RAMP vigente del repartidor fijo se exige siempre (alcoholLleva cuida el resto).
  if (!/where p_clases <@ r\.entrega_clases[\s\S]*delivery_drivers d where d\.business_id = p_business [^;]*?\s+and repartidor_puede_alcohol\(d\.user_id, p_business\)\)\s+then 'repartidor' end/.test(ql)) falla(G, M442, 0, "(venta) alcohol_quien_lleva: solo un repartidor del negocio con la RAMP vigente (repartidor_puede_alcohol) lo lleva");

  // ── (6) La app ──
  const leer = (f) => (existsSync(f) ? sinComent(f) : "");
  const cuerpo = (t, fn) => { const i = t.search(new RegExp(`(export )?async function ${fn}\\(`)); if (i < 0) return ""; const j = t.indexOf("\n}\n", i); return t.slice(i, j < 0 ? undefined : j + 2); };
  const P = "apps/web/lib/pedir.ts", MER = "apps/web/lib/mercado.ts", PUB = "apps/web/lib/merc-publico.ts", AV = "apps/web/lib/alcohol-venta.ts";
  const a = leer(AV), p = leer(P), m = leer(MER), pub = leer(PUB);
  // EL predicado de TypeScript = el de la base (con su alias), nunca null.
  const CM = "apps/web/lib/alcohol-comun.ts", cm = leer(CM);
  const ts = /export const esAlcoholSql = \(a: string\) => `coalesce\(([^`]*), false\)`;/.exec(cm);
  if (/export const esAlcoholSql\b/.test(a) || !/^export \{ esAlcoholSql \};$/m.test(a) || !/^import \{[^}]*\besAlcoholSql\b[^}]*\} from "\.\/alcohol-comun";$/m.test(a))
    falla(G, AV, 0, "(venta) esAlcoholSql vive solo en lib/alcohol-comun.ts; lib/alcohol-venta.ts lo importa de allí y lo reexporta (una sola definición)");
  if (!ts || ts[1].replace(/\$\{a\}/g, "i") !== ES_ALCOHOL) falla(G, CM, 0, `(venta) esAlcoholSql no es EL predicado de la base (${ES_ALCOHOL}) envuelto en coalesce(…, false)`);
  if (!a.includes("export const VENTA_NEGOCIO_SQL = (negocio: string) => `left join lateral alcohol_negocio_venta(${negocio}) av on true`;")
    || !a.includes("export const alcoholOkSql = (a: string) => `(not ${esAlcoholSql(a)} or (av.regla is not null and alcohol_articulo_ok(${a}.id, ${a}.business_id, av.regla, av.vino, av.rtd)))`;"))
    falla(G, AV, 0, "(venta) alcoholOkSql y VENTA_NEGOCIO_SQL: lo que es alcohol solo con la venta del negocio (una vez por consulta) y alcohol_articulo_ok por fila");
  for (const [f, t] of [[P, p], [MER, m], [PUB, pub]]) if (/alcohol_vendible\(|age_min = 0|age_min > 0/.test(t)) falla(G, f, 0, "(venta) un filtro de alcohol que no pasa por esAlcoholSql / alcoholOkSql");
  // El menú.
  if (!p.includes('${esAlcoholSql("i")} as es_alc, ${alcoholOkSql("i")} as alc_ok') || !p.includes('s.visible ${VENTA_NEGOCIO_SQL("$1")}') || !p.includes("nosell: !i.sell || i.tienda || !i.alc_ok || i.tax === null,"))
    falla(G, P, 0, "(venta) el menú (menuPublico y crearPedido) no deja pedir lo de solo en la tienda ni el alcohol que la base no vende");
  // El cupón: su base es lo que no es alcohol; el impuesto del alcohol no se rebaja.
  if (!p.includes("const baseCupon = L.filter((x) => !x.it.es_alc).reduce((a, x) => a + x.unit * x.q, 0);") || !p.includes("const r = await cuponDe(c, b.id, p.cupon, userId, baseCupon);")
    || (p.match(/cuponDe\(/g) ?? []).length !== 1 || !p.includes("const impNoAlcohol = impuestoDeGrupo(L.filter((x) => !x.it.es_alc).map((x) => ({ c: x.unit * x.q, pct: x.tax })));")
    || !p.includes("const impAlcohol = impuestoDeGrupo(L.filter((x) => x.it.es_alc).map((x) => ({ c: x.unit * x.q, pct: x.tax })));") || !p.includes("const tax = impuestoConDescuento(impNoAlcohol, baseCupon, desc) + impAlcohol;"))
    falla(G, P, 0, "(venta) el cupón toma solo lo que no es alcohol (su base, su compra mínima y el impuesto que rebaja)");
  if (!/if \(conAlcohol && modo === "delivery" && p\.entrega && typeof p\.entrega === "object" && p\.entrega\.drop === "puerta"\)/.test(cuerpo(p, "crearPedido")))
    falla(G, P, 0, "(venta) un pedido con alcohol no se deja en la puerta (en la mano, con la identificación)");
  for (const [f, fn, t] of [[P, "crearPedido", p], [MER, "crearPedidoMercado", m]]) {
    const c = cuerpo(t, fn);
    if (!c) { falla(G, f, 0, `(venta) falta ${fn}`); continue; }
    const iD = c.indexOf("const AL = await decidirAlcohol(c, {"), iR = c.indexOf("ret = await retenerPedido({"), iI = c.indexOf("insert into operations (");
    if (iD < 0 || iR < 0 || iD > iR) falla(G, f, 0, `(venta) ${fn} pregunta decidirAlcohol ANTES de retener (con todo el carrito)`);
    if (!c.includes("lineas: L.map((x) => ({ item: x.it.id, q: x.q })), modo,")) falla(G, f, 0, `(venta) ${fn} manda a decidirAlcohol TODAS las líneas del carrito`);
    if (!/if \(!AL\.ok\) \{ await c\.query\("rollback"\); return /.test(c)) falla(G, f, 0, `(venta) ${fn}: si la decisión dice que no, deshace y no sigue`);
    if (!/const conAlcohol = AL\.alcohol;/.test(c) || !/retenerPedido\(\{[^}]*alcohol: conAlcohol,/.test(c)) falla(G, f, 0, `(venta) ${fn} pasa alcohol a retenerPedido (la retención a nombre del vendedor)`);
    if (iI < 0 || !/insert into operations \([^)]*\balcohol, alcohol_license_id, alcohol_rule_id, alcohol_ml\b/.test(c)) falla(G, f, 0, `(venta) ${fn} pone alcohol en el INSERT de la operación (un update después choca con operations_alcohol_vendedor)`);
    if (!/const edad = await edadAlPedir\(userId, p\.edad, p\.negocio,/.test(c)) falla(G, f, 0, `(venta) ${fn} declara la edad con edadAlPedir (la ciudad del negocio, solo AAAA-MM-DD)`);
    if (!/\} catch \(e\) \{[\s\S]*const A = errorAlcohol\(e\);\s*if \(A\) return /.test(c)) falla(G, f, 0, `(venta) ${fn}: lo que la base rechaza al confirmar (alc_*) es un «no» con su texto (errorAlcohol), no un error 500`);
  }
  // El mercado: opciones y al pedir, el sustituto y aceptar el sustituto.
  if ((m.match(/\(i\.sell and not i\.in_store_only and \$\{alcoholOkSql\("i"\)\} and i\.status = 'live' and not \$\{AGOTADO_SQL\("i", "\$[23]"\)\}\) as puede/g) ?? []).length !== 2
    || (m.match(/from items i \$\{VENTA_NEGOCIO_SQL\("\$1"\)\} where i\.business_id = \$1 and i\.module = 'shop'/g) ?? []).length !== 2)
    falla(G, MER, 0, "(venta) los dos filtros del mercado (opciones y al pedir) dejan el alcohol solo si la base lo vende y nunca lo de solo en la tienda");
  if (!m.includes('as k from items ${VENTA_NEGOCIO_SQL("$2")}') || !m.includes('and (not ${esAlcoholSql("items")} or (exists (select 1 from operations x where x.id = $4::bigint and x.alcohol) and ${alcoholOkSql("items")}))'))
    falla(G, MER, 0, "(venta) un sustituto de alcohol solo si la base lo vende y el pedido ya era con alcohol");
  const ds = cuerpo(m, "decidirSustituto");
  if (!ds.includes('if (si && (await c.query<{ a: boolean }>(`select ${esAlcoholSql("i")} as a from items i where i.id = $1::bigint`, [cp.p.item])).rows[0]?.a) {')
    || !/const A = await decisionDeOperacion\(c, o\.id\);\s*if \(!A\.ok\) throw new SinAlcohol\(A\.msg\);/.test(ds) || !/const A = errorAlcohol\(e\);[^\n]*\n\s*if \(A\) return no\(A\.es, A\.en\);/.test(ds))
    falla(G, MER, 0, "(venta) aceptar un sustituto de alcohol vuelve a decidir con lo guardado (decisionDeOperacion) y lo que la base rechaza es un «no»");
  if (!/const aNombreDe = await vendedorDeOperacion\(c, opId\);/.test(m) || !/\.\.\.\(aNombreDe \? \{ aNombreDe \} : \{\}\)/.test(m)) falla(G, MER, 0, "(venta) el extra por peso se retiene a nombre del mismo vendedor (aNombreDe)");
  // La tienda pública.
  if (!pub.includes('(${esAlcoholSql("i")} and ao.ok) as alcohol') || !pub.includes("i.in_store_only or not i.sell or not ao.ok or tasa_articulo_o_nula(i.id, (select nb.city_id from businesses nb where nb.id = i.business_id)) is null as tienda")
    || !pub.includes('from items i ${VENTA_NEGOCIO_SQL("$1")} cross join lateral (select ${alcoholOkSql("i")} as ok offset 0) ao'))
    falla(G, PUB, 0, "(venta) la tienda pública pinta el alcohol con alcoholOkSql (una vez por fila) y lo que no se vende como «Cómo llegar»");
  // decidirAlcohol, leer() y la edad.
  const dA = cuerpo(a, "decidirAlcohol");
  const iL = dA.indexOf("const lineas = p.lineas.filter((l) => ID.test(l.item) && typeof l.q === \"number\" && Number.isFinite(l.q)).map((l) => ({ item: l.item, q: Math.round(l.q * 1000) / 1000 }));");
  const iK = dA.indexOf("if (UUID.test(p.userId)) await c.query(`select pg_advisory_xact_lock(hashtext('alcohol-activo:' || $1))`, [p.userId]);"), iQ = dA.indexOf("select alcohol_puede_vender($1, $2::uuid, $3::jsonb, $4, $5, $6::uuid,");
  if (iL < 0 || !dA.includes("[p.negocio, UUID.test(p.userId) ? p.userId : null, JSON.stringify(lineas), p.modo, p.pago,")) falla(G, AV, 0, "(venta) decidirAlcohol manda a la base las líneas tal como vienen (también las cantidades raras: la base dice que no)");
  if (iK < 0 || iQ < 0 || iK > iQ) falla(G, AV, 0, "(venta) decidirAlcohol toma el candado de la persona antes de preguntar («un pedido con alcohol activo a la vez» sin carreras)");
  if (iQ < 0 || (dA.match(/alcohol_puede_vender\(/g) ?? []).length !== 1) falla(G, AV, 0, "(venta) decidirAlcohol pregunta a la base una sola vez por carrito");
  const LEER = "const x = (r && typeof r === \"object\" ? r : {}) as Record<string, unknown>; const items = Array.isArray(x.items) ? x.items.map(String).filter((s) => ID.test(s)) : []; if (x.ok === true && x.alcohol !== true) return { ok: true, alcohol: false }; if (x.ok === true) return { ok: true, alcohol: true,";
  const leerT = (() => { const i = a.indexOf("function leer(r: unknown): DecisionAlcohol {"); return i < 0 ? "" : a.slice(i, a.indexOf("\n}\n", i)).replace(/\s+/g, " "); })();
  if (!leerT.includes(LEER) || !leerT.includes('const motivo: MotivoAlcohol = esMotivoAlcohol(x.motivo) ? x.motivo : "produccion";') || (leerT.match(/return /g) ?? []).length !== 3)
    falla(G, AV, 0, "(venta) leer(): «sin alcohol» solo si la base lo dijo; lo que no se entiende no vende (falla cerrada con el candado)");
  if (!/const FECHA = \/\^\\d\{4\}-\\d\{2\}-\\d\{2\}\$\/;/.test(a) || !/if \(typeof fecha !== "string" \|\| !FECHA\.test\(fecha\)\) return \{ ok: false/.test(a))
    falla(G, AV, 0, "(venta) la fecha de nacimiento entra solo como AAAA-MM-DD (otra forma no se adivina)");
  // Lo que no vende alcohol en la app tampoco lo deja pasar por EL predicado: la tienda (ARTICULO_TIENDA_VIVO), las ofertas (novedades) y los apartados.
  const VP = "apps/web/lib/visible-publico.ts", NV = "apps/web/lib/novedades.ts", AP = "apps/web/lib/apartados.ts";
  const vp = leer(VP), nov = leer(NV), ap = leer(AP);
  const atv = /export const ARTICULO_TIENDA_VIVO = \(i: string\) => `[^`]* and \$\{i\}\.age_min = 0 and not coalesce\(([^`]*), false\) and \$\{i\}\.status = 'live'`;/.exec(vp);
  if (!atv || atv[1].replace(/\$\{i\}/g, "i") !== ES_ALCOHOL) falla(G, VP, 0, `(venta) ARTICULO_TIENDA_VIVO deja pasar alcohol: falta and not coalesce(${ES_ALCOHOL}, false) (EL predicado, idéntico a esAlcoholSql)`);
  if (/from "\.\/alcohol-venta"/.test(vp)) falla(G, VP, 0, "(venta) la ficha pública no carga lib/alcohol-venta.ts (server-only, arrastra la base)");
  for (const [f, t] of [[NV, nov], [AP, ap]]) if (!/^import \{[^}]*\besAlcoholSql\b[^}]*\} from "\.\/alcohol-comun";$/m.test(t)) falla(G, f, 0, "(venta) esAlcoholSql se importa de lib/alcohol-comun.ts (EL predicado, sin dependencias)");
  if (!cuerpo(nov, "guardarNovedad").includes('business_id = $2 and not ${esAlcoholSql("items")} and removed_at is null')) falla(G, NV, 0, "(venta) guardarNovedad pone una oferta en un artículo de alcohol: falta not ${esAlcoholSql(\"items\")}");
  if (!cuerpo(nov, "itemsNovedad").includes('where i.business_id = $1 and not ${esAlcoholSql("i")} and (i.module')) falla(G, NV, 0, "(venta) itemsNovedad ofrece alcohol en el editor de ofertas: falta not ${esAlcoholSql(\"i\")}");
  if (!ap.includes('and sell and not in_store_only and age_min = 0 and not ${esAlcoholSql("items")} and status = \'live\' order by items.id for update')) falla(G, AP, 0, "(venta) un apartado guarda alcohol: falta not ${esAlcoholSql(\"items\")}");
  if (!a.includes('and ${esAlcoholSql("i")}) as alc')) falla(G, AV, 0, "(venta) edadAlPedir pregunta la edad por EL predicado de «es alcohol»");
  if (!/if \(!h\.startsWith\("alc_"\)\) return null;/.test(a) || !/if \(h === "alc_venta"\) \{ const m = \/\\\(\(\[a-z_\]\+\)\\\)\$\/\.exec/.test(a)) falla(G, AV, 0, "(venta) errorAlcohol traduce las pistas alc_* de la base a su motivo (alc_venta con el suyo)");
}

// Solo: «node guardianes/fragmentos/alcohol-venta.mjs» desde la raíz del repo (mismo formato de salida que run.mjs).
if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  const fs = await import("node:fs");
  const fallos = [];
  const falla = (g, f, l, msg) => fallos.push(`[${g}] ${f}${l ? ":" + l : ""} — ${msg}`);
  const sinComent = (f) => fs.readFileSync(f, "utf8").replace(/\/\*(?=["'`])/g, "/_").replace(/\/\*[\s\S]*?\*\//g, (x) => x.replace(/[^\n]/g, " ")).replace(/(^|[^:])\/\/.*$/gm, "$1");
  const ultimaFn = (nombre) => { let b = ""; for (const x of fs.readdirSync("packages/db/migrations").filter((y) => y.endsWith(".sql")).sort()) { const t = fs.readFileSync(`packages/db/migrations/${x}`, "utf8"); const re = new RegExp(`create or replace function ${nombre}\\([\\s\\S]*?\\$\\$([\\s\\S]*?)\\$\\$`, "g"); for (const m of t.matchAll(re)) b = m[1]; } return b; };
  alcoholVentaDecidida({ readFileSync: fs.readFileSync, readdirSync: fs.readdirSync, existsSync: fs.existsSync, falla, ultimaFn, sinComent });
  if (fallos.length) { console.error(`\n✗ ${fallos.length} fallo(s) de guardianes:\n` + fallos.map((x) => "  " + x).join("\n") + "\n"); process.exit(1); }
  console.log(`✓ guardianes: ${NOMBRE} (fragmento de la venta) — sin fallos`);
}
