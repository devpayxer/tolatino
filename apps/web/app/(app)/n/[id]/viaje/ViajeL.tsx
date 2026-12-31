"use client";
/* 30 dic (MG) · Reservar un viaje, mandar una caja o pedir la mudanza con el diseño nuevo. Como Uber (de dónde a dónde y el precio antes de pedir) y Greyhound (cuántos viajan, las salidas con sus asientos y
   las maletas). Solo pinta: precios, asientos, plazos y lo que se envía salen de useViajeBooking. */
import { Ic } from "@tolatino/ui/limpio-cliente";
import { AvisoLf, CampoLf, CantidadLf, DiasLf, HorasLf, OpcionLf, SwitchLf } from "@tolatino/ui/limpio-formas";
import { useAncho } from "@/app/_ancho/Ancho";
import { MetodoPago } from "../../../pago/MetodoPago";
import { TarjetasLimpias } from "../../../pago/limpio/Tarjetas";
import { enFrase } from "../limpio/Comun";
import { Flujo, NotasL, PagoL, QueEs, ResumenL, SalidasL, Tramo } from "../limpio/Flujo";
import { FotosL } from "../limpio/FotosL";
import { useViajeBooking, type PropsViajeBooking } from "./ViajeBooking";

export function ViajeL(p: PropsViajeBooking) {
  const v = useViajeBooking(p), { b, es, pago, yo, E2, s, asiento, esCaja, cot, nota, dest } = v, ed = (x: string) => x.replace(/ · /g, ", ");
  const etiqueta = useAncho() >= 1024 ? "APP-NEG-TRANS-RESERVA" : "APP-NEG-TRANS-RESERVA · móvil";
  const linea = <AvisoLf tono="vi" t={v.linea} />;
  const que = <QueEs foto={s.foto} t={v.nm(s.name)} l={v.metaL} cambiar={v.volver} cambiarL={E2("Cambiar", "Change")} ic="carro" />;
  const cuantos = (t: string, c: (typeof v.cant)["adultos"], q: number) => <div className="lcf-cta"><span><b>{t}</b>{c.d ? <small>{ed(c.d)}</small> : null}</span><CantidadLf q={q} menosL={`${E2("Uno menos", "One less")}: ${t}`} masL={`${E2("Uno más", "One more")}: ${t}`} onMenos={c.menos} onMas={c.mas} offMenos={c.min} offMas={c.max} /></div>;
  const gente = asiento ? <><Tramo t={E2("¿Cuántos viajan?", "How many are traveling?")}>{cuantos(E2("Adultos", "Adults"), v.cant.adultos, v.adults)}{cuantos(E2("Niños", "Children"), v.cant.ninos, v.kids)}
      {b.aj.nino && v.kids > 0 ? <SwitchLf t={E2("Asiento de niño", "Child seat")} d={E2("Sin costo.", "Free.")} on={v.ninoSeat} onCambio={() => v.setNinoSeat(!v.ninoSeat)} /> : null}</Tramo>
      <Tramo t={E2("Maletas", "Bags")} d={v.maletasL}>{b.aj.extra != null && !s.gratis ? cuantos(E2("Maletas extra", "Extra bags"), v.cant.extra, v.extra) : null}</Tramo></>
    : s.k === "priv" ? <Tramo t={E2("¿Cuántos viajan?", "How many are traveling?")}>{cuantos(E2("Personas", "People"), v.cant.personas, v.adults)}</Tramo>
    : esCaja ? <Tramo t={E2("¿Cuántas cajas?", "How many boxes?")}>{cuantos(E2("Cajas", "Boxes"), v.cant.cajas, v.boxes)}</Tramo>
    : cot ? <Tramo t={`${E2("Fotos", "Photos")}, ${v.fotos.length} / 6`} d={E2("Cuartos, muebles grandes y escaleras. Con fotos el precio es cerrado.", "Rooms, large furniture and stairs. With photos the price is fixed.")}>
      {yo ? <FotosL es={es} fotos={v.fotos} max={6} subiendo={v.subiendo} subir={v.subir} quitar={(id) => v.setFotos((L) => L.filter((z) => z.id !== id))} /> : <div className="lcf-fts"><button type="button" className="lcf-ft" onClick={v.entrar}><Ic n="img" s={24} /><small>{E2("Foto", "Photo")}</small></button></div>}</Tramo> : null;
  const recogida = asiento ? null : <Tramo t={esCaja ? E2("¿Dónde recogen la caja?", "Where do they pick up the box?") : cot ? E2("¿De dónde sale la mudanza?", "Where does the move start?") : E2("¿Dónde te recogen?", "Where do they pick you up?")}>
    <div role="radiogroup" aria-label={E2("Dónde te recogen", "Pickup")}>{b.dirs.map((d) => <OpcionLf key={d.id} tipo="radio" nombre="recogida" on={v.pickup === d.id} off={!d.enZona} onCambio={() => v.setPickup(d.id)} t={d.t} d={d.enZona ? E2("Tu dirección", "Your address") : E2("Fuera de su zona", "Outside their area")} />)}</div>
    <button type="button" className="lc-b2 lcf-otra" onClick={v.otraDireccion}><Ic n="mas" s={18} />{yo ? E2("Agregar otra dirección", "Add another address") : E2("Entra para elegir tu dirección", "Sign in to pick your address")}</button></Tramo>;
  const campo = (k: keyof typeof dest, l: string, ph: string, max: number, tipo = "text") => <CampoLf l={l} type={tipo} value={dest[k]} maxLength={max} placeholder={ph} autoComplete="off" onChange={(e) => v.setDest({ ...dest, [k]: e.target.value.slice(0, max) })} />;
  const destinatario = esCaja ? <Tramo data-screen-label="Envío · destinatario" t={E2("Destinatario", "Recipient")} d={E2("Solo lo ven tú y el negocio, para entregarla.", "Only you and the business see it, to deliver it.")}>
    {campo("nombre", E2("Nombre", "Name"), E2("Ej.: Ana Rodríguez", "E.g. Ana Rodríguez"), 80)}{campo("tel", E2("Teléfono", "Phone"), "+1 809 555 0101", 24, "tel")}{campo("prov", E2("Provincia o ciudad", "Province or city"), E2("Ej.: Santiago", "E.g. Santiago"), 60)}
    {campo("dir", E2("Dirección", "Address"), E2("Calle, número, sector", "Street, number, area"), 200)}{campo("ref", E2("Referencia, si quieres", "Landmark, if you want"), E2("Ej.: frente al colmado", "E.g. across from the corner store"), 120)}
    <div className="lf-aire"><SwitchLf {...{ "aria-label": E2("Lo que no se puede mandar", "What can’t be shipped") }} t={E2("No lleva nada de lo que no se puede mandar", "It has nothing that can’t be shipped")} d={v.prohibidoL} on={v.prohibido} onCambio={() => v.setProhibido(!v.prohibido)} /></div></Tramo> : null;
  const destino = cot ? <CampoLf l={E2("¿A dónde va?", "Where is it going?")} value={v.drop} maxLength={200} onChange={(e) => v.setDrop(e.target.value.slice(0, 200))} placeholder={ed(v.destinoPh)} /> : null;
  const viaje = <>{gente}{recogida}{destinatario}{destino}<CampoLf area rows={2} l={E2("Nota, si quieres", "Note, if you want")} value={nota} onChange={(e) => v.setNota(e.target.value.slice(0, 200))} ayuda={`${nota.length}/200`} placeholder={E2("Ej.: llevo un coche de bebé", "E.g. I'm bringing a stroller")} /></>;
  const horaT = asiento ? E2("Salida", "Departure") : E2("Hora de recogida", "Pickup time");
  const hora = <Tramo t={E2("Qué día", "Which day")}><DiasLf l={E2("Qué día", "Which day")} dias={v.dias.map((d) => ({ ...d, dow: enFrase(d.dow) }))} sel={`d${v.i}`} onSel={v.ponDia} />
    {v.libres.length ? <><h3>{horaT}</h3><HorasLf l={horaT} horas={v.slots.map((x) => ({ id: x.t, t: x.t, off: x.taken, nota: !asiento || (x.taken && x.q >= v.adults + v.kids) ? undefined : x.q > 0 ? E2(x.q === 1 ? "Queda 1" : `Quedan ${x.q}`, `${x.q} left`) : E2("Llena", "Full") }))} sel={v.selT} onSel={v.ponHora} />
      {asiento && v.sel ? <p className="lcf-hor"><Ic n="gente" s={20} />{ed(v.quedanL)}</p> : null}</> : <AvisoLf tono="av" t={v.sinHorasL} />}</Tramo>;
  const resumen = <Tramo t={v.TT[0]} d={b.negocio.nombre}><ResumenL filas={v.filas} /></Tramo>;
  const sal = v.salidas ? <SalidasL {...v.salidas} /> : null;
  const avisos = <NotasL data-avisos-viaje="" l={[["camp", <><b>{E2("Te avisamos", "We keep you posted")}</b><br />{E2("En Avisos: cuando confirman, cuando sale y si va tarde.", "In Alerts: when they confirm, when it leaves and if it is late.")}</>]]} />;
  const cuenta = <PagoL {...v.pay} lines={v.pay.lines.map((x) => ({ ...x, label: ed(x.label) }))} />;
  const fin = v.paso === 2, st = v.soloTarjeta, cta = v.ocupado ? E2("Enviando…", "Sending…") : st ? v.tarjetaL2 : v.cta, abre = () => v.setHoja(true), monto = { k: v.payK, v: v.dinero(v.tot), nota: enFrase(v.barSub) };
  return <Flujo es={es} pantalla="APP-NEG-TRANS-RESERVA" etiqueta={etiqueta} barraEtiqueta="Reserva · barra" titulo={E2("Reservar", "Book")} sub={`${b.negocio.nombre}, ${v.nm(s.name)}`} volver={v.volver} paso={v.paso} irA={v.setPaso} error={v.error}
    pasos={[{ t: v.TT[0]!, c: <>{que}{viaje}{linea}</> }, { t: v.TT[1]!, c: <>{hora}{linea}</> }, { t: v.TT[2]!, c: <>{resumen}{cuenta}{sal}{avisos}</> }]}
    izq={<>{que}{viaje}{hora}{linea}{sal}{avisos}</>} lado={<>{resumen}{cuenta}</>}
    barra={{ ...monto, cta: fin ? cta : E2("Continuar", "Continue"), al: fin && st ? abre : v.sigue, off: (!v.okPaso && !(fin && st)) || v.ocupado, falta: !v.okPaso && !(fin && st) ? v.falta : null }}
    barraLado={{ ...monto, cta, al: () => (st ? abre() : void v.enviar()), off: (!v.listo && !st) || v.ocupado, falta: !v.listo && !st ? v.falta : null }}
    capas={<>{v.V.hoja}{v.llave.hoja}{v.hoja && pago ? <MetodoPago Vista={TarjetasLimpias} es={es} tarjetas={v.tarjetas} sel={v.tarjeta?.pm ?? null} declinada={v.declinada} modo={pago.modo} pk={pago.pk} nota={v.notaTarjeta} onClose={() => v.setHoja(false)} onUsar={v.usar} /> : null}</>} />;
}
