"use client";
/* C-10 (dibujo semana-ficha) · «Comida por semana», un renglón más del menú; tocarlo abre la oferta. La ficha no cambia en nada más. */
import * as UI from "@tolatino/ui";
import { useRouter } from "next/navigation";
import type { ComponentType } from "react";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { usd } from "@/lib/dinero-comun";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { MenuItemRow } = UI as unknown as Record<"MenuItemRow", ComponentType<any>>;
export function SemanaPieza({ negocio, s, es }: { negocio: string; s: { desde: number; tamanos: number[]; dow: number }; es: boolean }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), router = useRouter(), ir = () => router.push(`/semana/${negocio}`);
  const lista = (o: string) => (s.tamanos.length < 2 ? String(s.tamanos[0]) : `${s.tamanos.slice(0, -1).join(", ")} ${o} ${s.tamanos[s.tamanos.length - 1]}`);
  const dia = [E2("los domingos", "Sundays"), E2("los lunes", "Mondays"), E2("los martes", "Tuesdays"), E2("los miércoles", "Wednesdays"), E2("los jueves", "Thursdays"), E2("los viernes", "Fridays"), E2("los sábados", "Saturdays")][s.dow];
  const t = E2("Comida por semana", "Weekly meals");
  return (
    <section data-comida-semana aria-label={t}>
      <h2 className="m-0 font-display text-[18px] font-extrabold leading-none tracking-[-0.03em] lg:text-[20px]">{t}</h2>
      <div className="mt-2.5 flex flex-col gap-2.5 lg:mt-3 lg:grid lg:grid-cols-2">
        <div className="grid min-w-0"><MenuItemRow lang={es ? "ES" : "EN"} card abre name={E2(`${lista("o")} platos a la semana`, `${lista("or")} meals a week`)} desc={E2(`Recoges ${dia}. Saltas o terminas cuando quieras.`, `Pick up on ${dia}. Skip or end anytime.`)}
          price={E2(`Desde ${usd(s.desde)}`, `From ${usd(s.desde)}`)} qty={0} image="/paginas/food-formato-comida-preparada-por-semana.10000e1c.webp" onOpen={ir} onPlus={ir} /></div>
      </div>
    </section>);
}
