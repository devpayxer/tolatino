// 23 dic · Guardián preciosDeVerdadIglesias (Iglesias, Ig-2; docs/diseno/plan/iglesias-completa.md §5 «Dinero»). Se suma a ayudaGratisIglesia, que sigue igual. Las dos
//   formas con precio de verdad son de UNA familia cada una, se pagan allá y nunca llevan depósito:
//   (1) el validador REAL (limpiarFe): «caja» solo en una tienda religiosa o botánica y «pieza» solo en una funeraria; sin depósito, sin «cuándo» (no se pide fecha), y una tienda
//       no guarda donativo, total ni curso; ninguna otra categoría tiene esas formas (lib/cobro);
//   (2) quien lo llama dice la familia; solo el alta del catálogo (la forma la trae la plantilla de su subcategoría) no la dice;
//   (3) la base lo cumple venga la fila de donde venga (items_fe_forma y fe_forma_cabe, 1021) y nadie lo quita después;
//   (4) la ficha: nada con precio pide fecha; «precio claro» sale solo si hay lista de precios; los días de repatriación no nacen de fábrica.
// Al revés: pruebas/alreves/alrevesPreciosDeVerdadIglesias.cjs. Lo que pasa de verdad: pruebas/e2e/fe-precios.cjs.
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { cargarCobro } from "../../scripts/catalogo/cobro.mjs";
const G = "preciosDeVerdadIglesias";
export const NOMBRE = G;
const SV = "apps/web/lib/servicios.ts", AC = "apps/web/app/panel/acciones-servicios.ts", ALTA = "apps/web/lib/onb/alta-catalogo.ts", CO = "apps/web/lib/fe-comun.ts", SE = "apps/web/lib/fe.ts",
  PU = "apps/web/lib/fe-publico.ts", FI = "apps/web/app/(app)/n/[id]/Fe.tsx", AN = "apps/web/lib/admin-negocios.ts", MD = "packages/db/migrations";

const SON = ["Bautizo", "Bautizo Juan Pérez", "BAUTIZOS", "Bautizo privado", "Bautizo de niños", "Boda", "Primera comunión", "Confirmación", "Quinceañera", "Misa de quinceañera", "Santa Misa por difuntos", "Ceremonia de boda", "Preparación para la confirmación", "Clases de catecismo",
  "Vela + bautizo", "Despensa", "Despensa de alimentos", "Donación de ropa", "Oración por los enfermos", "Consejería matrimonial", "Baptism", "Wedding ceremony", "First communion", "Mass for the deceased", "Food pantry", "Marriage counseling", "Matrimonio",
  "Intención de misa", "Presentación de niños", "Bendición de casa", "Bendición de quinceañera", "Celebración de XV años", "Celebración de 15 años", "Rito de bautizo", "Liturgia de boda", "Charlas prebautismales", "Exequias", "Renovación de votos", "House blessing", "Vow renewal",
  "Baby dedication", "Funeral", "Ofrenda", "Diezmo", "Donación", "Tithe", "Celebración del sacramento del bautizo", "Salón para boda", "Paquete de bautizo", "Wedding package", "Oración de sanación", "Healing prayer", "Oración", "Servicio de oración"];
const PRODUCTOS = ["Ofrenda floral", "Ofrendas florales", "Vela de bautizo", "Recuerdos de primera comunión", "Biblia para confirmación", "Vestido de quinceañera", "Recuerdos de bautizo, boda y comunión", "Baptism candle", "First communion gifts", "Mass card", "Catecismo de la Iglesia Católica", "Misal diario", "Rosario",
  "Oración a San Judas", "Prayer card", "Ropa de bautizo", "Arras de boda", "Urna", "Certificado de bautizo", "Paquete de velas de bautizo", "Kit de bautizo", "Oración de San Judas Tadeo", "Padre Pío", "Santo Niño de Atocha", "Caja de presentación", "Healing candle", "House blessing kit", "Flores para funeral", "Pila bautismal", "Vela de quince años", "Incienso"];

