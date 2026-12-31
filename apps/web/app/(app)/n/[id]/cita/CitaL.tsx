"use client";
/* 30 dic (MG) · Pedir una cita con el diseño nuevo (cliente.limpio): Día y hora → Detalles → Revisa y envía. Como Fresha y Booksy. Solo pinta: todo sale de useCita (Booking.tsx). */
import { Ic } from "@tolatino/ui/limpio-cliente";
import { AvisoLf, CampoLf, DiasLf, HorasLf, OpcionLf, PildoraLf, SwitchLf } from "@tolatino/ui/limpio-formas";
import { LugarL } from "../limpio/LugarL";
import { conRed } from "@/lib/con-red";
import { TUTOR } from "@/lib/inscripciones-comun";
import { verAviso } from "@/lib/ver-aviso";
import { MetodoPago } from "../../../pago/MetodoPago";
import { TarjetasLimpias } from "../../../pago/limpio/Tarjetas";
import { avisameHora } from "../acciones-cita";
import { enFrase } from "../limpio/Comun";
import { Flujo, GenteL, NotasL, PagoL, PlazoL, QueEs, ResumenL, SalidasL, Tramo } from "../limpio/Flujo";
import { FotosL } from "../limpio/FotosL";
import { PreguntasL } from "../limpio/PreguntasL";
import { diaS, durL, horaL } from "../Servicios";
import { zonaCarro } from "../visita/acciones";
import { diaLargo, useCita, type PropsCita } from "./Booking";

