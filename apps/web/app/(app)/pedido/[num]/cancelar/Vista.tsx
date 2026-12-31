"use client";
/* 30 dic (LV, MG) · ¿Cancelar el pedido?, con el dibujo aprobado: primero lo que vuelve, después por qué y los dos botones. Lo que se puede y lo que se devuelve lo da Cancelar.tsx con el servidor. */
import { AvisoLf, BarraLf, PildoraLf } from "@tolatino/ui/limpio-formas";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { verAviso } from "@/lib/ver-aviso";
import type { PedidoVista } from "@/lib/pedir";
import { conCentavos, sinPuntos } from "../../../limpio/dinero";
import { CuentaPedido } from "../limpio/Cuenta";

export type DatosCancelar = { p: PedidoVista; es: boolean; libre: boolean; t: string; d: string; vuelve: { l: string; v: string; d: string }; box: { t: string; s: string } | null; error: string | null; mots: { k: string; l: string }[]; motivo: string | null; elige: (k: string) => void; enviando: boolean; siL: string; noL: string; si: () => void; volver: () => void };
export function CancelarNuevo(c: DatosCancelar) {
  const E2 = (a: string, b: string) => dosIdiomas(c.es, a, b);
  const botones = c.libre ? <><button type="button" className="lc-b2" onClick={c.volver}>{c.noL}</button><button type="button" className="lc-gde" disabled={c.enviando} onClick={c.si}>{c.enviando ? E2("Cancelando…", "Cancelling…") : c.siL}</button></>
    : <button type="button" className="lc-gde" onClick={c.volver}>{E2("Volver al pedido", "Back to order")}</button>;
  return (
    <div data-lc="" data-pantalla="APP-NEG-PEDIDO-CANCELAR" className="lf-raiz"><div className="lf-pag lf-estrecha"><BarraLf t={E2(`Pedido #${c.p.numero}`, `Order #${c.p.numero}`)} atrasL={E2("Volver al pedido", "Back to order")} onAtras={c.volver} />
      <h2 className="lf-gran">{c.t}</h2><p className="lc-gris">{c.libre ? c.d : c.p.negocio.nombre}</p>
      {c.error && c.libre ? <AvisoLf tono="ro" alerta caja={verAviso} t={c.error} /> : null}
      {c.box ? <AvisoLf tono="av" t={c.box.t} d={c.box.s || undefined} /> : null}
      {c.libre ? <>
        <div className="lf-caja"><div className="lf-kv"><span>{c.vuelve.l}</span><b data-cancelar-total="">{conCentavos(c.vuelve.v)}</b></div>{c.vuelve.d ? <p data-que-devuelve className="lc-gris">{sinPuntos(c.vuelve.d)}</p> : null}</div>
        <section><h3>{E2("¿Por qué?", "Why?")} <span className="lc-gris lf-op">{E2("Si quieres", "Optional")}</span></h3><div className="lf-pils">{c.mots.map((m) => <PildoraLf key={m.k} on={c.motivo === m.k} onClick={() => c.elige(m.k)}>{m.l}</PildoraLf>)}</div></section>
        <section><h3>{E2("Tu pedido", "Your order")}</h3><CuentaPedido p={c.p} es={c.es} /></section></> : null}
        <div className="lf-solo-c"><div className="lf-dosbot">{botones}</div></div>
      </div>
      <div className="lf-barra" data-screen-label="Ayuda · barra"><div className="lf-dosbot">{botones}</div></div>
    </div>);
}
