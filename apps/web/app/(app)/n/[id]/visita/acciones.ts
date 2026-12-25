"use server";
/* El Booking de un taller o un servicio del hogar: las horas o franjas libres (las decide el servidor) y enviar. Ver las
   horas no pide cuenta; enviar sí, y el servidor vuelve a revisar todo (vehículo o casa, opciones, hora, depósito). */
import { ipCliente, mismoOrigen, yo } from "@/lib/cuenta";
import { avisarCitaNueva } from "@/lib/citas";
import { visitaDeCot, type DeCot } from "@/lib/solicitudes";
import { enviarVisita, esTraslado, horasVisita, type PedidoVisita, type VisitaIn } from "@/lib/visitas";
import { avisarCambioPedido } from "@/lib/citas-flujo";
import { cambiarVisita, horasCambio, type HorasCambio, type ResCambio } from "@/lib/visitas-cambio";
import { enviarGarantia, horasGarantia, type GarantiaIn, type HorasGarantia } from "@/lib/visita-garantia";
import { ENTORNO } from "@/lib/entorno";
import { entradaLugar, zonaLugar, type ResZona } from "@/lib/lugar-auto";
import { db } from "@/lib/db";
import { dentroDelTope } from "@/lib/topes";

// pre (C-2b): la reserva trae un pre-estimado o presupuesto (P- o Q-): un servicio con «precio según la medida» solo muestra horas así
// (el envío lo confirma con usarPre, del mismo servicio).
// solo lectura
export async function horasDeVisita(negocio: string, q: PedidoVisita, i: number, tam: string | null, pre?: string | null) {
  const conPre = typeof pre === "string" && /^[PQ]-\d{1,12}$/.test(pre);
  // C-2b · Con un traslado suyo (pre de modo «tr»), las horas son franjas de 2 h para recoger el carro.
  const u = conPre ? (await yo())?.id ?? null : null, tr = conPre ? await esTraslado(db(), u, pre) : false;
  const d = await visitaDeCot(db(), u, pre, String(negocio ?? ""), String(q?.svc ?? ""));
  return horasVisita(String(negocio ?? ""), q, Number(i), typeof tam === "string" && /^[csvmd]$/.test(tam) ? tam : null, conPre, tr, d?.visita ?? null, d?.cot ?? null);
}
/* H-2 · La hoja del servicio abierta con un presupuesto de Hogar suyo: lo que cuesta esa visita, o lo cotizado por el trabajo (null = el precio del servicio). */
// solo lectura
export async function visitaDelPresupuesto(negocio: string, svc: string, pre: string): Promise<DeCot | null> {
  return visitaDeCot(db(), (await yo())?.id ?? null, pre, String(negocio ?? ""), String(svc ?? ""));
}
export async function pedirVisita(negocio: string, f: VisitaIn) {
  if (!(await mismoOrigen())) return { ok: false as const, msg: { es: "No se pudo. Recarga la página.", en: "Could not do it. Reload the page." } };
  const u = await yo();
  if (!u) return { ok: false as const, msg: { es: "Entra para enviar.", en: "Sign in to send." }, entrar: true as const };
  // Auto C1 · El lugar del carro (servicio a domicilio) entra con forma cerrada; el servidor lo resuelve y mira la zona.
  const r = await enviarVisita(u.id, String(negocio ?? ""), { ...f, lugar: entradaLugar(f?.lugar) }, ENTORNO);
  if (r.ok) await avisarCitaNueva(r.numero, u.first_name ?? "").catch(() => undefined);
  return r;
}

/* Al ELEGIR el lugar del carro (antes de pagar): ¿queda en la zona de este negocio? Solo lectura; no devuelve el punto ni la dirección. Pide sesión
   (solo así se leen las direcciones guardadas de esa persona) y el envío lo vuelve a mirar igual. */
export async function zonaCarro(negocio: string, lugar: unknown): Promise<ResZona> {
  if (!(await mismoOrigen())) return { ok: false, msg: { es: "No se pudo. Recarga la página.", en: "Could not do it. Reload the page." }, fuera: false };
  const u = await yo();
  if (!u) return { ok: false, msg: { es: "Entra para seguir.", en: "Sign in to continue." }, fuera: false };
  if (typeof negocio !== "string" || !negocio || negocio.length > 64) return { ok: false, msg: { es: "Ese negocio no existe.", en: "That business does not exist." }, fuera: false };
  // Seguridad · S-36 · Tope por persona y por conexión, antes de mirar la zona.
  if (!(await dentroDelTope("zona_usuario", u.id, 30, 600)) || !(await dentroDelTope("zona_ip", (await ipCliente()) ?? "sin-ip", 120, 600)))
    return { ok: false, msg: { es: "Probaste muchos lugares seguidos. Espera unos minutos.", en: "You tried many places in a row. Wait a few minutes." }, fuera: false };
  return zonaLugar(db(), u.id, entradaLugar(lugar), negocio);
}

/* 22 dic · Cambiar la hora de una cita ya hecha (?cambiar=C-…): las horas libres para ESA cita y pedir el cambio. Las dos con la sesión: solo la cita propia (lib/visitas-cambio.ts). */
// solo lectura
export async function horasDeCambio(negocio: string, numero: string, i: number): Promise<HorasCambio | null> {
  const u = await yo();
  return u ? horasCambio(u.id, String(negocio ?? ""), String(numero ?? ""), Number(i)) : null;
}
export async function pedirCambio(negocio: string, numero: string, i: number, m: number): Promise<ResCambio & { entrar?: true }> {
  if (!(await mismoOrigen())) return { ok: false, msg: { es: "No se pudo. Recarga la página.", en: "Could not do it. Reload the page." } };
  const u = await yo();
  if (!u) return { ok: false, msg: { es: "Entra para seguir.", en: "Sign in to continue." }, entrar: true };
  const r = await cambiarVisita(u.id, String(negocio ?? ""), String(numero ?? ""), { i: Number(i), m: Number(m) });
  if (r.ok && r.cambio) await avisarCambioPedido(r.numero).catch(() => undefined);
  return r;
}

/* 24 dic · La visita «que vuelva sin cargo» (?warr=H-…): las horas para ESA visita y reservarla. Las dos con la sesión: solo la garantía propia, y solo lo que cubre (lib/visita-garantia.ts). */
// solo lectura
export async function horasDeGarantia(num: string, i: number): Promise<HorasGarantia | null> {
  const u = await yo();
  return u ? horasGarantia(u.id, String(num ?? ""), Number(i)) : null;
}
export async function pedirGarantia(negocio: string, f: GarantiaIn) {
  if (!(await mismoOrigen())) return { ok: false as const, msg: { es: "No se pudo. Recarga la página.", en: "Could not do it. Reload the page." } };
  const u = await yo();
  if (!u) return { ok: false as const, msg: { es: "Entra para enviar.", en: "Sign in to send." }, entrar: true as const };
  const r = await enviarGarantia(u.id, String(negocio ?? ""), { warr: String(f?.warr ?? ""), i: Number(f?.i), m: Number(f?.m), clave: String(f?.clave ?? ""), nota: f?.nota, sms: f?.sms, acceso: f?.acceso, accesoNota: f?.accesoNota, landlord: f?.landlord === true }, ENTORNO);
  if (r.ok) await avisarCitaNueva(r.numero, u.first_name ?? "").catch(() => undefined);
  return r;
}
