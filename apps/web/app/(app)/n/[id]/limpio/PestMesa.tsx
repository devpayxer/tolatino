"use client";
/* 30 dic (MG) · Reservar mesa en la página nueva: cuántos, qué día, a qué hora y dónde; la barra del teléfono, «Tu mesa» en la computadora y tu reservación. Solo pinta: la disponibilidad,
   la retención y los plazos son los de useRsv (Reservar.tsx), sin cambiar nada. */
import "./menu.css";
import { Ic, type TrazoLc } from "@tolatino/ui/limpio-cliente";
import { verAviso } from "@/lib/ver-aviso";
import { diaL, type Rsv } from "../Reservar";
import { enFrase } from "./Comun";

const hora = (m: number) => { m = ((Math.round(m) % 1440) + 1440) % 1440; const h = Math.floor(m / 60), mm = m % 60; return `${h % 12 || 12}:${String(mm).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`; };
const coma = (x: string) => x.replace(/ · /g, ", ");
const DOW = (E2: (a: string, b: string) => string) => [E2("Dom", "Sun"), E2("Lun", "Mon"), E2("Mar", "Tue"), E2("Mié", "Wed"), E2("Jue", "Thu"), E2("Vie", "Fri"), E2("Sáb", "Sat")];
const ICO: Record<string, TrazoLc> = { dollar: "tarj", clock: "hora", calendar: "cal", restaurant: "menu" };

export function MesaMia({ v }: { v: Rsv }) {
  const m = v.mine;
  return m ? <button type="button" className="lcn-mia" onClick={m.onClick}><Ic n="cal" /><span><small>{v.E2("Tu reservación", "Your reservation")}, {enFrase(m.tag).toLowerCase()}</small><b>{coma(m.t)}</b><small>{coma(m.s)}</small></span><Ic n="sig" s={20} /></button> : null;
}

const Politicas = ({ v }: { v: Rsv }) => <ul className="lcm-pol">{v.pol.map(([ic, l]) => <li key={ic}><Ic n={ICO[ic] ?? "ok"} s={18} />{l}</li>)}</ul>;

