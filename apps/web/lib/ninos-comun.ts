/* Niños (Fase 4 · 4eb · fase4-edu-ninos-deporte.md §2, §3 y §4eb). Tipos y textos que también usa el navegador (sin consultas).
   Tipos (neg-ninos-kind.js; desde CA-3 salen de la base): cuidado (guardería y cuidado en casa: cupos por edad y licencia del DHS) y
   lo demás (after school, campamentos, clases, terapias, juego, fiestas, familia, servicios) sobre el motor de Educación. Niñera y
   nana (sin local) quedan solo con contacto (§6 #10). */
import type { Bi, HerrEdu } from "./inscripciones-comun";
import { tipoDe } from "./tipo-negocio-comun";

export type KindNinos = "guard" | "casa" | "ninera" | "after" | "camp" | "clase" | "terapia" | "juego" | "fiesta" | "familia" | "svc";
export const KINDS_NINOS: [KindNinos, string][] = [["guard", "Guardería"], ["casa", "Cuidado en casa"], ["ninera", "Niñera o nana"], ["after", "Después de la escuela"], ["camp", "Campamento"], ["clase", "Clases y deporte"],
  ["terapia", "Terapias"], ["juego", "Lugar de juegos"], ["fiesta", "Fiestas infantiles"], ["familia", "Familia y recién nacido"], ["svc", "Servicios para niños"]];
