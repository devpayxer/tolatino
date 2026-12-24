"use server";
import { ipCliente, mismoOrigen, yo } from "@/lib/cuenta";
import { apartar, cuentaApartar, type ApartarIn, type CuentaApartar } from "@/lib/apartados";
import { ENTORNO } from "@/lib/entorno";
import { fechasEncargoTienda, type NoEncargar } from "@/lib/apartados-encargo";
import type { FechasEncargo } from "@/lib/pedir";

/* Mandar un apartado. El servidor revisa los artículos, las unidades, el día y la hora; apartar
   para pagar en la caja no cobra nada; pagado en línea o por envío, retiene. Siempre compara lo que la persona vio (f.visto): si es más, cambio. */
type Bi = { es: string; en: string };
export async function mandarApartado(f: ApartarIn): Promise<{ ok: true; numero: string } | (NoEncargar & { cambio?: true })> {
  if (!(await mismoOrigen())) return { ok: false, msg: { es: "No se pudo. Recarga la página.", en: "Could not do it. Reload the page." } };
  const u = await yo();
  if (!u) return { ok: false, msg: { es: "Entra para seguir.", en: "Sign in to continue." } };
  // La IP queda con el acuerdo del plan (layaway) que se acepta al enviar.
  return apartar(u.id, f, ENTORNO, await ipCliente());
}

/* P-1 · El desglose antes de pagar: artículos, impuesto, envío y total, con los precios de ahora (dir: a dónde se envía; al cambiarla se pide otra vez). */
export async function verCuenta(f: { negocio: string; lineas: { item: string; qty: number }[]; como: "tienda" | "pagado" | "envio" | "encargo"; dir?: string | null }): Promise<({ ok: true } & CuentaApartar) | { ok: false; msg: Bi }> {
  if (!(await mismoOrigen())) return { ok: false, msg: { es: "No se pudo. Recarga la página.", en: "Could not do it. Reload the page." } };
  return cuentaApartar((await yo())?.id ?? null, f);
}

/* P-2 · Los días y las horas en que se puede recoger este encargo, con lo que hace falta para decir hasta cuándo se cancela (lead días antes, a la misma hora).
   Sin cuenta también: no dice nada de nadie. Al enviar se decide otra vez, con el cupo bajo candado. */
export async function fechasApartado(negocio: string, lineas: { item: string; qty: number }[]): Promise<FechasEncargo> {
  if (!(await mismoOrigen())) return { ok: false, msg: { es: "Recarga la página.", en: "Reload the page." } };
  const L = Array.isArray(lineas) ? lineas : [];
  if (!L.length || L.length > 10) return { ok: false, msg: { es: "Revisa los artículos de tu encargo.", en: "Check the items in your special order." } };
  return fechasEncargoTienda(String(negocio ?? ""), L.map((l) => ({ item: String(l?.item ?? ""), q: Number(l?.qty) })));
}
