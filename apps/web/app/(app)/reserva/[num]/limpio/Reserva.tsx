"use client";
/* Tu reservación con el dibujo aprobado (interruptor cliente.limpio). Solo pinta: lo que se cobra, los plazos y lo que hace cada botón los decide Estado.tsx.
   Como OpenTable y Resy: el estado y la mesa arriba, lo que hay que decidir primero, los datos en una caja y las acciones en filas. */
import { AvisoLf, EstadoLf, FilaLf, Ico, Kv } from "@tolatino/ui/limpio-formas";
import type { ReactNode } from "react";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { verAviso } from "@/lib/ver-aviso";
import { conSg } from "@/lib/sigla-hora";
import { frase } from "../../../cita/[num]/limpio/comun";
import { HojaCita } from "../../../cita/[num]/limpio/Hojas";
import { CabezaCita, MarcoCita } from "../../../cita/[num]/limpio/MarcoCita";
import type { Yo } from "../../../cuenta/Marco";

type Do = () => void;
type P = { sg: string /* OA · «PST», o nada */; es: boolean; n: string; num: string; yo: Yo; foto: string | null; mesa: string; franja: ReactNode; flash: string; error: string; ocupado: boolean;
  sitio: string; llegar: { l: string; on: Do } | null; estado: { t: string; d: string; dia: string; hora: string };
  oferta: { linea: string; d: string; tomar: Do; no: Do } | null; garantia: { monto: string; d: string; nota: string; escribir: (t: string) => void; no: Do } | null;
  propuesta: { t: string; d: string; si: Do; otra: Do; no: Do } | null;
  otra: { t: string; d: string; no: string; onSi: Do; onNo: Do } | null; cambio: { no: boolean; t: string; d: string; visto: Do } | null;
  horas: { t: string; on: Do }[]; otros: { id: string; t: string; d: string; foto: string | null; h: string; on: Do }[]; espera: { d: string; on: Do } | null;
  tarde: { avisado: string; hold: string; min: number; elegir: (k: number) => void; avisar: Do } | null;
  filas: [string, string][]; reglas: string[]; acciones: { i: string; l: string; on: Do }[]; sifui: Do | null; otraVez: Do | null; llamar: Do | null; escribir: Do | null; ayuda: Do;
  cambiar: { t: string; on: Do } | null; cancelar: { d: string; on: Do } | null;
  hoja: { x: string; cargo: string; d: string; motivos: { k: string; t: string }[]; why: string; elegir: (k: string) => void; error: string; si: string; onSi: Do; cerrar: Do } | null };

