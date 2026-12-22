"use server";
import { ipCliente, mismoOrigen, yo } from "@/lib/cuenta";
import { apartar, cuentaApartar, type ApartarIn, type CuentaApartar } from "@/lib/apartados";
import { ENTORNO } from "@/lib/entorno";

/* Mandar un apartado. El servidor revisa los artículos, las unidades, el día y la hora; apartar
   para pagar en la caja no cobra nada; pagado en línea o por envío, retiene el total que vio (f.visto). */
type Bi = { es: string; en: string };
export async function mandarApartado(f: ApartarIn): Promise<{ ok: true; numero: string } | { ok: false; msg: Bi }> {
  if (!(await mismoOrigen())) return { ok: false, msg: { es: "No se pudo. Recarga la página.", en: "Could not do it. Reload the page." } };
  const u = await yo();
  if (!u) return { ok: false, msg: { es: "Entra para seguir.", en: "Sign in to continue." } };
  // La IP queda con el acuerdo del plan (layaway) que se acepta al enviar.
  return apartar(u.id, f, ENTORNO, await ipCliente());
}

/* P-1 · El desglose antes de pagar: artículos, impuesto, envío y total, con los precios de ahora (dir: a dónde se envía; al cambiarla se pide otra vez). */
export async function verCuenta(f: { negocio: string; lineas: { item: string; qty: number }[]; como: "tienda" | "pagado" | "envio"; dir?: string | null }): Promise<({ ok: true } & CuentaApartar) | { ok: false; msg: Bi }> {
  if (!(await mismoOrigen())) return { ok: false, msg: { es: "No se pudo. Recarga la página.", en: "Could not do it. Reload the page." } };
  return cuentaApartar((await yo())?.id ?? null, f);
}
