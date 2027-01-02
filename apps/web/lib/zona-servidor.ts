import "server-only";
import { db } from "./db";
import { conSiglas, ZONA_CASA } from "./zona";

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
