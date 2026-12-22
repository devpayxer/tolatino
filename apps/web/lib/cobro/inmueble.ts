/* Formas de cobro de Bienes Raíces. Vacío a propósito: hoy guarda cada propiedad con «renta» o «venta», que no son del catálogo (lib/inmuebles.ts). Las llena el carril Inventario (CA-7b), que además pone aquí su motor. */
import type { CobroCat } from "./tipo";
export const INMUEBLE = {
  cat: "NEG-INMUEBLE",
  motor: null,
  kinds: [],
  etiquetas: {},
} as const satisfies CobroCat;
