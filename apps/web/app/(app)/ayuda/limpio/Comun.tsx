"use client";
/* La tarjeta del pie: a dónde escribir cuando la ayuda no alcanza. */
import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { dosIdiomas } from "@/lib/dos-idiomas";

export function Pie({ es, t, conSesion, dib, buscar, label }: { es: boolean; t: string; conSesion: boolean; dib?: ReactNode; buscar?: boolean; label?: string }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), router = useRouter();
  return <div className="lc-k7y lc-k7y2" data-screen-label={label}>
    <span className="lc-k7yd" aria-hidden="true">{dib}</span>
    <div><h2>{t}</h2><p>{E2("Si es sobre un pedido, una cita o un boleto, ábrelo y toca Ayuda: el negocio te responde y To’Latino lo revisa. Para lo demás, te contesta una persona del equipo.", "If it’s about an order, a booking or a ticket, open it and tap Help: the business replies and To’Latino reviews it. For anything else, a person on the team replies.")}</p></div>
    <div className="lc-k7ya"><button type="button" className="lc-b1" onClick={() => router.push(conSesion ? "/soporte?nuevo=1" : "/soporte")}>{E2("Escríbenos", "Write to us")}</button>
      {buscar ? <button type="button" className="lc-b2" onClick={() => router.push("/ayuda")}>{E2("Buscar en la ayuda", "Search help")}</button> : null}</div>
  </div>;
}
