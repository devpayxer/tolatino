"use client";
/* Tu cita con el dibujo aprobado (interruptor cliente.limpio). Solo pinta lo que le da Estado.tsx (tipos.ts). Como DoorDash y Booksy: la foto del negocio con el estado en grande,
   lo que hay que decidir primero, los datos en una caja y lo demás en filas. */
import { Estrella } from "@tolatino/ui/limpio-cliente";
import { AvisoLf, FilaLf, Ico, Kv, PasosLf, type TrazoLf } from "@tolatino/ui/limpio-formas";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { verAviso } from "@/lib/ver-aviso";
import { plata, sinPuntos } from "../../../limpio/dinero";
import { BorrarNino } from "../../../BorrarNino";
import { UrgenciaEnCita } from "../../../emergencia/UrgenciaEstado";
import { QueTraer } from "../../../n/[id]/QueTraer";
import { CasoPro } from "../CasoPro";
import { EstimadoCliente } from "../EstimadoCliente";
import { OtrosConsultorios } from "../OtrosConsultorios";
import { ProximaCita } from "../ProximaCita";
import { cabeza } from "./cabeza";
import { caja, dia12, fondo, franja12, hora12, partir } from "./comun";
import { CabezaCita, MarcoCita } from "./MarcoCita";
import { ReciboLimpio } from "./Piezas";
import type { DatosCita } from "./tipos";

const ICONO: Record<string, TrazoLf> = { calendar: "cal", pin: "pin", clock: "hora", edit: "cal", close: "x", help: "ayu" };
const TONO: Record<string, "ok" | "av" | "vi" | "ro"> = { "var(--tl-open-text)": "ok", "var(--tl-pro-ink)": "av", "var(--tl-action)": "vi", "var(--tl-danger)": "ro" };
/* Los pasos de una visita en curso, en barras cortas. */
const barras = (p: DatosCita, E2: (a: string, b: string) => string): [string[], number] | null => {
  const k = p.done && !p.c.noshow ? 3 : ({ road: 0, in: 0, est: 1, work: 2, xtra: 2, ready: 3 } as Record<string, number>)[p.c.paso ?? ""];
  if (!p.c.rubro || !(p.ok || p.done) || k === undefined || p.urg) return null;
  return [p.c.rubro === "auto" ? [E2("Recibido", "Received"), E2("Revisado", "Checked"), E2("Arreglando", "Fixing"), E2("Listo", "Ready")] : [E2("Visita", "Visit"), E2("Precio", "Price"), E2("Trabajando", "Working"), E2("Listo", "Ready")], k];
};
/* Tu dinero: lo cobrado, lo retenido y lo que falta, tal como lo dice la base. */
export function DineroCita({ p }: { p: DatosCita }) {
  return <>{p.plata.map(([, k, v, fg, sub]) => <div key={k} className="ci-dinero" data-tono={TONO[fg]}><span><b>{k}</b><small>{sinPuntos(sub).replace(/ · /g, ", ").replace(/^, /, "")}</small></span><b>{v}</b></div>)}
    {p.c.est?.dinero.recibo && (p.c.est.dinero.recibo.pagado > 0 || p.c.est.dinero.recibo.porPagar > 0) && <ReciboLimpio es={p.es} r={p.c.est.dinero.recibo} como={p.c.enPersona?.como ?? null} negocio={p.c.negocio.nombre} nota={false} rebaja={p.c.est.dinero.rebaja} />}</>;
}

