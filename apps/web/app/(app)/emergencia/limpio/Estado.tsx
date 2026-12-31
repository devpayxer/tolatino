"use client";
/* 31 dic (MJ) · Tu urgencia, momento a momento, igual que el modelo aprobado: qué pasa ahora, los tres pasos, lo que hay que decidir y quién va. Como Uber (quién viene y a qué hora) y AAA (si no
   llega, se busca a otro). Solo pinta lo que ya decidió el servidor (Solicitud.tsx y lib/urgencia-otra.ts); los botones llaman a las mismas acciones de UrgenciaEstado.tsx. */
import "@tolatino/ui/limpio-formas";
import "../../limpio/pedir.css";
import "../../limpio/estado.css";
import "../../pre/[num]/limpio/pre.css";
import "./urgencia.css";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Foto } from "@tolatino/ui";
import { Hoja, Ic } from "@tolatino/ui/limpio-cliente";
import { AvisoLf, BarraLf, FilaLf, Kv, PasosLf } from "@tolatino/ui/limpio-formas";
import { usd } from "@/lib/dinero-comun";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { refrescar } from "@/lib/nativo/senal";
import type { Destino, SolicitudVista } from "@/lib/solicitudes";
import type { UrgenciaVista } from "@/lib/urgencia-otra";
import type { PrecioCambio } from "@/lib/urgencia-ronda";
import { verAviso } from "@/lib/ver-aviso";
import { citaAccion } from "../../cita/[num]/acciones";
import { urgenciaDireccionBien } from "../../pre/[num]/acciones-urgencia";
import { SeguroHoja } from "../../pre/[num]/limpio/Vista";
import { DeQuien } from "../../limpio/Pedir";
import type { FilaTel } from "./llamar";
import { Aviso911, CambioLimpio, FilasTel } from "./Piezas";

