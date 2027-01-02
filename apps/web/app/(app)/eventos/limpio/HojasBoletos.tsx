"use client";
/* 30 dic (MF) · Las hojas de después de comprar en la app nueva: transferir, cambiar un nombre, cancelar y ayuda. Los plazos, los montos y lo que pasa al confirmar son los de ../Despues.tsx. */
import { Hoja, type TrazoLc } from "@tolatino/ui/limpio-cliente";
import { Renglon } from "@tolatino/ui/limpio-mas";
import { useId, type ReactNode } from "react";
import { dinero } from "@/lib/evt-comun";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { fechaHora, type CtxAyudaOrden, type CtxCancelar, type CtxNombre, type CtxTransferir } from "../Despues";
import { Kv } from "./PiezasBoletos";

const En = ({ children }: { children: ReactNode }) => <div data-lc="" data-eventos-nuevo="">{children}</div>;
const fh = (iso: string, tz: string, es: boolean) => fechaHora(iso, tz, es).replace(" · ", ", ");
function Cual({ es, boletos, code, setCode }: { es: boolean; boletos: { code: string; tipo: string; nombre?: string | null }[]; code: string; setCode: (c: string) => void }) {
  const id = useId();
  return boletos.length > 1 ? <fieldset className="lc-cual"><legend><b>{es ? "¿Cuál boleto?" : "Which ticket?"}</b></legend>{boletos.map((b) => <label key={b.code} className="lc-opc lc-gdo"><input type="radio" name={id} checked={b.code === code} onChange={() => setCode(b.code)} /><span><b>{b.tipo}</b><small>{b.nombre ? `${b.nombre}, ` : ""}{b.code}</small></span></label>)}</fieldset> : null;
}
export function Transferir({ es, boletos, horas, tz, enTz, hasta, code, setCode, tel, setTel, error, ocupado, enviar, onClose }: CtxTransferir) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  return <En><Hoja t={E2("Transferir boletos", "Transfer tickets")} cerrarL={E2("Cerrar", "Close")} onCerrar={onClose} data-screen-label="Orden · transferir" pie={<button type="button" className="lc-gde" disabled={ocupado} onClick={() => void enviar()}>{ocupado ? E2("Enviando…", "Sending…") : E2("Enviar boleto", "Send ticket")}</button>}>
    <p className="lc-pcam">{E2("Le avisamos a ese teléfono con el enlace para recibir su boleto y su QR en To'Latino. El QR anterior queda anulado.", "We notify that phone with the link to receive the ticket and its QR on To'Latino. The old QR is voided.")}</p>
    <Cual es={es} boletos={boletos} code={code} setCode={setCode} />
    <label className="lc-campo"><b>{E2("Teléfono de la persona", "Their phone number")}</b><input value={tel} onChange={(e) => setTel(e.target.value.replace(/[^\d()+\s-]/g, "").slice(0, 16))} placeholder="(570) 555-0123" inputMode="tel" autoComplete="off" aria-label={E2("Teléfono de la persona", "Their phone number")} /></label>
    {error ? <p className="lc-err" role="alert">{error}</p> : null}
    <p className="lc-gris lc-leg">{E2(`Puedes transferir hasta ${horas} horas antes del día del boleto${hasta ? ` (${fh(hasta, tz, es)}${enTz(hasta)})` : ""}. Lo puedes deshacer mientras nadie lo reciba.`, `You can transfer up to ${horas} hours before the ticket's day${hasta ? ` (${fh(hasta, tz, es)}${enTz(hasta)})` : ""}. You can undo it until someone receives it.`)}</p>
  </Hoja></En>;
}
export function Nombre({ es, horas, boletos, code, setCode, n, setN, error, ocupado, guardar, onClose }: CtxNombre) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  return <En><Hoja t={E2("Nombre en el boleto", "Name on the ticket")} cerrarL={E2("Cerrar", "Close")} onCerrar={onClose} data-screen-label="Boleto · nombre" pie={<button type="button" className="lc-gde" disabled={ocupado} onClick={() => void guardar()}>{E2("Guardar", "Save")}</button>}>
    <Cual es={es} boletos={boletos} code={code} setCode={(c) => { setCode(c); setN(boletos.find((b) => b.code === c)?.nombre ?? ""); }} />
    <label className="lc-campo"><b>{E2("Nombre", "Name")}</b><input value={n} maxLength={40} onChange={(e) => setN(e.target.value.slice(0, 40))} placeholder={E2("A nombre de", "In the name of")} aria-label={E2("Nombre en el boleto", "Name on the ticket")} autoComplete="off" /></label>
    {error ? <p className="lc-err" role="alert">{error}</p> : null}
    <p className="lc-gris lc-leg">{E2(`Gratis hasta ${horas} horas antes del día del boleto. Tu código sigue igual.`, `Free up to ${horas} hours before the ticket's day. Your code stays the same.`)}</p>
  </Hoja></En>;
}
export function Cancelar({ enTz, es, tz, p, sel, setSel, suma, total, todos, error, ocupado, cancelar, onClose }: CtxCancelar) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), v = p && p !== "cargando" ? p : null, abierto = !!v && v.boletos.length + v.tarde.length > 0 && v.abierto;
  const tarde = v?.tarde.map((b) => <div key={b.code} data-tarde={b.code} className="lc-bfi lc-ag"><span><b>{b.tipo}, {b.code}</b><small>{E2(`Era hasta ${fh(b.hasta, tz, es)}${enTz(b.hasta)}.`, `It was until ${fh(b.hasta, tz, es)}${enTz(b.hasta)}.`)}{b.transferirHasta ? ` ${E2(`Todavía puedes transferirlo hasta ${fh(b.transferirHasta, tz, es)}${enTz(b.transferirHasta)}.`, `You can still transfer it until ${fh(b.transferirHasta, tz, es)}${enTz(b.transferirHasta)}.`)}` : ""}</small></span></div>);
  const pagaste = v ? v.boletos.filter((b) => sel.includes(b.code)).reduce((s, b) => s + b.precio, 0) : 0, cargo = v ? v.boletos.filter((b) => sel.includes(b.code)).reduce((s, b) => s + b.cargo, 0) + (todos && v.extras ? v.extras.cargo : 0) : 0;
  return <En><Hoja t={E2("Cancelar mis boletos", "Cancel my tickets")} cerrarL={E2("Cerrar", "Close")} onCerrar={onClose} data-screen-label="Orden · cancelar"
    pie={abierto ? <><button type="button" className="lc-b2" onClick={onClose}>{E2("No, me quedo", "No, keep them")}</button><button type="button" className="lc-gde" disabled={ocupado || !sel.length || !(total > 0)} onClick={() => void cancelar()}>{ocupado ? E2("Cancelando…", "Cancelling…") : sel.length ? E2(`Devolver ${dinero(total)}`, `Refund ${dinero(total)}`) : E2("Escoge", "Pick")}</button></> : p === "cargando" ? undefined : <button type="button" className="lc-gde" onClick={onClose}>{E2("Entendido", "Got it")}</button>}>
    {p === "cargando" ? <p className="lc-pcam" role="status">{E2("Calculando lo que se devuelve…", "Working out the refund…")}</p>
      : !v || !(v.boletos.length + v.tarde.length) ? <p className="lc-pcam">{E2("No tienes boletos de esta orden para cancelar.", "You have no tickets in this order to cancel.")}</p>
      : !v.abierto ? <div data-estado="cerrado"><p className="lc-pcam">{E2(`Ya no se puede cancelar con devolución: era hasta ${v.horas} horas antes del día de cada boleto.`, `You can no longer cancel with a refund: it was up to ${v.horas} hours before each ticket's day.`)}</p>{tarde}</div>
      : <>
        <p className="lc-pcam">{E2("¿Cuáles cancelas?", "Which ones are you cancelling?")}</p>
        <div role="group" aria-label={E2("Boletos a cancelar", "Tickets to cancel")}>{v.boletos.map((b) => <label key={b.code} className="lc-opc lc-gdo"><input type="checkbox" checked={sel.includes(b.code)} onChange={() => setSel((L) => (L.includes(b.code) ? L.filter((x) => x !== b.code) : [...L, b.code]))} /><span><b>{b.tipo}</b><small>{b.code}. {E2(`Precio ${dinero(b.precio)}, cargo ${dinero(b.cargo)}, te vuelve ${dinero(b.devuelve)}.`, `Price ${dinero(b.precio)}, fee ${dinero(b.cargo)}, you get back ${dinero(b.devuelve)}.`)} {E2(`Cancelas hasta ${fh(b.hasta, tz, es)}`, `You can cancel until ${fh(b.hasta, tz, es)}`)}</small></span><b className="lc-pre">{dinero(b.precio)}</b></label>)}</div>
        {tarde?.length ? <><h3>{E2("Ya no se devuelven", "No longer refundable")}</h3>{tarde}</> : null}
        <div className="lc-caja">{todos && v.extras ? <Kv k="Extras" v={dinero(v.extras.monto)} /> : null}<Kv k={E2("Precio de los boletos", "Ticket price")} v={dinero(pagaste)} /><Kv k={E2("Cargo que no se devuelve", "Non-refundable fee")} v={`-${dinero(cargo)}`} /><Kv t k={E2("Te devolvemos", "We refund")} v={dinero(total)} /></div>
        {suma > total ? <p className="lc-nor" role="note" data-screen-label="Cancelar · lo que queda">{total > 0 ? E2(`Ya te devolvimos una parte de esta compra. Quedan ${dinero(total)} y eso es lo que te vuelve ahora.`, `We already refunded part of this purchase. ${dinero(total)} is left, and that is what you get back now.`) : E2("Ya te devolvimos todo lo de esta compra: no queda nada por devolver. Tus boletos siguen valiendo.", "We already refunded everything on this purchase: there is nothing left to refund. Your tickets are still valid.")}</p> : null}
        <p className="lc-gris lc-baj">{E2(`A tu tarjeta, en 3 a 5 días hábiles. Los boletos cancelados dejan de entrar. Puedes cancelar cada boleto hasta ${v.horas} horas antes de su día.`, `To your card, in 3 to 5 business days. Cancelled tickets no longer get in. You can cancel each ticket up to ${v.horas} hours before its day.`)}</p>
        {error ? <p className="lc-err" role="alert">{error}</p> : null}
      </>}
  </Hoja></En>;
}
const IC: Record<string, TrazoLc> = { ticket: "bol", edit: "lap", card: "tarj", trash: "x", share: "env2" };
const ORDEN = ["ticket", "edit", "share", "trash", "card"]; // el orden del modelo
export function Ayuda({ es, items, onClose }: CtxAyudaOrden) {
  return <En><Hoja t={es ? "Ayuda con esta orden" : "Help with this order"} cerrarL={es ? "Cerrar" : "Close"} onCerrar={onClose} data-screen-label="Orden · ayuda">{[...items].sort((a, b) => ORDEN.indexOf(a.icon) - ORDEN.indexOf(b.icon)).map((x) => <Renglon key={x.icon} ic={IC[x.icon] ?? "ayu"} t={x.label} d={x.sub.replace(/ h antes$/, " horas antes").replace(/ h before$/, " hours before")} al={x.onClick} />)}</Hoja></En>;
}
