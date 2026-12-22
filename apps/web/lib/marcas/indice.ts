/* La única línea compartida de las marcas (tipo.ts). Ya están todas las categorías con lista: agregar una marca no toca este archivo. */
import type { MarcasCat, NombreMarca } from "./tipo";
import { COMUNES } from "./comunes";
import { AUTO } from "./auto";
import { HOGAR } from "./hogar";
import { BELL } from "./bell";
import { SALUD } from "./salud";
import { PRO } from "./pro";
import { FIESTA } from "./fiesta";
import { TRANS } from "./trans";
import { NOCHE } from "./noche";
import { EDU } from "./edu";
import { NINOS } from "./ninos";
import { DEPORTE } from "./deporte";
import { FE } from "./fe";
import { DEALER } from "./dealer";
import { INMUEBLE } from "./inmueble";
import { FOOD } from "./food";
import { MERC } from "./merc";
import { TIENDA } from "./tienda";

export const MARCAS: readonly MarcasCat[] = [AUTO, HOGAR, BELL, SALUD, PRO, FIESTA, TRANS, NOCHE, EDU, NINOS, DEPORTE, FE, DEALER, INMUEBLE, FOOD, MERC, TIENDA];
/* Todas, con su nombre: las mismas de catalog_marks (0535; guardián marcasDelCatalogo). */
export const MARCA_ETIQ: Readonly<Record<string, NombreMarca>> = Object.assign({}, COMUNES, ...MARCAS.map((m) => m.nombres));
/* La clave de una palabra de la lista de esa categoría: la suya o una común. null: no existe (o es de otra categoría y no se sabe si dice lo mismo). */
export function claveDeMarca(cat: string, palabra: string): string | null {
  const C = MARCAS.find((m) => m.cat === cat), k = C?.palabras && Object.hasOwn(C.palabras, palabra) ? C.palabras[palabra]! : palabra;
  return Object.hasOwn(COMUNES, k) || (C && Object.hasOwn(C.nombres, k)) ? k : null;
}
