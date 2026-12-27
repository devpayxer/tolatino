"use client";
/* HGR-4 · La garantía del trabajo en «Ayuda con la cita»: hasta cuándo (o cuándo venció) y qué cubre y qué no. La decide el servidor (lib/garantia-reclamo). */
import type { VistaConGarantia } from "@/lib/garantia-reclamo";
import { cubreTexto, fechaGarantia } from "@/lib/garantia-texto";
import { dosIdiomas } from "@/lib/dos-idiomas";

export function CajaGarantia({ v, es }: { v: VistaConGarantia; es: boolean }) {
  const g = v.trabajo, E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  if (!g) return null;
  return (
    <div data-screen-label="Ayuda con la cita · garantía" className="rounded-[18px] border border-ink/[.07] bg-white p-4">
      <div className="font-mono text-[10px] font-bold tracking-[0.18em] text-ink/60">{E2("GARANTÍA DEL TRABAJO", "WORK WARRANTY")}</div>
      <div className="mt-2 text-[14px] font-bold">{g.vigente ? E2(`En garantía hasta el ${fechaGarantia(g.hasta, true)}`, `Under warranty until ${fechaGarantia(g.hasta, false)}`) : E2(`La garantía venció el ${fechaGarantia(g.hasta, true)}`, `The warranty ended on ${fechaGarantia(g.hasta, false)}`)}</div>
      <div className="mt-1.5 text-pretty text-[12.5px] font-medium leading-[1.5] text-ink/60">{cubreTexto(es, g)}</div>
    </div>);
}
