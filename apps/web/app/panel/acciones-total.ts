"use server";
/* El total por escrito desde el panel (4l-2): pasó la consulta, mandar el total (versión nueva) y terminó el trámite. Pide
   «Hoy y pedidos» (ord); el servidor calcula el total; todo queda en la auditoría. */
import { respuestaSegunCobros } from "@/lib/sin-cobros";
import { mismoOrigen } from "@/lib/cuenta";
import type { PoolClient } from "pg";
import { accesoPanel } from "@/lib/panel";
import { mandarTotal, pasoPro, PASOS_PRO, type NoPuedo, type PasoPro, type TotalIn } from "@/lib/total-escrito";
import type { Res } from "./acciones";
import { usd } from "@/lib/dinero-comun";

const SIN_ACCESO: Res = { ok: false, mensaje: { es: "No tienes acceso a esta parte del panel.", en: "You don’t have access to this part of the dashboard." } };
/* 9n · La auditoría va con el cliente de la transacción del cambio: entran juntos o ninguno (guardián auditoriaEnLaTransaccion). */
async function auditar(c: PoolClient, negocio: string, city: string, actor: string, action: string, numero: string, after: unknown) {
  await c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, before, after) values ('user', $1, $2, 'business', $3, $4, null, $5::jsonb)`,
    [actor, action, negocio, city, JSON.stringify({ consulta: numero, ...(after as object) })]);
}
// En la auditoría, qué se tocó; nunca el motivo ni la fecha del caso.
const PASO_AUD: Record<PasoPro, string> = { hecha: "cita.hecha", consulta: "consulta.paso", sipaso: "consulta.sipaso", sintotal: "consulta.sintotal", retirar: "total.retirar", nopuedo: "tramite.nopuedo", terminado: "tramite.terminado" };
export async function proPaso(negocio: string, numero: string, paso: PasoPro, x?: NoPuedo): Promise<Res> {
  if (!(await mismoOrigen())) return SIN_ACCESO;
  const a = typeof negocio === "string" ? await accesoPanel(negocio, "ord") : null;
  if (!a || !PASOS_PRO.includes(paso)) return SIN_ACCESO;
  const r = await pasoPro(a.negocio.id, String(numero ?? ""), paso, a.yo.id, (c) => auditar(c, a.negocio.id, a.negocio.city_id, a.yo.id, PASO_AUD[paso], String(numero), {}), x && typeof x === "object" ? x : undefined);
  if (!r.ok) return respuestaSegunCobros(a, { ok: false, mensaje: r.msg });
  return { ok: true };
}
export async function totalMandar(negocio: string, numero: string, f: TotalIn): Promise<Res> {
  if (!(await mismoOrigen())) return SIN_ACCESO;
  const a = typeof negocio === "string" ? await accesoPanel(negocio, "ord") : null;
  if (!a) return SIN_ACCESO;
  const r = await mandarTotal(a.negocio.id, String(numero ?? ""), f && typeof f === "object" ? f : { fee: 0, gov: 0 }, a.yo.id,
    (c) => auditar(c, a.negocio.id, a.negocio.city_id, a.yo.id, "total.mandar", String(numero), { honorario: `${usd(Math.round(Number(f.fee)))}`, gobierno: `${usd(Math.round(Number(f.gov ?? 0)))}`, ...(f.como ? { tarifa: String(f.como).slice(0, 8), ...(f.gobIn ? { incluida: usd(Math.round(Number(f.gobIn))) } : {}) } : {}), ...(f.motivo ? { cambio: String(f.motivo).slice(0, 12) } : {}) }));
  if (!r.ok) return respuestaSegunCobros(a, { ok: false, mensaje: r.msg });
  return { ok: true };
}
