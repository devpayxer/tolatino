"use client";
/* C-7c (dibujo pastel-ficha) · «Pasteles a la medida», una sección más del menú con la fila de siempre: el precio dice «Desde» y tocarla abre la hoja para pedir precio. La ficha no cambia en nada más. */
import * as UI from "@tolatino/ui";
import { useRouter } from "next/navigation";
import type { ComponentType } from "react";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { usd } from "@/lib/dinero-comun";
import type { Pastel } from "@/lib/medida";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { MenuItemRow } = UI as unknown as Record<"MenuItemRow", ComponentType<any>>;
export function PastelesPieza({ L, es }: { L: Pastel[]; es: boolean }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), router = useRouter();
  return (
    <section data-pasteles-medida aria-label={E2("Pasteles a la medida", "Custom cakes")}>
      <h2 className="m-0 font-display text-[18px] font-extrabold leading-none tracking-[-0.03em] lg:text-[20px]">{E2("Pasteles a la medida", "Custom cakes")}</h2>
      <div className="mt-2.5 flex flex-col gap-2.5 lg:mt-3 lg:grid lg:grid-cols-2">
        {L.map((p) => { const ir = () => router.push(`/pastel/${p.id}`); return (
          <div key={p.id} className="grid min-w-0"><MenuItemRow lang={es ? "ES" : "EN"} card abre name={es ? p.nombre.es : p.nombre.en || p.nombre.es} desc={E2(`De ${p.min} a ${p.max} porciones. Pide con ${p.lead} ${p.lead === 1 ? "día" : "días"}.`, `${p.min} to ${p.max} servings. Order ${p.lead} ${p.lead === 1 ? "day" : "days"} ahead.`)}
            price={E2(`Desde ${usd(p.desde)}`, `From ${usd(p.desde)}`)} qty={0} image={p.fotos[0]} onOpen={ir} onPlus={ir} /></div>); })}
      </div>
    </section>);
}