/* Lo que la página enseña es lo que se deja guardar: 7 lugares × (a mano o una de las 9 familias) × 6 nombres. */
const MATRIZ = async ([SE, SV, CO]) => {
  const L = require("./pruebas/lib/ts-servidor.cjs"), nada = () => { throw new Error("sin base"); }, B = { "apps/web/lib/db.ts": { db: nada, tx: nada, dbLectura: nada } };
  const { familiaFe } = L.cargarApp(SE, B), { limpiarFe } = L.cargarApp(SV, B), { KINDS_FE, cajaAlLeer, nombreSacro } = L.cargarApp(CO), mal = [];
  const LUG = [["solo tienda", "tienda", 1, 0, 0], ["tienda e iglesia", "tienda", 1, 0, 1], ["iglesia y tienda", "culto", 1, 0, 1], ["tienda y funeraria", "tienda", 1, 1, 1], ["funeraria y tienda", "fun", 1, 1, 1], ["solo funeraria", "fun", 0, 1, 1], ["solo iglesia", "culto", 0, 0, 1]];
  let vistos = 0;
  for (const [lugar, kind, caja, pieza, mixta] of LUG) for (const sub of [null, ...KINDS_FE]) for (const x of ["Ofrenda", "Presentación de niños", "Intención de misa", "Apoyo al coro", "Medalla antigua", "Bautizo"]) {
    const c = { query: async () => ({ rows: [{ tipo: kind, ov: null, sub, caja: !!caja, pieza: !!pieza, mixta: !!mixta }] }) }, name = { es: x, en: x }, donde = `«${x}» en «${lugar}» (${sub ?? "a mano"})`;
    const va = async (f) => limpiarFe(f, 2000, {}, kind === "fun", await familiaFe(c, "x", "1", f, name)).ok, caj = await va("pcaja"), don = await va("don");
    const al = cajaAlLeer({ kind, mixta: !!mixta, conCaja: !!caja }, { k: "clase", fe: "don", cents: 2000, tipo: sub, name });
    vistos++;
    if (al ? !caj : !don) mal.push(`${donde}: sale como ${al ? "precio de caja" : "donativo"} y no se deja guardar así`);
    if (caj && (nombreSacro(name) || !caja || (sub && sub !== "tienda"))) mal.push(`${donde}: no lleva precio de caja`);
    if (x === "Medalla antigua" && caja && (!sub || sub === "tienda") && !caj) mal.push(`${donde}: sí lleva precio de caja`);
  }
  console.log(JSON.stringify({ vistos, mal }));
};

