/* DO-2 · Doctores no es solo consultorios: hay farmacias, laboratorios, tiendas de equipo y veterinarios. El tipo sale de las subcategorías del negocio
   (businesses.subcategory_ids) y decide qué se pregunta al pedir cita y cómo se le dice al lugar. Con subcategorías de tipos distintos, es un consultorio.
   Sin acceso a la base: lo usan el servidor (que decide) y las pantallas. */
import { dosIdiomas } from "@/lib/dos-idiomas";
export type TipoSalud = "consulta" | "farmacia" | "laboratorio" | "equipo" | "mascota";
const TIPO: Record<string, TipoSalud> = {
  "NEG-SALUD-46": "laboratorio", "NEG-SALUD-47": "laboratorio", "NEG-SALUD-48": "farmacia", "NEG-SALUD-49": "farmacia",
  "NEG-SALUD-16": "equipo", "NEG-SALUD-50": "equipo", "NEG-SALUD-51": "equipo", "NEG-SALUD-60": "mascota",
};
/* Una farmacia que también vende equipo sigue siendo una farmacia. */
export function tipoSalud(subs: string[] | null | undefined): TipoSalud {
  const T = new Set((subs ?? []).map((s) => TIPO[s] ?? "consulta"));
  if (T.size === 1) return [...T][0]!;
  return T.size === 2 && T.has("farmacia") && T.has("equipo") ? "farmacia" : "consulta";
}
/* El motivo («Algo nuevo», «Chequeo»…) es una pregunta de consultorio. En el veterinario no se pide seguro de salud ni para quién: es para una mascota. */
export const preguntaMotivo = (t: TipoSalud) => t === "consulta";
export const preguntaSeguro = (t: TipoSalud) => t !== "mascota";

/* «el consultorio», «la farmacia»…, y con «a» («al laboratorio»). En inglés, «the clinic», «the lab»… */
export function sitioSalud(t: TipoSalud, es: boolean): string {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  return { consulta: E2("el consultorio", "the clinic"), farmacia: E2("la farmacia", "the pharmacy"), laboratorio: E2("el laboratorio", "the lab"), equipo: E2("la tienda", "the store"), mascota: E2("la veterinaria", "the vet") }[t];
}
export const alSitio = (t: TipoSalud): string => `a ${sitioSalud(t, true)}`.replace(/^a el /, "al ");
export const mayus = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);
