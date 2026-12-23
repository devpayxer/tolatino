"use server";
/* P-3 (plan docs/diseno/plan/productos-p3.md) · Mayoreo, del lado de quien compra: enviar, decidir si lo quiere con menos cajas, cancelar y los datos de su negocio.
   Mismo sitio y con sesión; el servidor decide todo (lib/mayoreo.ts). */
import { mismoOrigen, yo } from "@/lib/cuenta";
import { dineroAlCancelar } from "@/lib/devolucion-cancelar";
import { ENTORNO } from "@/lib/entorno";
import { cancelarMayoreo, crearPedidoMayoreo, decidirMenos, guardarComprador, quitarComprador, type MayoreoIn, type MayoreoOut } from "@/lib/mayoreo";
import type { Comprador } from "@/lib/mayoreo-comun";

type Bi = { es: string; en: string };
type R = { ok: true; mensaje?: Bi } | { ok: false; msg: Bi; entrar?: true };
const SIN = { ok: false as const, msg: { es: "Entra para seguir.", en: "Sign in to continue." }, entrar: true as const };

export async function mayoreoEnviar(p: MayoreoIn): Promise<MayoreoOut> {
  if (!(await mismoOrigen())) return SIN;
  const u = await yo();
  return u ? crearPedidoMayoreo(u.id, p, ENTORNO) : SIN;
}
export async function mayoreoDecidir(numero: string, si: boolean, visto: number): Promise<R> {
  if (!(await mismoOrigen())) return SIN;
  const u = await yo();
  if (!u) return SIN;
  const r = await decidirMenos(u.id, String(numero ?? ""), si === true, visto);
  if (!r.ok) return r;
  if (r.cobro === "rechazada") return { ok: false, msg: { es: "Tu banco no dejó cobrar la tarjeta: el pedido no quedó en pie. Puedes hacerlo otra vez con otra tarjeta.", en: "Your bank did not allow the charge: the order did not go through. You can place it again with another card." } };
  return { ok: true, ...(r.devolucion ? { mensaje: dineroAlCancelar(r.devolucion) } : {}) };
}
export async function mayoreoCancelar(numero: string): Promise<R> {
  if (!(await mismoOrigen())) return SIN;
  const u = await yo();
  if (!u) return SIN;
  const r = await cancelarMayoreo(u.id, String(numero ?? ""));
  return r.ok ? { ok: true, mensaje: dineroAlCancelar(r.devolucion) } : r;
}
export async function mayoreoQuitarMiNegocio(): Promise<R> {
  if (!(await mismoOrigen())) return SIN;
  const u = await yo();
  return u ? quitarComprador(u.id) : SIN;
}
export async function mayoreoMiNegocio(x: Partial<Comprador>): Promise<R & { campo?: string }> {
  if (!(await mismoOrigen())) return SIN;
  const u = await yo();
  return u ? guardarComprador(u.id, x) : SIN;
}
