/* Formas de cobro de Belleza (carril Servicios, S-1): las que su motor de citas ya cobra. «cotiza» y los paquetes entran con sus propios mandatos.
   «fijo» y «desde» las nombra auto.ts; «cons», salud.ts. */
import type { CobroCat } from "./tipo";
export const BELL = {
  cat: "NEG-BELL",
  motor: "apps/web/lib/servicios.ts#limpiarBell",
  kinds: ["fijo", "desde", "extra", "cons"],
  etiquetas: {
    extra: { es: "Extra", en: "Add-on" },
  },
} as const satisfies CobroCat;
