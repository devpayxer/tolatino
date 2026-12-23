/* DO-2 · Doctores no es solo consultorios: hay farmacias, laboratorios, tiendas de equipo y veterinarios. El tipo sale de las subcategorías del negocio
   (businesses.subcategory_ids) y decide qué se pregunta al pedir cita y cómo se le dice al lugar. Con subcategorías de tipos distintos, es un consultorio.
   Sin acceso a la base: lo usan el servidor (que decide) y las pantallas. */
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

const SITIO: Record<TipoSalud, [string, string]> = { consulta: ["el consultorio", "the clinic"], farmacia: ["la farmacia", "the pharmacy"], laboratorio: ["el laboratorio", "the lab"], equipo: ["la tienda", "the store"], mascota: ["la veterinaria", "the vet"] };
/* «el consultorio», «la farmacia»…, y con «a» («al laboratorio»). En inglés, «the clinic», «the lab»… */
export const sitioSalud = (t: TipoSalud, es: boolean): string => SITIO[t][es ? 0 : 1];
export const alSitio = (t: TipoSalud): string => `a ${SITIO[t][0]}`.replace(/^a el /, "al ");
export const mayus = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);
