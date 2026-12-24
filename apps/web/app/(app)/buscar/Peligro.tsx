"use client";
/* Hogar H-2, pieza 6 · Lo peligroso en Buscar («huele a gas», «chispas», «humo», «alarma de monóxido»): primero la línea del 911 —la misma nota de Emergencia en casa, que nunca se
   suaviza—, llamar, y la urgencia de To'Latino. Va arriba de las sugerencias, del desplegable y de los resultados. Compuesto con el sistema de diseño. */
import * as UI from "@tolatino/ui";
import type { ComponentType } from "react";

export type PeligroBuscar = { linea: string; href: string | null };
type N = "Icon" | "Button";
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { Icon, Button } = UI as unknown as Record<N, ComponentType<any>>;

export function Peligro({ p, es, ir }: { p: PeligroBuscar; es: boolean; ir: (href: string) => void }) {
  return (
    <div role="note" data-screen-label="APP-BUSCAR · peligro" className="flex flex-col gap-3 rounded-[14px] bg-danger/[.09] px-3.5 py-3">
      <span className="flex items-start gap-2.5"><span className="grid flex-none pt-px"><Icon name="warning" size={16} color="var(--tl-danger)" /></span><span className="text-pretty text-left text-[13px] font-extrabold leading-[1.4] text-danger">{p.linea}</span></span>
      <span className="flex flex-wrap gap-2">
        <Button size="md" variant="danger" icon="phone" onClick={() => { location.href = "tel:911"; }}>{es ? "Llamar al 911" : "Call 911"}</Button>
        {p.href && <Button size="md" variant="secondary" icon="home" onClick={() => ir(p.href!)}>{es ? "Emergencia en casa" : "Home emergency"}</Button>}
      </span>
    </div>
  );
}
