"use client";
/* 30 dic (MG) · Eventos en la página nueva: cada fecha viva del negocio; al tocarla abre la ficha del evento (lo decide el servidor, como en Eventos.tsx). */
import Link from "next/link";
import "./resenas.css";
import { fotoFondo } from "@tolatino/ui";
import { Ic } from "@tolatino/ui/limpio-cliente";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { dinero } from "@/lib/evt-comun";
import type { TarjetaEvt } from "@/lib/evt-publico";
import { enFrase } from "./Comun";

export function PestEventos({ eventos, es }: { eventos: TarjetaEvt[]; es: boolean }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  return (
    <div data-screen-label="Ficha · eventos">
      <div className="lcr-evs">{eventos.map((x) => <Link key={x.fecha} className="lcr-evf" data-evento={x.id} href={x.href} prefetch={false}>
        <i style={x.img ? { backgroundImage: fotoFondo(x.img, 112) } : undefined} />
        <span>{x.tag && x.tag.k !== "gratis" && x.tag.k !== "hoy" ? <em>{enFrase(x.tag.t)}</em> : null}<b>{x.title}</b><small>{enFrase(x.cuando)}</small><small>{x.free ? E2("Gratis", "Free") : x.desde != null ? `${E2("Desde", "From")} ${dinero(x.desde)}` : E2("Con boletos", "Ticketed")}</small></span>
        <Ic n="sig" s={20} /></Link>)}</div>
    </div>
  );
}
