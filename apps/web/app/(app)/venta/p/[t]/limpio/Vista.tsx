"use client";
/* 30 dic (LV, MG) · El pedido que apuntó el negocio, con el dibujo aprobado. Solo pinta lo que le da PedidoMano.tsx: el precio, el plazo y a dónde lleva «Pagar» no viven aquí. */
import { BarraLf, FilaLf, Kv, VacioLf } from "@tolatino/ui/limpio-formas";
import type { ReactNode } from "react";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { conCentavos, plata } from "../../../../limpio/dinero";
import { AvisoCorto, RelojLimpio } from "../../../[enlace]/limpio/Vista";
import "../../../[enlace]/limpio/venta.css";

export function PedidoManoLimpio(p: {
  es: boolean; estado: "vivo" | "vencido" | "pagado" | string; entrega: boolean; cuando: string; negocio: string; titulo: string; reloj: string; lineas: { q: number; n: string; cents: number }[]; total: number | null; sub: number; extra: number | null; msg: string | null; ocupado: boolean;
  onPagar: () => void; onVer: () => void; onVolver: () => void;
}) {
  const E2 = (a: string, b: string) => dosIdiomas(p.es, a, b), vivo = p.estado === "vivo", vencido = p.estado === "vencido";
  const boton: ReactNode = vivo ? <button type="button" className="lc-gde" disabled={p.ocupado} onClick={p.onPagar}>{E2("Pagar", "Pay")}</button> : p.estado === "pagado" ? <button type="button" className="lc-gde" onClick={p.onVer}>{E2("Ver mis pedidos", "See my orders")}</button> : null;
  return (
    <div data-lc="" data-pantalla="FOGON-MANO" className="lf-raiz"><div className={`lf-pag ${vencido ? "lf-estrecha" : "lf-media"}`}>
      <BarraLf t={E2("Tu pedido", "Your order")} atrasL={E2("Volver", "Back")} onAtras={p.onVolver} />
      {vencido ? <VacioLf t={E2("Se acabó el tiempo", "Time ran out")} d={E2("Pídele otro al negocio.", "Ask the business for a new one.")} /> : (
        <div className="lf-dosc">
          <div className="lf-izq">
            <h2 className="lf-pn">{p.titulo}</h2><p className="lc-gris">{p.negocio}</p>
            {vivo ? <div className="lf-aire"><RelojLimpio es={p.es} txt={p.reloj} /></div> : null}
            {p.estado === "pagado" ? <p><b>{E2("Ya está pagado.", "Already paid.")}</b></p> : null}
            <div className="lf-gru"><FilaLf i="cal" t={p.cuando} d={p.entrega ? E2("Te lo llevan", "Delivery") : E2("Lo recoges", "Pickup")} /></div>
            <h2>{E2("Lo que lleva", "What’s in it")}</h2>
            {p.lineas.map((l, i) => <div key={i} className="lf-ren"><div><b>{l.q} {l.n}</b><small>{plata(l.cents)}</small></div></div>)}
          </div>
          <aside className="lf-lado">
            <h2>Total</h2>
            <Kv k="Subtotal" v={plata(p.sub)} />
            {p.extra != null ? <Kv k={E2("Impuesto y cargos", "Tax and fees")} v={plata(p.extra)} /> : null}
            <Kv total k="Total" v={p.total == null ? E2("Según la dirección", "Based on address") : conCentavos(plata(p.total))} />
            {boton ? <div className="lf-solo-c">{boton}</div> : null}
          </aside>
        </div>)}
    </div>{boton && !vencido ? <div className="lf-barra">{boton}</div> : null}<AvisoCorto msg={p.msg} /></div>);
}
