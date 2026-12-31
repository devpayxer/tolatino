"use client";
/* 30 dic (MG) · Pedir una visita a una casa, una prueba de manejo o una llamada con el diseño nuevo. Como Zillow (día, hora y listo) y CarGurus (qué llevar). Todo sale de useVisita. */
import type { ReactNode } from "react";
import { AvisoLf, CampoLf, DiasLf, HorasLf, OpcionLf, SwitchLf } from "@tolatino/ui/limpio-formas";
import { leerEntero, malEscrito, tecleo } from "@/lib/dinero-comun";
import { ANIMALES_SERVICIO, EHO } from "@/lib/inmuebles-comun";
import { AVISO_NOTA, LICENCIA, QUIEN, SIN_MOVERLO, TENGO_LICENCIA, diaVis, horaVis } from "@/lib/visitas-inm-comun";
import { enFrase } from "../limpio/Comun";
import { Flujo, fr, NotasL, PagoL, QueEs, ResumenL, Tramo } from "../limpio/Flujo";
import { horaLibre } from "./ElegirHora";
import { useVisita, type PropsVisita } from "./Visita";

export function VisitaL(pr: PropsVisita) {
  const v = useVisita(pr), { b, es, E2, nm, it, Q, llamada, prueba, carro, totalK, totalL } = v, dias = [...new Set(b.horas.map((h) => h.dia))], tK = enFrase(totalK);
  const corto = (d: string) => ({ dow: (diaVis(d, es).split(" ")[0] ?? "").slice(0, 3), num: String(Number(d.slice(8))) });
  const que = <QueEs foto={it.foto} t={nm(it.name)} d={[it.apartado ? E2("Apartado en persona", "Held in person") : "", nm(it.sub).replace(/ · /g, ", ")].filter(Boolean).join(", ")} l={it.que === "visita" || carro ? `${tK} ${totalL}` : undefined} cambiar={v.volver} cambiarL={E2("Cambiar", "Change")} ic={carro ? "cal" : "casa"} />;
  const linea = <NotasL l={[["ok", nm(b.linea)]]} />;
  const cerrado = `${b.pausa ? E2(`${b.negocio.nombre} no recibe solicitudes en la app por ahora.`, `${b.negocio.nombre} is not taking requests in the app right now.`) : b.tope ? E2(`${b.negocio.nombre} ya recibió las solicitudes de este mes en la app.`, `${b.negocio.nombre} already got this month's in-app requests.`) : E2("Todavía no hay horas para pedir en la app.", "There are no times to request in the app yet.")} ${E2("Llama al lugar: te dicen las horas.", "Call the place: they tell you the times.")}`;
  const hora = v.bloqueado ? <AvisoLf tono="av" t={cerrado}>{b.negocio.telefono ? <button type="button" className="lc-b2" onClick={v.llamar}>{E2("Llamar", "Call")}</button> : null}</AvisoLf>
    : <Tramo t={nm(Q.dia)}><DiasLf l={nm(Q.dia)} dias={dias.map((d) => ({ id: d, ...corto(d) }))} sel={v.dia} onSel={(d) => { v.setDia(d); v.setHora(null); }} /><h3>{E2("Hora", "Time")}</h3>
      <HorasLf l={E2("Hora", "Time")} dos horas={b.horas.filter((h) => h.dia === v.dia).map((h) => ({ id: h.id, t: horaVis(h.min), off: !horaLibre(h), nota: h.libres == null ? E2("Libre", "Open") : h.libres ? E2(h.libres === 1 ? "Queda 1" : `Quedan ${h.libres}`, `${h.libres} left`) : E2("Tomada", "Taken") }))} sel={v.hora} onSel={v.setHora} />
      {llamada ? <p className="lf-leg">{E2("Es la hora en que te llaman. El negocio ve el teléfono de tu cuenta solo cuando confirma. No se piden ingresos, crédito ni papeles por la app.", "It is the time they call you. The business sees your account phone only once it confirms. No income, credit or papers are asked in the app.")}</p> : null}</Tramo>;
  const casa = b.casa && !v.bloqueado ? <div data-screen-label="Visita · prueba en casa"><SwitchLf t={E2("Prueba de manejo en tu casa", "Test drive at your home")} d={E2("El dealer ve tu dirección solo cuando confirma.", "The dealer sees your address only once confirmed.")} on={v.casa} onCambio={() => v.setCasa(!v.casa)} />
    {v.casa ? <><CampoLf l={E2("Calle y número", "Street address")} value={v.calle} onChange={(e) => v.setCalle(e.target.value.slice(0, 120))} autoComplete="street-address" /><CampoLf l={E2("Código postal", "ZIP code")} value={v.zip} inputMode="numeric" onChange={(e) => v.setZip(e.target.value.replace(/\D/g, "").slice(0, 5))} autoComplete="postal-code" /></> : null}</div> : null;
  const resumen = <Tramo t={E2("Resumen", "Summary")} d={b.negocio.nombre}><ResumenL filas={v.filas} /></Tramo>;
  const bueno = <><NotasL titulo={E2("Bueno saber", "Good to know")} data-screen-label="Visita · bueno saber" l={[...v.buenoL.map((t) => ["ok", t] as ["ok", string]), ...(it.que === "lote" ? [["ayu", <b key="l">{nm(SIN_MOVERLO)}</b>] as ["ayu", ReactNode]] : []), ...(prueba ? [["ayu", <b key="p">{nm(LICENCIA)}</b>] as ["ayu", ReactNode]] : [])]} />
    {prueba ? <OpcionLf tipo="checkbox" caja on={v.licencia} onCambio={() => v.setLicencia(!v.licencia)} t={nm(TENGO_LICENCIA)} d={E2("No pedimos el número ni la foto de tu licencia: la enseñas en persona.", "We do not ask for your license number or photo: you show it in person.")} /> : null}</>;
  const mal = malEscrito(E2, v.tMiles, leerEntero);
  const cambio = b.trade ? <div data-screen-label="Visita · carro a cambio"><SwitchLf t={E2("Tengo un carro para dar a cambio", "I have a trade-in")} d={E2("Opcional. El dealer te dice cuánto vale en persona.", "Optional. The dealer tells you its value in person.")} on={v.trade} onCambio={() => v.setTrade(!v.trade)} />
    {v.trade ? <div className="lcf-dos"><CampoLf l={E2("Año", "Year")} value={v.tYear} inputMode="numeric" onChange={(e) => v.setTYear(e.target.value.replace(/\D/g, "").slice(0, 4))} />
      <CampoLf l={E2("Millas", "Miles")} value={v.tMiles} inputMode="numeric" error={mal || null} onChange={(e) => v.setTMiles(tecleo(e.target.value))} />
      <CampoLf l={E2("Marca", "Make")} value={v.tMake} onChange={(e) => v.setTMake(e.target.value.slice(0, 30))} /><CampoLf l={E2("Modelo", "Model")} value={v.tModel} onChange={(e) => v.setTModel(e.target.value.slice(0, 30))} /></div> : null}</div> : null;
  const extras = <>{cambio}{b.rubro !== "inm" ? <CampoLf area l={E2("Nota", "Note")} value={v.nota} onChange={(e) => v.setNota(e.target.value.slice(0, 200))} placeholder={E2(`Algo que deba saber ${nm(QUIEN[b.rubro])}…`, `Anything ${nm(QUIEN[b.rubro])} should know…`)} ayuda={`${v.nota.length}/200. ${nm(AVISO_NOTA)} ${E2(`Solo la ve ${b.negocio.nombre}.`, `Only ${b.negocio.nombre} sees it.`)}`} /> : null}
    <SwitchLf t={E2("Avisos", "Alerts")} d={llamada ? E2("Te avisamos en Avisos cuando confirmen y 2 horas antes de la llamada.", "We let you know in Alerts when they confirm and 2 hours before the call.") : E2("Te avisamos en Avisos cuando confirmen y 2 horas antes de ir.", "We let you know in Alerts when they confirm and 2 hours before you go.")} on={v.sms} onCambio={() => v.setSms(!v.sms)} />
    {/* Vivienda justa (guardián viviendaJusta): toda propiedad que se pinta lleva el pie de igualdad de oportunidad y la nota de animales de servicio. */}
    {it.que === "visita" ? <NotasL data-screen-label="Propiedad · vivienda justa" l={[["casa", <span key="e">{fr(nm(EHO))}. {nm(ANIMALES_SERVICIO)}</span>]]} /> : null}</>;
  const pago = <PagoL {...v.pay} />, fin = v.paso === 1, base = { v: "$0", k: E2("Hoy pagas", "Today you pay"), nota: llamada ? E2("Sin compromiso", "No commitment") : `${tK} ${totalL}` }, envL = v.ocupado ? E2("Enviando…", "Sending…") : E2("Enviar solicitud", "Send request");
  return <Flujo es={es} pantalla="APP-NEG-VISITA" etiqueta="APP-NEG-VISITA" barraEtiqueta="Visita · barra" titulo={nm(Q.pedir)} sub={`${b.negocio.nombre}, ${nm(it.name)}`} volver={v.volver} paso={v.paso} irA={v.setPaso} error={v.error}
    pasos={[{ t: v.TT[0]!, c: <>{que}{hora}{casa}{linea}</> }, ...(v.bloqueado ? [] : [{ t: v.TT[1]!, c: <>{resumen}{pago}{bueno}{extras}</> }])]} izq={<>{que}{hora}{casa}{v.bloqueado ? linea : null}{!v.bloqueado ? <>{bueno}{extras}</> : null}</>} lado={<>{resumen}{pago}</>}
    barra={v.bloqueado ? null : { ...base, cta: fin ? envL : E2("Continuar", "Continue"), al: v.sigue, off: !v.okPaso || v.ocupado, falta: !v.okPaso ? v.falta || null : null }} barraLado={v.bloqueado ? null : { ...base, cta: envL, al: () => void v.enviar(), off: !v.listo || v.ocupado, falta: !v.listo ? v.falta || null : null }} />;
}
