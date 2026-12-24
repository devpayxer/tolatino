"use server";
import { mismoOrigen, yo } from "@/lib/cuenta";
import { apartadoCliente } from "@/lib/apartados";
import { pagarCuota, type CuotaVista } from "@/lib/layaway";
import type { DevCancelar, SoltadaVista } from "@/lib/devolucion-cancelar";

/* La persona sobre su apartado: cancelar, quitar lo que falta y seguir con lo demás, o aceptar la otra talla que le ofrecen.
   visto (S-62): al cancelar un plan, el cargo que la pantalla dijo, en centavos (0 = gratis); cambio: ahora cuesta más y no se canceló. */
type Bi = { es: string; en: string };
export async function apartadoAccion(numero: string, que: "cancelar" | "quitar" | "otraTalla", visto?: number): Promise<{ ok: true; soltada?: SoltadaVista; devolucion?: DevCancelar } | { ok: false; msg: Bi; cambio?: true }> {
  if (!(await mismoOrigen())) return { ok: false, msg: { es: "No se pudo. Recarga la página.", en: "Could not do it. Reload the page." } };
  const u = await yo();
  if (!u) return { ok: false, msg: { es: "Entra para seguir.", en: "Sign in to continue." } };
  if (que !== "cancelar" && que !== "quitar" && que !== "otraTalla") return { ok: false, msg: { es: "Esa acción no existe.", en: "That action does not exist." } };
  const r = await apartadoCliente(u.id, String(numero ?? ""), que === "cancelar" ? { que, visto } : { que });
  if (!r.ok && r.cambio) return { ok: false, msg: r.msg, cambio: true };
  // 9v (sexta tanda) · soltada (26 nov: antes retenida): la retención que la pasarela no soltó todavía o que Stripe ya había cobrado al cancelar (cobros › soltarRetencion); la pantalla lo dice.
  // P-2 · devolucion: al cancelar un encargo, lo que pasó con el dinero (soltado, devuelto o en camino).
  if (r.ok && r.devolucion) return { ok: true, devolucion: r.devolucion, ...(r.soltada ? { soltada: r.soltada } : {}) };
  return r.ok ? (r.soltada ? { ok: true, soltada: r.soltada } : { ok: true }) : { ok: false, msg: r.msg };
}

/* Layaway: pagar la cuota que la pantalla enseña (visto: su número y su monto) con la tarjeta elegida (la persona está en la app; se cobra en el acto). ya: esa
   cuota ya estaba pagada; cambio: no era ese monto. En los dos no se cobró nada. */
export async function pagarPlan(numero: string, pm: string, visto: CuotaVista | null): Promise<{ ok: true; monto: number; listo: boolean; bajo?: true; ya?: true } | { ok: false; msg: Bi; ya?: true; cambio?: true }> {
  if (!(await mismoOrigen())) return { ok: false, msg: { es: "No se pudo. Recarga la página.", en: "Could not do it. Reload the page." } };
  const u = await yo();
  if (!u) return { ok: false, msg: { es: "Entra para seguir.", en: "Sign in to continue." } };
  return pagarCuota(u.id, String(numero ?? ""), String(pm ?? ""), visto && typeof visto === "object" ? visto : null);
}
