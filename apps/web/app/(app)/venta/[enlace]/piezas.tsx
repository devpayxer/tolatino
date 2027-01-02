"use client";
import { pegaSigla } from "@/lib/zona";
/* F-3 (plan docs/diseno/plan/fogon-f3.md) · Piezas que comparten las pantallas del Fogón del cliente (la venta, el pago y el confirmado). Marcado de los dibujos aprobados. */
import * as UI from "@tolatino/ui";
import { fotoFondo } from "@tolatino/ui";
import type { ComponentType } from "react";
import { diaLargo, diaTexto, horaPared } from "@/lib/encargos-comun";

type N = "Button" | "Icon" | "Tag" | "Chip" | "CartLine" | "OrderBar" | "DateStrip" | "TimeSlots" | "StepHeader" | "MenuTile" | "QtyStepper" | "OptionGroup";
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const { Button, Icon, Tag, Chip, CartLine, OrderBar, DateStrip, TimeSlots, StepHeader, MenuTile, QtyStepper, OptionGroup } = UI as unknown as Record<N, ComponentType<any>>;

export const K = "font-mono text-[10px] font-bold tracking-[0.2em] text-ink/60";
export const caja = "rounded-[18px] border border-ink/[.07] bg-white p-[15px]";
export const H2 = "font-display text-[18px] font-extrabold leading-none tracking-[-0.03em] lg:text-[20px]";
export type Bi = { es: string; en: string };
export const tx = (b: Bi | null | undefined, es: boolean) => (b ? (es ? b.es : b.en || b.es) : "");

/* Fechas y horas en la zona de la venta. */
export const ymdDe = (iso: string, tz: string) => new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(iso));
export const horaDe = (iso: string, tz: string) => new Intl.DateTimeFormat("en-US", { timeZone: tz, hour: "numeric", minute: "2-digit" }).format(new Date(iso)).replace(/\u202f/g, " ");
/* «viernes 1, 6:00 PM» · «Friday the 1st, 6:00 PM». */
const ordinal = (n: number) => `${n}${[, "st", "nd", "rd"][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10] ?? "th"}`;
export function momentoLargo(iso: string, tz: string, es: boolean) {
  const d = new Date(`${ymdDe(iso, tz)}T12:00:00Z`), dow = new Intl.DateTimeFormat(es ? "es-US" : "en-US", { timeZone: "UTC", weekday: "long" }).format(d), n = d.getUTCDate();
  return `${dow} ${es ? n : `the ${ordinal(n)}`}, ${horaDe(iso, tz)}`;
}
/* «sáb 2» · «Sat 2». */
export const diaCorto = (ymd: string, es: boolean) => `${tx(diaTexto(ymd), es).split(/[ ,]+/)[0]} ${Number(ymd.slice(8))}`;
export const unir = (l: string[], o: string) => (l.length < 2 ? l.join("") : `${l.slice(0, -1).join(", ")} ${o} ${l[l.length - 1]}`);

export const Foto = ({ src, w, className }: { src: string | null; w: number; className: string }) => <div aria-hidden className={`bg-photo-bg ${className}`} style={src ? { background: `center/cover ${fotoFondo(src, w)}` } : undefined} />;

/* El reloj del apartado, siempre a la vista. */
export const Reloj = ({ es, txt, className = "" }: { es: boolean; txt: string; className?: string }) => (
  <div role="timer" className={`flex items-center gap-2.5 bg-ink/5 px-3.5 py-3 ${className}`}>
    <Icon name="clock" size={16} />
    <span className="min-w-0 flex-1 text-[13px] font-bold">{es ? "Te lo guardamos" : "We’re holding it"}</span>
    <span className="font-mono text-[15px] font-extrabold">{txt}</span>
  </div>);

/* El aviso corto de arriba (el mismo del menú). */
export const Aviso = ({ msg }: { msg: string }) => (
  <div role="status" className="fixed inset-x-4 top-[58px] z-[80] flex items-center gap-[9px] rounded-[13px] bg-ink px-3.5 py-[11px] text-[12.5px] font-bold text-white lg:left-auto lg:right-[30px] lg:top-[130px] lg:w-[372px]">
    <Icon name="info" size={15} color="var(--tl-signal)" strokeWidth={2.4} /><span className="min-w-0 flex-1">{msg}</span>
  </div>);

