/* Formas de cobro de Hogar («fijo» la nombra auto.ts). */
import type { CobroCat } from "./tipo";
export const HOGAR = {
  cat: "NEG-HOGAR",
  motor: "apps/web/lib/oficios.ts#limpiarOficio",
  kinds: ["visita", "fijo", "hora", "area", "pres", "emer", "plan"],
  etiquetas: {
    visita: { es: "Visita", en: "Visit" },
    hora: { es: "Por hora", en: "Hourly" },
    area: { es: "Por área", en: "By area" },
    pres: { es: "Presupuesto", en: "Estimate" },
    emer: { es: "Emergencia", en: "Emergency" },
    plan: { es: "Plan", en: "Plan" },
  },
} as const satisfies CobroCat;
