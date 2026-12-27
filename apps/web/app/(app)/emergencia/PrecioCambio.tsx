"use client";
/* La salida de una urgencia subió desde que la persona la vio (al pedirla o al mandarla otra vez): no se mandó nada; se enseña el precio de ahora y se pregunta. Como Uber, que pide confirmar
   si el precio cambió, y como HONK y Urgent.ly, que cierran el precio antes de mandar la grúa. Sin nombres de negocios: solo cuántos y entre qué precios (lo dice el servidor). Sin `antes` (una pedida antes de guardar lo que vio) no se dice que cambió: se confirma el de hoy. */
import * as UI from "@tolatino/ui";
import { useEffect, useRef, type ComponentType } from "react";
import type { PrecioCambio as Precio } from "@/lib/urgencia-ronda";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { usd } from "@/lib/dinero-comun";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { Icon, Button } = UI as unknown as Record<"Icon" | "Button", ComponentType<any>>;
export const rangoSalida = (x: { lo: number; hi: number }) => (x.lo === x.hi ? usd(x.lo) : `${usd(x.lo)}–${usd(x.hi)}`);

export function PrecioCambio({ p, es, ocupado, onSi, onNo }: { p: Precio; es: boolean; ocupado: boolean; onSi: () => void; onNo: () => void }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), r = rangoSalida(p), caja = useRef<HTMLDivElement>(null);
  // En computadora la pregunta sale al final de la página: se trae a la vista, con sus dos botones.
  useEffect(() => { void caja.current?.scrollIntoView({ block: "nearest" }); }, [p]); // con llaves: hay navegadores donde devuelve una promesa, y un efecto no puede devolverla
  return (
    <div ref={caja} role="alert" data-pieza="precio-cambio" className="rounded-[18px] border border-ink/[.07] bg-white p-4">
      <div className="flex items-start gap-3">
        <span className="grid h-10 w-10 flex-none place-items-center rounded-[13px] bg-pro/20"><Icon name="dollar" size={18} color="var(--tl-pro-ink)" strokeWidth={2.2} /></span>
        <div className="min-w-0 flex-1">
          <div className="font-mono text-[9.5px] font-bold tracking-[0.14em] text-pro-ink">{p.antes != null ? E2("EL PRECIO CAMBIÓ", "THE PRICE CHANGED") : E2("CONFIRMA EL PRECIO", "CONFIRM THE PRICE")}</div>
          <div className="mt-1 font-display text-[19px] font-extrabold leading-[1.15] tracking-[-0.03em]">{p.lo === p.hi ? E2("La salida ahora es", "The call-out is now") : E2("La salida ahora va de", "The call-out now ranges")} <span className="whitespace-nowrap">{r}</span></div>
          <p className="m-0 mt-1.5 text-pretty text-[12.5px] font-medium leading-[1.5] text-ink/70">{`${p.antes != null ? `${E2(`Lo más que habías visto era ${usd(p.antes)}.`, `The most you had seen was ${usd(p.antes)}.`)} ` : ""}${p.n === 1 ? E2("Puede ir 1 negocio Pro 24/7.", "1 Pro 24/7 business can come.") : E2(`Pueden ir ${p.n} negocios Pro 24/7.`, `${p.n} Pro 24/7 businesses can come.`)} ${E2("Todavía no se ha mandado nada.", "Nothing has been sent yet.")}`}</p>
        </div>
      </div>
      <div className="mt-3 grid gap-2"><Button block variant="danger" icon="warning" disabled={ocupado} onClick={onSi}>{ocupado ? E2("Enviando…", "Sending…") : E2("Mandarla con este precio", "Send it at this price")}</Button>
        <Button block variant="secondary" icon="close" disabled={ocupado} onClick={onNo}>{E2("Ahora no", "Not now")}</Button></div>
    </div>
  );
}
