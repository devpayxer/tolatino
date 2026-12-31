"use client";
/* 30 dic (MC, MG) · Dos piezas del dibujo aprobado: «Fogones, para otro día» en la lista de Comida y «Tu pedido en marcha» en Inicio. Lo que enseñan lo decide lib/otro-dia.ts.
   Como las ventas con hora de Hotplate (la foto, hasta cuándo se pide y desde cuánto) y el aviso del pedido vivo de DoorDash. */
import { Foto } from "@tolatino/ui";
import { Ic, Riel, Seccion } from "@tolatino/ui/limpio-cliente";
import Link from "next/link";
import type { ReactNode } from "react";
import { dosIdiomas } from "@/lib/dos-idiomas";
import type { EnMarchaV, FogonCiudad } from "@/lib/otro-dia";
import { plata } from "./dinero";
import "./otro-dia.css";

export function FogonesFila({ L, es }: { L: FogonCiudad[]; es: boolean }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  return <Seccion t={E2("Fogones, para otro día", "Fogones, for another day")} data-bloque="otro-dia" data-fogones={String(L.length)}><Riel antes={E2("Anterior", "Previous")} despues={E2("Siguiente", "Next")}>{L.map((f) => (
    <Link key={f.enlace} href={`/venta/${f.enlace}`} prefetch={false} className="od-fog">
      <span>{f.foto ? <Foto src={f.foto} alt="" ancho={448} style={{ width: "100%", height: "100%", objectFit: "cover" }} /> : null}<em>{E2(`Hasta el ${f.hasta.es}`, `Until ${f.hasta.en}`)}</em></span>
      <b>{es ? f.titulo.es : f.titulo.en || f.titulo.es}</b><small>{f.negocio}</small><small>{E2(`Desde ${plata(f.desde)}`, `From ${plata(f.desde)}`)}</small></Link>))}</Riel></Seccion>;
}
export function EnMarcha({ p, es, dib }: { p: EnMarchaV; es: boolean; dib: ReactNode }) {
  return <Link href={`/pedido/${p.numero}`} prefetch={false} className="od-vivo" data-bloque="en-marcha" data-pedido-vivo={p.numero}><span aria-hidden="true">{dib}</span><span><b>{es ? p.t.es : p.t.en}</b><small>{p.negocio}</small></span><Ic n="sig" s={20} /></Link>;
}