export function UrgLimpia(p: { s: SolicitudVista; es: boolean; auto: boolean; k: string; urg: UrgenciaVista | null; enCamino: boolean; acc: Destino | null; quien: string; cierre: string | null; cabeza: { t: string; d: string } | null; noVa: boolean; volver: () => void; error: string | null; ocupado: boolean; nota: string;
  mandadaA: FilaTel[]; llamar: FilaTel[]; cambio: PrecioCambio | null; onSi: () => void; onNo: () => void; otraVez: () => void; cancelar: (() => void) | null; ir: (r: string) => void }) {
  const { s, es, urg, k, acc } = p, E2 = (a: string, b: string) => dosIdiomas(es, a, b), router = useRouter(), nm = (b: { es: string; en: string }) => (es ? b.es : b.en || b.es);
  const [hoja, setHoja] = useState<"canc" | "mal" | null>(null), [yendo, setYendo] = useState(false), [error, setError] = useState<string | null>(null), [foto, setFoto] = useState<string | null>(null);
  const c = urg?.cita ?? null, ocupado = p.ocupado || yendo, noPudo = { ok: false as const, msg: { es: "No se pudo. Revisa tu conexión.", en: "Could not. Check your connection." } };
  const hace = async (que: () => Promise<{ ok: boolean; msg?: { es: string; en: string } }>) => { if (ocupado) return; setYendo(true); setError(null); const r = await que().catch(() => noPudo); setYendo(false); if (!r.ok && r.msg) setError(nm(r.msg)); refrescar(router); };
  const tocar = (que: "nollego" | "cancelar") => void hace(() => citaAccion(c!.numero, que, c!.dice ? 1 : undefined)), otra = () => p.ir(p.auto ? "/emergencia?r=auto" : "/emergencia");
  const viva = k === "used" && c?.st === "confirmed", nadieAhi = viva || k === "used" ? !!c?.nadie : false, tarda = viva && !!c?.pregunta && !nadieAhi, llego = viva && !tarda && !nadieAhi && (!!c?.dice || (c!.paso !== "" && c!.paso !== "road")), va = p.enCamino && !tarda && !llego && !nadieAhi;
  const fin = !!s.cierre || k === "cx" || (k === "used" && !viva && !nadieAhi), n = p.mandadaA.length, quien = c?.negocio ?? acc?.negocio.nombre ?? "", sola = E2("No se cobró nada.", "Nothing was charged."), salida = acc?.precio ? usd(acc.precio) : "";
  const cab: [string, string] = s.cierre ? [E2("La cerró To’Latino", "To’Latino closed it"), `${p.cierre ? `${p.cierre} ` : ""}${sola} ${E2("Si todavía necesitas ayuda, pide otra.", "If you still need help, ask for another.")}`]
    : p.cambio ? [p.cambio.antes != null ? E2("Quedan otros, más caros", "Others are left, at a higher price") : E2("Confirma el precio", "Confirm the price"), p.cambio.antes != null ? E2(`Viste hasta ${usd(p.cambio.antes)}. ${p.cambio.n === 1 ? "El que puede ir cobra" : "Los que pueden ir cobran"} ${p.cambio.lo === p.cambio.hi ? usd(p.cambio.hi) : `hasta ${usd(p.cambio.hi)}`}.`, `You saw up to ${usd(p.cambio.antes)}. ${p.cambio.n === 1 ? "The one who can come charges" : "The ones who can come charge"} ${p.cambio.lo === p.cambio.hi ? usd(p.cambio.hi) : `up to ${usd(p.cambio.hi)}`}.`) : E2("Todavía no se ha mandado nada.", "Nothing has been sent yet.")]
      : nadieAhi ? [E2("Dicen que no había nadie", "They say nobody was there"), E2(`${quien} fue y no te encontró.`, `${quien} went and did not find you.`)]
        : tarda ? [E2("¿Ya llegó?", "Are they there?"), E2(`Debía llegar a las ${c!.hora}.`, `They were due at ${c!.hora}.`)]
          : llego ? [E2("Ya llegó", "They arrived"), E2(`${quien} dice que está ahí.`, `${quien} says they are there.`)]
            : va ? [c?.paso === "road" ? E2("Viene en camino", "On the way") : E2("Ya va alguien", "Someone is coming"), E2(`Llega cerca de las ${c!.hora}. Si no llega, desde las ${c!.desde} puedes buscar a otro.`, `Arrives around ${c!.hora}. If not, from ${c!.desde} you can find someone else.`)]
              : k === "used" && c?.st === "done" ? [E2("Terminado", "Done"), E2("Mira cómo quedó en tu visita.", "See how it ended in your visit.")]
                : k === "cx" ? [p.quien, p.cabeza?.d ?? sola]
                  : k === "sent" && urg?.cayo ? [p.cabeza && !urg.direccion && urg.cayo.porque !== "cancelled" ? E2("Buscamos a otro", "Finding someone else") : E2("Ese negocio canceló", "That business cancelled"), `${E2("Ya se la mandamos a los demás. No tienes que hacer nada.", "We already sent it to the others. You do not need to do anything.")} ${urg.cayo.dinero ? E2("Lo que pasó con tu pago está en esa visita.", "What happened with your payment is in that visit.") : sola}`]
                    : k === "exp" ? [E2("Nadie pudo ir", "Nobody could come"), p.cabeza?.d ?? E2(`${s.plazo === 1 ? "Pasó el minuto" : `Pasaron los ${s.plazo} minutos`}. No se cobró nada.`, `The ${s.plazo} ${s.plazo === 1 ? "minute" : "minutes"} passed. Nothing was charged.`)]
                      : k === "sent" ? [E2("Buscando quién vaya", "Finding someone to come"), `${n ? `${E2(`Le avisamos a ${n} ${n === 1 ? "negocio" : "negocios"}.`, `We told ${n} ${n === 1 ? "business" : "businesses"}.`)} ` : ""}${E2(`Tienen ${s.plazo} ${s.plazo === 1 ? "minuto" : "minutos"}.`, `They have ${s.plazo} ${s.plazo === 1 ? "minute" : "minutes"}.`)}`]
                        : [p.cabeza?.t ?? E2("Cerrada", "Closed"), p.cabeza?.d ?? E2("Ya no hay una visita en camino. Si todavía necesitas ayuda, pide otra.", "There is no visit on the way. If you still need help, ask for another.")];
  const dir = urg?.direccion && !(urg.direccion.negada && urg.st === "taken") && urg.st !== "cancelled" ? urg.direccion : null, donde = (p.auto ? s.lugar?.texto : s.form.casa?.dir) ?? "", con = viva || nadieAhi, paso = llego || nadieAhi ? 2 : c?.paso === "road" || tarda ? 1 : 0;
  const mandado: [string, string | null | undefined][] = [[E2("Qué pasa", "What is going on"), nm(s.svc)], [E2("Dónde", "Where"), donde], [E2("Referencia", "Reference"), p.auto ? s.lugar?.ref : null], [E2("Vehículo", "Vehicle"), s.form.veh?.t], ...(s.form.resp ?? []).map((r): [string, string] => [nm(r.q).replace(/[¿?]/g, ""), r.a]), [E2("Detalle", "Details"), s.form.nota], [E2("Cómo entrar", "How to get in"), s.form.acceso], [E2("Lo llevan a", "They take it to"), s.form.dest],
    [E2("La salida", "The call-out"), con && salida ? `${salida}${acc?.recargo ? E2(`, con ${usd(acc.recargo)} de recargo`, `, with a ${usd(acc.recargo)} surcharge`) : ""}` : k === "sent" && s.destinos.some((x) => x.precio) ? E2(`Hasta ${usd(Math.max(...s.destinos.map((x) => x.precio ?? 0)))}`, `Up to ${usd(Math.max(...s.destinos.map((x) => x.precio ?? 0)))}`) : null], [E2("Enviada", "Sent"), (s.enviadaBi ? nm(s.enviadaBi) : s.enviada).replace(" · ", ", ")]];
  const err = error ?? p.error;
  return (
    <div data-lc="" data-screen-label={p.auto ? "APP-NEG-AUTO-PREEST-ESTADO" : "APP-NEG-HOGAR-PREEST-ESTADO"} data-estado={k} className="lf-raiz"><div className="lf-pag lf-media">
      <BarraLf t={`${E2("Urgencia", "Emergency")} ${s.numero}`} atrasL={E2("Volver al negocio", "Back to the business")} onAtras={p.volver} />
      <div className="lf-dosc"><div className="lf-izq">
        {fin ? null : <Aviso911 t={nm(s.linea911)} es={es} />}
        <div className="ur-tit" data-screen-label="Pre-estimado · estado"><h2>{cab[0]}</h2><p>{cab[1]}</p></div>
        {con && !fin ? <PasosLf l={E2("Cómo va", "Progress")} pasos={[E2("Aceptó", "Accepted"), E2("En camino", "On the way"), E2("Llegó", "Arrived")]} ya={paso} avance={llego ? 1 : 0.55} /> : null}
        {err ? <AvisoLf tono="ro" alerta caja={verAviso} t={err} /> : null}
        {p.cambio ? <div className="lf-caja"><CambioLimpio p={p.cambio} es={es} ocupado={ocupado} onSi={p.onSi} onNo={p.onNo} /></div> : null}
        {tarda || nadieAhi || llego ? <div className="sl-deci" data-pieza="urgencia-botones">
          {tarda || (nadieAhi && c!.reciente) ? <p className="lc-gris">{E2("Buscar a otro no te cuesta nada.", "Finding someone else costs you nothing.")}</p> : null}
          {tarda ? <button type="button" className="lc-gde" disabled={ocupado} onClick={() => tocar("nollego")}>{E2("No, busca a otro", "No, find someone else")}</button>
            : nadieAhi ? (c!.reciente ? <button type="button" className="lc-gde" disabled={ocupado} onClick={() => tocar("nollego")}>{E2("Yo estaba, busca a otro", "I was there, find someone else")}</button> : <button type="button" className="lc-gde" onClick={otra}>{E2("Pedir otra urgencia", "Ask for another emergency")}</button>)
              : <div className="lf-caja">{salida ? <Kv k={E2("La salida", "The call-out")} v={salida} /> : null}<p className="lf-leg">{E2("Pagas al terminar. Si hace falta más, primero te mandan el precio.", "You pay when it is done. If more is needed, they send you the price first.")}</p></div>}</div> : null}
        {k === "exp" && !p.cambio && !s.cierre ? <div className="sl-deci"><button type="button" className="lc-gde" disabled={ocupado} onClick={p.otraVez}>{E2("Mandarla otra vez", "Send it again")}</button></div> : null}
        {dir ? <section data-pieza="urgencia-direccion"><h2>{E2("¿Está bien tu dirección?", "Is your address right?")}</h2><p className="lc-gris">{dir.negada ? E2("Dijiste que está bien. Quedó anotado.", "You said it is right. It is noted.") : dir.negocios.length === 1 ? E2(`${dir.negocios[0]} no la encuentra.`, `${dir.negocios[0]} cannot find it.`) : E2(`${dir.negocios.join(" y ")} no la encuentran.`, `${dir.negocios.join(" and ")} cannot find it.`)}</p>
          <div className="sl-deci">{donde ? <div className="lf-caja"><Kv k={E2("Diste", "You gave")} v={donde} /></div> : null}{dir.negada ? null : <><button type="button" className="lc-gde" disabled={ocupado} onClick={() => void hace(() => urgenciaDireccionBien(urg!.numero))}>{E2("La dirección está bien", "The address is right")}</button><button type="button" className="lc-b2 sl-gr" disabled={ocupado} onClick={() => setHoja("mal")}>{E2("Está mal", "It is wrong")}</button></>}</div></section> : null}
        {con && quien ? <div className="ur-quien">{acc?.negocio.cara ? <Foto src={acc.negocio.cara} alt="" ancho={56} /> : <i><Ic n="tienda" s={22} /></i>}<span><b>{quien}</b><small>{acc?.est ? <><DeQuien es={es} est={acc.est} />. </> : null}{salida ? E2(`Salida ${salida}`, `Call-out ${salida}`) : null}</small></span>{c?.telefono ?? acc?.negocio.telefono ? <a className="lc-b2" href={`tel:${c?.telefono ?? acc!.negocio.telefono}`}>{E2("Llamar", "Call")}</a> : null}</div> : null}
        {k === "exp" && p.llamar.length ? <section data-screen-label="Emergencia · llama directo"><h2>{E2("Llama directo", "Call directly")}</h2><p className="lc-gris">{E2("Tú los llamas. No les mandamos nada tuyo.", "You call them. We send them nothing of yours.")}</p><FilasTel L={p.llamar} es={es} /></section> : null}
        {fin ? <div className="sl-deci">{k === "used" && s.cita ? <button type="button" className="lc-gde" onClick={() => p.ir(`/cita/${s.cita}`)}>{E2("Ver tu visita", "See your visit")}</button> : null}<button type="button" className={k === "used" && s.cita ? "lc-b2 sl-gr" : "lc-gde"} onClick={otra}>{E2("Pedir otra urgencia", "Ask for another emergency")}</button></div> : null}
        {p.mandadaA.length ? <section data-screen-label="Emergencia · a quién"><h2>{E2("Le avisamos a", "We told")}</h2><FilasTel L={p.mandadaA} es={es} /></section> : null}
        <div className="lf-gru sl-filas">{con && !fin && acc ? <FilaLf i="msj" t={E2("Escribir", "Message")} onClick={() => p.ir(`/cuenta/mensajes/${acc.negocio.id}`)} /> : null}
          {con && s.cita ? <FilaLf i="cal" t={E2("Ver tu visita", "See your visit")} onClick={() => p.ir(`/cita/${s.cita}`)} /> : null}
          {llego && c?.dice ? <FilaLf i="ale" t={E2("No hay nadie aquí", "Nobody is here")} d={E2("Buscamos a otro sin costo", "We find someone else at no cost")} onClick={() => tocar("nollego")} off={ocupado} /> : null}
          <FilaLf i="ayu" t={E2("Ayuda", "Help")} href="/ayuda" />
          {p.cancelar || tarda || (llego && c?.dice) ? <FilaLf i="x" t={E2("Ya no la necesito", "I no longer need it")} d={p.cancelar ? E2("Es gratis", "It is free") : undefined} onClick={() => setHoja("canc")} off={ocupado} /> : null}</div>
      </div><aside className="lf-lado"><h2>{E2("Lo que mandaste", "What you sent")}</h2>{s.fotos.length ? <div className="sl-ft">{s.fotos.map((u) => <button key={u} type="button" aria-label={E2("Ver la foto", "See the photo")} onClick={() => setFoto(u)}><Foto src={u} alt="" ancho={110} /></button>)}</div> : null}
        <div className="sl-kv">{mandado.map(([a, b]) => (b ? <Kv key={a} k={a} v={b} /> : null))}</div><p className="lf-leg">{E2("Tu dirección la ve solo el que va.", "Only the one who comes sees your address.")}{fin ? "" : ` ${p.nota}`}</p></aside></div></div>
      {hoja === "canc" ? <SeguroHoja es={es} t={E2("¿Ya no la necesitas?", "No longer need it?")} d={con ? E2(`${quien} deja de ir.`, `${quien} stops coming.`) : E2("Dejamos de buscar. No se cobra nada.", "We stop looking. Nothing is charged.")} si={E2("Sí, cancelar", "Yes, cancel")} ocupado={ocupado} alNo={() => setHoja(null)} alSi={() => { setHoja(null); if (p.cancelar) p.cancelar(); else tocar("cancelar"); }} /> : null}
      {hoja === "mal" ? <SeguroHoja es={es} t={E2("Pídela otra vez", "Ask again")} d={E2("Cancela esta sin costo y pídela con la dirección correcta.", "Cancel this one at no cost and ask again with the right address.")} si={p.cancelar || viva ? E2("Cancelar esta", "Cancel this one") : E2("Pedirla otra vez", "Ask again")} ocupado={ocupado} alNo={() => setHoja(null)} alSi={() => { setHoja(null); if (p.cancelar) p.cancelar(); else if (viva) tocar("cancelar"); else otra(); }} /> : null}
      {foto ? <Hoja t={E2("Tu foto", "Your photo")} cerrarL={E2("Cerrar", "Close")} onCerrar={() => setFoto(null)}><div className="sl-gran"><Foto src={foto} alt={E2("La foto que mandaste", "The photo you sent")} ancho={640} /></div></Hoja> : null}
    </div>
  );
}
