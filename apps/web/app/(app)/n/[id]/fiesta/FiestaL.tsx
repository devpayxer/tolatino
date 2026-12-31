"use client";
/* 30 dic (MG) · Pedir la fecha de una fiesta (o una visita al salón) con el diseño nuevo. Como The Bash (qué celebran, cuántos, cuándo y dónde, y el depósito aparte del resto) y Peerspace (los invitados y las
   horas cambian el precio a la vista). Solo pinta: precio, depósito, plazos y lo que se envía salen de useBookingFiestaV. */
import { useState } from "react";
import { Foto } from "@tolatino/ui";
import { AvisoLf, CampoLf, CantidadLf, DiasLf, FilaLf, HorasLf, Ico, OpcionLf, PildoraLf, SwitchLf } from "@tolatino/ui/limpio-formas";
import { useAncho } from "@/app/_ancho/Ancho";
import { EVT, GUESTS } from "@/lib/fiestas-comun";
import { MetodoPago } from "../../../pago/MetodoPago";
import { TarjetasLimpias } from "../../../pago/limpio/Tarjetas";
import { enFrase } from "../limpio/Comun";
import { Flujo, NotaL, TotalL, Tramo } from "../limpio/Flujo";
import "../limpio/pedir-a.css";
import { horaL, useBookingFiestaV, type PropsBookingFiestaV } from "./Booking";

