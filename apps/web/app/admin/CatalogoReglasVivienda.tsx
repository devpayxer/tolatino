"use client";
/* 23 dic (Br-2) · Catálogo › Reglas de vivienda: por estado (o por ciudad), el tope del depósito, la cuota de solicitud, el voucher, el desalojo y la vivienda para mayores, con su fecha y su
   fuente. Lo que falta se ve como falta. Comparado (regla 4): Zillow Rental Manager y Apartments.com avisan al casero del tope de su estado al escribir el depósito. Diseño: los bloques del
   Panel, como Catálogo › Cuota de una casa. */
import { PanelBloques, type PanelBloqueT as Bloque, type PanelFila as Fila } from "@tolatino/ui";
import { useState, type ReactNode } from "react";
import type { FilaRegla, ReglasAdmin } from "@/lib/admin-vivienda-estado";
import { cajaCantidad } from "@/lib/dinero-comun";
import { ESTADOS, estadoNombre } from "@/lib/estados";
import type { Tema } from "@/lib/vivienda-estado";
import type { ResAdm } from "./acciones-colas";
import { reglaViviendaPoner, type ReglaIn } from "./acciones-vivienda-estado";
import type { Confirmar } from "./Colas";
import { useE2 } from "./idioma-admin";

const TEMAS: Tema[] = ["deposit", "app_fee", "voucher", "eviction", "senior"];
export function CatalogoReglasVivienda({ d, desk, setConf, setToast, historial }: { d: ReglasAdmin; desk: boolean; setConf: (c: Confirmar) => void; setToast: (t: string) => void; historial: ReactNode }) {
  const { E2 } = useE2(), en = E2("", "x") === "x", est = (k: string) => { const n = estadoNombre(k); return en ? n.en || n.es : n.es; };
  const [ed, setEd] = useState<ReglaIn | null>(null);
  const TEMA: Record<Tema, string> = { deposit: E2("Depósito", "Deposit"), app_fee: E2("Cuota de solicitud", "Application fee"), voucher: E2("Voucher (Section 8)", "Voucher (Section 8)"), eviction: E2("Desalojo", "Eviction"), senior: E2("Vivienda para mayores", "Senior housing") };
  const MODO: Record<string, Record<string, string>> = {
    deposit: { cap: E2("Tiene tope", "Has a cap"), none: E2("Sin tope", "No cap") }, app_fee: { cap: E2("Tiene tope", "Has a cap"), cost: E2("Solo lo que cuesta", "Only what it costs"), banned: E2("Prohibida", "Banned"), none: E2("Sin tope", "No cap") },
    voucher: { must: E2("Prohibido rechazarlo", "Refusing it is banned"), free: E2("No lo regula", "Not regulated") }, eviction: { court: E2("Pide orden de la corte", "Needs a court order") }, senior: { from: E2("Se admite desde", "Allowed from") } };
  const dia = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString(en ? "en-US" : "es-US", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
  const abrir = (x: ReglaIn) => (d.admin ? setEd(x) : setToast(E2("Solo un Admin cambia las reglas de vivienda.", "Only an Admin changes the housing rules.")));
  const nueva = (st: string, topic: Tema, r?: FilaRegla): ReglaIn => ({ st, ciudad: "", topic, mode: r?.mode ?? Object.keys(MODO[topic]!)[0]!, num: r?.num == null ? (topic === "senior" ? "62" : "") : String(topic === "deposit" ? r.num / 10 : topic === "app_fee" ? r.num / 100 : r.num),
    es: r?.note?.es ?? "", en: r?.note?.en ?? "", desde: d.hoy, fuente: r?.fuente ?? "", url: r?.url ?? "" });

  if (ed) {
    const pon = (x: Partial<ReglaIn>) => setEd({ ...ed, ...x }), t = ed.topic as Tema, num = t === "senior" || (ed.mode === "cap" && (t === "deposit" || t === "app_fee"));
    const cds = d.ciudades.filter((c) => c.st === ed.st), chip = (l: string, on: boolean, f: () => void) => ({ l, v: on ? "selected" : "filter", onClick: f });
    const falta = !ESTADOS[ed.st] || !ed.fuente || !ed.desde || (num && !ed.num) || (t === "eviction" && (!ed.es || !ed.en));
    return <div style={{ display: "flex", flexDirection: "column", gap: 14, maxWidth: 820 }}><PanelBloques bloques={[
      { type: "head", eye: TEMA[t].toUpperCase(), t: ESTADOS[ed.st] ? est(ed.st) : E2("Un estado", "A state"), s: E2("Vale un año desde la fecha en que se miró. Si nadie la confirma, deja de aplicarse y la pantalla lo dice.", "Good for a year from the date it was checked. If no one confirms it, it stops applying and the screen says so."), onBack: () => setEd(null) },
      { type: "field", k: E2("ESTADO (DOS LETRAS)", "STATE (TWO LETTERS)"), val: ed.st, max: 2, ph: "PA", onChange: (v: string) => pon({ st: v.replace(/[^A-Za-z]/g, "").toUpperCase(), ciudad: "" }) },
      { type: "chips", k: E2("DE QUÉ ES LA REGLA", "WHAT THE RULE IS ABOUT"), items: TEMAS.map((k) => chip(TEMA[k], k === t, () => setEd({ ...nueva(ed.st, k), fuente: ed.fuente, url: ed.url, desde: ed.desde }))) },
      ...(cds.length ? [{ type: "chips", k: E2("DÓNDE VALE", "WHERE IT APPLIES"), help: E2("La de una ciudad manda sobre la de su estado.", "A city’s rule overrides its state’s."), items: [chip(E2("Todo el estado", "The whole state"), !ed.ciudad, () => pon({ ciudad: "" })), ...cds.map((c) => chip(c.n, ed.ciudad === c.id, () => pon({ ciudad: c.id })))] }] : []),
      { type: "chips", k: E2("QUÉ DICE LA LEY", "WHAT THE LAW SAYS"), items: Object.entries(MODO[t]!).map(([k, l]) => chip(l, ed.mode === k, () => pon({ mode: k }))) },
      ...(num ? [cajaCantidad(E2, { k: t === "deposit" ? E2("MESES DE RENTA", "MONTHS OF RENT") : t === "app_fee" ? E2("DÓLARES", "DOLLARS") : E2("EDAD", "AGE"), val: ed.num, onChange: (v: string) => pon({ num: v }), ...(t === "deposit" ? { decimales: 1, min: 0.5, max: 6 } : t === "app_fee" ? { decimales: 2, min: 1, max: 500 } : { decimales: 0, min: 55, max: 62 }),
        help: t === "senior" ? E2("La de 55 se guarda como dato, pero la app solo admite 62 hasta que la revise el abogado.", "55 is kept as data, but the app only allows 62 until the lawyer reviews it.") : t === "deposit" ? E2("Solo vivienda. Un local o una bodega no tiene tope.", "Housing only. A store or warehouse has no cap.") : undefined })] : []),
      ...(t === "eviction" ? [{ type: "field", k: E2("LO QUE LEE LA GENTE, EN ESPAÑOL", "WHAT PEOPLE READ, IN SPANISH"), val: ed.es, area: true, rows: 3, max: 300, onChange: (v: string) => pon({ es: v }) }, { type: "field", k: E2("LO QUE LEE LA GENTE, EN INGLÉS", "WHAT PEOPLE READ, IN ENGLISH"), val: ed.en, area: true, rows: 3, max: 300, onChange: (v: string) => pon({ en: v }) }] : []),
      { type: "field", k: E2("FECHA EN QUE SE MIRÓ (AAAA-MM-DD)", "DATE IT WAS CHECKED (YYYY-MM-DD)"), val: ed.desde, max: 10, im: "numeric", ph: d.hoy, onChange: (v: string) => pon({ desde: v }) },
      { type: "field", k: E2("DE DÓNDE SALE", "SOURCE"), val: ed.fuente, max: 160, onChange: (v: string) => pon({ fuente: v }) },
      { type: "field", k: E2("ENLACE (OPCIONAL)", "LINK (OPTIONAL)"), val: ed.url, max: 300, im: "url", ph: "https://", onChange: (v: string) => pon({ url: v }) },
      { type: "acts", items: [{ l: E2("Guardar", "Save"), v: "action", icon: "check", off: falta, onClick: () => setConf({ titulo: E2("¿Por qué cambia?", "Why is it changing?"), sub: E2("Vale para todas las viviendas de ese lugar desde este momento. Queda en la auditoría.", "It applies to every home there from now on. It stays in the audit log."), cta: E2("Guardar", "Save"),
        plantillas: [E2("Regla revisada con su fuente.", "Rule checked against its source."), E2("La ley cambió.", "The law changed.")], nota: "interna", hacer: async (m): Promise<ResAdm> => { const r = await reglaViviendaPoner(ed, m); if (r.ok) setEd(null); return r; } }) }] },
    ] as Bloque[]} /></div>;
  }

  const dice = (r: FilaRegla) => r.topic === "eviction" ? (en ? r.note?.en : r.note?.es) ?? "" : `${MODO[r.topic]![r.mode] ?? r.mode}${r.num == null ? "" : r.topic === "deposit" ? E2(`: ${r.num / 10} ${r.num === 10 ? "mes" : "meses"} de renta`, `: ${r.num / 10} ${r.num === 10 ? "month" : "months"} of rent`) : r.topic === "app_fee" ? `: $${r.num / 100}` : E2(` los ${r.num} años`, ` age ${r.num}`)}`;
  const fila = (st: string, k: Tema, r: FilaRegla | undefined): Fila => ({ key: `${st}${k}${r?.ciudad ?? ""}`, icon: "shield", t: r?.ciudad ? `${TEMA[k]} · ${r.ciudad}` : TEMA[k], s: r ? dice(r) : E2("Sin dato: la app no aplica ninguna y dice que se revise.", "No data: the app applies none and says to check."),
    m: r ? `${dia(r.desde)} · ${E2("HASTA", "UNTIL")} ${dia(r.hasta)} · ${r.fuente}${r.quien ? ` · ${r.quien}` : ""}`.toUpperCase() : undefined, ...(r ? (r.vencida ? { tag: E2("VENCIDA", "EXPIRED"), tone: "danger" } : {}) : { tag: E2("FALTA", "MISSING"), tone: "warn" }), chev: true, onClick: () => abrir({ ...nueva(st, k, r), ciudad: d.ciudades.find((c) => c.st === st && c.n === r?.ciudad)?.id ?? "" }) } as Fila);
  const sts = [...new Set([...d.estados.map((x) => x.st), ...d.reglas.map((x) => x.st)])], cols = desk ? "repeat(2,minmax(0,1fr))" : undefined;
  return (
    <>
      <PanelBloques bloques={[{ type: "note", tone: "ink", icon: "home", t: E2("Lo que cada estado o ciudad pide a quien renta vivienda. Si un dato falta o venció, la app no aplica ningún número: dice «revisa el tope de tu estado» y no deja cobrar solicitud. Nunca se usa la regla de otro estado.", "What each state or city requires of those who rent out housing. If a rule is missing or expired, the app applies no number: it says “check your state’s cap” and does not allow an application fee. Another state’s rule is never used.") },
        ...sts.map((st) => ({ type: "rows", k: est(st).toUpperCase(), cols, items: TEMAS.flatMap((k) => { const L = d.reglas.filter((x) => x.st === st && x.topic === k), e = L.find((x) => !x.ciudad); return [fila(st, k, e), ...L.filter((x) => x.ciudad).map((x) => fila(st, k, x))]; }) })),
        { type: "acts", items: [{ l: E2("Agregar un estado", "Add a state"), v: "secondary", icon: "plus", onClick: () => abrir(nueva("", "deposit")) }] },
        { type: "group", k: E2("HISTORIAL RECIENTE", "RECENT HISTORY") }] as Bloque[]} />
      {historial}
    </>);
}
