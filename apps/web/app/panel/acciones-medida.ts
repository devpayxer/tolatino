"use server";
/* C-7c · Las acciones del pastel a la medida en el panel del negocio. Los pedidos de precio piden «Hoy y pedidos» (ord); lo que se ofrece, el menú (cat). La base repite lo que importa (1431). */
import { mismoOrigen } from "@/lib/cuenta";
import { guardarPastel, noPuedo, ponerPrecio, preguntar, quitarPastel, type PastelIn } from "@/lib/medida-panel";
import { accesoPanel } from "@/lib/panel";
import type { Res } from "./acciones";

const SIN_ACCESO: Res = { ok: false, mensaje: { es: "No tienes acceso a esta parte del panel.", en: "You don’t have access to this part of the dashboard." } };
const entrar = async (id: unknown) => ((await mismoOrigen()) && typeof id === "string" ? accesoPanel(id, "ord") : null), menu = async (id: unknown) => ((await mismoOrigen()) && typeof id === "string" ? accesoPanel(id, "cat") : null);

export async function medidaPrecio(negocio: string, id: string, x: { version: number; cents: number; incluye?: string }): Promise<Res> {
  const a = await entrar(negocio);
  if (!a) return SIN_ACCESO;
  const r = await ponerPrecio(a.negocio.id, a.yo.id, String(id ?? ""), { version: Number(x?.version), cents: Number(x?.cents), incluye: x?.incluye });
  return r.ok ? { ok: true } : { ok: false, mensaje: r.msg };
}
export async function medidaNoPuedo(negocio: string, id: string, x: { version: number; motivo: string; mensaje?: string }): Promise<Res> {
  const a = await entrar(negocio);
  if (!a) return SIN_ACCESO;
  const r = await noPuedo(a.negocio.id, String(id ?? ""), { version: Number(x?.version), motivo: String(x?.motivo ?? ""), mensaje: x?.mensaje });
  return r.ok ? { ok: true } : { ok: false, mensaje: r.msg };
}
/* Escribirle: además de «Hoy y pedidos», «Mensajes», como cualquier conversación. */
export async function medidaPreguntar(negocio: string, id: string): Promise<Res & { hilo?: string }> {
  const a = await entrar(negocio);
  if (!a || !(await accesoPanel(a.negocio.id, "msg"))) return SIN_ACCESO;
  const r = await preguntar(a.negocio.id, String(id ?? ""));
  return r.ok ? { ok: true, hilo: r.hilo } : { ok: false, mensaje: r.msg };
}
export async function medidaGuardar(negocio: string, id: string | null, x: PastelIn): Promise<Res & { id?: string }> {
  const a = await menu(negocio);
  if (!a) return SIN_ACCESO;
  const r = await guardarPastel(a.negocio.id, a.yo.id, typeof id === "string" ? id : null, x);
  return r.ok ? { ok: true, id: r.id } : { ok: false, mensaje: r.msg };
}
export async function medidaQuitar(negocio: string, id: string): Promise<Res> {
  const a = await menu(negocio);
  if (!a) return SIN_ACCESO;
  const r = await quitarPastel(a.negocio.id, a.yo.id, String(id ?? ""));
  return r.ok ? { ok: true } : { ok: false, mensaje: r.msg };
}
