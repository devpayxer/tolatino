"use server";
/* C-9 · Las acciones de «Tus paradas» en el panel del negocio (T11): todas piden «Hoy y pedidos». El motor y la base repiten lo que importa. */
import { mismoOrigen } from "@/lib/cuenta";
import { accesoPanel } from "@/lib/panel";
import { cancelarParada, dejarDeRepetir, estoyAqui, meVoy, moverParada, publicarParada, voyTarde, type NuevaParada } from "@/lib/camion-panel";
import type { Res } from "./acciones";

const SIN_ACCESO: Res = { ok: false, mensaje: { es: "No tienes acceso a esta parte del panel.", en: "You don’t have access to this part of the dashboard." } };
const entrar = async (id: unknown) => ((await mismoOrigen()) && typeof id === "string" ? accesoPanel(id, "ord") : null);
const res = (r: { ok: true } | { ok: false; msg: { es: string; en: string } }): Res => (r.ok ? { ok: true } : { ok: false, mensaje: r.msg });
const QUE = { aqui: estoyAqui, tarde: voyTarde, repetir: dejarDeRepetir } as const;

export async function camionPublicar(negocio: string, x: NuevaParada): Promise<Res> {
  const a = await entrar(negocio);
  return a ? res(await publicarParada(a.negocio.id, a.yo.id, x && typeof x === "object" ? x : ({} as NuevaParada))) : SIN_ACCESO;
}
export async function camionMarcar(negocio: string, parada: string, que: keyof typeof QUE): Promise<Res> {
  const a = await entrar(negocio);
  if (!a || typeof que !== "string" || !Object.hasOwn(QUE, que)) return SIN_ACCESO;
  return res(await QUE[que](a.negocio.id, String(parada ?? "")));
}
/* T12 · «Me voy». vio: a cuántos dijo la pantalla que se les devuelve. */
export async function camionIrse(negocio: string, parada: string, vio: number): Promise<Res> {
  const a = await entrar(negocio);
  return a ? res(await meVoy(a.negocio.id, String(parada ?? ""), vio, !!(await accesoPanel(a.negocio.id, "pay")))) : SIN_ACCESO;
}
export async function camionMover(negocio: string, parada: string, x: { lugar: string; lat: number; lng: number }): Promise<Res & { preguntados?: number }> {
  const a = await entrar(negocio);
  if (!a) return SIN_ACCESO;
  const r = await moverParada(a.negocio.id, String(parada ?? ""), { lugar: x?.lugar, lat: x?.lat, lng: x?.lng });
  return r.ok ? { ok: true, preguntados: r.preguntados } : res(r);
}
export async function camionCancelar(negocio: string, parada: string, motivo: string): Promise<Res> {
  const a = await entrar(negocio);
  return a ? res(await cancelarParada(a.negocio.id, String(parada ?? ""), motivo, !!(await accesoPanel(a.negocio.id, "pay")))) : SIN_ACCESO;
}
