"use client";
/* 23 dic (Hogar H-1b) · El pie de «Tu dinero» en una cita cerrada de Auto o de Hogar: lo que pagaste en total, lo que falta (solo si falta algo) y de dónde salió. Los montos vienen hechos del
   servidor (lib/cita-recibo.ts); aquí solo se muestran. `nota`: sin la explicación, cuando las filas de arriba ya la dicen. `rebaja`: su línea, donde no hay desglose del estimado. */
import dynamic from "next/dynamic";
import { usd as dinero } from "@/lib/dinero-comun";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { reciboCitaTxt, type ComoPago } from "@/lib/pago-local";
import type { ReciboCita as Recibo } from "@/lib/cita-recibo";

const ReciboLimpio = dynamic(() => import("./limpio/Piezas").then((m) => m.ReciboLimpio), { loading: () => null });

export function ReciboCita({ es, r, como, negocio, mas = "", nota = true, rebaja = 0, limpio = false }: { limpio?: boolean; es: boolean; r: Recibo; como: ComoPago | null; negocio: string; mas?: string; nota?: boolean; rebaja?: number }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  if (limpio) return <ReciboLimpio es={es} r={r} como={como} negocio={negocio} mas={mas} nota={nota} rebaja={rebaja} />;
  return (
    <div data-screen-label="Cita · lo que pagaste" className="mt-3 border-t border-ink/[.08] pt-3">
      {rebaja > 0 && <div className="mb-3 flex gap-2.5 text-[12.5px] font-semibold leading-snug text-ink/70"><span className="min-w-0 flex-1">{E2("Rebaja acordada", "Agreed discount")}</span><span className="font-extrabold text-ink">{`−${dinero(rebaja)}`}</span></div>}
      <div className="flex flex-col gap-2">
        {[[E2("PAGASTE EN TOTAL", "YOU PAID IN TOTAL"), r.pagado], ...(r.porPagar ? [[E2("POR PAGAR", "LEFT TO PAY"), r.porPagar]] : [])].map(([k, v]) => (
          <div key={k} className="flex items-baseline gap-2.5"><span className="flex-1 font-mono text-[9.5px] font-bold tracking-[0.12em] text-ink/60">{k}</span><span className="font-display text-[20px] font-extrabold leading-none">{dinero(Number(v))}</span></div>))}
      </div>
      {nota && <div className="mt-2 text-pretty text-[12px] font-medium leading-[1.5] text-ink/60">{`${reciboCitaTxt(es, r, como, negocio)}${mas}`}</div>}
    </div>
  );
}
