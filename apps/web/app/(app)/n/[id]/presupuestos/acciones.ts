"use server";
import { mismoOrigen, yo } from "@/lib/cuenta";
import { candidatosPq, candidatosPz, conNota, pedirPq, pedirPz, type CandPq, type PqIn, type PzIn } from "@/lib/solicitudes";
import { clienteLimpio } from "@/lib/cliente-limpio";
import { entradaLugar } from "@/lib/lugar-auto";

/* Pedir presupuesto a hasta 3. El servidor revisa los negocios (que tengan presupuesto y lleguen a tu casa) y las fotos. */
type Bi = { es: string; en: string };
const conSuNota = async (L: CandPq[]) => ((await clienteLimpio()) ? conNota(L) : L);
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
  return conSuNota(await (pieza ? candidatosPz(u?.id ?? null, negocio, svc, z) : candidatosPq(u?.id ?? null, negocio, svc, z)));
}

/* C-2b · Traslado de un vehículo (perfil 39, ask.pq «traslado»; modo «tr», número Q-). Entrada: dónde se recoge (origen) y a dónde se lleva (destino),
   cada uno como «dónde está tu carro» (EntradaLugar: { dir: id de una dirección guardada } o { street, zip, pin?, ref? }); la fecha deseada
   (AAAA-MM-DD, de hoy a 90 días); si enciende (enc) y si rueda (rueda); la nota (10-500, sin teléfonos ni direcciones); fotos (las que pida el perfil);
   las respuestas a las preguntas del servicio; los transportistas elegidos (hasta sol_pq_n, nunca más de 3) y la clave de doble toque. El vehículo es
   el de la persona (el perfil lo pide). Salida: { ok: true, numero: "Q-…" } | { ok: false, msg }. El servidor resuelve los dos lugares (el origen
   dentro de la zona del negocio de la ficha; el destino puede ser de otro estado: vale el centro de su código postal) y vuelve a calcular los candidatos. */
export type TrasladoIn = { negocio: string; svc: string; negocios: string[]; origen: unknown; destino: unknown; fecha: string; enc: boolean; rueda: boolean; nota: string;
  fotos?: string[]; resp?: string[]; clave: string };
export async function pedirTraslado(f: TrasladoIn): Promise<{ ok: true; numero: string } | { ok: false; msg: Bi }> {
  if (!(await mismoOrigen())) return { ok: false, msg: { es: "No se pudo. Recarga la página.", en: "Could not do it. Reload the page." } };
  const u = await yo();
  if (!u) return { ok: false, msg: { es: "Entra para seguir.", en: "Sign in to continue." } };
  return pedirPq(u.id, { negocio: f?.negocio, svc: f?.svc, negocios: f?.negocios, nota: f?.nota, fotos: Array.isArray(f?.fotos) ? f.fotos : [], clave: f?.clave, resp: f?.resp,
    origen: entradaLugar(f?.origen), destino: entradaLugar(f?.destino), fecha: typeof f?.fecha === "string" ? f.fecha : null,
    enc: typeof f?.enc === "boolean" ? f.enc : null, rueda: typeof f?.rueda === "boolean" ? f.rueda : null });
}
/* Los transportistas para ese origen (solo lectura): los que cubren el punto de recogida, con las millas desde él (CandPq.millas), el de la ficha
   primero. Sin origen o si no se ubica, []. El servidor vuelve a decidir al enviar con lo mismo. */
export async function transportistasPara(negocio: string, svc: string, origen: unknown): Promise<CandPq[] | null> {
  if (typeof negocio !== "string" || typeof svc !== "string") return null;
  if (!(await mismoOrigen())) return null;
  const u = await yo();
  return conSuNota(await candidatosPq(u?.id ?? null, negocio, svc, null, { origen: entradaLugar(origen) }));
}

/* C-2b · Flota (perfil 30, ask.pq «flota»). Entrada: flota = { n: 1-200, tipos: ["c" | "s" | "v" | "m" | "d"] (al menos 1), cada: "una" | "sem" | "mes" |
   "tri" | "sem6" } (FLOTA_* de lib/solicitudes-comun.ts, con sus etiquetas ES/EN), la nota, fotos, respuestas, los negocios elegidos y la clave. Sin
   vehículo personal. Salida: { ok: true, numero: "Q-…" } | { ok: false, msg }. */
export type FlotaIn = { negocio: string; svc: string; negocios: string[]; flota: { n: number; tipos: string[]; cada: string }; nota: string; fotos?: string[]; resp?: string[]; clave: string };
export async function pedirFlota(f: FlotaIn): Promise<{ ok: true; numero: string } | { ok: false; msg: Bi }> {
  if (!(await mismoOrigen())) return { ok: false, msg: { es: "No se pudo. Recarga la página.", en: "Could not do it. Reload the page." } };
  const u = await yo();
  if (!u) return { ok: false, msg: { es: "Entra para seguir.", en: "Sign in to continue." } };
  return pedirPq(u.id, { negocio: f?.negocio, svc: f?.svc, negocios: f?.negocios, nota: f?.nota, fotos: Array.isArray(f?.fotos) ? f.fotos : [], clave: f?.clave, resp: f?.resp, flota: f?.flota ?? null });
}
/* Los negocios que atienden TODAS las clases de esa flota (solo lectura; [] si la flota no es válida). */
export async function negociosFlota(negocio: string, svc: string, flota: unknown): Promise<CandPq[] | null> {
  if (typeof negocio !== "string" || typeof svc !== "string") return null;
  if (!(await mismoOrigen())) return null;
  const u = await yo();
  return conSuNota(await candidatosPq(u?.id ?? null, negocio, svc, null, { flota }));
}
