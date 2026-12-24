/* Alta · Lo que el alta NO sugiere: lo que el catálogo aprobado de su categoría tiene en «abogado», en espera, apagado o que pide una licencia o un permiso. En el alta
   ninguna licencia está comprobada todavía, así que no se ofrece a nadie; se agrega después, desde el panel. Parte PURA: la usan la pantalla (Publica) y publicar().
   Los datos los arma lib/onb/sugerencias.ts con la misma fuente que el panel (service_templates y subcategory_controls). Guardián sugerenciasDelAlta. */
export type ControlAlta = {
  subs: Record<string, string>; // nombre de la subcategoría (normalizado, en español) → id
  enteras: string[]; // subcategorías enteras en abogado o permiso
  sug: Record<string, [ret: string[], libres: string[], propia?: 1]>; // sugerencia → subcategorías donde su artículo está retenido y donde no (solo las que tienen alguna retenida); propia: manda solo la suya, sin mirar las demás
};
export const nnSub = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/* ¿Esta sugerencia se retiene para quien eligió estas subcategorías? Manda el artículo de sus propias subcategorías; si ninguna lo tiene, basta con que esté retenido
   en alguna otra (el más estricto). Con todas las suyas retenidas enteras, no se sugiere nada. */
export function retenida(c: ControlAlta | null | undefined, elegidas: readonly string[], nombre: string): boolean {
  if (!c) return true; // sin saber el control no se sugiere
  const ids = elegidas.map((s) => c.subs[nnSub(s)]).filter((x): x is string => !!x), vivas = ids.filter((x) => !c.enteras.includes(x));
  if (ids.length && !vivas.length) return true;
  const x = c.sug[nombre];
  if (!x) return false;
  if (vivas.some((s) => x[0].includes(s))) return true;
  return !x[2] && !vivas.some((s) => x[1].includes(s));
}

export type DatosControl = { enteras: Record<string, string>; propias: Record<string, string[]>; sug: Record<string, Record<string, [string, string, number][]>> };
export type FilasControl = { subs: { id: string; cat: string; es: string }[]; controles: { id: string }[]; articulos: { sub: string; key: string; ret: boolean }[]; encendidas: { id: string }[] };
/* Junta el archivo aprobado con lo que dice la base. Una subcategoría está entera en abogado o permiso si la base lo dice, o si lo dice su archivo y su catálogo sigue apagado; sus
   artículos quedan retenidos con ella aunque uno por uno estén en «normal». */
export function arma(cats: readonly string[], D: DatosControl, F: FilasControl): Record<string, ControlAlta> {
  const encendidas = new Set(F.encendidas.map((x) => x.id)), vivo = new Map(F.articulos.map((x) => [`${x.sub}|${x.key}`, x.ret]));
  const enteras = new Set([...F.controles.map((x) => x.id), ...Object.keys(D.enteras).filter((id) => !encendidas.has(id))]);
  return Object.fromEntries(cats.map((cat) => {
    const sug: ControlAlta["sug"] = {};
    for (const [n, refs] of Object.entries(D.sug[cat] ?? {})) {
      // Lo que retuvo solo la subcategoría entera deja de estarlo si el equipo la suelta: por eso el archivo manda únicamente mientras el artículo no esté en la base.
      const R = refs.map(([sub, key, ret]) => ({ sub, ret: enteras.has(sub) || (vivo.get(`${sub}|${key}`) ?? ret === 1) }));
      if (!R.some((x) => x.ret)) continue;
      const ret = [...new Set(R.filter((x) => x.ret).map((x) => x.sub))], libres = [...new Set(R.map((x) => x.sub))].filter((s) => !ret.includes(s));
      sug[n] = D.propias[cat]?.includes(n) ? [ret, libres, 1] : [ret, libres];
    }
    return [cat, { subs: Object.fromEntries(F.subs.filter((x) => x.cat === cat).map((x) => [nnSub(x.es), x.id])), enteras: [...enteras].filter((id) => id.startsWith(cat + "-")), sug }];
  }));
}
