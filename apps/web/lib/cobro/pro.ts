/* Formas de cobro de Profesionales (las demás las nombran salud.ts, auto.ts y hogar.ts). */
import type { CobroCat } from "./tipo";
export const PRO = {
  cat: "NEG-PRO",
  motor: "apps/web/lib/servicios.ts#limpiarSP",
  kinds: ["cons", "fijo", "hora", "pct", "walk", "cotiza"],
  etiquetas: {
    pct: { es: "Porcentaje", en: "Percentage" },
  },
} as const satisfies CobroCat;
