import "server-only";
import type { Pool, PoolClient } from "pg";
import type { CosaRep } from "./reportar-negocio-comun";

/* 23 dic · Colas › Negocios reportados: lo que necesita el caso para decidir. Nunca quién reportó (ni su nombre ni su cuenta): solo cuántas personas, los
   motivos y las notas (que ya entraron tapadas). `vivo`: todavía sale en To'Latino; si no, el caso solo se cierra con «Ya no está». */
type Bi = { es: string; en: string };
export type EstadoRep = "visible" | "oculto" | "suspendido" | "cerrado" | "quitado" | "rentada" | "vendida";
export type CosaReportada = { biz: string; ciudad: string; negocio: string; nombre: Bi; vivo: boolean; estado: EstadoRep; razon: string | null; precio: number | null; renta: boolean; zip: string | null; tz: string };
/* Lo reportado, como está ahora. Con `bloquear`, el negocio (y la propiedad) quedan bloqueados en la transacción de quien decide. */
export async function cosaReportada(c: Pool | PoolClient, kind: CosaRep, id: string, negocio: string, bloquear = false): Promise<CosaReportada | null> {
  const b = (await c.query<{ id: string; city_id: string; name: string; status: string; razon: string | null; tz: string }>(
    `select id, city_id, name, status, status_reason as razon, zona_ciudad(city_id) as tz from businesses where id = $1${bloquear ? " for update" : ""}`, [negocio])).rows[0];
  if (!b) return null;
  const est: EstadoRep = b.status === "active" ? "visible" : b.status === "hidden" ? "oculto" : b.status === "suspended" ? "suspendido" : b.status === "closed" ? "cerrado" : "quitado";
  const base = { biz: b.id, ciudad: b.city_id, negocio: b.name, tz: b.tz };
  if (kind === "business") return { ...base, nombre: { es: b.name, en: b.name }, vivo: est === "visible", estado: est, razon: b.razon, precio: null, renta: false, zip: null };
  if (!/^\d{1,18}$/.test(id)) return null;
  const p = (await c.query<{ name: Bi; st: string; pl: string; quitada: boolean; razon: string | null; rent: number | null; price: number | null; zip: string | null }>(
    `select i.name, i.status as st, pl.status as pl, i.removed_at is not null as quitada, i.hidden_reason as razon, pl.rent_cents as rent, pl.price_cents as price, pl.zip
       from items i join property_listings pl on pl.item_id = i.id where i.id = $1::bigint and i.business_id = $2${bloquear ? " for update of i" : ""}`, [id, b.id])).rows[0];
  if (!p) return null;
  const ep: EstadoRep = p.quitada ? "quitado" : p.st !== "live" || p.pl === "hidden" ? "oculto" : p.pl === "rented" ? "rentada" : p.pl === "sold" ? "vendida" : est;
  return { ...base, nombre: { es: p.name.es, en: p.name.en || p.name.es }, vivo: ep === "visible", estado: ep, razon: p.razon ?? b.razon, precio: p.rent ?? p.price, renta: p.rent != null, zip: p.zip };
}
export async function datosRepNeg(c: Pool | PoolClient, kind: CosaRep, id: string, negocio: string) {
  const cosa = await cosaReportada(c, kind, id, negocio);
  const reps = await c.query<{ reason: string; note: string | null; at: string }>(
    `select reason, note, created_at::text as at from content_reports where target_kind = $1 and target_id = $2 and status = 'open' order by priority desc, created_at desc limit 50`, [kind, id]);
  // Personas distintas: las cuentas que se juntaron son una sola. Y cuántos casos de esta misma cosa ya se decidieron.
  const n = await c.query<{ personas: number; antes: number }>(
    `select (select count(distinct cuenta_que_queda(cr.reporter_user_id))::int from content_reports cr where cr.target_kind = $1 and cr.target_id = $2 and cr.status = 'open') as personas,
            (select count(*)::int from queue_items q where q.queue = 'repNeg' and q.subject_kind = $1 and q.subject_id = $2 and q.status = 'decided') as antes`, [kind, id]);
  return { kind, cosa, reportes: reps.rows, personas: n.rows[0]?.personas ?? 0, antes: n.rows[0]?.antes ?? 0 };
}
