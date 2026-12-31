"use client";
/* C1 · Cómo trabajas: las preguntas de la categoría (y, en Auto, las de su especialidad). Qué se pregunta y qué se guarda lo deciden ../PasosBC.tsx y ../PasosAuto.tsx. */
import { Ic } from "@tolatino/ui/limpio-cliente";
import { enFrase } from "@tolatino/ui/limpio-frase";
import { CampoDineroLf } from "@tolatino/ui/limpio-formas";
import { Interruptor } from "@tolatino/ui/limpio-mas";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { MARCAS_TALLER, TIPOS_VEH, espEtiqueta } from "@/lib/catalogo-auto-comun";
import { GARANTIAS, PREG_ESP, ZONAS } from "@/lib/onb/alta-auto-comun";

import type { CtxAuto } from "../PasosAuto";
import type { CtxC1 } from "../PasosBC";

/* El rótulo en frase: mayúscula en la primera letra (no en el «¿») y en el nombre de la ciudad. */
const frase = (t: string) => enFrase(t).replace(/\p{L}/u, (l) => l.toUpperCase()).replace(/\b(hazleton|allentown|scranton|reading|wilkes-barre)\b/g, (c) => c.replace(/(^|-)\p{L}/gu, (l) => l.toUpperCase()));

/* eslint-disable @typescript-eslint/no-explicit-any */
export function Paso2({ d, es, preguntas, o, pend, enlace, rento, setOwn, elegirOpcion, marcar, rentar }: CtxC1) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  return (
    <div data-screen-label="ONB-NEG-C1 · lo propio de tu categoría" className="lc-p8pregs">
      {preguntas.map((q: any) => {
        const v = o[q.k], t = q.t ? frase(E2(q.t[0], q.t[1])) : "", sx = q.s ? E2(q.s[0], q.s[1]) : "", arr = Array.isArray(v) ? (v as string[]) : [];
        const w = q.warn ? q.warn(o) : null;
        return (
          <div key={q.k} data-q={q.k} data-falta={pend.includes(q.k) ? "" : undefined} className="lc-p8preg">
            {(q.type === "chips" || q.type === "one" || q.type === "opt") && t ? (
              <h2>{t}</h2>) : null}
            {q.type === "opt" ? (
              <div className="lc-p8opt">
                {q.opts.map((x: any) => { const si = v === x.v; return (
                  <button key={x.v} type="button" aria-pressed={si} onClick={() => elegirOpcion(q, x.v)}>
                    <b>{E2(x.t[0], x.t[1])}</b>{si ? <Ic n="ok" s={20} /> : null}
                  </button>); })}
              </div>) : null}
            {q.type === "chips" || q.type === "one" ? (
              <div className="lc-p8opps">
                {q.opts.map((x: any) => { const si = q.type === "one" ? v === x.v : arr.includes(x.v); return <button key={x.v} type="button" className={`lc-opp${si ? " lc-si" : ""}`} aria-pressed={si} onClick={() => marcar(q, x.v)}>{E2(x.l[0], x.l[1])}</button>; })}
              </div>) : null}
            {q.type === "money" ? (
              <><h2>{t}</h2>{sx ? <p className="lc-gris">{sx}</p> : null}
                <CampoDineroLf k={t} val={v == null ? "" : String(v)} leido={null} onChange={(x) => { const n = x.replace(/[^\d]/g, "").slice(0, 7); setOwn(q.k, n === "" ? null : Math.min(q.max || 99, Number(n))); }} /></>) : null}
            {q.type === "num" ? (<>
              <h2>{t}</h2>{sx ? <p className="lc-gris">{sx}</p> : null}
              <div className="lc-p8opps">{[1, 2, 3, 4, 5, 6].filter((n) => n >= (q.min || 0) && n <= (q.max || 99)).map((n) => { const si = n < 6 ? v === n : Number(v) >= 6; return <button key={n} type="button" className={`lc-opp${si ? " lc-si" : ""}`} aria-pressed={si} onClick={() => setOwn(q.k, n)}>{n < 6 ? n : E2("6 o más", "6 or more")}</button>; })}</div>
              {Number(v) >= 6 ? <div className="lc-p8opps">{Array.from({ length: (q.max || 99) - 5 }, (_, i) => i + 6).slice(0, 20).map((n) => <button key={n} type="button" className={`lc-opp${v === n ? " lc-si" : ""}`} aria-pressed={v === n} onClick={() => setOwn(q.k, n)}>{n}</button>)}</div> : null}
            </>) : null}
            {q.type === "yn" ? <Interruptor t={t} d={sx || undefined} si={!!v} al={() => setOwn(q.k, !v)} /> : null}
            {w ? <p className="lc-p8avi"><Ic n="ale" s={20} />{E2(w[0], w[1])}</p> : null}
          </div>);
      })}
      {enlace && d.cat !== "NEG-BELL" ? (
        <button type="button" className="lc-p8rento" data-si={rento ? "" : undefined} onClick={rentar}>
          <span><b>{rento ? E2("Rentas silla en otro negocio", "You rent a chair elsewhere") : E2(enlace.t[0], enlace.t[1])}</b><small>{rento ? E2("En el paso 4 escoges el local", "You choose the shop in step 4") : E2(enlace.s[0], enlace.s[1])}</small></span>
          <em>{rento ? E2("Deshacer", "Undo") : E2("Es mi caso", "That's me")}</em>
        </button>) : null}
    </div>);
}

