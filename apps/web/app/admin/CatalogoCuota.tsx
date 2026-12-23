"use client";
/* 23 dic (Br-1) · Catálogo › Cuota de una casa: con qué tasa, plazo, impuesto y seguro se calcula la cuota estimada, de qué fecha son y de dónde salen. Sin dato vigente, la casa
   sale sin cuota: aquí se ve qué falta. Comparado (regla 4): Zillow y Redfin dicen la tasa y el impuesto con que calculan y dejan moverlos. Diseño: los bloques del Panel, como
   Catálogo › Permisos por estado. */
import { PanelBloques, type PanelBloqueT as Bloque, type PanelFila as Fila } from "@tolatino/ui";
import { useState, type ReactNode } from "react";
import { cajaCantidad } from "@/lib/dinero-comun";
import type { CuotaAdmin } from "@/lib/admin-cuota";
import type { Prestamo } from "@/lib/cuota-casa";
import { ESTADOS, estadoNombre } from "@/lib/estados";
import type { ResAdm } from "./acciones-colas";
import { cuotaPoner, type CuotaIn } from "./acciones-cuota";
import type { Confirmar } from "./Colas";
import { useE2 } from "./idioma-admin";

const LOANS: Prestamo[] = ["casa", "movil", "multi"];
export function CatalogoCuota({ d, desk, setConf, setToast, historial }: { d: CuotaAdmin; desk: boolean; setConf: (c: Confirmar) => void; setToast: (t: string) => void; historial: ReactNode }) {
  const { E2 } = useE2(), en = E2("", "x") === "x", est = (k: string) => { const n = estadoNombre(k); return en ? n.en || n.es : n.es; };
  const [ed, setEd] = useState<CuotaIn | null>(null);
  const loanL = (l: Prestamo) => ({ casa: E2("Casa o condominio", "House or condo"), movil: E2("Casa móvil", "Mobile home"), multi: E2("Multifamiliar", "Multifamily") })[l];
  const pc = (x: number) => `${(x / 100).toFixed(2)} %`, dia = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString(en ? "en-US" : "es-US", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
  const abrir = (x: CuotaIn) => (d.admin ? setEd(x) : setToast(E2("Solo un Admin cambia la referencia de la cuota.", "Only an Admin changes the payment reference.")));

  if (ed) {
    const pon = (x: Record<string, string>) => setEd({ ...ed, ...x } as CuotaIn), campo = (k: string, val: string, f: string, o: Record<string, unknown> = {}): Bloque => ({ type: "field", k, val, onChange: (v: string) => pon({ [f]: v }), max: 6, ...o } as Bloque),
      num = (k: string, val: string, f: string, o: { min?: number; max: number; decimales?: number; suf?: string; ph?: string; help?: string }): Bloque => cajaCantidad(E2, { k, val, suf: "%", ...o, onChange: (v: string) => pon({ [f]: v }) });
    const tasa = ed.que === "tasa", lleno = tasa ? ed.tasa && ed.anos && ed.mi : ed.st.length === 2 && ESTADOS[ed.st] && ed.tax && ed.ins;
    return <div style={{ display: "flex", flexDirection: "column", gap: 14, maxWidth: 820 }}><PanelBloques bloques={[
      { type: "head", eye: tasa ? E2("TASA DE REFERENCIA", "REFERENCE RATE") : E2("IMPUESTO Y SEGURO", "TAX AND INSURANCE"), t: tasa ? loanL(ed.loan as Prestamo) : ESTADOS[ed.st] ? est(ed.st) : E2("Un estado", "A state"),
        s: tasa ? E2("Vale 30 días desde su fecha. Si nadie la renueva, la cuota deja de salir.", "Good for 30 days from its date. If no one renews it, the payment stops showing.") : E2("Lo que se paga al año, como parte del precio de la casa.", "What is paid per year, as a share of the home price."), onBack: () => setEd(null) },
      ...(tasa ? [num(E2("TASA AL AÑO (%)", "YEARLY RATE (%)"), ed.tasa, "tasa", { ph: "7.15", min: 0.5, max: 30 }), num(E2("PLAZO (AÑOS)", "TERM (YEARS)"), ed.anos, "anos", { ph: "30", min: 5, max: 40, decimales: 0, suf: E2("años", "years") }),
        num(E2("SEGURO HIPOTECARIO AL AÑO (%)", "MORTGAGE INSURANCE PER YEAR (%)"), ed.mi, "mi", { ph: "0.60", min: 0, max: 5, help: E2("Se suma solo con menos del 20 % de enganche.", "Added only with less than 20% down.") })]
        : [campo(E2("ESTADO (DOS LETRAS)", "STATE (TWO LETTERS)"), ed.st, "st", { max: 2, ph: "PA", onChange: (v: string) => pon({ st: v.replace(/[^A-Za-z]/g, "").toUpperCase() }) }), num(E2("IMPUESTO A LA PROPIEDAD AL AÑO (%)", "PROPERTY TAX PER YEAR (%)"), ed.tax, "tax", { min: 0, max: 6 }), num(E2("SEGURO DE LA CASA AL AÑO (%)", "HOME INSURANCE PER YEAR (%)"), ed.ins, "ins", { min: 0, max: 6 })]),
      campo(E2("FECHA DEL DATO (AAAA-MM-DD)", "DATE OF THE FIGURE (YYYY-MM-DD)"), ed.desde, "desde", { max: 10, im: "numeric", ph: d.hoy }),
      campo(E2("DE DÓNDE SALE", "SOURCE"), ed.fuente, "fuente", { max: 120, help: E2("El cliente la ve junto a la cuota.", "The customer sees it next to the payment.") }),
      campo(E2("ENLACE (OPCIONAL)", "LINK (OPTIONAL)"), ed.url, "url", { max: 300, im: "url", ph: "https://" }),
      { type: "acts", items: [{ l: E2("Guardar", "Save"), v: "action", icon: "check", off: !lleno || !ed.fuente || !ed.desde, onClick: () => setConf({ titulo: E2("¿Por qué cambia?", "Why is it changing?"), sub: E2("Vale para todas las casas en venta desde este momento. Queda en la auditoría.", "It applies to every home for sale from now on. It stays in the audit log."), cta: E2("Guardar", "Save"), plantillas: [E2("Actualización de la semana", "Weekly update")], nota: "interna",
        hacer: async (m): Promise<ResAdm> => { const r = await cuotaPoner(ed, m); if (r.ok) setEd(null); return r; } }) }] },
    ] as Bloque[]} /></div>;
  }

  const estado = (v: boolean) => (v ? { tag: E2("VENCIDA", "EXPIRED"), tone: "danger" as const } : {});
  const meta = (x: { desde: string; hasta: string; fuente: string; quien: string | null }) => `${dia(x.desde)} · ${E2("HASTA", "UNTIL")} ${dia(x.hasta)} · ${x.fuente}${x.quien ? ` · ${x.quien}` : ""}`.toUpperCase();
  const tasas: Fila[] = LOANS.map((l) => { const t = d.tasas.find((x) => x.loan === l), va = () => abrir({ que: "tasa", loan: l, tasa: "", anos: t ? String(t.months / 12) : "", mi: t ? (t.mi / 100).toFixed(2) : "", desde: d.hoy, fuente: t?.fuente ?? "", url: t?.url ?? "" });
    return { key: l, icon: "home", t: loanL(l), s: t ? E2(`${pc(t.rate)} a ${t.months / 12} años · seguro hipotecario ${pc(t.mi)}`, `${pc(t.rate)} over ${t.months / 12} years · mortgage insurance ${pc(t.mi)}`) : E2("Sin tasa: sale sin cuota.", "No rate: shows without a payment."), m: t ? meta(t) : undefined, ...(t ? estado(t.vencida) : { tag: E2("FALTA", "MISSING"), tone: "danger" as const }), chev: true, onClick: va } as Fila; });
  const sts = [...d.costos.map((x) => x.st), ...d.estados.map((x) => x.st).filter((s) => !d.costos.some((c) => c.st === s))];
  const costos: Fila[] = sts.map((s) => { const c = d.costos.find((x) => x.st === s);
    return { key: s, icon: "pin", t: est(s), s: c ? E2(`Impuesto ${pc(c.tax)} · seguro ${pc(c.ins)}`, `Tax ${pc(c.tax)} · insurance ${pc(c.ins)}`) : E2("Sin datos: sus casas salen sin cuota.", "No data: its homes show without a payment."), m: c ? meta(c) : undefined, ...(c ? estado(c.vencida) : { tag: E2("FALTA", "MISSING"), tone: "danger" as const }), chev: true,
      onClick: () => abrir({ que: "costos", st: s, tax: c ? (c.tax / 100).toFixed(2) : "", ins: c ? (c.ins / 100).toFixed(2) : "", desde: d.hoy, fuente: c?.fuente ?? "", url: c?.url ?? "" }) } as Fila; });
  const cols = desk ? "repeat(2,minmax(0,1fr))" : undefined;
  return (
    <>
      <PanelBloques bloques={[{ type: "note", tone: "ink", icon: "dollar", t: E2("Con esto se calcula la cuota estimada de cada casa en venta. El cliente ve la tasa, el plazo, la fecha y la fuente, y puede moverlos. Si un dato falta o venció, la casa sale sin cuota: nunca se usa el de otro estado.", "This is how each home’s estimated payment is calculated. The customer sees the rate, term, date and source, and can change them. If a figure is missing or expired, the home shows without a payment: another state’s is never used.") },
        { type: "rows", k: E2("TASA DE REFERENCIA", "REFERENCE RATE"), cols, items: tasas }, { type: "rows", k: E2("IMPUESTO Y SEGURO POR ESTADO", "TAX AND INSURANCE BY STATE"), cols, items: costos },
        { type: "acts", items: [{ l: E2("Agregar un estado", "Add a state"), v: "secondary", icon: "plus", onClick: () => abrir({ que: "costos", st: "", tax: "", ins: "", desde: d.hoy, fuente: "", url: "" }) }] },
        { type: "group", k: E2("HISTORIAL RECIENTE", "RECENT HISTORY") }] as Bloque[]} />
      {historial}
    </>);
}
