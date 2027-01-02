"use client";
/* 30 dic (MF) · Mis boletos, un boleto y recibir uno, en la app nueva. Qué boletos son, su estado, su código y lo que se puede hacer vienen de los archivos de siempre. */
import { Ic } from "@tolatino/ui/limpio-cliente";
import { enFrase } from "./frase";
import { BarraAtras, Pildora, Vacio } from "@tolatino/ui/limpio-mas";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useState } from "react";
import type { BoletoVista } from "@/lib/boletos";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { useBrilloQr } from "@/lib/nativo/pantalla";
import { Enlace } from "../../comunidad/limpio/Enlace";
import { MenuCuenta } from "../../cuenta/limpio/MenuCuenta";
import type { CtxMisBoletos } from "../../cuenta/boletos/MisBoletos";
import type { CtxBoleto } from "../../cuenta/boletos/[codigo]/Boleto";
import { useToast } from "../comun";
import { fechaHora, HojaNombre, HojaTransferir } from "../Despues";
import type { CtxRecibir } from "../recibir/[token]/Recibir";
import { Afiche, BoletoN, CodigoGrande, cuandoL, mayus } from "./PiezasBoletos";

/* «2 boletos · orden B-1» se dice como el modelo: «Orden B-1, 2 boletos». */
const ordenAntes = (x: string) => { const L = x.split(" · "), u = L[L.length - 1] ?? ""; return enFrase((/^(orden|order) /.test(u) ? [mayus(u), ...L.slice(0, -1)] : L).join(" · ")); };

const TransferirN = dynamic(() => import("./HojasBoletos").then((m) => m.Transferir)), NombreN = dynamic(() => import("./HojasBoletos").then((m) => m.Nombre));

export function MisBoletosVista({ f, es, qr, filas, ver, volver, alDia }: CtxMisBoletos) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), [g, setG] = useState<{ b: BoletoVista; t: string } | null>(null), prox = f === "proximos";
  // «Transferir» y «Cambiar nombre»: las mismas hojas y el mismo plazo que en la orden y en el boleto.
  const [h, setH] = useState<{ k: "tr" | "nombre"; z: CtxMisBoletos["qr"][number] } | null>(null), { toast, el } = useToast(), listo = (m: string) => { setH(null); toast(m); alDia(); };
  useBrilloQr(prox && qr.length > 0);
  const ficha = (k: "proximos" | "pasados", l: string) => <button type="button" className={`lc-chip${f === k ? " lc-si" : ""}`} aria-pressed={f === k} onClick={() => ver(k)}>{l}</button>;
  return (
    <div data-lc="" data-eventos-nuevo="" data-screen-label="USR-BOLETOS"><div className="lc-pag"><div className="cl-cug"><MenuCuenta es={es} code="USR-BOLETOS" /><div className="cl-cuc lc-pagr">
      <BarraAtras t={E2("Boletos", "Tickets")} volver={E2("Mi cuenta", "My account")} al={volver} />
      <div className="lc-chips" role="group" aria-label={E2("Qué boletos ver", "Which tickets to see")}>{ficha("proximos", E2("Próximos", "Upcoming"))}{ficha("pasados", E2("Pasados", "Past"))}</div>
      {prox && qr.length ? <p className="lc-gris lc-baj">{E2("Muestra el código en la puerta. Funciona sin señal.", "Show the code at the door. It works without signal.")}</p> : null}
      {filas.map(({ g: o, x, tag }) => { const T = prox ? qr.filter((z) => o.codigos.includes(z.b.code)) : [], bien = o.vivos > 0 && prox && o.porUsar > 0; return (
        <section key={`${o.numero}${o.codigos[0]}`} className="lc-ordg" data-orden={o.numero}>
          <Link href={o.recibido ? `/cuenta/boletos/${o.codigos[0]}` : `/eventos/orden/${o.numero}`} prefetch={false} className="lc-ordt">{T.length ? null : <span className="lc-ordi"><Afiche src={o.img} n={22} ancho={120} /></span>}<span><b>{o.title}</b>{T.length ? null : <small>{cuandoL(o, es)}, {o.venue}</small>}<small>{ordenAntes(x)}</small>{bien && !o.recibido ? null : <Pildora c={bien ? "vi" : undefined}>{bien ? E2("Recibido", "Received") : enFrase(tag)}</Pildora>}</span><span className="lc-b2">{o.recibido ? E2("Ver boleto", "See ticket") : E2("Ver orden", "See order")}</span></Link>
          {T.length ? <div className="lc-bols">{T.map((z, i) => { const { b, evento: ev } = z; return <BoletoN key={b.code} b={b} es={es} title={ev.title} img={ev.img} cuando={cuandoL(b.suDia ?? ev, es)} i={i} tot={T.length} onGrande={() => setG({ b, t: ev.title })}>{z.ventanas.transferir && b.estado === "valid" ? <><button type="button" className="lc-b2" onClick={() => setH({ k: "tr", z })}>{E2("Transferir", "Transfer")}</button><button type="button" className="lc-b2" onClick={() => setH({ k: "nombre", z })}>{E2("Cambiar nombre", "Change name")}</button></> : null}</BoletoN>; })}</div> : null}
        </section>); })}
      {!filas.length ? <Vacio icono={<Ic n="bol" s={34} />} t={prox ? E2("No tienes boletos próximos", "No upcoming tickets") : E2("Sin boletos pasados", "No past tickets")} d={E2("Cuando compres boletos de un evento, aquí tienes tu QR. Funciona sin señal.", "When you buy event tickets, your QR lives here. It works without signal.")} b={E2("Ver eventos", "See events")} href="/eventos" Enlace={Enlace} /> : null}
      {g ? <CodigoGrande b={g.b} title={g.t} es={es} onCerrar={() => setG(null)} /> : null}
      {h?.k === "tr" ? <HojaTransferir Vista={TransferirN} es={es} boletos={[{ code: h.z.b.code, tipo: h.z.b.tipo, hasta: h.z.ventanas.transferirHasta }]} horas={h.z.ventanas.horasTransferir} tz={h.z.evento.tz} onClose={() => setH(null)} onDone={listo} /> : null}
      {h?.k === "nombre" ? <HojaNombre Vista={NombreN} es={es} horas={h.z.ventanas.horasTransferir} boletos={[{ code: h.z.b.code, tipo: h.z.b.tipo, nombre: h.z.b.nombre }]} onClose={() => setH(null)} onDone={listo} /> : null}
      {el}
    </div></div></div></div>);
}