export function PestMesa({ v, desk }: { v: Rsv; desk: boolean }) {
  const { r, E2, es } = v;
  const party = Array.from({ length: r.max + 1 }, (_, k) => k + 1);
  return (
    <div className="lcm-mesa" data-screen-label={desk ? "Ficha · reservaciones · desktop" : "Ficha · reservaciones"}>
      <MesaMia v={v} />
      {v.editando && (
        <div className="lcm-info" data-tono="v"><Ic n="cal" s={18} /><span>
          <b>{v.editConf ? (es ? `Cambiando tu reservación de ${diaL(v.editConf.at, v.editConf.dia, es).toLowerCase()}, ${hora(v.editConf.h)}` : `Changing your reservation for ${diaL(v.editConf.at, v.editConf.dia, es)}, ${hora(v.editConf.h)}`) : E2("Cambiando tu solicitud", "Changing your request")}</b>
          {v.editConf ? E2("Tu hora actual está marcada; elige la nueva. La actual sigue en pie hasta que confirmen el cambio.", "Pick the new time. The current one stands until they confirm the change.") : E2(`Tu hora actual está marcada; elige la nueva. ${r.negocio.nombre} todavía no ha respondido.`, `Pick the new time. ${r.negocio.nombre} hasn't replied yet.`)}
          <button type="button" className="lc-lnk" onClick={v.onEditCancel}>{E2("Cancelar cambio", "Cancel change")}</button></span></div>
      )}
      <h3>{v.p == null ? E2("¿Cuántos son?", "How many guests?") : E2("Cuántos son", "Guests")}</h3>
      {v.p == null ? <p className="lc-gris">{E2("Te mostramos solo los días y las horas con mesa para tu grupo.", "We only show the days and times with a table for your group.")}</p> : null}
      <div className="lcm-cuan" role="group" aria-label={E2("Personas", "Guests")}>{party.map((n) => <button key={n} type="button" aria-pressed={v.p != null && (n > r.max ? v.big : v.p === n)} onClick={() => v.setP(n)}>{n > r.max ? `${r.max + 1}+` : n}</button>)}</div>
      {v.big && (
        <div className="lcm-info"><Ic n="gente" s={18} /><span>
          <b>{E2(`Para ${r.max + 1} o más personas`, `For ${r.max + 1} or more guests`)}</b>
          {E2(`${r.negocio.nombre} atiende los grupos grandes como evento privado: menú, horario y depósito se acuerdan con ellos.`, `${r.negocio.nombre} handles large groups as a private event: menu, time and deposit are agreed with them.`)}
          {r.evp ? <><button type="button" className="lc-b1" onClick={v.onEvp}>{E2("Pedir evento privado", "Request private event")}</button><small>{E2("Nada se cobra hasta que aceptes su propuesta.", "Nothing is charged until you accept their proposal.")}</small></>
            : r.negocio.telefono ? <button type="button" className="lc-b2" onClick={() => { location.href = `tel:${r.negocio.telefono}`; }}><Ic n="tel" s={18} />{E2(`Llamar a ${r.negocio.nombre}`, `Call ${r.negocio.nombre}`)}</button> : null}
        </span></div>
      )}
      {v.p != null && !v.big && (
        <>
          <h3>{E2("Qué día", "Which day")}</h3>
          <div className="lcn-dias" role="radiogroup" aria-label={E2("Fecha", "Date")}>{r.dias.map((d) => { const dow = d.i ? DOW(E2)[d.dow]! : E2("Hoy", "Today"); return <button key={d.i} type="button" role="radio" aria-checked={v.i === d.i} aria-pressed={v.i === d.i} aria-label={`${dow.toUpperCase()} ${d.num}`} disabled={d.off} onClick={() => v.setI(d.i)}><small>{dow}</small><b>{d.num}</b></button>; })}</div>
        </>
      )}
      {r.areas.length > 1 && v.p != null && !v.big && (
        <>
          <h3>{E2("Dónde", "Where")}</h3>
          <div className="lcn-chips" data-envuelve="">{[{ k: "", l: E2("Cualquiera", "Any") }, ...r.areas.map((x) => ({ k: x.k, l: es ? x.l.es : x.l.en }))].map((x) => <button key={x.k || "any"} type="button" className="lcn-chip" aria-pressed={v.a === x.k} onClick={() => v.setA(x.k)}>{x.l}</button>)}</div>
        </>
      )}
      {v.error && <div role="alert" ref={verAviso} className="lcn-err">{v.error}</div>}
      {v.p != null && !v.big && v.hasSlots && v.grupos.map((g) => (
        <div key={g.k}>
          <h3>{enFrase(es ? g.t.es : g.t.en)}<small>{hora(g.f)} {E2("a", "to")} {hora(g.z)}</small></h3>
          <div className="lcn-hrs" role="radiogroup" aria-label={es ? g.t.es : g.t.en}>{g.sl.map((s) => <button key={s.h} type="button" role="radio" aria-checked={v.sel === s.h} aria-pressed={v.sel === s.h} aria-label={s.l} disabled={!s.free} onClick={() => v.setSel(s.h)}>{s.l}</button>)}</div>
        </div>
      ))}
      {v.p != null && !v.big && !v.cargando && !v.hasSlots && (
        <div className="lcm-info"><Ic n="cal" s={18} /><span>
          <b>{v.dia.off ? E2(`${r.negocio.nombre} cierra ese día.`, `${r.negocio.nombre} is closed that day.`) : E2(`No hay mesas para ${v.P(v.p)} ${v.i === 0 ? "hoy" : v.i === 1 ? "mañana" : `el ${diaL(v.dia.ymd, v.i, true).toLowerCase()}`}.`, `No tables for ${v.P(v.p)} ${v.i === 0 ? "today" : v.i === 1 ? "tomorrow" : `on ${diaL(v.dia.ymd, v.i, false)}`}.`)}</b>
          {v.siguientes.length > 0 ? <>{E2("Estos días sí tienen mesa:", "These days have tables:")}<span className="lcn-chips" data-envuelve="">{v.siguientes.map((k) => <button key={k} type="button" className="lcn-chip lcm-blanco" onClick={() => v.setI(k)}>{coma(diaL(r.dias[k]!.ymd, k, es, true))}</button>)}</span></> : null}
        </span></div>
      )}
      {v.p != null ? <p className="lcm-nota">{v.sub}</p> : null}
      {!desk && <Politicas v={v} />}
    </div>
  );
}

/* Computadora · la columna «Tu mesa». */
export function MesaLado({ v }: { v: Rsv }) {
  const { E2 } = v;
  const rows = [[E2("Fecha", "Date"), coma(diaL(v.dia.ymd, v.i, v.es, true))], [E2("Hora", "Time"), v.sel != null ? hora(v.sel) : "—"], [E2("Personas", "Guests"), v.p == null ? "—" : v.big ? `${v.r.max + 1}+` : String(v.p)], [E2("Área", "Area"), v.areaL(v.a)]];
  return (
    <div className="lcn-caja lcm-col" data-screen-label="Ficha · reservaciones · tu mesa">
      <h2>{E2("Tu mesa", "Your table")}</h2>
      <dl>{rows.map(([k, x]) => <div key={k}><dt>{k}</dt><dd>{x}</dd></div>)}</dl>
      <button type="button" className="lc-gde" disabled={v.sel == null || v.ocupado} onClick={v.continuar}>{v.barCta}</button>
      <p className="lcm-nota">{v.railNote}</p>
      <Politicas v={v} />
    </div>
  );
}

/* Teléfono · la barra de abajo. */
export const MesaBarra = ({ v }: { v: Rsv }) => (
  <div className="lcn-barra" data-screen-label="Ficha · barra de pedido" data-rsv-barra="">
    <span><b>{coma(v.barLabel)}</b><small>{enFrase(v.barSub)}</small></span>
    <button type="button" className="lc-b1" disabled={v.sel == null || v.ocupado} onClick={v.continuar}>{v.barCta}</button>
  </div>
);
