"use client";
/* Tu reservación con el dibujo aprobado (interruptor cliente.limpio). Solo pinta: lo que se cobra, los plazos y lo que hace cada botón los decide Estado.tsx.
   Como OpenTable y Resy: el estado y la mesa arriba, lo que hay que decidir primero, los datos en una caja y las acciones en filas. */
import { AvisoLf, BarraLf, EstadoLf, FilaLf, Ico, Kv, type TonoLf, type TrazoLf } from "@tolatino/ui/limpio-formas";
import type { ReactNode } from "react";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { verAviso } from "@/lib/ver-aviso";
import { frase, repite } from "../../../cita/[num]/limpio/comun";
import { HojaCita } from "../../../cita/[num]/limpio/Hojas";
import "../../../cita/[num]/limpio/cita.css";

type Do = () => void;
type P = { es: boolean; n: string; num: string; dib: ReactNode; franja: ReactNode; flash: string; error: string; cerrar: Do; ocupado: boolean;
  sitio: string; llegar: { l: string; on: Do } | null; estado: { pill: string; tinta: string; t: string; d: string; dia: string; hora: string };
  oferta: { linea: string; d: string; tomar: Do; no: Do } | null; garantia: { monto: string; d: string; nota: string; escribir: (t: string) => void; no: Do } | null;
  propuesta: { k: string; t: string; d: string; ops: { t: string; d: string; rojo: boolean; on: Do }[] } | null;
  otra: { k: string; t: string; d: string; si: string; no: string; onSi: Do; onNo: Do } | null; cambio: { no: boolean; t: string; d: string; visto: Do } | null;
  horas: { t: string; on: Do }[]; otros: { id: string; t: string; d: string; foto: string | null; h: string; on: Do }[]; espera: { d: string; on: Do } | null;
  pasos: { l: string; tm: string; k: "d" | "c" | "" }[]; tarde: { avisado: string; hold: string; min: number; elegir: (k: number) => void; avisar: Do } | null;
  filas: [string, string][]; sms: string; reglas: string[]; acciones: { i: string; l: string; on: Do }[]; sifui: Do | null; otraVez: Do | null; llamar: Do | null; escribir: Do | null;
  cambiar: { t: string; on: Do } | null; cancelar: { t: string; on: Do } | null;
  hoja: { q: string; d: string; motivos: { k: string; t: string }[]; why: string; elegir: (k: string) => void; error: string; si: string; onSi: Do; cerrar: Do } | null };
const ICONO: Record<string, TrazoLf> = { calendar: "cal", share: "comp", pin: "pin", phone: "tel" };
const TONO: Record<string, TonoLf> = { "var(--tl-open-text)": "ok", "var(--tl-pro-ink)": "av", "var(--tl-action)": "vi", "var(--tl-danger)": "ro" };

