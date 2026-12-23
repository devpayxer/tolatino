/* Formas de cobro de Venta de Autos. Vacío a propósito: hoy guarda cada vehículo con «auto», que no es del catálogo (lib/autos.ts). Las llena el carril Inventario (CA-7b), que además pone aquí su motor. */
import type { CobroCat } from "./tipo";
export const DEALER = {
  cat: "NEG-DEALER",
  motor: null,
  kinds: [],
  etiquetas: {},
} as const satisfies CobroCat;
