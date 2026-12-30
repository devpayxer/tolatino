/* C-7c · Lo que comparten la pantalla y el servidor del pastel a la medida. Pura, sin base. */
import { horaPared } from "./encargos-comun";
import { uuid } from "./uuid";
type Bi = { es: string; en: string };
export type OpcionMedida = Bi;
export type EstadoMedida = "pidiendo" | "precio" | "pagada" | "no_puede" | "sin_respuesta" | "vencida" | "retirada" | "cerrada";
export type MotivoMedida = "dia" | "diseno" | "pronto" | "alergia";
export const MOTIVOS: { k: MotivoMedida; l: Bi; t: (negocio: string) => Bi; otraFecha: boolean }[] = [
  { k: "dia", l: { es: "Ese día no puedo", en: "Not that day" }, t: (n) => ({ es: `${n} no puede hacerlo ese día`, en: `${n} can’t make it that day` }), otraFecha: true },
  { k: "diseno", l: { es: "No hago ese diseño", en: "I don’t do that design" }, t: (n) => ({ es: `${n} no hace ese diseño`, en: `${n} doesn’t do that design` }), otraFecha: false },
  { k: "pronto", l: { es: "Es muy pronto", en: "Too soon" }, t: (n) => ({ es: `${n} necesita más tiempo para hacerlo`, en: `${n} needs more time to make it` }), otraFecha: true },
  { k: "alergia", l: { es: "Por la alergia", en: "Because of the allergy" }, t: (n) => ({ es: `${n} no puede hacerlo por la alergia`, en: `${n} can’t make it because of the allergy` }), otraFecha: false },
];
export const hora12 = (h: string) => horaPared(h);
export const hoyClave = () => uuid();
