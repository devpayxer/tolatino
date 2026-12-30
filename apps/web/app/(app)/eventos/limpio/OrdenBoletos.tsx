"use client";
/* 30 dic (MF) · La orden de boletos en la app nueva: qué pasó, tus boletos con su código, lo que puedes hacer y el recibo. Todo lo decide ../orden/[num]/Orden.tsx con lo que dice el servidor. */
import { Ic } from "@tolatino/ui/limpio-cliente";
import { BarraAtras, Renglon } from "@tolatino/ui/limpio-mas";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { dinero } from "@/lib/evt-comun";
import type { BoletoVista } from "@/lib/boletos";
import { dosIdiomas } from "@/lib/dos-idiomas";
import type { CtxOrden } from "../orden/[num]/Orden";
import { fechaHora } from "../Despues";
import { Afiche, BoletoN, CodigoGrande, cuandoL, Kv, mayus, sinPunto, tarjetaN, tipoL } from "./PiezasBoletos";

export function OrdenVistaN({ o, es, cambio, franja, cancelada, cx, sinBoletos, noVas, vivos, pasables, enviando, plazosV, conPlazos, textoDev, textoFallida, estadoRecibo, elige, elegir, deshacer, abrir, calendario, llegar }: CtxOrden) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), router = useRouter(), [g, setG] = useState<BoletoVista | null>(null), ev = o.evento, cuando = cuandoL(ev, es);
  const mov = cambio?.movido, elegible = !!mov?.puede && !cancelada && !cx, tuyos = o.boletos.filter((b) => !b.envio), fh = (iso: string) => fechaHora(iso, ev.tz, es).replace(" · ", ", "), H = o.boletos[0]?.v;
  const todoDevuelto = o.boletos.length > 0 && o.boletos.every((b) => b.estado === "refunded" || b.estado === "void" || b.estado === "replaced");
  const [t, s] = cancelada ? [E2("No se completó", "Not completed"), `${E2("Orden", "Order")} ${o.numero}`] : cx ? [E2("El evento se canceló", "The event was cancelled"), ev.title] : sinBoletos ? [E2("Orden pagada", "Order paid"), ev.title]
    : noVas ? [E2("Transferiste tus boletos", "You transferred your tickets"), ev.title] : elegible ? [E2("El evento cambió de fecha", "The event changed its date"), E2("Tus boletos valen para la nueva fecha, o te devolvemos todo.", "Your tickets are good for the new date, or we refund everything.")]
    : todoDevuelto ? [E2("Tus boletos ya no entran", "Your tickets no longer get in"), ev.title] : ev.pasado ? [E2("Ya pasó", "It is over"), `${ev.title}, ${cuando}`] : [E2("¡Listo, vas!", "You are going!"), E2("Tus boletos ya están en tu cuenta.", "Your tickets are in your account.")];
  const va = !cancelada && !cx && !noVas && !sinBoletos && !elegible && !todoDevuelto, paso = ev.pasado ? 3 : ev.hoy ? 1 : 0;
  return (
    <div data-lc="" data-eventos-nuevo="" data-screen-label="APP-EVT-ORDEN"><div className="lc-pag lc-pagr">
      <BarraAtras t={`${E2("Orden", "Order")} ${o.numero}`} h1={false} volver={E2("Mis boletos", "My tickets")} al={() => router.push("/cuenta/boletos")} />
      <div className="lc-dosc"><div>
        <div className="lc-citc" data-screen-label="Orden · estado">{va && !ev.pasado ? <span className="lc-okg" aria-hidden="true"><Ic n="ok" s={40} /></span> : <Afiche src={ev.img} />}<div><h1>{t}</h1><p>{s}</p></div></div>
        {va ? <div className="lc-pas" role="list" aria-label={E2("Cómo va", "Progress")}>{[E2("Boletos listos", "Tickets ready"), E2("Día del evento", "Event day"), E2("En la puerta", "At the door"), E2("Después", "After")].map((x, i) => <div key={x} role="listitem" aria-current={i === paso ? "step" : undefined} className={i <= paso ? "lc-si" : undefined}><u><i style={{ width: i <= paso ? "100%" : 0 }} /></u>{x}</div>)}</div> : null}
        {va ? <p className="lc-gris lc-baj">{ev.title}. {cuando}, {ev.venue}.</p> : null}
        {textoDev ? <div className="lc-ofer lc-yap lc-dev" role="status" data-screen-label="Orden · devolución"><Ic n="tarj" s={20} /><p>{textoDev}</p></div> : null}
        {textoFallida ? <div className="lc-peli" role="alert"><p>{textoFallida}</p></div> : null}
        {cambio?.cancelada ? <div role="alert" data-screen-label="Orden · cancelado por el organizador" className="lc-peli"><p><b>{E2("Este evento fue cancelado por el organizador.", "This event was cancelled by the organizer.")}</b> {cambio.cancelada.motivo ? `${cambio.cancelada.motivo}. ` : ""}{es ? cambio.cancelada.dinero.es : cambio.cancelada.dinero.en}</p></div> : null}
        {mov ? <div className="lc-caja lc-prop" role="status" data-screen-label="Orden · cambió de fecha"><Kv k={E2("Antes", "Before")} v={mayus(sinPunto(mov.antes))} /><Kv k={E2("Ahora", "Now")} v={mayus(sinPunto(mov.ahora))} />
          {mov.puede ? <><button type="button" className="lc-gde lc-mt" disabled={elige} onClick={() => elegir("keep")}>{E2("Voy en la nueva fecha", "Keep the new date")}</button><button type="button" className="lc-b2 lc-anc" disabled={elige} onClick={() => elegir("refund")}>{E2("Devolverme todo", "Full refund")}</button></>
            : <p className="lc-gris">{mov.eleccion === "keep" ? E2("Elegiste quedarte con la nueva fecha.", "You kept the new date.") : mov.eleccion === "refund" ? mov.espera ? E2("Pediste la devolución total: sale sola cuando tu banco confirme la anterior.", "You asked for a full refund: it goes out on its own once your bank confirms the earlier one.") : E2("Pediste la devolución total.", "You asked for a full refund.") : E2("Ya empezó: tus boletos valen para la nueva fecha.", "It started: your tickets are for the new date.")}</p>}</div> : null}
        {cancelada ? <div role="alert" className="lc-peli"><p>{E2("Tu banco no completó el cobro. No se cobró nada y estos boletos no valen. Puedes comprar otra vez.", "Your bank did not complete the charge. Nothing was charged and these tickets are not valid. You can buy again.")}</p></div> : null}
        {cambio?.avisos.map((a, i) => <div key={i} className="lc-ofer lc-yap" data-screen-label="Orden · avisos del organizador"><Ic n="camp" s={20} /><p><b>{E2(`${ev.org} avisa:`, `${ev.org} says:`)}</b> {a.t}</p></div>)}
        {franja}
        {cancelada ? null : sinBoletos ? <p className="lc-nor" role="status" data-screen-label="Orden · sin boletos en esta cuenta">{E2("Los boletos de esta orden no están en esta cuenta: con ella no entras al evento. Si deberían estar, escríbenos en «Ayuda con esta orden».", "This order’s tickets are not in this account: it won’t get you into the event. If they should be here, write to us in “Help with this order”.")}</p>
          : <section data-screen-label="Orden · boletos"><h2 className="lc-h2c">{E2("Tus boletos", "Your tickets")}{tuyos.length ? <> <em className="lc-ln">{E2(`${vivos} de ${tuyos.length} ${vivos === 1 ? "vale" : "valen"}`, `${vivos} of ${tuyos.length} valid`)}</em></> : null}</h2>
            {tuyos.length ? <div className={`lc-riel lc-tkr${tuyos.length === 1 ? " lc-uno" : ""}`}>{tuyos.map((b, i) => <BoletoN key={b.code} b={b} es={es} title={ev.title} img={ev.img} cuando={b.suDia ? cuandoL(b.suDia, es) : cuando} i={i} tot={tuyos.length} onGrande={() => setG(b)}>
              {pasables.some((x) => x.code === b.code) ? <><button type="button" className="lc-b2" onClick={() => abrir("tr", b.code)}>{E2("Transferir", "Transfer")}</button><button type="button" className="lc-b2" onClick={() => abrir("nombre", b.code)}>{E2("Cambiar nombre", "Change name")}</button></> : null}
              <a className="lc-b2" href={`/cuenta/boletos/${b.code}`} onClick={(e) => { e.preventDefault(); router.push(`/cuenta/boletos/${b.code}`); }}>{E2("Ver boleto", "See ticket")}</a></BoletoN>)}</div> : null}
            {vivos > 0 && !ev.pasado && !cx ? <p className="lc-gris lc-baj">{E2("Muestra el código en la puerta y sube el brillo. Funciona sin señal y no hace falta imprimir. Tócalo para verlo grande.", "Show the code at the door and turn up the brightness. It works without signal and there is no need to print. Tap it to see it big.")}</p> : null}
            {enviando.length ? <div data-screen-label="Orden · enviados"><h2 className="lc-h2c">{E2("Enviados, esperando que los reciban", "Sent, waiting to be received")}</h2>{enviando.map((b) => <div key={b.code} data-enviado={b.code} className="lc-fcon"><span className="lc-cir"><Ic n="env2" /></span><span className="lc-fct"><b>{tipoL(b, es)}, {b.code}</b><small>{E2(`A ${b.envio!.a}. Lo puede recibir hasta ${fh(b.envio!.hasta)}. El QR anterior queda anulado.`, `To ${b.envio!.a}. They can receive it until ${fh(b.envio!.hasta)}. The old QR is voided.`)}</small></span><button type="button" className="lc-b2" onClick={() => deshacer(b.code)}>{E2("Deshacer", "Undo")}</button></div>)}</div> : null}</section>}
        <div className="lc-gru lc-mt" data-screen-label="Orden · acciones">
          {!cancelada && !ev.pasado && pasables.length > 0 ? <Renglon ic="env2" t={E2("Transferir boletos", "Transfer tickets")} d={H ? E2(`Hasta ${H.horasTransferir} horas antes`, `Up to ${H.horasTransferir} hours before`) : undefined} al={() => abrir("tr")} /> : null}
          {!cx ? <Renglon ic="cal" t={E2("Agregar a mi calendario", "Add to my calendar")} al={calendario} /> : null}
          {llegar && !cx ? <Renglon ic="pin" t={E2("Cómo llegar", "Directions")} d={[ev.venue, ev.addr].filter(Boolean).join(", ")} al={llegar} /> : null}
          {!cancelada ? <Renglon ic="ayu" t={E2("Ayuda con esta orden", "Help with this order")} al={() => abrir("ayuda")} /> : null}
          <Renglon ic="bol" t={E2("Ver el evento", "See the event")} al={() => router.push(`/eventos/${ev.slug}?fecha=${ev.fecha}`)} />
        </div>
      </div>
      <aside className="lc-lado lc-sal lc-lsi" data-screen-label="Orden · recibo"><h2>{E2("Recibo", "Receipt")} <em className="lc-ln">{estadoRecibo}</em></h2>
        {o.lineas.map((l, i) => <Kv key={i} k={`${l.q} ${sinPunto(l.n)}`} v={dinero(l.unit * l.q)} />)}{o.descuento ? <Kv k={E2("Código de descuento", "Discount code")} v={`-${dinero(o.descuento)}`} /> : null}<Kv k={E2("Cargos de servicio", "Service fees")} v={E2("Incluidos", "Included")} /><Kv t k="Total" v={dinero(o.total)} />{cancelada ? <Kv t k={E2("No se cobró", "Not charged")} v={dinero(0)} /> : null}
        {o.devuelto ? <><Kv k={E2("Devuelto", "Refunded")} v={`-${dinero(o.devuelto)}`} c="lc-abi" /><Kv t k={E2("Total pagado", "Total paid")} v={dinero(o.total - o.devuelto)} /></> : null}
        <p className="lc-gris lc-leg">{cancelada ? E2("No se cobró.", "Not charged.") : `${o.tarjeta ? E2(`Pagado con ${tarjetaN(o.tarjeta)}`, `Paid with ${tarjetaN(o.tarjeta)}`) : E2("Cobrado", "Charged")}, ${new Date(o.at).toLocaleString(es ? "es-US" : "en-US", { timeZone: ev.tz, day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).replace(/\.$/, "")}. ${ev.org}.`}</p>
        {cancelada ? null : <p className="lc-gris lc-leg">{E2("El precio que pagaste ya incluye los cargos: nada más en la puerta.", "The price you paid already includes fees: nothing extra at the door.")}</p>}
        {conPlazos && H ? <div className="lc-gris lc-leg" data-screen-label="Orden · política">{plazosV.length > 1 ? <p>{E2("Cada boleto tiene su plazo, contado desde su primer día.", "Each ticket has its own deadline, counted from its first day.")}</p> : null}
          {plazosV.map((b) => <p key={b.v.cancelarHasta}>{plazosV.length > 1 ? `${b.tipo}: ` : ""}{E2(`Transfieres hasta ${fh(b.v.transferirHasta)} (${H.horasTransferir} horas antes). Cancelas con devolución, menos el cargo de servicio, hasta ${fh(b.v.cancelarHasta)} (${H.horasCancelar} horas antes).`, `You can transfer until ${fh(b.v.transferirHasta)} (${H.horasTransferir} hours before). You can cancel with a refund, minus the service fee, until ${fh(b.v.cancelarHasta)} (${H.horasCancelar} hours before).`)}</p>)}<p>{E2("Si el evento se cancela, te devolvemos todo.", "If the event is cancelled, you get everything back.")}</p></div> : null}</aside></div>
      {g ? <CodigoGrande b={g} title={ev.title} es={es} onCerrar={() => setG(null)} /> : null}
    </div></div>);
}
