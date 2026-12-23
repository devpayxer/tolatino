/* TR-2 · Los sugeridos que llevan {ciudad} en el nombre o la descripción («{ciudad} → Nueva York», 0877): sale el nombre de la ciudad del negocio. Una ruta a la propia ciudad no
   se sugiere. Sin ciudad (todavía no se sabe) dice «Tu ciudad». Datos puros. */
type Bi = { es: string; en: string };
const pon = (t: string, c: string) => t.replaceAll("{ciudad}", c);
const mayus = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
/* El nombre de un sugerido, con la ciudad puesta. */
export const nombreCiudad = (x: Bi, ciudad: string | null): Bi => (`${x.es}${x.en}`.includes("{ciudad}") ? { es: mayus(pon(x.es, ciudad ?? "tu ciudad")), en: mayus(pon(x.en ?? "", ciudad ?? "your city")) } : x);
export function conCiudad<T extends { name: Bi; desc: Bi | null; a: { to?: Bi } }>(L: readonly T[], ciudad: string | null): T[] {
  const b = (x: Bi) => nombreCiudad(x, ciudad);
  return L.filter((t) => !ciudad || !t.name.es.includes("{ciudad}") || t.a.to?.es !== ciudad).map((t) => ({ ...t, name: b(t.name), desc: t.desc && b(t.desc) }));
}
