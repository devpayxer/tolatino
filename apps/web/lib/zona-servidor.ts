import "server-only";
import { db } from "./db";
import { conSiglas, llevaHora, nombreZona, partesSms, sigla, siglaEnTexto, sinSiglas, ZONA_CASA } from "./zona";

/* Carril PAÍS · La zona de una persona, un negocio o una ciudad, para mandarla a la pantalla (0780). En una consulta de muchas filas se une cities. */
type Z = { z: string };
export const zonaDePersona = async (userId: string | null | undefined) => (userId ? (await db().query<Z>(`select zona_persona($1::uuid) as z`, [userId])).rows[0]?.z ?? ZONA_CASA : ZONA_CASA);
export const zonaDeNegocio = async (negocio: string | null | undefined) => (negocio ? (await db().query<Z>(`select zona_negocio($1) as z`, [negocio])).rows[0]?.z ?? ZONA_CASA : ZONA_CASA);

/* Las dos zonas de una operación (pedido, renta, viaje…): la del lugar y la de la ciudad de quien la mira. */
export const zonasDeOperacion = async (numero: string, userId: string): Promise<import("./zona").Zonas> => {
  const r = (await db().query<import("./zona").Zonas>(`select c.timezone as tz, zona_persona($2::uuid) as yo from operations o join cities c on c.id = o.city_id where o.number = $1`, [numero, userId])).rows[0];
  const tz = r?.tz ?? ZONA_CASA;
  return { tz, yo: r?.yo ?? tz };
};
export const zonaDeCiudad = async (ciudad: string) => {
  const tz = (await db().query<{ tz: string }>(`select timezone as tz from cities where id = $1`, [ciudad])).rows[0]?.tz;
  return tz ?? ZONA_CASA;
};
/* Lo que se le manda a quien todavía no tiene una operación (antes de pedir): los plazos con la sigla del negocio frente a su ciudad. */
export const conSiglasDe = async <T>(valor: T, negocio: string, userId: string | null | undefined): Promise<T> => conSiglas(valor, await zonaDeNegocio(negocio), await zonaDePersona(userId));
/* OA · LA sigla de lo que se le manda a alguien (avisos, push, SMS y correo): la del reloj del lugar (la operación, el evento o el negocio del que habla) si
   la ciudad de quien RECIBE tiene otro reloj o no se sabe; si marcan lo mismo, "". Sin ningún lugar que mirar, "". Solo consulta si el texto trae una hora.
   Nunca tumba un envío. */
async function siglaDeEnvio(textos: string[], x: { ref?: [string, string] | null; negocio?: string | null; userId?: string | null }): Promise<string> {
  if (!llevaHora(...textos)) return "";
  try {
    const r = (await db().query<{ tz: string; t: Date; yo: string | null }>(
      `select l.tz, l.t, (select c.timezone from users u join cities c on c.id = u.home_city_id where u.id = $4::uuid) as yo from (
         select c.timezone as tz, coalesce(o.scheduled_at, o.ready_at, now()) as t from operations o join cities c on c.id = o.city_id where $1::text <> 'event' and (o.number = $2::text or o.id = case when $1::text = 'operation' and $2::text ~ '^[0-9]{1,18}$' then $2::text::bigint end)
         union all select c.timezone, coalesce((select min(d.starts_at) from event_dates d where d.event_id = e.id and d.starts_at > now()), now()) from events e join cities c on c.id = e.city_id where e.id = case when $1::text = 'event' and $2::text ~ '^[0-9]{1,18}$' then $2::text::bigint end
         union all select c.timezone, now() from businesses b join cities c on c.id = b.city_id where b.id = $3::text) l limit 1`,
      [x.ref?.[0] ?? "", x.ref?.[1] ?? "", x.negocio ?? (x.ref?.[0] === "business" ? x.ref[1] : null), x.userId ?? null])).rows[0];
    return r ? (r.yo ? sigla(r.t, r.tz, r.yo) : nombreZona(r.t, r.tz)) : "";
  } catch (e) { console.error(`[zona] no se pudo saber la sigla de un envío: ${String((e as Error)?.message ?? e).slice(0, 200)}`); return ""; }
}
/* Los textos de un envío (asunto, cuerpo, título…) con esa sigla tras cada hora. */
export async function conSiglaDeEnvio(textos: string[], x: Parameters<typeof siglaDeEnvio>[1]): Promise<string[]> {
  const s = await siglaDeEnvio(textos, x);
  return textos.map((t) => siglaEnTexto(t, s));
}
/* Un SMS que por la sigla se partiría en una parte más sale sin ella (entero: no se recorta nada; la campana y el push sí la dicen). */
export const smsSinParteDeMas = (texto: string): string => (partesSms(texto) > partesSms(sinSiglas(texto)) ? sinSiglas(texto) : texto);
