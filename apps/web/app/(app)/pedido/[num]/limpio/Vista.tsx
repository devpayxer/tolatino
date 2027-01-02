"use client";
/* 30 dic (LV, MG) · El pedido en vivo, con el dibujo aprobado (interruptor cliente.limpio). Como DoorDash y Uber Eats: qué está pasando arriba, los pasos, el código y quién lo lleva; al lado, lo que
   pediste, lo que pagaste y lo que puedes hacer. Solo pinta: el estado, las horas, el dinero y lo que se puede hacer los decide Pedido.tsx con el servidor (tipos.ts). */
import { Foto } from "@tolatino/ui";
import { Estrella, Hoja } from "@tolatino/ui/limpio-cliente";
import { AvisoLf, BarraLf, CodigoLf, FilaLf, Ico, PasosLf } from "@tolatino/ui/limpio-formas";
import { useState } from "react";
import { MiniMapa } from "@/app/_dir/MiniMapa";
import { abrirComoLlegar } from "@/lib/como-llegar";
import { alergiaL } from "../../../limpio/alergias";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { verAviso } from "@/lib/ver-aviso";
import { resumenAlcohol } from "../../../pago/EstadoAlcohol";
import { alergiaDice } from "../../../n/[id]/pagar/AlergiaPedido";
import { useAyudaEstado } from "../AyudaEstado";
import { Contacto, Quien, SoloLlamar } from "./Contacto";
import { CuentaPedido } from "./Cuenta";
import { MapaLimpio } from "./Mapa";
import { TardeLimpia } from "./Tarde";
import type { DatosPedido } from "./tipos";
import { Camino } from "./Camino";
import "./pedido.css";

export function MiAyuda({ d }: { d: DatosPedido }) {
  const { p, es } = d, a = d.ayuda?.a ?? null, E2 = (x: string, y: string) => dosIdiomas(es, x, y), { busy, err, revisar, x } = useAyudaEstado(p.numero, p.negocio.nombre, a, es);
  if (!a || !x) return null;
  return (
    <AvisoLf data-ayuda={a.status} tono={x.tono === "ok" ? "ok" : "av"} t={x.t} d={<>{x.s ? <>{x.s}<br /></> : null}{`${a.number}, ${x.mot.toLowerCase()}${x.platos ? `: ${x.platos}` : ""}`}</>}>
      {a.foto ? <button type="button" data-foto-ayuda aria-label={E2("Ver tu foto", "View your photo")} onClick={() => window.open(a.foto!, "_blank", "noopener")}><Foto className="lp-mini" src={a.foto} alt="" ancho={64} /></button> : null}
      {a.status === "answered" ? <button type="button" className="lc-b2" disabled={busy} onClick={revisar}>{E2("No se arregló. Que lo revise To’Latino", "Not solved. Ask To’Latino to review it")}</button> : null}
      {err ? <p role="alert" ref={verAviso} className="lf-err">{err}</p> : null}
    </AvisoLf>);
}
export function MiAlergia({ d }: { d: DatosPedido }) {
  const { es, alergia: a, cambio, p } = d, E2 = (x: string, y: string) => dosIdiomas(es, x, y);
  if (!a) return null;
  const que = [...a.alergenos.map((k) => alergiaL(k, es)), a.nota].filter(Boolean).join(", ");
  return (
    <section data-alergia-enviada={a.respuesta} aria-label={E2("Tu petición de alergia", "Your allergy request")} className="lf-caja">
      {a.ajuste ? <Dice t={p.negocio.nombre} d={E2("Sobre tu alergia", "About your allergy")} /> : <h3>{E2("Tu petición de alergia", "Your allergy request")}</h3>}
      {a.borrada ? <p className="lc-gris">{E2("Ya borramos el detalle de tu petición.", "We already deleted the details of your request.")}</p> : <p className="lc-gris">{que}</p>}
      {a.ajuste ? <p data-alergia-cambio className="lp-propuesta">«{a.ajuste}»</p> : null}
      {!cambio && (d.pendiente || a.respuesta === "aceptada" || a.respuesta === "rechazada") ? <p>{alergiaDice(es, a.respuesta)}</p> : null}
      {cambio ? <><p className="lc-gris lf-leg">{cambio.hasta ? E2(`Decide antes de las ${cambio.hasta}. Si no, el pedido se cancela solo y no se te cobra.`, `Decide before ${cambio.hasta}. Otherwise the order is cancelled on its own and you are not charged.`) : E2("Si lo apruebas, el pedido queda aceptado.", "If you approve it, the order is accepted.")}</p>
        <button type="button" className="lc-gde" disabled={cambio.ocupado} onClick={cambio.aprobar}>{E2("Está bien, sigue", "That’s fine, go ahead")}</button>
        <button type="button" className="lc-b2 lp-anc" disabled={cambio.ocupado} onClick={() => d.ve(`/pedido/${p.numero}/cancelar`)}>{E2("No, cancelar gratis", "No, cancel for free")}</button>
        {cambio.error ? <p role="alert" ref={verAviso} className="lf-err">{cambio.error}</p> : null}</> : null}
    </section>);
}

