import "server-only";
import { qAcceso, txAcceso } from "./acceso-db";

/* DO-3 (decisión 8 del fundador) · Los mensajes con un consultorio se guardan 12 meses desde el último. A los 11 se avisa a la persona; con el aviso de hace 30 días o más, y sin un mensaje
   después, se borra lo escrito, las fotos y las copias que quedaron en los avisos. Un mensaje nuevo empieza la cuenta otra vez. No se toca si hay algo abierto entre los dos (una cita, un pedido,
   una ayuda, una disputa de la tarjeta) ni si alguien reportó la conversación. La fila queda, vacía. Lo que se mandó al banco en una disputa queda con ella. Migraciones 1085 y 1086. Guardián saludMensajesPlazo. */
export const BORRADO_POR_PLAZO = "Plazo de 12 meses";
const SALUD = `exists (select 1 from businesses b where b.id = t.business_id and b.category_id = 'NEG-SALUD')`;
/* Cuándo se borra: nunca antes de los 12 meses ni de los 30 días del aviso. null = no se ha avisado, o alguien escribió después. */
export const SE_BORRA = `case when t.purge_notice_at > t.last_at then greatest(t.last_at + interval '365 days', t.purge_notice_at + interval '30 days') end`;
const NADA_ABIERTO = `not exists (select 1 from content_reports r where r.target_kind = 'chat' and r.target_id = t.id::text and r.status = 'open')
  and not exists (select 1 from operations o where o.user_id = t.user_id and o.business_id = t.business_id
                     and (o.status in ('pending', 'change_proposed', 'confirmed')
                          or exists (select 1 from help_requests h where h.operation_id = o.id and h.status <> 'resolved')
                          or exists (select 1 from disputes d where d.operation_id = o.id and d.status in ('needs_response', 'under_review'))))`;
const SISTEMA = { sistema: "salud-mensajes" };

/* Primero el aviso y después la marca: si esto se corta en medio, la próxima vuelta sigue por donde iba y nada se borra sin avisar. El aviso lleva su llave (una por conversación y por último
   mensaje): dos barridos a la vez mandan uno. Se entra por los consultorios (chat_threads_biz_idx), no por todas las conversaciones viejas de la app. Una cuenta que se está borrando espera. */
async function avisarLasQueVencen(): Promise<void> {
  const r = (await qAcceso<{ id: string; uid: string; ultimo: string; viva: boolean }>(SISTEMA,
    `select t.id::text, t.user_id::text as uid, t.last_at::text as ultimo, u.status not in ('deleted', 'merged') as viva
       from businesses b cross join lateral (select x.* from chat_threads x where x.business_id = b.id and x.last_text is not null and x.last_at < now() - interval '11 months'
                                                and (x.purge_notice_at is null or x.purge_notice_at <= x.last_at)) t join users u on u.id = t.user_id
      where b.category_id = 'NEG-SALUD' and u.status <> 'deleted_pending' and ${NADA_ABIERTO} order by t.last_at limit 50`)).rows;
  if (!r.length) return;
  const { avisar } = await import("./avisos");
  for (const x of r) {
    if (x.viva && (await avisar(x.uid, "sal_msg_borrar", {}, { href: "/cuenta/mensajes", ref: ["chat_plazo", x.id], unaVez: `msg_borrar:${x.id}:${x.ultimo}` })) === false) continue; // no quedó: sin aviso no hay marca
    await qAcceso(SISTEMA, `update chat_threads set purge_notice_at = now() where id = $1::bigint and last_at = $2::timestamptz`, [x.id, x.ultimo]);
  }
}

