/* Formas de cobro de Fiestas (las demás las nombran auto.ts y hogar.ts). */
import type { CobroCat } from "./tipo";
export const FIESTA = {
  cat: "NEG-FIESTA",
  motor: "apps/web/lib/servicios.ts#limpiarFiesta",
  kinds: ["pack", "hora", "unid", "fijo", "visita", "cotiza"],
  pide: { unid: ["u"] },
  etiquetas: {
    pack: { es: "Paquete", en: "Package" },
    unid: { es: "Por unidad", en: "Per unit" },
  },
} as const satisfies CobroCat;
