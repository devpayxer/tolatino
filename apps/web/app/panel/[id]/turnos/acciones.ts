"use server";
/* Ig-6 · Las acciones del panel de turnos: mismo sitio, miembro activo, y la base vuelve a comprobar el permiso de la lista en cada una (1026). */
import { mismoOrigen } from "@/lib/cuenta";
import { accesoPanel } from "@/lib/panel";
import { apuntarEnPuerta, darLista, listaDeHoy, marcarLlego, ponerCupos, ponerDia } from "@/lib/turnos";
import { msgTurno, type TurnoDeHoy } from "@/lib/turnos-comun";

type Bi = { es: string; en: string };
type R = { ok: true } | { ok: false; msg: Bi };
const SIN: Bi = { es: "No tienes permiso para ver la lista.", en: "You do not have permission to see the list." };
const entra = async (negocio: string, parte?: string) => ((await mismoOrigen()) && typeof negocio === "string" ? accesoPanel(negocio, parte) : null);
const di = (r: string): R => (r === "ok" ? { ok: true } : { ok: false, msg: msgTurno(r) });

export async function turnosLista(negocio: string, que: "lista" | "imprimir"): Promise<{ ok: true; lista: TurnoDeHoy[] } | { ok: false; msg: Bi }> {
  const a = await entra(negocio), L = a ? await listaDeHoy(a.negocio.id, a.yo.id, que === "imprimir" ? "imprimir" : "lista") : null;
  return L ? { ok: true, lista: L } : { ok: false, msg: SIN };
}
export async function turnosLlego(negocio: string, turno: string): Promise<R> {
  const a = await entra(negocio);
  return a ? di(await marcarLlego(a.negocio.id, a.yo.id, String(turno ?? ""))) : { ok: false, msg: SIN };
}
export async function turnosApuntar(negocio: string, x: { min: number; apodo: string; cuantos: number }): Promise<R> {
  const a = await entra(negocio);
  return a && x && typeof x === "object" ? di(await apuntarEnPuerta(a.negocio.id, a.yo.id, x)) : { ok: false, msg: SIN };
}
export async function turnosDia(negocio: string, ymd: string, estado: "cerrado" | "acabo" | "abierto"): Promise<{ ok: true; avisados: number; sinCuenta: number } | { ok: false; msg: Bi }> {
  const a = await entra(negocio), r = a ? await ponerDia(a.negocio.id, a.yo.id, String(ymd ?? ""), estado) : null;
  return r ? { ok: true, ...r } : { ok: false, msg: msgTurno("no") };
}
export async function turnosPermiso(negocio: string, fila: string, on: boolean): Promise<R> {
  const a = await entra(negocio);
  return a?.kind === "owner" && (await darLista(a.negocio.id, a.yo.id, String(fila ?? ""), on === true)) ? { ok: true } : { ok: false, msg: msgTurno("no") };
}
export async function turnosCupos(negocio: string, x: { id: string; cada: number; por: number; on: boolean }): Promise<R> {
  const a = await entra(negocio, "cat");
  return a && x && typeof x === "object" && (await ponerCupos(a.negocio.id, a.yo.id, x)) ? { ok: true } : { ok: false, msg: msgTurno("no") };
}
