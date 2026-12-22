/* E-2 · El filtro por familia y subcategoría de Auto (Colas › Cotizaciones y piezas, Colas › Urgencias, Transacciones › Auto y Analítica): primero la familia
   (las 10 de lib/catalogo-sub.ts) y, con una familia, sus subcategorías; «Sin subcategoría» para lo que no la tiene. Solo bloques del sistema (chips). */
import type { PanelBloqueT as Bloque } from "@tolatino/ui";
import type { SubAuto } from "@/lib/admin-urgencias";
import { FAMILIA_PUB } from "@/lib/catalogo-auto-comun";

type EF = (es: string, en: string) => string;
export function filtroSubAuto(o: { subs: SubAuto[]; fam: string | null; sub: string | null; E2: EF; en: boolean; sinSub?: boolean; ir: (p: { fam: string | null; sub: string | null }) => void }): Bloque[] {
  const F = FAMILIA_PUB as Record<string, { es: string; en: string }>, famDeSub = o.sub ? o.subs.find((x) => x.id === o.sub)?.familia ?? null : null, fam = o.fam ?? famDeSub;
  const familias = Object.keys(F).filter((k) => o.subs.some((x) => x.familia === k));
  const B: Bloque[] = [{ type: "chips", k: o.E2("FAMILIA", "FAMILY"), items: [{ l: o.E2("Todas", "All"), v: !fam && !o.sub ? "selected" : "filter", onClick: () => o.ir({ fam: null, sub: null }) },
    ...familias.map((k) => ({ l: o.en ? F[k]!.en : F[k]!.es, v: fam === k ? "selected" : "filter", onClick: () => o.ir({ fam: k, sub: null }) })),
    ...(o.sinSub ? [{ l: o.E2("Sin subcategoría", "No subcategory"), v: o.sub === "sin" ? "selected" : "filter", onClick: () => o.ir({ fam: null, sub: "sin" }) }] : [])] }];
  if (fam) B.push({ type: "chips", k: o.E2("SUBCATEGORÍA", "SUBCATEGORY"), items: o.subs.filter((x) => x.familia === fam).map((x) => ({ l: o.en ? x.en : x.es, v: o.sub === x.id ? "selected" : "filter", onClick: () => o.ir({ fam: null, sub: x.id }) })) });
  return B;
}
