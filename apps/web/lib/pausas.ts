import "server-only";
import type { PoolClient } from "pg";
import { RAZON, SOLO_AVISO, retenidoPor } from "./derechos-retencion";

/* S-46 · Dos pausas a la vez sobre lo mismo (las inscripciones de un lugar, o un artículo). Una revisión de «Posible estafa» (lib/ayuda-estafa.ts) manda sobre cualquier
   otra pausa y la guarda debajo: la del equipo, la de una cola o la de la ciudad. Al levantar una, la otra sigue. Mientras la revisión está abierta solo la levanta su
   caso en Colas; lo que el equipo pause en ese tiempo queda anotado debajo.
   Debajo quiere decir: en un módulo, modules_off.<módulo>.antes; en un artículo, items.hidden_prev (1000). Quien llama ya tiene la fila del negocio tomada. */
const REV = "Pausa por revisión de To'Latino%";
type PausaArt = { reason?: string; by?: string; cause?: string; antes?: PausaArt | null };
type Pausa = { reason: string; at?: string; by?: string; ciudad?: boolean; antes?: Pausa };

/* ¿Hay una revisión abierta sobre esto? */
export async function enRevision(c: PoolClient, kind: "svc" | "item", ref: string): Promise<boolean> {
  return !!(await c.query(`select 1 from help_requests where paused_kind = $1 and paused_ref = $2 and paused_at is not null and unpaused_at is null and status <> 'resolved' limit 1`, [kind, ref])).rowCount;
}

/* ── Un módulo del negocio ── */
export async function revisarModulo(c: PoolClient, negocio: string, mod: string, motivo: string): Promise<void> {
  await c.query(`update businesses set modules_off = modules_off || jsonb_build_object($2::text, jsonb_strip_nulls(jsonb_build_object('reason', $3::text, 'at', now(), 'by', 'ayuda', 'antes', modules_off->$2::text))), updated_at = now()
      where id = $1 and coalesce(modules_off->$2::text->>'reason', '') not like $4`, [negocio, mod, motivo, REV]);
}
/* Quita la pausa de arriba. Devuelve el motivo de la que queda, o null si el módulo vuelve. La de la ciudad se mira ahora: pudo encenderse o apagarse mientras tanto. */
export async function levantarModulo(c: PoolClient, negocio: string, mod: string): Promise<string | null> {
  const x = (await c.query<{ p: Pausa | null; ciudad: boolean }>(
    `select modules_off->$2::text as p, exists (select 1 from module_types m where m.key = $2::text and businesses.city_id = any(m.off_cities)) as ciudad from businesses where id = $1 for update`, [negocio, mod])).rows[0];
  if (!x) return null;
  let q = x.p?.antes ?? null;
  if (q?.ciudad === true && !x.ciudad) q = q.antes ?? null;
  if (!q && x.ciudad) q = { reason: "Apagado en la ciudad desde el Catálogo", at: new Date().toISOString(), by: "catalogo", ciudad: true };
  await c.query(`update businesses set modules_off = case when $3::jsonb is null then modules_off - $2::text else modules_off || jsonb_build_object($2::text, $3::jsonb) end, updated_at = now() where id = $1`, [negocio, mod, q ? JSON.stringify(q) : null]);
  return q?.reason ?? null;
}
/* Con la revisión arriba, la pausa nueva se guarda debajo. «no»: no hay revisión arriba (la pausa se pone como siempre); «ya»: ya había otra debajo; con `sumar`
   (lo decidió una cola, por su propia razón) se guarda igual y la que había queda debajo de ella. Una revisión que ya terminó no cuenta: su marca se quita. */
export async function moduloDebajo(c: PoolClient, negocio: string, mod: string, motivo: string, por: string, sumar = false): Promise<"no" | "ya" | "anotada"> {
  const x = (await c.query<{ rev: boolean; antes: boolean }>(`select coalesce(modules_off->$2::text->>'reason', '') like $3 as rev, coalesce(modules_off->$2::text ? 'antes', false) as antes from businesses where id = $1 for update`, [negocio, mod, REV])).rows[0];
  if (!x?.rev) return "no";
  if (!(await enRevision(c, "svc", negocio))) { await levantarModulo(c, negocio, mod); return "no"; }
  if (x.antes && !sumar) return "ya";
  await c.query(`update businesses set modules_off = jsonb_set(modules_off, array[$2::text, 'antes'], jsonb_strip_nulls(jsonb_build_object('reason', $3::text, 'at', now(), 'by', $4::text, 'antes', modules_off->$2::text->'antes'))), updated_at = now() where id = $1`, [negocio, mod, motivo, por]);
  return "anotada";
}

