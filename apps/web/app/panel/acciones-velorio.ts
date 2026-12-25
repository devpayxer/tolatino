"use server";
/* Ig-7 · El aviso de velorio desde el panel: una sola puerta para crear, cambiar, publicar y cancelar. Mismo sitio, miembro activo con acceso a «Lo que vendes»; quién
   puede publicar, qué cabe y qué se borra lo decide la base (1029). */
import { mismoOrigen } from "@/lib/cuenta";
import { accesoPanel } from "@/lib/panel";
import { cambiarVelorio } from "@/lib/velorio";
import type { OpVel } from "@/lib/velorio-comun";
import type { Res } from "./acciones";

const SIN_ACCESO: Res = { ok: false, mensaje: { es: "No tienes acceso a esta parte del panel.", en: "You don’t have access to this part of the dashboard." } };
export async function velorioCambiar(negocio: string, p: OpVel): Promise<Res> {
  if (!(await mismoOrigen())) return SIN_ACCESO;
  const a = typeof negocio === "string" ? await accesoPanel(negocio, "cat") : null;
  if (!a) return SIN_ACCESO;
  const r = await cambiarVelorio({ id: a.negocio.id, city: a.negocio.city_id }, a.yo.id, p);
  return r.ok ? { ok: true } : r;
}
