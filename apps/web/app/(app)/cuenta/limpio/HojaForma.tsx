"use client";
/* 31 dic (MJ) · Una hoja para llenar con los mismos bloques de Mi cuenta. El botón de guardar es el primero de sus acciones y va al pie; «Volver» es la equis. Lo que pasa al guardar sigue en su pantalla. */
import { Hoja } from "@tolatino/ui/limpio-cliente";
import type { ReactNode } from "react";
import { dosIdiomas } from "@/lib/dos-idiomas";
import type { Bloque } from "../Marco";
import { PiezaLimpia } from "./MarcoLimpio";

export function HojaForma({ t, es, cerrar, bloques, children, etiqueta = "Mi cuenta · hoja" }: { t: string; es: boolean; cerrar: () => void; bloques: (Bloque | false | null)[]; children?: ReactNode; etiqueta?: string }) {
  const L = bloques.filter((b): b is Bloque => !!b), si = L.flatMap((b) => (b.type === "acts" ? b.btns.filter((x) => x[1] === "primary") : []))[0];
  return (
    <Hoja t={t} cerrarL={dosIdiomas(es, "Cerrar", "Close")} onCerrar={cerrar} data-screen-label={etiqueta} pie={si ? <button type="button" className="lc-gde" disabled={!!si[4]} onClick={si[3]}>{si[0]}</button> : undefined}>
      <div className="cl-hf">{L.map((b, i) => (b.type === "acts" ? null : <PiezaLimpia key={i} b={b} es={es} />))}{children}</div>
    </Hoja>);
}
