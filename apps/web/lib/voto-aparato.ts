import "server-only";
import type { PoolClient } from "pg";

/* Encuestas (Comunidad y Novedades de un negocio): un voto por aparato (24 dic; docs/diseno/plan/carril-confianza.md §5). Quién comparte aparato lo decide pts_mismo_dispositivo, la
   misma regla de los puntos, con las sesiones que ya existen: aquí no se guarda nada nuevo. Las cuentas que tocaron un aparato de esta persona salen primero por los índices de
   sessions; así una encuesta con miles de votos no se recorre entera. Nunca se dice quién votó ni qué. Guardián unVotoPorAparato. */
export const YA_VOTO_APARATO = { es: "Ya se votó desde este teléfono. En una encuesta cuenta un voto por aparato.", en: "Someone already voted from this phone. A poll counts one vote per device." } as const;

/* ¿La cuenta `otra` (quien votó) comparte aparato con `yo`? `dev` es el aparato de la petición, o null al leer. Los tres son columnas o parámetros, nunca texto de la persona. */
export const DE_SU_APARATO_SQL = (otra: string, yo: string, dev: string) => `(${otra} <> ${yo} and ${otra} in (select s2.user_id from sessions s1 join sessions s2 on s2.device = s1.device where s1.user_id = ${yo}
  union all select s3.user_id from sessions s3 where s3.device = ${dev}) and pts_mismo_dispositivo(${yo}, ${otra}, ${dev}))`;

/* El candado de UNA encuesta, hasta el commit. Se toma antes de preguntar por el aparato: dos cuentas del mismo aparato a la vez van una detrás de la otra, y la segunda ya ve el voto. */
export async function candadoEncuesta(c: PoolClient, donde: "comunidad" | "novedad", post: string) {
  await c.query(`select pg_advisory_xact_lock(hashtextextended($1, 0))`, [`encuesta:${donde}:${post}`]);
}
