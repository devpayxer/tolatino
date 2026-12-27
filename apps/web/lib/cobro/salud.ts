/* Formas de cobro de Doctores. DO-2 (S-3) · «desde», «cotiza» (se dice en la consulta) y «pack» (paquete de sesiones) son lo que la ficha dice: en Salud la app no cobra ni
   retiene nada. Por hora, a domicilio y por mes llegan con su flujo (DO-5 y DO-6): sin dirección ni renta no se podrían cumplir. */
import type { CobroCat } from "./tipo";
export const SALUD = {
  cat: "NEG-SALUD",
  motor: "apps/web/lib/servicios.ts#limpiarSP",
  kinds: ["cons", "tele", "walk", "free", "proc", "desde", "cotiza", "pack"],
  etiquetas: {
    cons: { es: "Consulta", en: "Consultation" },
    tele: { es: "Por video", en: "By video" },
    walk: { es: "Sin cita", en: "Walk-in" },
    free: { es: "Gratis con seguro", en: "Free with insurance" },
    proc: { es: "Precio fijo", en: "Fixed price" },
  },
} as const satisfies CobroCat;
