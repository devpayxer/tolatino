"use client";
/* 30 dic (LV, MG) · Pagar, con el dibujo aprobado (interruptor cliente.limpio). Solo pinta lo que le da Pagar.tsx (tipos.ts): cómo se cobra, los precios, los plazos y lo que se envía no
   viven aquí. Como DoorDash y Uber Eats (una lista de filas que abren su hoja, y el botón con el total siempre a la mano). */
import { Hoja, Ic } from "@tolatino/ui/limpio-cliente";
import { AvisoLf, BarraLf, CantidadLf, CampoLf, DiasLf, DiceLf, FilaLf, HorasLf, Ico, Kv, OpcionLf, PildoraLf, UnaDeLf, VacioLf } from "@tolatino/ui/limpio-formas";
import { useEffect, useState } from "react";
import { MiniMapa } from "@/app/_dir/MiniMapa";
import { alergiaValida, NOTA_ALERGIA_MAX } from "@/lib/alergia-comun";
import { NOMBRES, NUEVE } from "@/lib/dieta";
import { conCentavos, plata as money } from "../../../../limpio/dinero";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { verAviso } from "@/lib/ver-aviso";
import { MetodoPago, tarjetaL } from "../../../../pago/MetodoPago";
import { TarjetasLimpias } from "../../../../pago/limpio/Tarjetas";
import { EdadLimpia } from "../../../../pago/limpio/Edad";
import { ALERGIA_VACIA, type AlergiaEscrita } from "../AlergiaPedido";
import { cuandoEs, horasDe } from "../../Paradas";
import { diaLargo, horaPared } from "@/lib/encargos-comun";
import type { DatosPagar } from "./tipos";

