"use client";
/* 30 dic (LV, MG, MJ) · ¿Cancelar el pedido?, la hoja del dibujo aprobado sobre el pedido (page.tsx lo pinta detrás): primero lo que vuelve, después por qué y los dos botones. Lo que se puede y lo
   que se devuelve lo da Cancelar.tsx con el servidor. */
import { Hoja } from "@tolatino/ui/limpio-cliente";
import { FilaLf, PildoraLf } from "@tolatino/ui/limpio-formas";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { verAviso } from "@/lib/ver-aviso";
import type { PedidoVista } from "@/lib/pedir";
import "../limpio/pedido.css";

export type DatosCancelar = { p: PedidoVista; es: boolean; libre: boolean; t: string; d: string; vuelve: { l: string; v: string; d: string }; box: { t: string; s: string } | null; error: string | null; mots: { k: string; l: string }[]; motivo: string | null; elige: (k: string) => void; enviando: boolean; si: () => void; volver: () => void; escribir: () => void; llamar: (() => void) | null };
export function CancelarNuevo(c: DatosCancelar) {
  const E2 = (a: string, b: string) => dosIdiomas(c.es, a, b), n = c.p.negocio.nombre, x = { cerrarL: E2("Volver al pedido", "Back to order"), onCerrar: c.volver, "data-pantalla": "APP-NEG-PEDIDO-CANCELAR" };
  if (!c.libre) {
    const cocina = c.p.status === "confirmed" && c.p.stage !== "on_the_way" && c.p.stage !== "ready"; // ya la aceptó: solo el negocio la puede cancelar
    return <Hoja {...x} t={cocina ? E2("Ya lo están preparando", "They are already preparing it") : c.box?.t.replace(/\.$/, "") ?? c.t} pie={cocina ? <button type="button" className="lc-gde" onClick={c.escribir}>{E2("Escribirle al negocio", "Message the business")}</button> : <button type="button" className="lc-gde" onClick={c.volver}>{E2("Volver al pedido", "Back to order")}</button>}>
      {cocina ? <p className="lp-can">{E2(`Para cancelarlo ahora, habla con ${n}.`, `To cancel it now, talk to ${n}.`)}{["held", "captured", "partially_refunded"].includes(c.p.pago?.estado ?? "") ? E2(" Si te dice que sí, te devolvemos todo.", " If they say yes, we refund everything.") : ""}</p> : c.box?.s ? <p className="lp-can">{c.box.s}</p> : null}
      {cocina && c.llamar ? <FilaLf i="tel" t={E2("Llamar al negocio", "Call the business")} onClick={c.llamar} /> : null}</Hoja>;
  }
  return <Hoja {...x} t={c.t} pie={<><button type="button" className="lc-b2" onClick={c.volver}>{E2("No, volver", "No, go back")}</button><button type="button" className="lc-gde" disabled={c.enviando} onClick={c.si}>{c.enviando ? E2("Cancelando…", "Cancelling…") : E2("Sí, cancelar", "Yes, cancel")}</button></>}>
    <div className="lf-caja"><div className="lf-kv"><span>{c.vuelve.l}</span><b data-cancelar-total="">{c.vuelve.v}</b></div><p data-que-devuelve className="lc-gris">{c.vuelve.d}</p></div>
    {c.d ? <p className="lf-leg">{c.d}</p> : null}
    <h3>{E2("¿Por qué?", "Why?")} <span className="lc-gris lf-op">{E2("Si quieres", "Optional")}</span></h3><div className="lf-pils">{c.mots.map((m) => <PildoraLf key={m.k} on={c.motivo === m.k} onClick={() => c.elige(m.k)}>{m.l}</PildoraLf>)}</div>
    {c.error ? <p role="alert" ref={verAviso} className="lf-err">{c.error}</p> : null}</Hoja>;
}
