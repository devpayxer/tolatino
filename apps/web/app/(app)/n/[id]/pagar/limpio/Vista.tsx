"use client";
/* 30 dic (LV, MG) · Pagar, con el dibujo aprobado (interruptor cliente.limpio). Solo pinta lo que le da Pagar.tsx (tipos.ts): cómo se cobra, los precios, los plazos y lo que se envía no
   viven aquí. Como DoorDash y Uber Eats (una lista de filas que abren su hoja, y el botón con el total siempre a la mano). */
import { OtraPropina } from "../../../../limpio/OtraPropina";
import { Foto } from "@tolatino/ui";
import { Hoja, Ic } from "@tolatino/ui/limpio-cliente";
import { AvisoLf, BarraLf, CantidadLf, CampoLf, DiasLf, DiceLf, FilaLf, HorasLf, Ico, Kv, OpcionLf, PildoraLf, UnaDeLf, VacioLf } from "@tolatino/ui/limpio-formas";
import { useEffect, useRef, useState } from "react";
import { MiniMapa } from "@/app/_dir/MiniMapa";
import { alergiaValida, NOTA_ALERGIA_MAX } from "@/lib/alergia-comun";
import { NUEVE } from "@/lib/dieta";
import { ALERGIAS_L, alergiaL } from "../../../../limpio/alergias";
import { conCentavos, plata as money, sinPuntos } from "../../../../limpio/dinero";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { verAviso } from "@/lib/ver-aviso";
import { MetodoPago, tarjetaL } from "../../../../pago/MetodoPago";
import { TarjetasLimpias } from "../../../../pago/limpio/Tarjetas";
import { EdadLimpia } from "../../../../pago/limpio/Edad";
import { ALERGIA_VACIA, type AlergiaEscrita } from "../AlergiaPedido";
import { cuandoEs, horasDe } from "../../Paradas";
import { diaLargo, horaPared } from "@/lib/encargos-comun";
import { enLibras } from "@/lib/unidad-venta";
import { FilaOtra, OtraHoja } from "./Otra";
import type { DatosPagar } from "./tipos";
import "./pagar.css";

const tx = (m: { es: string; en: string }, es: boolean) => (es ? m.es : m.en);
type Cual = "dir" | "entregar" | "cuando" | "alergia" | "cupon" | "propina" | "parada" | "tramos" | "otra";
const DOW = (es: unknown): string[] => { const E2 = (a: string, b: string) => dosIdiomas(es, a, b); return [E2("Dom", "Sun"), E2("Lun", "Mon"), E2("Mar", "Tue"), E2("Mié", "Wed"), E2("Jue", "Thu"), E2("Vie", "Fri"), E2("Sáb", "Sat")]; };
const ETI: Record<string, [string, string]> = { casa: ["Casa", "Home"], trabajo: ["Trabajo", "Work"], otra: ["Otra", "Other"] };
/* «412 N Wyoming St, Hazleton PA» → «412 N Wyoming St»: el pueblo sobra al lado del mapa. */
const sinPueblo = (t: string) => t.replace(/, [^,\d]*\b[A-Z]{2}( \d{5})?$/, "");
/* «1:30–2:30 PM» → «1:30 a 2:30 PM», y en punto sin los ceros. */
const franjaL = (t: string, es: boolean) => t.replaceAll(":00", "").replace("–", dosIdiomas(es, " a ", " to "));
const calle = (d: { street: string; apt: string | null }) => [d.street, d.apt].filter(Boolean).join(", ");
/* El botón: la acción a la izquierda y el monto a la derecha. Leído entero sigue siendo «Hacer pedido · $49.03». */
const Partido = ({ t }: { t: string }) => { const i = t.lastIndexOf(" · $"); return i < 0 ? <span>{t}</span> : <><span>{t.slice(0, i)}</span><span className="lc-oculto"> · </span><span>{conCentavos(t.slice(i + 3))}</span></>; };

