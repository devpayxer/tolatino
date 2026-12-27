import "server-only";
import { db } from "./db";
import { uuidONulo } from "./llave-sql";

/* La regla única de la zona: ¿ese negocio llega a ese punto? Vive en la base (negocio_llega y punto_de_casa, 0730) y esta es su única puerta en la app: ninguna otra
   consulta mide el radio ni da por buena una dirección sin punto (guardián zonaUnaSolaRegla).
   - Falta el punto del negocio o el de la casa: no se promete. Son respuestas propias, para que la pantalla diga cuál falta.
   - Se mide desde el punto público del negocio (geo_publico), nunca desde el exacto. Radio vacío = 20 millas.
   - Una casa que no se ubicó vale por el centro de su código postal.
   - «Sin límite» se pide con sinLimite (expresión SQL de sí o no); nunca por dejar el radio vacío. */
export type Zona = "dentro" | "fuera" | "sin_punto_negocio" | "sin_punto_destino";

/** El punto de una casa guardada. `a` = alias de user_addresses. */
export const PUNTO_CASA = (a: string) => `punto_de_casa(${a}.geo, ${a}.zip)`;
/** Sí o no, para filtrar. `b` = alias de businesses; `destino` = expresión geography. */
export const LLEGA = (b: string, destino: string, sinLimite = "false") => `negocio_llega(${b}.geo_publico, ${b}.service_radius_mi, ${destino}, ${sinLimite})`;
/** Cuál de las cuatro, para decirlo en la pantalla. */
export const ZONA = (b: string, destino: string, sinLimite = "false") =>
  `case when ${b}.geo_publico is null then 'sin_punto_negocio' when ${destino} is null then 'sin_punto_destino' when ${LLEGA(b, destino, sinLimite)} then 'dentro' else 'fuera' end`;

type Q = Pick<ReturnType<typeof db>, "query">;
/** La de un negocio para una casa guardada de esa persona o para un punto. Nulo: ese negocio no existe, o esa casa no es suya. */
export async function zonaPara(c: Q, negocio: string, destino: { casa: string; usuario: string } | { lat: number; lng: number }): Promise<Zona | null> {
  if ("casa" in destino)
    return (await c.query<{ z: Zona }>(`select ${ZONA("b", PUNTO_CASA("a"))} as z from businesses b, user_addresses a where b.id = $1 and a.id = $2::uuid and a.user_id = $3::uuid and a.removed_at is null`,
      [negocio, uuidONulo(destino.casa), uuidONulo(destino.usuario)])).rows[0]?.z ?? null;
  const hay = Number.isFinite(destino.lat) && Number.isFinite(destino.lng) && Math.abs(destino.lat) <= 90 && Math.abs(destino.lng) <= 180;
  return (await c.query<{ z: Zona }>(`select ${ZONA("b", "p.g")} as z from businesses b, (select st_setsrid(st_point($2::float8, $3::float8), 4326)::geography as g) p where b.id = $1`,
    [negocio, hay ? destino.lng : null, hay ? destino.lat : null])).rows[0]?.z ?? null;
}
