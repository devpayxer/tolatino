"use client";
/* 30 dic (LV, MG) · El pedido que apuntó el negocio, con el dibujo aprobado. Solo pinta lo que le da PedidoMano.tsx: el precio, el plazo y a dónde lleva «Pagar» no viven aquí. */
import { BarraLf, FilaLf, Kv } from "@tolatino/ui/limpio-formas";
import type { ReactNode } from "react";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { conCentavos, plata } from "../../../../limpio/dinero";
import { AvisoCorto, RelojLimpio } from "../../../[enlace]/limpio/Vista";
import "../../../[enlace]/limpio/venta.css";
import "../../../../pastel/limpio/pastel.css";

export function PedidoManoLimpio(p: {
  es: boolean; estado: "vivo" | "vencido" | "pagado" | string; entrega: boolean; cuando: string; negocio: string; titulo: string; reloj: string; lineas: { q: number; n: string; cents: number }[]; total: number | null; sub: number; extra: number | null; msg: string | null; ocupado: boolean;
  negocioId: string; dib: ReactNode; onPagar: () => void; onVer: () => void; onVolver: () => void;
}) {
  const E2 = (a: string, b: string) => dosIdiomas(p.es, a, b), vivo = p.estado === "vivo", vencido = p.estado === "vencido";
  const h1 = vivo ? E2("Te falta pagar", "You still need to pay") : vencido ? E2("Se acabó el tiempo", "Time ran out") : E2("Ya está pagado", "Already paid");
  const d = vivo ? E2(`${p.negocio} te lo apuntó. ${p.entrega ? "Te lo llevan" : "Lo recoges"} el ${p.cuando.replace(/^./, (x) => x.toLowerCase())}.`, `${p.negocio} wrote it down for you. ${p.entrega ? "Delivery" : "Pickup"}: ${p.cuando}.`) : vencido ? E2("No se cobró nada. Pídele otro al negocio.", "Nothing was charged. Ask the business for a new one.") : E2("Lo ves en tus pedidos.", "You can see it in your orders.");
  const escribe = `/cuenta/mensajes/${p.negocioId}`;
  return (
    <div data-lc="" data-pantalla="FOGON-MANO" className="lf-raiz"><div className="lf-pag lf-media">
      <BarraLf t={E2("Tu pedido", "Your order")} atrasL={E2("Volver", "Back")} onAtras={p.onVolver} />
      <div className="lf-dosc">
        <div className="lf-izq">
          <div className="es-cotc"><span className="es-dib">{p.dib}</span><div><small>{p.titulo}</small><h2>{h1}</h2><p>{d}</p></div></div>
          {vivo ? <div className="lf-aire"><RelojLimpio es={p.es} txt={p.reloj} /></div> : null}
          <div className="es-deci">{vivo ? <button type="button" className="lc-gde lf-reparte" disabled={p.ocupado} onClick={p.onPagar}><span>{E2("Pagar", "Pay")}</span>{p.total == null ? null : <span>{conCentavos(plata(p.total))}</span>}</button>
            : vencido ? <a className="lc-gde" href={escribe}>{E2("Escribirle al negocio", "Message the business")}</a> : <button type="button" className="lc-gde" onClick={p.onVer}>{E2("Ver mis pedidos", "See my orders")}</button>}</div>
          <div className="lf-acc">{vencido ? null : <FilaLf i="msj" t={E2("Escribir al negocio", "Message the business")} href={escribe} />}<FilaLf i="ayu" t={E2("Ayuda", "Help")} href="/ayuda" /></div>
        </div>
        <aside className="lf-lado">
          <h2>{p.negocio}</h2>
          {p.lineas.map((l, i) => <Kv key={i} k={`${l.q} ${l.n}`} v={conCentavos(plata(l.cents))} />)}
          <hr className="lf-kvl" />
          <Kv k={E2("Comida", "Food")} v={conCentavos(plata(p.sub))} />
          {p.extra != null ? <Kv k={E2("Servicio e impuesto", "Service and tax")} v={conCentavos(plata(p.extra))} /> : null}
          <Kv total k="Total" v={p.total == null ? E2("Según la dirección", "Based on address") : conCentavos(plata(p.total))} />
          {p.estado === "pagado" ? null : <p className="lf-leg">{vencido ? E2("No se cobró nada.", "Nothing was charged.") : E2("Todavía no se cobra.", "Not charged yet.")}</p>}
        </aside>
      </div>
    </div><AvisoCorto msg={p.msg} /></div>);
}