/* ── Un artículo (plato, servicio, propiedad, carro) ── */
/* Sus visitas vivas se cancelan (S-40), menos la de la ayuda. Devuelve si se veía (y hay que recalcular lo que sale de él), o null si ya no existe. */
export async function revisarArticulo(c: PoolClient, negocio: string, item: string, motivo: string): Promise<{ visto: boolean } | null> {
  const x = (await c.query<{ st: string; rev: boolean }>(`select status as st, coalesce(hidden_reason, '') like $3 as rev from items where id = $1::bigint and business_id = $2 and removed_at is null for update`, [item, negocio, REV])).rows[0];
  if (!x) return null;
  if (x.st !== "hidden" || !x.rev) await c.query(
    `update items set hidden_prev = case when status = 'hidden' then jsonb_strip_nulls(jsonb_build_object('reason', hidden_reason, 'by', hidden_by, 'cause', hidden_cause, 'antes', hidden_prev)) end,
            status = 'hidden', hidden_reason = $3, hidden_by = null, hidden_cause = null, updated_at = now() where id = $1::bigint and business_id = $2`, [item, negocio, motivo]);
  await (await import("./visitas-inm")).retirarAnuncio(c, negocio, item, "equipo");
  return { visto: x.st === "live" };
}
/* Quita la de arriba. Devuelve el motivo de la que queda, o null si vuelve a verse. 24 dic · El aviso de derechos de autor se mira ahora, no como estaba al pausar: si ya se
   levantó, no cuenta; si sigue o llegó mientras tanto, queda siempre al fondo, y con eso vuelve solo cuando se suelte (lib/derechos-vuelta.ts). */
export async function levantarArticulo(c: PoolClient, negocio: string, item: string): Promise<string | null> {
  const x = (await c.query<{ p: PausaArt | null }>(`select hidden_prev as p from items where id = $1::bigint and business_id = $2 and status = 'hidden' for update`, [item, negocio])).rows[0];
  if (!x) return null;
  const capas: Omit<PausaArt, "antes">[] = [];
  for (let p = x.p; p; p = p.antes ?? null) if (!new RegExp(SOLO_AVISO).test(p.reason ?? "")) capas.push({ reason: p.reason, by: p.by, cause: p.cause });
  const aviso = await retenidoPor(c, "item", item);
  if (aviso) capas.push({ reason: RAZON(aviso) });
  const prev = capas.reduceRight<PausaArt | null>((antes, k) => ({ ...k, ...(antes ? { antes } : {}) }), null);
  await c.query(`update items set hidden_prev = $3::jsonb where id = $1::bigint and business_id = $2`, [item, negocio, prev ? JSON.stringify(prev) : null]);
  return (await c.query<{ queda: string | null }>(
    `update items set status = case when hidden_prev is null then 'live' else 'hidden' end, hidden_reason = hidden_prev->>'reason', hidden_by = (hidden_prev->>'by')::uuid, hidden_cause = hidden_prev->>'cause',
            hidden_prev = hidden_prev->'antes', updated_at = now() where id = $1::bigint and business_id = $2 and status = 'hidden' returning case when status = 'hidden' then coalesce(hidden_reason, '—') end as queda`, [item, negocio])).rows[0]?.queda ?? null;
}
export async function articuloDebajo(c: PoolClient, negocio: string, item: string, motivo: string, por: string, causa: string | null, sumar = false): Promise<"no" | "ya" | "anotada"> {
  const x = (await c.query<{ rev: boolean; antes: boolean }>(`select status = 'hidden' and coalesce(hidden_reason, '') like $3 as rev, hidden_prev is not null and coalesce(hidden_prev->>'reason', '') !~ $4 as antes from items where id = $1::bigint and business_id = $2 for update`, [item, negocio, REV, SOLO_AVISO])).rows[0];
  if (!x?.rev) return "no";
  if (!(await enRevision(c, "item", item))) { await levantarArticulo(c, negocio, item); return "no"; }
  if (x.antes && !sumar) return "ya";
  await c.query(`update items set hidden_prev = jsonb_strip_nulls(jsonb_build_object('reason', $3::text, 'by', $4::text, 'cause', $5::text, 'antes', hidden_prev)), updated_at = now() where id = $1::bigint and business_id = $2`, [item, negocio, motivo, por, causa]);
  return "anotada";
}