export function PagarNuevo(p: DatosPagar) {
  const { es, m, dl } = p, E2 = (a: string, b: string) => dosIdiomas(es, a, b), cerrarL = E2("Cerrar", "Close"), listo = E2("Listo", "Done");
  const [h, setH] = useState<Cual | null>(null), cierra = () => setH(null), [ex, setEx] = useState(false), [aviC, setAviC] = useState<string | null>(null);
  const F = p.fechas, enHoja = p.paraOtro && p.canOrd; // «otro día» elegido estando abierto: vive en su hoja; con el local cerrado o por encargo, en la página
  useEffect(() => { if (F.err && enHoja) setH("cuando"); }, [F.err, enHoja]);
  if (p.vacio) return <div data-lc="" data-pantalla="APP-NEG-CHECKOUT" className="lf-raiz"><div className="lf-pag lf-media"><BarraLf t={E2("Pagar", "Checkout")} atrasL={E2("Volver", "Back")} onAtras={p.volver} />
    <VacioLf dib={<span className="lf-cir"><Ic n="bolsa" /></span>} t={E2("Tu pedido está vacío", "Your order is empty")} d={E2("Vuelve al menú para agregar platos.", "Go back to the menu to add dishes.")}><button type="button" className="lc-gde" onClick={p.volver}>{E2("Volver al menú", "Back to menu")}</button></VacioLf></div></div>;
  const al = p.alergia, conAl = al.alergenos.length > 0 || !!al.nota.trim(), alT = [...al.alergenos.map((k) => alergiaL(k, es)), al.nota.trim()].filter(Boolean).join(", ");
  const T = p.tramos, precio = p.error?.precio ? p.error.msg : null;
  /* «Lo antes posible», con lo que dice la cocina: si está llena se corre; si hoy ya no queda sitio, no se ofrece. */
  const yaL = p.cocina === "nada" ? E2("Hoy ya no queda sitio", "No room left today") : p.minutos[p.modo] ? `${E2(`En ${p.minutos[p.modo]}`, `In ${p.minutos[p.modo]}`)}${p.cocina === "corre" ? E2(". La cocina está llena ahora", ". The kitchen is full right now") : ""}` : undefined;
  const avisoPrecio = precio ? <p role="alert" data-precio-cambio="" className="lf-err">{precio}</p> : null;
  const otra = p.otra?.v ?? null; // lo recibe otra persona: se dice de ella, no de quien pide
  const propinaL = !dl ? E2(`Es para ${m.negocio.nombre}, entera.`, `All of it goes to ${m.negocio.nombre}.`) : otra && p.conTarjeta ? E2("Es para quien lo lleva: el negocio se la paga.", "It is for the driver: the business pays it to them.") : p.conTarjeta ? E2("Es para quien te lo lleva: el negocio se la paga.", "It is for your driver: the business pays it to them.") : E2("Es para quien te lo lleva.", "It is for your driver.");
  const boton = <button type="button" className="lc-gde lf-reparte" disabled={p.quieto} onClick={p.enviar}>{p.enviando ? <span>{E2("Enviando…", "Sending…")}</span> : <Partido t={p.cta} />}</button>;
  const fechas = (
    <div className="lf-gru">
      {F.mezcla ? <p data-mezcla className="lc-gris">{E2("Todo tu pedido sale completo para el día que elijas, también lo que no es por encargo.", "Your whole order comes together on the day you pick, including what isn’t made to order.")}</p> : null}
      {F.cargando ? <p className="lc-gris">{E2("Buscando los días…", "Loading days…")}</p> : null}{F.error ? <p role="alert" className="lf-err">{F.error}</p> : null}
      {!F.cargando && !F.error && !F.dias.length ? <p role="alert" className="lf-err">{p.hayEnc ? E2("No quedan días disponibles para este encargo.", "There are no days left for this special order.") : E2("No quedan días disponibles para este pedido.", "There are no days left for this order.")}</p> : null}
      {F.dias.length ? <><h3>{E2("Qué día", "Which day")}</h3>
        <DiasLf l={E2("Qué día", "Which day")} sel={F.diaE} onSel={F.elegirDia} dias={F.dias.map((d) => { const f = new Date(`${d.fecha}T12:00:00Z`); return { id: d.fecha, dow: DOW(es)[f.getUTCDay()]!, num: String(f.getUTCDate()), off: d.lleno, nota: E2("Lleno", "Full"), l: `${es ? d.dia.es : d.dia.en}${d.lleno ? E2(", lleno", ", full") : ""}` }; })} />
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
        {(p.error && !precio) || p.sinPedidos ? <AvisoLf tono="ro" alerta caja={p.error && !p.error.aqui ? verAviso : undefined} data-screen-label="Checkout · no se pudo enviar" t={p.error ? p.error.msg : p.cerrado.t} d={p.error ? undefined : p.cerrado.s ?? undefined}>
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
          <FilaOtra p={p} abre={() => setH("otra")} />
        </div> : <>
          {p.modos.length ? <UnaDeLf ancho l={E2("Cómo lo quieres", "How you want it")} ops={p.modos.map((k) => ({ k, t: k === "delivery" ? "Delivery" : E2("Recoger", "Pickup"), d: p.minutos[k] ?? undefined, on: k === p.modo, onClick: () => p.elegirModo(k) }))} /> : null}
          {p.soloEntrega ? <p data-solo-entrega className="lc-gris">{E2("Este encargo es solo con entrega.", "This special order is delivery only.")}</p> : null}
          {p.soloRecoger ? <p data-solo-recoger className="lc-gris">{E2("Lleva algo por encargo: solo para recoger en el negocio.", "Has something made to order: pickup at the business only.")}</p> : null}
          {p.sinEntrega ? <p data-sin-entrega className="lf-leg">{p.sinEntrega}</p> : null}
          <div className="lf-gru">
            {dl ? <>
              <FilaLf i="pin" t={p.dir ? calle(p.dir) : E2("Agrega tu dirección", "Add your address")} d={p.dir ? [E2(...(ETI[p.dir.label] ?? ETI.otra!)), p.dirs.find((d) => d.id === p.dir!.id)?.sitio].filter(Boolean).join(", ") : E2("A dónde te lo llevan", "Where to deliver")} onClick={() => (p.dir && p.dirs.length ? setH("dir") : p.irDirecciones(!p.dir))} />
              {T ? T.fuera ? <div className="lf-caja" data-envio-fuera=""><p className="lf-err">{E2(`Tu dirección queda a ${T.mi} mi y ${m.negocio.nombre} lleva hasta ${T.hasta} mi. Pide para recoger.`, `Your address is ${T.mi} mi away and ${m.negocio.nombre} delivers up to ${T.hasta} mi. Order for pickup.`)}</p>{p.modos.includes("pickup") ? <button type="button" className="lc-b2 pg-arriba" onClick={() => p.elegirModo("pickup")}>{E2("Cambiar a recoger", "Switch to pickup")}</button> : null}</div>
                : <FilaLf i="moto" data-envio-fila="" t={T.fee ? E2(`Envío ${money(T.fee)}`, `Delivery ${money(T.fee)}`) : E2("Envío gratis", "Free delivery")} d={T.falta ? <span className="lf-err">{E2(`Delivery desde ${money(T.min)}: te faltan ${money(T.falta)}.`, `Delivery from ${money(T.min)}: add ${money(T.falta)} more.`)}</span> : otra ? E2(`Está a ${T.mi} mi. Pedido mínimo ${money(T.min)}`, `${T.mi} mi away. Minimum order ${money(T.min)}`) : E2(`Estás a ${T.mi} mi. Pedido mínimo ${money(T.min)}`, `You are ${T.mi} mi away. Minimum order ${money(T.min)}`)} onClick={() => setH("tramos")} /> : null}
              {p.dir ? <FilaLf i="casa" data-screen-label="Checkout · cómo entregar" t={p.drop === "mano" ? E2("En la mano", "Hand it to me") : E2("Dejar en la puerta", "Leave at door")} d={[p.nota, ...p.AT.filter((a) => p.at.includes(a.k)).map((a) => a.l)].filter(Boolean).join(". ") || E2("Agregar una nota para el repartidor", "Add a note for the driver")} onClick={() => setH("entregar")} /> : null}
            </> : <>{p.local.mapa ? <div className="lf-mapa" aria-hidden="true"><MiniMapa centro={[p.local.mapa.lat, p.local.mapa.lng]} etiqueta="" /></div> : null}
              <FilaLf i="pin" t={sinPueblo(p.local.t)} d={p.local.mapa ? `${m.negocio.nombre}${p.millas != null ? E2(`, a ${p.millas} mi de ti`, `, ${p.millas} mi away`) : ""}` : p.local.d} {...(p.local.llegar ? { onClick: p.local.llegar, der: <DiceLf>{E2("Cómo llegar", "Directions")}</DiceLf> } : {})} /></>}
            {!p.conF ? <FilaLf i="hora" data-hora-fila="" t={p.whenL} d={p.horaMal ? <span className="lf-err" role="alert">{p.horaMal}</span> : p.cuando === "asap" && yaL ? yaL : p.whenSub} onClick={(p.chips.length || p.llenas.length || p.otroDia) && !p.sinPedidos ? () => setH("cuando") : undefined} />
              : enHoja ? <div data-para-cuando><FilaLf i="hora" t={F.paraE ?? E2("Elige el día y la hora", "Pick the day and time")} d={F.cancela ? E2(`Cancelas gratis hasta el ${F.cancela}`, `Free cancellation until ${F.cancela}`) : undefined} onClick={() => setH("cuando")} />{F.err ? <p role="alert" className="lf-err">{F.err}</p> : null}</div> : null}
            <FilaOtra p={p} abre={() => setH("otra")} />
          </div>
          {p.conF && !enHoja ? <section data-para-cuando><h2>{E2("¿Para cuándo?", "For when?")}</h2>{fechas}</section> : null}
        </>}
        {p.fuera && (!p.error || precio) ? <p data-fuera-zona role="alert" className="lf-err">{p.fuera}</p> : p.aviso ? p.bloqueo ? <p role="alert" className="lf-err">{p.aviso}</p> : <div className="lf-leg"><p>{p.aviso}</p>{p.pct ? <u className="lf-raya"><i style={{ width: p.pct }} /></u> : null}</div> : null}

        <h2>{E2("Tu pedido", "Your order")}</h2>
        {p.lines.map((l, i) => { const it = m.items[l.id]!, s = p.resumenDe(l), c = s.search(/(^| · )“/), ex = (c < 0 ? s : s.slice(0, c)).replaceAll(" · ", ", "), nt = c < 0 ? "" : s.slice(c).replace(/^ · /, "").slice(1, -1); return (
          <div className="lf-ren" key={`${l.id}-${i}`} data-linea={l.id}>{it.img ? <Foto src={it.img} alt="" ancho={64} /> : <span className="lf-sinf"><Ic n="img" /></span>}
            <div><b>{it.name}</b>{ex ? <small>{ex}</small> : null}{nt ? <small>{E2(`«${nt}»`, `“${nt}”`)}</small> : null}<small>{money(p.precioDe(l))}</small></div>
            {p.cantidad ? <CantidadLf q={p.lbDe(l) ? enLibras(E2, p.lbDe(l)!) : l.q} menosL={E2(`Quitar uno de ${it.name}`, `Remove one ${it.name}`)} masL={E2(`Agregar uno de ${it.name}`, `Add one ${it.name}`)} onMenos={() => setAviC(p.cantidad!(i, -1))} onMas={() => setAviC(p.cantidad!(i, 1))} /> : <b>{p.lbDe(l) ? enLibras(E2, p.lbDe(l)!) : `${l.q}×`}</b>}
          </div>); })}
        {aviC ? <p role="status" className="lf-leg">{aviC}</p> : null}
        <button type="button" className="lc-lnk lf-agr" onClick={p.volver}><Ic n="mas" s={18} />{E2("Agregar algo más", "Add something else")}</button>
        {p.alergias ? p.alergias.atiende ? <div className="lf-gru" data-alergia={conAl ? "pide" : "vacia"}><FilaLf i="ale" tono={conAl ? "neo" : undefined} t={conAl ? E2(`Alergia: ${alT}`, `Allergy: ${alT}`) : E2("¿Alguna alergia?", "Any allergies?")} d={conAl ? E2(`${m.negocio.nombre} te contesta antes de cobrar`, `${m.negocio.nombre} answers before you are charged`) : E2("El negocio te contesta antes de cobrar", "The business answers before you are charged")} onClick={() => setH("alergia")} /></div>
          : <div className="lf-gru" data-alergia="no-atiende"><FilaLf i="ale" t={E2(`${m.negocio.nombre} no atiende peticiones de alergia por la app.`, `${m.negocio.nombre} does not take allergy requests in the app.`)} d={E2("Si tienes una alergia, llama al negocio antes de pedir. No la escribas en la nota del plato: puede que nadie la lea a tiempo.", "If you have an allergy, call the business before ordering. Do not write it in the dish note: it may not be read in time.")} /></div> : null}
        {p.edad ? <EdadLimpia es={es} {...p.edad} entrega={dl ? "delivery" : "pickup"} t={E2("Tu pedido lleva alcohol", "Your order has alcohol")} /> : null}

        <h2>{E2("Cómo pagas", "How you pay")}</h2>
        {p.edad?.pagoAlc ? <p role="status" data-alcohol-aviso="pago-tarjeta" className="lf-err">{E2("El alcohol se paga con tarjeta.", "Alcohol is paid by card.")}</p> : null}
        {p.errPago ? <p role="alert" data-pago-err="" className="lf-err">{p.errPago}</p> : null}
        <div className="lf-gru">
          {p.conTarjeta && p.cartera ? <FilaLf i="tarj" data-pago-cartera={p.cartera.k} t={p.cartera.n} d={p.notaTarjeta} der={<DiceLf>{E2("Cambiar", "Change")}</DiceLf>} onClick={() => p.setHoja(true)} />
            : p.conTarjeta ? <FilaLf i="tarj" data-screen-label="Checkout · tarjeta" t={p.tarjeta ? tarjetaL(p.tarjeta).replace(" ·· ", " ") : E2("Agregar tarjeta", "Add a card")}
            d={p.declinada && p.tarjeta?.pm === p.declinada ? <span className="lf-err">{E2("Tu banco la rechazó. Cambia de tarjeta.", "Your bank declined it. Change card.")}</span> : p.tarjeta ? p.notaTarjeta : p.hayEfectivo ? E2("O paga en efectivo", "Or pay in cash") : undefined} der={p.tarjeta ? <DiceLf>{E2("Cambiar", "Change")}</DiceLf> : undefined} onClick={() => p.setHoja(true)} />
            : <FilaLf i="efec" t={dl ? E2("Efectivo al recibir", "Cash on delivery") : E2("Efectivo al recoger", "Cash at pickup")} d={E2("No se cobra nada en la app", "Nothing is charged in the app")} {...(p.hayTarjeta && p.pago ? { onClick: () => p.setHoja(true), der: <DiceLf>{E2("Cambiar", "Change")}</DiceLf> } : {})} />}
          <div data-cupon>{p.cupon.puesto ? <FilaLf i="cup" t={p.cupon.puesto.code} d={<span className="lc-abi">{E2(`${money(p.cupon.puesto.off)} menos, aplicado`, `${money(p.cupon.puesto.off)} off, applied`)}</span>} der={<DiceLf>{E2("Quitar", "Remove")}</DiceLf>} onClick={p.cupon.quitar} /> : <FilaLf i="cup" t={E2("Agregar un cupón", "Add a coupon")} onClick={() => setH("cupon")} />}
            {p.cupon.err && h !== "cupon" ? <p role="alert" className="lf-err">{p.cupon.err}</p> : null}</div>
        </div>
        {p.propina ? <section data-propina><h2>{E2("Propina", "Tip")}{dl ? null : <span className="lc-gris lf-op"> {E2("si quieres", "optional")}</span>}</h2><p className="lc-gris">{p.propina.dd ? E2("Toda es para quien te lo lleva. Después de la entrega ya no se puede dar.", "All of it goes to whoever delivers it. It can’t be added after delivery.") : propinaL}</p>
          <UnaDeLf l={E2("Propina", "Tip")} ops={[...p.propina.ops.map((o) => ({ k: o.k, t: o.l, d: money(o.c), on: p.propina!.k === o.k, onClick: () => p.propina!.elegir(o.k) })), { k: "otro", t: E2("Otra", "Other"), d: p.propina.k === "otro" ? money(p.propina.c) : undefined, on: p.propina.k === "otro", onClick: () => setH("propina") }]} /></section> : null}
        {p.drive ? <div data-avisos-drive className="lf-gru"><OpcionLf caja tipo="checkbox" on={p.drive.acepta} onCambio={p.drive.cambia} t={E2("Lo puede llevar DoorDash", "DoorDash may deliver it")} d={<>{E2("Recibe tu nombre, teléfono, dirección e indicaciones para llevarlo. ", "It receives your name, phone, address and instructions to deliver it. ")}{E2("Acepto recibir por mensaje de texto los avisos de DoorDash y de quien lleve mi pedido sobre esta entrega.", "I agree to receive text messages from DoorDash and whoever delivers my order about this delivery.")}</>} />
          {p.drive.err && !p.drive.acepta ? <p role="alert" ref={verAviso} className="lf-err">{E2("Marca que aceptas los avisos de DoorDash para seguir.", "Check that you accept DoorDash's messages to continue.")}</p> : null}
          <a className="lc-lnk" href="/privacidad" target="_blank" rel="noopener">{E2("Cómo usamos tus datos", "How we use your data")}</a></div> : null}
        {p.hayEnc ? <section data-encargo-condiciones className="lf-caja"><h3>{E2("Antes de enviar", "Before you send")}</h3>
          <Kv k={dl ? E2("Te lo entregan", "Delivered") : E2("Lo recoges", "Pickup")} v={F.paraE ?? E2("Elige el día y la hora", "Pick the day and time")} />
          <Kv k={E2("Se cobra", "You’re charged")} v={p.conTarjeta ? (dl ? E2("Todo, cuando el negocio acepta", "All of it, when the business accepts") : E2("Cuando el negocio acepta", "When the business accepts")) : E2("En el local, al recoger", "At the store, at pickup")} />
          <Kv k={E2("El negocio contesta antes del", "The business answers before")} v={F.contesta ?? "—"} /><Kv k={E2("Cancelas gratis hasta el", "Free cancellation until")} v={F.cancela ?? "—"} />
          <p className="lf-leg">{E2("Después de esa hora solo lo puede cancelar el negocio, y te devuelve lo cobrado.", "After that only the business can cancel it, and you get back what was charged.")}</p>
          {dl ? <p data-nadie-abre className="lf-leg"><b>{E2("Se entrega en la mano. Si nadie abre, el envío y la propina no se devuelven.", "It is handed to you. If nobody answers the door, the delivery fee and tip are not refunded.")}</b></p> : null}</section> : null}
      </div>

      <aside className="lf-lado"><h2>{E2("Total", "Total")}</h2>
        <Kv k={E2("Comida", "Food")} v={money(p.k.sub)} />{dl && !T?.fuera ? <Kv data-envio-linea="" k="Delivery" v={p.k.envio ? money(p.k.envio) : E2("Gratis", "Free")} /> : null}
        {([["data-cargo-servicio", E2("Servicio", "Service"), p.k.servicio], ["data-pedido-pequeno", E2("Pedido pequeño", "Small order fee"), p.k.pequeno]] as const).map(([d, l, c]) => (c > 0 ? <Kv key={d} {...{ [d]: "" }} k={<button type="button" className="lf-kvb" aria-expanded={ex} onClick={() => setEx(!ex)}>{l}<Ico n="ayu" s={17} /></button>} v={money(c)} /> : null))}
        <Kv k={E2("Impuesto", "Tax")} v={money(p.k.imp)} />
        {p.k.propina != null ? <Kv k={E2("Propina", "Tip")} v={money(p.k.propina)} /> : null}{p.cupon.puesto ? <Kv data-cupon-linea="" verde k={E2(`Cupón ${p.cupon.puesto.code}`, `Coupon ${p.cupon.puesto.code}`)} v={`−${money(p.cupon.puesto.off)}`} /> : null}
        {ex && (p.k.servicio > 0 || p.k.pequeno > 0) ? <p data-cargos-info className="lc-gris">{p.k.explica}</p> : null}
        <Kv total k="Total" v={money(p.k.total)} />
        <p className="lf-leg">{p.hold}{p.acepta ? <span data-acepta-pedido> {E2("Al pedir aceptas los ", "By ordering you accept To'Latino's ")}<a href="/terminos" target="_blank" rel="noopener">{E2("términos", "terms")}</a>{E2(" y la ", " and ")}<a href="/privacidad" target="_blank" rel="noopener">{E2("privacidad", "privacy policy")}</a>{E2(" de To'Latino.", ".")}</span> : null}{p.sinRecogerNadie ? <span data-no-recogido> {p.sinRecogerNadie}</span> : null}</p>
        <div className="lf-solo-c">{avisoPrecio}{boton}</div></aside></div>
      </div>
      <div data-screen-label="Checkout · barra" className="lf-barra">{avisoPrecio}{boton}</div>

      {h === "dir" ? <DirHoja p={p} cierra={cierra} /> : null}
      {h === "entregar" ? <Hoja t={E2("¿Cómo te lo entregan?", "How do you want it delivered?")} cerrarL={cerrarL} onCerrar={cierra} pie={<button type="button" className="lc-gde" onClick={cierra}>{listo}</button>}>
        <div role="radiogroup" aria-label={E2("Cómo te lo entregamos", "How we deliver")}><OpcionLf tipo="radio" nombre="ent" on={p.drop === "mano"} onCambio={() => p.setDrop("mano")} t={E2("En la mano", "Hand it to me")} d={p.conAlcohol ? E2("A una persona de 21 años o más, con su identificación", "To a person aged 21 or older, with ID") : E2("Te lo entregan en persona", "Handed to you in person")} />
          {!p.conAlcohol && !p.conF ? <OpcionLf tipo="radio" nombre="ent" on={p.drop === "puerta"} onCambio={() => p.setDrop("puerta")} t={E2("Dejar en la puerta", "Leave at door")} d={E2("Sin contacto", "No contact")} /> : null}</div>
        {p.conF ? <p data-en-la-mano className="lf-leg">{p.paraOtro ? E2("Se entrega en la mano: un pedido para otro día no se deja en la puerta.", "It is handed to you: an order for another day is not left at the door.") : E2("Se entrega en la mano: un encargo no se deja en la puerta.", "It is handed to you: a special order is not left at the door.")}</p> : null}
        {p.conAlcohol ? <p data-alcohol-sin-puerta className="lf-leg">{E2("Un pedido con alcohol nunca se deja en la puerta.", "An alcohol order is never left at the door.")}</p> : null}
        <CampoLf l={E2("Nota para el repartidor", "Note for the driver")} value={p.nota} maxLength={200} onChange={(e) => p.setNota(e.target.value.slice(0, 200))} placeholder={E2("El timbre no sirve", "The doorbell is broken")} />
        <h3>{E2("Al llegar", "On arrival")}</h3><div className="lf-pils pg-llega">{p.AT.map((a) => <PildoraLf key={a.k} on={p.at.includes(a.k)} onClick={() => p.togAt(a.k)}>{a.l}</PildoraLf>)}</div>
        {p.dir ? <OpcionLf tipo="checkbox" on={p.guardar} onCambio={() => p.setGuardar(!p.guardar)} t={E2("Guardar para esta dirección", "Save for this address")} d={calle(p.dir)} /> : null}</Hoja> : null}
      {h === "cuando" ? <CuandoHoja p={p} yaL={yaL} cierra={cierra} /> : null}
      {h === "tramos" && T ? <Hoja t={E2("Envío según la distancia", "Delivery fee by distance")} cerrarL={cerrarL} onCerrar={cierra} pie={<button type="button" className="lc-gde" onClick={cierra}>{listo}</button>}>
        <p className="pg-dice">{E2(`${m.negocio.nombre} cobra según qué tan lejos estás.`, `${m.negocio.nombre} charges based on how far you are.`)}</p>
        <div className="lf-caja pg-tramos">{T.lista.map((t) => <Kv key={t.mi} data-tramo={String(t.mi)} k={<>{E2(`Hasta ${t.mi} mi`, `Up to ${t.mi} mi`)}{!T.fuera && t === T.lista.find((x) => T.mi <= x.mi) ? <b className="lc-abi"> {E2("Aquí estás tú", "You are here")}</b> : null}<small>{E2(`Pedido mínimo ${money(t.min)}`, `Minimum order ${money(t.min)}`)}</small></>} v={money(t.fee)} />)}</div>
        <p className="lf-leg">{T.gratis ? `${E2(`Gratis si tu comida pasa de ${money(T.gratis)}.`, `Free when your food is over ${money(T.gratis)}.`)} ` : ""}{E2("La distancia se mide en línea recta, no por la calle.", "Distance is measured in a straight line, not by road.")}</p></Hoja> : null}
      {h === "parada" && pn ? <Hoja t={E2("¿Dónde recoges?", "Where do you pick up?")} cerrarL={cerrarL} onCerrar={cierra}>{pn.paradas.map((x) => <OpcionLf key={x.id} tipo="radio" nombre="par" on={x.id === pn.par.id} onCambio={() => { cierra(); pn.elegir(x.id); }} t={x.lugar} d={`${cuandoEs(x, es)}, ${horasDe(x, es)}`} />)}
        {pn.local ? <OpcionLf tipo="radio" nombre="par" on={false} onCambio={() => { cierra(); pn.elegir(null); }} t={E2("En el negocio", "At the business")} /> : null}</Hoja> : null}
      {h === "alergia" ? <AlergiaHoja p={p} cierra={cierra} /> : null}
      {h === "cupon" ? <Hoja t={E2("Cupón", "Coupon")} cerrarL={cerrarL} onCerrar={() => { p.cupon.escribe(""); cierra(); }} pie={<button type="button" className="lc-gde" disabled={!p.cupon.en || p.cupon.busca} onClick={() => void p.cupon.aplicar().then((ok) => { if (ok) cierra(); })}>{E2("Aplicar", "Apply")}</button>}>
        <CampoLf l={E2("Escribe el código", "Enter the code")} value={p.cupon.en} onChange={(e) => p.cupon.escribe(e.target.value)} autoCapitalize="characters" autoComplete="off" placeholder={E2("CÓDIGO", "CODE")} error={p.cupon.err || null} /></Hoja> : null}
      {h === "otra" && p.otra ? <OtraHoja p={p} cierra={cierra} /> : null}
      {h === "propina" && p.propina ? <OtraPropina recoger={!dl} es={p.es} de={p.propina.k === "otro" ? p.propina.otra : ""} poner={p.propina.ponerOtra} cierra={cierra} nota={p.propina.dd ? E2("Toda es para quien te lo lleva.", "All of it goes to whoever delivers it.") : propinaL} /> : null}
      {p.hojas}
      {p.hoja && p.pago ? <MetodoPago es={es} tarjetas={p.tarjetas} sel={p.conTarjeta ? p.tarjeta?.pm ?? null : null} declinada={p.declinada} modo={p.pago.modo} pk={p.pago.pk} nota="" onClose={() => p.setHoja(false)} onUsar={p.usar} Vista={TarjetasLimpias}
        carteras={p.carteras.length ? { ops: p.carteras.map((c) => ({ k: c.k, t: c.n, d: c.k === "cashapp" ? E2("Lo apruebas en Cash App. Solo para este pago", "You approve it in Cash App. For this payment only") : E2("Solo para este pago", "For this payment only") })), on: p.conTarjeta ? p.cartera?.k ?? null : null, usar: (k) => { const c = p.carteras.find((x) => x.k === k); if (c) p.elegirCartera(c.k); p.setHoja(false); } } : undefined}
        efectivo={p.hayEfectivo ? { t: dl ? E2("Efectivo al recibir", "Cash on delivery") : E2("Efectivo al recoger", "Cash at pickup"), d: E2("Sin cargo de servicio", "No service fee"), on: !p.conTarjeta, usar: () => { p.elegirPago("cash"); p.setHoja(false); } } : undefined} /> : null}
    </div>);
}

function DirHoja({ p, cierra }: { p: DatosPagar; cierra: () => void }) {
  const E2 = (a: string, b: string) => dosIdiomas(p.es, a, b);
  const [oc, setOc] = useState<string | null>(null), [err, setErr] = useState(false);
  const elige = async (id: string) => { if (oc || id === p.dir?.id) return; setOc(id); setErr(false); const ok = await p.elegirDir(id); setOc(null); if (ok) cierra(); else setErr(true); };
  return <Hoja t={E2("¿A dónde te lo llevan?", "Where should we deliver?")} cerrarL={E2("Cerrar", "Close")} onCerrar={cierra} pie={<button type="button" className="lc-gde" disabled={!!oc} onClick={cierra}>{oc ? E2("Un momento…", "One moment…") : E2("Listo", "Done")}</button>}>
    <div className="pg-dirs">{p.dirs.map((d) => <OpcionLf key={d.id} tipo="radio" nombre="dir" on={(oc ?? p.dir?.id) === d.id} off={!!oc} onCambio={() => void elige(d.id)} t={calle(d)} d={d.entrega ? <>{`${E2(...ETI[d.label]!)}, ${d.sitio.match(/\d{5}$/)?.[0] ?? d.sitio}`}<br />{d.entrega.fuera ? E2(`A ${d.entrega.mi} mi. Hasta aquí no llegan`, `${d.entrega.mi} mi away. They don't deliver here`) : E2(`A ${d.entrega.mi} mi, envío ${money(d.entrega.fee)}, mínimo ${money(d.entrega.min)}`, `${d.entrega.mi} mi away, delivery ${money(d.entrega.fee)}, minimum ${money(d.entrega.min)}`)}</> : `${E2(...ETI[d.label]!)}, ${d.sitio.match(/\d{5}$/)?.[0] ?? d.sitio}${d.aviso ? `. ${E2(d.aviso.es, d.aviso.en)}` : ""}`}><button type="button" className="lc-red" aria-label={`${E2("Editar", "Edit")} ${E2(...ETI[d.label]!)}`} onClick={() => p.editarDir(d.id)}><Ico n="lap" s={20} /></button></OpcionLf>)}</div>
    {err ? <p role="alert" className="lf-err">{E2("No se pudo cambiar. Prueba de nuevo.", "Could not change it. Try again.")}</p> : null}
    <button type="button" className="lc-lnk lf-agr" onClick={() => p.irDirecciones(true)}><Ic n="mas" s={18} />{E2("Agregar dirección", "Add address")}</button></Hoja>;
}
/* «Lo antes posible» o «Escoger día y hora»: hoy y los demás días van en la misma tira. Nada cambia en el pedido hasta tocar una hora (u otro día, que trae las suyas del servidor). */
function CuandoHoja({ p, yaL, cierra }: { p: DatosPagar; yaL: string | undefined; cierra: () => void }) {
  const { es, fechas: F } = p, E2 = (a: string, b: string) => dosIdiomas(es, a, b), ya = p.chips.some((c) => c.v === "asap"), hoy = p.chips.filter((c) => c.v !== "asap"), sinYa = p.cocina === "nada", elige = hoy.length > 0 || p.llenas.length > 0 || p.otroDia;
  /* Las de hoy en orden, con las llenas apagadas en su sitio. Sin ninguna libre, el día de hoy sale «Lleno». */
  const hm = (v: string) => { const [h = 0, x = 0] = v.split(":").map(Number); return h * 60 + x; }, deHoy = [...hoy, ...p.llenas.map((c) => ({ ...c, llena: true }))].sort((a, b) => hm(a.v) - hm(b.v)) as { l: string; v: string; llena?: true }[];
  const conHoy = deHoy.length > 0, hoyLleno = !hoy.length && p.llenas.length > 0;
  const [esc, setEsc] = useState(p.paraOtro || p.cuando !== "asap" || !ya || sinYa), [enHoy, setEnHoy] = useState(!p.paraOtro && (hoy.length > 0 || (conHoy && !p.otroDia)));
  useEffect(() => { p.mirarDias(esc); return () => p.mirarDias(false); }, [esc]); // eslint-disable-line react-hooks/exhaustive-deps
  const otros = F.dias.filter((d) => d.fecha !== p.hoyF || !conHoy), sel = !esc ? null : enHoy ? p.hoyF : F.diaE, bien = !esc || (enHoy ? hoy.some((c) => c.v === p.cuando) && !p.paraOtro : p.paraOtro && !!F.horaOk);
  /* Hoy sin sitio y con otros días: se abre ya en el primero que lo tiene. Salir sin escoger la hora deja todo como estaba. */
  const primero = sinYa && !hoy.length && !p.paraOtro ? F.dias.find((d) => !d.lleno && d.fecha !== p.hoyF)?.fecha : undefined;
  const yaPuso = useRef(false);
  useEffect(() => { if (!primero || yaPuso.current) return; yaPuso.current = true; setEnHoy(false); p.elegirOtro(true); F.elegirDia(primero); }, [primero]); // eslint-disable-line react-hooks/exhaustive-deps
  const num = (f: string) => String(Number(f.slice(8, 10))), dow = (f: string) => DOW(es)[new Date(`${f}T12:00:00Z`).getUTCDay()]!, quedan = !enHoy && F.diaOk?.quedan != null && F.diaOk.quedan <= 3 ? F.diaOk.quedan : null;
  const abre = () => { setEsc(true); if (hoy.length || (conHoy && !p.otroDia)) setEnHoy(true); else { setEnHoy(false); p.elegirOtro(true); } };
  const deja = () => { if (ya && p.paraOtro && !F.horaOk) p.elegirOtro(false); cierra(); }; // salir sin escoger la hora: queda como estaba
  const seguir = () => { if (!esc) { p.elegirOtro(false); p.elegirCuando("asap"); } cierra(); };
  return <Hoja t={E2("¿Para cuándo?", "For when?")} cerrarL={E2("Cerrar", "Close")} onCerrar={deja} pie={<button type="button" className="lc-gde" disabled={!bien} onClick={seguir}>{!esc ? E2("Lo antes posible", "As soon as possible") : bien ? E2("Listo", "Done") : E2("Escoge una hora", "Pick a time")}</button>}>
    <div role="radiogroup" aria-label={E2("¿Para cuándo?", "For when?")}>{ya ? <OpcionLf tipo="radio" nombre="cua" on={!esc} off={sinYa} onCambio={() => setEsc(false)} t={E2("Lo antes posible", "As soon as possible")} d={yaL} /> : null}
      {elige ? <OpcionLf tipo="radio" nombre="cua" on={esc} onCambio={abre} t={E2("Escoger día y hora", "Pick day and time")} d={esc && !enHoy ? undefined /* para otro día, el plazo sale abajo */ : E2("Puedes cancelar gratis hasta que lo acepten", "Free to cancel until they accept it")} /> : null}</div>
    {esc ? <>
      {F.cargando && !hoy.length ? <p className="lc-gris lf-aire">{E2("Buscando los días…", "Loading days…")}</p> : null}{F.error && !enHoy ? <p role="alert" className="lf-err">{F.error}</p> : null}
      {conHoy || otros.length ? <><h3>{E2("Qué día", "Which day")}</h3><DiasLf l={E2("Qué día", "Which day")} sel={sel} onSel={(d) => { if (conHoy && d === p.hoyF) { setEnHoy(true); p.elegirOtro(false); return; } setEnHoy(false); p.elegirOtro(true); F.elegirDia(d); }}
        dias={[...(conHoy ? [{ id: p.hoyF, dow: E2("Hoy", "Today"), num: num(p.hoyF), off: hoyLleno, nota: E2("Lleno", "Full") }] : []), ...otros.map((d) => ({ id: d.fecha, dow: dow(d.fecha), num: num(d.fecha), off: d.lleno, nota: E2("Lleno", "Full"), l: `${es ? d.dia.es : d.dia.en}${d.lleno ? E2(", lleno", ", full") : ""}` }))]} /></>
        : !F.cargando && !F.error ? <p role="alert" className="lf-err">{E2("No quedan días disponibles para este pedido.", "There are no days left for this order.")}</p> : null}
      {enHoy ? conHoy ? <><h3>{E2("A qué hora", "What time")}</h3><HorasLf l={E2("A qué hora", "What time")} sel={p.paraOtro ? null : p.cuando} onSel={(v) => { p.elegirOtro(false); p.elegirCuando(v); }} horas={deHoy.map((c) => ({ id: c.v, t: c.l, off: c.llena, nota: c.llena ? E2("Lleno", "Full") : undefined }))} />{p.hastaL ? <p className="lf-leg">{p.hastaL}</p> : null}</> : null
        : p.paraOtro && F.diaOk ? <><h3>{E2("A qué hora", "What time")}{quedan != null ? <span className="lc-gris lf-op"> {E2(quedan === 1 ? "Queda 1 lugar" : `Quedan ${quedan} lugares`, `${quedan} ${quedan === 1 ? "spot" : "spots"} left`)}</span> : null}</h3>
          <HorasLf l={E2("A qué hora", "What time")} dos={p.dl} sel={F.horaOk} onSel={F.elegirHora} horas={F.horas.map((x) => ({ id: x.h, t: p.dl ? franjaL(x.t, es) : x.t, off: x.llena, nota: x.llena ? E2("Lleno", "Full") : undefined }))} />
          {F.cancela ? <p data-cancela-hasta className="lf-leg">{E2(`Cancelas gratis hasta el ${F.cancela}.`, `Free cancellation until ${F.cancela}.`)}</p> : null}{F.err ? <p role="alert" className="lf-err">{F.err}</p> : null}</> : null}</> : null}</Hoja>;
}
function AlergiaHoja({ p, cierra }: { p: DatosPagar; cierra: () => void }) {
  const E2 = (a: string, b: string) => dosIdiomas(p.es, a, b);
  const [v, setV] = useState<AlergiaEscrita>(p.alergia), r = alergiaValida(v), hay = v.alergenos.length > 0 || !!v.nota.trim(), habia = p.alergia.alergenos.length > 0 || !!p.alergia.nota.trim(), n = p.m.negocio.nombre;
  const marca = (k: (typeof NUEVE)[number]) => setV({ ...v, alergenos: v.alergenos.includes(k) ? v.alergenos.filter((x) => x !== k) : NUEVE.filter((x) => x === k || v.alergenos.includes(x)) });
  return <Hoja t={E2("¿A qué hay alergia?", "What is the allergy?")} cerrarL={E2("Cerrar", "Close")} onCerrar={cierra} pie={<>{habia ? <button type="button" className="lc-b2" onClick={() => { p.setAlergia(ALERGIA_VACIA); cierra(); }}>{E2("Quitar", "Remove")}</button> : null}<button type="button" className="lc-gde" disabled={!hay || !r.ok} onClick={() => { p.setAlergia(v); cierra(); }}>{E2("Listo", "Done")}</button></>}>
    <p className="pg-dice">{E2(`${n} te contesta si puede hacerlo sin eso. Hasta que conteste, no se cobra nada.`, `${n} tells you if they can make it without that. Nothing is charged until they answer.`)}</p>
    <div role="group" aria-label={E2("Alergias", "Allergies")} className="lf-pils">{ALERGIAS_L.map((k) => <PildoraLf key={k} on={v.alergenos.includes(k)} onClick={() => marca(k)}>{alergiaL(k, p.es)}</PildoraLf>)}</div>
    <CampoLf data-alergia-nota="" l={E2("Otra cosa", "Something else")} placeholder={E2("Sin nada frito en el mismo aceite", "Nothing fried in the same oil")} value={v.nota} autoComplete="off" onChange={(e) => setV({ ...v, nota: e.target.value.slice(0, NOTA_ALERGIA_MAX) })} error={r.ok ? null : E2(r.msg.es, r.msg.en)} ayuda={<span data-alergia-sin-nombres>{E2("No escribas nombres ni edades.", "Do not write names or ages.")}</span>} />
    <p data-alergia-aviso className="lf-leg">{E2("Ninguna cocina puede garantizar cero contacto con un alérgeno. Si tu alergia es grave, llama antes de pedir. La ve quien atiende tu pedido en el negocio; quien lo reparte, no.", "No kitchen can guarantee zero contact with an allergen. If your allergy is severe, call before ordering. Whoever handles your order at the business sees it; the driver does not.")}</p></Hoja>;
}
