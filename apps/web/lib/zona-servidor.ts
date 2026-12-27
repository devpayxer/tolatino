import "server-only";
import { db } from "./db";
import { ZONA_CASA } from "./zona";

/* Carril PAÍS · La zona de una persona, un negocio o una ciudad, para mandarla a la pantalla (0780). En una consulta de muchas filas se une cities. */
type Z = { z: string };
export const zonaDePersona = async (userId: string | null | undefined) => (userId ? (await db().query<Z>(`select zona_persona($1::uuid) as z`, [userId])).rows[0]?.z ?? ZONA_CASA : ZONA_CASA);
export const zonaDeNegocio = async (negocio: string | null | undefined) => (negocio ? (await db().query<Z>(`select zona_negocio($1) as z`, [negocio])).rows[0]?.z ?? ZONA_CASA : ZONA_CASA);
