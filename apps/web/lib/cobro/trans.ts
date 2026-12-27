/* Formas de cobro de Transporte. No confundir con KINDS_TRANS de transporte-comun.ts (tipos de negocio). */
import type { CobroCat } from "./tipo";
export const TRANS = {
  cat: "NEG-TRANS",
  motor: "apps/web/lib/servicios.ts#limpiarTrans",
  kinds: ["asiento", "priv", "caja", "cotiza", "fijo", "unid", "semana", "mes", "visita", "grua"],
  pide: { asiento: ["sal", "pax", "to"], priv: ["pax"], unid: ["u"] },
  etiquetas: {
    asiento: { es: "Por asiento", en: "Per seat" },
    priv: { es: "Vehículo completo", en: "Whole vehicle" },
    caja: { es: "Caja o envío", en: "Box or shipping" },
  },
} as const satisfies CobroCat;