/* Una conversación por transacción, con su candado: quien escribe en ese momento espera, y encuentra la conversación vacía. null = no queda ninguna. */
async function borrarUna(fallidas: string[], tomada: (id: string) => void): Promise<string | null> {
  return txAcceso(SISTEMA, async (c) => {
    const VENCIDA = `t.last_text is not null and t.last_at < now() - interval '12 months' and ${SE_BORRA} <= now() and ${SALUD} and ${NADA_ABIERTO}`;
    const t = (await c.query<{ id: string }>(
      `select t.id::text from chat_threads t where t.purge_notice_at is not null and ${VENCIDA} and not (t.id = any($1::bigint[]))
          and not exists (select 1 from media x join chat_messages m on m.media_id = x.id where m.thread_id = t.id and x.purged_at is null and foto_se_queda(x.id)) order by t.purge_notice_at limit 1 for update of t skip locked`, [fallidas])).rows[0];
    if (!t) return null;
    tomada(t.id);
    const F = (await c.query<{ id: string; url: string; w: number | null; var_widths: number[] | null }>(
      `select x.id::text, x.url, x.w, x.var_widths from media x join chat_messages m on m.media_id = x.id where m.thread_id = $1::bigint and x.purged_at is null`, [t.id])).rows;
    // Primero el archivo: si el almacén no contesta, esto falla entero y se reintenta en la próxima vuelta; nunca queda una foto guardada que nadie nombra.
    // Con el candado ya puesto se mira otra vez: una cita o un reporte que entró mientras tanto la deja como está.
    if (!(await c.query(`select 1 from chat_threads t where t.id = $1::bigint and ${VENCIDA}`, [t.id])).rowCount) throw new Error("mensajes de salud: se abrió algo mientras se borraba");
    if (F.length) {
      const [{ mediosListos }, { borrarConVariantes }] = await Promise.all([import("./medios"), import("./fotos-privadas")]);
      for (const f of F) if (f.url.startsWith("privado/")) {
        if (!mediosListos()) throw new Error("mensajes de salud: el almacenamiento de fotos no está configurado");
        if (await (await import("./foto-libre")).fotoSeQueda(c, f.id)) throw new Error("mensajes de salud: una foto quedó retenida mientras se borraba"); // S-120
        await borrarConVariantes(f.url, f.w, f.var_widths);
      }
      await c.query(`update media set status = 'removed', removed_reason = coalesce(removed_reason, $2), url = 'privado/borrada', rev_llave = null, purged_at = now() where id = any($1::uuid[])`, [F.map((f) => f.id), BORRADO_POR_PLAZO]);
    }
    await c.query(`delete from ugc_translations where target_kind = 'chat_message' and target_id = any (array(select m.id from chat_messages m where m.thread_id = $1::bigint))`, [t.id]);
    await c.query(`update chat_messages set body = '', hidden_at = coalesce(hidden_at, now()), hidden_reason = $2 where thread_id = $1::bigint`, [t.id, BORRADO_POR_PLAZO]);
    await c.query(`update notifications n set title = case when u.lang = 'en' then 'Deleted conversation' else 'Conversación borrada' end, body = '' from users u
                    where u.id = n.user_id and n.ref_kind = 'chat' and n.ref_id = $1`, [t.id]);
    await c.query(`select compa_purgar_conversaciones(coalesce((select array_agg(k.id) from compa_conversations k where k.chat_thread_id = $1::bigint and k.purged_at is null), '{}'))`, [t.id]); // lo que El Compa copió
    await c.query(`update chat_threads set last_text = null, context = null, operation_id = null, user_unread = 0, biz_unread = 0, purge_notice_at = null where id = $1::bigint`, [t.id]);
    return t.id;
  });
}
export async function barrerMensajesSalud(): Promise<void> {
  await avisarLasQueVencen();
  // La que falla (el almacén no contesta) no tapa a las demás: se aparta en esta vuelta, se sigue, y al final se dice.
  const fallidas: string[] = []; let error: unknown = null;
  for (let i = 0; i < 20; i++) {
    let id: string | null = null;
    try { if (!(await borrarUna(fallidas, (x) => { id = x; }))) break; } catch (e) { error = e; if (!id) break; fallidas.push(id); }
  }
  if (error) throw error;
}
