"use client";
/* 23 dic (Br-1, D1 a D4) · «Cuota estimada» en la hoja de una casa en venta: el total con lo que suma, con qué tasa, plazo, fecha y fuente, y el enganche, la tasa y el plazo que el
   cliente mueve. La cuenta es la de lib/cuota-casa.ts, la misma del servidor; nada de lo que mueve se guarda ni se manda. Comparado (regla 4): Zillow y Redfin (desglose del pago y
   calculadora en la misma ficha). Aquí además se dice de dónde sale cada número y qué no dijo el dueño. */
import * as UI from "@tolatino/ui";
import { useState, type ComponentType } from "react";
import { cuotaCasa, type RefCuota } from "@/lib/cuota-casa";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { usd } from "@/lib/inmuebles-comun";
import { Caja } from "./Kit4i";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { Chip } = UI as unknown as Record<"Chip", ComponentType<any>>;
const ENG = [3.5, 5, 10, 15, 20, 25, 30], PASO = 25;

export function CuotaCasa({ precio, asociacion, pct0, r, es }: { precio: number; asociacion: number | null; pct0: number; r: RefCuota; es: boolean }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const [pct, setPct] = useState(pct0), [tasa, setTasa] = useState(r.tasaBp), [meses, setMeses] = useState(r.meses);
  const c = cuotaCasa(precio, pct, { ...r, tasaBp: tasa, meses }, asociacion);
  if (!c) return null;
  const pc = (bp: number) => `${(bp / 100).toFixed(2)} %`, plazos = [...new Set([r.meses, 360, 240, 180])].filter((m) => m <= r.meses).sort((a, b) => b - a), movido = pct !== pct0 || tasa !== r.tasaBp || meses !== r.meses;
  const dia = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString(es ? "es-US" : "en-US", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
  const linea = (k: string, v: string, fuerte = false) => (
    <div key={k} className={`flex items-baseline justify-between gap-3 py-1.5 text-[13.5px] ${fuerte ? "border-t border-ink/[.1] font-extrabold" : "font-semibold text-ink/70"}`}><span className="min-w-0 text-pretty">{k}</span><span className="flex-none tabular-nums text-ink">{v}</span></div>);
  const K = "mt-3 font-mono text-[10px] font-bold tracking-[0.1em] text-ink/60";
  const paso = (d: number, l: string, t: string) => <button type="button" aria-label={l} disabled={tasa + d < 50 || tasa + d > 3000} onClick={() => setTasa(tasa + d)} className="grid h-11 w-11 flex-none place-items-center rounded-full border border-ink/[.14] bg-white text-[20px] font-bold disabled:opacity-40">{t}</button>;
  return (
    <Caja k={E2("CUOTA ESTIMADA AL MES", "ESTIMATED MONTHLY PAYMENT")} label="Propiedad · cuota estimada">
      <div className="mt-1 font-display text-[26px] font-extrabold tracking-[-0.03em]" aria-live="polite">{E2(`${usd(c.total)} estimada`, `${usd(c.total)} estimated`)}</div>
      <div className="mt-1.5">
        {linea(E2("Préstamo", "Loan"), usd(c.prestamo))}
        {linea(E2("Impuesto a la propiedad", "Property tax"), usd(c.impuesto))}
        {linea(E2("Seguro de la casa", "Home insurance"), usd(c.seguro))}
        {c.hipotecario > 0 && linea(E2("Seguro hipotecario (con menos del 20 % de enganche)", "Mortgage insurance (with less than 20% down)"), usd(c.hipotecario))}
        {linea(E2("Asociación de vecinos", "HOA dues"), c.asociacion == null ? E2("Pregunta", "Ask") : c.asociacion ? usd(c.asociacion) : E2("No tiene", "None"))}
        {linea(E2("Total estimado al mes", "Estimated monthly total"), usd(c.total), true)}
      </div>
      {c.asociacion == null && <div className="mt-1 text-pretty text-[12px] font-semibold leading-[1.5] text-ink/60">{E2("El anuncio no dice si hay asociación de vecinos. Si la hay, se suma.", "The listing does not say if there is an HOA. If there is one, it adds up.")}</div>}
      <div className={K}>{E2(`ENGANCHE · ${usd(c.enganche)}`, `DOWN PAYMENT · ${usd(c.enganche)}`)}</div>
      <div className="hs mt-1.5 flex gap-1.5 overflow-x-auto">{[...new Set([...ENG, pct0])].sort((a, b) => a - b).map((p) => <span key={p} className="flex flex-none"><Chip variant={pct === p ? "selected" : "filter"} onClick={() => setPct(p)}>{`${p} %`}</Chip></span>)}</div>
      <div className={K}>{E2("TASA AL AÑO", "YEARLY RATE")}</div>
      <div className="mt-1.5 flex items-center gap-3">{paso(-PASO, E2("Bajar la tasa", "Lower the rate"), "−")}<span className="min-w-[72px] text-center text-[16px] font-extrabold tabular-nums">{pc(tasa)}</span>{paso(PASO, E2("Subir la tasa", "Raise the rate"), "+")}</div>
      <div className={K}>{E2("PLAZO", "TERM")}</div>
      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">{plazos.map((m) => <Chip key={m} variant={meses === m ? "selected" : "filter"} onClick={() => setMeses(m)}>{E2(`${m / 12} años`, `${m / 12} years`)}</Chip>)}
        {movido && <button type="button" className="min-h-11 px-2 text-[13px] font-bold underline" onClick={() => { setPct(pct0); setTasa(r.tasaBp); setMeses(r.meses); }}>{E2("Volver a la referencia", "Back to the reference")}</button>}</div>
      <div className="mt-3 text-pretty text-[12px] font-medium leading-[1.5] text-ink/60">
        {E2(`Es un cálculo, no una oferta de préstamo: la tuya depende del prestamista. Tasa de referencia ${pc(r.tasaBp)} a ${r.meses / 12} años (${r.fuente}, ${dia(r.fecha)}). Impuesto y seguro promedio del estado (${r.costosFuente}, ${dia(r.costosFecha)}); los de esta casa pueden ser otros.`,
          `This is a calculation, not a loan offer: yours depends on the lender. Reference rate ${pc(r.tasaBp)} over ${r.meses / 12} years (${r.fuente}, ${dia(r.fecha)}). State average tax and insurance (${r.costosFuente}, ${dia(r.costosFecha)}); this home’s may differ.`)}
      </div>
    </Caja>
  );
}
