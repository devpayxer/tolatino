import "server-only";
import type { PoolClient } from "pg";
import type { CosaD } from "./derechos-comun";
import { RAZON } from "./derechos-retencion";

/* 24 dic (carril Confianza, pieza 2) · Ocultar una foto señalada y volver a mostrar lo señalado: el único camino que suelta la marca (el equipo y el barrido).
   Vuelve SOLO lo que ocultó este aviso (su motivo): lo que ya estaba oculto por otra cosa, o lo que retiene otro aviso, sigue oculto. */
type Señalado = { id: string; kind: CosaD; target_id: string; business_id: string | null };
const CUENTA_FOTOS = `update business_stats_cache set photo_count = (select count(*) from media where owner_kind = 'business' and owner_id = $1 and status = 'visible'), updated_at = now() where business_id = $1`;
/* Sus copias por texto (logo, cara, foto de un producto) las quita y las repone el disparador media_fotos_texto. */
export async function quitarFoto(c: PoolClient, id: string, staff: string, razon: string): Promise<boolean> {
  const r = await c.query(`update media set status = 'removed', removed_reason = 'admin', removed_note = $2, removed_by = $3, removed_at = now() where id = $1::uuid and status = 'visible' and purged_at is null`, [id, razon, staff]);
  return !!r.rowCount;
}
/* ¿Se ve todavía? (después de ocultar, antes de cerrar el caso) */
export async function seVe(c: PoolClient, kind: CosaD, id: string): Promise<boolean> {
  const de: Record<CosaD, string> = {
    com_post: `select 1 from com_posts where id = $1::bigint and status = 'visible'`, com_comment: `select 1 from com_comments where id = $1::bigint and status = 'visible'`,
    post_comment: `select 1 from post_comments where id = $1::bigint and status = 'visible'`, review: `select 1 from reviews where id = $1::bigint and status = 'visible'`,
    media: `select 1 from media where id = $1::uuid and status = 'visible'`, post: `select 1 from business_posts where id = $1::bigint and hidden_at is null and status <> 'removed'`,
    job: `select 1 from job_postings where id = $1::bigint and hidden_at is null and status <> 'removed'`, event: `select 1 from events where id = $1::bigint and hidden_at is null`,
    item: `select 1 from items where id = $1::bigint and status = 'live' and removed_at is null`,
  };
  return !!(await c.query(de[kind], [id])).rowCount;
}
/* Suelta la marca y vuelve a mostrar. Devuelve cuántas se ven otra vez. */
export async function volverAMostrar(c: PoolClient, numero: string, L: Señalado[], por: { why: "contra" | "retirado" | "error"; staff: string | null }): Promise<number> {
  const R = RAZON(numero);
  let n = 0;
  for (const x of L) {
    const s = await c.query(`update dmca_items set status = 'restored', held = false, released_at = now(), released_by = $2, release_why = $3 where id = $1::bigint and status = 'hidden' and held`, [x.id, por.staff, por.why]);
    if (!s.rowCount) continue;
    if ((await c.query<{ n: string | null }>(`select derechos_retenido($1, $2) as n`, [x.kind, x.target_id])).rows[0]?.n) continue; // otro aviso lo sigue ocultando
    let r = 0;
    if (x.kind === "com_post") r = (await c.query(`update com_posts set status = 'visible', hidden_by = null, hidden_staff_id = null, hidden_reason = null, hidden_at = null where id = $1::bigint and status = 'hidden' and hidden_reason = $2`, [x.target_id, R])).rowCount ?? 0;
    else if (x.kind === "com_comment") r = (await c.query(`update com_comments set status = 'visible', hidden_by = null, hidden_staff_id = null, hidden_reason = null, hidden_at = null where id = $1::bigint and status = 'hidden' and hidden_reason = $2`, [x.target_id, R])).rowCount ?? 0;
    else if (x.kind === "post_comment") r = (await c.query(`update post_comments set status = 'visible' where id = $1::bigint and status = 'hidden'`, [x.target_id])).rowCount ?? 0;
    else if (x.kind === "review") {
      r = (await c.query(`update reviews set status = 'visible', hidden_reason = null, hidden_by = null, hidden_at = null where id = $1::bigint and status = 'hidden' and hidden_reason = $2`, [x.target_id, R])).rowCount ?? 0;
      if (r) await c.query(`select reviews_stats($1)`, [x.business_id]);
    } else if (x.kind === "post") r = (await c.query(`update business_posts set hidden_at = null, hidden_reason = null, hidden_by = null, updated_at = now() where id = $1::bigint and hidden_reason = $2`, [x.target_id, R])).rowCount ?? 0;
    else if (x.kind === "job") r = (await c.query(`update job_postings set hidden_at = null, hidden_reason = null, hidden_by = null, updated_at = now() where id = $1::bigint and hidden_reason = $2`, [x.target_id, R])).rowCount ?? 0;
    else if (x.kind === "event") r = (await c.query(`update events set hidden_at = null, hidden_by = null, hidden_reason = null where id = $1::bigint and hidden_reason = $2`, [x.target_id, R])).rowCount ?? 0;
    else if (x.kind === "item") {
      r = (await c.query(`update items set status = 'live', hidden_reason = null, hidden_by = null, updated_at = now() where id = $1::bigint and status = 'hidden' and hidden_reason = $2 and removed_at is null`, [x.target_id, R])).rowCount ?? 0;
      const cat = r && x.business_id ? (await c.query<{ k: string }>(`select category_id as k from businesses where id = $1`, [x.business_id])).rows[0]?.k : null;
      if (cat === "NEG-INMUEBLE") { const I = await import("./inmuebles"); await I.horasVisita(c, x.business_id!, x.target_id); await I.recalcularFiltrosInm(c, x.business_id!); }
      if (cat === "NEG-DEALER") await (await import("./autos")).recalcularFiltrosAutos(c, x.business_id!);
    } else {
      const m = (await c.query<{ k: string; o: string }>(`select owner_kind as k, owner_id as o from media where id = $1::uuid and status = 'removed' and removed_note = $2`, [x.target_id, R])).rows[0];
      const v = m ? await (await import("./fotos-revision-copia")).devolverQuitada(c, { id: x.target_id, negocio: null }) : "no_esta";
      r = v === "lista" || v === "repuesta" ? 1 : 0;
      if (r && m!.k === "business") await c.query(CUENTA_FOTOS, [m!.o]);
    }
    n += r;
  }
  return n;
}
/* El aviso se cierra cuando ya no queda nada oculto por contestar ni una respuesta viva. */
export async function cerrarAviso(c: PoolClient, aviso: string, ya = false): Promise<void> {
  await c.query(`update dmca_notices n set closed_at = now() where n.id = $1::bigint and n.closed_at is null and n.status <> 'received'
    and ($2 or not exists (select 1 from dmca_items i where i.notice_id = n.id and i.status = 'hidden'))
    and not exists (select 1 from dmca_counters k where k.notice_id = n.id and k.status in ('received', 'sent', 'lawsuit'))`, [aviso, ya]);
}
