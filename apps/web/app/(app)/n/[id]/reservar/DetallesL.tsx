"use client";
/* 30 dic (MG) · La solicitud de mesa con el diseño nuevo: la mesa que te guardan con su reloj, a nombre de quién, qué necesitan y lo que pasa si no llegas. Como OpenTable y Resy. Todo sale de useDetalles. */
import { AvisoLf, CampoLf, FilaLf, OpcionLf, PildoraLf, SwitchLf } from "@tolatino/ui/limpio-formas";
import { usd as dinero } from "@/lib/dinero-comun";
import { MetodoPago, tarjetaL } from "../../../pago/MetodoPago";
import { TarjetasLimpias } from "../../../pago/limpio/Tarjetas";
import { diaL } from "../Reservar";
import { Flujo, NotaL, QueEs, TotalL, Tramo } from "../limpio/Flujo";
import { SiQ } from "../limpio/Pide";
import { hora, NEED, OCC, tel, useDetalles, type PropsDetalles } from "./Detalles";

export function DetallesL(p: PropsDetalles) {
  const v = useDetalles(p), { h, es, E2, gar, mia, exp, left, ed, edConf, nombre } = v;
  const otra = <button type="button" className="lc-b2" onClick={v.volver}>{E2("Escoger otra hora", "Pick the time again")}</button>;
  const ret = !exp ? <div className="lcf-reloj"><span><b>{E2("Te guardamos esta mesa", "We're holding this table")}</b><small>{E2("Completa tu solicitud antes de que se libere.", "Complete your request before it is released.")}</small></span><strong aria-live="off">{Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}</strong></div>
    : <AvisoLf t={E2("Se liberó la mesa", "The table was released")} d={E2(`Pasaron ${h.min} minutos. Escoge la hora otra vez: puede que siga libre.`, `${h.min} minutes passed. Pick the time again: it may still be free.`)}>{otra}</AvisoLf>;
  const editando = ed ? <AvisoLf t={edConf ? E2("Tu reservación actual sigue en pie", "Your current reservation stands") : E2("Actualizas tu solicitud", "You update your request")} d={edConf ? E2(`Si ${nombre} no puede hacer el cambio, se queda como está.`, `If ${nombre} can't make the change, it stays as it is.`) : E2(`${nombre} todavía no ha respondido: verá la nueva hora.`, `${nombre} hasn't replied yet: they will see the new time.`)} /> : null;
  const mesa = <QueEs foto={h.negocio.foto} neg={nombre} t={`${diaL(h.ymd, h.dia, es, true).replace(" · ", ", ")}, ${hora(h.h)}`} d={`${v.P(h.p)}, ${v.areaL}`} ic="cal" />;
  const quien = <Tramo t={E2("A nombre de", "Name")}><FilaLf i="yo" t={h.quien} d={tel(h.telefono)} /><OpcionLf tipo="checkbox" caja on={v.other} onCambio={() => v.setOther(!v.other)} t={E2("La reservación es para otra persona", "The reservation is for someone else")} />
    {v.other ? <CampoLf l={E2("Nombre de quien llega", "Name of the person arriving")} value={v.otherName} onChange={(e) => v.setOtherName(e.target.value.slice(0, 60))} /> : null}</Tramo>;
  const pils = (t: string, l: [string, string][], on: (x: string) => boolean, set: (x: string) => void) => <Tramo t={<>{t}<SiQ es={es} /></>}><div className="lf-pils" role="group" aria-label={t}>{l.map(([k, x]) => <PildoraLf key={k} on={on(k)} onClick={() => set(k)}>{x}</PildoraLf>)}</div></Tramo>;
  const det = <>{pils(E2("¿Celebran algo?", "Celebrating something?"), OCC(E2), (x) => v.occ === x, (x) => v.setOcc(v.occ === x ? "" : x))}{pils(E2("¿Necesitan algo?", "Anything you need?"), NEED(E2), (x) => v.needs.includes(x), (x) => v.setNeeds(v.needs.includes(x) ? v.needs.filter((y) => y !== x) : [...v.needs, x]))}
    <NotaL l={E2("Nota", "Note")} es={es} value={v.note} onCambio={v.setNote} tope={200} ph={v.needs.includes("alergia") ? E2("Alergia a mariscos y maní", "Allergic to shellfish and peanuts") : E2("Cerca de la entrada", "Near the entrance")} />
    <SwitchLf t={v.smsP.t} d={v.smsP.d} on={v.sms} onCambio={() => v.setSms(!v.sms)} /></>;
  const garantia = gar ? <div data-screen-label="Reserva · garantía"><FilaLf i={mia ? "tarj" : "mas"} t={mia ? tarjetaL(mia) : E2("Sin tarjeta elegida", "No card chosen")} d={E2(`Hoy $0, garantía ${dinero(gar.monto)}`, `Today $0, guarantee ${dinero(gar.monto)}`)} der={<button type="button" className="lc-b2" onClick={() => v.setHoja(true)}>{mia ? E2("Cambiar", "Change") : E2("Escoger", "Choose")}</button>} /><p className="lf-leg">{es ? gar.t.es : gar.t.en}</p></div> : null;
  const lado = <TotalL t={E2("Hoy no pagas nada", "You pay nothing today")} filas={[gar && [E2("Garantía", "Guarantee"), dinero(gar.monto)]]}>{garantia}<p className="lf-leg">{/* con garantía, «Hoy no se cobra nada» ya lo dice el renglón de arriba */}{`${gar ? v.notaFrase.replace(/^(Hoy no se cobra nada|Nothing charged today)\. /, "") : v.notaFrase}.`} {v.pol.filter(([k]) => !(k === "dollar" && !h.garantiaPuesta)).map(([, t]) => t).join(" ")}</p></TotalL>;
  return <Flujo es={es} pantalla="APP-NEG-RESERVA" etiqueta="APP-NEG-RESERVA" barraEtiqueta="Reserva · barra" titulo={ed ? v.title : E2("Reservar mesa", "Book a table")} volver={v.volver}
    izq={<>{ret}{editando}{mesa}{quien}{det}</>} lado={lado}
    error={v.error ? <>{v.error} {otra}</> : null} barra={{ cta: v.cta, al: () => void v.enviar(), v: "$0", off: exp || v.enviando }}
    capas={v.hoja && gar && v.pago ? <MetodoPago Vista={TarjetasLimpias} es={es} tarjetas={v.tarjetas} sel={v.pm} declinada={null} modo={v.pago.modo} pk={v.pago.pk} guardarSiempre nota={E2(`Hoy no se cobra nada. Es la garantía de tu mesa: ${dinero(gar.monto)}, solo si no llegas o cancelas tarde.`, `Nothing is charged today. It is the guarantee for your table: ${dinero(gar.monto)}, only if you do not show up or cancel late.`)}
      onClose={() => v.setHoja(false)} onUsar={(t, nueva) => { if (nueva && !v.tarjetas.some((x) => x.pm === nueva.pm)) v.setTarjetas((L) => [nueva, ...L]); v.setPm(t.pm); v.setHoja(false); }} /> : null} />;
}