export function Paso2Auto({ es, P, e, t, todas, verTodas, zona, garantia, setEsp, setTool }: CtxAuto) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const opp = (k: string, si: boolean, al: () => void, l: string) => <button key={k} type="button" className={`lc-opp${si ? " lc-si" : ""}`} aria-pressed={si} onClick={al}>{l}</button>;
  const lista = (k: string, opts: [string, string][]) => { const arr = Array.isArray(e[k]) ? (e[k] as string[]) : []; return (
    <div key={k} className="lc-p8preg">
      <h2>{k === "marcas" ? E2("¿Qué marcas atiendes?", "Which makes do you work on?") : espEtiqueta(k, !es)}</h2>{k === "marcas" ? <p className="lc-gris">{E2("Si no marcas ninguna, son todas.", "If you check none, it means all.")}</p> : null}
      <div className="lc-p8opps">{opts.map(([v, l]) => opp(v, arr.includes(v), () => setEsp(k, arr.includes(v) ? arr.filter((y) => y !== v) : arr.concat([v])), l))}</div>
    </div>); };
  const si = (k: string, on: boolean, set: (v: boolean) => void, sub?: string) => (
    <button key={k} type="button" className="lc-fsw" role="checkbox" aria-checked={on} onClick={() => set(!on)}><span>{k === "h24" ? E2("Urgencias 24 horas", "24-hour emergencies") : espEtiqueta(k, !es)}{sub ? <small>{sub}</small> : null}</span><i className={`lc-sw${on ? " lc-si" : ""}`} /></button>);
  return (
    <div data-screen-label="ONB-NEG-C1 · datos de tu especialidad" className="lc-p8pregs">
      {P.has("tipos_veh") ? lista("tipos_veh", Object.entries(TIPOS_VEH).map(([k, v]) => [k, es ? v.es : v.en])) : null}
      {P.has("marcas") ? (
        <div className="lc-p8preg">{lista("marcas", todas ? MARCAS_TALLER : MARCAS_TALLER.slice(0, 12))}
          {!todas ? <button type="button" className="lc-lnk" onClick={verTodas}>{E2(`Ver las ${MARCAS_TALLER.length} marcas`, `See all ${MARCAS_TALLER.length} makes`)}</button> : null}
        </div>) : null}
      {P.has("garantia") ? (
        <div className="lc-p8preg">
          <h2>{E2("Garantía de tus arreglos", "Warranty on your repairs")}</h2>
          <div className="lc-p8opps">{GARANTIAS.map(([m, mi]) => opp(String(m), garantia === m, () => setTool({ warr: [m, mi] }), E2(`${m} meses, ${mi.toLocaleString("en-US")} mi`, `${m} months, ${mi.toLocaleString("en-US")} mi`)))}</div>
        </div>) : null}
      {zona ? (
        <div className="lc-p8preg">
          <h2>{E2("¿Hasta dónde vas?", "How far do you go?")}</h2>
          <div className="lc-p8opps">{ZONAS.map((z) => opp(String(z), t.zone === z, () => setTool({ zone: z }), `${z} mi`))}</div>
        </div>) : null}
      <div>
        {P.has("h24") ? si("h24", t.h24 === true, (v) => setTool({ h24: v }), E2("Sales en «Abierto ahora» a cualquier hora.", "You show as “Open now” at any hour.")) : null}
        {PREG_ESP.filter((k) => k !== "marcas" && k !== "tipos_veh" && P.has(k)).map((k) => si(k, e[k] === true, (v) => setEsp(k, v)))}
      </div>
    </div>);
}
