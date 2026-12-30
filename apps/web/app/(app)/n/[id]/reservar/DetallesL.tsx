"use client";
/* 30 dic (MG) · La solicitud de mesa con el diseño nuevo: la mesa que te guardan con su reloj, a nombre de quién, qué necesitan y lo que pasa si no llegas. Como OpenTable y Resy. Todo sale de useDetalles. */
import { AvisoLf, CampoLf, FilaLf, OpcionLf, PildoraLf, type TrazoLf } from "@tolatino/ui/limpio-formas";
import { usd as dinero } from "@/lib/dinero-comun";
import { MetodoPago, tarjetaL } from "../../../pago/MetodoPago";
import { TarjetasLimpias } from "../../../pago/limpio/Tarjetas";
import { diaL } from "../Reservar";
import { Flujo, NotasL, QueEs, Tramo } from "../limpio/Flujo";
import { hora, NEED, OCC, tel, useDetalles, type PropsDetalles } from "./Detalles";

const IC: Record<string, TrazoLf> = { dollar: "tarj", clock: "hora", calendar: "cal", restaurant: "gente", info: "ayu" };
export function DetallesL(p: PropsDetalles) {
  const v = useDetalles(p), { h, es, E2, gar, mia, exp, left, ed, edConf, nombre } = v;
  const otra = <button type="button" className="lc-b2" onClick={v.volver}>{E2("Elegir la hora otra vez", "Pick the time again")}</button>;
  const ret = !exp ? <div className="lcf-reloj"><span><b>{E2("Te guardamos esta mesa", "We're holding this table")}</b><small>{E2("Completa tu solicitud antes de que se libere.", "Complete your request before it is released.")}</small></span><strong aria-live="off">{Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}</strong></div>
    : <AvisoLf t={E2("Se liberó la mesa", "The table was released")} d={E2(`Pasaron ${h.min} minutos. Elige la hora otra vez: puede que siga libre.`, `${h.min} minutes passed. Pick the time again: it may still be free.`)}>{otra}</AvisoLf>;
  const editando = ed ? <AvisoLf t={edConf ? E2("Tu reservación actual sigue en pie", "Your current reservation stands") : E2("Actualizas tu solicitud", "You update your request")} d={edConf ? E2(`Si ${nombre} no puede hacer el cambio, se queda como está.`, `If ${nombre} can't make the change, it stays as it is.`) : E2(`${nombre} todavía no ha respondido: verá la nueva hora.`, `${nombre} hasn't replied yet: they will see the new time.`)} /> : null;
  const mesa = <QueEs foto={h.negocio.foto} t={`${diaL(h.ymd, h.dia, es, true)}, ${hora(h.h)}`} d={`${v.P(h.p)}, ${v.areaL}`} cambiar={v.volver} cambiarL={E2("Cambiar", "Change")} ic="cal" />;
  const quien = <Tramo t={E2("A nombre de", "Name")}><FilaLf i="yo" t={h.quien} d={tel(h.telefono)} /><OpcionLf tipo="checkbox" caja on={v.other} onCambio={() => v.setOther(!v.other)} t={E2("La reservación es para otra persona", "The reservation is for someone else")} />
    {v.other ? <CampoLf l={E2("Nombre de quien llega", "Name of the person arriving")} value={v.otherName} onChange={(e) => v.setOtherName(e.target.value.slice(0, 60))} /> : null}</Tramo>;
  const pils = (t: string, l: [string, string][], on: (x: string) => boolean, set: (x: string) => void) => <Tramo t={t}><div className="lf-pils" role="group" aria-label={t}>{l.map(([k, x]) => <PildoraLf key={k} on={on(k)} onClick={() => set(k)}>{x}</PildoraLf>)}</div></Tramo>;
  const det = <>{pils(E2("Ocasión, si quieres", "Occasion, if you want"), OCC(E2), (x) => v.occ === x, (x) => v.setOcc(v.occ === x ? "" : x))}{pils(E2("¿Necesitan algo?", "Anything you need?"), NEED(E2), (x) => v.needs.includes(x), (x) => v.setNeeds(v.needs.includes(x) ? v.needs.filter((y) => y !== x) : [...v.needs, x]))}
    <CampoLf area l={E2("Nota para el restaurante", "Note for the restaurant")} value={v.note} onChange={(e) => v.setNote(e.target.value.slice(0, 200))} ayuda={`${v.note.length}/200`} placeholder={v.needs.includes("alergia") ? E2("Cuéntales las alergias: ej. mariscos, maní…", "Tell them the allergies: e.g. shellfish, peanuts…") : E2("Ej.: vamos con una persona mayor, preferimos cerca de la entrada", "E.g. coming with an older person, we prefer near the entrance")} />
    <OpcionLf tipo="checkbox" caja on={v.sms} onCambio={() => v.setSms(!v.sms)} t={E2("Avísame por SMS cuando confirmen y el día de la reservación", "Text me when they confirm and on the day")} /></>;
  const garantia = gar ? <Tramo t={E2("Tarjeta en garantía", "Card as a guarantee")} data-screen-label="Reserva · garantía"><FilaLf i={mia ? "tarj" : "mas"} t={mia ? tarjetaL(mia) : E2("Sin tarjeta elegida", "No card chosen")} d={E2(`Hoy $0, garantía ${dinero(gar.monto)}`, `Today $0, guarantee ${dinero(gar.monto)}`)} der={<button type="button" className="lc-b2" onClick={() => v.setHoja(true)}>{mia ? E2("Cambiar", "Change") : E2("Elegir", "Choose")}</button>} /><p className="lf-leg">{es ? gar.t.es : gar.t.en}</p></Tramo> : null;
  const pol = <NotasL titulo={E2("Antes de enviar", "Before you send")} l={v.pol.map(([k, t]) => [IC[k] ?? "ayu", t])} />;
  return <Flujo es={es} pantalla="APP-NEG-RESERVA" etiqueta="APP-NEG-RESERVA" barraEtiqueta="Reserva · barra" titulo={v.title} sub={`${nombre}, ${v.P(h.p)}`} volver={v.volver}
    pasos={[{ t: v.title, c: <>{ret}{editando}{mesa}{quien}{det}{garantia}{pol}</> }]} izq={<>{editando}{mesa}{quien}{det}</>} lado={<>{ret}{garantia}{pol}</>}
    error={v.error ? <>{v.error} {otra}</> : null} barra={{ cta: v.cta, al: () => void v.enviar(), off: exp || v.enviando, nota: v.notaFrase }}
    capas={v.hoja && gar && v.pago ? <MetodoPago Vista={TarjetasLimpias} es={es} tarjetas={v.tarjetas} sel={v.pm} declinada={null} modo={v.pago.modo} pk={v.pago.pk} guardarSiempre nota={E2(`Hoy no se cobra nada. Es la garantía de tu mesa: ${dinero(gar.monto)}, solo si no llegas o cancelas tarde.`, `Nothing is charged today. It is the guarantee for your table: ${dinero(gar.monto)}, only if you do not show up or cancel late.`)}
      onClose={() => v.setHoja(false)} onUsar={(t, nueva) => { if (nueva && !v.tarjetas.some((x) => x.pm === nueva.pm)) v.setTarjetas((L) => [nueva, ...L]); v.setPm(t.pm); v.setHoja(false); }} /> : null} />;
}
