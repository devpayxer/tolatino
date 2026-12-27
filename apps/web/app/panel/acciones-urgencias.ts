"use server";
import { mismoOrigen } from "@/lib/cuenta";
import type { PoolClient } from "pg";
import { accesoPanel, type Acceso } from "@/lib/panel";
import { cancelarCitaNegocio } from "@/lib/citas-negocio";
import { contestarNoHabia, marcarDireccion, pedirRevision } from "@/lib/urgencia-reclamo";
import type { Res } from "./acciones";

/* 24 dic · Urgencias desde el panel (lib/urgencia-reclamo.ts). Cancelar y contestar piden «Hoy y pedidos» (ord), como la cita. */
const SIN = { ok: false as const, mensaje: { es: "No tienes acceso a esta parte del panel.", en: "You don’t have access to this part of the dashboard." } };
const entrar = async (id: string) => ((await mismoOrigen()) && typeof id === "string" ? accesoPanel(id, "ord") : null);
const dar = (r: { ok: true } | { ok: false; msg: { es: string; en: string } }): Res => (r.ok ? { ok: true } : { ok: false, mensaje: r.msg });
async function auditar(c: PoolClient, a: Acceso, action: string, after: unknown) {
  await c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, before, after) values ('user', $1, $2, 'business', $3, $4, null, $5::jsonb)`, [a.yo.id, action, a.negocio.id, a.negocio.city_id, JSON.stringify(after ?? null)]);
}

/* «La dirección está mal»: cancela como siempre (sale en el momento a los demás) y, en la misma transacción, la caída queda con ese motivo. El motivo lo lee el cliente. */
export async function urgenciaSoltarDireccion(id: string, numero: string, es: boolean): Promise<Res> {
  const a = await entrar(id);
  if (!a) return SIN;
  const r = await cancelarCitaNegocio(a.negocio.id, String(numero ?? ""), es ? "La dirección está mal" : "The address is wrong", a.yo.id, !!(await accesoPanel(id, "pay")),
    async (c) => { await marcarDireccion(c, a.negocio.id, String(numero)); await auditar(c, a, "urgencia.direccion_mal", { cita: numero }); });
  return dar(r);
}
export async function urgenciaPedirRevision(id: string): Promise<Res> {
  const a = await entrar(id);
  return a ? dar(await pedirRevision(a.negocio.id)) : SIN;
}
export async function urgenciaContestar(id: string, cita: string, nota: string, foto: string): Promise<Res> {
  const a = await entrar(id);
  return a ? dar(await contestarNoHabia(a.negocio.id, String(cita ?? ""), a.yo.id, String(nota ?? ""), String(foto ?? ""))) : SIN;
}
