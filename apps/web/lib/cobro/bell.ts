/* Formas de cobro de Belleza. Vacío a propósito: hoy su motor cobra por precio y duración, sin forma de cobro. Las llena el carril Servicios (CA-7b), que además pone aquí su motor. */
import type { CobroCat } from "./tipo";
export const BELL = {
  cat: "NEG-BELL",
  motor: null,
  kinds: [],
  etiquetas: {},
} as const satisfies CobroCat;
