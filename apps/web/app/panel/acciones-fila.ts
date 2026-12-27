"use server";
import type { PoolClient } from "pg";
import { mismoOrigen } from "@/lib/cuenta";
import { ajustarFila, anotarEnPuerta, pasoFila, pausarFila, type PasoFila } from "@/lib/fila-hoy";
import { accesoPanel, type Acceso } from "@/lib/panel";
import type { Res } from "./acciones";

/* C-11a · La fila de hoy desde el panel. Llevarla y pausarla pide «Hoy y pedidos» (ord); encenderla y sus ajustes, «Lo que vendes» (cat). Todo queda en la auditoría, sin el nombre de nadie. */
const no = (es: string, en: string): Res => ({ ok: false, mensaje: { es, en } });
const SIN_ACCESO = no("No tienes acceso a esta parte del panel.", "You don’t have access to this part of the dashboard.");
const PASO_L: Record<PasoFila, string> = { lista: "Mesa lista", sentar: "Se sentaron", quitar: "Fuera de la fila" };
async function entrar(id: unknown, parte: string): Promise<Acceso | null> {
  if (!(await mismoOrigen())) return null;
  return typeof id === "string" ? accesoPanel(id, parte) : null;
}
async function auditar(c: PoolClient, a: Acceso, action: string, after: unknown) {
  await c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, before, after) values ('user', $1, $2, 'business', $3, $4, null, $5::jsonb)`,
    [a.yo.id, action, a.negocio.id, a.negocio.city_id, JSON.stringify(after)]);
}

export async function filaPaso(id: string, fila: string, paso: PasoFila): Promise<Res> {
  const a = await entrar(id, "ord");
  if (!a) return SIN_ACCESO;
  if (!Object.hasOwn(PASO_L, paso)) return no("Esa acción no existe.", "That action does not exist.");
  const r = await pasoFila(a.negocio.id, String(fila ?? ""), paso, (c) => auditar(c, a, `fila.${paso}`, { fila, paso: PASO_L[paso] }));
  return r.ok ? { ok: true } : { ok: false, mensaje: r.msg };
}
export async function filaPuerta(id: string, nombre: string, personas: number): Promise<Res> {
  const a = await entrar(id, "ord");
  if (!a) return SIN_ACCESO;
  const r = await anotarEnPuerta(a.negocio.id, nombre, Number(personas), a.yo.id, (c) => auditar(c, a, "fila.anotar", { personas: Number(personas) }));
  return r.ok ? { ok: true } : { ok: false, mensaje: r.msg };
}
export async function filaPausa(id: string, pausa: boolean): Promise<Res> {
  const a = await entrar(id, "ord");
  if (!a) return SIN_ACCESO;
  const r = await pausarFila(a.negocio.id, pausa === true, (c) => auditar(c, a, pausa === true ? "fila.pausar" : "fila.reanudar", { fila: pausa === true ? "En pausa" : "Recibe" }));
  return r.ok ? { ok: true } : { ok: false, mensaje: r.msg };
}
export async function filaAjustes(id: string, x: { on: boolean; min: number; max: number }): Promise<Res> {
  const a = await entrar(id, "cat");
  if (!a) return SIN_ACCESO;
  const on = x?.on === true, min = Number(x?.min), max = Number(x?.max);
  const r = await ajustarFila(a.negocio.id, { on, min, max }, (c) => auditar(c, a, "fila.ajustes", { fila: on ? "Encendida" : "Apagada", minutos_por_grupo: min, grupo_hasta: max }));
  return r.ok ? { ok: true } : { ok: false, mensaje: r.msg };
}
