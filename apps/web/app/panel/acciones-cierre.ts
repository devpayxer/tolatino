"use server";
import type { PoolClient } from "pg";
import { atenderIgual, cancelarDentro, listaDe, porResolver, type Resultado } from "@/lib/cierre-citas";
import type { ListaFuera } from "@/lib/cierre-txt";
import { mismoOrigen } from "@/lib/cuenta";
import { accesoPanel, type Acceso } from "@/lib/panel";
import type { Res } from "./acciones";

/* 24 dic (CIT-3) · Resolver lo que quedó dentro de un cierre, desde Hoy o antes de cerrar. Pide «Hoy y pedidos» (ord); devolver un depósito pide además Cobros (pay), y lo decide el servidor
   dentro de la transacción de cada cita. «Proponer otra hora» usa las acciones de su motor (acciones-citas, acciones-reservas, acciones-vis). */
const SIN_ACCESO: Res = { ok: false, mensaje: { es: "No tienes acceso a esta parte del panel.", en: "You don’t have access to this part of the dashboard." } };
const NUM = /^[A-Z]{1,3}-\d{1,10}$/, CLAVE = /^[\w:.-]{1,120}$/;
async function entrar(id: unknown): Promise<Acceso | null> {
  if (!(await mismoOrigen())) return null;
  return typeof id === "string" ? accesoPanel(id, "ord") : null;
}
const auditar = (a: Acceso) => async (c: PoolClient, accion: string, despues: Record<string, unknown>) => {
  await c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, before, after) values ('user', $1, $2, 'business', $3, $4, null, $5::jsonb)`,
    [a.yo.id, accion, a.negocio.id, a.negocio.city_id, JSON.stringify(despues)]);
};

export async function cierreLista(id: string): Promise<(ListaFuera & { pay: boolean }) | null> {
  const a = await entrar(id);
  return a ? { ...listaDe(await porResolver(a.negocio.id)), pay: !!(await accesoPanel(a.negocio.id, "pay")) } : null;
}
export async function cierreAtender(id: string, numero: string, clave: string): Promise<Res> {
  const a = await entrar(id);
  if (!a) return SIN_ACCESO;
  if (!NUM.test(String(numero)) || !CLAVE.test(String(clave))) return { ok: false, mensaje: { es: "Esa reserva no existe.", en: "That booking does not exist." } };
  const r = await atenderIgual(a.negocio.id, numero, clave, a.yo.id, auditar(a));
  return r.ok ? { ok: true } : { ok: false, mensaje: r.msg };
}
export async function cierreCancelar(id: string, claves: string[], motivo: string): Promise<{ ok: true; hechas: Resultado[] } | { ok: false; mensaje: { es: string; en: string } }> {
  const a = await entrar(id);
  if (!a) return SIN_ACCESO as { ok: false; mensaje: { es: string; en: string } };
  const L = Array.isArray(claves) ? [...new Set(claves.map(String))].filter((k) => CLAVE.test(k)).slice(0, 200) : [], mot = String(motivo ?? "").trim().slice(0, 200);
  if (!L.length) return { ok: false, mensaje: { es: "Elige cuáles.", en: "Choose which ones." } };
  if (mot.length < 4) return { ok: false, mensaje: { es: "Escribe el motivo: el cliente lo ve.", en: "Write the reason: the client sees it." } };
  return { ok: true, hechas: await cancelarDentro(a.negocio.id, L, mot, a.yo.id, !!(await accesoPanel(a.negocio.id, "pay")), auditar(a)) };
}
