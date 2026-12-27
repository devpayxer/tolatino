"use server";
/* F-3 (plan docs/diseno/plan/fogon-f3.md) · Las acciones del Fogón en el panel del negocio. Todas piden «Hoy y pedidos» (ord) y la base decide lo demás (lib/fogon-panel.ts deja su auditoría). */
import { mismoOrigen } from "@/lib/cuenta";
import type { LineaIn } from "@/lib/fogon";
import { avisarVenta, type AvisoIn } from "@/lib/fogon-avisar";
import { entregadoDespues } from "@/lib/fogon-cerrar";
import { crearPedidoAMano, quitarEnlace } from "@/lib/fogon-enlace";
import { cambiarVenta, cancelarVenta, cerrarVenta, guardarBorrador, publicarVenta, type VentaIn } from "@/lib/fogon-panel";
import { sumarHechas } from "@/lib/fogon-panel-lee";
import { accesoPanel } from "@/lib/panel";
import type { Res } from "./acciones";

const SIN_ACCESO: Res = { ok: false, mensaje: { es: "No tienes acceso a esta parte del panel.", en: "You don’t have access to this part of the dashboard." } };
const entrar = async (id: unknown) => ((await mismoOrigen()) && typeof id === "string" ? accesoPanel(id, "ord") : null);

export async function fogonGuardar(negocio: string, id: string | null, v: VentaIn): Promise<Res & { id?: string }> {
  const a = await entrar(negocio);
  if (!a) return SIN_ACCESO;
  const r = await guardarBorrador(a.negocio.id, a.yo.id, typeof id === "string" ? id : null, v);
  return r.ok ? { ok: true, id: r.id } : { ok: false, mensaje: r.msg };
}
export async function fogonPrender(negocio: string, id: string): Promise<Res & { enlace?: string }> {
  const a = await entrar(negocio);
  if (!a) return SIN_ACCESO;
  const r = await publicarVenta(a.negocio.id, a.yo.id, String(id ?? ""));
  return r.ok ? { ok: true, enlace: r.enlace } : { ok: false, mensaje: r.msg };
}
/* «Hechas» de un producto en un día: suma o corrige. */
export async function fogonHechas(negocio: string, producto: string, dia: string, mas: number): Promise<Res & { hechas?: number }> {
  const a = await entrar(negocio);
  if (!a) return SIN_ACCESO;
  const r = await sumarHechas(a.negocio.id, String(producto ?? ""), String(dia ?? ""), Number(mas));
  return r.ok ? { ok: true, hechas: r.hechas } : { ok: false, mensaje: r.msg };
}
/* Cancelar la venta entera: devuelve completo a todos. «faltan» son los pedidos que el barrido termina de cancelar. */
export async function fogonCancelar(negocio: string, venta: string, x: { motivo: string; texto?: string; mensaje?: string }): Promise<Res & { pedidos?: number; faltan?: number }> {
  const a = await entrar(negocio);
  if (!a) return SIN_ACCESO;
  // Devuelve dinero ya cobrado: además de «Hoy y pedidos», pide «Cobros», como todo lo que cancela con dinero.
  if (!(await accesoPanel(a.negocio.id, "pay"))) return { ok: false, mensaje: { es: "Cancelar una venta devuelve dinero: lo hace el dueño o quien tiene «Cobros».", en: "Cancelling a sale refunds money: the owner or someone with “Payments” does it." } };
  const r = await cancelarVenta(a.negocio.id, a.yo.id, String(venta ?? ""), { motivo: x?.motivo, texto: x?.texto, mensaje: x?.mensaje });
  return r.ok ? { ok: true, pedidos: r.pedidos, faltan: r.faltan } : { ok: false, mensaje: r.msg };
}
/* Uno que quedó sin marcar y su día ya pasó: «Se lo entregué», sin código. Decide qué pasa con el dinero: el mismo permiso que cerrarlo como no recogido (acciones-pedidos › pedidoNoRecogido) o devolverlo. */
export async function fogonEntregado(negocio: string, numero: string): Promise<Res> {
  const a = await entrar(negocio);
  if (!a) return SIN_ACCESO;
  if (!(await accesoPanel(a.negocio.id, "pay"))) return { ok: false, mensaje: { es: "Cerrar un pedido de un día que ya pasó decide qué pasa con el dinero: lo hace el dueño o quien tiene «Cobros».", en: "Closing an order from a past day decides what happens to the money: the owner or someone with “Payments” does it." } };
  const r = await entregadoDespues({ negocio: a.negocio.id, userId: a.yo.id }, String(numero ?? ""));
  return r.ok ? { ok: true } : { ok: false, mensaje: r.msg };
}
/* Una venta prendida: cuánto hay, qué se agotó, cerrar los pedidos antes de tiempo y volver a abrirlos. La base no deja bajar de lo pedido o apartado. */
export async function fogonCantidades(negocio: string, venta: string, x: { productos?: { id: string; hay?: number; off?: boolean }[]; grupos?: { id: string; hay: number }[] }): Promise<Res> {
  const a = await entrar(negocio);
  if (!a) return SIN_ACCESO;
  const r = await cambiarVenta(a.negocio.id, a.yo.id, String(venta ?? ""), { productos: x?.productos, grupos: x?.grupos }); // solo esto: lo demás de la venta no entra por aquí
  return r.ok ? { ok: true } : { ok: false, mensaje: r.msg };
}
export async function fogonAbierta(negocio: string, venta: string, abierta: boolean): Promise<Res> {
  const a = await entrar(negocio);
  if (!a) return SIN_ACCESO;
  const r = abierta === true ? await publicarVenta(a.negocio.id, a.yo.id, String(venta ?? "")) : await cerrarVenta(a.negocio.id, a.yo.id, String(venta ?? ""));
  return r.ok ? { ok: true } : { ok: false, mensaje: r.msg };
}
export async function fogonAvisar(negocio: string, x: AvisoIn): Promise<Res & { personas?: number }> {
  const a = await entrar(negocio);
  if (!a) return SIN_ACCESO;
  const r = await avisarVenta(a.negocio.id, a.yo.id, x);
  return r.ok ? { ok: true, personas: r.personas } : { ok: false, mensaje: r.msg };
}
/* Pedido a mano: el enlace se ve una sola vez, al crearlo. */
export async function fogonMano(negocio: string, x: { venta: string; hora: string; modo: "pickup" | "delivery"; lineas: LineaIn[]; horas: number; para?: string }): Promise<Res & { enlace?: string; vence?: string; total?: number | null; apartado?: string }> {
  const a = await entrar(negocio);
  if (!a) return SIN_ACCESO;
  const r = await crearPedidoAMano(a.negocio.id, a.yo.id, x);
  return r.ok ? { ok: true, enlace: r.enlace, vence: r.vence, total: r.total, apartado: r.apartado } : { ok: false, mensaje: r.msg };
}
export async function fogonQuitarEnlace(negocio: string, apartado: string): Promise<Res> {
  const a = await entrar(negocio);
  if (!a) return SIN_ACCESO;
  const r = await quitarEnlace(a.negocio.id, a.yo.id, String(apartado ?? ""));
  return r.ok ? { ok: true } : { ok: false, mensaje: r.msg };
}
