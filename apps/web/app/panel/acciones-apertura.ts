"use server";
/* F-1 (KZ; plan docs/diseno/plan/fogon-f1.md) · «Recibir pedidos cuando estás cerrado»: cuándo, hasta cuándo se pide y los topes. Pide la parte de pedidos (ord), se revisa aquí y deja su línea en la
   auditoría, en la misma transacción. No toca los pedidos ya hechos: al apagarlo se dice cuántos siguen vivos. */
import { mismoOrigen } from "@/lib/cuenta";
import { tx } from "@/lib/db";
import { accesoPanel } from "@/lib/panel";
import type { Res } from "./acciones";

const no = (es: string, en: string): Res => ({ ok: false, mensaje: { es, en } });
const entero = (v: unknown, a: number, z: number): number | null => (typeof v === "number" && Number.isInteger(v) && v >= a && v <= z ? v : null);
const DIAS = [0, 1, 7, 14], CIERRES = [0, 120, 240, 720, 1440, 2880, 4320];

export type AperturaIn = { dias: number; cierreMin: number; capDia: number | null; capMedia: number | null };
export async function aperturaGuardar(negocio: string, p: AperturaIn): Promise<Res & { vivos?: number }> {
  const a = (await mismoOrigen()) && typeof negocio === "string" ? await accesoPanel(negocio, "ord") : null;
  if (!a) return no("No tienes acceso a esta parte del panel.", "You don’t have access to this part of the dashboard.");
  if (!DIAS.includes(p?.dias) || !CIERRES.includes(p?.cierreMin)) return no("Elige una de las opciones.", "Choose one of the options.");
  const capDia = p.capDia == null ? null : entero(p.capDia, 1, 500), capMedia = p.capMedia == null ? null : entero(p.capMedia, 1, 100);
  if (p.capDia != null && capDia == null) return no("Los pedidos por día van de 1 a 500, o sin tope.", "Orders per day go from 1 to 500, or no limit.");
  if (p.capMedia != null && capMedia == null) return no("Los pedidos por media hora van de 1 a 100, o sin tope.", "Orders per half hour go from 1 to 100, or no limit.");
  return tx(async (c): Promise<Res & { vivos?: number }> => {
    if (!(await c.query(`select 1 from businesses where id = $1 and category_id = 'NEG-FOOD' and (flag_en_ciudad('comida.proxima_apertura', city_id) or $2::int = 0) for update`, [a.negocio.id, p.dias])).rowCount) return no("Todavía no está disponible en tu ciudad.", "It is not available in your city yet.");
    const antes = (await c.query(`select dias, cierre_min, cap_dia, cap_media from apertura_settings where business_id = $1`, [a.negocio.id])).rows[0] ?? null;
    const des = { dias: p.dias, cierre_min: p.cierreMin, cap_dia: capDia, cap_media: capMedia };
    await c.query(`insert into apertura_settings (business_id, city_id, dias, cierre_min, cap_dia, cap_media, updated_by) values ($1, $2, $3, $4, $5, $6, $7::uuid)
      on conflict (business_id) do update set dias = excluded.dias, cierre_min = excluded.cierre_min, cap_dia = excluded.cap_dia, cap_media = excluded.cap_media, updated_by = excluded.updated_by, updated_at = now()`,
      [a.negocio.id, a.negocio.city_id, des.dias, des.cierre_min, des.cap_dia, des.cap_media, a.yo.id]);
    await c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, before, after) values ('user', $1, 'apertura.ajustes', 'business', $2, $3, $4::jsonb, $5::jsonb)`,
      [a.yo.id, a.negocio.id, a.negocio.city_id, JSON.stringify(antes), JSON.stringify(des)]);
    const vivos = (await c.query<{ n: number }>(`select count(*)::int as n from operation_encargos e join operations o on o.id = e.operation_id where e.business_id = $1 and e.clase = 'apertura'
      and (o.status = 'confirmed' or o.status = 'pending' and o.respond_by > now())`, [a.negocio.id])).rows[0]!.n;
    return { ok: true, vivos };
  });
}
