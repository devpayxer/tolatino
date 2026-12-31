"use client";
/* E1 · Dónde atiendes y cuándo abres. Qué se pregunta, qué falta y qué se guarda lo decide ../PasosDE.tsx. */
import { fotoFondo } from "@tolatino/ui";
import { Ic } from "@tolatino/ui/limpio-cliente";
import { enFrase } from "@tolatino/ui/limpio-frase";
import { Interruptor } from "@tolatino/ui/limpio-mas";
import { useState } from "react";
import { DireccionCampo } from "@/app/_dir/DireccionCampo";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { cocinaCasa, DAYS, fmt, Fl } from "../logica";
import type { CtxE1 } from "../PasosDE";

const medias = (de: number, a: number) => Array.from({ length: Math.round((a - de) * 2) + 1 }, (_, i) => de + i / 2);
const Aviso = ({ k, children }: { k: string; children: string }) => <p data-nota={k} role="status" className="lc-p8avi"><Ic n="ale" s={20} />{children}</p>;

export function Paso4(c: CtxE1) {
  const { d, up, es, ciudad, irA, op, ops, sum, rento, sp, hostQ, setHostQ, hosts, hasAddr, conBase, entrega, days, setDay, hasZone, zone } = c;
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const [cada, setCada] = useState(false);
  const abiertos = days.filter((x) => x.on), x0 = abiertos[0], igualA = abiertos.every((y) => y.a === x0?.a), igualB = abiertos.every((y) => y.b === x0?.b);
  const hora = (t: string, val: number | null, lista: number[], al: (n: number) => void, etiqueta: string) => (
    <label><b>{t}</b><select value={val ?? ""} aria-label={etiqueta} onChange={(e) => al(Number(e.target.value))}>
      {val === null ? <option value="" disabled>{E2("Varios", "Mixed")}</option> : null}{lista.map((n) => <option key={n} value={n}>{fmt(n)}</option>)}
    </select></label>);
  const opcion = (k: string, si: boolean, t: string, s: string, al: () => void) => (
    <button key={k} type="button" aria-pressed={si} onClick={al}><span><b>{t}</b>{s ? <small>{s}</small> : null}</span>{si ? <Ic n="ok" s={20} /> : null}</button>);
  const nota = (t: string, k?: string) => <p className="lc-p8nota" data-punto-base={k}><Ic n="cand" s={18} />{t}</p>;
  return (
    <div data-screen-label="ONB-NEG-E1 · dónde y cuándo" className="lc-p8e1">
      {ops || sum ? <h2>{E2("¿Dónde atiendes?", "Where do you work?")}</h2> : null}
      {ops ? <div className="lc-p8opt">{ops.map((x) => opcion(x.v, x.v === op, E2(x.t[0]!, x.t[1]!), E2(x.s[0]!, x.s[1]!), () => up({ op: x.v, join: x.v === "rento" ? d.join : null })))}</div> : null}
      {sum ? <div className="lc-p8elc"><span><b>{sum.t}</b>{sum.s ? <small>{sum.s}</small> : null}</span><button type="button" className="lc-b2" onClick={() => irA("C1")}>{E2("Cambiar", "Change")}</button></div> : null}
      {rento ? (<>
        <h2>{E2(`¿En qué negocio rentas tu ${sp.toLowerCase()}?`, `Where do you rent your ${sp.toLowerCase()}?`)}</h2>
        {d.join || d.joinName ? (
          <div className="lc-p8elc"><span><b>{d.joinName}</b><small>{(d.addr ? d.addr + ". " : "") + E2("Te avisa cuando te acepte.", "They confirm you.")}</small></span><button type="button" className="lc-b2" onClick={() => up({ join: null, joinName: "", addr: "" })}>{E2("Cambiar", "Change")}</button></div>
        ) : (<>
          <div className="lc-p8bus"><Ic n="lupa" s={20} /><input value={hostQ} onChange={(e) => setHostQ(e.target.value.slice(0, 40))} placeholder={E2("Busca el negocio", "Search the business")} aria-label={E2("Busca el negocio", "Search the business")} /></div>
          <div>{hosts.map((h) => (
            <button key={h.id} type="button" className="lc-p8fila" onClick={() => up({ join: h.id, joinName: h.name, addr: h.addr || d.addr })}>
              <span className="lc-p8ci" style={h.foto ? { background: `${fotoFondo(h.foto, 46)} center/cover` } : undefined} /><span><b>{h.name}</b><small>{h.addr || ciudad}</small></span><em className="lc-b2">{E2("Este", "This one")}</em>
            </button>))}</div>
          {hostQ.trim().length >= 3 && !hosts.length ? <button type="button" className="lc-lnk lc-p8largo" onClick={() => up({ join: null, joinName: hostQ.trim() })}>{E2(`No está en To’Latino: usar «${hostQ.trim()}»`, `Not on To’Latino: use “${hostQ.trim()}”`)}</button> : null}
        </>)}
      </>) : null}
      {hasAddr ? (<>
        {op === "truck" ? (
          <label className="lc-p8campo"><b>{E2("¿Dónde te pones?", "Where do you park?")}</b><input value={d.addr || ""} onChange={(e) => up({ addr: e.target.value.slice(0, 60) })} placeholder={E2("Ej.: Wyoming St y E Broad St", "E.g. Wyoming St & E Broad St")} autoComplete="street-address" aria-label={E2("Dirección", "Address")} /><small className="lc-gris">{ciudad}</small></label>
        ) : (
          <div className="lc-p8dir">
            <DireccionCampo es={es} ph="312 N Wyoming St"
              etiqueta={conBase ? E2("Tu punto base, no se publica", "Your home base, not published") : op === "home" ? E2("Tu dirección, no sale en tu página", "Your address, not shown on your page") : rento ? E2("Dirección de ese negocio", "That business’s address") : E2("Tu dirección", "Your address")}
              v={{ calle: d.addr || "", zip: d.zip ?? "", lugar: d.dirLugar ?? null, estado: d.dirEstado ?? null, origen: d.dirOrigen ?? null, pin: d.pin ?? null, calidad: null }}
              onV={(x) => up({ addr: x.calle.slice(0, 120), zip: x.zip, dirOrigen: x.origen, pin: x.pin, dirLugar: x.lugar, dirEstado: x.estado })} />
          </div>)}
        {c.sinPunto(Aviso)}
        {op === "truck" && entrega ? <Aviso k="truck-entrega">{E2("El delivery propio queda apagado por ahora: medimos hasta dónde entregas desde una dirección, y tu camión todavía no tiene una. Publicas con lo demás; guárdala en tu panel y ahí enciendes la entrega.", "Your own delivery stays off for now: we measure how far you deliver from an address, and your truck does not have one yet. You publish with everything else; save it in your dashboard and turn delivery on there.")}</Aviso> : null}
        {op === "local" || op === "ambos" ? <label className="lc-p8campo"><b>{E2("Referencia", "Landmark")} <span className="lc-gris">{E2("si quieres", "optional")}</span></b><input value={d.ref || ""} onChange={(e) => up({ ref: e.target.value.slice(0, 50) })} placeholder={E2("Frente al parque, segundo piso", "Across from the park, 2nd floor")} aria-label={E2("Referencia", "Landmark")} /></label> : null}
        {conBase ? nota(d.cat === "NEG-HOGAR" ? E2("Desde aquí medimos hasta dónde vas y qué trabajos te quedan cerca. En tu página sale solo la zona, nunca tu casa.", "We measure how far you go and which jobs are near you from here. Your page shows only the area, never your home.") : E2("Desde aquí medimos hasta dónde vas y quién está más cerca de un carro varado. En tu página sale solo la zona, nunca tu casa.", "We measure how far you go and who is closest to a stranded car from here. Your page shows only the area, never your home."), "") : null}
        {op === "home" ? nota(E2("En tu página no sale tu calle; en el mapa, una zona aproximada.", "Your page does not show your street; the map shows an approximate area.")) : null}
      </>) : null}
      {cocinaCasa(d) ? (
        <button type="button" className="lc-p8ley" aria-pressed={d.leyes === true} data-leyes-comida="" onClick={() => up({ leyes: d.leyes !== true })}>
          <i>{d.leyes === true ? <Ic n="ok" s={17} /> : null}</i>
          <span><b>{E2("Cumplo las leyes de comida de mi estado", "I comply with my state’s food laws")}</b><small>{E2("Cocinas en casa: para vender comida por la app y para que DoorDash la lleve, tu cocina tiene que cumplir lo que tu estado pide.", "You cook at home: to sell food in the app and for DoorDash to deliver it, your kitchen has to meet what your state requires.")}</small></span>
        </button>) : null}
      {hasZone ? (<>
        <h2>{E2("¿Hasta dónde vas?", "How far do you go?")}</h2>
        <div className="lc-p8opps">{c.zonas.map((z) => <button key={z} type="button" className={`lc-opp${zone === z ? " lc-si" : ""}`} aria-pressed={zone === z} onClick={() => up({ zone: z })}>{z} mi</button>)}</div>
        {Fl.TOWNS[zone] ? <p className="lc-gris lc-p8pie">{E2(Fl.TOWNS[zone]![0], Fl.TOWNS[zone]![1])}.</p> : null}
      </>) : null}
      <h2>{E2("¿Cuándo abres?", "When are you open?")}</h2>
      <p className="lc-p8hoy" data-si={c.abierto ? "" : undefined}>{enFrase(c.hoy.replace(/ · /g, ", ")).replace(/^\p{Ll}/u, (l) => l.toUpperCase())}</p>
      <div className="lc-p8opps">{c.plantillas.map(([k, l]) => <button key={k} type="button" className={`lc-opp${d.tpl === k ? " lc-si" : ""}`} aria-pressed={d.tpl === k} onClick={() => c.usar(k)}>{l}</button>)}</div>
      <div className="lc-p8dias">{days.map((x, i) => <button key={i} type="button" role="switch" aria-checked={x.on} aria-label={es ? DAYS[i]![2] : DAYS[i]![3]} onClick={() => setDay(i, { on: !x.on })}>{(es ? DAYS[i]![2] : DAYS[i]![3]).slice(0, 3)}</button>)}</div>
      {x0 ? (<>
        <div className="lc-p8hor">
          {hora(E2("Abre", "Opens"), igualA ? x0.a : null, medias(0, 23.5), (a) => c.ponHoras({ a }), E2("Abre", "Opens"))}
          {hora(E2("Cierra", "Closes"), igualB ? x0.b : null, medias(Math.min(...abiertos.map((y) => y.a)) + 1, 30), (b) => c.ponHoras({ b }), E2("Cierra", "Closes"))}
        </div>
        {!igualA || !igualB ? <p className="lc-gris lc-p8pie">{E2("Hay días con otro horario.", "Some days have different hours.")}</p> : null}
        <Interruptor t={E2("Un horario distinto por día", "Different hours per day")} si={cada} al={() => setCada(!cada)} />
        {cada ? days.map((x, i) => (x.on ? (
          <div key={i} className="lc-p8dia">
            <div className="lc-p8cta"><b>{es ? DAYS[i]![2] : DAYS[i]![3]}</b><button type="button" className="lc-lnk" onClick={() => c.igual(x)}>{E2("Igual los días abiertos", "Same for open days")}</button></div>
            <div className="lc-p8hor">
              {hora(E2("Abre", "Opens"), x.a, medias(0, x.b - 1), (a) => setDay(i, { a }), `${es ? DAYS[i]![2] : DAYS[i]![3]}, ${E2("abre", "opens")}`)}
              {hora(E2("Cierra", "Closes"), x.b, medias(x.a + 1, Math.min(x.a + 20, 30)), (b) => setDay(i, { b }), `${es ? DAYS[i]![2] : DAYS[i]![3]}, ${E2("cierra", "closes")}`)}
            </div>
          </div>) : null)) : null}
      </>) : null}
    </div>);
}
