import "server-only";
import { auditar } from "./admin";
import { db, tx } from "./db";

/* 23 dic (S-73) · El rastro de leer una conversación o una ayuda desde su caso (Colas, Apelaciones, Soporte): quién, cuál y por qué caso, en la auditoría y ANTES de leer el
   texto (si no se puede anotar, falla y no se lee). La misma conversación por la misma persona, una vez cada 10 minutos (volver a pintar no llena el
   historial). Nunca lleva el texto. Guardián verComoTapado. */
export type Leida = { kind: "chat_thread" | "dm_thread" | "dm_message" | "support_thread" | "help_request"; id: string; city: string | null; por: string };
export async function rastroLectura(staffId: string, x: Leida): Promise<void> {
  await tx(async (c) => {
    const ya = (await c.query(`select 1 from audit_entries where target_kind = $1 and target_id = $2 and at > now() - interval '10 minutes' and action = 'mensajes.leer' and actor_id = $3 limit 1`,
      [x.kind, x.id, staffId])).rowCount;
    if (!ya) await auditar(c, { actor: staffId, action: "mensajes.leer", targetKind: x.kind, targetId: x.id, city: x.city, after: { por: x.por } });
  });
}

/* S-73 · Un caso de Soporte ya resuelto enseña su resumen; su hilo y sus fotos, solo a quien lo abrió con un motivo (soporte.releer, en la auditoría) en los
   últimos 10 minutos. ¿Esta persona del equipo dio uno? */
export async function motivoVigente(staffId: string, caso: string): Promise<boolean> {
  return (await db().query(`select 1 from audit_entries where target_kind = 'support_case' and target_id = $2 and at > now() - interval '10 minutes' and action = 'soporte.releer' and actor_kind = 'staff' and actor_id = $1 and reason is not null limit 1`,
    [staffId, caso])).rowCount === 1
    // S-99 · Uno reservado que ya abrió con su motivo (break_glass, 10 minutos) no pide otro.
    || (await db().query(`select 1 from break_glass g join support_cases k on k.id = entero_o_nulo(g.target_id) where g.staff_id = $1 and g.target_kind = 'support_case' and g.expires_at > now() and k.number = $2 limit 1`, [staffId, caso])).rowCount === 1;
}