const IC = { clock: "hora", users: "gente", check: "ok", bell: "camp" } as const;
export function CitaL(p: PropsCita) {
  const v = useCita(p), { cp, s, es, E2, nm, cambiar, con, hSel, aDom, para, H, i } = v, ed = (x: string) => x.replace(/ · /g, ", ");
  const nota0 = v.nota0.replace(/(\S) (Desde|From) /, (_, a: string, d: string) => `${a} ${d.toLowerCase()} `);
  const cambio = cambiar ? <AvisoLf tono="av" t={cambiar.st === "pend" ? E2("Cambiando tu solicitud", "Changing your request") : E2(`Cambiando tu cita de ${diaS(cp.hoy, cambiar.i, es).toLowerCase()}, ${horaL(cambiar.m)}`, `Changing your booking for ${diaS(cp.hoy, cambiar.i, es)}, ${horaL(cambiar.m)}`)}
    d={cambiar.st === "pend" ? E2(`Elige la nueva hora y revisa tu nota. ${v.who1} todavía no ha respondido.`, `Pick the new time and check your note. ${v.who1} hasn't replied yet.`) : E2(`Tu hora actual sigue tuya hasta que ${v.who1} confirme la nueva.`, `Your current time stays yours until ${v.who1} confirms the new one.`)} /> : null;
  const que = <QueEs foto={s.foto ?? cp.negocio.foto} neg={cp.negocio.nombre} t={nm(s.name)} d={ed(v.optL || v.addL || nm(s.desc))} l={`${durL(v.P.dur)}, ${v.din(v.P.cents).replace(/^(Desde|From)/, (d) => d.toLowerCase())}${v.dep ? `, ${E2("depósito", "deposit")} ${v.dinero(v.dep)}` : ""}`} ic="cal" />;
  const hora = <>
    {v.people.length || (v.seFue !== null && !v.silla && v.hacen.length) ? <Tramo t={E2("Con quién", "With whom")} d={<>{ed(v.linea0)}</>}><GenteL l={E2("Con quién", "With whom")} gente={v.people} sel={con} onSel={(id) => { v.setCon(id); v.setH(null); v.setAsig(null); v.setError(null); }} cualquiera={v.silla ? undefined : E2("Cualquiera", "Anyone")} /></Tramo>
      : <Tramo t={v.whoCard.name} d={[ed(v.linea0), enFrase(v.whoCard.apr)].filter(Boolean).join(". ")}>{null}</Tramo>}
    {!con && v.seFue ? <AvisoLf tono="av" alerta caja={verAviso} data-pieza="elige-otra" t={v.hacen.length ? v.seFue : E2("Quien te atendía ya no recibe citas y nadie más puede tomar esta con el mismo precio y depósito. Escríbele al negocio o cancélala.", "The person who saw you no longer takes bookings and nobody else can take this one at the same price and deposit. Message the business or cancel it.")} /> : null}
    {v.porQueNo.length ? <div data-pieza="no-se-ofrece">{v.porQueNo.map((t) => <p key={t} className="lf-leg">{t}</p>)}</div> : null}
    {con ? <Tramo t={E2("Qué día", "Which day")}>{v.dias.length ? <DiasLf l={E2("Qué día", "Which day")} dias={v.dias.map((d) => ({ ...d, dow: enFrase(d.dow), num: String(d.num) }))} sel={`d${i}`} onSel={(id) => { v.setI(Number(id.slice(1))); v.setH(null); v.setAsig(null); }} /> : <div className="lcf-espera" />}
      {v.cargando && !H ? <div className="lcf-espera" data-alto="" /> : v.hayLibres ? <div aria-busy={v.cargando}>{v.grupos.map((g) => <div key={g.k}><h3>{enFrase(g.k)}</h3><HorasLf l={enFrase(g.k)} horas={g.slots.map((x) => ({ id: x.t, t: x.t, off: x.taken }))} sel={hSel != null ? horaL(hSel) : null} onSel={v.onSlot} /></div>)}</div>
        : <AvisoLf t={E2(`No quedan horas el ${diaLargo(cp.hoy, i, es)}`, `No times left on ${diaLargo(cp.hoy, i, es)}`)}>
          {H?.sig ? <button type="button" className="lc-b2" onClick={() => { v.setI(H.sig!.i); v.setH(null); }}>{E2(`Ver el ${diaS(cp.hoy, H.sig.i, es).toLowerCase()}, desde las ${horaL(H.sig.m)}`, `See ${diaS(cp.hoy, H.sig.i, es)}, from ${horaL(H.sig.m)}`)}</button> : null}
          <button type="button" className="lc-b2" aria-pressed={v.alerta} onClick={async () => { if (!v.yo) return v.entrar(); const r = await conRed(() => avisameHora(cp.negocio.id, con, i, !v.alerta)); if (r.ok) { v.setAlerta(r.on); v.setError(null); } else if (r.msg) v.setError(es ? r.msg.es : r.msg.en); }}><Ic n="camp" s={18} />{v.alerta ? E2("Te avisamos si se libera una hora", "We will tell you if a time opens up") : E2("Avísame si se libera una hora", "Tell me if a time opens up")}</button></AvisoLf>}</Tramo> : null}
    {hSel != null ? <p className="lcf-hor"><Ic n="hora" s={20} />{E2(`De ${horaL(hSel)} a ${horaL(v.end!)}, más o menos (${durL(v.P.dur)})`, `From ${horaL(hSel)} to about ${horaL(v.end!)} (${durL(v.P.dur)})`)}</p> : null}{v.agenda ? <p className="lf-leg">{v.agenda}</p> : null}</>;
  const donde = cambiar || !cp.dom ? null : <>{cp.dom === "elige" ? <Tramo t={E2("Dónde", "Where")} data-pieza="donde-es"><div role="radiogroup" aria-label={E2("Dónde es", "Where it is")}>{([["local", E2("En el local", "At the shop"), cp.negocio.direccion ?? cp.negocio.nombre], ["dom", E2("A domicilio", "At your place"), E2("Van a tu dirección", "They come to your address")]] as const).map(([k, l, d]) => <OpcionLf key={k} tipo="radio" nombre="donde" data-donde={k} on={v.donde === k} onCambio={() => { v.setElige(k); v.setError(null); }} t={l} d={d} />)}</div></Tramo> : null}
    {aDom ? <Tramo t={E2("Tu dirección", "Your address")}><LugarL es={es} persona dirs={v.dirs} valor={v.lugar} onValor={(x) => { v.setLugar(x); v.setError(null); }} onEntrar={v.yo ? undefined : v.entrar} zona={{ negocio: cp.negocio.nombre, comprobar: (x) => zonaCarro(cp.negocio.id, x), onZona: v.setZona }} /></Tramo> : null}</>;
  const det = <>
    {v.mascota ? <div data-screen-label="Booking · carnet"><AvisoLf t={E2("Lleva el carnet de vacunas de tu mascota", "Bring your pet’s vaccination record")} d={E2("La tienda lo revisa al llegar. Aquí no se sube ni se guarda.", "The shop checks it when you arrive. It is not uploaded or saved here.")} /></div> : !cambiar ? <Tramo t={E2("Para quién es", "Who is it for")}><div role="radiogroup" aria-label={E2("Para quién es", "Who is it for")}>{v.whos.map(([k, l, d]) => <OpcionLf key={k} tipo="radio" nombre="para" on={para === k} onCambio={() => v.setPara(k)} t={l} d={ed(d)} />)}</div>
      {para !== "me" ? <CampoLf l={para === "kid" ? E2("Nombre del niño o niña", "Child's name") : E2("Nombre", "Name")} value={v.nombre} onChange={(e) => v.setNombre(e.target.value.slice(0, 40))} placeholder={para === "kid" ? E2("Solo el nombre de pila", "First name only") : E2("Nombre y apellido", "First and last name")} /> : null}
      {para === "kid" ? <><h3>{E2("Edad", "Age")}</h3><div className="lf-pils">{["1–3", "4–7", "8–12", "13–17"].map((a) => <PildoraLf key={a} on={v.edad === a} onClick={() => v.setEdad(a)}>{`${a}${E2(" años", " yrs")}`}</PildoraLf>)}</div><OpcionLf tipo="checkbox" caja on={v.tutor} onCambio={() => v.setTutor(!v.tutor)} t={nm(TUTOR)} />
        <p className="lf-leg">{E2("Su nombre, su edad y la nota se guardan cifrados: solo los ve el negocio y se borran solos después de la cita. No escribas fechas de nacimiento ni números de seguro social.", "Their name, age and the note are stored encrypted: only the business sees them and they are deleted on their own after the appointment. Do not write birth dates or social security numbers.")}</p></> : null}</Tramo> : null}
    {v.edadMin > 0 ? <OpcionLf tipo="checkbox" caja on={v.mayor} onCambio={() => v.setMayor(!v.mayor)} t={para === "me" ? E2(`Tengo ${v.edadMin} años o más`, `I am ${v.edadMin} or older`) : E2(`La persona tiene ${v.edadMin} años o más`, `The person is ${v.edadMin} or older`)} d={E2(`Este servicio es solo para mayores de ${v.edadMin}. El negocio puede pedir identificación.`, `This service is only for people ${v.edadMin} or older. The business may ask for ID.`)} /> : null}
    {v.pide?.preguntas.length ? <PreguntasL es={es} pide={{ ...v.pide, aviso: undefined, ask: { ...v.pide.ask, seguro: false } }} resp={v.resps} setResp={v.setResps} seguro={null} setSeguro={() => {}} /> : null}{v.pide?.aviso ? <div data-screen-label="Booking · aviso"><AvisoLf t={es ? v.pide.aviso.es : v.pide.aviso.en} /></div> : null}
    <CampoLf area l={`${E2("Nota para ", "Note for ")}${v.stfN ?? (v.silla && v.quien ? v.quien.corto : cp.negocio.nombre)}`} value={v.nota} onChange={(e) => v.setNota(e.target.value.slice(0, 280))} placeholder={v.notePh} ayuda={cambiar?.nino ? E2("La nota se guarda cifrada con sus datos: solo la ve el negocio.", "The note is stored encrypted with their details: only the business sees it.") : undefined} />
    {!cambiar ? <><h3>{v.fotoReq ? E2("Foto de referencia", "Reference photo") : E2("Foto de referencia, si quieres", "Reference photo, if you want")}</h3><FotosL es={es} fotos={v.fotos} max={3} subiendo={v.subiendo} subir={v.subir} quitar={(id) => v.setFotos((L) => L.filter((z) => z.id !== id))} />{para === "kid" ? <p className="lf-leg">{E2("Solo el estilo o el trabajo que quieres: que no salga tu niño ni sus datos.", "Only the style or work you want: without your child or their details in it.")}</p> : null}
      <SwitchLf t={E2("Recordatorio", "Reminder")} d={E2("24 horas y 2 horas antes, en Avisos", "24 hours and 2 hours before, in Alerts")} on={v.sms} onCambio={() => v.setSms(!v.sms)} /></> : null}</>;
  const resumen = <Tramo t={E2("Tu cita", "Your booking")} d={[v.whoCard.name, ed(v.linea0)].filter(Boolean).join(", ")}><ResumenL filas={v.filas as [string, string][]} /></Tramo>;
  const antes = v.auto ? null : <PlazoL negocio={cp.negocio.id} i={i} m={hSel} cambiar={cambiar?.numero} vigente={cambiar?.st === "ok"} quien={v.who1} resp={v.resp} es={es} />;
  const rechazo = v.declinada && v.tarjeta?.pm === v.declinada ? <AvisoLf tono="ro" data-screen-label="Booking · tarjeta rechazada" t={E2("Tu tarjeta fue rechazada", "Your card was declined")} d={E2("No se cobró nada. Usa otra tarjeta para enviar la solicitud.", "Nothing was charged. Use another card to send the request.")}><button type="button" className="lc-b2" onClick={() => v.setHoja(true)}>{E2("Cambiar tarjeta", "Change card")}</button></AvisoLf> : null;
  const sal = v.salidas ? <SalidasL {...v.salidas} /> : null, pol = <NotasL titulo={E2("Antes de enviar", "Before you send")} l={v.pol.map(([k, t]) => [IC[k as keyof typeof IC] ?? "ayu", t])} />;
  const cta = v.ocupado ? E2("Enviando…", "Sending…") : v.soloTarjeta ? v.tarjetaL2 : v.enviarL, fin = v.paso === 2;
  return <Flujo es={es} pantalla="APP-NEG-BOOKING" etiqueta="Booking" titulo={cambiar ? E2("Cambiar tu cita", "Change your booking") : E2("Pedir cita", "Book")} volver={v.volver} error={v.error}
    
    izq={<>{cambio}{que}{hora}{donde}{det}{sal}{pol}</>} lado={<>{resumen}{antes}{rechazo}<PagoL {...v.pay} /></>}
    
    barra={{ k: v.payK, v: v.payV, cta, al: () => (v.soloTarjeta ? v.setHoja(true) : void v.enviar()), off: (!v.listo && !v.soloTarjeta) || v.ocupado, nota: nota0, falta: !v.listo && !v.soloTarjeta ? v.falta : null }}
    capas={<>{v.V.hoja}{v.llave.hoja}{v.hoja && v.pago ? <MetodoPago Vista={TarjetasLimpias} es={es} tarjetas={v.tarjetas} sel={v.tarjeta?.pm ?? null} declinada={v.declinada} modo={v.pago.modo} pk={v.pago.pk}
      nota={`${E2("Para tu depósito de ", "For your ")}${v.dinero(v.dep)}${E2(". ", " deposit. ")}${v.auto ? E2("Se cobra al confirmar.", "Charged on confirmation.") : E2("Se retiene al enviar y se cobra cuando el negocio confirma.", "Held when you send and charged when the business confirms.")}`} onClose={() => v.setHoja(false)}
      onUsar={(t, nueva) => { if (nueva && !v.tarjetas.some((x) => x.pm === nueva.pm)) v.setTarjetas((L) => [nueva, ...L]); v.setTarjeta(t); v.setHoja(false); if (t.pm !== v.tarjeta?.pm) v.setError(null); }} /> : null}{v.fallo}</>} />;
}
