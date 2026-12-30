"use client";
/* 30 dic (MG) · Pedir la fecha de una fiesta (o una visita al salón) con el diseño nuevo. Como The Bash (qué celebras, cuántos, cuándo y dónde, y el depósito aparte del resto) y Peerspace (los invitados y las
   horas cambian el precio a la vista). Solo pinta: precio, depósito, plazos y lo que se envía salen de useBookingFiestaV. */
import { Ic } from "@tolatino/ui/limpio-cliente";
import { AvisoLf, CampoLf, CantidadLf, DiasLf, HorasLf, OpcionLf, PildoraLf, SwitchLf } from "@tolatino/ui/limpio-formas";
import { useAncho } from "@/app/_ancho/Ancho";
import { EVT, GUESTS } from "@/lib/fiestas-comun";
import { MetodoPago } from "../../../pago/MetodoPago";
import { TarjetasLimpias } from "../../../pago/limpio/Tarjetas";
import { enFrase } from "../limpio/Comun";
import { Flujo, NotasL, PagoL, QueEs, ResumenL, SalidasL, Tramo } from "../limpio/Flujo";
import { horaL, useBookingFiestaV, type PropsBookingFiestaV } from "./Booking";

export function FiestaL(p: PropsBookingFiestaV) {
  const v = useBookingFiestaV(p), { b, es, pago, E2, s, vis, nota } = v, ed = (x: string) => x.replace(/ · /g, ", ");
  const etiqueta = useAncho() >= 1024 ? "APP-NEG-FIESTA-BOOKING" : "APP-NEG-FIESTA-BOOKING · móvil";
  const linea = <AvisoLf tono="vi" t={v.linea} />;
  const que = <QueEs foto={s.foto} t={v.nm(s.name)} l={v.metaL} cambiar={v.volver} cambiarL={E2("Cambiar", "Change")} ic="cal" />;
  const cuantos = (t: string, d: string, q: number, c: (typeof v.cant)["horas"]) => <div className="lcf-cta lcf-aire"><span><b>{t}</b>{d ? <small>{d}</small> : null}</span><CantidadLf q={q} menosL={E2("Uno menos", "One less")} masL={E2("Uno más", "One more")} onMenos={c.menos} onMas={c.mas} offMenos={c.min} offMas={c.max} /></div>;
  const fiesta = <>{vis ? <p className="lf-leg">{v.visitaL}</p> : <><Tramo t={E2("¿Qué celebras?", "What are you celebrating?")}><div className="lf-pils" role="group" aria-label={E2("Evento", "Event")}>{EVT.map(([k, a, z]) => <PildoraLf key={k} on={v.ev === k} onClick={() => v.setEv(v.ev === k ? "" : k)}>{es ? a : z}</PildoraLf>)}</div></Tramo>
      <Tramo t={E2("¿Cuántos invitados?", "How many guests?")}><div role="radiogroup" aria-label={E2("Cuántos invitados", "How many guests")} className="lcf-inv">{GUESTS.map((n) => <button key={n} type="button" role="radio" aria-checked={v.g === n} onClick={() => v.setG(n)}><b>{n === 300 ? "300+" : n}</b><small>{E2(" invitados", " guests")}</small>{v.precioDe(n) ? <small>{v.precioDe(n)}</small> : null}</button>)}</div>
        {v.capBad ? <AvisoLf tono="ro" alerta t={v.cabenL} /> : null}
        {s.k === "hora" ? cuantos(E2("¿Cuántas horas?", "How many hours?"), s.min ? E2(`Mínimo ${s.min} h`, `Minimum ${s.min} h`) : "", v.hR ?? 1, v.cant.horas) : null}
        {s.k === "unid" && !s.per ? cuantos(E2("¿Cuántos?", "How many?"), s.u ? v.nm(s.u) : "", v.qtyR, v.cant.unidades) : null}{s.k === "unid" && s.per ? <p className="lf-leg">{v.paraL}</p> : null}</Tramo></>}
    <CampoLf area l={vis ? E2("Nota, si quieres", "Note, if you want") : E2("Cuéntales, si quieres", "Tell them, if you want")} value={nota} onChange={(e) => v.setNota(e.target.value.slice(0, 300))} ayuda={`${nota.length}/300`} placeholder={vis ? E2("Ej.: vamos a ser 3 personas", "E.g. there will be 3 of us") : E2("Ej.: quince de Ashley, colores rosa y dorado…", "E.g. Ashley’s quince, pink and gold…")} /></>;
  const horaT = vis ? E2("Hora de la visita", "Tour time") : E2("Hora de inicio", "Start time");
  const hora = <Tramo t={E2("Qué día", "Which day")} d={E2("La ocupada no se elige.", "Booked days can't be picked.")}><DiasLf l={E2("Qué día", "Which day")} dias={v.dias.map((d) => ({ ...d, dow: enFrase(d.dow) }))} sel={v.lejos ? null : v.dia} onSel={v.ponDia} />
    {!vis ? <CampoLf type="date" l={E2("Otra fecha", "Another date")} aria-label={E2("Otra fecha", "Another date")} value={v.lejos} min={v.minDia} max={b.hasta} onChange={(e) => { if (e.target.value) v.ponDia(e.target.value); }} /> : null}
    <AvisoLf tono={v.libreHoy ? "ok" : "ro"} t={ed(v.fechaL)} d={v.libreL} />
    {v.libreHoy ? <><h3>{horaT}</h3><HorasLf l={horaT} horas={v.slots.map((x) => ({ id: x.t, t: x.t, off: x.taken }))} sel={v.hSel != null ? horaL(v.hSel) : null} onSel={v.ponHora} />{!vis ? <p className="lf-leg">{E2("Dura", "Length")}: {enFrase(v.duraL).toLowerCase()}</p> : null}</>
      : v.noSeVende ? null : <p className="lf-err">{E2("Esa fecha está ocupada. Elige otra.", "That date is booked. Pick another.")}</p>}</Tramo>;
  const casa = v.donde?.k === "casa" ? v.donde.id : null, salon = v.donde?.k === "salon" ? v.donde.id : null;
  const donde = b.va ? <Tramo t={E2("¿Dónde es la fiesta?", "Where is the party?")}><div role="radiogroup" aria-label={E2("Dónde es la fiesta", "Where is the party")}>
      {b.dirs.map((d) => <OpcionLf key={`c${d.id}`} tipo="radio" nombre="donde" on={casa === d.id} off={!d.enZona} onCambio={() => v.setDonde({ k: "casa", id: d.id })} t={d.t} d={d.enZona ? E2("Tu dirección", "Your address") : E2("Fuera de su zona", "Outside their area")} />)}
      {b.salones.map((x) => <OpcionLf key={`s${x.id}`} tipo="radio" nombre="donde" on={salon === x.id} onCambio={() => v.setDonde({ k: "salon", id: x.id })} t={x.nombre} d={[E2("Salón", "Venue"), x.dir].filter(Boolean).join(", ")} />)}</div>
    <button type="button" className="lc-b2 lcf-otra" onClick={v.otraDireccion}><Ic n="mas" s={18} />{E2("Agregar otra dirección", "Add another address")}</button>{b.zone ? <p className="lf-leg">{v.vanL}</p> : null}</Tramo> : null;
  const resumen = <Tramo t={E2("Resumen", "Summary")} d={b.negocio.nombre}><ResumenL filas={v.filas} /></Tramo>, sal = v.salidas ? <SalidasL {...v.salidas} foot={v.salidas.foot.replace(/^Faltan 1 días/, "Falta 1 día").replace(/is 1 days/, "is 1 day")} /> : null;
  const bueno = <NotasL titulo={E2("Bueno saber", "Good to know")} data-screen-label="Booking · bueno saber" l={v.buenoL.map((t) => ["ok", t])} />;
  const avisos = <div className="lf-aire"><SwitchLf t={E2("Recordatorio", "Reminder")} d={E2("Te avisamos en Avisos cuando confirmen y una semana antes.", "We let you know in Alerts when they confirm and a week before.")} on={v.sms} onCambio={() => v.setSms(!v.sms)} /></div>;
  const cuenta = <PagoL {...v.pay} lines={v.pay.lines.map((x) => ({ ...x, label: ed(x.label) }))} />;
  const fin = v.paso === 2, st = v.soloTarjeta, cta = v.ocupado ? E2("Enviando…", "Sending…") : st ? v.tarjetaL2 : v.enviarL, abre = () => v.setHoja(true), monto = { k: v.payK, v: v.dinero(v.dep), nota: enFrase(v.barSub) };
  return <Flujo es={es} pantalla="APP-NEG-FIESTA-BOOKING" etiqueta={etiqueta} barraEtiqueta="Booking · barra" titulo={vis ? E2("Pedir visita", "Request a tour") : E2("Pedir la fecha", "Request the date")} sub={`${b.negocio.nombre}, ${v.nm(s.name)}`} volver={v.volver} paso={v.paso} irA={() => history.back()} error={v.error}
    pasos={[{ t: v.TT[0]!, c: <>{que}{fiesta}{linea}</> }, { t: v.TT[1]!, c: <>{hora}{donde}{linea}</> }, { t: v.TT[2]!, c: <>{resumen}{cuenta}{sal}{bueno}{avisos}</> }]}
    izq={<>{que}{fiesta}{hora}{donde}{linea}{sal}{bueno}{avisos}</>} lado={<>{resumen}{cuenta}</>}
    barra={{ ...monto, cta: fin ? cta : E2("Continuar", "Continue"), al: fin && st ? abre : v.sigue, off: (!v.okPaso && !(fin && st)) || v.ocupado, falta: !v.okPaso && !(fin && st) ? v.falta : null }}
    barraLado={{ ...monto, cta, al: () => (st ? abre() : void v.enviar()), off: (!v.listo && !st) || v.ocupado, falta: !v.listo && !st ? v.falta : null }}
    capas={<>{v.V.hoja}{v.llave.hoja}{v.hoja && pago ? <MetodoPago Vista={TarjetasLimpias} es={es} tarjetas={v.tarjetas} sel={v.tarjeta?.pm ?? null} declinada={v.declinada} modo={pago.modo} pk={pago.pk} nota={v.notaTarjeta} onClose={() => v.setHoja(false)} onUsar={v.usar} /> : null}</>} />;
}
