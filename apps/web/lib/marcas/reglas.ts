/* Lo que las listas traen como marca y es una REGLA que la app tiene que hacer cumplir (docs/diseno/plan/ca7a.md, C1): una etiqueta que no obliga a nada sería falsa. No
   se guarda en catalog_marks. La edad va a su columna, service_templates.age_min (0535); lo demás lo rechaza el generador y dice qué espera. */
export const EDAD_DE_MARCA: Readonly<Record<string, 18 | 21>> = { "18+": 18, "21+": 21, edad21: 21 };
const C1 = "entra en la porción C (C1)";
const REGLAS: Readonly<Record<string, string>> = {
  alcohol: `el alcohol pide clase, mililitros y 21 años, en el editor de alcohol: ${C1}`,
  tabaco: `tabaco y vape van con 21 años y solo en la tienda: ${C1}`,
  ebt: `EBT va en su columna: ${C1}`,
  tienda: `«solo en la tienda» va en su columna: ${C1}`,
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
