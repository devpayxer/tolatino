"use client";
/* La tarjeta del pie: a dónde escribir cuando la ayuda no alcanza. */
import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { dosIdiomas } from "@/lib/dos-idiomas";

export function Pie({ es, conSesion, dib, label }: { es: boolean; conSesion: boolean; dib?: ReactNode; label?: string }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), router = useRouter();
  return <div className="lc-k7y lc-k7y2" data-screen-label={label}>
    <span className="lc-k7yd" aria-hidden="true">{dib}</span>
    <div><h2>{E2("¿No encontraste lo que buscas?", "Didn’t find what you need?")}</h2><p>{E2("Si es sobre un pedido, una cita o un boleto, ábrelo y toca Ayuda. Para lo demás, te contesta una persona.", "If it’s about an order, a booking or a ticket, open it and tap Help. For anything else, a person replies.")}</p></div>
    <div className="lc-k7ya"><button type="button" className="lc-b1" onClick={() => router.push(conSesion ? "/soporte?nuevo=1" : "/soporte")}>{E2("Escríbenos", "Write to us")}</button></div>
  </div>;
}
