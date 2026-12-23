/* Formas de cobro de Doctores. */
import type { CobroCat } from "./tipo";
export const SALUD = {
  cat: "NEG-SALUD",
  motor: "apps/web/lib/servicios.ts#limpiarSP",
  kinds: ["cons", "tele", "walk", "free", "proc"],
  etiquetas: {
    cons: { es: "Consulta", en: "Consultation" },
    tele: { es: "Por video", en: "By video" },
    walk: { es: "Sin cita", en: "Walk-in" },
    free: { es: "Gratis con seguro", en: "Free with insurance" },
    proc: { es: "Precio fijo", en: "Fixed price" },
  },
} as const satisfies CobroCat;
