import "server-only";
import type { PoolClient } from "pg";
import { qAcceso } from "./acceso-db";
import { usd } from "./dinero-comun";
import { leerTramos, type Tramo } from "./tramos-envio";

/* C-7a (Z1; 1504) · Los tramos de envío de un negocio de Comida: leerlos para el panel y guardarlos. Quien llama ya comprobó el permiso «Entrega» (app/panel/acciones-comida.ts) o el del equipo. */
export type TramosPanel = { on: boolean; tramos: Tramo[] | null; fee: number; min: number; zona: number };
export async function tramosDe(negocio: string): Promise<TramosPanel | null> {
  return (await qAcceso<TramosPanel>({ negocio }, `select b.category_id = 'NEG-FOOD' and flag_en_ciudad('comida.tramos_envio', b.city_id) as on, d.tramos, coalesce(d.fee_cents, 300) as fee, coalesce(d.min_order_cents, 0) as min, coalesce(d.zone_mi, 3)::int as zona
      from businesses b left join delivery_settings d on d.business_id = b.id where b.id = $1`, [negocio])).rows[0] ?? null;
}
export const tramosTexto = (T: readonly Tramo[] | null | undefined): string => (T?.length ? T.map((t) => `hasta ${t.mi} mi: ${usd(t.fee)}${t.min ? ` (mínimo ${usd(t.min)})` : ""}`).join(" · ") : "Un solo precio");
/* En la transacción de quien lo guarda. Devuelve lo de antes, para la auditoría. */
export async function guardarTramos(c: PoolClient, negocio: string, entra: unknown): Promise<{ ok: true; antes: Tramo[] | null; v: Tramo[] | null } | { ok: false; msg: { es: string; en: string } }> {
  const l = leerTramos(entra);
  if (!l.ok) return l;
  const b = (await c.query<{ on: boolean; tramos: Tramo[] | null }>(`select b.category_id = 'NEG-FOOD' and flag_en_ciudad('comida.tramos_envio', b.city_id) as on, d.tramos from businesses b left join delivery_settings d on d.business_id = b.id where b.id = $1 for update of b`, [negocio])).rows[0];
  if (!b?.on) return { ok: false, msg: { es: "Por ahora aquí el envío tiene un solo precio.", en: "Delivery has a single price here for now." } };
  await c.query(`insert into delivery_settings (business_id, tramos) values ($1, $2::jsonb) on conflict (business_id) do update set tramos = excluded.tramos, updated_at = now()`, [negocio, l.v ? JSON.stringify(l.v) : null]);
  return { ok: true, antes: b.tramos, v: l.v };
}
