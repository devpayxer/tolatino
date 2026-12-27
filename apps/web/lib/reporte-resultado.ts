import "server-only";
import type { PoolClient } from "pg";
import { ponerAcceso } from "./acceso-db";

/* 23 dic (carril Confianza · COM-10) · Qué se le dice a quien reportó una conversación al cerrar su caso. «Tomamos medidas» solo si consta en la base, después de
   su reporte y sobre la OTRA parte: un mensaje que ocultó el equipo, o una sanción que puso desde Usuarios (sin referencia a otra cosa) quien cierra el caso,
   con el caso abierto. Lo demás no se da por hecho. Nunca se dice qué medida fue. */
export type Reporto = { quien: string; negocio: boolean; desde: number };
/* `mia`: falso si la puso otra persona del equipo o por otra cosa: no se dice «tomamos medidas», pero tampoco «no hay una falta». */
export type Hecho = { quien: string | null; negocio: boolean; en: number; mia?: boolean };
export async function hechosDeConversacion(c: PoolClient, staffId: string, caso: { id: string; vecinos: boolean; hilo: string }, k: { cuentas: string[]; negocios: string[] }): Promise<Hecho[]> {
  await ponerAcceso(c, { equipo: staffId });
  const ocultos = caso.vecinos
    ? await (await import("./admin-dm")).ocultosDm(c, caso.hilo)
    : (await c.query<Hecho>(`select null::text as quien, m.sender <> 'user' as negocio, extract(epoch from m.hidden_at)::float8 as en from chat_messages m
        where m.thread_id = $1::bigint and m.hidden_at is not null and m.hidden_by is not null`, [caso.hilo])).rows;
  const sanciones = (await c.query<Hecho>(
    `select case when s.target_kind = 'user' then cuenta_que_queda(uuid_o_nulo(s.target_id))::text end as quien, s.target_kind = 'business' as negocio, extract(epoch from s.starts_at)::float8 as en,
            (s.by_staff = $2::uuid and s.ref_kind is null and s.starts_at >= q.opened_at) as mia
       from sanctions s join queue_items q on q.id = $1::bigint
      where s.lifted_at is null
        and ((s.target_kind = 'user' and s.target_id = any($3::text[])) or (s.target_kind = 'business' and s.target_id = any($4::text[])))`, [caso.id, staffId, k.cuentas, k.negocios])).rows;
  return [...ocultos, ...sanciones];
}
/* Entre vecinos, la otra parte es otra persona; con un negocio, el otro lado. */
export const huboMedidas = (r: Reporto, hechos: Hecho[], vecinos: boolean): boolean => hechos.some((h) => h.mia !== false && h.en >= r.desde && (vecinos ? h.quien !== r.quien : h.negocio !== r.negocio));
/* ¿Hubo alguna medida sobre la otra parte después de su reporte, la pusiera quien la pusiera? */
export const huboAlgo = (r: Reporto, hechos: Hecho[], vecinos: boolean): boolean => huboMedidas(r, hechos.map((h) => ({ ...h, mia: true })), vecinos);