export function preciosDeVerdadIglesias({ readFileSync, readdirSync, falla, ultimaFn, sinComent, codigo }) {
  let sug = 0;
  // (1) El validador de verdad, con la base de mentira (aquí no se consulta nada).
  try {
    const L = createRequire(import.meta.url)("../../pruebas/lib/ts-servidor.cjs"), nada = () => { throw new Error("sin base"); };
    const { limpiarFe } = L.cargarApp(SV, { "apps/web/lib/db.ts": { db: nada, tx: nada, dbLectura: nada } }), { KINDS_FE } = L.cargarApp(CO);
    const pasa = (f, fam, x = {}, c = 2000) => limpiarFe(f, c, x, fam === "fun", fam);
    for (const [f, suya] of [["pcaja", "tienda"], ["pieza", "fun"]]) {
      for (const fam of [...KINDS_FE, null]) if (pasa(f, fam).ok !== (fam === suya)) falla(G, SV, 0, `«${f}» en «${fam}»: solo la puede usar «${suya}»`);
      const r = pasa(f, suya, { dur: { es: "Con cita", en: "By appointment" } });
      if (!r.ok || r.k !== "fijo" || r.a.fe !== f || r.a.dur || r.a.dep || r.cents !== 2000) falla(G, SV, 0, `«${f}» se guarda como «fijo», con su precio y sin «cuándo» ni depósito`);
      if (pasa(f, suya, { dep: 100 }).ok) falla(G, SV, 0, `«${f}» no lleva depósito`);
      if (pasa(f, suya, {}, 0).ok) falla(G, SV, 0, `«${f}» lleva precio: a $0 no se guarda`);
    }
    // Los nombres: un sacramento o una ayuda no lleva precio de caja; un producto que solo lo nombra, sí. Los sugeridos de tienda y funeraria son productos.
    const { nombreSacro, cajaAlLeer } = L.cargarApp(CO), n = (es, en = es) => nombreSacro({ es, en });
    for (const x of SON) if (!n(x)) falla(G, CO, 0, `«${x}» es un sacramento o una ayuda: no lleva precio de caja`);
    for (const x of PRODUCTOS) if (n(x)) falla(G, CO, 0, `«${x}» es un producto: sí lleva precio de caja`);
    for (const m of readFileSync(`${MD}/0539_catalogo_iglesias_v1.sql`, "utf8").matchAll(/^\s*\('(NEG-FE-(?:29|3[0-3]|42|43))', '\w+', \d+, '(\{(?:[^']|'')*\})'::jsonb/gm)) { sug++; const y = JSON.parse(m[2].replace(/''/g, "'")); if (/-4[23]$/.test(m[1]) && n(y.es, y.en)) falla(G, CO, 0, `«${y.es}» es un sugerido de tienda: es un producto`); }
    if (sug < 20) falla(G, CO, 0, `solo se leyeron ${sug} sugeridos de tienda y funeraria (0539)`);
    for (const f of ["pcaja", "pieza"]) for (const fam of ["sacr", "ayuda"]) { const r = pasa(f, fam); if (r.ok || !/Donativo sugerido.*Gratis/.test(r.es)) falla(G, SV, 0, `«${f}» en «${fam}» ofrece «Donativo sugerido» o «Gratis»`); }
    const lee = (h, name, tipo = null) => cajaAlLeer(h, { k: "clase", fe: "don", cents: 1500, tipo, name: { es: name, en: name } }), T0 = { kind: "tienda", mixta: false, conCaja: true };
    if (!lee(T0, "Rosario de madera") || lee(T0, "Bautizo") || lee(T0, "Rosario", "sacr") || lee({ ...T0, kind: "culto", mixta: true }, "Rosario") || lee({ ...T0, mixta: true }, "Rosario")) falla(G, CO, 0, "un «donativo» se enseña como precio solo en una tienda y nunca en un sacramento o una ayuda");
    // familiaFe de verdad. Va en otro proceso porque espera a la base (de mentira: contesta una fila) y los guardianes corren sin esperar: lo asíncrono de aquí se perdería.
    const R = JSON.parse(execFileSync(process.execPath, ["-e", `(${MATRIZ})(${JSON.stringify([SE, SV, CO])})`], { cwd: resolve("."), encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).split("\n").find((x) => x.startsWith("{")) ?? "{}");
    if (R.vistos !== 420) falla(G, SE, 0, `familiaFe se probó en ${R.vistos ?? 0} casos y no en 420`);
    for (const x of R.mal ?? []) falla(G, SE, 0, x);
    for (const f of ["don", "curso", "tot"]) if (pasa(f, "tienda", { sem: 4 }, 100000).ok) falla(G, SV, 0, `una tienda no guarda «${f}»: su precio es el de la caja`);
    for (const c of cargarCobro(resolve(".")).COBROS) if (c.cat !== "NEG-FE" && [...c.kinds, ...Object.keys(c.formas ?? {})].some((k) => k === "pieza" || k === "pcaja")) falla(G, `lib/cobro · ${c.cat}`, 0, "el precio de caja y las piezas son solo de Iglesias");
  } catch (e) { falla(G, SV, 0, `el validador no carga: ${String(e?.message ?? e).split("\n")[0]}`); }
  // (2)
  for (const f of codigo) {
    if (!/^apps\/web\/.*\.tsx?$/.test(f) || f === SV || !readFileSync(f, "utf8").includes("limpiarFe(")) continue;
    const t = sinComent(f), n = (t.match(/\blimpiarFe\(/g) ?? []).length;
    if (f === ALTA) { if (n !== 1 || !/limpiarFe\(forma, cents, a0, forma === "tot"\)/.test(t)) falla(G, f, 0, "el alta usa limpiarFe solo con la forma de la plantilla"); continue; }
    if (f !== AC || n !== 1 || !/const familia = rub === "fe" \? await \(await import\("@\/lib\/fe"\)\)\.familiaFe\(c, a\.negocio\.id, itemId, p\?\.k, \{ es: name, en \}\) : null;/.test(t) || !/limpiarFe\(p\?\.k, Math\.round\(Number\(p\?\.price\) \* 100\), p\?\.a, fun, familia\)/.test(t))
      falla(G, f, 0, "quien guarda un servicio de Iglesias le dice a limpiarFe la familia que calculó el servidor (familiaFe)");
  }
  // (3)
  const plano = (s) => String(s ?? "").replace(/--[^\n]*/g, "").replace(/\s+/g, " ").toLowerCase(), cabe = plano(ultimaFn("fe_forma_cabe")), forma = plano(ultimaFn("items_fe_forma"));
  if (!/case forma when 'pcaja' then 'tienda' when 'pieza' then 'fun' end/.test(cabe) || !/b\.category_id = 'neg-fe'/.test(cabe)) falla(G, MD, 0, "fe_forma_cabe: caja solo en tienda y pieza solo en funeraria, y solo en NEG-FE");
  if (!/new\.svc_kind is distinct from 'fijo' or coalesce\(new\.deposit_cents, 0\) <> 0 or new\.is_extra or not fe_item_cabe\(new\.business_id, new\.svc_attrs->>'fe', new\.subcategory_id, new\.template_id\) then raise exception/.test(forma)) falla(G, MD, 0, "items_fe_forma rechaza la forma donde no va, con depósito o de otra clase");
  if (!/^.*if tg_op = 'update' and \(old\.sell or not new\.sell\) and \(new\.svc_attrs/.test(forma)) falla(G, MD, 0, "items_fe_forma también mira cuando se vuelve a encender (sell)");
  if (!/select fe_forma_cabe\(negocio, forma\) and not exists \(.*sc\.id = sub or sc\.id = \(select t\.subcategory_id from service_templates t where t\.id = plantilla\)\) and sc\.business_type is distinct from case forma when 'pcaja' then 'tienda' when 'pieza' then 'fun' end\)/.test(plano(ultimaFn("fe_item_cabe")))) falla(G, MD, 0, "fe_item_cabe: la subcategoría de lo que se ofrece, o la de su sugerido, también es de la familia");
  if (/set svc_kind = 'fijo'/.test(plano(readFileSync(`${MD}/1021_iglesias_precio_de_caja_y_piezas.sql`, "utf8")))) falla(G, MD, 0, "un «donativo» ya guardado no se convierte en la base: se enseña como precio al leerlo (cajaAlLeer)");
  const migs = readdirSync(MD).filter((x) => x.endsWith(".sql")).sort().map((x) => plano(readFileSync(`${MD}/${x}`, "utf8"))).join(" ; ");
  const crea = migs.lastIndexOf("create trigger items_fe_forma before insert or update of svc_attrs, svc_kind, business_id, deposit_cents, is_extra, subcategory_id, template_id, sell on items for each row when (new.svc_attrs->>'fe' in ('pcaja', 'pieza')) execute function items_fe_forma()");
  if (crea < 0 || /(drop|disable) trigger (if exists )?items_fe_forma\b/.test(migs.slice(crea))) falla(G, MD, 0, "el disparador items_fe_forma está puesto en items y nadie lo quita");
  for (const t of ["negocio_fe_formas", "fe_tipo_formas"]) if (migs.lastIndexOf(`create trigger ${t} after update`) <= migs.lastIndexOf(`drop trigger if exists ${t}`)) falla(G, MD, 0, `falta el disparador ${t}: lo que ya no cabe deja de venderse`);
  if (!/add column if not exists rep_countries jsonb not null default '\[\]'::jsonb/.test(migs)) falla(G, MD, 0, "los países de repatriación nacen vacíos: nadie inventa días");
  if (!/svc_attrs->>'fe' in \('pcaja', 'pieza'\) and not fe_item_cabe\(i\.business_id, i\.svc_attrs->>'fe', i\.subcategory_id, i\.template_id\)`, \[a\.negocio\.id, itemId\]\)\)\.rowCount\)\s*return no\(\"Ese precio es de una tienda/.test(sinComent(AC))) falla(G, AC, 0, "«Mostrar» dice claro que ese precio ya no cabe en el negocio");
  if (!/if \(r\.sub && r\.sub !== "tienda" && r\.sub !== "fun"\) return r\.sub;\s*const s = nombreSacro\(nombre\)[^\n]*\n\s*if \(s\) return s;/.test(sinComent(SE))) falla(G, SE, 0, "familiaFe: primero la subcategoría del servicio, luego el nombre");
  if (!/cents2 > 0 && \(antes0\?\.cents !== cents2 \|\|/.test(sinComent(AC)) || !/if \(it\.cents !== v\) await tocarLista/.test(sinComent(SE))) falla(G, AC, 0, "la fecha de la lista cambia solo con un precio");
  // La ficha, el panel y el 360 enseñan lo mismo: los tres preguntan a cajaAlLeer con lo que es el lugar, y usan su respuesta.
  for (const [f, re] of [[PU, /const fe = cajaAlLeer\(h, \{ \.\.\.x, k, fe: fe0, tipo \}\) \? "pcaja" : fe0;/], [SV, /\.\.\.\(fe && cajaAlLeer\(fe, \{ k: s\.k, fe: s\.a\?\.fe, cents: s\.cents, tipo, name: s\.name \}\) \? \{ k: "fijo", a: \{ \.\.\.s\.a, fe: "pcaja" as const \} \} : \{\}\)/],
    [AN, /\(hFe && CFe\.cajaAlLeer\(hFe, \{[^\n]*\}\) \? \{ \.\.\.x, a: \{ \.\.\.x\.a, fe: "pcaja" \} \} : x\)/]])
    if (!re.test(sinComent(f))) falla(G, f, 0, "ficha, panel y 360 enseñan igual un «donativo» de tienda (cajaAlLeer)");
  // (4)
  const T = Object.fromEntries([FI, PU, SE].map((f) => [f, sinComent(f)]));
  if (!/const conPrecio = \(s: SvcFePub\) => s\.forma === "pcaja" \|\| s\.forma === "pieza" \|\| s\.forma === "tot";\s*const pide = \(s: SvcFePub\) => !conPrecio\(s\) && \(/.test(T[FI])) falla(G, FI, 0, "lo que tiene precio no pide fecha: se paga allá");
  if (!/lista: listaAl\(h\.preciosAl, servicios\.filter\(/.test(T[PU])) falla(G, PU, 0, "la lista de precios sale de listaAl, con lo que está a la venta");
  for (const f of [FI, PU, SE]) T[f].split("\n").forEach((l, i) => { if (/precio claro|clear price/i.test(l) && !/(\blista|\bal) \? /.test(l)) falla(G, f, i + 1, "«precio claro» sale solo si hay lista de precios"); });
  if (/rep_days|\brep0\b/.test(T[SE]) || /\d ?[–-] ?\d+ (días|days)/.test(T[FI] + T[PU])) falla(G, SE, 0, "los días de repatriación son los que puso la funeraria (rep_countries), nunca unos de fábrica");
}
