import "server-only";
import { avisar } from "./avisos";
import { nombreConMarca } from "./comunidad-comun";
import { db } from "./db";

/* 18 dic · Avisos de la Comunidad como Facebook, Instagram y Nextdoor (fundador: «algo que funcione profesional»). Migración 0483.
   - Agrupados (Facebook): «Ana y 3 más comentaron tu publicación». Un aviso vivo por grupo (la publicación para los comentarios, el comentario para las
     respuestas, la publicación o el comentario para los Me gusta) que se pone al día mientras la persona no lo lea: el nuevo toma su lugar arriba de
     la campana y el anterior queda leído y unido a él (merged_into: no sale ni cuenta; nada se borra). Leído el grupo, el siguiente empieza otro.
   - Nunca por algo propio, nunca entre personas con un bloqueo o un silencio (en cualquier sentido), nunca de algo oculto o borrado: la pregunta va a la
     base al momento de avisar, y la bandeja vuelve a esconder lo que se ocultó después (lib/avisos.ts › VISIBLE_AVISO).
   - Push (Instagram): los Me gusta nunca dan un push por cada uno, solo el primero de cada grupo; y la Comunidad tiene un tope por persona y hora
     (Configuración › com_push_hora). Pasado, el aviso queda en la campana. «Al teléfono» se apaga en Mi cuenta (compush, lib/avisos.ts).
   - Lo llama quien ya guardó la acción, fuera de su transacción (pushFueraDeTx): el aviso nunca frena comentar ni votar. Nunca lanza.
   - S-78 · También «Me sirvió» (com_best) y el seguidor nuevo (com_follow): todo aviso que provoca otra persona de la Comunidad sale por aquí. */
export type TplCom = "com_comment" | "com_reply" | "com_mention" | "com_react" | "com_best" | "com_follow";
type Bi = { es: string; en: string };
const COM_PUSH = ["com_comment", "com_reply", "com_mention", "com_react", "com_best", "com_votes_10", "com_poll_closed", "com_follow"];
const ACCION: Partial<Record<TplCom, [Bi, Bi]>> = {
  com_comment: [{ es: "comentó", en: "commented on" }, { es: "comentaron", en: "commented on" }],
  com_reply: [{ es: "respondió", en: "replied to" }, { es: "respondieron", en: "replied to" }],
  com_mention: [{ es: "te mencionó", en: "mentioned you" }, { es: "te mencionaron", en: "mentioned you" }],
  com_react: [{ es: "le gustó", en: "liked" }, { es: "les gustó", en: "liked" }],
};
const MAX_ACTORES = 50;

/* ¿Sigue visible lo que provocó el aviso? (un comentario y su publicación, o la publicación). */
async function visible(ref: [string, string]): Promise<boolean> {
  if (ref[0] === "user") return true;   // el aviso de seguidor no trae ningún contenido
  if (!/^\d{1,18}$/.test(ref[1])) return false;
  const q = ref[0] === "com_comment"
    ? `select 1 from com_comments c join com_posts p on p.id = c.post_id where c.id = $1::bigint and c.status = 'visible' and p.status = 'visible'`
    : `select 1 from com_posts p where p.id = $1::bigint and p.status = 'visible'`;
  return !!(await db().query(q, [ref[1]])).rowCount;
}

