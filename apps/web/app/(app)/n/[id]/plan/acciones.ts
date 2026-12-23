"use server";
import { mismoOrigen, yo } from "@/lib/cuenta";
import { empezarPlan, type PlanIn } from "@/lib/planes";
import type { Montos } from "@/lib/monto-visto";
import { ENTORNO } from "@/lib/entorno";

/* Empezar un plan recurrente. El servidor revisa el plan, la fecha, la casa, la zona y la tarjeta; hoy no se cobra nada. */
type Bi = { es: string; en: string };
export async function empezarElPlan(f: PlanIn): Promise<{ ok: true; numero: string; bajo?: number } | { ok: false; msg: Bi; tarjeta?: boolean; vigente?: Montos }> {
  if (!(await mismoOrigen())) return { ok: false, msg: { es: "No se pudo. Recarga la página.", en: "Could not do it. Reload the page." } };
  const u = await yo();
  if (!u) return { ok: false, msg: { es: "Entra para seguir.", en: "Sign in to continue." } };
  return empezarPlan(u.id, f, ENTORNO);
}
