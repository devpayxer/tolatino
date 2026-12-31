"use client";
/* 30 dic (LV, MG) · La página del aviso «Tu banco pide confirmar», con el dibujo nuevo (cliente.limpio). Los textos, la hoja y a dónde lleva salen de ../verificar/VerificarCobro.tsx. */
import type { ReactNode } from "react";
import { BarraLf } from "@tolatino/ui/limpio-formas";
import { dosIdiomas } from "@/lib/dos-idiomas";

export function ConfirmarL({ es, dibujo, t, d, abrir, ir, irT }: { es: boolean; dibujo: ReactNode; t: string; d: string; abrir: (() => void) | null; ir: () => void; irT: string }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  return (
    <main data-lc="" data-pantalla="PAGO-VERIFICAR" className="lf-raiz"><div className="lf-pag lf-media">
      <BarraLf t={E2("Confirmar el pago", "Confirm payment")} atrasL={irT} onAtras={ir} />
      <div className="lf-nada">{dibujo}<h2>{t}</h2><p>{d}</p>
        {abrir ? <button type="button" className="lc-gde" onClick={abrir}>{E2("Confirmar con mi banco", "Confirm with my bank")}</button> : null}
        <button type="button" className={abrir ? "lc-b2" : "lc-gde"} onClick={ir}>{irT}</button></div>
    </div></main>);
}
