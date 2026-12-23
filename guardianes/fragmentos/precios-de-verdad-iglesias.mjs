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

export function preciosDeVerdadIglesias({ readFileSync, readdirSync, falla, ultimaFn, sinComent, codigo }) {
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
    for (const f of ["don", "curso", "tot"]) if (pasa(f, "tienda", { sem: 4 }, 100000).ok) falla(G, SV, 0, `una tienda no guarda «${f}»: su precio es el de la caja`);
    for (const c of cargarCobro(resolve(".")).COBROS) if (c.cat !== "NEG-FE" && [...c.kinds, ...Object.keys(c.formas ?? {})].some((k) => k === "pieza" || k === "pcaja")) falla(G, `lib/cobro · ${c.cat}`, 0, "el precio de caja y las piezas son solo de Iglesias");
  } catch (e) { falla(G, SV, 0, `el validador no carga: ${String(e?.message ?? e).split("\n")[0]}`); }
  // (2)
  for (const f of codigo) {
    if (!/^apps\/web\/.*\.tsx?$/.test(f) || f === SV || !readFileSync(f, "utf8").includes("limpiarFe(")) continue;
    const t = sinComent(f), n = (t.match(/\blimpiarFe\(/g) ?? []).length;
    if (f === ALTA) { if (n !== 1 || !/limpiarFe\(forma, cents, a0, forma === "tot"\)/.test(t)) falla(G, f, 0, "el alta usa limpiarFe solo con la forma de la plantilla"); continue; }
    if (f !== AC || n !== 1 || !/const familia = rub === "fe" \? await \(await import\("@\/lib\/fe"\)\)\.familiaFe\(c, a\.negocio\.id, itemId\) : null;/.test(t) || !/limpiarFe\(p\?\.k, Math\.round\(Number\(p\?\.price\) \* 100\), p\?\.a, fun, familia\)/.test(t))
      falla(G, f, 0, "quien guarda un servicio de Iglesias le dice a limpiarFe la familia que calculó el servidor (familiaFe)");
  }
  // (3)
  const plano = (s) => String(s ?? "").replace(/--[^\n]*/g, "").replace(/\s+/g, " ").toLowerCase(), cabe = plano(ultimaFn("fe_forma_cabe")), forma = plano(ultimaFn("items_fe_forma"));
  if (!/case forma when 'pcaja' then 'tienda' when 'pieza' then 'fun' end/.test(cabe) || !/b\.category_id = 'neg-fe'/.test(cabe)) falla(G, MD, 0, "fe_forma_cabe: caja solo en tienda y pieza solo en funeraria, y solo en NEG-FE");
  if (!/new\.svc_kind is distinct from 'fijo' or coalesce\(new\.deposit_cents, 0\) <> 0 or new\.is_extra or not fe_forma_cabe\(new\.business_id, new\.svc_attrs->>'fe'\) then raise exception/.test(forma)) falla(G, MD, 0, "items_fe_forma rechaza la forma donde no va, con depósito o de otra clase");
  const migs = readdirSync(MD).filter((x) => x.endsWith(".sql")).sort().map((x) => plano(readFileSync(`${MD}/${x}`, "utf8"))).join(" ; ");
  const crea = migs.lastIndexOf("create trigger items_fe_forma before insert or update of svc_attrs, svc_kind, business_id, deposit_cents, is_extra on items for each row when (new.svc_attrs->>'fe' in ('pcaja', 'pieza')) execute function items_fe_forma()");
  if (crea < 0 || /(drop|disable) trigger (if exists )?items_fe_forma\b/.test(migs.slice(crea))) falla(G, MD, 0, "el disparador items_fe_forma está puesto en items y nadie lo quita");
  for (const t of ["negocio_fe_formas", "fe_tipo_formas"]) if (migs.lastIndexOf(`create trigger ${t} after update`) <= migs.lastIndexOf(`drop trigger if exists ${t}`)) falla(G, MD, 0, `falta el disparador ${t}: lo que ya no cabe deja de venderse`);
  if (!/add column if not exists rep_countries jsonb not null default '\[\]'::jsonb/.test(migs)) falla(G, MD, 0, "los países de repatriación nacen vacíos: nadie inventa días");
  // (4)
  const T = Object.fromEntries([FI, PU, SE].map((f) => [f, sinComent(f)]));
  if (!/const conPrecio = \(s: SvcFePub\) => s\.forma === "pcaja" \|\| s\.forma === "pieza" \|\| s\.forma === "tot";\s*const pide = \(s: SvcFePub\) => !conPrecio\(s\) && \(/.test(T[FI])) falla(G, FI, 0, "lo que tiene precio no pide fecha: se paga allá");
  if (!/lista: listaAl\(h\.preciosAl, servicios\.filter\(/.test(T[PU])) falla(G, PU, 0, "la lista de precios sale de listaAl, con lo que está a la venta");
  for (const f of [FI, PU, SE]) T[f].split("\n").forEach((l, i) => { if (/precio claro|clear price/i.test(l) && !/(\blista|\bal) \? /.test(l)) falla(G, f, i + 1, "«precio claro» sale solo si hay lista de precios"); });
  if (/rep_days|\brep0\b/.test(T[SE]) || /\d ?[–-] ?\d+ (días|days)/.test(T[FI] + T[PU])) falla(G, SE, 0, "los días de repatriación son los que puso la funeraria (rep_countries), nunca unos de fábrica");
}