export function BoletoVistaN({ x, es, franja, walletNo, grande, setGrande, guardable, volver, deshacer, abrir, wallet }: CtxBoleto) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), { b, evento: ev, ventanas: V } = x;
  return (
    <div data-lc="" data-eventos-nuevo="" data-screen-label="USR-BOLETO"><div className="lc-pag lc-pagr">
      <BarraAtras t={E2("Tu boleto", "Your ticket")} volver={x.mia ? `${E2("Orden", "Order")} ${x.numero}` : E2("Mis boletos", "My tickets")} al={volver} />
      <div className="lc-dosc lc-bolp"><div className="lc-bol1">{franja}
        <BoletoN b={b} es={es} title={ev.title} img={ev.img} cuando={`${cuandoL(b.suDia ?? ev, es)}, ${ev.venue}`} onGrande={() => setGrande(true)}>
          {b.estado === "valid" && !b.envio && !ev.pasado && V.transferir ? <><button type="button" className="lc-b2" onClick={() => abrir("tr")}>{E2("Transferir este boleto", "Transfer this ticket")}</button><button type="button" className="lc-b2" onClick={() => abrir("nombre")}>{E2("Cambiar el nombre", "Change the name")}</button></> : null}</BoletoN>
      </div><div>
        {b.envio ? <div role="status" data-screen-label="Boleto · enviado" className="lc-ofer lc-yap"><p><b>{E2(`Enviado a ${b.envio.a}.`, `Sent to ${b.envio.a}.`)}</b> {E2(`El QR anterior queda anulado. Lo puede recibir hasta ${fechaHora(b.envio.hasta, ev.tz, true)}. Si nadie lo recibe, vuelve a ti con un QR nuevo.`, `The old QR is voided. They can receive it until ${fechaHora(b.envio.hasta, ev.tz, false)}. If nobody does, it comes back to you with a new QR.`)}</p><button type="button" className="lc-b2" onClick={deshacer}>{E2("Deshacer", "Undo")}</button></div> : null}
        {b.estado === "used" && b.entro ? <p role="status" className="lc-nor">{b.sigue ? E2(`Entraste a las ${b.entro}. Tu pase entra una vez cada día: muestra el mismo QR.`, `You got in at ${b.entro}. Your pass gets in once each day: show the same QR.`) : E2(`Usado. Entraste a las ${b.entro}.`, `Used. You got in at ${b.entro}.`)}</p> : null}
        {b.estado === "replaced" ? <p role="status" className="lc-nor">{E2("Transferiste este boleto: ya es de otra persona y este QR no entra.", "You transferred this ticket: it belongs to someone else now and this QR does not get in.")}</p> : null}
        {b.estado === "valid" && !b.envio && !ev.pasado && !V.transferir ? <p className="lc-gris lc-baj">{E2(`Ya no se transfiere ni cambia de nombre: era hasta ${V.horasTransferir} horas antes del día de tu boleto.`, `It can no longer be transferred or renamed: that was up to ${V.horasTransferir} hours before your ticket's day.`)}</p> : null}
        {walletNo ? <p role="status" className="lc-nor">{E2("Este boleto no se puede guardar en Wallet ahora: ya no vale, se está transfiriendo o ya pasó.", "This ticket cannot be saved to Wallet right now: it is no longer valid, it is being transferred or it is past.")}</p> : null}
        <h2 className="lc-h2c">{E2("En la puerta", "At the door")}</h2><ul className="lc-regl lc-pun">
          <li>{E2("Toca el código para verlo grande. Sube el brillo.", "Tap the code to see it big. Turn up the brightness.")}</li><li>{E2("Si no hay señal, el código funciona igual.", "Without signal, the code still works.")}</li>
          {guardable ? <li>{E2("Guardado en este teléfono: se abre sin señal. Al salir de tu cuenta se borra.", "Saved on this phone: it opens without signal. Signing out erases it.")}</li> : null}
          <li>{E2(`Si la persona de la puerta no puede leerlo, dile el código ${b.code}.`, `If the door staff cannot scan it, tell them the code ${b.code}.`)}</li></ul>
        {wallet}
        <Link href="/cuenta/boletos" prefetch={false} className="lc-b2 lc-anc">{E2("Mis boletos", "My tickets")}</Link>
      </div></div>
      {grande ? <CodigoGrande b={b} title={ev.title} es={es} onCerrar={() => setGrande(false)} /> : null}
    </div></div>);
}

