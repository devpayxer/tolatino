/* Formas de cobro de Servicios de Auto. */
import type { CobroCat } from "./tipo";
export const AUTO = {
  cat: "NEG-AUTO",
  motor: "apps/web/lib/oficios.ts#limpiarOficio",
  kinds: ["fijo", "desde", "cotiza", "diag", "lav", "goma", "insp", "grua"],
  etiquetas: {
    fijo: { es: "Precio fijo", en: "Fixed price" },
    desde: { es: "Desde", en: "Starting at" },
    cotiza: { es: "Cotización", en: "Quote" },
    diag: { es: "Diagnóstico", en: "Diagnosis" },
    lav: { es: "Lavado", en: "Wash" },
    goma: { es: "Por llanta", en: "Per tire" },
    insp: { es: "Inspección", en: "Inspection" },
    grua: { es: "Grúa", en: "Tow" },
  },
} as const satisfies CobroCat;
