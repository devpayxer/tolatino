"use client";
/* El marco de finalizar pedido y de pedido (teléfono: una columna y barra abajo; computadora: dos columnas), como en los dibujos. */
import type { ReactNode } from "react";
import { useAncho } from "@/app/_ancho/Ancho";
import { Icon } from "./piezas";

export function Marco({ es, titulo, sub, volver, atras, izq, der, barra, pantalla }: { es: boolean; titulo: string; sub: string; volver: () => void; atras: string /* a dónde se vuelve, en computadora */; izq: ReactNode; der: ReactNode; barra?: ReactNode; pantalla: string }) {
  const desk = useAncho() >= 1024;
  if (!desk) return (
    <div data-pantalla={pantalla} className="min-h-dvh bg-paper pb-[120px]">
      <div className="sticky top-[57px] z-20 flex items-center gap-3 border-b border-ink/[.07] bg-white px-4 py-3">
        <button type="button" aria-label={es ? "Volver" : "Back"} onClick={volver} className="grid size-11 flex-none place-items-center rounded-[13px] bg-ink/5"><Icon name="chevronLeft" size={18} strokeWidth={2} /></button>
        <div className="min-w-0 flex-1">
          <div className="font-display text-[17px] font-extrabold leading-none tracking-[-0.03em]">{titulo}</div>
          <div className="mt-[5px] truncate font-mono text-[9.5px] font-semibold uppercase tracking-[0.06em] text-ink/60">{sub}</div>
        </div>
      </div>
      <div className="flex flex-col gap-3 px-4 pt-4">{izq}{der}</div>
      {barra ? <div className="fixed inset-x-0 bottom-0 z-30 grid border-t border-ink/[.08] bg-white px-4 pb-5 pt-3">{barra}</div> : null}
    </div>);
  return (
    <div data-pantalla={pantalla} className="min-h-dvh bg-paper px-[30px] pb-[60px] pt-[22px]">
      <div className="mx-auto max-w-[1180px]">
        <button type="button" onClick={volver} className="inline-flex min-h-11 items-center gap-1.5 text-[13px] font-bold text-action"><Icon name="chevronLeft" size={16} />{atras}</button>
        <h1 className="m-0 mt-2 font-display text-[32px] font-extrabold leading-none tracking-[-0.045em]">{titulo}</h1>
        <div className="mt-[9px] font-mono text-[11px] font-semibold uppercase tracking-[0.06em] text-ink/60">{sub}</div>
        <div className="mt-6 grid grid-cols-[minmax(0,1fr)_372px] items-start gap-x-12">
          <div className="flex min-w-0 flex-col gap-3.5">{izq}</div>
          <aside className="flex flex-col gap-3">{der}{barra ? <div className="grid">{barra}</div> : null}</aside>
        </div>
      </div>
    </div>);
}
