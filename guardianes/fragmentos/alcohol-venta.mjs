// 9al-5 (BQ; plan docs/diseno/plan/alcohol.md §4, §5 y §9) · Fragmento del guardián alcoholVentaDecidida: LA decisión de venta (alcohol_puede_vender, 0442)
// y quién la pregunta. Lo integra Fable en guardianes/run.mjs como método, igual que alcoholLicencia; mientras tanto corre solo:
// «node guardianes/fragmentos/alcohol-venta.mjs» (sale 1 con las líneas «[alcoholVentaDecidida] …», el mismo formato de run.mjs).
// Al revés: pruebas/alreves/alrevesAlcoholVenta.cjs (usa run.mjs --solo alcoholVentaDecidida si ya está integrado).
// Integrar: `import { alcoholVenta } from "./fragmentos/alcohol-venta.mjs";` y el método
//   `alcoholVentaDecidida() { alcoholVenta({ readFileSync, readdirSync, existsSync, falla, ultimaFn, sinComent }); },`
//
// Afirma:
// (1) La ÚLTIMA alcohol_puede_vender tiene la firma de 0442 (solo datos del pedido: ningún parámetro que salte un motivo) y devuelve sus 12 motivos EN ESTE
//     ORDEN: produccion, apagado, licencia, negocio, articulo, limite, hora, pago, edad, modo, direccion, activo; el primero es el candado
//     (alcohol_candado_produccion) y cada motivo pregunta a su fuente (flag_en_ciudad, alcohol_licencia_vigente, alcohol_negocio_regla, alcohol_articulo_ok,
//     alcohol_limite_ml, alcohol_en_horas, solo_tarjeta, edad_21_vigente, alcohol_quien_lleva, alcohol_direccion_prohibida, un_pedido_activo). No lee
//     current_setting ni platform_config fuera del candado.
// (2) El candado: legal_entorno() <> 'pruebas' y sin la llave alcohol.abogado_ok; la llave solo la escribe el dueño de la tabla (disparador
//     platform_config_alcohol_abogado) y ninguna migración la inserta. Las banderas alcohol.venta y alcohol.entrega nacen apagadas y ninguna migración las
//     enciende.
// (3) alcohol_vendible (el catálogo) usa las mismas fuentes (candado, bandera, licencia, regla, negocio, artículo).
// (4) La base lo vuelve a exigir: operations_alcohol_edad (21+ vigente, licencia y regla vigentes), operation_lines_alcohol (una línea de alcohol solo en
//     una operación con alcohol), operation_lines_alcohol_venta (la decisión al confirmar) y business_alcohol_rules de solo inserción; nadie los quita.
// (5) alcohol_quien_lleva solo cuenta repartidores FIJOS del negocio (nunca un independiente) hasta que 0443 la reemplace con la misma acotación.
// (6) La app: crearPedido y crearPedidoMercado preguntan decidirAlcohol ANTES de retener, deshacen si no, pasan alcohol a retenerPedido y lo ponen en el
//     INSERT de la operación; los filtros de lib/mercado.ts (L94, L154 y el sustituto) y el menú de lib/pedir.ts dejan 21+ solo con alcohol_vendible y
//     nunca lo de solo en la tienda; el extra por peso pasa aNombreDe; la fecha de nacimiento entra solo AAAA-MM-DD y lo que no se entiende no vende.
export const NOMBRE = "alcoholVentaDecidida";

export const MOTIVOS_EN_ORDEN = ["produccion", "apagado", "licencia", "negocio", "articulo", "limite", "hora", "pago", "edad", "modo", "direccion", "activo"];

