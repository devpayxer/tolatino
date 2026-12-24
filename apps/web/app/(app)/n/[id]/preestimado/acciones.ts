"use server";
import { ipCliente, mismoOrigen, yo } from "@/lib/cuenta";
import { pedirPre, type PreIn } from "@/lib/solicitudes";
import { entradaLugar, zonaLugar, type ResZona } from "@/lib/lugar-auto";
import { db } from "@/lib/db";
import { dentroDelTope } from "@/lib/topes";

/* Pedir un pre-estimado con fotos. El servidor revisa todo (servicio, vehículo o casa, zona, fotos suyas). */
type Bi = { es: string; en: string };
export async function pedirPreEstimado(f: PreIn): Promise<{ ok: true; numero: string } | { ok: false; msg: Bi }> {
  if (!(await mismoOrigen())) return { ok: false, msg: { es: "No se pudo. Recarga la página.", en: "Could not do it. Reload the page." } };
  const u = await yo();
  if (!u) return { ok: false, msg: { es: "Entra para seguir.", en: "Sign in to continue." } };
  // Auto C1 · El lugar del carro (servicio a domicilio) entra con forma cerrada; el servidor lo resuelve y mira la zona.
  return pedirPre(u.id, { ...f, lugar: entradaLugar(f?.lugar) });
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