export function FiestaL(p: PropsBookingFiestaV) {
  const v = useBookingFiestaV(p), { b, es, pago, yo, E2, s, vis } = v, ed = (x: string) => x.replace(/ · /g, ", "), min = (x: string) => x.charAt(0).toLowerCase() + x.slice(1), C = v.pay.card;
  // La fecha no viene escogida, salvo la que se tocó en la página del negocio: las horas y los plazos de ese día salen al tocarla.
  const [toco, setToco] = useState(!!v.inicial.dia && v.inicial.dia === v.dia), ponDia = (d: string) => { setToco(true); v.ponDia(d); };
  const etiqueta = useAncho() >= 1024 ? "APP-NEG-FIESTA-BOOKING" : "APP-NEG-FIESTA-BOOKING · móvil", verbo = vis ? E2("Apartar la visita", "Book the tour") : E2("Pedir la fecha", "Request the date");
  const que = <div className="lcpa-neg"><span aria-hidden="true">{s.foto ? <Foto src={s.foto} alt="" ancho={76} /> : <Ico n="cal" s={26} />}</span><div><h2>{ed(v.nm(s.name))}</h2><p className="lc-gris">{b.negocio.nombre}, {min(v.metaL.split(" · ")[0]!)}</p></div></div>;
  const cu = (t: string, d: string, q: number | string, c: (typeof v.cant)["horas"]) => <div className="lcpa-cu"><span><b>{t}</b>{d ? <small>{d}</small> : null}</span><CantidadLf q={q} menosL={`${E2("Uno menos", "One less")}: ${t}`} masL={`${E2("Uno más", "One more")}: ${t}`} onMenos={c.menos} onMas={c.mas} offMenos={c.min} offMas={c.max} /></div>;
  const cabe = Math.min(b.aj.guests ?? Infinity, s.cap ?? Infinity), G = GUESTS as readonly number[], k = Math.max(0, G.indexOf(v.g)), sube = G[k + 1];
  const inv = { menos: () => v.setG(G[Math.max(0, k - 1)]!), mas: () => { if (sube) v.setG(sube); }, min: k <= 0, max: !sube || sube > cabe };
  const fiesta = vis ? null : <><Tramo t={E2("¿Qué celebran?", "What are you celebrating?")}><div className="lf-pils" role="group" aria-label={E2("Evento", "Event")}>{EVT.map(([x, a, z]) => <PildoraLf key={x} on={v.ev === x} onClick={() => v.setEv(v.ev === x ? "" : x)}>{es ? a : z}</PildoraLf>)}</div></Tramo>
    {cu(E2("Invitados", "Guests"), s.k === "unid" && s.per ? E2(`Hacen falta ${v.qtyR}, 1 cada ${s.per}`, `You need ${v.qtyR}, 1 per ${s.per}`) : Number.isFinite(cabe) ? E2(`Caben hasta ${cabe}`, `Fits up to ${cabe}`) : "", v.g === 300 ? "300+" : v.g, inv)}{v.capBad ? <AvisoLf tono="ro" alerta t={v.cabenL} /> : null}
    {s.k === "hora" ? cu(E2("¿Cuántas horas?", "How many hours?"), s.min ? E2(`Mínimo ${s.min} h`, `Minimum ${s.min} h`) : "", v.hR ?? 1, v.cant.horas) : null}{s.k === "unid" && !s.per ? cu(E2("¿Cuántos?", "How many?"), s.u ? v.nm(s.u) : "", v.qtyR, v.cant.unidades) : null}</>;
  const diaT = vis ? E2("¿Qué día pasas?", "What day do you come?") : E2("Escoge la fecha", "Choose the date"), dia = v.fechaL.split(" · ")[0]!;
  const hora = <Tramo t={diaT} d={vis ? (toco ? `${dia}.` : undefined) : `${toco ? `${dia}. ` : ""}${E2("Una fecha ocupada no se puede pedir.", "A booked date cannot be requested.")}`}><DiasLf bajo l={diaT} dias={v.dias.map((d) => ({ ...d, dow: enFrase(d.dow), nota: b.ocupadas.includes(d.id) ? E2("Ocupado", "Booked") : d.off ? E2("No hay", "None") : undefined }))} sel={v.lejos || !toco ? null : v.dia} onSel={ponDia} />
    {!toco ? null : v.libreHoy ? <HorasLf l={vis ? E2("Hora de la visita", "Tour time") : E2("Hora de inicio", "Start time")} horas={v.slots.map((x) => ({ id: x.t, t: x.t, off: x.taken, nota: x.taken ? E2("Ocupada", "Taken") : undefined }))} sel={v.hSel != null ? horaL(v.hSel) : null} onSel={v.ponHora} /> : <AvisoLf tono="ro" t={v.libreL} />}
    {!vis ? <CampoLf type="date" l={E2("Otra fecha", "Another date")} aria-label={E2("Otra fecha", "Another date")} value={v.lejos} min={v.minDia} max={b.hasta} onChange={(e) => { if (e.target.value) ponDia(e.target.value); }} /> : null}</Tramo>;
  const casa = v.donde?.k === "casa" ? v.donde.id : null, salon = v.donde?.k === "salon" ? v.donde.id : null, dondeT = E2("¿Dónde es la fiesta?", "Where is the party?");
  const donde = b.va ? <Tramo t={dondeT}><div role="radiogroup" aria-label={dondeT}>
      {b.dirs.map((d) => <OpcionLf key={`c${d.id}`} tipo="radio" nombre="donde" on={casa === d.id} off={!d.enZona} onCambio={() => v.setDonde({ k: "casa", id: d.id })} t={d.t} d={!d.enZona ? E2("Fuera de su zona", "Outside their area") : b.zone ? E2(`Dentro de las ${b.zone} millas que cubren`, `Within the ${b.zone} miles they cover`) : E2("Tu dirección", "Your address")} />)}
      {b.salones.map((x) => <OpcionLf key={`s${x.id}`} tipo="radio" nombre="donde" on={salon === x.id} onCambio={() => v.setDonde({ k: "salon", id: x.id })} t={x.nombre} d={[E2("Salón", "Venue"), x.dir].filter(Boolean).join(", ")} />)}</div>
    <FilaLf i="mas" t={E2("Agregar otra dirección", "Add another address")} d={b.zone ? v.vanL : undefined} onClick={v.otraDireccion} /></Tramo> : null;
  const nota = <NotaL l={E2("Nota", "Note")} es={es} value={v.nota} onCambio={v.setNota} tope={300} ph={vis ? E2("Vamos a ser 3 personas", "There will be 3 of us") : E2("La entrada es por atrás", "The entrance is in the back")} />;
  const avisos = <SwitchLf t={E2("Avisos", "Alerts")} d={E2("Cuando confirmen y una semana antes", "When they confirm and a week before")} on={v.sms} onCambio={() => v.setSms(!v.sms)} />;
  const mala = v.declinada && v.tarjeta?.pm === v.declinada, paga = C ? <Tramo t={E2("Cómo pagas", "How you pay")} data-screen-label={C.screenLabel}><FilaLf i={yo && v.tarjeta ? "tarj" : "mas"} t={ed(C.label)} d={mala ? <span className="lf-err">{C.sub}</span> : yo ? E2("Hoy solo se retiene", "Only held today") : C.sub} onClick={C.onClick} der={<span className="lc-b2">{C.change}</span>} /></Tramo> : null;
  const ev = EVT.find((x) => x[0] === v.ev), dondeL = v.filas.at(-1)![1], resto = v.pay.rows[1]?.value;
  const L = ([[E2("Celebran", "Celebrating"), !vis && ev ? (es ? ev[1] : ev[2]) : ""], [E2("Invitados", "Guests"), vis ? "" : v.g === 300 ? "300+" : String(v.g)], [E2("Dónde", "Where"), dondeL === "—" ? "" : dondeL], [E2("Cuándo", "When"), v.hSel != null ? `${dia}, ${horaL(v.hSel)}` : ""], [E2("Dura", "Length"), enFrase(v.duraL).toLowerCase().replace(/^1 (hora|hour)s$/, "1 $1")]] as [string, string][]).filter((x) => x[1]);
  // Lo que se libera va dicho en una frase; aquí quedan las fechas en que se devuelve o se pierde el depósito, tal como las calcula la pantalla de siempre.
  const cancela = [...new Set((v.salidas?.rows ?? []).map((r) => String(r.value)))].filter((x) => !/^(Se libera|Released)/.test(x)).map((x) => `${x} ${E2("si", "if")} ${v.salidas!.rows.filter((r) => r.value === x).map((r) => min(String(r.label))).join(E2(" o ", " or "))}.`).join(" "), foot = v.salidas?.foot.replace(/^Faltan 1 días/, "Falta 1 día").replace(/is 1 days/, "is 1 day");
  const lado = <TotalL data-screen-label={v.pay.screenLabel} t={E2("Resumen", "Summary")} filas={[...L, ...v.pay.lines.map((x) => [ed(x.label), x.value] as [string, string])]} total={[E2("Hoy", "Today"), v.dinero(v.dep)]} tras={!!resto && [v.dep ? E2("El resto, al negocio", "The rest, to the business") : E2("Al negocio", "To the business"), resto]}>
    {vis ? <p className="lf-leg">{E2("Es gratis. No aparta la fecha de tu fiesta.", "It is free. It does not hold your party date.")}</p> : <><p className="lf-leg" data-screen-label={v.salidas?.screenLabel}>{E2("Contestan en 24 horas.", "They reply within 24 hours.")} {E2("Si no pueden o la otra hora que te proponen no te sirve, no se cobra nada.", "If they cannot, or the other time they propose does not work, nothing is charged.")} {C ? E2("Hoy solo se retiene; se cobra cuando confirman.", "Today it is only held; it is charged when they confirm.") : E2("Cancelar es gratis: no pagas depósito en la app.", "Cancelling is free: you pay no deposit in the app.")} {toco ? <>{cancela} {foot}</> : null}</p>
      <p className="lf-leg" data-screen-label="Booking · bueno saber">{v.linea} {v.buenoL.at(-1)}</p></>}</TotalL>;
  const st = v.soloTarjeta, cta = v.ocupado ? E2("Enviando", "Sending") : st ? v.tarjetaL2 : verbo, falta = !vis && !v.ev ? E2("Escoge qué celebran", "Choose what you are celebrating") : !v.capBad && !toco ? (vis ? E2("Escoge el día", "Choose the day") : E2("Escoge la fecha", "Choose the date")) : !v.capBad && v.libreHoy && v.hSel == null ? E2("Escoge la hora", "Choose the time") : v.falta.replace(E2("Esa fecha está ocupada. Elige otra.", "That date is booked. Pick another."), E2("Escoge otra fecha", "Choose another date"));
  return <Flujo es={es} pantalla="APP-NEG-FIESTA-BOOKING" etiqueta={etiqueta} barraEtiqueta="Booking · barra" titulo={verbo} volver={v.volver} error={v.error} izq={<>{que}{fiesta}{hora}{donde}{nota}{avisos}{paga}</>} lado={lado}
    barra={{ v: v.dinero(v.dep), cta, al: () => (st ? v.setHoja(true) : void v.enviar()), off: (!v.listo && !st) || v.ocupado, falta: !v.listo && !st ? falta : null }}
    capas={<>{v.V.hoja}{v.llave.hoja}{v.hoja && pago ? <MetodoPago Vista={TarjetasLimpias} es={es} tarjetas={v.tarjetas} sel={v.tarjeta?.pm ?? null} declinada={v.declinada} modo={pago.modo} pk={pago.pk} nota={v.notaTarjeta} onClose={() => v.setHoja(false)} onUsar={v.usar} /> : null}</>} />;
}
