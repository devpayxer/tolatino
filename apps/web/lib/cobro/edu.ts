/* Formas de cobro de Educación («hora» la nombra hogar.ts). */
import type { CobroCat } from "./tipo";
export const EDU = {
  cat: "NEG-EDU",
  motor: "apps/web/lib/servicios.ts#limpiarInsc",
  kinds: ["curso", "mes", "semana", "clase", "hora"],
  pide: { curso: ["sem", "horas", "dep", "plan_n"] },
  etiquetas: {
    curso: { es: "Curso completo", en: "Full course" },
    mes: { es: "Por mes", en: "Per month" },
    semana: { es: "Por semana", en: "Per week" },
    clase: { es: "Por clase", en: "Per class" },
  },
} as const satisfies CobroCat;
