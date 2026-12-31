/* Las búsquedas recientes de este navegador: las mismas en la página de Buscar y en el desplegable. */
const RECIENTES = "tl-buscar-recientes";
export const leer = (): string[] => { try { const x = JSON.parse(localStorage.getItem(RECIENTES) ?? "[]"); return Array.isArray(x) ? x.filter((s) => typeof s === "string").slice(0, 8) : []; } catch { return []; } };
export const guardar = (l: string[]) => { try { localStorage.setItem(RECIENTES, JSON.stringify(l.slice(0, 8))); } catch { /* sin almacenamiento */ } };
/* Lo buscado pasa al principio, sin repetirse. */
export const anotar = (s: string): string[] => { const l = [s, ...leer().filter((x) => x.toLowerCase() !== s.toLowerCase())]; guardar(l); return l; };
