"use client";
/* 24 dic (KG + JP, pieza 6a; dinero) · Planes › Por convertir: el informe en seco (lib/plan-convertir.ts). Solo lee; «Convertir» está apagado y no llama a nada. */
import type { PanelBloqueT as Bloque } from "@tolatino/ui";
import type { InformeSeco } from "@/lib/plan-convertir";
import { ESTADO_FILA, mesLargo, motivoMes } from "@/lib/plan-cola-comun";
import { irTx } from "./ColasPlan";
type EF = (es: string, en: string) => string;
export function bloquesConvertir(d: InformeSeco | null, ver: "revision" | "todos", ir: (href: string) => void, E2: EF): Bloque[] {
  const en = E2("", "x") === "x";
  if (!d) return [{ type: "empty", icon: "lock", t: E2("Solo para quien ve cobros", "Only for those who see charges"), s: E2("Pídelo a un Admin o a Finanzas.", "Ask an Admin or Finance.") }];
  const PST: Record<string, string> = { active: E2("activo", "active"), paused: E2("en pausa", "paused"), cancelled: E2("cancelado", "cancelled") }, tab = (v: string, desde?: string) => ir(`/admin/planes?tab=conv${v === "todos" ? "&ver=todos" : ""}${desde ? `&desde=${desde}` : ""}`);
  const veces = (n: number) => E2(`${n} ${n === 1 ? "mes" : "meses"}`, `${n} ${n === 1 ? "month" : "months"}`), planes = (n: number) => E2(`${n} ${n === 1 ? "plan" : "planes"}`, `${n} ${n === 1 ? "plan" : "plans"}`);
  return [
    { type: "note", tone: "info", icon: "info", t: E2("Los planes vendidos antes del registro por mes siguen cobrando como siempre. Esto dice qué pondría la conversión en cada uno. Es un informe: no cambia ni cobra nada.", "Plans sold before the monthly record keep charging as always. This shows what the conversion would write for each one. It is a report: it changes and charges nothing.") },
    { type: "kv", cols: 2, items: [{ k: E2("POR CONVERTIR", "TO CONVERT"), v: `${d.mirados}${d.faltan ? "+" : ""}` }, { k: E2("IRÍAN A REVISIÓN", "WOULD GO TO REVIEW"), v: `${planes(d.revision.planes)} · ${veces(d.revision.filas)}`, ...(d.revision.planes ? { fg: "var(--tl-pro-ink)" } : {}) }, { k: E2("YA LLEVAN SU REGISTRO", "ALREADY ON THE RECORD"), v: String(d.ya) }, { k: E2("DE MESES FIJOS (NO CAMBIAN)", "FIXED MONTHS (NO CHANGE)"), v: String(d.fijos) }] },
    ...(d.faltan ? [{ type: "note", tone: "warn", icon: "warning", t: E2(`Hay más de ${d.mirados}: las cuentas son de los primeros.`, `There are more than ${d.mirados}: the counts cover the first ones.`) } as Bloque] : []),
    ...(d.casos.length ? [{ type: "rows", k: E2("CÓMO QUEDARÍA CADA MES", "HOW EACH MONTH WOULD END UP"), items: d.casos.map((c) => { const e = ESTADO_FILA[c.estado]!, m = motivoMes(c.motivo); return { key: `${c.estado}-${c.motivo}`, icon: c.estado === "review" ? "warning" : "calendar", t: E2(m.es, m.en), s: `${veces(c.filas)} · ${planes(c.planes)}`, tag: E2(e.es, e.en).toUpperCase(), tone: c.estado === "review" ? "danger" : "neutral", compact: true, chev: false }; }) } as Bloque] : []),
    { type: "chips", items: [["revision", E2("Irían a revisión", "Would go to review")], ["todos", E2("Todos", "All")]].map(([v, l]) => ({ l: l!, v: ver === v ? "selected" : "filter", onClick: () => tab(v!) })) },
    d.lista.length ? { type: "rows", k: E2("PLAN POR PLAN", "PLAN BY PLAN"), items: d.lista.map((p) => ({ key: p.id, icon: p.revisa.length ? "warning" : "calendar", t: `${p.numero} · ${p.negocio}`, s: p.revisa.length ? p.revisa.map((r) => `${mesLargo(r.mes, en)}: ${E2(motivoMes(r.motivo).es, motivoMes(r.motivo).en)}`).join(" · ") : `${PST[p.st] ?? p.st} · ${veces(p.filas)} · ${E2("sin dudas", "no questions")}`, compact: true, chev: true, onClick: () => irTx(ir, p) })) }
      : { type: "empty", icon: "check", t: ver === "todos" ? E2("Ningún plan por convertir", "No plans to convert") : E2("Ninguno iría a revisión", "None would go to review"), s: E2("No queda nada pendiente aquí.", "There is nothing pending here.") },
    ...(d.sigue ? [{ type: "acts", items: [{ l: E2("Ver más", "See more"), v: "secondary", onClick: () => tab(ver, d.sigue!) }] } as Bloque] : []),
    { type: "acts", items: [{ l: E2("Convertir", "Convert"), v: "action", off: true, onClick: () => undefined }] },
    { type: "note", tone: "ink", icon: "lock", t: E2("Apagado: la conversión cambia cómo se cobran planes ya vendidos y se enciende aparte, con el OK del fundador, después de revisar este informe.", "Off: the conversion changes how plans already sold are charged and is turned on separately, with the founder’s OK, after reviewing this report.") },
  ];
}
