import "server-only";
import { db } from "./db";
import type { Staff } from "./admin";

/* 23 dic (Seguridad · S-55) · Cada vez que alguien del equipo abre la ficha de una persona, un caso de Soporte o un caso de las colas queda anotado quién,
   qué y cuándo (staff_reads, 1222), como ya pasa con las conversaciones de El Compa (compa_reads). Se llama DENTRO de quien lee, después del permiso y
   la ciudad y ANTES de leer lo demás: si no se puede anotar, lanza y no se lee. Una por apertura: la base junta las repetidas (lectura_equipo_min).
   Guardián lecturaDelEquipoAnotada. */
export type CosaLeida = "user" | "support_case" | "case";
export type Lectura = { quien: string | null; at: string };

export async function anotarLectura(s: Staff, cosa: CosaLeida, id: string, ciudad: string | null): Promise<void> {
  await db().query(`select anotar_lectura($1::uuid, $2, $3, $4)`, [s.id, cosa, id, ciudad]);
}

/* Las últimas 15 aperturas, para la propia ficha. */
export async function lecturasDe(cosa: CosaLeida, id: string): Promise<Lectura[]> {
  return (await db().query<Lectura>(
    `select nullif(trim(coalesce(u.first_name, '') || ' ' || left(coalesce(u.last_name, ''), 1)), '') as quien, to_char(r.at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as at
       from staff_reads r left join users u on u.id = r.staff_id where r.kind = $1 and r.target_id = $2 order by r.at desc, r.id desc limit 15`, [cosa, id])).rows;
}
