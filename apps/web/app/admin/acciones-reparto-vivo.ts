"use server";
/* 9w-12i4 · Super Admin › el detalle de un envío › «Cancelar» y «Volver a buscar» (plan §6.5, «Operación en vivo»). Cada acción comprueba la sesión y el permiso
   («Transacciones › aprobar») y le pasa a la función el motivo que recibió; la función vuelve a pedir el permiso, mira la ciudad del rol y lo suyo (su persona o
   un negocio suyo) y deja la auditoría. Aquí no hay dinero nuevo: cancelar suelta lo retenido por sinRepartidorDetalle y lo ya cobrado se devuelve con
   «Devolver al cliente» de cada cobro (repDevolver). */
import { revalidatePath } from "next/cache";
import { staff } from "@/lib/admin";
import { cancelarEnvioEquipo, volverABuscarEquipo } from "@/lib/reparto-admin-vivo";
import type { ResAdm } from "./acciones-colas";
import { idioma } from "@/lib/idioma";
import { dosIdiomas } from "@/lib/dos-idiomas";

const no = (mensaje: string): ResAdm => ({ ok: false, mensaje });
const listo = () => { revalidatePath("/admin/transacciones"); revalidatePath("/admin/repartidores"); };

/* Cancelar el envío entero (todos sus tramos en pie, antes de recoger), sin cobrarle nada a nadie. */
export async function envioCancelar(numero: string, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await staff();
  if (!s || !s.puede("tx", "aprobar")) return no(E2("Tu rol no cancela envíos.", "Your role does not cancel deliveries."));
  const r = await cancelarEnvioEquipo(s, String(numero ?? ""), String(motivo ?? ""));
  if (!r.ok) return no(es ? r.msg.es : r.msg.en);
  listo();
  const cobros = r.capturados ? E2(` Hay ${r.capturados === 1 ? "1 cobro ya capturado" : `${r.capturados} cobros ya capturados`}: se devuelven con «Devolver al cliente».`, ` ${r.capturados === 1 ? "1 charge was already captured" : `${r.capturados} charges were already captured`}: refund ${r.capturados === 1 ? "it" : "them"} with “Refund the customer”.`) : "";
  const suelto = r.quedan ? E2(" Lo retenido todavía no se soltó del todo: el sistema lo vuelve a intentar solo.", " The held money is not fully released yet: the system retries on its own.") : "";
  return { ok: true, mensaje: E2("Cancelado. No se cobró nada y lo retenido se suelta. Quedó en la auditoría.", "Canceled. Nothing was charged and held money is released. It’s in the audit log.") + cobros + suelto };
}

/* «Volver a buscar» un tramo que nadie tomó: otra vez «buscando», con su primera ronda. */
export async function tramoRebuscar(tramo: string, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await staff();
  if (!s || !s.puede("tx", "aprobar")) return no(E2("Tu rol no vuelve a buscar repartidor.", "Your role does not search for a driver again."));
  const r = await volverABuscarEquipo(s, String(tramo ?? ""), String(motivo ?? ""));
  if (!r.ok) return no(es ? r.msg.es : r.msg.en);
  listo();
  return { ok: true, mensaje: E2("Buscando otra vez. Quedó en la auditoría.", "Searching again. It’s in the audit log.") };
}