export function CitaNueva(p: DatosCita) {
  const { hacer } = p;
  const { es, c, textos: T } = p, E2 = (a: string, b: string) => dosIdiomas(es, a, b), nm = (b: { es: string; en: string }) => (es ? b.es : b.en || b.es);
  const B = barras(p, E2), Q = p.Q, nl = p.nl, aus = p.aus, X = cabeza(p, E2), fin = p.done || p.dead, remoto = p.sal?.tele || p.prof?.modo === "video" ? E2("Por video", "By video") : p.prof && p.prof.modo !== "oficina" ? E2("Por teléfono", "By phone") : null,  enTaller = !!c.rubro && p.ok && !!c.paso && !p.urg, llega = p.aDom && !p.bellDom, visita = !!c.rubro && p.aDom /* Hogar (y Auto a domicilio): «visita», como la vista de siempre */;
  const hora = (m: number) => `${llega ? franja12(m, m + 120, es) : hora12(m)}${p.enTz}`;
  const boton = (t: string, on: () => void, x: { gris?: boolean; off?: boolean } = {}) => <button type="button" className={x.gris ? "lc-b2 ci-sec" : "lc-gde ci-gde"} disabled={x.off} onClick={on}>{t}</button>;
  const ayuda = () => p.ir(`/cita/${c.numero}/ayuda`), estaba = E2("Sí estaba", "I was home"), hAyuda = p.acts.find(([i, l]) => i === "help" && l !== estaba);
  const cambia = p.acts.find(([i, l]) => i === "edit" || (p.vpFija && l === T.elDia)), llegar = p.acts.find(([i]) => i === "pin"), tarde = p.ok && !c.late && c.mins <= 120 ? p.acts.find(([i]) => i === "clock") : undefined;
  const reserva = p.done && !p.dePlan ? p.acts.find(([i]) => i === "calendar") : undefined;
  const otras = p.acts.filter((a) => a !== hAyuda && a !== cambia && a !== llegar && a !== reserva && !["clock", "close"].includes(a[0]) && a[1] !== T.alCal); // «Ver tu plan», «Sí estaba»
  // Una sola línea «en el local, efectivo o tarjeta»: va en la caja, con el precio. Con depósito o cualquier otra cosa, «Tu dinero» sale entero.
  const solo = !c.dep && p.plata.length === 1 && !p.verDinero && p.plata[0]![4] === E2("Efectivo o tarjeta.", "Cash or card.") ? p.plata[0]! : null, dondePaga = solo ? solo[1].slice(solo[1].lastIndexOf(", ") + 2) : "";
  const verPlata = !solo && (p.plata.length > 0 || p.verDinero), dir = c.casa ?? c.lugar?.texto ?? null;
  const filas = caja(p.rows, { es, negocio: c.negocio.nombre, lugar: "", yo: c.para === "me", dia: dia12(c.ymd, c.i, es), hora: `${llega ? franja12(c.m, c.win ?? c.m + 120, es) : hora12(c.m)}${p.enTz}`, sinPrecio: enTaller && !!c.est, lejos: false });
  const ayudaD = c.ayuda ? { open: E2("Esperando respuesta", "Waiting for a reply"), answered: E2("Ya te respondieron", "They replied"), escalated: E2("To’Latino lo está revisando", "To’Latino is reviewing it"), resolved: E2("Terminada", "Finished") }[c.ayuda.st] : undefined;
  return (
    <MarcoCita es={es} yo={p.yo} aviso={p.flash} titulo={visita ? E2("Tu visita", "Your visit") : undefined}><div data-screen-label="APP-NEG-CITA · móvil" className="ci-pag" data-est={enTaller ? "" : undefined}>
        {p.franja}
        {p.error && <AvisoLf tono="ro" alerta caja={verAviso} t={p.error} />}
        {p.cambio && c.chg && !p.flash && <AvisoLf tono="ok" t={E2(`Listo: le pediste el cambio a ${p.who1}`, `Done: you asked ${p.who1} for the change`)} />}
        <div data-screen-label="Cita · estado"><CabezaCita foto={p.foto} t={X.t} d={X.d} /></div>
        {B && <PasosLf l={E2("Cómo va", "Progress")} pasos={B[0]} ya={B[1]} avance={B[1] === 3 ? 1 : 0.55} />}

        {c.falto?.puede && <div data-pieza="si-fui" className="lf-caja ci-caja" data-fuerte="">
          <b>{T.siFuiT}</b><p className="ci-nota">{T.siFuiD}</p>{boton(T.siFuiB, () => p.ir(`/cita/${c.numero}/ayuda`), { off: p.ocupado })}</div>}
        {p.urg && <div className="ci-deci"><UrgenciaEnCita u={p.urg} numero={c.numero} es={es} limpio /></div>}
        {p.verSegOpc && p.sal && <div data-screen-label="Cita · no aceptan tu seguro" className="lf-caja ci-prop">
          {nm(p.sal.seguro) && <Kv k={E2("Tu seguro", "Your insurance")} v={nm(p.sal.seguro).replace(/ · /g, ", ")} />}
          {p.sal.sin && p.sal.sinSeg ? <Kv k={E2("Sin seguro", "Without insurance")} v={`${p.sal.esc ? E2("Desde ", "From ") : ""}${plata(p.sal.sinSeg)}`} /> : null}
          {p.sal.sin && boton(`${E2("Ir sin seguro", "Go without insurance")}${p.sal.sinSeg ? `, ${p.sal.esc ? E2("desde ", "from ") : ""}${plata(p.sal.sinSeg)}` : ""}`, () => hacer("sinseguro", E2("Listo: tu cita quedó confirmada con el precio sin seguro.", "Done: your visit is confirmed at the uninsured price.")), { off: p.ocupado })}
          <button type="button" className="lc-b2 ci-anc" disabled={p.ocupado} onClick={() => p.abrir("cx")}>{E2("Cancelar gratis", "Cancel for free")}</button>
          <button type="button" className="lc-lnk" onClick={() => p.ir("/c/doctores")}>{E2("Ver quién sí lo acepta", "See who does take it")}</button>
          <button type="button" className="lc-lnk ci-lnk" disabled={p.ocupado} onClick={() => hacer("cancelar", "", undefined, () => p.ir(`/n/${c.negocio.id}/consulta?s=${c.svcId ?? ""}`))}>{E2("Cambiar de seguro y pedirla otra vez", "Change insurance and request it again")}</button>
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
        {c.chg && (p.ok || p.pend) && <AvisoLf tono="vi" t={partir(T.chgT.replace(/ · /g, ", "))[0]} d={partir(T.chgT.replace(/ · /g, ", "))[1]} />}
        {(p.alt || p.ok) && c.alt && <div data-screen-label="Cita · otra hora propuesta" className="lf-caja ci-prop">
          <Kv k={p.ok ? (visita ? E2("Tu visita", "Your visit") : E2("Tu cita", "Your booking")) : E2("Pediste", "You asked for")} v={`${dia12(c.ymd, c.i, es)}, ${hora(c.m)}`} /><Kv k={E2("Proponen", "They propose")} v={`${dia12(c.alt.ymd, c.alt.i, es)}, ${hora(c.alt.m)}`} />
          {boton(E2("Me sirve", "Works for me"), () => hacer("aceptar", p.ok ? E2("Listo: tu cita cambió de hora", "Done: your booking has a new time") : E2("Cita confirmada", "Booking confirmed")), { off: p.ocupado })}
          {p.alt && <button type="button" className="lc-b2 ci-anc" disabled={p.ocupado} onClick={() => hacer("nogracias", "", undefined, () => p.ir(p.otra))}>{E2("Pedir otra hora", "Ask for another time")}</button>}
          {p.ok && <button type="button" className="lc-b2 ci-anc" disabled={p.ocupado} onClick={() => hacer("nogracias", E2("Listo: tu cita sigue como estaba", "Done: your booking stays as it was"))}>{E2("No, gracias", "No, thanks")}</button>}
          {p.dice.alt && <p className="ci-nota">{p.dice.alt}</p>}
        </div>}
        {p.sal?.volver && p.done && !c.noshow && <ProximaCita numero={c.numero} volver={p.sal.volver} es={es} limpio href={`/n/${c.negocio.id}/consulta?${new URLSearchParams({ s: c.svcId ?? "", ...(c.mid ? { c: c.mid } : {}), por: "seguimiento" })}`} />}
        {p.dead && p.presu && <div data-pieza="otro-presupuesto" className="ci-deci">{boton(p.presu.hay ? E2("Elegir otro presupuesto", "Choose another estimate") : E2("Ver tu presupuesto", "See your estimate request"), () => p.ir(`/pre/${p.presu!.numero}`))}</div>}
        {p.sal?.parada && <OtrosConsultorios p={p.sal.parada} volver={p.otra} es={es} limpio />}
        {p.dead && p.cxPlan && <div className="ci-deci" data-pieza="cx-plan">{boton(c.repuesta ? E2("Ver la visita que la repone", "See the make-up visit") : E2("Ver tu plan", "See your plan"), () => p.ir(p.cxPlan!))}</div>}
        {c.eta && (!enTaller || c.eta.dia || c.paso !== "work") && <div data-eta="1"><AvisoLf tono="vi" t={E2(`Listo aprox. ${c.eta.dia ? `${c.eta.dia.es} ` : ""}${c.eta.hora}`, `Ready about ${c.eta.dia ? `${c.eta.dia.en} ` : ""}${c.eta.hora}`)} /></div>}
        <div className="lf-caja ci-datos">
          {filas.map(([k, v]) => <Kv key={k} k={k} v={v} />)}
          {solo && !p.done && <Kv k={E2("Pagas", "You pay")} v={`${dondePaga.charAt(0).toUpperCase()}${dondePaga.slice(1)}, ${E2("efectivo o tarjeta", "cash or card")}`} />}
          {c.fotos.length > 0 && <div className="ci-fotos">{c.fotos.map((u) => <span key={u} style={fondo(u, 144)} />)}</div>}
        </div>
        {X.nota && <p className="lf-leg">{X.nota}</p>}
        {p.fijaTxt && <p data-pieza="no-cambia" className="lf-leg">{p.fijaTxt}</p>}
        <div className="lf-gru ci-gru">
          <div className="lf-fila"><span className="lf-cir"><Ico n="pin" /></span><span className="lf-ft"><b data-dir-negocio={p.aDom || remoto ? undefined : "1"}>{remoto ? remoto : p.aDom ? dir ?? (c.rubro === "auto" ? E2("Van a donde está tu carro", "They go where your car is") : E2("Van a tu casa", "They come to your home")) : c.negocio.direccion ?? (c.negocio.alConfirmar ? E2("La dirección se ve al confirmar", "The address shows once confirmed") : c.negocio.nombre)}</b>
            {p.aDom || remoto || c.negocio.direccion || c.negocio.alConfirmar ? <small data-pieza={p.bellDom ? "a-domicilio" : undefined}>{c.negocio.nombre}{p.bellDom ? E2(", a domicilio", ", at your place") : ""}</small> : null}</span>
            {!remoto && (llegar || (!p.aDom && c.negocio.direccion)) ? <button type="button" className="lc-b2" onClick={llegar ? llegar[2] : p.llegar}>{E2("Cómo llegar", "Directions")}</button> : null}</div>
          <FilaLf i="msj" t={E2("Escribir al negocio", "Message the business")} onClick={() => p.ir(`/cuenta/mensajes/${c.negocio.id}?op=${encodeURIComponent(c.numero)}`)} />
          {c.negocio.telefono && <FilaLf i="tel" t={E2("Llamar", "Call")} onClick={p.llamar} />}
          {cambia && !fin && <FilaLf i="cal" t={p.vpFija ? cambia[1] : E2("Cambiar la hora", "Change the time")} onClick={cambia[2]} />}
          {!fin && !p.urg && <FilaLf i="comp" t={E2("Agregar a mi calendario", "Add to my calendar")} onClick={p.calendario} />}
          {p.done && !c.noshow && <FilaLf i="reci" t={E2("Ver recibo", "See receipt")} onClick={() => p.abrir("recibo")} />}
          <FilaLf i="ayu" t={E2("Ayuda", "Help")} d={ayudaD} onClick={hAyuda && !c.ayuda ? hAyuda[2] : ayuda} />
          {(p.pend || p.alt || p.puedeCx) && !p.vpFija && <FilaLf i="x" t={visita ? E2("Cancelar la visita", "Cancel the visit") : E2("Cancelar la cita", "Cancel the booking")} d={p.dice.cancela || undefined} onClick={() => p.abrir("cx")} />}
          {tarde && <FilaLf i="hora" t={tarde[1]} onClick={tarde[2]} />}
          {otras.map(([i, l, on]) => <FilaLf key={l} i={ICONO[i] ?? "cal"} t={l} onClick={on} />)}
        </div>
        {reserva && <div className="ci-deci">{boton(reserva[1], reserva[2])}</div>}
        {p.verCalificar && <div data-screen-label="Cita · calificar" className="lf-caja ci-caja">
          {c.resena ? <FilaLf i="ok" t={E2("Tu reseña está publicada", "Your review is posted")} onClick={() => p.ir(`/n/${c.negocio.id}/resena/tuya`)} der={<span className="lc-lnk">{E2("Ver", "See")}</span>} />
            : <><h3 className="ci-h3">{T.calPreg}</h3><p className="ci-nota">{T.calD}</p>
              <div className="ci-ests">{[1, 2, 3, 4, 5].map((n) => <button key={n} type="button" aria-label={E2(`${n} estrellas`, `${n} stars`)} onClick={() => p.ir(`/n/${c.negocio.id}/resena?pedido=${c.numero}&e=${n}`)}><Estrella s={34} /></button>)}</div></>}
        </div>}
        {p.dead && !p.dePlan && c.cxRazon !== "chg" && !p.urg && !p.sal?.parada && <div className="ci-deci">{boton(E2("Volver a reservar", "Book again"), () => p.ir(p.otra), { gris: !!p.presu })}</div>}
        {p.sal && (p.ok || p.pend || p.alt) && <div className="ci-deci"><QueTraer trae={p.sal.trae} tele={p.sal.tele} quien={c.negocio.nombre} mascota={p.sal.para === "mascota"} es={es} limpio /></div>}

        {p.seguridad && <div className="lf-gru">{p.seguridad}</div>}
        {fin && c.purga != null && <div className="ci-deci"><BorrarNino numero={c.numero} dias={c.purga} es={es} limpio /></div>}
        {verPlata && <section className="ci-plata"><h2>{E2("Tu dinero", "Your money")}</h2><DineroCita p={p} /></section>}
        <p className="ci-num">{`${E2("Cita ", "Booking ")}#${c.numero}`}</p>
      {p.hoja}
    </div></MarcoCita>);
}
