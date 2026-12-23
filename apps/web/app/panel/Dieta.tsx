import type { PanelBloqueT as Bloque } from "@tolatino/ui";
import { NOMBRES, NUEVE, SIN_SEPARAR, contradiceTexto, loDicho, marSinDecir, sinSeparar, type Clave, type Dietary } from "@/lib/dieta";

/* C-6, pieza 1 (docs/diseno/plan/c6-menu-y-alergias.md, reglas 1 a 4) · «Alergias y dieta» en el editor de un plato o de una opción: lo que lleva, lo que no lleva y lo que es. Lo que
   no se toca queda SIN DECIR, y la página del negocio lo dice así. Tocar una en un lado la quita del otro; tocarla otra vez la deja sin decir.
   Comparado (regla 4): Toast (los alérgenos del plato y de cada opción) y Uber Eats (el negocio declara y el cliente lo ve en la ficha). */
export function dietaBloques(E2: (es: string, en: string) => string, o: { d: Dietary; tags: readonly string[]; set: (d: Dietary) => void; opcion?: boolean }): Bloque[] {
  const { d } = o, bi = (x: { es: string; en: string }) => E2(x.es, x.en);
  const pon = (k: Clave, v: "si" | "no") => { const n = { ...d }; if (n[k] === v) delete n[k]; else n[k] = v; o.set(n); };
  const chip = (k: Clave, v: "si" | "no") => ({ l: bi(v === "si" && (NUEVE as readonly string[]).includes(k) || k === "gluten" && v === "si" ? NOMBRES[k].n : NOMBRES[k][v]), v: d[k] === v ? "selected" : "filter", onClick: () => pon(k, v) });
  const viejas = sinSeparar(d, o.tags), choca = contradiceTexto(d) ?? marSinDecir(d, o.tags), falta = loDicho(d, o.tags).sinDecir, B: Bloque[] = [];
  if (viejas.length) B.push({ type: "note", tone: "warn", icon: "warning", t: viejas.map((t) => E2(`Antes marcaste «${SIN_SEPARAR[t].n.es}». Dinos cuál: tu cliente ve las dos juntas hasta que lo separes.`, `You marked “${SIN_SEPARAR[t].n.en}” before. Tell us which one: your customer sees both together until you do.`)).join(" ") });
  B.push({ type: "chips", k: E2("LLEVA", "CONTAINS"), help: E2("TOCA TODO LO QUE TENGA", "TAP EVERYTHING IN IT"), items: [...NUEVE, "gluten" as const].map((k) => chip(k, "si")) },
    { type: "chips", k: E2("NO LLEVA", "DOES NOT CONTAIN"), help: E2("SOLO SI ESTÁS SEGURO", "ONLY IF YOU ARE SURE"), items: [...NUEVE, "gluten" as const].map((k) => chip(k, "no")) },
    { type: "chips", k: E2("ES", "IT IS"), items: (["vegetariano", "vegano", "halal", "picante"] as const).map((k) => chip(k, "si")) });
  if (choca) B.push({ type: "note", tone: "danger", icon: "warning", t: bi(choca) });
  else if (falta.length) B.push({ type: "note", tone: "info", icon: "info", t: o.opcion
    ? E2(`Sin decir: ${falta.map((x) => x.es.toLowerCase()).join(", ")}. Si el plato dice que no lo lleva, al elegir esta opción le avisamos al cliente que te pregunte.`, `Not said: ${falta.map((x) => x.en.toLowerCase()).join(", ")}. If the item says it does not contain it, picking this option tells the customer to ask you.`)
    : E2(`Sin decir: ${falta.map((x) => x.es.toLowerCase()).join(", ")}. Tu página dice que no lo has dicho; nunca que no lo lleva.`, `Not said: ${falta.map((x) => x.en.toLowerCase()).join(", ")}. Your page says you have not said it, never that it is not in it.`) });
  return B;
}
