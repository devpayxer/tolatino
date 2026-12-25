"use server";
import { citaMiaPaso } from "@/lib/citas-quien";
import type { PasoCita } from "@/lib/citas-flujo";
import { mismoOrigen } from "@/lib/cuenta";
import { accesoPanel } from "@/lib/panel";
import type { Res } from "./acciones";

/* Equipo E-6 · Marcar una cita suya desde «Mis citas». Entra quien tiene la parte «own»; que la cita sea suya y que ese paso le toque lo decide citaPaso (lib/citas-quien-regla.ts). */
export async function miCitaMarcar(id: string, numero: string, paso: PasoCita): Promise<Res> {
  const a = (await mismoOrigen()) && typeof id === "string" ? await accesoPanel(id, "own") : null;
  if (!a) return { ok: false, mensaje: { es: "No tienes acceso a esta parte del panel.", en: "You don’t have access to this part of the dashboard." } };
  const r = await citaMiaPaso(a.negocio.id, a.yo.id, String(numero ?? ""), paso, async (c) => {
    await c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, before, after) values ('user', $1, $2, 'business', $3, $4, null, $5::jsonb)`,
      [a.yo.id, `cita.${paso}`, a.negocio.id, a.negocio.city_id, JSON.stringify({ cita: numero, desde: "mis_citas" })]);
  });
  return r.ok ? { ok: true } : { ok: false, mensaje: r.msg };
}