export function RecibirVista({ x, es, e, error, ocupado, verEvento }: CtxRecibir) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), ev = x.evento, comp = x.kind === "comp", n = comp && x.cuantas > 1 ? x.cuantas : x.admits;
  const pil = x.estado === "recibida" ? <Pildora c="ok">{E2("Ya es tuyo", "It is yours")}</Pildora> : <Pildora c={x.estado === "pendiente" || x.estado === "entrar" ? "vi" : undefined}>{comp ? E2(`Cortesía de ${x.de}`, `Comp from ${x.de}`) : E2(`Te lo manda ${x.de}`, `Sent by ${x.de}`)}</Pildora>;
  return (
    <div data-lc="" data-eventos-nuevo="" data-screen-label="APP-EVT-RECIBIR"><div className="lc-pag lc-pagr">
      <BarraAtras t={E2("Recibir un boleto", "Get a ticket")} volver={E2("Ver el evento", "See the event")} al={verEvento} />
      <div className="lc-reci1">
        <article className="lc-bolt"><div className="lc-bolf"><Afiche src={ev.img} n={54} ancho={640} /><div className={ev.img ? undefined : "lc-osc"}><h2>{ev.title}</h2><p>{cuandoL(ev, es)}, {ev.venue}</p></div></div>
          <div className="lc-bole" data-screen-label="Recibir · estado">{pil}<p><b>{x.tipo}</b>{n > 1 ? `, ${n} ${E2("entradas", "entries")}` : ""}</p>{x.estado === "recibida" ? null : <h3>{e.t}</h3>}<p className="lc-gris">{e.s}</p>{x.estado === "pendiente" || x.estado === "entrar" ? <p className="lc-gris">{E2("El código sale al recibirlo.", "The code appears once you get it.")}</p> : null}</div></article>
        {error ? <p className="lc-err" role="alert">{error}</p> : null}
        <ul className="lc-regl lc-pun"><li>{comp ? E2("Tu código es la entrada. No hace falta imprimir.", "Your code is your entry. No need to print.") : E2("Solo lo recibe el teléfono al que te lo mandaron.", "Only the phone it was sent to can get it.")}</li>
          {ev.edad >= 18 ? <li>{E2(`Es desde ${ev.edad} años: sin identificación no entras.`, `It is ${ev.edad} and over: without ID you do not get in.`)}</li> : null}</ul>
        {e.cta ? x.estado === "recibida" ? <Link href={`/cuenta/boletos/${x.codigo}`} prefetch={false} className="lc-gde">{e.cta[0]}</Link> : <button type="button" className="lc-gde" disabled={ocupado} onClick={e.cta[1]}>{ocupado ? E2("Recibiendo…", "Receiving…") : e.cta[0]}</button> : null}
        <Link href={`/eventos/${ev.slug}?fecha=${ev.fecha}`} prefetch={false} className="lc-b2 lc-anc">{E2("Ver el evento", "See the event")}</Link>
      </div></div></div>);
}