export const Donde = ({ t, s, boton, onBoton }: { t: string; s: string; boton?: string; onBoton?: () => void }) => (
  <div className="flex items-center gap-[11px]">
    <span className="grid size-9 flex-none place-items-center rounded-[11px] bg-action/10"><Icon name="store" size={17} color="var(--tl-action)" /></span>
    <div className="min-w-0 flex-1"><div className="text-[13.5px] font-bold">{t}</div><div className="mt-0.5 text-[11.5px] font-medium leading-[1.45] text-ink/60">{s}</div></div>
    {boton ? <button type="button" onClick={onBoton} className="inline-flex min-h-11 flex-none items-center text-[12px] font-bold text-action">{boton}</button> : null}
  </div>);

export type Renglon = { q: number; n: string; sum?: string; p: string };
export function Resumen({ es, lineas, cargos, total }: { es: boolean; lineas: Renglon[]; cargos: [string, string][]; total: string | null /* null: no se sabe todavía, no se pinta */ }) {
  return (
    <div className={caja}>
      <div className="font-display text-[16px] font-extrabold leading-none tracking-[-0.02em]">{es ? "Tu pedido" : "Your order"}</div>
      <div className="mt-2">
        {lineas.map((l, i) => (
          <div key={i} className={`flex gap-2.5 py-2.5 ${i ? "border-t border-ink/[.07]" : ""}`}>
            <span className="min-w-5 flex-none font-display text-[12px] font-extrabold leading-[1.4]">{l.q}×</span>
            <div className="min-w-0 flex-1"><div className="text-[13px] font-bold leading-[1.35]">{l.n}</div>{l.sum ? <div className="mt-0.5 text-[11.5px] font-medium leading-[1.4] text-ink/60">{l.sum}</div> : null}</div>
            <span className="flex-none font-mono text-[12.5px] font-bold">{l.p}</span>
          </div>))}
      </div>
      <div className="mt-1.5 flex flex-col gap-[9px] border-t border-line pt-3 text-[12.5px] font-medium text-ink/60">
        {cargos.map(([a, b]) => <div key={a} className="flex justify-between gap-3"><span>{a}</span><span className="font-mono text-ink">{b}</span></div>)}
        {total == null ? null : <><div className="h-px bg-line" />
        <div className="flex items-baseline justify-between"><span className="text-[13.5px] font-bold text-ink">Total</span><span className="font-display text-[20px] font-extrabold leading-none tracking-[-0.02em] text-ink">{total}</span></div></>}
      </div>
    </div>);
}

export type HoraV = { id: string; fecha: string; hora: string; llena: boolean };
/* Cuándo: los días (DateStrip) y las horas (TimeSlots). Una hora llena sale apagada; sin elegir, nada marcado. */
export function Cuando({ es, horas, dia, sel, onDia, onSel, sg = "" }: { sg?: string /* OA · en un pedido ya hecho, la sigla tras cada hora */; es: boolean; horas: HoraV[]; dia: string; sel: string | null; onDia: (f: string) => void; onSel: (id: string) => void }) {
  const DOW = es ? ["DOM", "LUN", "MAR", "MIÉ", "JUE", "VIE", "SÁB"] : ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"], lleno = es ? "Lleno" : "Full";
  const fechas = [...new Set(horas.map((h) => h.fecha))], del = horas.filter((h) => h.fecha === dia);
  const texto = (h: HoraV) => (h.llena ? `${horaPared(h.hora).replace(/ (AM|PM)$/, "")} · ${lleno}` : pegaSigla(horaPared(h.hora), sg));
  return (
    <>
      <div className="mt-[11px] grid min-w-0"><DateStrip days={fechas.map((f) => { const full = horas.filter((h) => h.fecha === f).every((h) => h.llena), d = new Date(`${f}T12:00:00Z`); return { id: f, dow: full ? lleno.toUpperCase() : DOW[d.getUTCDay()], num: String(d.getUTCDate()), off: full }; })}
        selected={dia} onSelect={onDia} /></div>
      {dia ? <div className="mt-3 text-[13.5px] font-bold first-letter:uppercase">{tx(diaLargo(dia), es)}</div> : null}
      <div className="mt-2 grid"><TimeSlots slots={del.map((h) => ({ t: texto(h), taken: h.llena }))} selected={del.filter((h) => h.id === sel).map(texto)[0] ?? ""} onSelect={(t: string) => { const h = del.find((x) => !x.llena && texto(x) === t); if (h) onSel(h.id); }} /></div>
    </>);
}
