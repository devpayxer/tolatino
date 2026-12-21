"use server";
/* Mi cuenta › Mis vehículos (mandato D de Auto, D-2): agregar, editar, elegir el predeterminado, quitar, el millaje con un toque, «Lo hice yo» y las
   páginas siguientes del historial. Solo la persona con sesión y desde la misma app (mismoOrigen); todo pasa por lib/vehiculos.ts con SU user_id. */
import { mismoOrigen, yo } from "@/lib/cuenta";
import { apagar, aplazar, crearPropio, recordarmelo, reservar, retirosVistos, yaLoHice, type PropioIn } from "@/lib/recordatorios-veh";
import { agregar, agregarServicio, editar, elegir, esId, historial, mios, quitar, quitarServicio, registrarMillaje, servicios, type ServicioIn, type VehiculoIn } from "@/lib/vehiculos";

type Bi = { es: string; en: string };
const NO: Bi = { es: "No se pudo. Recarga la página.", en: "Could not do it. Reload the page." };

export async function vehGuardar(id: string | null, p: VehiculoIn) {
  if (!(await mismoOrigen())) return { ok: false as const, msg: NO };
  const u = await yo(); if (!u) return { ok: false as const, msg: NO };
  const r = id ? await editar(u.id, String(id), p && typeof p === "object" ? p : ({} as VehiculoIn)) : await agregar(u.id, p && typeof p === "object" ? p : ({} as VehiculoIn));
  if (r.ok) await retirosVistos(u.id, r.id).catch(() => undefined); // D-4 (cambio 20): lo que ya existe se ve en la tarjeta, no se avisa (si fallara, el barrido toma la línea base después, sin avisar)
  return r.ok ? { ok: true as const, id: r.id, lista: await mios(u.id) } : { ok: false as const, msg: r.msg };
}
export async function vehElegir(id: string) {
  if (!(await mismoOrigen())) return { ok: false };
  const u = await yo();
  return { ok: !!u && (await elegir(u.id, String(id ?? ""))) };
}
export async function vehQuitar(id: string) {
  if (!(await mismoOrigen())) return { ok: false };
  const u = await yo();
  return { ok: !!u && (await quitar(u.id, String(id ?? ""))) };
}
export async function vehMillaje(id: string, millas: number) {
  if (!(await mismoOrigen())) return { ok: false };
  const u = await yo();
  if (!u || !esId(id)) return { ok: false };
  return { ok: await registrarMillaje(null, { userId: u.id, vehiculo: id }, Number(millas), "user") };
}
export async function servAgregar(vehiculo: string, p: ServicioIn) {
  if (!(await mismoOrigen())) return { ok: false as const, msg: NO };
  const u = await yo(); if (!u) return { ok: false as const, msg: NO };
  const r = await agregarServicio(u.id, String(vehiculo ?? ""), p && typeof p === "object" ? p : ({} as ServicioIn));
  return r.ok ? { ok: true as const } : { ok: false as const, msg: r.msg };
}
export async function servQuitar(id: string) {
  if (!(await mismoOrigen())) return { ok: false };
  const u = await yo();
  return { ok: !!u && (await quitarServicio(u.id, String(id ?? ""))) };
}
export async function histMas(vehiculo: string, cursor: string) {
  if (!(await mismoOrigen())) return { ok: false as const };
  const u = await yo(); if (!u) return { ok: false as const };
  const r = await historial(u.id, String(vehiculo ?? ""), String(cursor ?? ""));
  return r ? { ok: true as const, ...r } : { ok: false as const };
}
export async function servMas(vehiculo: string, cursor: string) {
  if (!(await mismoOrigen())) return { ok: false as const };
  const u = await yo(); if (!u) return { ok: false as const };
  const r = await servicios(u.id, String(vehiculo ?? ""), String(cursor ?? ""));
  return r ? { ok: true as const, ...r } : { ok: false as const };
}

/* D-4 · Recordatorios del carro (la página del vehículo y los botones del aviso en la campana): todo con el user_id de la sesión (lib/recordatorios-veh.ts). */
export async function recCrear(vehiculo: string, p: PropioIn) {
  if (!(await mismoOrigen())) return { ok: false as const, msg: NO };
  const u = await yo(); if (!u) return { ok: false as const, msg: NO };
  const r = await crearPropio(u.id, String(vehiculo ?? ""), p && typeof p === "object" ? p : ({} as PropioIn));
  return r.ok ? { ok: true as const } : { ok: false as const, msg: r.msg };
}
export async function recHecho(id: string, ciclo: number, millas: number | null) {
  if (!(await mismoOrigen())) return { ok: false };
  const u = await yo();
  return { ok: !!u && (await yaLoHice(u.id, String(id ?? ""), Number(ciclo), millas == null ? null : Number(millas))) };
}
export async function recAplazar(id: string, ciclo: number) {
  if (!(await mismoOrigen())) return { ok: false };
  const u = await yo();
  return { ok: !!u && (await aplazar(u.id, String(id ?? ""), Number(ciclo))) };
}
export async function recApagar(id: string) {
  if (!(await mismoOrigen())) return { ok: false };
  const u = await yo();
  return { ok: !!u && (await apagar(u.id, String(id ?? ""))) };
}
export async function recReservar(id: string) {
  if (!(await mismoOrigen())) return { ok: false as const, href: null };
  const u = await yo(); if (!u) return { ok: false as const, href: null };
  const href = await reservar(u.id, String(id ?? ""));
  return href ? { ok: true as const, href } : { ok: false as const, href: null };
}
export async function recRecordarmelo(linea: string) {
  if (!(await mismoOrigen())) return { ok: false };
  const u = await yo();
  return { ok: !!u && (await recordarmelo(u.id, String(linea ?? ""))).ok };
}
