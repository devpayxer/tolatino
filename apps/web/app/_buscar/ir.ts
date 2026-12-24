import { llaveBusqueda } from "./acciones";

/* 24 dic (S-75) · La dirección de una búsqueda sin lo buscado: `u` trae los filtros y, en `campo`, lo escrito; sale con ?b=<llave> en su lugar. Si mientras tanto se pidió otra
   (se sigue escribiendo), la de antes no llega: null. `fallo`: sin conexión no se busca, y se dice. */
let turno = 0;
export async function direccionDe(ruta: string, u: URLSearchParams, campo = "q", fallo?: () => void): Promise<string | null> {
  const mio = ++turno, t = u.get(campo)?.trim();
  if (u.has(campo)) { u.delete(campo); u.delete("b"); }
  if (t) {
    const b = await llaveBusqueda(t).catch(() => null);
    if (mio !== turno) return null;
    if (!b) { fallo?.(); return null; }
    u.set("b", b);
  }
  return `${ruta}${u.size ? `?${u}` : ""}`;
}
