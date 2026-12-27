"use server";
/* F-3 (plan docs/diseno/plan/fogon-f3.md) · El Fogón desde el Super Admin: cancelar una venta con motivo (Negocios 360° › Lo que vende) y decir quién le paga el impuesto al estado (Planes › Impuestos).
   Permisos, ciudad, «nada tuyo» y auditoría, en lib/fogon-equipo.ts. */
import { revalidatePath } from "next/cache";
import { staff } from "@/lib/admin";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { cancelarVentaEquipo, ponerImpuestoQuien } from "@/lib/fogon-equipo";
import { idioma } from "@/lib/idioma";
import type { ResAdm } from "./acciones-colas";

export async function ventaCancelar(negocio: string, venta: string, motivo: string, texto: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b), s = await staff();
  if (!s) return { ok: false, mensaje: E2("Entra otra vez.", "Sign in again.") };
  const r = await cancelarVentaEquipo(s, { venta: String(venta), motivo, texto: motivo === "otro" ? texto : undefined });
  if (!r.ok) return { ok: false, mensaje: E2(r.msg.es, r.msg.en) };
  revalidatePath(`/admin/negocios/${negocio}`);
  return { ok: true, mensaje: !r.pedidos ? E2("Venta cancelada. No tenía pedidos en pie.", "Sale cancelled. It had no live orders.")
    : r.faltan ? E2(`Venta cancelada. ${r.pedidos - r.faltan} de ${r.pedidos} pedidos ya se devolvieron; los demás se devuelven solos en unos minutos.`, `Sale cancelled. ${r.pedidos - r.faltan} of ${r.pedidos} orders are refunded; the rest refund on their own in a few minutes.`)
      : r.pedidos === 1 ? E2("Venta cancelada. Se devolvió 1 pedido completo.", "Sale cancelled. 1 order was refunded in full.") : E2(`Venta cancelada. Se devolvieron ${r.pedidos} pedidos completos.`, `Sale cancelled. ${r.pedidos} orders were refunded in full.`) };
}

export async function impuestoQuienCambiar(estado: string, quien: string, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b), s = await staff();
  if (!s) return { ok: false, mensaje: E2("Entra otra vez.", "Sign in again.") };
  const r = await ponerImpuestoQuien(s, { estado: String(estado), quien: String(quien), motivo });
  if (!r.ok) return { ok: false, mensaje: E2(r.msg.es, r.msg.en) };
  revalidatePath("/admin/planes");
  return { ok: true, mensaje: E2("Guardado. Vale para lo que se venda desde ahora.", "Saved. It applies to sales from now on.") };
}
