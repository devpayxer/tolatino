"use client";
/* 30 dic (MG) · «Tu pedido se está tardando», con el dibujo aprobado: qué se puede hacer y qué vuelve. Todo lo dice y lo decide useDecideTarde (../Tarde.tsx) con el servidor. */
import { FilaLf } from "@tolatino/ui/limpio-formas";
import type { ComponentProps } from "react";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { verAviso } from "@/lib/ver-aviso";
import { sinPuntos } from "../../../limpio/dinero";
import { useDecideTarde, type DecideTarde } from "../Tarde";

export function TardeLimpia({ negocio, ...x }: ComponentProps<typeof DecideTarde> & { negocio: string }) {
  const E2 = (a: string, b: string) => dosIdiomas(x.es, a, b), d = useDecideTarde(x), { hacer } = d, n = x.t.nueva;
  return (
    <section data-tarde={d.estado} aria-label={E2("Qué puedes hacer", "What you can do")} className="lf-caja">
      {d.segura ? <><h3>{E2("¿Cancelar el pedido?", "Cancel the order?")}</h3><p className="lc-gris">{sinPuntos(d.vuelve)}</p>
        <button type="button" className="lc-gde" disabled={d.ocupado} onClick={() => void hacer("cancelar")}>{E2("Sí, cancelar", "Yes, cancel")}</button>
        <button type="button" className="lc-b2 lp-anc" disabled={d.ocupado} onClick={() => d.setSegura(false)}>{E2("No, volver", "No, go back")}</button></>
        : <>{d.propone && n ? <FilaLf i="tienda" t={E2(`${negocio} propone otra hora`, `${negocio} suggests another time`)} d={E2(`Tu pedido ${n.es}`, `Your order ${n.en}`)} /> : null}
          {d.frase ? <p className="lc-gris">{sinPuntos(d.frase)}</p> : null}{d.sola ? <p className="lc-gris lf-leg">{d.sola}</p> : null}
          {d.propone ? <button type="button" className="lc-gde" disabled={d.ocupado} onClick={() => void hacer("aceptar")}>{E2("Me sirve", "That works")}</button> : null}
          {d.espera ? <button type="button" className="lc-gde" disabled={d.ocupado} onClick={() => void hacer("esperar")}>{E2("Seguir esperando", "Keep waiting")}</button> : null}
          {x.t.puede ? <button type="button" className="lc-b2 lp-anc" disabled={d.ocupado} onClick={() => d.setSegura(true)}>{d.cobrado ? E2("Cancelar y que me devuelvan todo", "Cancel and refund everything") : E2("Cancelar pedido", "Cancel order")}</button> : null}</>}
      {d.error ? <p role="alert" ref={verAviso} className="lf-err">{d.error}</p> : null}
    </section>);
}
