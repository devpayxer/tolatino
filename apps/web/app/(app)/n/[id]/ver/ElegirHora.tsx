"use client";
/* El día y la hora de una visita (APP-NEG-EDU-INSCRIPCION con visit, paso 1): los días con horas y, de cada uno, sus horas; las tomadas se ven y no se eligen. La usan «Pedir visita»
   (Visita.tsx) y «Cambiar la hora» de una ya pedida (vis/[num]/cambiar, AUT-53). Solo pinta lo que mandó el servidor. */
import * as UI from "@tolatino/ui";
import type { ComponentType } from "react";
import { diaVis, horaVis, type HoraVis } from "@/lib/visitas-inm-comun";
import { dosIdiomas } from "@/lib/dos-idiomas";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { Chip } = UI as unknown as Record<"Chip", ComponentType<any>>;
const K = "font-mono text-[10px] font-bold tracking-[0.2em] text-ink/60";
export const horaLibre = (h: HoraVis) => h.libres == null || h.libres > 0;

export function ElegirHora({ horas, dia, hora, titulo, es, alDia, alHora }: { horas: HoraVis[]; dia: string | null; hora: string | null; titulo: string; es: boolean; alDia: (d: string) => void; alHora: (id: string) => void }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), dias = [...new Set(horas.map((h) => h.dia))];
  const libresL = (h: HoraVis) => (h.libres == null ? E2("LIBRE", "OPEN") : h.libres ? E2(h.libres === 1 ? "QUEDA 1" : `QUEDAN ${h.libres}`, `${h.libres} LEFT`) : E2("TOMADA", "TAKEN"));
  const opcion = (h: HoraVis) => {
    const sel = hora === h.id, ok = horaLibre(h);
    return (
      <button key={h.id} type="button" role="radio" aria-checked={sel} aria-disabled={!ok} disabled={!ok} onClick={() => alHora(h.id)}
        className={`flex w-full items-center gap-3 rounded-[15px] px-3.5 py-[13px] text-left ${sel ? "border-[1.5px] border-ink bg-white" : "border border-ink/[.1] bg-white"} ${ok ? "" : "opacity-50"}`}>
        <span className={`grid h-[20px] w-[20px] flex-none place-items-center rounded-full ${sel ? "bg-ink" : "border-[1.5px] border-ink/30"}`}>{sel && <span className="h-2 w-2 rounded-full bg-white" />}</span>
        <span className="min-w-0 flex-1 text-[14px] font-bold leading-[1.3]">{horaVis(h.min)}</span>
        <span className="flex-none font-mono text-[10px] font-bold tracking-[0.08em]" style={{ color: ok ? "var(--tl-open-text)" : "rgba(11,14,18,.6)" }}>{libresL(h)}</span>
      </button>
    );
  };
  return (
    <>
      <div className={K}>{titulo.toUpperCase()}</div>
      <div role="radiogroup" aria-label={titulo} className="flex flex-wrap gap-2">{dias.map((d) => <Chip key={d} variant={dia === d ? "selected" : "filter"} role="radio" aria-checked={dia === d} onClick={() => alDia(d)}>{diaVis(d, es)}</Chip>)}</div>
      <div className={K}>{E2("HORA", "TIME")}</div>
      <div role="radiogroup" aria-label={E2("Hora", "Time")} className="flex flex-col gap-2">{horas.filter((h) => h.dia === dia).map(opcion)}</div>
    </>
  );
}
