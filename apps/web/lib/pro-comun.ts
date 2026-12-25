import { dosIdiomas } from "@/lib/dos-idiomas";
/* Profesionales · lo que comparten servidor y cliente (4k–4l). Sin acceso a la base. */
import { usd } from "./dinero-comun";
import type { ProKind } from "./salud-pro-comun";
export { usd };
const UNIT = (es: unknown): Record<string, string> => { const E2 = (a: string, b: string) => dosIdiomas(es, a, b); return { cheque: E2("DEL CHEQUE", "OF THE CHECK"), fianza: E2("DE LA FIANZA", "OF THE BOND"), carga: E2("POR CARGA", "PER LOAD"), caso: E2("DE LO QUE GANES", "OF WHAT YOU WIN") }; };
/* PR-1 (D1) · La ÚNICA cuenta del total por escrito: honorario − la consulta que se descuenta (nunca más que el honorario) + lo del gobierno. La usan el servidor
   (lib/total-escrito.ts) y la vista previa del panel: lo que lee la oficina antes de mandarlo es lo que le llega al cliente. Guardián proSalidas. */
export type DeConsulta = { cred?: unknown; k?: unknown; honorario?: unknown } | null | undefined;
export const creditoDe = (det: DeConsulta, fee: number): number => (det?.cred && det.k === "cons" ? Math.min(fee, Math.max(0, Math.round(Number(det.honorario ?? 0)) || 0)) : 0);
export const totalPro = (det: DeConsulta, fee: number, gov: number): { credit: number; total: number } => { const credit = creditoDe(det, fee); return { credit, total: fee - credit + gov }; };
/* PR-1 (D2) · «Solo si ganas» lo dice solo un abogado que cobra parte de lo que ganes. Un porcentaje de otra cosa (cheque, fianza, carga) se cobra siempre. */
const ABOGADO: ProKind[] = ["inm", "injury", "penal", "fam", "law"];
export const soloSiGanas = (s: Pick<SvcPrecio, "k" | "unit">, kind?: ProKind | null): boolean => s.k === "pct" && s.unit === "caso" && !!kind && ABOGADO.includes(kind);
/* PR-1 · Los motivos, siempre de una lista (nada escrito a mano sobre el caso). MOT_OFICINA.notomar no se le enseña al cliente ni al equipo de To'Latino: solo «no puede seguir». */
type Bi = { es: string; en: string };
const M = <K extends string>(x: Record<K, Bi>) => x;
export const MOT_CAMBIO = M({ alcance: { es: "Hace falta más trabajo", en: "More work is needed" }, gobierno: { es: "Cambió la tarifa del gobierno", en: "The government fee changed" }, papeles: { es: "Faltan papeles o traducciones", en: "Papers or translations are missing" }, pidio: { es: "El cliente pidió algo más", en: "The client asked for something more" }, baja: { es: "Sale en menos", en: "It costs less" } });
export const MOT_CLIENTE = M({ yano: { es: "Ya no lo necesito", en: "I no longer need it" }, otra: { es: "Voy con otra oficina", en: "I am going with another office" }, precio: { es: "Por el precio", en: "Because of the price" }, contesta: { es: "No me contestan", en: "They do not reply" }, otro: { es: "Otra cosa", en: "Something else" } });
export const MOT_OFICINA = M({ tiempo: { es: "No tenemos tiempo para el caso", en: "We do not have time for the case" }, contesta: { es: "No logramos comunicarnos", en: "We could not get in touch" }, papeles: { es: "Faltan papeles y no llegaron", en: "Papers are missing and did not arrive" }, notomar: { es: "No puedo tomarlo", en: "I cannot take it" }, otro: { es: "Otra cosa", en: "Something else" } });
export type MotCambio = keyof typeof MOT_CAMBIO; export type MotCliente = keyof typeof MOT_CLIENTE; export type MotOficina = keyof typeof MOT_OFICINA;
/* Un cambio que no cambia nada no se manda. */
export const cambiaIgual = (n: { fee: number; gov: number; como: string | null; gobIn: number; hours: string | null; nuevos: number }, t: { fee: number; gov: number; como: string | null; gobIn: number; hours: string | null }): boolean => n.nuevos === 0 && n.fee === t.fee && n.gov === t.gov && n.como === t.como && n.gobIn === t.gobIn && (n.hours ?? "") === (t.hours ?? "");
export type SvcPrecio = { k: string; cents: number; gratis?: boolean; gov: number; /* la tarifa del gobierno va aparte y la oficina no dijo cuánto (lib/pro-camino.ts GOV_APARTE_SQL) */ gx?: boolean; mes: boolean; hrs: string | null; unit: string | null; cred: boolean; /* H2: hay opciones que cuestan más (lib/pro-opciones.ts) */ desde?: boolean; u?: { es: string; en: string } | null };
/* PR-2a · Lo que se dice de la licencia, igual en la ficha y al pedir: verificada (con su nombre), en revisión, o que no la declaró. `suya` = la de la persona que eligió. */
export function licenciaDice(p: { lic: { titulo: Bi } | null; gente: { lic: Bi | null }[]; licRev: boolean }, suya?: Bi | null): { titulo: Bi | null; dice: Bi } {
  const t = suya ?? p.lic?.titulo ?? p.gente.find((g) => g.lic)?.lic ?? null;
  if (t) return { titulo: t, dice: { es: `${t.es} · verificada`, en: `${t.en || t.es} · verified` } };
  return { titulo: null, dice: p.licRev ? { es: "En revisión: To’Latino todavía no la confirma", en: "Under review: To’Latino has not confirmed it yet" } : { es: "No declaró licencia", en: "No license declared" } };
}
/* PR-2a · La línea de un servicio en la ficha, cada idea una sola vez: «30 MIN · PRECIO FIJO», no «PRECIO FIJO · 30 MIN · PRECIO FIJO». El porcentaje dice solo lo suyo (`nota`). */
export const lineaPro = (rotulo: string, medio: string[], nota: string, pct: boolean): string => [...(pct || nota.includes(rotulo) ? [] : [rotulo]), ...medio, nota].filter(Boolean).join(" · ");
/* El precio de cada forma (priceFor): el total, nunca escondido. */
export function precioPro(s: SvcPrecio, es: boolean, kind?: ProKind | null): { l: string; s: string } {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  if (s.gratis) return { l: E2("Gratis", "Free"), s: s.k === "cons" ? E2("CONSULTA GRATIS", "FREE CONSULTATION") : s.k === "walk" ? E2("SIN CITA", "WALK-IN") : s.gx ? E2("MÁS LA TARIFA DEL GOBIERNO", "PLUS THE GOVERNMENT FEE") : "" };
  if (s.k === "fijo") return s.gov ? { l: `${s.desde ? E2("Desde ", "From ") : ""}${usd(s.cents + s.gov)}${s.mes ? E2("/mes", "/mo") : ""}`, s: E2(`HONORARIO ${usd(s.cents)} + GOBIERNO ${usd(s.gov)}`, `FEE ${usd(s.cents)} + GOVERNMENT ${usd(s.gov)}`) } : { l: `${s.desde ? E2("Desde ", "From ") : ""}${usd(s.cents)}${s.mes ? E2("/mes", "/mo") : ""}`, s: s.gx ? E2("MÁS LA TARIFA DEL GOBIERNO", "PLUS THE GOVERNMENT FEE") : E2("PRECIO FIJO", "FLAT PRICE") };
  if (s.k === "cons") return s.cents ? { l: usd(s.cents), s: s.cred ? E2("SE DESCUENTA SI LO CONTRATAS", "CREDITED IF YOU HIRE") : E2("CONSULTA", "CONSULTATION") } : { l: E2("Gratis", "Free"), s: E2("CONSULTA GRATIS", "FREE CONSULTATION") };
  if (s.k === "hora") return { l: `${usd(s.cents)}${E2("/hora", "/hour")}`, s: (s.gx ? E2("MÁS LA TARIFA DEL GOBIERNO · ", "PLUS THE GOVERNMENT FEE · ") : "") + (s.hrs ? E2(`ESTIMADO ${s.hrs} H`, `ESTIMATED ${s.hrs} H`) : E2("POR HORA", "HOURLY")) };
  if (s.k === "pct") return { l: E2(`${s.cents / 100} %`, `${s.cents / 100}%`), s: soloSiGanas(s, kind) ? `${UNIT(es).caso!} · ${E2("SOLO SI GANAS · SI NO, $0", "ONLY IF YOU WIN · IF NOT, $0")}` : (s.unit && s.unit !== "caso" ? UNIT(es)[s.unit] : null) ?? E2("PORCENTAJE · TOTAL POR ESCRITO", "PERCENTAGE · TOTAL IN WRITING") };
  if (s.k === "cotiza") return s.cents ? { l: `${E2("Desde ", "From ")}${usd(s.cents)}${s.u ? E2(` por ${s.u.es}`, ` per ${s.u.en}`) : ""}`, s: s.gx ? E2("MÁS LA TARIFA DEL GOBIERNO · TOTAL POR ESCRITO", "PLUS THE GOVERNMENT FEE · TOTAL IN WRITING") : E2("TOTAL POR ESCRITO EN LA CONSULTA", "TOTAL IN WRITING AT THE CONSULTATION") } : { l: E2("Se cotiza", "Quoted"), s: s.gx ? E2("MÁS LA TARIFA DEL GOBIERNO · TOTAL POR ESCRITO", "PLUS THE GOVERNMENT FEE · TOTAL IN WRITING") : E2("TOTAL POR ESCRITO EN LA CONSULTA", "TOTAL IN WRITING AT THE CONSULTATION") };
  return { l: s.cents ? usd(s.cents) : E2("Gratis", "Free"), s: E2("SIN CITA", "WALK-IN") };
}

