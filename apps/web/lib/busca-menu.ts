import { cumple, type Dietary } from "./dieta";

/* C-6, pieza 3 (docs/diseno/plan/c6-menu-y-alergias.md, regla 5) · Buscar dentro del menú de UN negocio: por nombre, descripción o categoría, y por lo que el negocio declaró. Sin base:
   el menú ya está en la página. Lo no dicho nunca pasa un filtro de dieta.
   Comparado (regla 4): Uber Eats y DoorDash («Search in store», con los platos en su sitio, por categorías). */
export type PlatoBusca = { id: string; name: string; desc: string };
export const sinTildes = (t: string) => t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
export function buscaMenu(o: { secs: { id: string; name: string; items: string[] }[]; platos: Readonly<Record<string, PlatoBusca | undefined>>; dicho: (id: string) => Dietary; q: string; filtros: readonly string[] }): Set<string> | null {
  const palabras = sinTildes(o.q).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  if (!palabras.length && !o.filtros.length) return null; // sin nada que buscar, el menú entero
  const r = new Set<string>();
  for (const s of o.secs) for (const id of s.items) {
    const p = o.platos[id]; if (!p) continue;
    const T = sinTildes(`${p.name} ${p.desc} ${s.name}`).split(/[^\p{L}\p{N}]+/u);
    if (palabras.every((w) => T.some((t) => t.startsWith(w))) && o.filtros.every((f) => cumple(o.dicho(id), f))) r.add(id);
  }
  return r;
}
