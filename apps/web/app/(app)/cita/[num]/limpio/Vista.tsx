"use client";
/* Tu cita con el dibujo aprobado (interruptor cliente.limpio). Solo pinta lo que le da Estado.tsx (tipos.ts). Como DoorDash y Booksy: la foto del negocio con el estado en grande,
   lo que hay que decidir primero, los datos en una caja y lo demás en filas. */
import { Estrella } from "@tolatino/ui/limpio-cliente";
import { AvisoLf, BarraLf, EstadoLf, FilaLf, Ico, Kv, PasosLf, type TrazoLf } from "@tolatino/ui/limpio-formas";
import dynamic from "next/dynamic";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { verAviso } from "@/lib/ver-aviso";
import { plata } from "../../../limpio/dinero";
import { BorrarNino } from "../../../BorrarNino";
import { UrgenciaEnCita } from "../../../emergencia/UrgenciaEstado";
import { QueTraer } from "../../../n/[id]/QueTraer";
import { CasoPro } from "../CasoPro";
import { EstimadoCliente } from "../EstimadoCliente";
import { OtrosConsultorios } from "../OtrosConsultorios";
import { ProximaCita } from "../ProximaCita";
import { filas, fondo, frase, partir, repite } from "./comun";
import type { DatosCita } from "./tipos";
import "./cita.css";

const ReciboLimpio = dynamic(() => import("./Piezas").then((m) => m.ReciboLimpio), { loading: () => null });
const ICONO: Record<string, TrazoLf> = { calendar: "cal", pin: "pin", clock: "hora", edit: "lap", close: "x", help: "ayu" };
const TONO: Record<string, "ok" | "av" | "vi" | "ro"> = { "var(--tl-open-text)": "ok", "var(--tl-pro-ink)": "av", "var(--tl-action)": "vi", "var(--tl-danger)": "ro" };
/* Los pasos de una visita en curso, en barras cortas (la lista de abajo trae el detalle con su hora). */
const barras = (p: DatosCita, E2: (a: string, b: string) => string): [string[], number] | null => {
  const k = ({ road: 0, in: 0, est: 1, work: 2, xtra: 2, ready: 3 } as Record<string, number>)[p.c.paso ?? ""];
  if (!p.c.rubro || !p.ok || k === undefined) return null;
  return [p.c.rubro === "auto" ? [E2("Recibido", "Received"), E2("Revisado", "Checked"), E2("Arreglando", "Fixing"), E2("Entrega", "Pickup")] : [E2("Visita", "Visit"), E2("Precio", "Price"), E2("Trabajo", "Work"), E2("Final", "Done")], k];
};

