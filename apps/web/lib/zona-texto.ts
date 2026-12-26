/* Lo que se dice cuando no se sabe si un negocio llega a una casa (la respuesta la da lib/zona-llega.ts). Los mismos textos en el servidor y en la pantalla, por eso
   sin «server-only». Nunca dicen «llega» ni «queda fuera»: eso solo se dice si se midió. */
type Bi = { es: string; en: string };
/** No se ubicó la casa, para lo que sale solo a varios (emergencia, hasta 3 presupuestos) o se cobra cada mes (plan): no se envía; se corrige la dirección. */
export const CASA_SIN_PUNTO: Bi = { es: "No pudimos ubicar tu casa. Revisa la dirección.", en: "We could not locate your home. Check the address." };
/** El negocio que la persona escogió: una dirección buena que el mapa no encuentra no la deja sin salida. Se le pide, y lo confirma él. */
export const loConfirma = (negocio: string, z: "sin_punto_negocio" | "sin_punto_destino"): Bi => z === "sin_punto_destino"
  ? { es: `No pudimos ubicar tu casa. Revisa la dirección; si está bien, ${negocio} te confirma si llega`, en: `We could not locate your home. Check the address; if it is right, ${negocio} will confirm if they reach you` }
  : { es: `${negocio} te confirma si llega a tu casa`, en: `${negocio} will confirm if they reach your home` };
/** Un plan nace confirmado y se cobra cada mes: sin saber si llega, no empieza. */
export const planSinPunto = (negocio: string): Bi => ({ es: `${negocio} todavía no puso su ubicación y no sabemos si llega a tu casa. El plan se puede empezar cuando la ponga.`, en: `${negocio} has not set its location yet and we do not know if they reach your home. The plan can start once they set it.` });
