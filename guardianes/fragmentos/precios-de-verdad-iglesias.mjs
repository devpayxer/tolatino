// 23 dic · Guardián preciosDeVerdadIglesias (Iglesias, Ig-2; docs/diseno/plan/iglesias-completa.md §5 «Dinero»). Se suma a ayudaGratisIglesia, que sigue igual. Las dos
//   formas con precio de verdad son de UNA familia cada una, se pagan allá y nunca llevan depósito:
//   (1) el validador REAL (limpiarFe): «caja» solo en una tienda religiosa o botánica y «pieza» solo en una funeraria; sin depósito, sin «cuándo» (no se pide fecha), y una tienda
//       no guarda donativo, total ni curso; ninguna otra categoría tiene esas formas (lib/cobro);
//   (2) quien lo llama dice la familia; solo el alta del catálogo (la forma la trae la plantilla de su subcategoría) no la dice;
//   (3) la base lo cumple venga la fila de donde venga (items_fe_forma y fe_forma_cabe, 1021) y nadie lo quita después;
//   (4) la ficha: nada con precio pide fecha; «precio claro» sale solo si hay lista de precios; los días de repatriación no nacen de fábrica.
// Al revés: pruebas/alreves/alrevesPreciosDeVerdadIglesias.cjs. Lo que pasa de verdad: pruebas/e2e/fe-precios.cjs.
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { cargarCobro } from "../../scripts/catalogo/cobro.mjs";
const G = "preciosDeVerdadIglesias";
export const NOMBRE = G;
const SV = "apps/web/lib/servicios.ts", AC = "apps/web/app/panel/acciones-servicios.ts", ALTA = "apps/web/lib/onb/alta-catalogo.ts", CO = "apps/web/lib/fe-comun.ts", SE = "apps/web/lib/fe.ts",
  PU = "apps/web/lib/fe-publico.ts", FI = "apps/web/app/(app)/n/[id]/Fe.tsx", MD = "packages/db/migrations";

const SON = ["Bautizo", "BAUTIZOS", "Bautizo privado", "Bautizo de niños", "Boda", "Primera comunión", "Confirmación", "Quinceañera", "Misa de quinceañera", "Santa Misa por difuntos", "Ceremonia de boda", "Preparación para la confirmación", "Clases de catecismo",
  "Vela + bautizo", "Despensa", "Despensa de alimentos", "Donación de ropa", "Oración por los enfermos", "Consejería matrimonial", "Baptism", "Wedding ceremony", "First communion", "Mass for the deceased", "Food pantry", "Marriage counseling", "Matrimonio"];
const PRODUCTOS = ["Vela de bautizo", "Recuerdos de primera comunión", "Biblia para confirmación", "Vestido de quinceañera", "Recuerdos de bautizo, boda y comunión", "Baptism candle", "First communion gifts", "Mass card", "Catecismo de la Iglesia Católica", "Misal diario", "Rosario",
  "Oración a San Judas", "Prayer card", "Ropa de bautizo", "Arras de boda", "Urna", "Certificado de bautizo"];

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
    const lee = (kind, name, tipo = null) => cajaAlLeer(kind, { k: "clase", fe: "don", cents: 1500, tipo, name: { es: name, en: name } });
    if (!lee("tienda", "Rosario de madera") || lee("tienda", "Bautizo") || lee("tienda", "Rosario", "sacr") || lee("culto", "Rosario")) falla(G, CO, 0, "un «donativo» se enseña como precio solo en una tienda y nunca en un sacramento o una ayuda");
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
  if (!/svc_attrs->>'fe' in \('pcaja', 'pieza'\) and not fe_item_cabe\(i\.business_id, i\.svc_attrs->>'fe', i\.subcategory_id, i\.template_id\)/.test(sinComent(AC))) falla(G, AC, 0, "«Mostrar» dice claro que ese precio ya no cabe en el negocio");
  if (!/if \(r\.sub && r\.sub !== "tienda" && r\.sub !== "fun"\) return r\.sub;\s*const s = nombreSacro\(nombre\)[^\n]*\n\s*if \(s\) return s;/.test(sinComent(SE))) falla(G, SE, 0, "familiaFe: primero la subcategoría del servicio, luego el nombre");
  if (!/cents2 > 0 && \(antes0\?\.cents !== cents2 \|\|/.test(sinComent(AC)) || !/if \(it\.cents !== v\) await tocarLista/.test(sinComent(SE))) falla(G, AC, 0, "la fecha de la lista cambia solo con un precio");
  // (4)
  const T = Object.fromEntries([FI, PU, SE].map((f) => [f, sinComent(f)]));
  if (!/const conPrecio = \(s: SvcFePub\) => s\.forma === "pcaja" \|\| s\.forma === "pieza" \|\| s\.forma === "tot";\s*const pide = \(s: SvcFePub\) => !conPrecio\(s\) && \(/.test(T[FI])) falla(G, FI, 0, "lo que tiene precio no pide fecha: se paga allá");
  if (!/lista: listaAl\(h\.preciosAl, servicios\.filter\(/.test(T[PU])) falla(G, PU, 0, "la lista de precios sale de listaAl, con lo que está a la venta");
  for (const f of [FI, PU, SE]) T[f].split("\n").forEach((l, i) => { if (/precio claro|clear price/i.test(l) && !/(\blista|\bal) \? /.test(l)) falla(G, f, i + 1, "«precio claro» sale solo si hay lista de precios"); });
  if (/rep_days|\brep0\b/.test(T[SE]) || /\d ?[–-] ?\d+ (días|days)/.test(T[FI] + T[PU])) falla(G, SE, 0, "los días de repatriación son los que puso la funeraria (rep_countries), nunca unos de fábrica");
}
