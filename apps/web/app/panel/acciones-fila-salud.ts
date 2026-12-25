"use server";
/* DO-4 · Doctores: la fila de hoy desde el panel. Pide «Hoy y pedidos» (ord). La auditoría dice el número, nunca quién ni para qué. */
import type { PoolClient } from "pg";
import { mismoOrigen } from "@/lib/cuenta";
import { accesoPanel, type Acceso } from "@/lib/panel";
import { darNumero, llaveSala, marcarFila } from "@/lib/salud-fila";
import type { MarcaFila } from "@/lib/salud-fila-comun";
import type { Res } from "./acciones";

const SIN_ACCESO: Res = { ok: false, mensaje: { es: "No tienes acceso a esta parte del panel.", en: "You don’t have access to this part of the dashboard." } };
async function entrar(id: unknown): Promise<Acceso | null> {
  const a = (await mismoOrigen()) && typeof id === "string" ? await accesoPanel(id, "ord") : null;
  return a && a.negocio.category_id === "NEG-SALUD" ? a : null;
}
const anota = (a: Acceso, que: string) => async (c: PoolClient, n: number | null) => {
  await c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, before, after) values ('user', $1, $2, 'business', $3, $4, null, $5::jsonb)`, [a.yo.id, `fila.${que}`, a.negocio.id, a.negocio.city_id, JSON.stringify({ numero: n })]);
};
export async function filaMarcar(id: string, lugar: string, que: MarcaFila): Promise<Res> {
  const a = await entrar(id);
  if (!a) return SIN_ACCESO;
  const r = await marcarFila(a.negocio.id, String(lugar ?? ""), que, anota(a, String(que)));
  return r.ok ? { ok: true } : { ok: false, mensaje: r.msg! };
}
export async function filaNumero(id: string): Promise<Res | { ok: true; n: number }> {
  const a = await entrar(id);
  if (!a) return SIN_ACCESO;
  const r = await darNumero(a.negocio.id, anota(a, "numero"));
  return r.ok ? { ok: true, n: r.n! } : { ok: false, mensaje: r.msg! };
}
/* El enlace de la pantalla de la sala: crearlo o cambiarlo (el de antes deja de abrir). */
export async function filaEnlace(id: string): Promise<Res> {
  const a = await entrar(id);
  if (!a) return SIN_ACCESO;
  const r = await llaveSala(a.negocio.id, anota(a, "enlace"));
  return r.ok ? { ok: true } : { ok: false, mensaje: r.msg! };
}
