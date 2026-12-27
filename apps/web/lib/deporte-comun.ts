/* Deporte (Fase 4 · 4ec · fase4-edu-ninos-deporte.md §2, §4ec y §5). Tipos y textos que también usa el navegador (sin consultas).
   Tipos (neg-deporte-kind.js; desde CA-3 salen de la base): membresía (gym · trainer · box · clase · alberca) → «Membresías y contrato»;
   liga y cancha → «Liga e inscripciones»; lo demás (visita, club, tiro, nutri) va por contacto. To'Latino no cobra la membresía ni la
   penalidad del contrato: las dice antes de firmar (§6 #4 y #5). */
import type { Bi, HerrEdu } from "./inscripciones-comun";
import { tipoDe } from "./tipo-negocio-comun";

export type KindDep = "gym" | "trainer" | "box" | "clase" | "alberca" | "liga" | "cancha" | "visita" | "club" | "tiro" | "nutri";
export const KINDS_DEP: KindDep[] = ["gym", "trainer", "box", "clase", "alberca", "liga", "cancha", "visita", "club", "tiro", "nutri"];
/* CA-3 · El tipo forzado gana; si no, el de sus subcategorías (subcategories.business_type, lo lee el servidor); si no, gym. */
export const kindDepDe = (tipo: string | null | undefined, override?: string | null): KindDep => tipoDe(KINDS_DEP, tipo, override, "gym");
export const esMembresia = (k: KindDep) => k === "gym" || k === "trainer" || k === "box" || k === "clase" || k === "alberca";
export const esLiga = (k: KindDep) => k === "liga" || k === "cancha";
export const LINEA_DEP: Bi = { es: "La cuota es la que ves: sin cargos escondidos, y si hay contrato, se dice.", en: "The fee is what you see: no hidden charges, and if there is a contract, we say so." };

export type HerrDep = {
  kind: KindDep; memb: boolean; liga: boolean;
  // Membresía: el contrato, lo que cuesta salirse antes, la cuota de inscripción, la guardería y los precios de sus ítems.
  contrato: number; salir: number; inscripcion: number | null; guarderia: boolean; esp: boolean;
  mes: { id: string; cents: number; g1: boolean } | null; dia: { id: string; cents: number } | null;
  // Liga: la temporada (cuota por equipo o por jugador, su depósito, su grupo con cupos), hasta cuándo y si acepta sueltos.
  temporada: { id: string; cents: number; dep: number; team: boolean; sem: number | null; grupo: { id: string; libres: number; inicio: string } | null } | null;
  hasta: string | null; sueltos: boolean; cancha: { id: string; cents: number } | null;
  edu: HerrEdu | null; hoy: string;
};
export const usdD = (c: number) => `$${Math.round(c / 100).toLocaleString("en-US")}`;
/* conL (deporte-kind L30): lo que dice la ficha de «¿Hay contrato?». */
export function contratoTexto(h: Pick<HerrDep, "contrato" | "salir">, es: boolean) {
  if (!h.contrato) return es ? "Sin contrato: cancelas cuando quieras" : "No contract: cancel any time";
  return (es ? `Contrato de ${h.contrato} meses` : `${h.contrato}-month contract`) + (h.salir ? (es ? ` · cancelar antes cuesta ${usdD(h.salir)}` : ` · cancelling early costs ${usdD(h.salir)}`) : (es ? " · cancelar antes no cuesta" : " · no early cancellation fee"));
}
/* ND-2 (23 dic) · La cuota de inscripción se dice ANTES de enviar, se copia en la solicitud y la ven los dos: una vez, en el lugar; To'Latino no la cobra. */
export const cuotaEntradaTexto = (cents: number, es: boolean) => (cents ? (es ? `${usdD(cents)} · una vez, en el lugar` : `${usdD(cents)} · once, at the place`) : (es ? "Sin cuota de inscripción" : "No signup fee"));
/* Las condiciones de una membresía que la persona tenía delante contra las de ahora. Si algo quedó peor (contrato más largo, salirse o entrar cuesta más), o la pantalla no
   las mandó, no se envía nada: se enseña lo nuevo y vuelve a tocar (como montoVisto, S-48, que mira el precio). Si mejoró, vale lo de ahora. */
export type CondDep = { contrato: number; salir: number; inscripcion: number };
export function condicionesVistas(visto: unknown, hoy: CondDep): Bi | null {
  const v = (visto && typeof visto === "object" ? visto : {}) as Record<string, unknown>;
  const K = ["contrato", "salir", "inscripcion"] as const;
  if (K.every((k) => Number.isSafeInteger(v[k]) && (v[k] as number) >= hoy[k])) return null;
  const L = (es: boolean) => `${contratoTexto(hoy, es)}. ${es ? "Cuota de inscripción" : "Signup fee"}: ${hoy.inscripcion ? cuotaEntradaTexto(hoy.inscripcion, es) : (es ? "ninguna" : "none")}`;
  if (!visto) return { es: `Recarga la página: falta enseñarte las condiciones. Ahora son: ${L(true)}. No se envió nada.`, en: `Reload the page: you have not seen the terms yet. They are now: ${L(false)}. Nothing was sent.` };
  return { es: `Revisa las condiciones antes de enviar. Ahora son: ${L(true)}. No se envió nada.`, en: `Check the terms before you send. They are now: ${L(false)}. Nothing was sent.` };
}
export function tituloDep(h: Pick<HerrDep, "liga">, es: boolean) { return h.liga ? (es ? "Liga e inscripciones" : "League and signups") : (es ? "Membresías y contrato" : "Memberships and contract"); }
/* summary L308. */
export function resumenDep(h: HerrDep, es: boolean) {
  if (h.liga) {
    const t = h.temporada;
    if (!t) return es ? "Sin temporada abierta" : "No open season";
    const l = t.grupo?.libres ?? 0;
    return [`${usdD(t.cents)} ${t.team ? (es ? "por equipo" : "per team") : (es ? "por jugador" : "per player")}`, t.dep ? (es ? `depósito ${usdD(t.dep)}` : `deposit ${usdD(t.dep)}`) : (es ? "sin depósito" : "no deposit"),
      l ? (es ? `quedan ${l}` : `${l} left`) : (es ? "lista de espera" : "waitlist")].join(" · ");
  }
  return [contratoTexto(h, es), h.mes ? (es ? `${usdD(h.mes.cents)} al mes` : `${usdD(h.mes.cents)} a month`) : "", h.inscripcion == null ? "" : h.inscripcion ? (es ? `inscripción ${usdD(h.inscripcion)}` : `signup ${usdD(h.inscripcion)}`) : (es ? "sin cuota de inscripción" : "no signup fee")].filter(Boolean).join(" · ");
}
