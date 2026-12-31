"use client";
/* 30 dic (MG) · «Tu pedido se está tardando», con el dibujo aprobado: qué se puede hacer y qué vuelve. Todo lo dice y lo decide useDecideTarde (../Tarde.tsx) con el servidor. */
import { Hoja } from "@tolatino/ui/limpio-cliente";
import type { ComponentProps } from "react";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { verAviso } from "@/lib/ver-aviso";
import { conCentavos, sinPuntos } from "../../../limpio/dinero";
import { Dice } from "./Vista";
import { aLas } from "@/lib/pedido-tarde-comun";
import { useDecideTarde, type DecideTarde } from "../Tarde";

export function TardeLimpia({ negocio, ...x }: ComponentProps<typeof DecideTarde> & { negocio: string }) {
  const E2 = (a: string, b: string) => dosIdiomas(x.es, a, b), d = useDecideTarde(x), { hacer } = d, n = x.t.nueva;
  return <>
    <section data-tarde={d.estado} aria-label={E2("Qué puedes hacer", "What you can do")} className="lf-caja lp-prop">
      {d.propone && n ? <Dice t={E2(`${negocio} propone otra hora`, `${negocio} suggests another time`)} d={E2(`Tu pedido ${n.es}`, `Your order ${n.en}`)} /> : null}
      {!d.propone && !x.t.puede && d.frase ? <p className="lc-gris">{sinPuntos(d.frase)}</p> : null}
      {d.propone ? <button type="button" className="lc-gde" disabled={d.ocupado} onClick={() => void hacer("aceptar")}>{E2("Me sirve", "That works")}</button> : null}
      {d.espera ? <button type="button" className="lc-gde" disabled={d.ocupado} onClick={() => void hacer("esperar")}>{E2("Seguir esperando", "Keep waiting")}</button> : null}
      {x.t.puede ? <button type="button" className="lc-b2 lp-anc" disabled={d.ocupado} onClick={() => d.setSegura(true)}>{d.cobrado ? E2("Cancelar y que me devuelvan todo", "Cancel and refund everything") : E2("Cancelar pedido", "Cancel order")}</button> : null}
      {d.sola ? <p className="lf-leg">{d.sola}</p> : d.propone ? <p className="lf-leg">{E2("Si no contestas, seguimos pendientes y te avisamos.", "If you don’t answer, we keep an eye on it and let you know.")}{x.t.sola && !x.t.dd ? E2(` Si no llega a estar, se cancela solo ${aLas(x.t.sola).es} y te devolvemos todo.`, ` If it is still not ready, it is cancelled automatically ${aLas(x.t.sola).en} and we refund everything.`) : ""}</p> : null}
      {d.error && !d.segura ? <p role="alert" ref={verAviso} className="lf-err">{d.error}</p> : null}
    </section>
      {d.segura ? <Hoja t={E2("¿Cancelar el pedido?", "Cancel the order?")} cerrarL={E2("Cerrar", "Close")} onCerrar={() => d.setSegura(false)}
        pie={<><button type="button" className="lc-b2" disabled={d.ocupado} onClick={() => d.setSegura(false)}>{E2("No, volver", "No, go back")}</button><button type="button" className="lc-gde" disabled={d.ocupado} onClick={() => void hacer("cancelar")}>{E2("Sí, cancelar", "Yes, cancel")}</button></>}>
        <div className="lf-caja"><div className="lf-kv"><span>{d.cobrado ? E2("Te devolvemos", "We refund") : E2("Se te cobra", "You are charged")}</span><b>{d.cobrado ? conCentavos(x.pago!.queda ?? x.pago!.monto) : "$0"}</b></div>
          <p className="lc-gris">{d.cobrado ? E2(`A tu ${sinPuntos(x.pago!.tarjeta ?? "tarjeta")}, en 3 a 5 días hábiles.`, `To your ${sinPuntos(x.pago!.tarjeta ?? "card")}, in 3 to 5 business days.`) : sinPuntos(d.vuelve)}</p></div>
        {d.error ? <p role="alert" ref={verAviso} className="lf-err">{d.error}</p> : null}</Hoja> : null}
  </>;
}
