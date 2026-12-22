/* Lo que las listas traen como marca y es una REGLA que la app tiene que hacer cumplir (docs/diseno/plan/ca7a.md, C1): una etiqueta que no obliga a nada sería falsa. No
   se guarda en catalog_marks. La edad va a su columna, service_templates.age_min (0535); lo demás lo rechaza el generador y dice qué espera. */
export const EDAD_DE_MARCA: Readonly<Record<string, 18 | 21>> = { "18+": 18, "21+": 21, edad21: 21 };
const C1 = "en la porción C va en fuera.marcas_porcion_c, a su columna (columnasDeReglas)";
const REGLAS: Readonly<Record<string, string>> = {
  alcohol: `el alcohol pide clase y 21 años, y sus mililitros en el editor de alcohol: ${C1}`,
  tabaco: `tabaco y vape van con 21 años y solo en la tienda: ${C1}`,
  ebt: `EBT solo va en productos de Mercados: ${C1}`,
  tienda: `«solo en la tienda» cierra el pedido en línea: ${C1}`,
  solo_contacto: "«no se vende ni se reserva en la app» es una regla y nadie la hace cumplir a un sugerido: falta decidir en qué porción entra",
};
/* En una sola categoría la palabra es una regla; en otra, no (Noche: un espacio privado). */
const REGLAS_CAT: Readonly<Record<string, string>> = {
  "NEG-SALUD:privado": "«reseña sin perfil público y aviso neutro» es una regla de privacidad y nadie la hace cumplir por servicio: falta decidir en qué porción entra",
};
/* Por qué esa palabra no es una marca (y qué espera), o null. «alcohol:vino», «alcohol:cerveza»… son alcohol. */
export function reglaDeMarca(cat: string, palabra: string): string | null {
  const k = palabra.split(":")[0]!, c = `${cat}:${palabra}`;
  return Object.hasOwn(REGLAS_CAT, c) ? REGLAS_CAT[c]! : Object.hasOwn(REGLAS, k) ? REGLAS[k]! : null;
}
/* CA-7a, porción C (0571) · Las reglas de un plato o producto (fuera.marcas_porcion_c) en las columnas de su plantilla, que la base hace cumplir y su fila hereda. Con varias
   clases de alcohol no hay UNA que vender: alcohol_class queda nula y solo en la tienda. Una palabra que no está aquí es un error (mala). */
export const CLASES_ALCOHOL = ["cerveza", "vino", "rtd", "licor"] as const;
export type ReglasProducto = { ebt: boolean; tienda: boolean; restringido: "alcohol" | "tabaco" | null; alcohol: string | null; edad: 0 | 21; mala: string | null };
export function columnasDeReglas(palabras: readonly string[]): ReglasProducto {
  const clases = [...new Set(palabras.filter((p) => p.startsWith("alcohol:")).map((p) => p.slice(8)))], tabaco = palabras.includes("tabaco");
  const mala = palabras.find((p) => !["ebt", "tienda", "tabaco"].includes(p) && !(p.startsWith("alcohol:") && (CLASES_ALCOHOL as readonly string[]).includes(p.slice(8))))
    ?? (tabaco && clases.length ? "tabaco con alcohol" : null) ?? (palabras.includes("ebt") && (tabaco || clases.length) ? "ebt con edad" : null);
  return { ebt: palabras.includes("ebt"), tienda: tabaco || clases.length > 1 || palabras.includes("tienda"), restringido: tabaco ? "tabaco" : clases.length ? "alcohol" : null,
    alcohol: clases.length === 1 ? clases[0]! : null, edad: tabaco || clases.length ? 21 : 0, mala };
}
