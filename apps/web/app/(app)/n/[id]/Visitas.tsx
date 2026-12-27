"use client";
/* DO-7 · En cuántas visitas va un tratamiento de Doctores (dental, sobre todo) y qué se hace y cuánto cuesta en cada una: lo dice el consultorio (lib/salud-compat.ts · fasesDe).
   La misma pieza en el servicio y antes de enviar. La app no calcula ni cobra: es lo que ellos calculan sin seguro. */
import type { Fase } from "@/lib/salud-compat";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { usd } from "@/lib/dinero-comun";

export function Visitas({ fases, conSeguro, es }: { fases: Fase[]; conSeguro: boolean; es: boolean }) {
  if (fases.length < 2) return null;
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), precio = fases.some((f) => f.cents > 0); // sin ninguno dicho (o gratis, o no atienden sin seguro) solo se dice qué se hace
  return (
    <div data-pieza="visitas" className="rounded-[18px] border border-ink/[.07] bg-white p-4">
      <div className="font-mono text-[10px] font-bold tracking-[0.2em] text-ink/60">{E2(`EN ${fases.length} VISITAS`, `IN ${fases.length} VISITS`)}{precio && conSeguro ? E2(" · SIN SEGURO", " · UNINSURED") : ""}</div>
      <ol className="mt-1 flex flex-col">{fases.map((f, i) => (
        <li key={i} className={`flex items-baseline justify-between gap-3 py-2.5 text-[13px] leading-[1.45] ${i ? "border-t border-ink/[.07]" : ""}`}>
          <span className="min-w-0 text-pretty font-medium text-ink/75">{`${i + 1}. ${E2(f.es, f.en || f.es)}`}</span>
          {precio && <span className="flex-none font-bold">{f.cents > 0 ? usd(f.cents) : E2("Pregunta el precio", "Ask the price")}</span>}
        </li>))}</ol>
      <div className="mt-1.5 text-pretty text-[12px] font-medium leading-[1.5] text-ink/60">
        {!precio ? E2("Pueden cambiar cuando te examinen.", "They may change once they examine you.")
          : conSeguro ? E2("Es lo que calculan sin seguro y puede cambiar cuando te examinen. Se paga allá. Si vas sin seguro, tienes derecho a pedir el estimado por escrito.", "This is their estimate without insurance and it may change once they examine you. You pay there. If you are uninsured, you have the right to ask for the estimate in writing.")
          : E2("Es lo que calculan y puede cambiar cuando la examinen. Se paga allá.", "This is their estimate and it may change after the exam. You pay there.")}
      </div>
    </div>
  );
}
