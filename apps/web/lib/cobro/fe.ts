/* Formas de cobro de Iglesias. Son las formas que se GUARDAN; limpiarFe recibe gratis, don, tot o curso (gratis y donativo se guardan como «clase», el precio total de la funeraria como «fijo»). No confundir con KINDS_FE de fe-comun.ts (tipos de negocio). */
import type { CobroCat } from "./tipo";
export const FE = {
  cat: "NEG-FE",
  motor: "apps/web/lib/servicios.ts#limpiarFe",
  kinds: ["clase", "fijo", "curso"],
  pide: { curso: ["sem"] },
  formas: { gratis: "clase", don: "clase", tot: "fijo", curso: "curso" },
  etiquetas: {},
} as const satisfies CobroCat;