/* CA-3 · El tipo forzado gana; si no, el de sus subcategorías (subcategories.business_type, lo lee el servidor); si no, clase. */
export const kindNinosDe = (tipo: string | null | undefined, override?: string | null): KindNinos => tipoDe(KINDS_NINOS.map((k) => k[0]), tipo, override, "clase");
/* Los grados que se pueden poner en vez de la edad (lib/ninos-privado.ts los valida en el servidor). */
export const GRADOS = ["Pre-K", "K", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12"];
/* Las edades normales de cada grado en EE. UU.: con el grado basta con que alguna quepa (Ni-1, S3). */
export const EDAD_GRADO = (g: string): [number, number] => (g === "Pre-K" ? [3, 5] : g === "K" ? [5, 6] : [Number(g) + 5, Number(g) + 6]);
export function cabeEnEdades(n: { edad: number | null; grado: string | null }, [min, max]: [number, number]) {
  const [a, z] = n.edad != null ? [n.edad, n.edad] : n.grado ? EDAD_GRADO(n.grado) : [NaN, NaN];
  return a <= max && z >= min;
}
export const esCuidado = (k: KindNinos) => k === "guard" || k === "casa";
/* Las bandas de edad de la semilla (dash2-cat.js AGES L131). Cada lugar define las suyas dentro de su licencia (§6 #11). */
export const BANDAS_GUARD: { min: number; max: number; label: Bi }[] = [{ min: 2, max: 2, label: { es: "2 años", en: "Age 2" } }, { min: 3, max: 3, label: { es: "3 años", en: "Age 3" } }, { min: 4, max: 5, label: { es: "4 y 5 años", en: "Ages 4 and 5" } }];
export const LINEA_NINOS: Bi = { es: "Toda guardería muestra su licencia del estado; si no la tiene, se dice.", en: "Every daycare shows its state license; if it has none, we say so." };

/* `tramite`: el dueño dijo en el alta que su licencia está en trámite (insc_settings.license_pending). Es texto: para recibir por la app solo cuenta «valid». */
export type LicNinos = { tramite?: boolean; estado: "valid" | "review" | "expired" | "none"; numero: string | null; vence: string | null };
export type BandaH = { id: string; label: Bi; min: number; max: number; libres: number };
export type HerrNinos = {
  kind: KindNinos; forzado: boolean; cuidado: boolean; edad: [number, number] | null; lic: LicNinos;
  // Cuidado (guardería y en casa): cupos por edad, precio por semana sin subsidio y lo que ofrece.
  bandas: BandaH[]; semana: number | null; ccis: boolean; ext: boolean; comidas: boolean; noche: boolean; casa: boolean;
  // Lo demás: lo que ofrece y la espera de la evaluación (terapias).
  esp: boolean; transporte: boolean; medicaid: boolean; espera: number | null;
  edu: HerrEdu | null; // «Grupos y cupos» sobre el motor de Educación (sin plan de pagos)
  // Puede recibir solicitudes por la app: el cuidado solo con licencia del DHS vigente (§6 #9); niñera y nana nunca (§6 #10).
  recibe: boolean;
};
/* Seguridad · S-36 · LA regla de quién recibe solicitudes de Niños por la app (§6 #9 y #10): niñera y nana, nunca; guardería y cuidado en casa, solo con la licencia del DHS
   vigente. Devuelve null si recibe o, si no, por qué (a la familia; en «neg», al lugar: qué hacer y dónde). La usan la herramienta, la ficha, la inscripción y la lista de espera (guardián inscripcionesReservadas). */
export function porQueNoRecibe(kind: KindNinos, lic: LicNinos["estado"]): (Bi & { neg: Bi }) | null {
  if (kind === "ninera") return { es: "Con una niñera o nana no se pide cupo por la app: llámala o escríbele.", en: "With a babysitter or nanny you do not ask for a spot in the app: call or message them.",
    neg: { es: "Como niñera o nana trabajas por llamada o mensaje: no se aceptan solicitudes por la app.", en: "As a babysitter or nanny you work by call or message: requests are not accepted in the app." } };
  if (!esCuidado(kind) || lic === "valid") return null;
  return { es: "Este lugar no tiene una licencia del estado vigente en To’Latino: por ahora no recibe solicitudes por la app. Llama o escribe al lugar.",
    en: "This place has no current state license on To’Latino: it is not taking requests in the app for now. Call or message the place.",
    neg: lic === "review" ? { es: "Tu licencia del DHS está en revisión: podrás aceptar solicitudes cuando quede verificada.", en: "Your DHS license is under review: you can accept requests once it is verified." }
      : { es: "Tu licencia del DHS no está vigente en To’Latino: no puedes aceptar solicitudes. Súbela al día en Tu página › Licencias.", en: "Your DHS license is not current on To’Latino: you cannot accept requests. Upload the current one in Your page › Licenses." } };
}
/* ND-8 (23 dic) · La escuela del niño solo se pide, y solo se guarda, en los programas de después de la escuela, que lo recogen ahí. */
export const pideEscuela = (kind: KindNinos | null) => kind === "after";
export const usdN0 = (c: number) => `$${Math.round(c / 100).toLocaleString("en-US")}`;
export function libresNinos(h: HerrNinos) { return h.bandas.reduce((a, b) => a + b.libres, 0); }
export function edadTexto(e: [number, number] | null, es: boolean) {
  if (!e) return es ? "Todas las edades" : "All ages";
  if (e[0] === 0 && e[1] <= 1) return es ? "Bebés hasta 1 año" : "Babies to age 1";
  if (e[0] === 0) return es ? `Bebés a ${e[1]} años` : `Babies to ${e[1]}`;
  return es ? `${e[0]} a ${e[1]} años` : `Ages ${e[0]}–${e[1]}`;
}
export function tituloNinos(h: Pick<HerrNinos, "cuidado">, es: boolean) { return h.cuidado ? (es ? "Cupos y licencia" : "Openings and license") : (es ? "Grupos y cupos" : "Groups and seats"); }
/* summary L307: «Quedan 3 cupos · acepta CCIS · $235 la semana · turno de noche». */
export function resumenNinos(h: HerrNinos, es: boolean) {
  if (!h.cuidado) return null;
  const tot = libresNinos(h);
  return [tot ? (es ? `Quedan ${tot} cupos` : `${tot} openings left`) : (es ? "Lista de espera" : "Waitlist"), h.ccis ? (es ? "acepta CCIS" : "takes CCIS") : "",
    h.semana ? (es ? `${usdN0(h.semana)} la semana` : `${usdN0(h.semana)} a week`) : "", h.noche ? (es ? "turno de noche" : "night shift") : ""].filter(Boolean).join(" · ");
}
export function licTexto(l: LicNinos, es: boolean) {
  return l.estado === "valid" ? (es ? "Licencia del DHS verificada" : "DHS license verified") : l.estado === "review" ? (es ? "Licencia por verificar" : "License to be verified")
    : l.estado === "expired" ? (es ? "Licencia vencida" : "License expired") : l.tramite ? (es ? "Licencia en trámite" : "License in process") : (es ? "No tiene licencia del estado" : "No state license");
}
