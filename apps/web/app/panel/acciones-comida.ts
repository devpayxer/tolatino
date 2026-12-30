"use server";
import type { PoolClient } from "pg";
import { mismoOrigen } from "@/lib/cuenta";
import { tx } from "@/lib/db";
import { accesoPanel, type Acceso } from "@/lib/panel";
import { guardarTramos, tramosTexto } from "@/lib/tramos-panel";
import type { Res } from "./acciones";

/* Comida, parte 4 (docs/diseno/plan/comida-parte-4.md) · Las acciones del panel de sus piezas. Cada una comprueba el permiso de su parte y deja su auditoría en la misma transacción. */
const SIN_ACCESO: Res = { ok: false, mensaje: { es: "No tienes acceso a esta parte del panel.", en: "You don’t have access to this part of the dashboard." } };
async function entrar(id: unknown, parte: string): Promise<Acceso | null> {
  if (!(await mismoOrigen())) return null;
  return typeof id === "string" ? accesoPanel(id, parte) : null;
}
async function auditar(c: PoolClient, a: Acceso, action: string, before: unknown, after: unknown) {
  await c.query(
    `insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, before, after) values ('user', $1, $2, 'business', $3, $4, $5::jsonb, $6::jsonb)`,
    [a.yo.id, action, a.negocio.id, a.negocio.city_id, JSON.stringify(before ?? null), JSON.stringify(after ?? null)]);
}

/* El envío por distancia (Entrega › Zona y costo). null = un solo precio para toda la zona. */
export async function envioTramos(id: string, tramos: unknown): Promise<Res> {
  const a = await entrar(id, "dlv");
  if (!a) return SIN_ACCESO;
  let r: Awaited<ReturnType<typeof guardarTramos>> | undefined;
  await tx(async (c) => {
    r = await guardarTramos(c, a.negocio.id, tramos);
    if (r.ok) await auditar(c, a, "entrega.tramos", { envio: tramosTexto(r.antes) }, { envio: tramosTexto(r.v) });
  });
  return r!.ok ? { ok: true } : { ok: false, mensaje: (r as { msg: { es: string; en: string } }).msg };
}
