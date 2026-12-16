"use client";
/* 16 dic · «Abierto ahora» del Inicio, opción A del fundador (fila limpia; comparada con Yelp, DoorDash y Uber Eats): foto, nombre en una sola línea con su
   sello, «★ 4.4 · 0.4 mi · Cafetería», «Abierto · hasta 9 PM» en verde y, abajo, lo que ofrece como chips con icono (pickup, delivery, cita, sin cita).
   Sin botón a la derecha: en el teléfono el nombre ya no se parte. Toda la fila abre la página del negocio. */
import * as UI from "@tolatino/ui";
import type { ComponentType } from "react";
import { dosIdiomas } from "@/lib/dos-idiomas";
import type { Fila } from "@/lib/directorio";

type N = "Icon" | "Chip" | "Placeholder";
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { Icon, Chip, Placeholder } = UI as unknown as Record<N, ComponentType<any>>;

export function AbiertoFila({ o, es, onClick }: { o: Fila; es: boolean; onClick: () => void }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const srv = o.servicios ?? (o.slot ? [{ t: o.slot, icon: "clock" }] : []);
  return (
    <div role="link" tabIndex={0} data-negocio={o.id} onClick={onClick} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onClick(); } }}
      className="flex min-w-0 cursor-pointer flex-col gap-3 rounded-[18px] border border-ink/[.07] bg-white p-3.5">
      <div className="flex min-w-0 gap-3.5">
        <Placeholder width={72} height={72} radius={14} image={o.image} />
        <div className="flex min-w-0 flex-1 flex-col justify-center gap-[3px]">
          <div className="flex min-w-0 items-center gap-[5px]">
            <span className="truncate text-[15px] font-bold text-ink">{o.name}</span>
            {o.verified ? <span className="inline-flex flex-none" aria-label={E2("Verificado", "Verified")}><Icon name="shield" size={16} color="var(--tl-open)" /></span> : null}
          </div>
          <span className="truncate text-[12.5px] font-semibold text-ink/60">{o.linea ?? o.meta}</span>
          <span className="text-[12.5px] font-bold text-open-text">{o.cierra ? E2(`Abierto · hasta ${o.cierra}`, `Open · until ${o.cierra}`) : E2("Abierto ahora", "Open now")}</span>
        </div>
      </div>
      {srv.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {srv.map((s) => <Chip key={s.t} variant="slot" style={{ gap: 5 }}><Icon name={s.icon} size={14} strokeWidth={1.9} color="var(--tl-open-text)" />{s.t}</Chip>)}
        </div>
      )}
    </div>
  );
}
