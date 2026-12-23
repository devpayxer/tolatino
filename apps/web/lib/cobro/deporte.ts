/* Formas de cobro de Deporte: su propia lista, aunque hoy sea igual a la de Educación (limpiarInsc valida contra la de su rubro). */
import type { CobroCat } from "./tipo";
export const DEPORTE = {
  cat: "NEG-DEPORTE",
  motor: "apps/web/lib/servicios.ts#limpiarInsc",
  kinds: ["curso", "mes", "semana", "clase", "hora"],
  pide: { curso: ["sem", "dep"] },
  etiquetas: {},
} as const satisfies CobroCat;