/* Quién habla, dentro de una caja: el negocio y sobre qué. */
export const Dice = ({ t, d }: { t: string; d: string }) => <div className="lp-dice"><span className="lf-cir"><Ico n="tienda" /></span><span className="lf-ft"><b>{t}</b><small>{d}</small></span></div>;
/* «¿Cómo estuvo?»: las estrellas se escogen aquí y la reseña se termina en su página, que ya las trae puestas. */
export function Califica({ es, manda }: { es: boolean; manda: (e: number) => void }) {
  const E2 = (x: string, y: string) => dosIdiomas(es, x, y), [n, setN] = useState(0);
  return <div className="lp-ali"><h2>{E2("¿Cómo estuvo?", "How was it?")}</h2>
    <div className="lp-ests" role="group" aria-label={E2("Estrellas", "Stars")}>{[1, 2, 3, 4, 5].map((q) => <button key={q} type="button" aria-label={E2(`${q} de 5`, `${q} of 5`)} aria-pressed={n >= q} onClick={() => setN(q)}><Estrella s={38} /></button>)}</div>
    <button type="button" className="lc-gde" disabled={!n} onClick={() => manda(n)}>{E2("Enviar", "Send")}</button></div>;
}
/* El pedido de comida de siempre va en la hoja sobre el mapa (Camino.tsx); los encargos, las ventas con fecha y los pasteles siguen como estaban. */
export const PedidoNuevo = (d: DatosPedido) => (d.p.encargo ? <PedidoEncargo {...d} /> : <Camino {...d} />);
function PedidoEncargo(d: DatosPedido) {
  const { p, es, cerrado, fin, drive: DD, entrega: ENT } = d, E2 = (a: string, b: string) => dosIdiomas(es, a, b), n = p.negocio, dl = p.delivery, E = p.encargo, [recibo, setRecibo] = useState(false);
  const foto = p.rep9n?.foto ? `/api/entrega/foto/${p.rep9n.foto}` : null, fotoDD = DD?.fase === "entregado" ? DD.foto : null, falloDD = DD?.fase === "fallo", pagado = !!p.pago && ["captured", "partially_refunded", "refunded"].includes(p.pago.estado);
  const alc = d.alc && !cerrado && !d.alcSin ? resumenAlcohol(d.alc, es) : null, dib = <div className="lp-ilu" data-chica={d.tarde || cerrado || d.viejo || E ? "" : undefined}>{d.dib}</div>;
  const arriba = d.mapa ? <MapaLimpio pedido={p.numero} es={es} repartidor={p.repartidor?.nombre ?? null} si={dib} />
    : fin && dl && foto ? <a className="lp-foto" href={foto} target="_blank" rel="noopener" aria-label={E2("Ver la foto de la entrega", "See the delivery photo")}><Foto src={foto} alt="" sizes="(min-width: 1024px) 560px, 100vw" /></a> : dib;
  const dir = d.calle ?? "—", punto = (x: (string | null | undefined | false)[]) => x.filter(Boolean).join(". ");
  const donde = dl ? punto([`${E2("Para llevar a ", "Going to ")}${dir}`, !cerrado && !d.viejo && ENT?.drop && (ENT.drop.drop === "puerta" ? E2("Dejar en la puerta", "Leave at door") : E2("En la mano", "Hand it to me")), !cerrado && !d.viejo && ENT?.drop?.note])
    : cerrado ? "" : n.direccion ? fin ? E2(`Recogido en ${n.direccion}`, `Picked up at ${n.direccion}`) : E2(`Recoges en ${n.direccion}`, `Pick up at ${n.direccion}`) : n.alConfirmar ? (d.apertura ? E2(`Zona de ${n.zona}. La dirección se ve cuando el negocio acepte`, `${n.zona} area. The address shows once the business accepts`) : E2("La dirección se ve al confirmar", "The address shows once confirmed")) : E2(`Recoges en ${n.nombre}`, `Pick up at ${n.nombre}`);
  const quienD = DD ? E2("Repartidor de DoorDash", "DoorDash driver") : E2(`Repartidor de ${n.nombre}`, `${n.nombre}’s driver`), llegar = !dl && !cerrado && !fin && n.direccion && n.lat != null && n.lng != null ? () => abrirComoLlegar({ lat: n.lat!, lng: n.lng! }) : null;
  const viene = !!p.repartidor && dl && p.status === "confirmed" && p.stage === "on_the_way" && !DD;
  const linea = d.pasos ? <PasosLf l={E2("Cómo va", "Progress")} pasos={d.pasos.map((x) => x.t)} horas={d.alcSin ? d.pasos.map((x) => x.hora ?? "") : undefined} ya={d.ya} avance={d.avance} /> : null;
  const pasos = linea && d.alcSin ? <div data-alcohol-pasos>{linea}</div> : linea;
  // Una venta con fecha o un pastel (el dibujo los pinta igual que FogonListo): cancelar va en las filas, con su plazo, y las filas van con lo principal.
  const esp = d.esp && !d.mapa && !(fin && dl && foto) ? d.esp : null, hastaC = E?.cancela.puede ? E.cancela.hasta : null;
  const acciones = (<>
      <div className="lf-acc">
        {pagado || (!p.pago && fin && !p.noEntregado) ? <FilaLf i="reci" t={E2("Ver recibo", "View receipt")} onClick={() => setRecibo(true)} /> : null}
        <FilaLf i="msj" t={E2("Escribir al negocio", "Message the business")} onClick={() => d.ve(`/cuenta/mensajes/${n.id}?op=${encodeURIComponent(p.numero)}`)} />
        {d.llamar ? <FilaLf i="tel" t={E2("Llamar al negocio", "Call the business")} onClick={d.llamar} /> : null}
        {d.ayuda && !d.ayuda.a && (d.ayuda.puede || p.status === "done" || (p.status === "confirmed" && !d.luego)) ? <FilaLf i="ayu" t={E2("Ayuda", "Help")} onClick={() => d.ve(`/pedido/${p.numero}/ayuda`)} /> : null}
        {d.cancela && esp && E ? <FilaLf i="x" t={E2("Cancelar", "Cancel")} d={hastaC ? E2(`Gratis hasta el ${hastaC}`, `Free until ${hastaC}`) : d.cancela.d} onClick={() => d.ve(`/pedido/${p.numero}/cancelar`)} /> : d.cancela && !E ? <FilaLf i="x" t={d.cancela.l} d={d.cancela.d} onClick={() => d.ve(`/pedido/${p.numero}/cancelar`)} /> : !E && !cerrado && !fin && p.status === "confirmed" && !d.tarde?.puede || d.yaNo ? <FilaLf i="x" data-ya-no-cancela={d.yaNo ? "" : undefined} t={E ? E2("Cancelar encargo", "Cancel special order") : E2("Cancelar pedido", "Cancel order")} onClick={() => d.ve(`/pedido/${p.numero}/cancelar`)} /> : null}
      </div>
      {d.luego ? <p data-si-algo-sale-mal className="lf-leg">{dl ? E2("¿No llegó o algo vino mal? Pide ayuda aquí mismo, en tu pedido: el botón sale cuando pase tu hora o cuando lo recibas. Tienes 7 días.", "It didn’t arrive or something was wrong? Ask for help right here, in your order: the button shows once your time passes or when you get it. You have 7 days.")
        : E2("¿No estaba listo o algo salió mal? Pide ayuda aquí mismo, en tu pedido: el botón sale desde tu hora. Tienes 7 días.", "It wasn’t ready or something went wrong? Ask for help right here, in your order: the button shows from your pickup time. You have 7 days.")}</p> : null}
    </>);
  const titulo = <>{d.hora && !d.hora.fin ? <p className="lp-lleg">{d.hora.k} <span data-eta="">{d.hora.v}</span></p> : null}<h2>{d.t}</h2>{d.sub ? <p>{d.sub}</p> : null}{d.hora?.fin && !d.sub?.includes(d.hora.v) ? <p>{d.hora.k} <span data-eta="">{d.hora.v}</span></p> : null}{d.guarda ? <p data-guarda="" data-fuerte="">{d.guarda}</p> : null}{d.mas ? <p data-mas-min="" data-fuerte="">{d.mas}</p> : null}</>;
  const lado = (
    <aside className="lf-lado"><h2>{n.nombre}</h2>
      {donde ? <p className="lc-gris" {...(dl ? {} : { "data-recoges": "" })}>{donde}</p> : null}{!dl && !cerrado && !fin && p.pickupNote ? <p className="lc-gris">{p.pickupNote}</p> : null}{p.nota ? <p className="lc-gris">{E2("Tu nota: ", "Your note: ")}«{p.nota}»</p> : null}
      <div className="lf-gru lp-cta" aria-label={E2(`Tu pedido, ${p.count} ${p.count === 1 ? "artículo" : "artículos"}`, `Your order, ${p.count} ${p.count === 1 ? "item" : "items"}`)} role="group"><CuentaPedido p={p} es={es} /></div>
      <p data-dinero className="lf-leg">{d.pagoL}</p>
      {esp ? null : acciones}
    </aside>);
  return (
    <div data-lc="" data-pantalla="APP-NEG-PEDIDO" className="lf-raiz"><div className="lf-pag lf-media"><BarraLf t={E2(`Pedido #${p.numero}`, `Order #${p.numero}`)} atrasL={d.volverL} onAtras={d.volver} />
      <div className="lf-dosc"><div className="lf-izq">
        {esp ? null : arriba}
        <div className={esp ? "lp-cab" : "lp-tit"}>{esp ? <><span>{d.dib}</span><div><small>{esp}</small>{titulo}</div></> : titulo}</div>
        {d.franja}
        {d.tarde ? <TardeLimpia numero={p.numero} t={d.tarde} es={es} pago={p.pago} negocio={n.nombre} /> : null}
        {d.avisos.map((a) => <AvisoLf key={a.boton + a.t} data-aviso-ayuda="" tono="av" t={a.t}><button type="button" className="lc-b2" onClick={() => d.ve(a.href)}>{a.boton}</button></AvisoLf>)}
        {alc ? <AvisoLf data-alcohol-aviso={d.alc!.fase} t={alc.t} d={alc.s} /> : null}
        {d.sinAlergia && d.pendiente ? <AvisoLf data-alergia-no-llego="" tono="ro" alerta t={E2("Este pedido ya había entrado antes y no lleva tu petición de alergia como la escribiste al final.", "This order had already gone through and does not carry your allergy request as you last wrote it.")}
          d={p.status === "pending" ? E2(`Cancélalo sin costo y haz otro con tu petición, o llama a ${n.nombre} antes de que lo preparen.`, `Cancel it at no cost and place a new one with your request, or call ${n.nombre} before they prepare it.`) : E2(`Llama a ${n.nombre} ahora y diles tu alergia antes de comer.`, `Call ${n.nombre} now and tell them about your allergy before you eat.`)} /> : null}
        <MiAlergia d={d} />
        {fin ? null : pasos}
        {d.codigo ? <><CodigoLf data-codigo-recoger="" l={E2("Tu código para recoger", "Your pickup code")} v={d.codigo} /></> : null}
        {p.rep9n?.codigo && p.repartidor && !cerrado ? <><CodigoLf data-codigo-cliente="" l={E2("Tu código para recibir", "Your code to receive")} v={p.rep9n.codigo} /><p className="lf-leg">{E2("Dáselo solo cuando tengas tu pedido en la mano.", "Give it only once your order is in your hands.")}</p></> : null}
        {d.contacto ? d.contacto.chat != null ? <Contacto numero={p.numero} es={es} llamar={d.contacto.llamar} nombre={d.contacto.chat} d={quienD} /> : <SoloLlamar numero={p.numero} es={es} nombre={p.repartidor?.nombre ?? E2("Tu repartidor", "Your driver")} d={quienD} /> : viene ? <Quien t={p.repartidor!.nombre} d={quienD} /> : null}
        {p.rep9n?.mensajes.length ? <section><h3>{E2("Tu repartidor te escribió", "Your driver wrote")}</h3>{p.rep9n.mensajes.map((x, i) => <p key={i}>{x.de ? `${x.de}: ` : ""}{x.t}</p>)}</section> : null}
        {DD && !falloDD && !cerrado ? <div data-drive-lleva className="lf-caja"><h3>{DD.fase === "entregado" ? E2("Entregado por DoorDash", "Delivered by DoorDash") : DD.dasher ? E2(`${DD.dasher} lleva tu pedido`, `${DD.dasher} has your order`) : E2("DoorDash está buscando a alguien", "DoorDash is finding someone")}</h3>
          <p className="lc-gris">{punto([DD.vehiculo, DD.fase !== "entregado" && DD.llega && E2(`Llega a las ${DD.llega}`, `Arrives at ${DD.llega}`), E2("El contacto es por el enlace de DoorDash: no se comparte su teléfono", "Contact goes through the DoorDash link: their phone number is not shared")])}.</p>
          {fotoDD ? <button type="button" className="lc-b2 lp-anc" onClick={() => window.open(fotoDD, "_blank", "noopener,noreferrer")}><Ico n="img" s={19} />{E2("Ver la foto de la entrega", "See the delivery photo")}</button> : null}</div> : null}
        {foto && !(fin && dl) ? <button type="button" className="lc-b2 lp-anc" onClick={() => window.open(foto, "_blank", "noopener")}><Ico n="img" s={19} />{E2("Ver la foto de la entrega", "See the delivery photo")}</button> : null}
        {ENT?.seguimiento && !cerrado && !fin ? <button type="button" className="lc-b2 lp-anc" onClick={() => window.open(ENT.seguimiento!, "_blank", "noopener,noreferrer")}><Ico n="mapa" s={19} />{DD ? E2("Seguir en el mapa", "Follow on the map") : E2(`Seguir en ${ENT.ext ?? "la app"}`, `Track on ${ENT.ext ?? "the app"}`)}</button> : null}
        {E?.entrega && !cerrado && !fin ? <p data-franja className="lf-leg">{esp || d.sub?.includes(E.para) ? E2("Se entrega en la mano.", "It is handed to you.") : E2(`Llega ${E.para}. Se entrega en la mano.`, `Arrives ${E.para}. It is handed to you.`)}</p> : null}
        {esp && !dl && !cerrado && !fin && n.direccion ? <section aria-label={E2("Dónde recoges", "Where you pick up")}>{llegar ? <div className="lf-mapa lp-mini-m" aria-hidden="true"><MiniMapa centro={[n.lat!, n.lng!]} etiqueta="" /></div> : null}
          <FilaLf i="pin" t={n.direccion} d={n.nombre} {...(llegar ? { onClick: llegar, der: <span className="lc-b2">{E2("Cómo llegar", "Directions")}</span> } : {})} /></section>
          : llegar ? <button type="button" className="lc-b2 lp-anc" onClick={llegar}><Ico n="giro" s={19} />{E2("Cómo llegar", "Directions")}</button> : null}
        {E && d.cancela && !esp ? <><button type="button" className="lc-b2 lp-anc" onClick={() => d.ve(`/pedido/${p.numero}/cancelar`)}>{d.cancela.l}</button><p className="lf-leg">{d.cancela.d}</p></> : null}
        <MiAyuda d={d} />
        {E && E.personal.length ? <section data-personalizado className="lf-caja"><h3>{E2("Lo que pediste personalizado", "Your personalization")}</h3>{E.personal.map((x, i) => <div key={i} className={i ? "lf-aire" : undefined}><p className="lc-gris">{es ? x.etiqueta.es : x.etiqueta.en}</p>{x.texto ? <p><b>«{x.texto}»</b></p> : null}
          {x.foto ? <a className="lp-fotos" href={x.foto} target="_blank" rel="noopener" aria-label={E2("Ver la foto", "View the photo")}><Foto src={x.foto} alt="" ancho={64} /></a> : null}</div>)}</section> : null}
        {esp ? acciones : null}
        {p.status === "done" ? <Califica es={es} manda={(e) => d.ve(`/n/${n.id}/resena?pedido=${encodeURIComponent(p.numero)}&e=${e}`)} /> : null}
        {fin || cerrado ? <button type="button" className={p.status === "done" ? "lc-b2 lp-anc" : "lc-gde lp-otra"} onClick={d.otraVez}>{E2("Volver a pedir", "Order again")}</button> : null}
        {fin && d.alcSin ? pasos : null}
        {d.sinCopiar ? <p role="alert" ref={verAviso} className="lf-err">{d.sinCopiar}</p> : null}
      </div>{lado}</div></div>
      {recibo ? <Hoja t={E2(`Recibo #${p.numero}`, `Receipt #${p.numero}`)} cerrarL={E2("Cerrar", "Close")} onCerrar={() => setRecibo(false)}><div className="lp-rec"><b>{n.nombre}</b>{n.direccion ? <small>{n.direccion}</small> : null}{p.enviadoDia ? <small>{p.enviadoDia.charAt(0).toUpperCase() + p.enviadoDia.slice(1)}</small> : null}{p.tiempos.sent ?? p.enviado ? <small>{E2(`Enviado a ${/^1:/.test(p.tiempos.sent ?? p.enviado!) ? "la" : "las"} ${p.tiempos.sent ?? p.enviado}`, `Sent at ${p.tiempos.sent ?? p.enviado}`)}</small> : null}{d.hora?.fin ? <small>{d.hora.k} {d.hora.v}</small> : null}</div>
        <div><CuentaPedido p={p} es={es} /></div><p className="lf-leg">{d.pagoL}</p></Hoja> : null}
    </div>);
}
