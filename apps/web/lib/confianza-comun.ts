/* 23 dic (Hogar H-3 · docs/diseno/plan/hogar-3.md) · Lo que se dice de la confianza de un negocio de Hogar, para el servidor y la pantalla. Tres palabras y ninguna más:
   «verificada» (el equipo la revisó en el registro oficial; solo una licencia o un registro), «declarada por el negocio» y «sin declarar». Las listas son cerradas:
   el negocio marca, no escribe, así que nada promete lo que nadie comprobó. Ningún texto nombra un estado: el estado es dato. */
export type Bi = { es: string; en: string };
export type EstadoConf = "verificada" | "declarada" | "sin";
export type TipoConf = "licencia" | "registro" | "seguro" | "fianza" | "antecedentes";
export type ConfPublica = { clase: string; tipo: TipoConf; t: Bi; estado: EstadoConf };
export const MESES_GARANTIA = [0, 1, 3, 6, 12, 24, 36, 60, 120] as const;
export const CUBRE: Record<string, Bi> = {
  mano_obra: { es: "La mano de obra", en: "Labor" },
  materiales: { es: "Los materiales que puso el negocio", en: "Materials the business supplied" },
  equipo: { es: "El equipo instalado", en: "Installed equipment" },
  ajustes: { es: "Ajustes después del trabajo", en: "Adjustments after the job" },
};
export const NO_CUBRE: Record<string, Bi> = {
  mal_uso: { es: "Mal uso o golpes", en: "Misuse or impact" },
  desgaste: { es: "Desgaste normal", en: "Normal wear" },
  otros: { es: "Cambios hechos por otra persona", en: "Changes made by someone else" },
  clima: { es: "Daños del clima", en: "Weather damage" },
  del_cliente: { es: "Piezas que compró el cliente", en: "Parts the customer bought" },
};
export type Garantia = { sub: string | null; meses: number; cubre: string[]; noCubre: string[] };

/* Seguro y fianza son masculino y femenino: la palabra concuerda con lo que se declara. */
export function estadoTexto(x: Pick<ConfPublica, "tipo" | "estado">): Bi {
  const o = x.tipo === "seguro" || x.tipo === "registro", p = x.tipo === "antecedentes";
  if (x.estado === "verificada") return { es: o ? "Verificado" : "Verificada", en: "Verified" };
  if (x.estado === "declarada") return { es: `${p ? "Declarados" : o ? "Declarado" : "Declarada"} por el negocio`, en: "Declared by the business" };
  return { es: "Sin declarar", en: "Not declared" };
}
export function mesesTexto(n: number): Bi {
  if (n <= 0) return { es: "Sin garantía", en: "No warranty" };
  if (n % 12 === 0) { const a = n / 12; return { es: `${a} ${a === 1 ? "año" : "años"}`, en: `${a} ${a === 1 ? "year" : "years"}` }; }
  return { es: `${n} ${n === 1 ? "mes" : "meses"}`, en: `${n} ${n === 1 ? "month" : "months"}` };
}
const junta = (L: string[], y: string) => (L.length < 2 ? (L[0] ?? "") : `${L.slice(0, -1).join(", ")} ${y} ${L[L.length - 1]}`);
const min1 = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
/* «Cubre la mano de obra y el equipo instalado. No cubre mal uso o golpes.» */
export function garantiaDetalle(g: Pick<Garantia, "cubre" | "noCubre">): Bi {
  const f = (L: string[], D: Record<string, Bi>, k: "es" | "en") => junta(L.filter((x) => D[x]).map((x) => min1(D[x]![k])), k === "es" ? "y" : "and");
  const a = { es: f(g.cubre, CUBRE, "es"), en: f(g.cubre, CUBRE, "en") }, n = { es: f(g.noCubre, NO_CUBRE, "es"), en: f(g.noCubre, NO_CUBRE, "en") };
  return { es: `${a.es ? `Cubre ${a.es}.` : ""}${n.es ? ` No cubre ${n.es}.` : ""}`.trim(), en: `${a.en ? `Covers ${a.en}.` : ""}${n.en ? ` Does not cover ${n.en}.` : ""}`.trim() };
}