const tx = (m: { es: string; en: string }, es: boolean) => (es ? m.es : m.en);
type Cual = "dir" | "entregar" | "cuando" | "alergia" | "cupon" | "propina" | "parada";
const DOW = { es: ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"], en: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] };
const ETI: Record<string, [string, string]> = { casa: ["Casa", "Home"], trabajo: ["Trabajo", "Work"], otra: ["Otra", "Other"] };
const calle = (d: { street: string; apt: string | null }) => [d.street, d.apt].filter(Boolean).join(", ");
/* El botón: la acción a la izquierda y el monto a la derecha. Leído entero sigue siendo «Enviar pedido · $49.03». */
const Partido = ({ t }: { t: string }) => { const i = t.lastIndexOf(" · $"); return i < 0 ? <span>{t}</span> : <><span>{t.slice(0, i)}</span><span className="lc-oculto"> · </span><span>{conCentavos(t.slice(i + 3))}</span></>; };

export function PagarNuevo(p: DatosPagar) {
  const { es, m, dl } = p, E2 = (a: string, b: string) => dosIdiomas(es, a, b), cerrarL = E2("Cerrar", "Close"), listo = E2("Listo", "Done");
  const [h, setH] = useState<Cual | null>(null), cierra = () => setH(null), [ex, setEx] = useState(false), [aviC, setAviC] = useState<string | null>(null);
  const F = p.fechas, enHoja = p.paraOtro && p.canOrd; // «otro día» elegido estando abierto: vive en su hoja; con el local cerrado o por encargo, en la página
  useEffect(() => { if (F.err && enHoja) setH("cuando"); }, [F.err, enHoja]);
  if (p.vacio) return <div data-lc="" data-pantalla="APP-NEG-CHECKOUT" className="lf-raiz"><div className="lf-pag lf-media"><BarraLf t={E2("Pagar", "Checkout")} atrasL={E2("Volver", "Back")} onAtras={p.volver} />
    <VacioLf dib={<span className="lf-cir"><Ic n="bolsa" /></span>} t={E2("Tu pedido está vacío", "Your order is empty")} d={E2("Vuelve al menú para agregar platos.", "Go back to the menu to add dishes.")}><button type="button" className="lc-gde" onClick={p.volver}>{E2("Volver al menú", "Back to menu")}</button></VacioLf></div></div>;
  const al = p.alergia, conAl = al.alergenos.length > 0 || !!al.nota.trim(), alT = [...al.alergenos.map((k) => (es ? NOMBRES[k].n.es : NOMBRES[k].n.en)), al.nota.trim()].filter(Boolean).join(", ");
  const boton = <button type="button" className="lc-gde lf-reparte" disabled={p.quieto} onClick={p.enviar}>{p.enviando ? <span>{E2("Enviando…", "Sending…")}</span> : <Partido t={p.cta} />}</button>;
  const fechas = (
    <div className="lf-gru">
      {F.mezcla ? <p data-mezcla className="lc-gris">{E2("Todo tu pedido sale completo para el día que elijas, también lo que no es por encargo.", "Your whole order comes together on the day you pick, including what isn’t made to order.")}</p> : null}
      {F.cargando ? <p className="lc-gris">{E2("Buscando los días…", "Loading days…")}</p> : null}{F.error ? <p role="alert" className="lf-err">{F.error}</p> : null}
      {!F.cargando && !F.error && !F.dias.length ? <p role="alert" className="lf-err">{p.hayEnc ? E2("No quedan días disponibles para este encargo.", "There are no days left for this special order.") : E2("No quedan días disponibles para este pedido.", "There are no days left for this order.")}</p> : null}
      {F.dias.length ? <><h3>{E2("Qué día", "Which day")}</h3>
        <DiasLf l={E2("Qué día", "Which day")} sel={F.diaE} onSel={F.elegirDia} dias={F.dias.map((d) => { const f = new Date(`${d.fecha}T12:00:00Z`); return { id: d.fecha, dow: DOW[es ? "es" : "en"][f.getUTCDay()]!, num: String(f.getUTCDate()), off: d.lleno, nota: E2("Lleno", "Full"), l: `${es ? d.dia.es : d.dia.en}${d.lleno ? E2(", lleno", ", full") : ""}` }; })} />
        {F.dias.some((d) => d.lleno) ? <p data-llenos className="lf-leg">{E2("Sin cupo: ", "Fully booked: ")}{F.dias.filter((d) => d.lleno).map((d) => (es ? d.dia.es : d.dia.en)).join(", ")}</p> : null}
        {F.diaOk ? <><h3>{dl ? E2("A qué hora llega", "What time it arrives") : E2("A qué hora", "What time")}</h3>
          <p data-dia-elegido className="lc-gris">{es ? F.diaOk.dia.es : F.diaOk.dia.en}{F.diaOk.quedan != null && F.diaOk.quedan <= 3 ? E2(F.diaOk.quedan === 1 ? ", queda 1 lugar" : `, quedan ${F.diaOk.quedan} lugares`, `, ${F.diaOk.quedan} ${F.diaOk.quedan === 1 ? "spot" : "spots"} left`) : ""}</p>
          <div className="lf-gru"><HorasLf l={E2("A qué hora", "What time")} dos={dl} sel={F.horaOk} onSel={F.elegirHora} horas={F.horas.map((x) => ({ id: x.h, t: x.t, off: x.llena, nota: x.llena ? E2("Lleno", "Full") : undefined }))} /></div></>
          : <p className="lf-leg">{E2("Elige un día para ver las horas.", "Pick a day to see the times.")}</p>}</> : null}
      {p.paraOtro && F.cancela ? <p data-cancela-hasta className="lf-leg">{E2(`Cancelas gratis hasta el ${F.cancela}.`, `Free cancellation until ${F.cancela}.`)}</p> : null}
      {F.err ? <p role="alert" className="lf-err">{F.err}</p> : null}
    </div>);
  const pn = p.parada, hp = pn?.hp ?? null, sigue = hp && !hp.ok ? hp.sigue : null;
  return (
    <div data-lc="" data-pantalla="APP-NEG-CHECKOUT" className="lf-raiz"><div className="lf-pag lf-media">
      <BarraLf t={E2("Pagar", "Checkout")} atrasL={E2("Volver", "Back")} onAtras={p.volver} />
      <div className="lf-dosc"><div className="lf-izq">
        <h2 className="lf-pn">{m.negocio.nombre}</h2>
        {p.rechazo ? <AvisoLf tono="ro" alerta caja={verAviso} data-alcohol-aviso="" t={p.rechazo.t} d={p.rechazo.nombres.join(", ") || undefined}>
          {p.rechazo.recoger ? <button type="button" className="lc-b2" onClick={p.rechazo.recoger}>{E2("Cambiar a recoger", "Switch to pickup")}</button> : null}
          {p.rechazo.tarjeta ? <button type="button" className="lc-b2" onClick={p.rechazo.tarjeta}>{E2("Pagar con tarjeta", "Pay by card")}</button> : null}
          {p.rechazo.quitar ? <button type="button" className="lc-b2" onClick={p.rechazo.quitar}>{E2("Quitar el alcohol y seguir", "Remove the alcohol and continue")}</button> : null}</AvisoLf> : null}
        {p.error || p.sinPedidos ? <AvisoLf tono="ro" alerta caja={p.error && !p.error.aqui ? verAviso : undefined} data-screen-label="Checkout · no se pudo enviar" t={p.error ? p.error.msg : p.cerrado.t} d={p.error ? undefined : p.cerrado.s ?? undefined}>
          {p.corregir ? <button type="button" className="lc-b2" onClick={p.corregir}>{E2("Corregir", "Fix it")}</button> : null}
          {p.error?.menu || p.sinPedidos ? <button type="button" className="lc-b2" onClick={p.volver}>{E2("Volver al menú", "Back to menu")}</button> : null}</AvisoLf> : null}
        {p.soloP && !p.error ? <AvisoLf tono="ro" alerta data-screen-label="Checkout · solo para recoger" t={p.soloP} d={E2(`DoorDash no lleva esto y ${m.negocio.nombre} solo entrega con DoorDash.`, `DoorDash does not carry this and ${m.negocio.nombre} only delivers with DoorDash.`)}>
          {p.aRecoger ? <button type="button" className="lc-b2" onClick={p.aRecoger}>{E2("Cambiar a recoger", "Switch to pickup")}</button> : null}</AvisoLf> : null}

        {pn ? <div data-para-cuando className="lf-gru">
          <FilaLf i="pin" t={pn.par.lugar} d={`${E2("Recoges en esta parada", "Pickup at this stop")}. ${cuandoEs(pn.par, es)}, ${horasDe(pn.par, es)}`} {...(pn.paradas.length > 1 || pn.local ? { onClick: () => setH("parada"), der: <DiceLf>{E2("Cambiar", "Change")}</DiceLf> } : {})} />
          {!hp ? <p className="lc-gris">{E2("Buscando las horas…", "Loading times…")}</p> : hp.ok ? <><h3>{E2("¿A qué hora?", "What time?")}</h3><HorasLf l={E2("¿A qué hora?", "What time?")} sel={F.horaOk} onSel={F.elegirHora} horas={hp.horas.map((x) => ({ id: x.h, t: horaPared(x.h), off: x.llena, nota: x.llena ? E2("Lleno", "Full") : undefined }))} /></>
            : <AvisoLf tono="ro" alerta data-parada-cerrada="" t={tx(hp.msg, es)} d={`${sigue ? E2(`La próxima es ${sigue.hoy ? "hoy" : `el ${tx(diaLargo(sigue.dia), true)}`}, ${horaPared(sigue.desde)}: ${sigue.lugar}. `, `The next one is ${sigue.hoy ? "today" : tx(diaLargo(sigue.dia), false)}, ${horaPared(sigue.desde)}: ${sigue.lugar}. `) : ""}${E2("No se cobró nada y tu pedido sigue armado.", "You weren’t charged and your order is still here.")}`}>
              {sigue ? <button type="button" className="lc-b2" onClick={() => pn.elegir(sigue.id)}>{E2("Pedir para esa", "Order for that one")}</button> : null}</AvisoLf>}
          {F.err ? <p role="alert" className="lf-err">{F.err}</p> : null}
        </div> : <>
          {p.modos.length ? <UnaDeLf ancho l={E2("Cómo lo quieres", "How you want it")} ops={p.modos.map((k) => ({ k, t: k === "delivery" ? "Delivery" : E2("Recoger", "Pickup"), d: p.minutos[k] ?? undefined, on: k === p.modo, onClick: () => p.elegirModo(k) }))} /> : null}
          {p.soloEntrega ? <p data-solo-entrega className="lc-gris">{E2("Este encargo es solo con entrega.", "This special order is delivery only.")}</p> : null}
          {p.soloRecoger ? <p data-solo-recoger className="lc-gris">{E2("Lleva algo por encargo: solo para recoger en el negocio.", "Has something made to order: pickup at the business only.")}</p> : null}
          {p.sinEntrega ? <p data-sin-entrega className="lf-leg">{p.sinEntrega}</p> : null}
          <div className="lf-gru">
            {dl ? <>
              <FilaLf i="pin" t={p.dir ? calle(p.dir) : E2("Agrega tu dirección", "Add your address")} d={p.dir ? [E2(...(ETI[p.dir.label] ?? ETI.otra!)), p.dirs.find((d) => d.id === p.dir!.id)?.sitio].filter(Boolean).join(", ") : E2("A dónde te lo llevan", "Where to deliver")} onClick={() => (p.dir && p.dirs.length ? setH("dir") : p.irDirecciones(!p.dir))} />
              {p.dir ? <FilaLf i="casa" data-screen-label="Checkout · cómo entregar" t={p.drop === "mano" ? E2("En la mano", "Hand it to me") : E2("Dejar en la puerta", "Leave at door")} d={[p.nota, ...p.AT.filter((a) => p.at.includes(a.k)).map((a) => a.l)].filter(Boolean).join(". ") || E2("Agregar una nota para el repartidor", "Add a note for the driver")} onClick={() => setH("entregar")} /> : null}
            </> : <>{p.local.mapa ? <div className="lf-mapa" aria-hidden="true"><MiniMapa centro={[p.local.mapa.lat, p.local.mapa.lng]} etiqueta="" /></div> : null}
              <FilaLf i="pin" t={p.local.t} d={p.local.d} {...(p.local.llegar ? { onClick: p.local.llegar, der: <DiceLf>{E2("Cómo llegar", "Directions")}</DiceLf> } : {})} /></>}
            {!p.conF ? <FilaLf i="hora" t={p.whenL} d={p.whenSub} onClick={(p.chips.length || p.otroDia) && !p.sinPedidos ? () => setH("cuando") : undefined} />
              : enHoja ? <div data-para-cuando><FilaLf i="hora" t={F.paraE ?? E2("Elige el día y la hora", "Pick the day and time")} d={F.cancela ? E2(`Cancelas gratis hasta el ${F.cancela}`, `Free cancellation until ${F.cancela}`) : undefined} onClick={() => setH("cuando")} />{F.err ? <p role="alert" className="lf-err">{F.err}</p> : null}</div> : null}
          </div>
          {p.conF && !enHoja ? <section data-para-cuando><h2>{E2("¿Para cuándo?", "For when?")}</h2>{fechas}</section> : null}
        </>}
        {p.fuera && !p.error ? <p data-fuera-zona role="alert" className="lf-err">{p.fuera}</p> : p.aviso ? p.bloqueo ? <p role="alert" className="lf-err">{p.aviso}</p> : <div className="lf-leg"><p>{p.aviso}</p>{p.pct ? <u className="lf-raya"><i style={{ width: p.pct }} /></u> : null}</div> : null}

        <h2>{E2("Tu pedido", "Your order")} <small className="lf-junto">{p.k.cuantos}</small></h2>
        {p.lines.map((l, i) => { const it = m.items[l.id]!, s = p.resumenDe(l); return (
          <div className="lf-ren" key={`${l.id}-${i}`} data-linea={l.id}>{it.img ? <img src={it.img} alt="" loading="lazy" /> : <span className="lf-sinf"><Ic n="img" /></span>}
            <div><b>{it.name}</b>{s ? <small>{s}</small> : null}<small>{money(p.precioDe(l))}</small></div>
            {p.cantidad ? <CantidadLf q={l.q} menosL={E2(`Quitar uno de ${it.name}`, `Remove one ${it.name}`)} masL={E2(`Agregar uno de ${it.name}`, `Add one ${it.name}`)} onMenos={() => setAviC(p.cantidad!(i, -1))} onMas={() => setAviC(p.cantidad!(i, 1))} /> : <b>{l.q}×</b>}
          </div>); })}
        {aviC ? <p role="status" className="lf-leg">{aviC}</p> : null}
        <button type="button" className="lc-lnk lf-agr" onClick={p.volver}><Ic n="mas" s={18} />{E2("Agregar algo más", "Add something else")}</button>
        {p.alergias ? p.alergias.atiende ? <div className="lf-gru" data-alergia={conAl ? "pide" : "vacia"}><FilaLf i="ale" tono={conAl ? "neo" : undefined} t={conAl ? E2(`Alergia: ${alT}`, `Allergy: ${alT}`) : E2("¿Alguna alergia?", "Any allergies?")} d={conAl ? E2(`${m.negocio.nombre} te contesta antes de cobrar`, `${m.negocio.nombre} answers before you are charged`) : E2("El negocio te contesta antes de cobrar", "The business answers before you are charged")} onClick={() => setH("alergia")} /></div>
          : <div className="lf-gru" data-alergia="no-atiende"><FilaLf i="ale" t={E2(`${m.negocio.nombre} no atiende peticiones de alergia por la app.`, `${m.negocio.nombre} does not take allergy requests in the app.`)} d={E2("Si tienes una alergia, llama al negocio antes de pedir. No la escribas en la nota del plato: puede que nadie la lea a tiempo.", "If you have an allergy, call the business before ordering. Do not write it in the dish note: it may not be read in time.")} /></div> : null}
        {p.edad ? <EdadLimpia es={es} {...p.edad} entrega={dl ? "delivery" : "pickup"} t={E2("Tu pedido lleva alcohol", "Your order has alcohol")} /> : null}

        <h2>{E2("Cómo pagas", "How you pay")}</h2>
        {p.edad?.pagoAlc ? <p role="status" data-alcohol-aviso="pago-tarjeta" className="lf-err">{E2("El alcohol se paga con tarjeta.", "Alcohol is paid by card.")}</p> : null}
        <div className="lf-gru">
          {p.conTarjeta ? <FilaLf i="tarj" data-screen-label="Checkout · tarjeta" t={p.tarjeta ? tarjetaL(p.tarjeta).replace(" ·· ", " ") : E2("Agregar tarjeta", "Add a card")}
            d={p.declinada && p.tarjeta?.pm === p.declinada ? <span className="lf-err">{E2("Tu banco la rechazó. Cambia de tarjeta.", "Your bank declined it. Change card.")}</span> : p.tarjeta ? p.notaTarjeta : p.hayEfectivo ? E2("O paga en efectivo", "Or pay in cash") : undefined} der={p.tarjeta ? <DiceLf>{E2("Cambiar", "Change")}</DiceLf> : undefined} onClick={() => p.setHoja(true)} />
            : <FilaLf i="efec" t={dl ? E2("Efectivo al recibir", "Cash on delivery") : E2("Pagas en el local", "Pay at the store")} d={E2("No se cobra nada en la app", "Nothing is charged in the app")} {...(p.hayTarjeta && p.pago ? { onClick: () => p.setHoja(true), der: <DiceLf>{E2("Cambiar", "Change")}</DiceLf> } : {})} />}
          <div data-cupon>{p.cupon.puesto ? <FilaLf i="cup" t={p.cupon.puesto.code} d={<span className="lc-abi">{E2(`${money(p.cupon.puesto.off)} menos, aplicado`, `${money(p.cupon.puesto.off)} off, applied`)}</span>} der={<DiceLf>{E2("Quitar", "Remove")}</DiceLf>} onClick={p.cupon.quitar} /> : <FilaLf i="cup" t={E2("Agregar un cupón", "Add a coupon")} onClick={() => setH("cupon")} />}
            {p.cupon.err && h !== "cupon" ? <p role="alert" className="lf-err">{p.cupon.err}</p> : null}</div>
        </div>
        {p.propina ? <section data-propina><h2>{E2("Propina", "Tip")}</h2><p className="lc-gris">{p.propina.dd ? E2("Toda es para quien te lo lleva. La eliges ahora: después de la entrega no se puede dar propina.", "All of it goes to whoever delivers it. You choose it now: a tip cannot be added after delivery.") : E2("Es para quien te lo entrega. Con el equipo del negocio, si pagas en efectivo se la queda en el momento; con tarjeta, la recibe el negocio y se la paga.", "It is for your driver. With the business’s own team, if you pay in cash they keep it on the spot; by card, the business receives it and pays it to them.")}</p>
          <UnaDeLf l={E2("Propina", "Tip")} ops={[...p.propina.ops.map((o) => ({ k: o.k, t: o.l, d: money(o.c), on: p.propina!.k === o.k, onClick: () => p.propina!.elegir(o.k) })), { k: "otro", t: E2("Otra", "Other"), d: p.propina.k === "otro" ? money(p.propina.c) : undefined, on: p.propina.k === "otro", onClick: () => setH("propina") }]} /></section> : null}
        {p.drive ? <div data-avisos-drive className="lf-gru"><OpcionLf caja tipo="checkbox" on={p.drive.acepta} onCambio={p.drive.cambia} t={E2("Lo puede llevar DoorDash", "DoorDash may deliver it")} d={<>{E2("Recibe tu nombre, teléfono, dirección e indicaciones para llevarlo. ", "It receives your name, phone, address and instructions to deliver it. ")}{E2("Acepto recibir por mensaje de texto los avisos de DoorDash y de quien lleve mi pedido sobre esta entrega.", "I agree to receive text messages from DoorDash and whoever delivers my order about this delivery.")}</>} />
          {p.drive.err && !p.drive.acepta ? <p role="alert" ref={verAviso} className="lf-err">{E2("Marca que aceptas los avisos de DoorDash para seguir.", "Check that you accept DoorDash's messages to continue.")}</p> : null}
          <a className="lc-lnk" href="/privacidad" target="_blank" rel="noopener">{E2("Cómo usamos tus datos", "How we use your data")}</a></div> : null}
        {p.hayEnc ? <section data-encargo-condiciones className="lf-caja"><h3>{E2("Antes de enviar", "Before you send")}</h3>
          <Kv k={dl ? E2("Te lo entregan", "Delivered") : E2("Lo recoges", "Pickup")} v={F.paraE ?? E2("Elige el día y la hora", "Pick the day and time")} />
          <Kv k={E2("Se cobra", "You’re charged")} v={p.conTarjeta ? (dl ? E2("Todo, cuando el negocio acepta", "All of it, when the business accepts") : E2("Cuando el negocio acepta", "When the business accepts")) : E2("En efectivo, al recoger", "In cash, at pickup")} />
          <Kv k={E2("El negocio contesta antes del", "The business answers before")} v={F.contesta ?? "—"} /><Kv k={E2("Cancelas gratis hasta el", "Free cancellation until")} v={F.cancela ?? "—"} />
          <p className="lf-leg">{E2("Después de esa hora solo lo puede cancelar el negocio, y te devuelve lo cobrado.", "After that only the business can cancel it, and you get back what was charged.")}</p>
          {dl ? <p data-nadie-abre className="lf-leg"><b>{E2("Se entrega en la mano. Si nadie abre, el envío y la propina no se devuelven.", "It is handed to you. If nobody answers the door, the delivery fee and tip are not refunded.")}</b></p> : null}</section> : null}
      </div>

      <aside className="lf-lado"><h2>{E2("Total", "Total")}</h2>
        <Kv k="Subtotal" v={money(p.k.sub)} />{dl ? <Kv data-envio-linea="" k="Delivery" v={p.k.envio ? money(p.k.envio) : E2("Gratis", "Free")} /> : null}
        <Kv k={p.k.impL} v={money(p.k.imp)} />
        {([["data-cargo-servicio", E2("Cargo de servicio", "Service fee"), p.k.servicio], ["data-pedido-pequeno", E2("Pedido pequeño", "Small order fee"), p.k.pequeno]] as const).map(([d, l, c]) => (c > 0 ? <Kv key={d} {...{ [d]: "" }} k={<button type="button" className="lf-kvb" aria-expanded={ex} onClick={() => setEx(!ex)}>{l}<Ico n="ayu" s={17} /></button>} v={money(c)} /> : null))}
        {p.k.propina != null ? <Kv k={E2("Propina", "Tip")} v={money(p.k.propina)} /> : null}{p.cupon.puesto ? <Kv data-cupon-linea="" verde k={E2(`Cupón ${p.cupon.puesto.code}`, `Coupon ${p.cupon.puesto.code}`)} v={`−${money(p.cupon.puesto.off)}`} /> : null}
        {ex && (p.k.servicio > 0 || p.k.pequeno > 0) ? <p data-cargos-info className="lc-gris">{p.k.explica}</p> : null}
        <Kv total k="Total" v={money(p.k.total)} />
        <p className="lf-leg">{p.hold}{p.sinRecogerNadie ? <span data-no-recogido> {p.sinRecogerNadie}</span> : null}</p>
        {p.acepta ? <p data-acepta-pedido className="lf-leg">{E2("Al enviar el pedido aceptas los ", "By placing the order you accept To'Latino's ")}<a href="/terminos" target="_blank" rel="noopener">{E2("Términos", "Terms")}</a>{E2(" y la ", " and ")}<a href="/privacidad" target="_blank" rel="noopener">{E2("Privacidad", "Privacy policy")}</a>{E2(" de To'Latino.", ".")}</p> : null}
        <div className="lf-solo-c">{boton}</div></aside></div>
      </div>
      <div data-screen-label="Checkout · barra" className="lf-barra">{boton}</div>

      {h === "dir" ? <DirHoja p={p} cierra={cierra} E2={E2} /> : null}
      {h === "entregar" ? <Hoja t={E2("¿Cómo te lo entregan?", "How do you want it delivered?")} cerrarL={cerrarL} onCerrar={cierra} pie={<button type="button" className="lc-gde" onClick={cierra}>{listo}</button>}>
        <div role="radiogroup" aria-label={E2("Cómo te lo entregamos", "How we deliver")}><OpcionLf tipo="radio" nombre="ent" on={p.drop === "mano"} onCambio={() => p.setDrop("mano")} t={E2("En la mano", "Hand it to me")} d={p.conAlcohol ? E2("A una persona de 21 años o más, con su identificación", "To a person aged 21 or older, with ID") : E2("Te lo entregan en persona", "Handed to you in person")} />
          {!p.conAlcohol && !p.conF ? <OpcionLf tipo="radio" nombre="ent" on={p.drop === "puerta"} onCambio={() => p.setDrop("puerta")} t={E2("Dejar en la puerta", "Leave at door")} d={E2("Sin contacto", "No contact")} /> : null}</div>
        {p.conF ? <p data-en-la-mano className="lf-leg">{p.paraOtro ? E2("Se entrega en la mano: un pedido para otro día no se deja en la puerta.", "It is handed to you: an order for another day is not left at the door.") : E2("Se entrega en la mano: un encargo no se deja en la puerta.", "It is handed to you: a special order is not left at the door.")}</p> : null}
        {p.conAlcohol ? <p data-alcohol-sin-puerta className="lf-leg">{E2("Un pedido con alcohol nunca se deja en la puerta.", "An alcohol order is never left at the door.")}</p> : null}
        <h3>{E2("Al llegar", "On arrival")}</h3><div className="lf-pils">{p.AT.map((a) => <PildoraLf key={a.k} on={p.at.includes(a.k)} onClick={() => p.togAt(a.k)}>{a.l}</PildoraLf>)}</div>
        <CampoLf area rows={2} l={E2("Instrucciones para el repartidor", "Notes for the driver")} value={p.nota} onChange={(e) => p.setNota(e.target.value.slice(0, 200))} placeholder={E2("Portón, piso, dónde estacionar", "Gate, floor, where to park")} ayuda={`${p.nota.length}/200`} />
        {p.dir ? <OpcionLf tipo="checkbox" on={p.guardar} onCambio={() => p.setGuardar(!p.guardar)} t={E2("Guardar para esta dirección", "Save for this address")} d={calle(p.dir)} /> : null}</Hoja> : null}
      {h === "cuando" ? <Hoja t={E2("¿Para cuándo?", "For when?")} cerrarL={cerrarL} onCerrar={cierra} pie={<button type="button" className="lc-gde" disabled={p.paraOtro && !F.horaOk} onClick={cierra}>{p.paraOtro && !F.horaOk ? E2("Escoge una hora", "Pick a time") : listo}</button>}>
        <div role="radiogroup" aria-label={E2("¿Para cuándo?", "For when?")}>{p.chips.some((c) => c.v === "asap") ? <OpcionLf tipo="radio" nombre="cua" on={!p.paraOtro && p.cuando === "asap"} onCambio={() => { p.elegirOtro(false); p.elegirCuando("asap"); }} t={E2("Lo antes posible", "As soon as possible")} d={p.minutos[p.modo] ? E2(`En ${p.minutos[p.modo]}`, `In ${p.minutos[p.modo]}`) : undefined} /> : null}
          {p.chips.some((c) => c.v !== "asap") ? <OpcionLf tipo="radio" nombre="cua" on={!p.paraOtro && p.cuando !== "asap"} onCambio={() => { p.elegirOtro(false); p.elegirCuando(p.chips.find((c) => c.v !== "asap")!.v); }} t={E2("Hoy, a otra hora", "Today, at another time")} /> : null}
          {p.otroDia ? <OpcionLf tipo="radio" nombre="cua" on={p.paraOtro} onCambio={() => p.elegirOtro(true)} t={E2("Otro día", "Another day")} /> : null}</div>
        {!p.paraOtro && p.cuando !== "asap" ? <><h3>{E2("A qué hora", "What time")}</h3><HorasLf l={E2("A qué hora", "What time")} sel={p.cuando} onSel={p.elegirCuando} horas={p.chips.filter((c) => c.v !== "asap").map((c) => ({ id: c.v, t: c.l }))} /></> : null}
        {!p.paraOtro && p.hastaL ? <p className="lf-leg">{p.hastaL}</p> : null}{p.paraOtro ? fechas : null}</Hoja> : null}
      {h === "parada" && pn ? <Hoja t={E2("¿Dónde recoges?", "Where do you pick up?")} cerrarL={cerrarL} onCerrar={cierra}>{pn.paradas.map((x) => <OpcionLf key={x.id} tipo="radio" nombre="par" on={x.id === pn.par.id} onCambio={() => { cierra(); pn.elegir(x.id); }} t={x.lugar} d={`${cuandoEs(x, es)}, ${horasDe(x, es)}`} />)}
        {pn.local ? <OpcionLf tipo="radio" nombre="par" on={false} onCambio={() => { cierra(); pn.elegir(null); }} t={E2("En el negocio", "At the business")} /> : null}</Hoja> : null}
      {h === "alergia" ? <AlergiaHoja p={p} cierra={cierra} E2={E2} /> : null}
      {h === "cupon" ? <Hoja t={E2("Cupón", "Coupon")} cerrarL={cerrarL} onCerrar={() => { p.cupon.escribe(""); cierra(); }} pie={<button type="button" className="lc-gde" disabled={!p.cupon.en || p.cupon.busca} onClick={() => void p.cupon.aplicar().then((ok) => { if (ok) cierra(); })}>{E2("Aplicar", "Apply")}</button>}>
        <CampoLf l={E2("Código de cupón", "Coupon code")} value={p.cupon.en} onChange={(e) => p.cupon.escribe(e.target.value)} autoCapitalize="characters" autoComplete="off" placeholder={E2("Código", "Code")} error={p.cupon.err || null} /></Hoja> : null}
      {h === "propina" && p.propina ? <PropinaHoja p={p} cierra={cierra} E2={E2} /> : null}
      {p.hojas}
      {p.hoja && p.pago ? <MetodoPago es={es} tarjetas={p.tarjetas} sel={p.conTarjeta ? p.tarjeta?.pm ?? null : null} declinada={p.declinada} modo={p.pago.modo} pk={p.pago.pk} nota={p.notaTarjeta} onClose={() => p.setHoja(false)} onUsar={p.usar} Vista={TarjetasLimpias}
        efectivo={p.hayEfectivo ? { t: dl ? E2("Efectivo al recibir", "Cash on delivery") : E2("Pagas en el local", "Pay at the store"), d: E2("No se cobra nada en la app", "Nothing is charged in the app"), on: !p.conTarjeta, usar: () => { p.elegirPago("cash"); p.setHoja(false); } } : undefined} /> : null}
    </div>);
}

type E2T = (a: string, b: string) => string;
function DirHoja({ p, cierra, E2 }: { p: DatosPagar; cierra: () => void; E2: E2T }) {
  const [oc, setOc] = useState<string | null>(null), [err, setErr] = useState(false);
  const elige = async (id: string) => { if (oc || id === p.dir?.id) return; setOc(id); setErr(false); const ok = await p.elegirDir(id); setOc(null); if (ok) cierra(); else setErr(true); };
  return <Hoja t={E2("¿A dónde te lo llevan?", "Where should we deliver?")} cerrarL={E2("Cerrar", "Close")} onCerrar={cierra} pie={<button type="button" className="lc-gde" disabled={!!oc} onClick={cierra}>{oc ? E2("Un momento…", "One moment…") : E2("Listo", "Done")}</button>}>
    {p.dirs.map((d) => <OpcionLf key={d.id} tipo="radio" nombre="dir" on={(oc ?? p.dir?.id) === d.id} off={!!oc} onCambio={() => void elige(d.id)} t={calle(d)} d={`${E2(...ETI[d.label]!)}, ${d.sitio}${d.aviso ? `. ${E2(d.aviso.es, d.aviso.en)}` : ""}`} />)}
    {err ? <p role="alert" className="lf-err">{E2("No se pudo cambiar. Prueba de nuevo.", "Could not change it. Try again.")}</p> : null}
    <div className="lf-pils"><button type="button" className="lc-lnk lf-agr" onClick={() => p.irDirecciones(true)}><Ic n="mas" s={18} />{E2("Agregar dirección", "Add address")}</button><button type="button" className="lc-lnk lf-agr" onClick={() => p.irDirecciones(false)}><Ico n="lap" s={18} />{E2("Editar", "Edit")}</button></div></Hoja>;
}
function AlergiaHoja({ p, cierra, E2 }: { p: DatosPagar; cierra: () => void; E2: E2T }) {
  const [v, setV] = useState<AlergiaEscrita>(p.alergia), r = alergiaValida(v), hay = v.alergenos.length > 0 || !!v.nota.trim(), habia = p.alergia.alergenos.length > 0 || !!p.alergia.nota.trim(), n = p.m.negocio.nombre;
  const marca = (k: (typeof NUEVE)[number]) => setV({ ...v, alergenos: v.alergenos.includes(k) ? v.alergenos.filter((x) => x !== k) : NUEVE.filter((x) => x === k || v.alergenos.includes(x)) });
  return <Hoja t={E2("¿A qué hay alergia?", "What is the allergy?")} cerrarL={E2("Cerrar", "Close")} onCerrar={cierra} pie={<>{habia ? <button type="button" className="lc-b2" onClick={() => { p.setAlergia(ALERGIA_VACIA); cierra(); }}>{E2("Quitar", "Remove")}</button> : null}<button type="button" className="lc-gde" disabled={!hay || !r.ok} onClick={() => { p.setAlergia(v); cierra(); }}>{E2("Listo", "Done")}</button></>}>
    <p>{E2(`${n} contesta tu petición antes de cobrarte. Puede aceptarla, proponerte un cambio o rechazarla; si la rechaza, no se te cobra.`, `${n} answers your request before you are charged. They can accept it, suggest a change or decline it; if they decline, you are not charged.`)}</p>
    <div role="group" aria-label={E2("Alergias", "Allergies")} className="lf-pils lf-aire">{NUEVE.map((k) => <PildoraLf key={k} on={v.alergenos.includes(k)} onClick={() => marca(k)}>{E2(NOMBRES[k].n.es, NOMBRES[k].n.en)}</PildoraLf>)}</div>
    <CampoLf area rows={2} data-alergia-nota="" l={E2("Otra alergia o un detalle para la cocina", "Another allergy or a detail for the kitchen")} value={v.nota} autoComplete="off" onChange={(e) => setV({ ...v, nota: e.target.value.slice(0, NOTA_ALERGIA_MAX) })} error={r.ok ? null : E2(r.msg.es, r.msg.en)} ayuda={<span data-alergia-sin-nombres>{E2("No escribas nombres ni edades: la cocina solo necesita saber la alergia.", "Do not write names or ages: the kitchen only needs to know the allergy.")}</span>} />
    <p data-alergia-aviso className="lf-leg">{E2("Ninguna cocina puede garantizar cero contacto con un alérgeno. Si tu alergia es grave, llama antes de pedir. La ve quien atiende tu pedido en el negocio; quien lo reparte, no.", "No kitchen can guarantee zero contact with an allergen. If your allergy is severe, call before ordering. Whoever handles your order at the business sees it; the driver does not.")}</p></Hoja>;
}
function PropinaHoja({ p, cierra, E2 }: { p: DatosPagar; cierra: () => void; E2: E2T }) {
  const P = p.propina!, [v, setV] = useState(P.k === "otro" ? P.otra : ""), mal = v ? P.mal(v) : null;
  return <Hoja t={E2("Otra propina", "Another tip")} cerrarL={E2("Cerrar", "Close")} onCerrar={cierra} pie={<button type="button" className="lc-gde" disabled={!v || !!mal} onClick={() => { P.ponerOtra(v); cierra(); }}>{v && !mal ? E2("Dejar esta propina", "Leave this tip") : E2("Escribe cuánto", "Enter an amount")}</button>}>
    <div data-propina-otra><CampoLf oculta antes="$" l={E2("Monto de la propina", "Tip amount")} inputMode="decimal" autoComplete="off" value={v} maxLength={8} placeholder="0" onChange={(e) => setV(e.target.value)} error={mal} ayuda={E2("Hasta $100. Con 0 no dejas propina.", "Up to $100. With 0 you leave no tip.")} /></div></Hoja>;
}