export function CitaNueva(p: DatosCita) {
  const { hacer } = p;
  const { es, c, textos: T } = p, E2 = (a: string, b: string) => dosIdiomas(es, a, b), nm = (b: { es: string; en: string }) => (es ? b.es : b.en || b.es);
  const B = barras(p, E2), Q = p.Q, nl = p.nl, aus = p.aus, verPlata = p.plata.length > 0 || p.verDinero;
  const boton = (t: string, on: () => void, x: { gris?: boolean; off?: boolean } = {}) => <button type="button" className={x.gris ? "lc-b2 ci-sec" : "lc-gde ci-gde"} disabled={x.off} onClick={on}>{t}</button>;
  return (
    <div data-lc="" data-screen-label="APP-NEG-CITA · móvil" className="lf-raiz"><div className={`lf-pag ${verPlata ? "lf-media" : "lf-estrecha"}`}>
      <BarraLf t={E2("Tu cita", "Your booking")} atrasL={E2("Cerrar", "Close")} onAtras={() => p.ir(`/n/${c.negocio.id}?tab=svc`)} />
      <div className={verPlata ? "lf-dosc" : undefined}><div className="lf-izq">
        {p.franja}
        {p.flash && <div role="status"><AvisoLf tono="ok" t={p.flash} /></div>}
        {p.error && <AvisoLf tono="ro" alerta caja={verAviso} t={p.error} />}
        {p.cambio && c.chg && !p.flash && <AvisoLf tono="ok" t={E2(`Listo: le pediste el cambio a ${p.who1}`, `Done: you asked ${p.who1} for the change`)} />}
        <div data-screen-label="Cita · estado">
          <div className="ci-citc"><span className="ci-foto" style={fondo(p.foto, 168)} aria-hidden="true">{p.foto ? null : p.who1.charAt(0)}</span>
            <div><h1>{p.t}</h1><p>{p.line}</p></div></div>
          <div className="ci-bajo">{!repite(p.pill, p.t) && <EstadoLf tono={TONO[p.tinta] ?? ""}>{frase(p.pill, p.who1, c.negocio.nombre)}</EstadoLf>}<span>{`${E2("Cita ", "Booking ")}#${c.numero}, ${c.negocio.nombre}`}</span></div>
        </div>
        {B && <PasosLf l={E2("Cómo va", "Progress")} pasos={B[0]} ya={B[1]} />}

        {c.falto?.puede && <div data-pieza="si-fui" className="lf-caja ci-caja" data-fuerte="">
          <b>{T.siFuiT}</b><p className="ci-nota">{T.siFuiD}</p>{boton(T.siFuiB, () => p.ir(`/cita/${c.numero}/ayuda`), { off: p.ocupado })}</div>}
        {p.urg && <div className="ci-deci"><UrgenciaEnCita u={p.urg} numero={c.numero} es={es} limpio /></div>}
        {p.verSegOpc && p.sal && <div data-screen-label="Cita · no aceptan tu seguro" className="lf-caja ci-caja" data-fuerte="">
          <h3 className="ci-h3">{E2("¿Qué quieres hacer?", "What do you want to do?")}</h3>
          {p.sal.sin && boton(`${E2("Seguir sin seguro", "Continue uninsured")}${p.sal.sinSeg ? `, ${p.sal.esc ? E2("desde ", "from ") : ""}${plata(p.sal.sinSeg)}` : ""}`, () => hacer("sinseguro", E2("Listo: tu cita quedó confirmada con el precio sin seguro.", "Done: your visit is confirmed at the uninsured price.")), { off: p.ocupado })}
          {boton(E2("Cambiar de seguro", "Change insurance"), () => hacer("cancelar", "", undefined, () => p.ir(`/n/${c.negocio.id}/consulta?s=${c.svcId ?? ""}`)), { gris: true, off: p.ocupado })}
          {boton(E2("Buscar otro lugar", "Find another place"), () => hacer("cancelar", "", undefined, () => p.ir("/c/doctores")), { gris: true, off: p.ocupado })}
          <p className="ci-nota">{E2("Cambiar de seguro o buscar otro lugar cancela esta solicitud (es gratis). Si no eliges, la hora se libera sola.", "Changing insurance or finding another place cancels this request (free). If you do not choose, the time frees up on its own.")}</p>
        </div>}
        {c.repuesta && <FilaLf i="cal" tono="neo" data-pieza="repuesta" onClick={() => p.ir(`/cita/${c.repuesta}`)} t={T.repuestaT} />}
        {Q && p.qT && <div data-pieza="se-hizo" className="lf-caja ci-caja" data-fuerte="">
          <b>{T.shT}</b><p className="ci-nota">{T.shD}</p>
          {Q.abierta && !Q.si && boton(E2("Sí, se hizo", "Yes, it happened"), () => hacer("sehizo", E2(`Listo: le dijimos a ${p.who1}.`, `Done: we told ${p.who1}.`)), { off: p.ocupado })}
          {!p.urg && Q.abierta && nl?.puede && <div data-pieza="no-llego" className="ci-pie">{boton(E2("No llegó", "Nobody came"), () => p.abrir("nl"), { gris: true, off: p.ocupado })}</div>}
          {p.qNo && boton(E2("No me atendieron", "I was not seen"), () => p.ir(`/cita/${c.numero}/ayuda`), { gris: true, off: p.ocupado })}
        </div>}
        {!p.urg && nl && !(Q?.abierta && nl.puede) && (nl.puede ? <div data-pieza="no-llego" className="lf-caja ci-caja" data-fuerte=""><b>{T.nlPreg}</b>{boton(E2("No llegó", "Nobody came"), () => p.abrir("nl"), { gris: true, off: p.ocupado })}</div>
          : c.i === 0 ? <div data-pieza="no-llego-desde"><AvisoLf t={T.nlDesde} /></div> : null)}
        {p.prof && <CasoPro c={c} es={es} aviso={p.aviso} error={p.setError} llamar={p.llamar} limpio />}
        {aus && <div data-screen-label="Cita · no pudieron entrar" className="lf-caja ci-caja">
          {aus.foto && <button type="button" aria-label={E2("Ver la foto del lugar", "See the photo of the place")} onClick={() => window.open(aus.foto!, "_blank", "noopener")} className="ci-grande" style={fondo(aus.foto, 540)} />}
          <h3 className="ci-h3">{E2("Lo que dice el negocio", "What the business says")}</h3>
          <b>{nm(aus.motivo).charAt(0).toUpperCase() + nm(aus.motivo).slice(1)}</b>{aus.nota && <p className="ci-nota">{`«${aus.nota}»`}</p>}
          {!c.ayuda && !c.falto?.puede && boton(E2("Pedir ayuda", "Ask for help"), () => p.ir(`/cita/${c.numero}/ayuda`))}
        </div>}
        {c.est && (p.ok || p.done) && !c.noshow && <EstimadoCliente c={c} cuenta={p.cuenta} es={es} pago={p.pago} aviso={p.aviso} limpio />}
        {p.ok && !!c.late && <AvisoLf tono="av" t={partir(T.tardeT)[0]} d={partir(T.tardeT)[1]} />}
        {c.chg && (p.ok || p.pend) && <AvisoLf tono="vi" t={partir(T.chgT)[0]} d={partir(T.chgT)[1]} />}
        {(p.alt || p.ok) && c.alt && <div data-screen-label="Cita · otra hora propuesta" className="lf-caja ci-caja">
          <h3 className="ci-h3">{E2("Te propone", "Proposed time")}</h3>
          {p.ok && <b>{T.altSigue}</b>}
          <p className="ci-grandep">{T.altCuando.replace(/ · /g, ", ")}</p><p className="ci-nota">{T.altEnVez}</p>
          {boton(E2("Aceptar esta hora", "Accept this time"), () => hacer("aceptar", p.ok ? E2("Listo: tu cita cambió de hora", "Done: your booking has a new time") : E2("Listo: tu cita quedó confirmada", "Done: your booking is confirmed")), { off: p.ocupado })}
          {p.alt && boton(E2("Buscar otra", "Find another"), () => hacer("nogracias", "", undefined, () => p.ir(p.otra)), { gris: true, off: p.ocupado })}
          {boton(E2("No, gracias", "No, thanks"), () => hacer("nogracias", p.ok ? E2("Listo: tu cita sigue como estaba", "Done: your booking stays as it was") : E2("Listo: no hay cita", "Done: no booking")), { gris: true, off: p.ocupado })}
        </div>}
        {p.verCalificar && <div data-screen-label="Cita · calificar" className="lf-caja ci-caja">
          {c.resena ? <FilaLf i="ok" t={E2("Tu reseña está publicada", "Your review is posted")} onClick={() => p.ir(`/n/${c.negocio.id}/resena/tuya`)} der={<span className="lc-lnk">{E2("Ver", "See")}</span>} />
            : <><h3 className="ci-h3">{T.calPreg}</h3><p className="ci-nota">{T.calD}</p>
              <div className="ci-ests">{[1, 2, 3, 4, 5].map((n) => <button key={n} type="button" aria-label={E2(`${n} estrellas`, `${n} stars`)} onClick={() => p.ir(`/n/${c.negocio.id}/resena?pedido=${c.numero}&e=${n}`)}><Estrella s={34} /></button>)}</div></>}
        </div>}
        {p.sal?.volver && p.done && !c.noshow && <ProximaCita numero={c.numero} volver={p.sal.volver} es={es} limpio href={`/n/${c.negocio.id}/consulta?${new URLSearchParams({ s: c.svcId ?? "", ...(c.mid ? { c: c.mid } : {}), por: "seguimiento" })}`} />}
        {c.ayuda && <FilaLf i="ayu" onClick={() => p.ir(`/cita/${c.numero}/ayuda`)} t={{ open: E2("Ayuda con la cita: esperando respuesta", "Appointment help: waiting for a reply"), answered: E2("Ayuda con la cita: ya respondieron", "Appointment help: they replied"), escalated: E2("Ayuda con la cita: To’Latino revisa", "Appointment help: To’Latino is reviewing"), resolved: E2("Ayuda con la cita: terminada", "Appointment help: finished") }[c.ayuda.st]} d={`${E2("Solicitud ", "Request ")}#${c.ayuda.n}`} />}
        {p.dead && p.presu && <div data-pieza="otro-presupuesto" className="ci-deci">{boton(p.presu.hay ? E2("Elegir otro presupuesto", "Choose another estimate") : E2("Ver tu presupuesto", "See your estimate request"), () => p.ir(`/pre/${p.presu!.numero}`))}</div>}
        {p.sal?.parada && <OtrosConsultorios p={p.sal.parada} volver={p.otra} es={es} limpio />}
        {p.dead && p.cxPlan && <div className="ci-deci" data-pieza="cx-plan">{boton(c.repuesta ? E2("Ver la visita que la repone", "See the make-up visit") : E2("Ver tu plan", "See your plan"), () => p.ir(p.cxPlan!))}</div>}
        {p.dead && !p.dePlan && c.cxRazon !== "chg" && !p.urg && !p.sal?.parada && <div className="ci-deci">{boton(E2("Buscar otra hora", "Find another time"), () => p.ir(p.otra), { gris: !!p.presu })}</div>}
        {c.eta && <div data-eta="1"><AvisoLf tono="vi" t={E2(`Listo aprox. ${c.eta.dia ? `${c.eta.dia.es} ` : ""}${c.eta.hora}`, `Ready about ${c.eta.dia ? `${c.eta.dia.en} ` : ""}${c.eta.hora}`)} /></div>}
        {p.sal && (p.ok || p.pend || p.alt) && <div className="ci-deci"><QueTraer trae={p.sal.trae} tele={p.sal.tele} quien={c.negocio.nombre} mascota={p.sal.para === "mascota"} es={es} limpio /></div>}

        <div className="lf-caja">
          {filas(p.rows, E2("Día", "Day"), E2("Hora", "Time")).map(([k, v]) => <Kv key={k} k={frase(k)} v={v} />)}
          {c.fotos.length > 0 && <div className="ci-fotos">{c.fotos.map((u) => <span key={u} style={fondo(u, 144)} />)}</div>}
        </div>
        <ol className="ci-linea" aria-label={E2("Cómo va tu cita", "Your booking so far")}>{p.steps.map((s) => <li key={s.label} data-st={s.state} aria-current={s.state === "current" ? "step" : undefined}><i aria-hidden="true" /><span>{s.label}</span><small>{s.time ? frase(s.time) : ""}</small></li>)}</ol>
        {p.fijaTxt && <div data-pieza="no-cambia"><AvisoLf t={partir(p.fijaTxt)[0]} d={partir(p.fijaTxt)[1]} /></div>}
        <div className="lf-acc">
          <div className="lf-fila"><span className="lf-cir"><Ico n={p.aDom ? "casa" : "pin"} /></span><span className="lf-ft"><b>{p.withL}</b>
            {!p.aDom ? <small data-dir-negocio="1">{c.negocio.direccion ?? (c.negocio.alConfirmar ? E2("La dirección se ve al confirmar", "The address shows once confirmed") : c.negocio.nombre)}</small> : null}
            {p.bellDom ? <small data-pieza="a-domicilio">{E2("A domicilio", "At your place")}</small> : null}</span>
            {p.acts.filter(([i]) => i === "pin").map(([, l, on]) => <button key={l} type="button" className="lc-b2" onClick={on}>{l}</button>)}</div>
          <FilaLf i="msj" t={E2("Mensaje", "Message")} onClick={() => p.ir(`/cuenta/mensajes/${c.negocio.id}?op=${encodeURIComponent(c.numero)}`)} />
          {c.negocio.telefono && <FilaLf i="tel" t={E2("Llamar", "Call")} onClick={p.llamar} />}
          {p.acts.filter(([i]) => i !== "pin" && !(p.done && i === "calendar")).map(([i, l, on]) => <FilaLf key={l} i={ICONO[i] ?? "cal"} t={l} onClick={on} />)}
          {p.ok && !c.ayuda && c.pedirAyuda.puede && !p.qNo && !(p.prof && c.paso) && <FilaLf i="ayu" t={p.ayudaT} onClick={() => p.ir(`/cita/${c.numero}/ayuda`)} />}
          {p.verDeposito && <FilaLf i="ayu" t={E2("Ayuda con el depósito", "Help with the deposit")} onClick={() => p.ir(`/cita/${c.numero}/ayuda`)} />}
          {p.puedeCx && !p.vpFija && <FilaLf i="x" t={E2("Cancelar cita", "Cancel booking")} onClick={() => p.abrir("cx")} />}
        </div>
        {p.done && p.acts.filter(([i]) => i === "calendar").map(([, l, on]) => <div key={l} className="ci-deci">{boton(l, on)}</div>)}
        {p.ok && !c.ayuda && !c.pedirAyuda.puede && c.pedirAyuda.desde && <p className="lf-leg">{E2(`Si no te atienden, podrás decirlo desde las ${c.pedirAyuda.desde}.`, `If you are not seen, you can say so from ${c.pedirAyuda.desde}.`)}</p>}
        {p.seguridad && <div className="ci-deci">{p.seguridad}</div>}
        {(p.done || p.dead) && c.purga != null && <div className="ci-deci"><BorrarNino numero={c.numero} dias={c.purga} es={es} limpio /></div>}
      </div>
      {verPlata && <aside className="lf-lado"><h2>{E2("Tu dinero", "Your money")}</h2>
        {p.verBarra && <div className="ci-barra" aria-hidden="true"><i style={{ flex: p.dep }} /><i style={{ flex: Math.max(p.rest, 1) }} /></div>}
        {p.plata.map(([, k, v, fg, sub]) => <div key={k} className="ci-dinero" data-tono={TONO[fg]}><span><b>{k}</b><small>{sub}</small></span><b>{v}</b></div>)}
        {c.est?.dinero.recibo && (c.est.dinero.recibo.pagado > 0 || c.est.dinero.recibo.porPagar > 0) && <ReciboLimpio es={es} r={c.est.dinero.recibo} como={c.enPersona?.como ?? null} negocio={c.negocio.nombre} nota={false} rebaja={c.est.dinero.rebaja} />}
      </aside>}
      </div>
    </div>
      {p.hoja}
    </div>);
}
