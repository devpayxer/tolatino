"use client";
/* 24 dic (Va-1f) · Catálogo › Cargo del dealer › por estado: el tope del cargo (en papel y por vía electrónica) y la tasa máxima, con su fecha y su fuente. Lo que falta se ve como falta.
   Comparado (regla 4): Cars.com y CarGurus piden al dealer declarar su cargo aparte del precio; aquí además no pasa del tope de su estado. Diseño: los bloques de Reglas de vivienda. */
import { PanelBloques, type PanelBloqueT as Bloque, type PanelFila as Fila } from "@tolatino/ui";
import { useState } from "react";
import type { FilaReglaDealer, ReglasDealerAdmin } from "@/lib/admin-dealer-estado";
import type { TemaDealer } from "@/lib/dealer-estado";
import { cajaCantidad } from "@/lib/dinero-comun";
import { ESTADOS, estadoNombre } from "@/lib/estados";
import type { ResAdm } from "./acciones-colas";
import { reglaDealerPoner, type ReglaDealerIn } from "./acciones-dealer-estado";
import type { Confirmar } from "./Colas";
import { useE2 } from "./idioma-admin";

const TEMAS: TemaDealer[] = ["doc_fee", "max_rate", "car_tax"];
export function CatalogoReglasDealer({ d, admin, desk, setConf, setToast }: { d: ReglasDealerAdmin; admin: boolean; desk: boolean; setConf: (c: Confirmar) => void; setToast: (t: string) => void }) {
  const { E2 } = useE2(), en = E2("", "x") === "x", est = (k: string) => { const n = estadoNombre(k); return en ? n.en || n.es : n.es; };
  const [ed, setEd] = useState<ReglaDealerIn | null>(null);
  const TEMA: Record<TemaDealer, string> = { doc_fee: E2("Tope del cargo", "Fee cap"), max_rate: E2("Tasa máxima", "Maximum rate"), car_tax: E2("Impuesto de carros", "Car tax") };
  const dia = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString(en ? "en-US" : "es-US", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
  const abrir = (x: ReglaDealerIn) => (admin ? setEd(x) : setToast(E2("Solo un Admin cambia las reglas del dealer.", "Only an Admin changes the dealer rules.")));
  const v = (n: number | null | undefined) => (n == null ? "" : String(n / 100));
  const nueva = (st: string, topic: TemaDealer, r?: FilaReglaDealer): ReglaDealerIn => ({ st, topic, mode: r?.mode ?? "cap", num: topic === "car_tax" ? (r?.num == null ? "" : String(r.num / 1000)) : v(r?.num), alt: topic === "car_tax" ? (r?.alt == null ? "" : String(r.alt)) : v(r?.alt), years: r?.years == null ? "" : String(r.years), desde: d.hoy, fuente: r?.fuente ?? "", url: r?.url ?? "" });

  if (ed) {
    const pon = (x: Partial<ReglaDealerIn>) => setEd({ ...ed, ...x }), t = ed.topic as TemaDealer, cap = ed.mode === "cap", cargo = t === "doc_fee", imp = t === "car_tax", chip = (l: string, on: boolean, f: () => void) => ({ l, v: on ? "selected" : "filter", onClick: f });
    const falta = !ESTADOS[ed.st] || !ed.fuente || !ed.desde || (cap && (!ed.num || !ed.alt || (t === "max_rate" && !ed.years))), lim = cargo ? { decimales: 0, min: 0, max: 2000 } : { decimales: imp ? 3 : 2, min: imp ? 0 : 1, max: imp ? 20 : 100 };
    return <PanelBloques bloques={[
      { type: "head", eye: TEMA[t].toUpperCase(), t: ESTADOS[ed.st] ? est(ed.st) : E2("Un estado", "A state"), s: E2("Vale 400 días desde la fecha en que se miró. Si nadie la confirma, deja de aplicarse y el equipo recibe el aviso antes.", "Good for 400 days from the date it was checked. If no one confirms it, it stops applying; the team is told before."), onBack: () => setEd(null) },
      { type: "field", k: E2("ESTADO (DOS LETRAS)", "STATE (TWO LETTERS)"), val: ed.st, max: 2, onChange: (z: string) => pon({ st: z.replace(/[^A-Za-z]/g, "").toUpperCase() }) },
      { type: "chips", k: E2("DE QUÉ ES LA REGLA", "WHAT THE RULE IS ABOUT"), items: TEMAS.map((k) => chip(TEMA[k], k === t, () => setEd(nueva(ed.st, k, d.reglas.find((r) => r.st === ed.st && r.topic === k))))) },
      { type: "chips", k: E2("QUÉ DICE LA LEY", "WHAT THE LAW SAYS"), items: [chip(imp ? E2("Cobra impuesto", "Has a tax") : E2("Tiene tope", "Has a cap"), cap, () => pon({ mode: "cap" })), chip(imp ? E2("No cobra", "No tax") : E2("Sin tope", "No cap"), !cap, () => pon({ mode: "none" }))] },
      ...(cap && imp ? [cajaCantidad(E2, { k: E2("IMPUESTO DEL ESTADO · %", "STATE TAX · %"), val: ed.num, onChange: (z: string) => pon({ num: z }), ...lim, help: E2("Solo el del estado, sin condado ni ciudad.", "State only, without county or city.") }),
        { type: "chips", k: E2("EL CARRO A CAMBIO, ¿SE RESTA ANTES DEL IMPUESTO?", "DOES A TRADE-IN COME OFF BEFORE TAX?"), items: [chip(E2("Sí", "Yes"), ed.alt === "1", () => pon({ alt: "1" })), chip("No", ed.alt === "0", () => pon({ alt: "0" }))] }] : []),
      ...(cap && !imp ? [cajaCantidad(E2, { k: cargo ? E2("SI HACE LOS PAPELES A MANO · DÓLARES", "IF FILED ON PAPER · DOLLARS") : E2("CARRO RECIENTE · % AL AÑO", "RECENT CAR · % A YEAR"), val: ed.num, onChange: (z: string) => pon({ num: z }), ...lim }),
        cajaCantidad(E2, { k: cargo ? E2("SI LOS MANDA POR VÍA ELECTRÓNICA · DÓLARES", "IF FILED ELECTRONICALLY · DOLLARS") : E2("CARRO MÁS VIEJO · % AL AÑO", "OLDER CAR · % A YEAR"), val: ed.alt, onChange: (z: string) => pon({ alt: z }), ...lim, help: E2("Si la ley no distingue, pon el mismo número.", "If the law makes no difference, enter the same number.") })] : []),
      ...(cap && t === "max_rate" ? [cajaCantidad(E2, { k: E2("HASTA CUÁNTOS AÑOS ES RECIENTE", "UP TO HOW MANY YEARS IS RECENT"), val: ed.years, onChange: (z: string) => pon({ years: z }), decimales: 0, min: 0, max: 30, help: E2("Se cuenta el año de hoy menos el año del modelo.", "Counted as this year minus the model year.") })] : []),
      { type: "field", k: E2("FECHA EN QUE SE MIRÓ (AAAA-MM-DD)", "DATE IT WAS CHECKED (YYYY-MM-DD)"), val: ed.desde, max: 10, im: "numeric", ph: d.hoy, onChange: (z: string) => pon({ desde: z }) },
      { type: "field", k: E2("DE DÓNDE SALE", "SOURCE"), val: ed.fuente, max: 160, onChange: (z: string) => pon({ fuente: z }) },
      { type: "field", k: E2("ENLACE (OPCIONAL)", "LINK (OPTIONAL)"), val: ed.url, max: 300, im: "url", ph: "https://", onChange: (z: string) => pon({ url: z }) },
      { type: "acts", items: [{ l: E2("Guardar", "Save"), v: "action", icon: "check", off: falta, onClick: () => setConf({ titulo: E2("¿Por qué cambia?", "Why is it changing?"), sub: cargo ? E2("Los cargos que pasen bajan al tope y el total de cada carro se rehace. Queda en la auditoría.", "Fees above it drop to the cap and each car’s total is recalculated. It stays in the audit log.")
        : imp ? E2("Cambia solo el estimado para quien compra; el total de los anuncios no se mueve. Queda en la auditoría.", "Only the buyer’s estimate changes; listing totals stay put. It stays in the audit log.") : E2("Los pagos que pasen de la tasa dejan de salir. Queda en la auditoría.", "Payments above the rate stop showing. It stays in the audit log."), cta: E2("Guardar", "Save"),
        plantillas: [E2("Regla revisada con su fuente.", "Rule checked against its source."), E2("Ajuste del año.", "Yearly adjustment.")], nota: "interna", hacer: async (m): Promise<ResAdm> => { const r = await reglaDealerPoner(ed, m); if (r.ok) setEd(null); return r; } }) }] },
    ] as Bloque[]} />;
  }

  const n = (x: number | null) => (x == null ? "—" : (x / 100).toLocaleString("en-US"));
  const dice = (r: FilaReglaDealer) => r.topic === "car_tax" ? (r.mode === "none" ? E2("No cobra impuesto", "No tax") : `${(r.num ?? 0) / 1000}${E2(" %", "%")} · ${r.alt === 1 ? E2("el carro a cambio lo baja", "a trade-in lowers it") : E2("el carro a cambio no lo baja", "a trade-in does not lower it")}`) : r.mode === "none" ? E2("Sin tope", "No cap") : r.topic === "doc_fee" ? E2(`$${n(r.num)} en papel · $${n(r.alt)} por vía electrónica`, `$${n(r.num)} on paper · $${n(r.alt)} electronic`)
    : E2(`${n(r.num)} % hasta ${r.years} ${r.years === 1 ? "año" : "años"} · ${n(r.alt)} % más viejo`, `${n(r.num)}% up to ${r.years} ${r.years === 1 ? "year" : "years"} · ${n(r.alt)}% older`);
  const fila = (st: string, k: TemaDealer): Fila => { const r = d.reglas.find((x) => x.st === st && x.topic === k);
    return { key: `${st}${k}`, icon: k === "doc_fee" ? "dollar" : "law", t: TEMA[k], s: r ? dice(r) : k === "doc_fee" ? E2("Sin dato: los dealers no pueden poner ni subir su cargo.", "No data: dealers cannot set or raise their fee.") : k === "car_tax" ? E2("Sin dato: no se calcula para quien registra aquí.", "No data: no estimate for buyers who register here.") : E2("Sin dato: no sale ningún pago de ejemplo.", "No data: no payment example shows."),
      m: r ? `${dia(r.desde)} · ${E2("HASTA", "UNTIL")} ${dia(r.hasta)} · ${r.fuente}${r.quien ? ` · ${r.quien}` : ""}`.toUpperCase() : undefined,
      ...(!r ? { tag: E2("FALTA", "MISSING"), tone: "warn" } : r.vencida ? { tag: E2("VENCIDA", "EXPIRED"), tone: "danger" } : r.vieja ? { tag: E2("DEL AÑO PASADO", "LAST YEAR’S"), tone: "warn" } : {}), chev: true, onClick: () => abrir(nueva(st, k, r)) } as Fila; };
  const sts = [...new Set([...d.estados.map((x) => x.st), ...d.reglas.map((x) => x.st)])];
  return <PanelBloques bloques={[
    ...sts.map((st) => { const k = d.estados.find((x) => x.st === st)?.dealers ?? 0; return { type: "rows", k: `${est(st)} · ${k} ${k === 1 ? "dealer" : "dealers"}`.toUpperCase(), cols: desk ? "repeat(2,minmax(0,1fr))" : undefined, items: TEMAS.map((t) => fila(st, t)) }; }),
    { type: "acts", items: [{ l: E2("Agregar un estado", "Add a state"), v: "secondary", icon: "plus", onClick: () => abrir(nueva("", "doc_fee")) }] },
  ] as Bloque[]} />;
}
