"use client";
/* 30 dic (MG) · Reservar mesa en la página nueva: cuántos, qué día, a qué hora, dónde y el botón; «Tu mesa» en la computadora y tu reservación. Solo pinta: la disponibilidad,
   la retención y los plazos son los de useRsv (Reservar.tsx), sin cambiar nada. */
import { useTit } from "@/lib/sigla-hora";
import "./menu.css";
import { Ic, type TrazoLc } from "@tolatino/ui/limpio-cliente";
import { useEffect, useRef } from "react";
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

/* Lo que dice el botón, el mismo en la página y en «Tu mesa». */
const reservarL = ({ sel, p, editando, E2 }: Rsv) => sel == null ? E2("Escoge una hora", "Pick a time") : editando ? E2(`Cambiar a ${hora(sel)}`, `Change to ${hora(sel)}`) : E2(`Reservar para ${p}, ${hora(sel)}`, `Reserve for ${p}, ${hora(sel)}`);

export function PestMesa({ v, desk }: { v: Rsv; desk: boolean }) {
  const tit = useTit(); // OA · la sigla en el título del selector
  const { r, E2, es } = v;
  /* Entra con 2 personas y el primer día con mesa, hasta que la persona escoja (un cambio o un enlace con su grupo, su día y su hora se respetan). */
  const dos = Math.min(2, r.max), p = v.p ?? dos, carga = v.p == null || v.cargando;
  const toco = useRef(v.p != null || v.editando);
  useEffect(() => { if (v.p == null) v.setP(dos); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const otro = !toco.current && !carga && !v.big && !v.hasSlots && v.siguientes.length ? v.siguientes[0]! : null;
  useEffect(() => { if (otro != null) { toco.current = true; v.setI(otro); } }, [otro]); // eslint-disable-line react-hooks/exhaustive-deps
  const libres = v.grupos.flatMap((g) => g.sl).filter((s) => s.free), gar = r.gar && p >= r.gar.desde;
  const party = Array.from({ length: r.max + 1 }, (_, k) => k + 1);
  return (
    <div className="lcm-mesa" data-screen-label={desk ? "Ficha · reservaciones · desktop" : "Ficha · reservaciones"}>
      <MesaMia v={v} />
      {v.editando && (
        <div className="lcm-info" data-tono="v"><Ic n="cal" s={18} /><span>
          <b>{v.editConf ? (es ? `Cambiando tu reservación de ${diaL(v.editConf.at, v.editConf.dia, es).toLowerCase()}, ${hora(v.editConf.h)}` : `Changing your reservation for ${diaL(v.editConf.at, v.editConf.dia, es)}, ${hora(v.editConf.h)}`) : v.editSabe ? E2("Cambiando tu solicitud", "Changing your request") : E2("Cambiando tu reservación", "Changing your reservation")}</b>
          {v.editConf ? E2("Tu hora actual está marcada; escoge la nueva. La actual sigue en pie hasta que confirmen el cambio.", "Pick the new time. The current one stands until they confirm the change.") : !v.editSabe ? E2("Escoge la nueva hora.", "Pick the new time.") : E2(`Tu hora actual está marcada; escoge la nueva. ${r.negocio.nombre} todavía no ha respondido.`, `Pick the new time. ${r.negocio.nombre} hasn't replied yet.`)}
          <button type="button" className="lc-lnk" onClick={v.onEditCancel}>{E2("Cancelar cambio", "Cancel change")}</button></span></div>
      )}
      <h3>{E2("¿Cuántos son?", "How many guests?")}</h3>
      <div className="lcm-cuan" role="group" aria-label={E2("Personas", "Guests")}>{party.map((n) => <button key={n} type="button" aria-pressed={n > r.max ? v.big : p === n} onClick={() => v.setP(n)}>{n > r.max ? `${r.max + 1}+` : n}</button>)}</div>
      {v.big && (
        <div className="lcm-info"><Ic n="gente" s={18} /><span>
          <b>{E2(`Para ${r.max + 1} o más personas`, `For ${r.max + 1} or more guests`)}</b>
          {E2(`${r.negocio.nombre} atiende los grupos grandes como evento privado: menú, horario y depósito se acuerdan con ellos.`, `${r.negocio.nombre} handles large groups as a private event: menu, time and deposit are agreed with them.`)}
          {r.evp ? <><button type="button" className="lc-b1" onClick={v.onEvp}>{E2("Pedir evento privado", "Request private event")}</button><small>{E2("Nada se cobra hasta que aceptes su propuesta.", "Nothing is charged until you accept their proposal.")}</small></>
            : r.negocio.telefono ? <button type="button" className="lc-b2" onClick={() => { location.href = `tel:${r.negocio.telefono}`; }}><Ic n="tel" s={18} />{E2(`Llamar a ${r.negocio.nombre}`, `Call ${r.negocio.nombre}`)}</button> : null}
        </span></div>
      )}
      {!v.big && (
        <>
          <h3>{E2("Qué día", "Which day")}</h3>
          <div className="lcn-dias" role="radiogroup" aria-label={E2("Fecha", "Date")}>{r.dias.map((d) => { const dow = d.i ? DOW(E2)[d.dow]! : E2("Hoy", "Today"); return <button key={d.i} type="button" role="radio" aria-checked={v.i === d.i} aria-pressed={v.i === d.i} aria-label={`${dow.toUpperCase()} ${d.num}`} disabled={d.off} onClick={() => { toco.current = true; v.setI(d.i); }}><small>{dow}</small><b>{d.num}</b></button>; })}</div>
        </>
      )}
      {!v.big && v.hasSlots ? (
        <>
          <h3>{tit(E2("A qué hora", "What time"))}</h3>
          <div className="lcn-hrs" role="radiogroup" aria-label={E2("Hora", "Time")}>{libres.map((s) => <button key={s.h} type="button" role="radio" aria-checked={v.sel === s.h} aria-pressed={v.sel === s.h} onClick={() => v.setSel(s.h)}>{s.l}</button>)}</div>
        </>
      ) : carga && !v.big ? <><h3>{tit(E2("A qué hora", "What time"))}</h3><p className="lc-gris" role="status">{E2("Buscando horas con mesa…", "Looking for open tables…")}</p></> : null}
      {!v.big && !carga && !v.hasSlots && (
        <div className="lcm-info"><Ic n="cal" s={18} /><span>
          <b>{v.dia.off ? E2(`${r.negocio.nombre} cierra ese día.`, `${r.negocio.nombre} is closed that day.`) : E2(`No hay mesas para ${v.P(p)} ${v.i === 0 ? "hoy" : v.i === 1 ? "mañana" : `el ${diaL(v.dia.ymd, v.i, true).toLowerCase()}`}.`, `No tables for ${v.P(p)} ${v.i === 0 ? "today" : v.i === 1 ? "tomorrow" : `on ${diaL(v.dia.ymd, v.i, false)}`}.`)}</b>
          {v.siguientes.length > 0 ? <>{E2("Estos días sí tienen mesa:", "These days have tables:")}<span className="lcn-chips" data-envuelve="">{v.siguientes.map((k) => <button key={k} type="button" className="lcn-chip lcm-blanco" onClick={() => v.setI(k)}>{coma(diaL(r.dias[k]!.ymd, k, es, true))}</button>)}</span></> : null}
        </span></div>
      )}
      {r.areas.length > 1 && !v.big && (
        <>
          <h3>{E2("Dónde", "Where")}</h3>
          <div className="lcn-chips" data-envuelve="">{[{ k: "", l: E2("Cualquiera", "Any") }, ...r.areas.map((x) => ({ k: x.k, l: es ? x.l.es : x.l.en }))].map((x) => <button key={x.k || "any"} type="button" className="lcn-chip" aria-pressed={v.a === x.k} onClick={() => { const h = v.sel; v.setA(x.k); v.setSel(h); /* la hora se queda si en esa área también hay mesa */ }}>{x.l}</button>)}</div>
        </>
      )}
      {v.error && <div role="alert" ref={verAviso} className="lcn-err">{v.error}</div>}
      {v.big ? null : <>
        <button type="button" className="lc-gde" disabled={v.sel == null || v.ocupado} onClick={v.continuar}>{reservarL(v)}</button>
        <p className="lc-gris lcm-queda">{r.auto ? E2("Queda confirmada al instante.", "Confirmed instantly.") : v.railNote} {gar ? v.pol[0][1] : E2("Sin depósito.", "No deposit.")}</p>
      </>}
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
      <button type="button" className="lc-gde" disabled={v.sel == null || v.ocupado} onClick={v.continuar}>{reservarL(v)}</button>
      <p className="lcm-nota">{v.railNote}</p>
      <Politicas v={v} />
    </div>
  );
}

/* El botón de reservar va dentro de la página: en esta pestaña no hay barra de abajo. */
