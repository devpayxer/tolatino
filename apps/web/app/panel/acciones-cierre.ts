"use server";
import type { PoolClient } from "pg";
import { cancelarDentro, decidir, listaCompleta, porResolver, proponerTodas, type Decision, type Destino, type Propuesta, type Resultado } from "@/lib/cierre-citas";
import type { ListaFuera, Que } from "@/lib/cierre-txt";
import { mismoOrigen } from "@/lib/cuenta";
import { accesoPanel, type Acceso } from "@/lib/panel";
import type { Res } from "./acciones";

/* 24 dic (CIT-3 y Belleza pieza A) · Resolver lo que un cambio dejó dentro, desde Hoy o en cuanto se guarda.
   Las firmas, para la pantalla:
   - guardar (horario, equipo, servicios, módulos…) devuelve { ok: true, dentro?: ListaFuera } (mirando.ts). ListaFuera = { n, lista | null }; cada fila (FueraVista, lib/cierre-txt.ts) dice por qué quedó
     suelta (`tipo`, con su texto en MOTIVO_TIPO), qué se puede hacer (`salidas`), a quién se le puede pasar (`aQuien`), si falta el permiso de Cobros (`sinCobros`), si se espera respuesta (`espera`), por
     qué no se decide aquí (`bloqueo`) y por qué no se pudo cumplir la última decisión (`error`).
   - cierreLista(id): lo que sigue por decidir en Hoy, con `pay`.
   - cierreDecidir(id, [{ clave, que, a?, hora? }], motivo): `que` = igual · cancelar · pasar (con `a`, el id de la persona) · mover (con `hora`: { ymd, m } o, en visitas, { h }). El motivo, solo si alguna se
     cancela. Devuelve una por una { numero, clave, ok, msg? }. cierreCancelar es la misma con «cancelar» para todas («Cancelar todas y avisar»).
   - cierreProponerVista(id, claves): «Proponer otra hora a todas» antes de mandar nada: la hora de cada una (`hora`, `dia`, `l`, `con`) o por qué no tiene (`no`). Para mandarlas, cierreDecidir con «mover» y
     la `hora` que se vio; se vuelve a comprobar todo.
   Pide «Hoy y pedidos» (ord). Devolver un depósito pide además Cobros (pay), y lo decide el servidor
   dentro de la transacción de cada cita. «Proponer otra hora» de una sola también se puede con las acciones de su motor (acciones-citas, acciones-reservas, acciones-vis). */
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
  if (!a) return null;
  const pay = !!(await accesoPanel(a.negocio.id, "pay"));
  return { ...(await listaCompleta(a.negocio.id, await porResolver(a.negocio.id), pay)), pay };
}
export async function cierreAtender(id: string, numero: string, clave: string): Promise<Res> {
  const a = await entrar(id);
  if (!a) return SIN_ACCESO;
  if (!NUM.test(String(numero)) || !CLAVE.test(String(clave))) return { ok: false, mensaje: { es: "Esa reserva no existe.", en: "That booking does not exist." } };
  const r = (await decidir(a.negocio.id, [{ clave, que: "igual" }], "", a.yo.id, false, auditar(a)))[0];
  return r?.ok ? { ok: true } : { ok: false, mensaje: r?.msg ?? { es: "Esta reserva ya cambió. Actualiza la pantalla.", en: "This booking already changed. Refresh the screen." } };
}
type Hechas = { ok: true; hechas: Resultado[] } | { ok: false; mensaje: { es: string; en: string } };
const QUE = new Set<Que>(["igual", "cancelar", "pasar", "mover"]), UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/, YMD = /^\d{4}-\d{2}-\d{2}$/;
function destino(h: unknown): Destino | null {
  const x = (h ?? {}) as { ymd?: unknown; m?: unknown; h?: unknown };
  if (typeof x.h === "string" && /^[\w:.-]{1,60}$/.test(x.h)) return { h: x.h };
  return typeof x.ymd === "string" && YMD.test(x.ymd) && !Number.isNaN(Date.parse(x.ymd)) && Number.isInteger(x.m) && (x.m as number) >= 0 && (x.m as number) < 1440 ? { ymd: x.ymd, m: x.m as number } : null;
}
export async function cierreDecidir(id: string, decisiones: Decision[], motivo?: string): Promise<Hechas> {
  const a = await entrar(id);
  if (!a) return SIN_ACCESO as { ok: false; mensaje: { es: string; en: string } };
  const D = (Array.isArray(decisiones) ? decisiones : []).slice(0, 200).filter((d) => d && CLAVE.test(String(d.clave)) && QUE.has(d.que))
    .map((d): Decision => ({ clave: String(d.clave), que: d.que, a: typeof d.a === "string" && UUID.test(d.a) ? d.a : null, hora: destino(d.hora) }));
  if (!D.length) return { ok: false, mensaje: { es: "Elige cuáles.", en: "Choose which ones." } };
  const mot = String(motivo ?? "").trim().slice(0, 200);
  if (D.some((d) => d.que === "cancelar") && mot.length < 4) return { ok: false, mensaje: { es: "Escribe el motivo: el cliente lo ve.", en: "Write the reason: the client sees it." } };
  return { ok: true, hechas: await decidir(a.negocio.id, D, mot, a.yo.id, !!(await accesoPanel(a.negocio.id, "pay")), auditar(a)) };
}
export async function cierreProponerVista(id: string, claves: string[]): Promise<Propuesta[] | null> {
  const a = await entrar(id);
  if (!a) return null;
  return proponerTodas(a.negocio.id, (Array.isArray(claves) ? claves : []).map(String).filter((k) => CLAVE.test(k)).slice(0, 200), !!(await accesoPanel(a.negocio.id, "pay")));
}
export async function cierreCancelar(id: string, claves: string[], motivo: string): Promise<Hechas> {
  const a = await entrar(id);
  if (!a) return SIN_ACCESO as { ok: false; mensaje: { es: string; en: string } };
  const L = Array.isArray(claves) ? [...new Set(claves.map(String))].filter((k) => CLAVE.test(k)).slice(0, 200) : [], mot = String(motivo ?? "").trim().slice(0, 200);
  if (!L.length) return { ok: false, mensaje: { es: "Elige cuáles.", en: "Choose which ones." } };
  if (mot.length < 4) return { ok: false, mensaje: { es: "Escribe el motivo: el cliente lo ve.", en: "Write the reason: the client sees it." } };
  return { ok: true, hechas: await cancelarDentro(a.negocio.id, L, mot, a.yo.id, !!(await accesoPanel(a.negocio.id, "pay")), auditar(a)) };
}