export function alcoholVenta({ readFileSync, readdirSync, existsSync, falla, ultimaFn, sinComent }) {
  const G = NOMBRE, DIR = "packages/db/migrations", M442 = `${DIR}/0442_alcohol_venta.sql`;
  if (!existsSync(M442)) return falla(G, M442, 0, "(venta) falta la migración de la decisión de venta (0442)");
  const migs = readdirSync(DIR).filter((x) => x.endsWith(".sql")).sort();
  const sinSqlComent = (t) => t.replace(/--.*$/gm, "");
  const todo = migs.map((f) => sinSqlComent(readFileSync(`${DIR}/${f}`, "utf8"))).join("\n");
  const despues = migs.filter((f) => f > "0442").map((f) => sinSqlComent(readFileSync(`${DIR}/${f}`, "utf8"))).join("\n");
  const sp = (t) => sinSqlComent(t ?? "").replace(/\s+/g, " ");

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
  for (const [re, que] of [
    [/not flag_en_ciudad\('alcohol\.venta', b\.city_id\)/, "apagado: la bandera alcohol.venta de la ciudad del negocio"],
    [/lic := alcohol_licencia_vigente\(b\.id, ahora\);/, "licencia: alcohol_licencia_vigente ahora"],
    [/alcohol_licencia_vigente\(b\.id, prog\) is distinct from lic then lic := null;/, "licencia: también a la hora del pedido programado"],
    [/r := alcohol_regla\(al\.state, al\.type_key\);/, "licencia: la regla del tipo de licencia"],
    [/nr := alcohol_negocio_regla\(b\.id\);/, "negocio: la versión vigente de business_alcohol_rules"],
    [/not coalesce\(nr\.vende, false\)/, "negocio: que el negocio la haya encendido"],
    [/not alcohol_articulo_ok\(a\.item, b\.id, r\.id, al\.permiso_vino, al\.permiso_rtd\)/, "articulo: alcohol_articulo_ok por línea"],
    [/if x\.total > alcohol_limite_ml\(r\.id, x\.clase, al\.permiso_vino, al\.permiso_rtd\) then/, "limite: alcohol_limite_ml por clase"],
    [/if not alcohol_en_horas\(r\.id, al\.permiso_domingo, ahora, b\.tz\) then/, "hora: alcohol_en_horas ahora"],
    [/if prog is not null and not alcohol_en_horas\(r\.id, al\.permiso_domingo, prog, b\.tz\) then/, "hora: y a la hora programada"],
    [/if r\.solo_tarjeta and p_pago is distinct from 'tarjeta' then/, "pago: solo con tarjeta si la regla lo pide"],
    [/if p_user is null or not edad_21_vigente\(p_user\) then/, "edad: edad_21_vigente de la persona"],
    [/if not nr\.entrega_equipo or not flag_en_ciudad\('alcohol\.entrega', b\.city_id\) or alcohol_quien_lleva\(b\.id, clases\) is null then/, "modo: a domicilio con el equipo, la bandera alcohol.entrega y quién lo lleva"],
    [/if not nr\.pickup then return jsonb_build_object\('ok', false, 'motivo', 'modo'/, "modo: para recoger encendido"],
    [/else return jsonb_build_object\('ok', false, 'motivo', 'modo', 'dato', jsonb_build_object\('modo', p_modo\)/, "modo: otro modo no vende"],
    [/where a\.id = p_direccion and a\.user_id = p_user and a\.removed_at is null;/, "direccion: la dirección de ESA persona"],
    [/prohibida := case when not found then jsonb_build_object\('motivo', 'ubicacion'/, "direccion: sin dirección no hay entrega"],
    [/else alcohol_direccion_prohibida\(d\.geo, d\.zip, d\.state, d\.geo_quality\) end;/, "direccion: alcohol_direccion_prohibida"],
    [/if r\.un_pedido_activo and exists \(select 1 from operations o where o\.user_id = p_user and o\.business_id = b\.id and o\.alcohol and o\.status in \('pending', 'confirmed'\)/, "activo: un pedido con alcohol a la vez si la regla lo pide"],
  ]) if (!re.test(pv)) falla(G, M442, 0, `(venta) alcohol_puede_vender: ${que}`);
  if (/current_setting|platform_config|feature_flags/.test(pv)) falla(G, M442, 0, "(venta) alcohol_puede_vender lee un ajuste o un interruptor fuera del candado y flag_en_ciudad");
  const pop = sp(ultimaFn("alcohol_puede_vender_op"));
  if (!/select alcohol_puede_vender\(o\.business_id, o\.user_id,/.test(pop) || !/case when o\.pay_mode = 'app' then 'tarjeta' else 'efectivo' end/.test(pop) || !/o\.id\) from operations o where o\.id = p_op/.test(pop))
    falla(G, M442, 0, "(venta) alcohol_puede_vender_op pregunta lo mismo con lo guardado de la operación (fuera de la app no es tarjeta)");

  // ── (2) El candado y las banderas ──
  const cp = sp(ultimaFn("alcohol_candado_produccion"));
  if (cp.trim() !== "select legal_entorno() <> 'pruebas' and not exists (select 1 from platform_config c where c.key = 'alcohol.abogado_ok')")
    falla(G, M442, 0, "(venta) alcohol_candado_produccion: cerrado fuera del sandbox hasta que una migración ponga alcohol.abogado_ok (y nada más)");
  const pa = sp(ultimaFn("platform_config_alcohol_abogado"));
  if (!/not pg_has_role\(current_user, \(select c\.relowner from pg_class c where c\.oid = 'platform_config'::regclass\), 'member'\) then raise exception/.test(pa))
    falla(G, M442, 0, "(venta) la llave alcohol.abogado_ok solo la escribe el dueño de platform_config (una migración), nunca la app");
  if (!/create trigger platform_config_alcohol_abogado before insert or update or delete on platform_config for each row execute function platform_config_alcohol_abogado\(\);/.test(todo))
    falla(G, M442, 0, "(venta) falta el disparador platform_config_alcohol_abogado");
  if (/(insert into|update) platform_config\b[^;]*alcohol\.abogado_ok/i.test(todo))
    falla(G, DIR, 0, "(venta) una migración pone alcohol.abogado_ok: eso lo decide el fundador con el visto del abogado (plan §4.8), en su propia migración revisada");
  if (!/\('alcohol\.venta', false, true,/.test(todo) || !/\('alcohol\.entrega', false, true,/.test(todo))
    falla(G, M442, 0, "(venta) las banderas alcohol.venta y alcohol.entrega nacen apagadas (F1)");
  if (/update feature_flags set[^;]*enabled\s*=\s*true[^;]*'alcohol\.(venta|entrega)'|\('alcohol\.(venta|entrega)', true/i.test(todo))
    falla(G, DIR, 0, "(venta) una migración enciende alcohol.venta o alcohol.entrega: se encienden por ciudad desde el Super Admin, no en una migración (F1)");

  // ── (3) El catálogo ──
  const av = sp(ultimaFn("alcohol_vendible"));
  for (const [re, que] of [[/if alcohol_candado_produccion\(\) then return false; end if;/, "el candado"], [/if not flag_en_ciudad\('alcohol\.venta', it\.city_id\) then return false; end if;/, "la bandera"],
    [/lic := alcohol_licencia_vigente\(it\.business_id, now\(\)\);/, "la licencia vigente"], [/r := alcohol_regla\(al\.state, al\.type_key\);/, "la regla"],
    [/not coalesce\(nr\.vende, false\) or not \(nr\.pickup or nr\.entrega_equipo\)/, "el negocio encendido (recoger o a domicilio)"],
    [/return alcohol_articulo_ok\(p_item, it\.business_id, r\.id, al\.permiso_vino, al\.permiso_rtd\);/, "el artículo"]])
    if (!re.test(av)) falla(G, M442, 0, `(venta) alcohol_vendible no revisa ${que}`);

  // ── (4) La base lo vuelve a exigir ──
  for (const [nombre, tabla, re] of [
    ["operations_alcohol_edad", "operations", /create trigger operations_alcohol_edad before insert or update of alcohol on operations for each row when \(new\.alcohol\) execute function operations_alcohol_edad\(\);/],
    ["operation_lines_alcohol", "operation_lines", /create trigger operation_lines_alcohol before insert or update of item_id on operation_lines for each row execute function operation_lines_alcohol\(\);/],
    ["operation_lines_alcohol_venta", "operation_lines", /create constraint trigger operation_lines_alcohol_venta after insert on operation_lines deferrable initially deferred/],
    ["business_alcohol_rules_antes", "business_alcohol_rules", /create trigger business_alcohol_rules_antes before insert on business_alcohol_rules for each row execute function business_alcohol_rules_antes\(\);/],
    ["business_alcohol_rules_inmutable", "business_alcohol_rules", /create trigger business_alcohol_rules_inmutable before update or delete on business_alcohol_rules for each row execute function reparto_solo_insercion\(\);/],
  ]) {
    if (!re.test(todo)) falla(G, M442, 0, `(venta) falta el disparador ${nombre}`);
    if (new RegExp(`drop trigger (?:if exists )?${nombre} on ${tabla};(?![\\s\\S]*create (?:constraint )?trigger ${nombre} )`, "i").test(despues) || new RegExp(`alter table (?:if exists )?${tabla} disable trigger (?:all|${nombre})`, "i").test(despues))
      falla(G, DIR, 0, `(venta) una migración posterior quita ${nombre}`);
  }
  const oe = sp(ultimaFn("operations_alcohol_edad"));
  for (const [re, que] of [[/if new\.user_id is null or not edad_21_vigente\(new\.user_id\) then/, "21+ vigente de quien pide"], [/alcohol_licencia_vigente\(new\.business_id/, "la licencia vigente del negocio"],
    [/alcohol_regla\(/, "la regla de su licencia"], [/hint = 'alc_congelado'/, "que no se le pone alcohol después"]])
    if (!re.test(oe)) falla(G, M442, 0, `(venta) operations_alcohol_edad no exige ${que}`);
  const ov = sp(ultimaFn("operation_lines_alcohol_venta"));
  if (!/alcohol_puede_vender_op\(new\.operation_id\)/.test(ov) || !/hint = 'alc_venta'/.test(ov)) falla(G, M442, 0, "(venta) operation_lines_alcohol_venta vuelve a decidir con alcohol_puede_vender_op al confirmar");
  const ol = sp(ultimaFn("operation_lines_alcohol"));
  if (!/hint = 'alc_linea'/.test(ol)) falla(G, M442, 0, "(venta) operation_lines_alcohol: una línea de alcohol o 21+ solo en una operación con alcohol");

  // ── (5) Quién lo lleva ──
  const ql = sp(ultimaFn("alcohol_quien_lleva"));
  if (!/delivery_drivers d where d\.business_id = p_business and d\.kind = 'fixed' and d\.status = 'active'/.test(ql))
    falla(G, M442, 0, "(venta) alcohol_quien_lleva solo cuenta repartidores fijos y activos del negocio (un independiente no lleva alcohol por esta vía)");

  // ── (6) La app ──
  const leer = (f) => (existsSync(f) ? sinComent(f) : "");
  const cuerpo = (t, fn) => { const i = t.indexOf(`export async function ${fn}(`); if (i < 0) return ""; const j = t.indexOf("\nexport ", i + 10); return t.slice(i, j < 0 ? undefined : j); };
  const P = "apps/web/lib/pedir.ts", MER = "apps/web/lib/mercado.ts", PUB = "apps/web/lib/merc-publico.ts", AV = "apps/web/lib/alcohol-venta.ts";
  for (const [f, fn, retener] of [[P, "crearPedido", "ret = await retenerPedido({"], [MER, "crearPedidoMercado", "ret = await retenerPedido({"]]) {
    const c = cuerpo(leer(f), fn);
    if (!c) { falla(G, f, 0, `(venta) falta ${fn}`); continue; }
    const iD = c.indexOf("const AL = await decidirAlcohol(c, {"), iR = c.indexOf(retener), iI = c.indexOf("insert into operations (");
    if (iD < 0 || iR < 0 || iD > iR) falla(G, f, 0, `(venta) ${fn} pregunta decidirAlcohol ANTES de retener (con todo el carrito)`);
    if (!/if \(!AL\.ok\) \{ await c\.query\("rollback"\); return /.test(c)) falla(G, f, 0, `(venta) ${fn}: si la decisión dice que no, deshace y no sigue`);
    if (!/const conAlcohol = AL\.alcohol;/.test(c) || !/retenerPedido\(\{[^}]*alcohol: conAlcohol,/.test(c)) falla(G, f, 0, `(venta) ${fn} pasa alcohol a retenerPedido (la retención a nombre del vendedor)`);
    if (iI < 0 || !/insert into operations \([^)]*\balcohol, alcohol_license_id, alcohol_rule_id, alcohol_ml\b/.test(c)) falla(G, f, 0, `(venta) ${fn} pone alcohol en el INSERT de la operación (un update después choca con operations_alcohol_vendedor)`);
    if (!/const edad = await edadAlPedir\(userId, p\.edad, p\.negocio,/.test(c)) falla(G, f, 0, `(venta) ${fn} declara la edad con edadAlPedir (la ciudad del negocio, solo AAAA-MM-DD)`);
  }
  const p = leer(P);
  if (!/\(i\.age_min > 0 and alcohol_vendible\(i\.id\)\) as alc_ok/.test(p) || !/nosell: !i\.sell \|\| i\.tienda \|\| \(i\.edad > 0 && !i\.alc_ok\)/.test(p))
    falla(G, P, 0, "(venta) el menú (menuPublico y crearPedido) no deja pedir lo de solo en la tienda ni 21+ sin alcohol_vendible");
  if (!/if \(conAlcohol && modo === "delivery" && p\.entrega && typeof p\.entrega === "object" && p\.entrega\.drop === "puerta"\)/.test(cuerpo(p, "crearPedido")))
    falla(G, P, 0, "(venta) un pedido con alcohol no se deja en la puerta (en la mano, con la identificación)");
  const m = leer(MER);
  const filtro = "(i.sell and not i.in_store_only and (i.age_min = 0 or alcohol_vendible(i.id)) and i.status = 'live'";
  if (m.split(filtro).length - 1 !== 2) falla(G, MER, 0, "(venta) los dos filtros del mercado (opciones y al pedir) dejan 21+ solo con alcohol_vendible y nunca lo de solo en la tienda");
  if (!/and \(age_min = 0 or \(alcohol_vendible\(id\) and exists \(select 1 from operations x where x\.id = \$4::bigint and x\.alcohol\)\)\)/.test(m))
    falla(G, MER, 0, "(venta) un sustituto de 21+ solo si es alcohol vendible y el pedido ya era con alcohol");
  if ((m.match(/age_min = 0/g) ?? []).length !== 3) falla(G, MER, 0, "(venta) hay un filtro de edad del mercado que no pasa por alcohol_vendible");
  if (!/const aNombreDe = await vendedorDeOperacion\(c, opId\);/.test(m) || !/\.\.\.\(aNombreDe \? \{ aNombreDe \} : \{\}\)/.test(m)) falla(G, MER, 0, "(venta) el extra por peso se retiene a nombre del mismo vendedor (aNombreDe)");
  if (!/class SinAlcohol/.test(m) || !/decisionDeOperacion\(c, /.test(m)) falla(G, MER, 0, "(venta) aceptar un sustituto vuelve a decidir con lo guardado (decisionDeOperacion)");
  if (!/alcohol_vendible\(i\.id\)/.test(leer(PUB))) falla(G, PUB, 0, "(venta) la tienda pública pinta lo de 21+ con alcohol_vendible");
  const a = leer(AV);
  if (!/const FECHA = \/\^\\d\{4\}-\\d\{2\}-\\d\{2\}\$\/;/.test(a) || !/if \(typeof fecha !== "string" \|\| !FECHA\.test\(fecha\)\) return \{ ok: false/.test(a))
    falla(G, AV, 0, "(venta) la fecha de nacimiento entra solo como AAAA-MM-DD (otra forma no se adivina)");
  if (!/const motivo: MotivoAlcohol = esMotivoAlcohol\(x\.motivo\) \? x\.motivo : "produccion";/.test(a)) falla(G, AV, 0, "(venta) lo que no se entiende de la base no vende (falla cerrada con el candado)");
  if (!/select alcohol_puede_vender\(\$1, \$2::uuid, \$3::jsonb, \$4, \$5, \$6::uuid,/.test(a)) falla(G, AV, 0, "(venta) decidirAlcohol pregunta a la base una sola vez por carrito");
}

// Solo: «node guardianes/fragmentos/alcohol-venta.mjs» desde la raíz del repo (mismo formato de salida que run.mjs).
if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  const fs = await import("node:fs");
  const fallos = [];
  const falla = (g, f, l, msg) => fallos.push(`[${g}] ${f}${l ? ":" + l : ""} — ${msg}`);
  const sinComent = (f) => fs.readFileSync(f, "utf8").replace(/\/\*(?=["'`])/g, "/_").replace(/\/\*[\s\S]*?\*\//g, (x) => x.replace(/[^\n]/g, " ")).replace(/(^|[^:])\/\/.*$/gm, "$1");
  const ultimaFn = (nombre) => { let b = ""; for (const x of fs.readdirSync("packages/db/migrations").filter((y) => y.endsWith(".sql")).sort()) { const t = fs.readFileSync(`packages/db/migrations/${x}`, "utf8"); const re = new RegExp(`create or replace function ${nombre}\\([\\s\\S]*?\\$\\$([\\s\\S]*?)\\$\\$`, "g"); for (const m of t.matchAll(re)) b = m[1]; } return b; };
  alcoholVenta({ readFileSync: fs.readFileSync, readdirSync: fs.readdirSync, existsSync: fs.existsSync, falla, ultimaFn, sinComent });
  if (fallos.length) { console.error(`\n✗ ${fallos.length} fallo(s) de guardianes:\n` + fallos.map((x) => "  " + x).join("\n") + "\n"); process.exit(1); }
  console.log(`✓ guardianes: ${NOMBRE} (fragmento de la venta) — sin fallos`);
}