export function ReservaNueva(p: P) {
  const { es, estado: s } = p, E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const boton = (t: string, on: Do, gris = false) => <button type="button" className={gris ? "lc-b2 ci-sec" : "lc-gde ci-gde"} disabled={p.ocupado} onClick={on}>{t}</button>;
  const verPropuesta = (t: string) => <><Kv k={E2("Pediste", "You asked for")} v={`${s.dia}, ${s.hora}`} /><Kv k={E2("Proponen", "They propose")} v={t.replace(/ · /g, ", ")} /></>;
  return (
    <MarcoCita es={es} yo={p.yo} aviso={null} titulo={E2("Tu reserva", "Your reservation")}><div data-pantalla="APP-NEG-RESERVA-ESTADO" data-screen-label="APP-NEG-RESERVA-ESTADO · móvil" className="ci-pag">
        {p.franja}
        {p.oferta && <div data-screen-label="Reserva · mesa liberada" className="lf-caja ci-caja" data-fuerte="">
          <h3 className="ci-h3">{E2("Se liberó una mesa", "A table opened up")}</h3><b>{p.oferta.linea}</b><p className="ci-nota">{p.oferta.d}</p>
          {boton(E2("Tomar la mesa", "Take the table"), p.oferta.tomar)}{boton(E2("No, gracias", "No, thanks"), p.oferta.no, true)}</div>}
        {p.flash && <div role="status"><AvisoLf tono="ok" t={p.flash} /></div>}
        {p.error && <AvisoLf tono="ro" alerta caja={verAviso} t={p.error} />}
        <CabezaCita foto={p.foto} t={s.t} d={s.d} />
        {p.garantia && <div data-screen-label="Reserva · cargo pendiente" className="lf-caja ci-caja" data-fuerte="">
          <h3 className="ci-h3">{E2("Cargo pendiente", "Pending charge")}</h3><b>{p.garantia.monto}</b><p className="ci-nota">{p.garantia.d}</p>
          <div className="lf-campo"><textarea value={p.garantia.nota} onChange={(e) => p.garantia!.escribir(e.target.value)} rows={2} aria-label={E2("Qué pasó", "What happened")} placeholder={E2("Qué pasó (opcional)", "What happened (optional)")} /></div>
          {boton(E2("No estoy de acuerdo", "I disagree"), p.garantia.no, true)}</div>}
        {p.propuesta && <div data-screen-label="Reserva · hora propuesta" className="lf-caja ci-prop">{verPropuesta(p.propuesta.t)}
          {boton(E2("Me sirve", "Works for me"), p.propuesta.si)}<button type="button" className="lc-b2 ci-anc" disabled={p.ocupado} onClick={p.propuesta.otra}>{E2("Pedir otra hora", "Ask for another time")}</button>
          <button type="button" className="lc-lnk" disabled={p.ocupado} onClick={p.propuesta.no}>{E2("No, gracias", "No, thanks")}</button><p className="ci-nota">{p.propuesta.d.replace(/ · /g, ", ")}</p></div>}
        {p.otra && <div data-screen-label="Reserva · otra hora para tu mesa" className="lf-caja ci-prop">{verPropuesta(p.otra.t)}
          {boton(E2("Me sirve", "Works for me"), p.otra.onSi)}<button type="button" className="lc-b2 ci-anc" disabled={p.ocupado} onClick={p.otra.onNo}>{p.otra.no}</button><p className="ci-nota">{p.otra.d.replace(/ · /g, ", ")}</p></div>}
        {p.cambio && <div data-screen-label="Reserva · cambio solicitado" className="lf-caja ci-caja">
          <EstadoLf tono={p.cambio.no ? "ro" : "av"}>{p.cambio.no ? E2("Cambio no confirmado", "Change not confirmed") : E2("Cambio solicitado", "Change requested")}</EstadoLf>
          <b>{p.cambio.t}</b><p className="ci-nota">{p.cambio.d}</p>{p.cambio.no && boton(E2("Entendido", "Got it"), p.cambio.visto, true)}</div>}
        {p.horas.length > 0 && <div><h2 className="ci-sec-e">{conSg(E2("Horas con mesa ese día", "Times with tables that day"), p.sg)}</h2>
          <div className="lf-pils">{p.horas.map((h) => <button key={h.t} type="button" className="lf-pil" onClick={h.on}>{h.t}</button>)}</div></div>}
        {p.otros.length > 0 && <div data-screen-label="Reserva · otros restaurantes"><h2 className="ci-sec-e">{conSg(E2("Otros restaurantes con mesa", "Other restaurants with tables"), p.sg)}</h2>
          {p.otros.map((o) => <FilaLf key={o.id} i="bol" foto={o.foto} t={o.t} d={o.d} onClick={o.on} der={<span className="lc-b2">{o.h}</span>} />)}</div>}
        {p.espera && (p.espera.d ? <div data-screen-label="Reserva · lista de espera"><AvisoLf tono="ok" t={E2("Estás en la lista de espera", "You're on the waitlist")} d={p.espera.d}>
          <button type="button" className="lc-b2" disabled={p.ocupado} onClick={p.espera.on}>{E2("Salir de la lista", "Leave the waitlist")}</button></AvisoLf></div>
          : boton(E2("Avísame si se libera a esa hora", "Notify me if it opens up"), p.espera.on, true))}
        <div className="lf-caja ci-datos"><Kv k={E2("Servicio", "Service")} v={p.mesa} /><Kv k={E2("Día", "Day")} v={s.dia} /><Kv k={E2("Hora", "Time")} v={s.hora} />{p.filas.map(([k, v]) => <Kv key={k} k={frase(k)} v={v.replace(/ · /g, ", ")} />)}</div>
        {p.reglas.map((l) => <p key={l} className="lf-leg">{l}</p>)}
        <div className="lf-gru ci-gru">
          <div className="lf-fila"><span className="lf-cir"><Ico n="pin" /></span><span className="lf-ft"><b>{p.sitio || p.n}</b>{p.sitio ? <small>{p.n}</small> : null}</span>{p.llegar && <button type="button" className="lc-b2" onClick={p.llegar.on}>{p.llegar.l}</button>}</div>
          {p.escribir && <FilaLf i="msj" t={E2("Escribir al negocio", "Message the business")} onClick={p.escribir} />}
          {p.llamar && <FilaLf i="tel" t={E2("Llamar", "Call")} onClick={p.llamar} />}
          {p.cambiar && <FilaLf i="cal" t={p.cambiar.t} onClick={p.cambiar.on} />}
          {p.acciones.filter((a) => a.i === "calendar").map((a) => <FilaLf key={a.i} i="comp" t={E2("Agregar a mi calendario", "Add to my calendar")} onClick={a.on} />)}
          <FilaLf i="ayu" t={E2("Ayuda", "Help")} onClick={p.ayuda} />
          {p.cancelar && <FilaLf i="x" t={E2("Cancelar la reserva", "Cancel reservation")} d={p.cancelar.d} onClick={p.cancelar.on} />}
          {p.acciones.filter((a) => a.i !== "calendar").map((a) => <FilaLf key={a.i} i="comp" t={a.l} onClick={a.on} />)}
        </div>
        {p.tarde && <div className="lf-caja ci-caja">{p.tarde.avisado ? <><b>{p.tarde.avisado}</b><p className="ci-nota">{p.tarde.hold}</p></> : <>
          <h3 className="ci-h3">{E2("¿Vas tarde?", "Running late?")}</h3><p className="ci-nota">{p.tarde.hold}</p>
          <div className="lf-pils ci-mas">{[5, 10, 15].map((k) => <button key={k} type="button" className="lf-pil" aria-pressed={p.tarde!.min === k} onClick={() => p.tarde!.elegir(k)}>{`${k} min`}</button>)}</div>
          {boton(`${E2("Avisar a ", "Tell ")}${p.n}`, p.tarde.avisar, true)}</>}</div>}
        {(p.sifui || p.otraVez) && <div className="ci-deci">{p.sifui && boton(E2("Sí fuimos", "We did come"), p.sifui)}{p.otraVez && boton(E2("Volver a reservar", "Book again"), p.otraVez, !!p.sifui)}</div>}
        <p className="ci-num">{p.num}</p>
      {p.hoja && <HojaCita label="Reserva · cancelar" t={E2("¿Cancelar la reserva?", "Cancel the reservation?")} cerrarL={E2("Cerrar", "Close")} onCerrar={p.hoja.cerrar} x={p.hoja.x} cuenta={[E2("Se te cobra", "You are charged"), p.hoja.cargo]} texto={p.hoja.d}
        pie={[{ t: E2("No, volver", "No, go back"), on: p.hoja.cerrar }, { t: p.hoja.si, on: p.hoja.onSi, off: p.ocupado }]}>
        <p className="ci-nota ci-mas">{E2("¿Por qué? (opcional)", "Why? (optional)")}</p>
        <div className="lf-pils ci-mas">{p.hoja.motivos.map((m) => <button key={m.k} type="button" className="lf-pil" aria-pressed={p.hoja!.why === m.k} onClick={() => p.hoja!.elegir(m.k)}>{m.t}</button>)}</div>
        {p.hoja.error && <p role="alert" ref={verAviso} className="lf-err">{p.hoja.error}</p>}
      </HojaCita>}
    </div></MarcoCita>);
}
