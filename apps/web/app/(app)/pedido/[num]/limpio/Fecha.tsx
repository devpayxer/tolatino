"use client";
/* 30 dic (LV, MG) · El pedido con fecha del dibujo aprobado: el de una venta (Fogón) y el de una parada de camión (interruptor cliente.limpio). Solo pinta: qué se dice, los plazos y lo que se puede
   hacer llegan ya decididos de FogonListo.tsx y CamionPedido.tsx, los mismos que pintan la pantalla de hoy. */
import { Hoja } from "@tolatino/ui/limpio-cliente";
import { AvisoLf, BarraLf, CodigoLf, FilaLf, HorasLf, Kv, PasosLf } from "@tolatino/ui/limpio-formas";
import { useState, type ReactNode } from "react";
import { MiniMapa } from "@/app/_dir/MiniMapa";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { diaLargo, horaPared } from "@/lib/encargos-comun";
import { pegaSigla } from "@/lib/zona";
import { conSg } from "@/lib/sigla-hora";
import type { PedidoVista } from "@/lib/pedir";
import { verAviso } from "@/lib/ver-aviso";
import { CuentaPedido } from "./Cuenta";
import { dichoDelPago } from "@/lib/como-se-pago";
import "./pedido.css";

export type DatosFecha = {
  pantalla: string; p: PedidoVista; es: boolean; dib: ReactNode; franja: ReactNode; arriba: string | null; t: string; s: string; codigo: { v: string; nota: string | null } | null;
  pasos: { t: string; hora: string }[] | null; ya: number; guarda: string | null; lugar: { t: string; d: string; punto: [number, number] | null; llegar: (() => void) | null } | null;
  cambio: { antes: string; ahora: string; ocupado: boolean; si: () => void } | null; decide: boolean /* le toca decidir: cancelar gratis va a la vista */; cancela: { l: string; d: string | null } | null;
  hora: { sg: string; horas: { id: string; fecha: string; hora: string; llena: boolean }[]; sel: string; ocupado: boolean; abierta: boolean; abrir: (x: boolean) => void; guardar: (id: string) => void } | null;
  otras: (() => void) | null; fin: boolean; aviso: string | null; volver: () => void; ve: (href: string) => void;
};
function CambiaHora({ h, es, aviso }: { h: NonNullable<DatosFecha["hora"]>; es: boolean; aviso: string | null }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), [sel, setSel] = useState<string | null>(null), d = h.horas[0]?.fecha, x = h.horas.find((y) => y.id === sel);
  return (
    <Hoja t={E2("Cambiar la hora", "Change the time")} cerrarL={E2("Cerrar", "Close")} onCerrar={() => h.abrir(false)}
      pie={<button type="button" className="lc-gde" disabled={!sel || sel === h.sel || h.ocupado} onClick={() => sel && h.guardar(sel)}>{x && sel !== h.sel ? E2(`Guardar, ${pegaSigla(horaPared(x.hora), h.sg)}`, `Save, ${pegaSigla(horaPared(x.hora), h.sg)}`) : E2("Escoge una hora", "Pick a time")}</button>}>
      {d ? <p className="lc-gris lp-dia">{E2(`El mismo día: ${diaLargo(d).es}.`, `The same day: ${diaLargo(d).en}.`)}</p> : null}
      <h3>{conSg(E2("A qué hora", "What time"), h.sg)}</h3><HorasLf l={E2("A qué hora", "What time")} horas={h.horas.map((y) => ({ id: y.id, t: horaPared(y.hora), off: y.llena, ...(y.llena ? { nota: E2("Lleno", "Full") } : {}) }))} sel={sel ?? h.sel} onSel={setSel} />
      {aviso ? <AvisoLf tono="ro" alerta caja={verAviso} t={aviso} /> : null}
    </Hoja>);
}
export function PedidoConFecha(d: DatosFecha) {
  const { p, es } = d, E2 = (a: string, b: string) => dosIdiomas(es, a, b), n = p.negocio, [recibo, setRecibo] = useState(false), cerrado = p.status === "cancelled", pagoL = dichoDelPago(p, es, cerrado, false);
  const pagado = !!p.pago && ["captured", "partially_refunded", "refunded"].includes(p.pago.estado), cancelar = () => d.ve(`/pedido/${p.numero}/cancelar`), guarda = d.guarda ? <p data-guarda="" className="lf-leg">{d.guarda}</p> : null;
  return (
    <div data-lc="" data-pantalla={d.pantalla} className="lf-raiz"><div className="lf-pag lf-media"><BarraLf t={E2(`Pedido #${p.numero}`, `Order #${p.numero}`)} atrasL={E2("Volver", "Back")} onAtras={d.volver} />
      <div className="lf-dosc"><div className="lf-izq">
        <div className="lp-cab"><span>{d.dib}</span><div>{d.arriba ? <small>{d.arriba}</small> : null}<h2>{d.t}</h2>{d.s ? <p>{d.s}</p> : null}</div></div>
        {d.franja}
        {d.pasos ? <PasosLf l={E2("Cómo va", "Progress")} pasos={d.pasos.map((x) => x.t)} horas={d.pasos.map((x) => x.hora)} ya={d.ya} /> : null}
        {d.codigo ? <><CodigoLf data-codigo-recoger="" l={E2("Tu código para recoger", "Your pickup code")} v={d.codigo.v} />{d.codigo.nota ? <p className="lf-leg">{d.codigo.nota}</p> : null}</> : null}
        {d.cambio ? <><div className="lf-caja"><Kv k={E2("Antes", "Before")} v={<s>{d.cambio.antes}</s>} /><Kv k={E2("Ahora", "Now")} v={d.cambio.ahora} /></div>
          <button type="button" className="lc-gde lf-aire" disabled={d.cambio.ocupado} onClick={d.cambio.si}>{E2("Sí, recojo ahí", "Yes, I’ll pick up there")}</button></> : null}
        {d.decide && d.cancela ? <button type="button" className={d.cambio ? "lc-b2 lp-anc" : "lc-gde lf-aire"} onClick={cancelar}>{d.cancela.l}</button> : null}
        {d.lugar ? <section aria-label={E2("Dónde recoges", "Where you pick up")}>{d.lugar.punto ? <div className="lf-mapa lp-mini-m" aria-hidden="true"><MiniMapa centro={d.lugar.punto} etiqueta="" /></div> : null}
          <FilaLf i="pin" t={d.lugar.t} d={d.lugar.d} {...(d.lugar.llegar ? { onClick: d.lugar.llegar, der: <span className="lc-b2">{E2("Cómo llegar", "Directions")}</span> } : {})} />{guarda}</section> : guarda}
        {d.otras ? <button type="button" className="lc-gde lf-aire" onClick={d.otras}>{E2("Ver sus otras paradas", "See its other stops")}</button> : null}
        {d.aviso && !d.hora?.abierta ? <AvisoLf tono="ro" alerta caja={verAviso} t={d.aviso} /> : null}
        <div className="lf-acc">
          {d.fin ? null : <FilaLf i="msj" t={E2("Escribir al negocio", "Message the business")} onClick={() => d.ve(`/cuenta/mensajes/${n.id}?op=${encodeURIComponent(p.numero)}`)} />}
          {d.hora ? <FilaLf i="hora" t={E2("Cambiar la hora", "Change the time")} onClick={() => d.hora!.abrir(true)} /> : null}
          {pagado ? <FilaLf i="reci" t={E2("Ver recibo", "View receipt")} onClick={() => setRecibo(true)} /> : null}
          {d.cancela && !d.decide ? <FilaLf i="x" t={d.cancela.l} d={d.cancela.d ?? undefined} onClick={cancelar} /> : null}
        </div>
        {d.fin ? null : <p data-si-algo-sale-mal className="lf-leg">{E2("¿No estaba listo o algo salió mal? Pide ayuda aquí mismo, en tu pedido: el botón sale desde tu hora. Tienes 7 días.", "It wasn’t ready or something went wrong? Ask for help right here, in your order: the button shows from your pickup time. You have 7 days.")}</p>}
      </div><aside className="lf-lado"><h2>{n.nombre}</h2><div className="lf-gru" role="group" aria-label={E2("Tu pedido", "Your order")}><CuentaPedido p={p} es={es} /></div><p data-dinero className="lf-leg">{pagoL}</p></aside></div></div>
      {d.hora?.abierta ? <CambiaHora h={d.hora} es={es} aviso={d.aviso} /> : null}
      {recibo ? <Hoja t={E2(`Recibo #${p.numero}`, `Receipt #${p.numero}`)} cerrarL={E2("Cerrar", "Close")} onCerrar={() => setRecibo(false)}><p><b>{n.nombre}</b></p>{n.direccion ? <p className="lc-gris">{n.direccion}</p> : null}<div className="lf-gru"><CuentaPedido p={p} es={es} /></div><p className="lf-leg">{pagoL}</p></Hoja> : null}
    </div>);
}
