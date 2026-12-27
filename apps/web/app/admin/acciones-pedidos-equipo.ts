"use server";
/* A-1 · Super Admin: el equipo cancela un pedido ya aceptado (Comida o Mercados) que no ha salido. La puerta y el dinero los decide lib/pedido-cancelar.ts ›
   cancelarAceptadoEquipo: el permiso tx:aprobar, la ciudad del rol, nunca lo suyo ni lo de su negocio, el motivo y la auditoría. */
import { revalidatePath } from "next/cache";
import { staff } from "@/lib/admin";
import { textoPanelCancelar } from "@/lib/devolucion-cancelar";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { idioma } from "@/lib/idioma";
import { soltarApartadoEquipo } from "@/lib/apartado-soltar";
import { cerrarPedidoEquipo } from "@/lib/fogon-cerrar";
import { cancelarAceptadoEquipo } from "@/lib/pedido-cancelar";
import type { ResAdm } from "./acciones-colas";

export async function pedidoCancelarEquipo(numero: string, motivo: string, texto: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await staff();
  if (!s || !s.puede("tx", "aprobar")) return { ok: false, mensaje: E2("Tu rol no cancela pedidos aceptados.", "Your role does not cancel accepted orders.") };
  // TIE-0 · S4 · Un apartado confirmado (A-…) lo suelta su propio motor: mismo permiso, su ciudad y nunca lo suyo.
  if (/^A-/.test(String(numero ?? ""))) {
    const a = await soltarApartadoEquipo(s, { numero: String(numero), motivo, texto });
    if (!a.ok) return { ok: false, mensaje: E2(a.msg.es, a.msg.en) };
    revalidatePath("/admin/transacciones");
    return { ok: true, mensaje: E2(`Apartado cancelado. ${a.dinero.es} Quedó en la auditoría.`, `Hold cancelled. ${a.dinero.en} It's in the audit log.`) };
  }
  const r = await cancelarAceptadoEquipo(s, { numero: String(numero ?? ""), motivo, texto });
  if (!r.ok) return { ok: false, mensaje: E2(r.msg.es, r.msg.en) };
  revalidatePath("/admin/transacciones");
  const d = textoPanelCancelar(r.devolucion);
  return { ok: true, mensaje: E2(`Pedido cancelado. ${d.es} Quedó en la auditoría.`, `Order cancelled. ${d.en} It's in the audit log.`) };
}

/* Fogón · Cierra uno que el negocio dejó sin marcar y su día ya pasó: entregado o no recogido, sin devolver. La puerta, el motivo y la auditoría: lib/fogon-cerrar.ts › cerrarPedidoEquipo. */
export async function pedidoCerrarEquipo(numero: string, que: string, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await staff();
  if (!s || !s.puede("tx", "aprobar")) return { ok: false, mensaje: E2("Tu rol no cierra pedidos cobrados.", "Your role does not close paid orders.") };
  const r = await cerrarPedidoEquipo(s, { numero, que, motivo });
  if (!r.ok) return { ok: false, mensaje: E2(r.msg.es, r.msg.en) };
  revalidatePath("/admin/transacciones");
  return { ok: true, mensaje: E2("Pedido cerrado, sin devolver. El cliente y el negocio ya lo saben. Quedó en la auditoría.", "Order closed, no refund. The customer and the business already know. It's in the audit log.") };
}
