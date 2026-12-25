import { dosIdiomas } from "@/lib/dos-idiomas";
import { usd } from "./dinero-comun";
import { tipoDe } from "./tipo-negocio-comun";
/* Doctores y Profesionales · lo que comparten servidor y panel (4h-2, fase4-salud-pro.md §6). Sin acceso a la base.
   Tipo de profesional (neg-pro-kind.js kind): sale de la base (CA-3: subcategories.business_type). Los legales llevan licencias, «lo que no
   haces» y EL TOTAL, POR ESCRITO; los demás, días de entrega, garantía, presupuesto antes o las compañías con que trabajan. */
export type Bi = { es: string; en: string };
export type ProKind = "inm" | "doc" | "tax" | "injury" | "penal" | "fam" | "law" | "fin" | "seg" | "repair" | "print" | "money" | "biz" | "digital" | "ofic" | "build" | "svc";
export const KINDS_PRO: ProKind[] = ["inm", "doc", "tax", "injury", "penal", "fam", "law", "fin", "seg", "repair", "print", "money", "biz", "digital", "ofic", "build", "svc"];
/* CA-3 · El tipo sale de la base (subcategories.business_type, tipo_negocio en lib/tipo-negocio.ts); aquí solo se valida. Como las otras 8
   categorías, solo cuentan sus subcategorías vivas (antes, los ids tal cual): ver la nota de TIPO_SQL. */
export const proKind = (tipo: string | null | undefined): ProKind => tipoDe(KINDS_PRO, tipo, null, "law");
export const PRO_LEGAL: ProKind[] = ["inm", "doc", "tax", "injury", "penal", "fam", "law", "fin"];
/* Valores de partida por tipo (neg-pro-kind.js DEF); los demás tipos: 2 días, sin garantía, presupuesto antes. */
export const PRO_DEF: Partial<Record<ProKind, { days: number; warr: number; est: boolean }>> = {
  repair: { days: 1, warr: 90, est: true }, print: { days: 2, warr: 0, est: true }, digital: { days: 14, warr: 30, est: true }, build: { days: 21, warr: 0, est: true }, biz: { days: 7, warr: 0, est: true },
};
export const LANGS_SALUD: [string, string][] = [["es", "Español"], ["en", "English"], ["pt", "Português"], ["ht", "Kreyòl"]];

export type Aseguradora = { key: string; kind: "pub" | "priv"; name: Bi };
export type HerrSalud = {
  rubro: "salud"; st: string; ins: string[]; sin: boolean; cash: number | null; langs: string[]; tele: boolean; nuevos: boolean; walk: boolean; wait: number; escala: boolean; sinid: boolean; interp: boolean; llamar: boolean; fila: boolean; faltas: { veces: number; meses: number }; cat: Aseguradora[]; // fila: se puede apartar un lugar sin cita (DO-4) · llamar: quien no llegó varias veces llama para su próxima cita
};
export type GovLinea = { id: string; name: Bi; cents: number; gov: number; /* la lleva y falta decir cuánto */ gx: boolean; /* H2: alguna opción cambia el precio */ opc: boolean };
export type HerrPro = { rubro: "pro"; kind: ProKind; legal: boolean; days: number; warr: number; est: boolean; cos: number; cmp: boolean; plan: boolean; urgente: boolean; dijo: DichoPro[]; gov: GovLinea[] };
/* PR-2a · Nada de fábrica se publica: lo que una oficina dijo de verdad (pro_settings.said). Toda pantalla que lo enseñe pasa por aquí; lo que no dijo es null o false (guardián proDicho). */
export const DICHO_PRO = ["days", "warr", "est", "cos", "cmp", "plan", "urgente"] as const;
export type DichoPro = (typeof DICHO_PRO)[number];
export function dichoPro(h: HerrPro) {
  const D = new Set<string>(h.dijo);
  return { days: D.has("days") ? h.days : null, warr: D.has("warr") ? h.warr : null, cos: D.has("cos") ? h.cos : null, est: D.has("est") && h.est, cmp: D.has("cmp") && h.cmp, plan: D.has("plan") && h.plan, urgente: D.has("urgente") && h.urgente };
}
export type HerrSP = HerrSalud | HerrPro;

/* El resumen de la fila de Lo que vendes y del Super Admin (dash2-cat.js summary). */
export function resumenSP(h: HerrSP, es: boolean, lic?: { ok: number; rev: number }): string {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  if (h.rubro === "salud") {
    return `${h.ins.length}${E2(" seguros", " insurers")}${h.sin ? h.cash ? E2(` · sin seguro ${usd(h.cash)}`, ` · uninsured ${usd(h.cash)}`) : E2(" · falta el precio sin seguro", " · uninsured price missing") : ""}${h.walk ? E2(` · espera ~${h.wait} min`, ` · wait ~${h.wait} min`) : ""}`
      + `${h.escala ? E2(" · según ingresos", " · income-based") : ""}${h.sinid ? E2(" · sin papeles", " · no papers") : ""}${h.nuevos ? "" : E2(" · sin pacientes nuevos", " · no new patients")}${h.langs.map((l) => ` · ${l.toUpperCase()}`).join("")}`;
  }
  const ok = lic?.ok ?? 0, rv = lic?.rev ?? 0;
  if (!h.legal) {
    const x = dichoPro(h), L = h.kind === "seg" ? [x.cos != null ? E2(`${x.cos} compañías`, `${x.cos} insurers`) : "", x.cmp ? E2("compara precios", "compares prices") : ""]
      : [x.days == null ? "" : x.days <= 1 ? E2("Listo el mismo día", "Ready the same day") : E2(`Listo en ${x.days} días`, `Ready in ${x.days} days`), x.warr ? E2(`garantía ${x.warr} días`, `${x.warr}-day warranty`) : "", x.est ? E2("presupuesto antes", "estimate first") : ""];
    const base = L.filter(Boolean).join(" · ") || E2("Sin decir todavía", "Nothing stated yet");
    return `${base}${ok ? E2(` · ${ok} licencia${ok === 1 ? "" : "s"}`, ` · ${ok} license${ok === 1 ? "" : "s"}`) : ""}`;
  }
  return `${ok}${ok === 1 ? E2(" licencia verificada", " verified license") : E2(" licencias verificadas", " verified licenses")}${rv ? E2(` · ${rv} en revisión`, ` · ${rv} in review`) : ""}`;
}

/* «Acepta Medicaid, Medicare, CHIP y 4 más» (la nota de Tu herramienta y la tarjeta de Buscar). */
export function aceptaTexto(h: HerrSalud, es: boolean): string {
  const nm = (k: string) => { const x = h.cat.find((c) => c.key === k); return x ? (es ? x.name.es : x.name.en) : k; };
  const L = h.ins.slice(0, 3).map(nm).join(", "), m = h.ins.length - 3;
  return es ? `Acepta ${L}${m > 0 ? ` y ${m} más` : ""}` : `Takes ${L}${m > 0 ? ` and ${m} more` : ""}`;
}
