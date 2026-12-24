import { llaveBusqueda } from "./acciones";

/* 24 dic (S-75) · La dirección de una búsqueda sin lo buscado: `u` trae los filtros y, en `campo`, lo escrito; sale con ?b=<llave> en su lugar. Si mientras tanto se pidió otra
   (se sigue escribiendo), la de antes no llega: null. `fallo`: sin conexión o buscando demasiado seguido no se busca, y se dice. */
const SIN_RED = { es: "Sin conexión: no se pudo buscar.", en: "No connection: could not search." };
const SEGUIDO = { es: "Buscaste muchas veces seguidas. Espera un minuto.", en: "Too many searches in a row. Wait a minute." };
let turno = 0;
export async function direccionDe(ruta: string, u: URLSearchParams, campo = "q", fallo?: (m: { es: string; en: string }) => void): Promise<string | null> {
  const mio = ++turno, t = u.get(campo)?.trim();
  u.delete("bv");
  if (u.has(campo)) { u.delete(campo); u.delete("b"); }
  if (t) {
    const r = await llaveBusqueda(t).catch(() => null);
    if (mio !== turno) return null;
    if (!r?.b) { fallo?.(r && "tope" in r && r.tope ? SEGUIDO : SIN_RED); return null; }
    u.set("b", r.b);
  }
  return `${ruta}${u.size ? `?${u}` : ""}`;
}
