"use server";
/* TR-1 · Super Admin: el equipo cancela o cierra un viaje confirmado. La puerta y el dinero los decide lib/admin-viajes.ts › viajeEquipo. */
import { revalidatePath } from "next/cache";
import { staff } from "@/lib/admin";
import { viajeEquipo } from "@/lib/admin-viajes";
import { textoPanelCancelar } from "@/lib/devolucion-cancelar";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { idioma } from "@/lib/idioma";
import type { ResAdm } from "./acciones-colas";

export async function viajeEquipoAccion(numero: string, que: "cancelar" | "cerrar", motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await staff();
  if (!s || !s.puede("tx", "aprobar")) return { ok: false, mensaje: E2("Tu rol no cancela ni cierra viajes.", "Your role does not cancel or close trips.") };
  const r = await viajeEquipo(s, { numero: String(numero ?? ""), que, motivo });
  if (!r.ok) return { ok: false, mensaje: E2(r.msg.es, r.msg.en) };
  revalidatePath("/admin/transacciones");
  if (que === "cerrar") return { ok: true, mensaje: E2("Viaje terminado. Quedó en la auditoría.", "Trip finished. It's in the audit log.") };
  const d = textoPanelCancelar(r.devolucion);
  return { ok: true, mensaje: E2(`Viaje cancelado. ${d.es} Quedó en la auditoría.`, `Trip cancelled. ${d.en} It's in the audit log.`) };
}