export async function avisarCom(para: string | null, tpl: TplCom, actor: string, x: { nombre: Bi; grupo: string | null; texto: string; href: string; ref: [string, string]; que?: Bi }): Promise<boolean | undefined> {
  try {
    if (!para || para === actor) return;
    if (!(await visible(x.ref))) return;
    // Con un bloqueo o un silencio de por medio, en cualquier sentido, no se avisa (lo mismo que aQuienAvisar para los comentarios).
    const ub = (await db().query(`select 1 from user_blocks ub where ub.removed_at is null and ((ub.user_id = $1 and ub.target_user_id = $2) or (ub.user_id = $2 and ub.target_user_id = $1)) limit 1`, [para, actor])).rowCount;
    if (ub) return;
    // El grupo vivo (sin leer y sin unir) va por el índice de los sin leer de la persona (notifications_unread_idx).
    const prev = x.grupo ? (await db().query<{ actores: string[] | null }>(
      `select n.actor_ids::text[] as actores from notifications n where n.user_id = $1 and n.read_at is null and n.group_key = $2 and n.merged_into is null order by n.id desc limit 1`, [para, x.grupo])).rows[0] ?? null : null;
    // Un Me gusta que la persona ya tenía contado en el grupo (o en uno del último día) no vuelve a avisar: quitar y volver a poner no repite el aviso.
    if (tpl === "com_react" && x.grupo && (await db().query(`select 1 from notifications n where n.user_id = $1 and n.group_key = $2 and $3::uuid = any(n.actor_ids) and n.created_at > now() - interval '1 day' limit 1`, [para, x.grupo, actor])).rowCount) return;
    // Quiénes van: el último primero; los de antes, solo si siguen sin un bloqueo con la persona (uno que la bloqueó después no se cuenta ni se nombra) y
    // si lo suyo sigue a la vista (revisión del 18 dic): un comentario o respuesta visible en ese grupo, o su Me gusta todavía puesto. Lo moderado, lo
    // borrado o el Me gusta retirado no se nombran.
    let actores = [actor, ...(prev?.actores ?? []).filter((a) => a !== actor)].slice(0, MAX_ACTORES);
    const g = /^(c|r):(\d{1,18})$/.exec(x.grupo ?? "") ?? /^(v):(post|comment):(\d{1,18})$/.exec(x.grupo ?? "");
    if (actores.length > 1) {
      actores = !g ? [actor] : (await db().query<{ a: string }>(
        `select a::text from unnest($1::uuid[]) with ordinality as t(a, i) where a = $3::uuid or (not exists (select 1 from user_blocks ub where ub.removed_at is null and ((ub.user_id = $2 and ub.target_user_id = a) or (ub.user_id = a and ub.target_user_id = $2)))
            and case $4::text
              when 'c' then exists (select 1 from com_comments c where c.post_id = $5::bigint and c.author_user_id = a and c.status = 'visible')
              when 'r' then exists (select 1 from com_comments c where c.parent_id = $5::bigint and c.author_user_id = a and c.status = 'visible')
              when 'v' then exists (select 1 from com_votes v where v.target_kind = $6::text and v.target_id = $5::bigint and v.user_id = a and v.v = 1)
              else false end) order by i`,
        [actores, para, actor, g[1], g[1] === "v" ? g[3] : g[2], g[1] === "v" ? g[2] : null])).rows.map((r) => r.a);
    }
    // Import dinámico: comunidad-hilo → avisos-comunidad → comunidad → … sería un ciclo estático (revisión del 18 dic).
    const { autores } = await import("./comunidad"), { valor } = await import("./config");
    const n = actores.length, A = await autores(actores.slice(1, 2)), nom = (id: string) => nombreConMarca(A(id).nombre, A(id).anfitrion ?? undefined);
    const n0 = x.nombre, n1 = n === 2 ? nom(actores[1]!) : null;
    const quien: Bi = n === 1 ? n0 : n === 2 ? { es: `${n0.es} y ${n1!.es}`, en: `${n0.en} and ${n1!.en}` }
      : { es: `${n0.es} y ${n - 1} más`, en: `${n0.en} and ${n - 1} others` };
    // Push: los Me gusta solo con el primero del grupo; todo, con el tope por persona y hora (cuenta los que salieron o van a salir).
    let sinPush = tpl === "com_react" && !!prev;
    if (!sinPush) {
      const tope = await valor("com_push_hora");
      const hechos = (await db().query<{ n: number }>(
        `select count(*)::int as n from notifications n where n.user_id = $1 and n.tpl = any($2::text[]) and n.push_status in ('pendiente', 'enviado', 'fallo', 'pruebas')
            and n.id > coalesce((select d.id from notifications d where d.created_at <= now() - interval '1 hour' order by d.created_at desc limit 1), 0)`, [para, COM_PUSH])).rows[0]?.n ?? 0;
      sinPush = hechos >= tope;
    }
    const r = await avisar(para, tpl, { quien, nombre: quien, accion: ACCION[tpl]?.[n > 1 ? 1 : 0] ?? "", texto: x.texto || "—", que: x.que ?? { es: "publicación", en: "post" } },
      { href: x.href, ref: x.ref, actor, sinSms: true, sinPush, grupo: x.grupo ? { key: x.grupo, actores } : undefined });
    // El grupo: el último queda vivo; los anteriores sin leer quedan unidos a él (leídos y vistos, merged_into; nada se borra). Con dos a la vez, gana el
    // último id y los dos anteriores se unen a él. Si falla, el aviso nuevo ya quedó (solo se vería el anterior también).
    if (r && x.grupo) {
      // Revisión del 18 dic: el push del anterior que todavía no salió ya no sale (el nuevo lo reemplaza); el que ya está saliendo, sigue.
      await db().query(`with v as (select max(n.id) as id from notifications n where n.user_id = $1 and n.read_at is null and n.group_key = $2 and n.merged_into is null),
        u as (update notifications o set merged_into = v.id, read_at = now(), seen_at = coalesce(o.seen_at, now()),
                push_status = case when o.push_status = 'pendiente' and not exists (select 1 from push_outbox p where p.notification_id = o.id and p.status in ('enviando', 'hecho')) then 'no' else o.push_status end
                from v where o.user_id = $1 and o.read_at is null and o.group_key = $2 and o.merged_into is null and o.id < v.id returning o.id)
        update push_outbox p set status = 'fallo', payload_enc = null, last_error = 'unido a otro aviso de su grupo', updated_at = now() from u where p.notification_id = u.id and p.status = 'pendiente'`, [para, x.grupo])
        .catch((e) => console.error(`[avisos-comunidad] ${tpl}: el aviso quedó; el anterior de su grupo no se unió: ${String((e as Error)?.message ?? e).slice(0, 200)}`));
    }
    return r;
  } catch (e) {
    console.error(`[avisos-comunidad] ${tpl}: ${String((e as Error)?.message ?? e).slice(0, 200)}`);
    return false;
  }
}
