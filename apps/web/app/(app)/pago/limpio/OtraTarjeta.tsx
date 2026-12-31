"use client";
/* 30 dic (LV, MG) · «Elige otra tarjeta», con el dibujo aprobado. Cuánto, con cuál y cobrar lo sigue haciendo OtraTarjeta.tsx: aquí solo se pinta. */
import { AvisoLf, DiceLf, FilaLf } from "@tolatino/ui/limpio-formas";
import type { ComponentProps } from "react";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { verAviso } from "@/lib/ver-aviso";
import { OtraTarjeta, type VistaOtra } from "../OtraTarjeta";
import { TarjetasLimpias } from "./Tarjetas";

function Vista(v: VistaOtra) {
  const E2 = (a: string, b: string) => dosIdiomas(v.es, a, b);
  if (v.hecho) return <div role="status" className="lf-aviso" data-tono="ok"><b>{v.hecho}</b></div>;
  return (
    <div data-otra-tarjeta className="lf-caja"><h3>{E2("Elige otra tarjeta", "Choose another card")}</h3><p className="lc-gris">{v.dice}</p>
      {v.error ? <AvisoLf tono="ro" alerta caja={verAviso} t={v.error} /> : null}
      {v.tarjeta ? <FilaLf i="tarj" t={v.tarjeta} der={<DiceLf>{E2("Cambiar", "Change")}</DiceLf>} onClick={v.elegir} /> : null}
      <button type="button" className="lc-gde lf-aire" disabled={v.ocupado} onClick={v.seguir}>{v.boton}</button>{v.hojas}</div>);
}
export const OtraTarjetaVista = (p: ComponentProps<typeof OtraTarjeta>) => <OtraTarjeta {...p} Vista={Vista} Hojas={TarjetasLimpias} />;
