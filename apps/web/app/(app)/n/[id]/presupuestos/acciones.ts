"use server";
import { mismoOrigen, yo } from "@/lib/cuenta";
import { candidatosPq, candidatosPz, pedirPq, pedirPz, type CandPq, type PqIn, type PzIn } from "@/lib/solicitudes";

/* Pedir presupuesto a hasta 3. El servidor revisa los negocios (que tengan presupuesto y lleguen a tu casa) y las fotos. */
type Bi = { es: string; en: string };
export async function pedirPresupuestos(f: PqIn): Promise<{ ok: true; numero: string } | { ok: false; msg: Bi }> {
  if (!(await mismoOrigen())) return { ok: false, msg: { es: "No se pudo. Recarga la página.", en: "Could not do it. Reload the page." } };
  const u = await yo();
  if (!u) return { ok: false, msg: { es: "Entra para seguir.", en: "Sign in to continue." } };
  return pedirPq(u.id, f);
}

/* C-2a · Preguntar por una pieza a hasta 3 negocios de piezas. El servidor revisa los negocios, la pieza, el VIN, las fotos, los topes y el interruptor. */
export async function preguntarPieza(f: PzIn): Promise<{ ok: true; numero: string } | { ok: false; msg: Bi }> {
  if (!(await mismoOrigen())) return { ok: false, msg: { es: "No se pudo. Recarga la página.", en: "Could not do it. Reload the page." } };
  const u = await yo();
  if (!u) return { ok: false, msg: { es: "Entra para seguir.", en: "Sign in to continue." } };
  return pedirPz(u.id, f);
}

/* C-2a · Sin vehículo guardado, la persona elige el tamaño de su carro en la hoja: la lista de negocios se vuelve a pedir con ese tamaño (los que no lo
   atienden salen de la lista). Solo lectura; el servidor vuelve a decidir al enviar. */
export async function negociosPorTamano(negocio: string, svc: string, z: number, pieza: boolean): Promise<CandPq[] | null> {
  if (typeof negocio !== "string" || typeof svc !== "string" || ![0, 1, 2].includes(z)) return null;
  if (!(await mismoOrigen())) return null;
  const u = await yo();
  return pieza ? candidatosPz(u?.id ?? null, negocio, svc, z) : candidatosPq(u?.id ?? null, negocio, svc, z);
}