export function ReservaNueva(p: P) {
  const { es, estado: s } = p, E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const boton = (t: string, on: Do, gris = false) => <button type="button" className={gris ? "lc-b2 ci-sec" : "lc-gde ci-gde"} disabled={p.ocupado} onClick={on}>{t}</button>;
  return (
    <div data-lc="" data-pantalla="APP-NEG-RESERVA-ESTADO" className="lf-raiz"><div className="lf-pag lf-media" data-screen-label="APP-NEG-RESERVA-ESTADO · móvil">
      <BarraLf t={p.n} atrasL={E2("Cerrar", "Close")} onAtras={p.cerrar} />
      <div className="lf-dosc" data-screen-label="APP-NEG-RESERVA-ESTADO · desktop"><div className="lf-izq">
        {p.franja}
        {p.oferta && <div data-screen-label="Reserva · mesa liberada" className="lf-caja ci-caja" data-fuerte="">
          <h3 className="ci-h3">{E2("Se liberó una mesa", "A table opened up")}</h3><b>{p.oferta.linea}</b><p className="ci-nota">{p.oferta.d}</p>
          {boton(E2("Tomar la mesa", "Take the table"), p.oferta.tomar)}{boton(E2("No, gracias", "No, thanks"), p.oferta.no, true)}</div>}
        {p.flash && <div role="status"><AvisoLf tono="ok" t={p.flash} /></div>}
        {p.error && <AvisoLf tono="ro" alerta caja={verAviso} t={p.error} />}
        <div className="ci-citc">{p.dib && <span aria-hidden="true">{p.dib}</span>}<div><h1>{s.t}</h1><p>{s.d}</p></div></div>
        <div className="ci-bajo">{!repite(s.pill, s.t) && <EstadoLf tono={TONO[s.tinta] ?? ""}>{frase(s.pill)}</EstadoLf>}<span>{p.num}</span></div>
        <div className="lf-caja ci-caja"><div><Kv k={E2("Día", "Day")} v={s.dia} /><Kv k={E2("Hora", "Time")} v={s.hora} />{p.filas.map(([k, v]) => <Kv key={k} k={frase(k)} v={v.replace(/ · /g, ", ")} />)}</div>{p.sms && <p className="ci-nota">{p.sms}</p>}</div>
        {(p.sitio || p.llegar) && <div className="lf-acc"><div className="lf-fila"><span className="lf-cir"><Ico n="pin" /></span><span className="lf-ft"><b>{p.sitio || p.n}</b>{p.sitio ? <small>{p.n}</small> : null}</span>{p.llegar && <button type="button" className="lc-b2" onClick={p.llegar.on}>{p.llegar.l}</button>}</div></div>}
        {p.garantia && <div data-screen-label="Reserva · cargo pendiente" className="lf-caja ci-caja" data-fuerte="">
          <h3 className="ci-h3">{E2("Cargo pendiente", "Pending charge")}</h3><b>{p.garantia.monto}</b><p className="ci-nota">{p.garantia.d}</p>
          <div className="lf-campo"><textarea value={p.garantia.nota} onChange={(e) => p.garantia!.escribir(e.target.value)} rows={2} aria-label={E2("Qué pasó", "What happened")} placeholder={E2("Qué pasó (opcional)", "What happened (optional)")} /></div>
          {boton(E2("No estoy de acuerdo", "I disagree"), p.garantia.no, true)}</div>}
        {p.propuesta && <div data-screen-label="Reserva · hora propuesta" className="lf-caja ci-caja" data-fuerte="">
          <h3 className="ci-h3">{p.propuesta.k}</h3><b>{p.propuesta.t}</b><p className="ci-nota">{p.propuesta.d.replace(/ · /g, ", ")}</p>
          {p.propuesta.ops.map((o) => <FilaLf key={o.t} t={o.t} d={o.d} rojo={o.rojo} off={p.ocupado} onClick={o.on} />)}</div>}
        {p.otra && <div data-screen-label="Reserva · otra hora para tu mesa" className="lf-caja ci-caja" data-fuerte="">
          <h3 className="ci-h3">{p.otra.k}</h3><b>{p.otra.t}</b><p className="ci-nota">{p.otra.d.replace(/ · /g, ", ")}</p>{boton(p.otra.si, p.otra.onSi)}{boton(p.otra.no, p.otra.onNo, true)}</div>}
        {p.cambio && <div data-screen-label="Reserva · cambio solicitado" className="lf-caja ci-caja">
          <EstadoLf tono={p.cambio.no ? "ro" : "av"}>{p.cambio.no ? E2("Cambio no confirmado", "Change not confirmed") : E2("Cambio solicitado", "Change requested")}</EstadoLf>
          <b>{p.cambio.t}</b><p className="ci-nota">{p.cambio.d}</p>{p.cambio.no && boton(E2("Entendido", "Got it"), p.cambio.visto, true)}</div>}
        {p.horas.length > 0 && <div><h2 className="ci-sec-e">{E2("Horas con mesa ese día", "Times with tables that day")}</h2>
          <div className="lf-pils">{p.horas.map((h) => <button key={h.t} type="button" className="lf-pil" onClick={h.on}>{h.t}</button>)}</div></div>}
        {p.otros.length > 0 && <div data-screen-label="Reserva · otros restaurantes"><h2 className="ci-sec-e">{E2("Otros restaurantes con mesa", "Other restaurants with tables")}</h2>
          {p.otros.map((o) => <FilaLf key={o.id} i="bol" foto={o.foto} t={o.t} d={o.d} onClick={o.on} der={<span className="lc-b2">{o.h}</span>} />)}</div>}
        {p.espera && (p.espera.d ? <div data-screen-label="Reserva · lista de espera"><AvisoLf tono="ok" t={E2("Estás en la lista de espera", "You're on the waitlist")} d={p.espera.d}>
          <button type="button" className="lc-b2" disabled={p.ocupado} onClick={p.espera.on}>{E2("Salir de la lista", "Leave the waitlist")}</button></AvisoLf></div>
          : boton(E2("Avísame si se libera a esa hora", "Notify me if it opens up"), p.espera.on, true))}
        {p.pasos.length > 0 && <ol className="ci-linea">{p.pasos.map((x) => <li key={x.l} data-st={x.k === "d" ? "done" : x.k === "c" ? "current" : "todo"} aria-current={x.k === "c" ? "step" : undefined}><i aria-hidden="true" /><span>{x.l}</span><small>{x.tm.replace(" · ", ", ")}</small></li>)}</ol>}
        {p.tarde && <div className="lf-caja ci-caja">{p.tarde.avisado ? <><b>{p.tarde.avisado}</b><p className="ci-nota">{p.tarde.hold}</p></> : <>
          <h3 className="ci-h3">{E2("¿Vas tarde?", "Running late?")}</h3><p className="ci-nota">{p.tarde.hold}</p>
          <div className="lf-pils ci-mas">{[5, 10, 15].map((k) => <button key={k} type="button" className="lf-pil" aria-pressed={p.tarde!.min === k} onClick={() => p.tarde!.elegir(k)}>{`${k} min`}</button>)}</div>
          {boton(`${E2("Avisar a ", "Tell ")}${p.n}`, p.tarde.avisar, true)}</>}</div>}
      </div><div className="lf-lado">
        {p.reglas.length > 0 && <div><h2 className="ci-sec-e">{E2("Recuerda", "Remember")}</h2>{p.reglas.map((l) => <p key={l} className="ci-nota">{l}</p>)}</div>}
        {p.sifui && boton(E2("Sí fuimos", "We did come"), p.sifui)}
        {p.otraVez && boton(E2("Reservar otra vez", "Book again"), p.otraVez, !!p.sifui)}
        <div>
          {p.acciones.map((a) => <FilaLf key={a.i} i={ICONO[a.i] ?? "sig"} t={a.l} onClick={a.on} />)}
          {p.llamar && <FilaLf i="tel" t={`${E2("Llamar a ", "Call ")}${p.n}`} onClick={p.llamar} />}
          {p.escribir && <FilaLf i="msj" t={E2("Escribir al negocio", "Message the business")} onClick={p.escribir} />}
          {p.cambiar && <FilaLf i="lap" t={p.cambiar.t} onClick={p.cambiar.on} />}
          {p.cancelar && <FilaLf i="x" t={p.cancelar.t} onClick={p.cancelar.on} />}
        </div>
      </div></div>
      {p.hoja && <HojaCita label="Reserva · cancelar" t={E2("Cancelar la reservación", "Cancel the reservation")} cerrarL={E2("Cerrar", "Close")} onCerrar={p.hoja.cerrar}
        pie={[{ t: E2("No, mantenerla", "No, keep it"), on: p.hoja.cerrar }, { t: p.hoja.si, on: p.hoja.onSi, off: p.ocupado }]}>
        <h2 className="ci-sec-e">{p.hoja.q}</h2><div className="lf-caja ci-caja"><p>{p.hoja.d}</p></div>
        <p className="ci-nota ci-mas">{E2("¿Por qué? (opcional)", "Why? (optional)")}</p>
        <div className="lf-pils ci-mas">{p.hoja.motivos.map((m) => <button key={m.k} type="button" className="lf-pil" aria-pressed={p.hoja!.why === m.k} onClick={() => p.hoja!.elegir(m.k)}>{m.t}</button>)}</div>
        {p.hoja.error && <p role="alert" ref={verAviso} className="lf-err">{p.hoja.error}</p>}
      </HojaCita>}
    </div></div>);
}
