"use client";
/* 30 dic (MG) · Reservar un viaje, mandar una caja o pedir la mudanza con el diseño nuevo. Como Uber (de dónde a dónde y el precio antes de pedir) y Greyhound (cuántos viajan y las salidas con sus asientos).
   Solo pinta: precios, asientos, plazos y lo que se envía salen de useViajeBooking. */
import { useState } from "react";
import { Foto } from "@tolatino/ui";
import { Ic } from "@tolatino/ui/limpio-cliente";
import { AvisoLf, CampoLf, CantidadLf, DiasLf, FilaLf, HorasLf, Ico, OpcionLf, SwitchLf } from "@tolatino/ui/limpio-formas";
import { useAncho } from "@/app/_ancho/Ancho";
import { MetodoPago } from "../../../pago/MetodoPago";
import { TarjetasLimpias } from "../../../pago/limpio/Tarjetas";
import { enFrase } from "../limpio/Comun";
import { Flujo, NotaL, TotalL, Tramo } from "../limpio/Flujo";
import { FotosL } from "../limpio/FotosL";
import "../limpio/pedir-a.css";
import { useViajeBooking, type PropsViajeBooking } from "./ViajeBooking";

export function ViajeL(p: PropsViajeBooking) {
  const v = useViajeBooking(p), { b, es, pago, yo, E2, s, asiento, esCaja, cot, dest } = v, ed = (x: string) => x.replace(/ · /g, ", "), min = (x: string) => x.charAt(0).toLowerCase() + x.slice(1);
  const [toco, setToco] = useState(false), diaOk = toco || !b.dias.some((d) => d.salidas.some((z) => z.libre)); // el día no viene escogido: las horas salen al tocarlo
  const etiqueta = useAncho() >= 1024 ? "APP-NEG-TRANS-RESERVA" : "APP-NEG-TRANS-RESERVA · móvil", C = v.pay.card, desde = asiento && s.from ? v.nm(s.from) : "";
  const verbo = esCaja ? E2("Mandar una caja", "Send a box") : cot ? E2("Pedir precio", "Get a price") : E2("Reservar", "Book");
  const que = <div className="lcpa-neg"><span aria-hidden="true">{s.foto ? <Foto src={s.foto} alt="" ancho={76} /> : <Ico n="carro" s={26} />}</span><div><h2>{v.nm(s.name)}</h2><p className="lc-gris">{b.negocio.nombre}, {min(ed(enFrase(v.metaL)))}</p></div></div>;
  const cu = (t: string, d: string, c: (typeof v.cant)["adultos"], q: number) => <div className="lcpa-cu"><span><b>{t}</b>{d ? <small>{ed(d)}</small> : null}</span><CantidadLf q={q} menosL={`${E2("Uno menos", "One less")}: ${t}`} masL={`${E2("Uno más", "One more")}: ${t}`} onMenos={c.menos} onMas={c.mas} offMenos={c.min} offMas={c.max} /></div>;
  const cuantos = asiento ? <>{cu(E2("Adultos", "Adults"), "", v.cant.adultos, v.adults)}{cu(E2("Niños", "Children"), E2("También ocupan asiento", "They take a seat too"), v.cant.ninos, v.kids)}
      {b.aj.nino && v.kids > 0 ? <SwitchLf t={E2("Asiento de niño", "Child seat")} d={E2("Sin costo", "Free")} on={v.ninoSeat} onCambio={() => v.setNinoSeat(!v.ninoSeat)} /> : null}
      {b.aj.extra != null && !s.gratis ? cu(E2("Maletas extra", "Extra bags"), `${v.maletasL} ${v.cant.extra.d}`, v.cant.extra, v.extra) : <p className="lf-leg">{v.maletasL}</p>}</>
    : s.k === "priv" ? cu(E2("Personas", "People"), v.cant.personas.d, v.cant.personas, v.adults) : esCaja ? cu(E2("¿Cuántas cajas?", "How many boxes?"), v.cant.cajas.d, v.cant.cajas, v.boxes) : null;
  const fotos = cot ? <Tramo t={E2("Fotos de lo que se lleva", "Photos of what is moving")} d={E2("Con ellas te dan un precio cerrado.", "With them you get a fixed price.")}>
    {yo ? <FotosL es={es} fotos={v.fotos} max={6} subiendo={v.subiendo} subir={v.subir} quitar={(id) => v.setFotos((L) => L.filter((z) => z.id !== id))} /> : <div className="lcf-fts"><button type="button" className="lcf-ft" onClick={v.entrar}><Ic n="img" s={24} /><small>{E2("Poner foto", "Add photo")}</small></button></div>}</Tramo> : null;
  const recogenT = esCaja ? E2("¿Dónde la recogen?", "Where do they pick it up?") : cot ? E2("Desde dónde", "From where") : E2("¿Dónde te recogen?", "Where do they pick you up?");
  const recogida = asiento ? null : <Tramo t={recogenT}><div role="radiogroup" aria-label={recogenT}>{b.dirs.map((d) => <OpcionLf key={d.id} tipo="radio" nombre="recogida" on={v.pickup === d.id} off={!d.enZona} onCambio={() => v.setPickup(d.id)} t={d.t} d={d.enZona ? E2("Tu dirección", "Your address") : E2("Fuera de su zona", "Outside their area")} />)}</div>
    <FilaLf i="mas" t={yo ? b.dirs.length ? E2("Agregar otra dirección", "Add another address") : E2("Agrega tu dirección", "Add your address") : E2("Entra para escoger tu dirección", "Sign in to choose your address")} onClick={v.otraDireccion} /></Tramo>;
  const campo = (k: keyof typeof dest, l: string, ph: string, max: number, tipo = "text") => <CampoLf l={l} type={tipo} value={dest[k]} maxLength={max} placeholder={ph} autoComplete="off" onChange={(e) => v.setDest({ ...dest, [k]: e.target.value.slice(0, max) })} />;
  const recibe = esCaja ? <Tramo data-screen-label="Envío · destinatario" t={E2("¿Quién la recibe?", "Who receives it?")}>
    {campo("nombre", E2("Nombre y apellido", "First and last name"), "Rosa Núñez", 80)}{campo("tel", E2("Teléfono", "Phone"), "809 555 0148", 24, "tel")}{campo("prov", E2("Provincia o ciudad", "Province or city"), "Santiago", 60)}
    {campo("dir", E2("Dirección", "Address"), E2("Calle 5, número 12", "5th Street, number 12"), 200)}{campo("ref", E2("Referencia, si quieres", "Landmark, optional"), E2("Frente al colmado", "Across from the corner store"), 120)}
    <p className="lf-leg">{E2("Solo lo ven tú y el negocio, para entregarla.", "Only you and the business see it, to deliver it.")}</p>
    <OpcionLf tipo="checkbox" on={v.prohibido} onCambio={() => v.setProhibido(!v.prohibido)} t={E2("No lleva nada prohibido", "It has nothing forbidden")} d={v.prohibidoL} /></Tramo> : null;
  const destino = cot ? <CampoLf l={E2("Hacia dónde", "To where")} value={v.drop} maxLength={200} onChange={(e) => v.setDrop(e.target.value.slice(0, 200))} placeholder={ed(v.destinoPh).replace(/^(Ej\.:|E\.g\.) /, "")} /> : null;
  const diaT = asiento || s.k === "priv" ? E2("¿Cuándo sales?", "When do you leave?") : E2("¿Qué día?", "What day?"), horaT = asiento ? E2("Salida", "Departure") : E2("Hora de recogida", "Pickup time");
  const hora = <Tramo t={diaT} d={desde ? `${E2("Desde", "From")} ${desde}.` : s.k === "priv" ? E2("Escoge a qué hora te recogen.", "Choose when they pick you up.") : undefined}><DiasLf bajo l={diaT} dias={v.dias.map((d, k) => ({ ...d, dow: enFrase(d.dow), nota: d.off ? (b.dias[k]?.salidas.length ? E2("Lleno", "Full") : k ? (asiento ? E2("No sale", "No trips") : E2("No abre", "Closed")) : E2("Sin horas", "No times")) : undefined }))} sel={diaOk ? `d${v.i}` : null} onSel={(id) => { setToco(true); v.ponDia(id); }} />
    {!diaOk ? null : v.libres.length ? <HorasLf l={horaT} horas={v.slots.map((x) => ({ id: x.t, t: x.t, off: x.taken, nota: !asiento || (x.taken && x.q >= v.adults + v.kids) ? undefined : x.q > 0 ? E2(x.q === 1 ? "Queda 1" : `Quedan ${x.q}`, `${x.q} left`) : E2("Lleno", "Full") }))} sel={v.selT} onSel={v.ponHora} /> : <AvisoLf tono="av" t={v.sinHorasL} />}</Tramo>;
  const nota = <NotaL l={E2("Nota", "Note")} es={es} value={v.nota} onCambio={v.setNota} tope={200} ph={asiento ? E2("Llevo un bulto grande", "I have a large bag") : s.k === "priv" ? E2("Vuelo UA 1523, terminal C", "Flight UA 1523, terminal C") : E2("La entrada es por atrás", "The entrance is in the back")} />;
  const mala = v.declinada && v.tarjeta?.pm === v.declinada, paga = C ? <Tramo t={E2("Cómo pagas", "How you pay")} data-screen-label={C.screenLabel}><FilaLf i={yo && v.tarjeta ? "tarj" : "mas"} t={ed(C.label)} d={mala ? <span className="lf-err">{C.sub}</span> : yo ? E2("Hoy solo se retiene", "Only held today") : C.sub} onClick={C.onClick} der={<span className="lc-b2">{C.change}</span>} /></Tramo> : null;
  const hoy = C ? v.tot : 0, donde = b.dirs.find((d) => d.id === v.pickup)?.t, cuando = ed(v.filas[1]![1]), mitad = v.salidas?.rows[3]?.value;
  const L: [string, string | undefined | false][] = [[E2("Viajan", "Traveling"), !esCaja && !cot && ed(v.filas[2]![1]).replace(" + ", E2(" y ", " and "))], [E2("Asiento de niño", "Child seat"), asiento && v.kids > 0 && v.ninoSeat && E2("Sin costo", "Free")], [E2("Salen de", "Leaves from"), desde], [E2("Recibe", "Recipient"), esCaja && [dest.nombre, dest.prov].filter(Boolean).join(", ")],
    [esCaja || cot ? E2("Recogen en", "Pickup at") : E2("Te recogen en", "They pick you up at"), !asiento && donde], [E2("Hacia", "Going to"), cot && v.drop.trim()], [E2("Cuándo", "When"), cuando !== "—" && cuando]];
  const leg = C ? <>{E2(`Hoy solo se retiene; se cobra cuando confirman. Si no confirman o la otra ${asiento ? "salida" : "hora"} que te proponen no te sirve, no se cobra nada.`, `Today it is only held; it is charged when they confirm. If they do not confirm, or the other ${asiento ? "departure" : "time"} they propose does not work, nothing is charged.`)} {E2("Nada se agrega al llegar.", "Nothing is added on arrival.")} {E2("Cancelas gratis hasta 24 horas antes.", "Cancel free up to 24 hours before.")} {mitad ? E2(`Después ${min(mitad)}.`, `After that, ${min(mitad)}.`) : ""} {esCaja ? E2("Si no recogen tu caja, te devuelven todo.", "If they do not pick up your box, you get everything back.") : E2("Si no sale, te devuelven todo.", "If it does not run, you get everything back.")} {v.salidas?.foot}</>
    : cot ? E2("Te mandan un precio cerrado. No se cobra nada hasta que lo aceptes, y nada se agrega ese día.", "They send you a fixed price. Nothing is charged until you accept it, and nothing is added that day.") : E2("Pagas al negocio. No se cobra nada en la app.", "You pay the business. Nothing is charged in the app.");
  const lado = <TotalL data-screen-label={v.pay.screenLabel} t={E2("Resumen", "Summary")} filas={[...L.filter((x): x is [string, string] => !!x[1]), ...v.pay.lines.map((x) => [ed(x.label), x.value] as [string, string])]} total={[E2("Hoy", "Today"), v.dinero(hoy)]} tras={!C && !cot && !s.gratis && [E2("Al negocio", "To the business"), v.dinero(v.tot)]}>
    <p className="lf-leg" data-screen-label={v.salidas?.screenLabel}>{leg}</p><p className="lf-leg" data-avisos-viaje="">{v.linea} {E2("Te avisamos cuando confirmen, cuando salga y si va tarde.", "We let you know when they confirm, when it leaves and if it is late.")}</p></TotalL>;
  const DICE: Record<string, string> = { [E2("Completa el destinatario", "Complete the recipient")]: E2("Falta quién la recibe", "Add who receives it"), [E2("Confirma lo que no se puede mandar", "Confirm what can’t be shipped")]: E2("Confirma lo que va en la caja", "Confirm what is in the box"), [E2("Agrega al menos una foto", "Add at least one photo")]: E2("Pon al menos una foto", "Add at least one photo"), [E2("Elige la salida", "Pick the departure")]: diaOk ? E2("Escoge la hora", "Choose the time") : E2("Escoge el día", "Choose the day") };
  const st = v.soloTarjeta, cta = v.ocupado ? E2("Enviando", "Sending") : st ? v.tarjetaL2 : verbo;
  return <Flujo es={es} pantalla="APP-NEG-TRANS-RESERVA" etiqueta={etiqueta} barraEtiqueta="Reserva · barra" titulo={verbo} volver={v.volver} error={v.error} lado={lado}
    izq={<>{que}{fotos}{cuantos}{esCaja || cot ? <>{recogida}{destino}{hora}{recibe}</> : <>{hora}{recogida}</>}{nota}{paga}</>}
    barra={{ v: v.dinero(hoy), cta, al: () => (st ? v.setHoja(true) : void v.enviar()), off: (!v.listo && !st) || v.ocupado, falta: !v.listo && !st ? DICE[v.falta] ?? v.falta : null }}
    capas={<>{v.V.hoja}{v.llave.hoja}{v.hoja && pago ? <MetodoPago Vista={TarjetasLimpias} es={es} tarjetas={v.tarjetas} sel={v.tarjeta?.pm ?? null} declinada={v.declinada} modo={pago.modo} pk={pago.pk} nota={v.notaTarjeta} onClose={() => v.setHoja(false)} onUsar={v.usar} /> : null}</>} />;
}
