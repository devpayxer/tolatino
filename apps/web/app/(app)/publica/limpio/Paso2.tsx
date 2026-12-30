"use client";
/* C1 · Cómo trabajas: las preguntas de la categoría (y, en Auto, las de su especialidad). Qué se pregunta y qué se guarda lo deciden ../PasosBC.tsx y ../PasosAuto.tsx. */
import { Ic } from "@tolatino/ui/limpio-cliente";
import { enFrase } from "@tolatino/ui/limpio-frase";
import { Interruptor } from "@tolatino/ui/limpio-mas";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { MARCAS_TALLER, TIPOS_VEH, espEtiqueta } from "@/lib/catalogo-auto-comun";
import { GARANTIAS, PREG_ESP, ZONAS } from "@/lib/onb/alta-auto-comun";
import { Fl, money, ZERO } from "../logica";
import type { CtxAuto } from "../PasosAuto";
import type { CtxC1 } from "../PasosBC";

/* El rótulo en frase: mayúscula en la primera letra (no en el «¿») y en el nombre de la ciudad. */
const frase = (t: string) => enFrase(t).replace(/\p{L}/u, (l) => l.toUpperCase()).replace(/\b(hazleton|allentown|scranton|reading|wilkes-barre)\b/g, (c) => c.replace(/(^|-)\p{L}/gu, (l) => l.toUpperCase()));

/* eslint-disable @typescript-eslint/no-explicit-any */
export function Paso2({ d, es, preguntas, o, pend, enlace, rento, setOwn, elegirOpcion, marcar, menos, mas, rentar }: CtxC1) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  return (
    <div data-screen-label="ONB-NEG-C1 · lo propio de tu categoría" className="lc-p8pregs">
      {preguntas.map((q: any) => {
        const v = o[q.k], t = q.t ? frase(E2(q.t[0], q.t[1])) : "", sx = q.s ? E2(q.s[0], q.s[1]) : "", arr = Array.isArray(v) ? (v as string[]) : [];
        const w = q.warn ? q.warn(o) : null, pueblo = q.towns ? Fl.TOWNS[v as string] : null;
        return (
          <div key={q.k} data-q={q.k} data-falta={pend.includes(q.k) ? "" : undefined} className="lc-p8preg">
            {(q.type === "chips" || q.type === "one" || q.type === "opt") && t ? (
              <div className="lc-p8cta"><h2>{t}</h2>{q.type === "chips" && arr.length ? <b>{arr.length}{es ? (arr.length === 1 ? " elegido" : " elegidos") : " picked"}</b> : null}</div>) : null}
            {q.type === "opt" ? (
              <div className="lc-p8opt">
                {q.opts.map((x: any) => { const si = v === x.v; return (
                  <button key={x.v} type="button" aria-pressed={si} onClick={() => elegirOpcion(q, x.v)}>
                    <span><b>{E2(x.t[0], x.t[1])}</b>{x.s ? <small>{E2(x.s[0], x.s[1])}</small> : null}</span>{si ? <Ic n="ok" s={20} /> : null}
                  </button>); })}
              </div>) : null}
            {q.type === "chips" || q.type === "one" ? (
              <div className="lc-p8opps">
                {q.opts.map((x: any) => { const si = q.type === "one" ? v === x.v : arr.includes(x.v); return <button key={x.v} type="button" className={`lc-opp${si ? " lc-si" : ""}`} aria-pressed={si} onClick={() => marcar(q, x.v)}>{E2(x.l[0], x.l[1])}</button>; })}
              </div>) : null}
            {pueblo ? <p className="lc-gris">{E2(pueblo[0], pueblo[1])}.</p> : null}
            {q.type === "num" || q.type === "money" ? (() => { const n = Number(v) || 0, mn = q.min || 0, mx = q.max || 99, falta = v == null; return (
              <div className="lc-p8cant">
                <div><b>{t}</b>{sx ? <small>{sx}</small> : null}</div>
                <div>
                  <button type="button" aria-label="−" data-tope={n <= mn && !falta ? "" : undefined} onClick={() => menos(q)}><Ic n="menos" s={18} /></button>
                  <span data-falta-v={falta ? "" : undefined}>{falta ? E2("Elige", "Set") : n === 0 && ZERO[q.k] ? E2(ZERO[q.k]![0], ZERO[q.k]![1]) : q.type === "money" ? money(n) : String(n)}</span>
                  <button type="button" aria-label="+" data-tope={n >= mx ? "" : undefined} onClick={() => mas(q)}><Ic n="mas" s={18} /></button>
                </div>
              </div>); })() : null}
            {q.type === "yn" ? <Interruptor t={t} d={sx || undefined} si={!!v} al={() => setOwn(q.k, !v)} /> : null}
            {w ? <p className="lc-p8avi"><Ic n="ale" s={20} />{E2(w[0], w[1])}</p> : null}
          </div>);
      })}
      {enlace ? (
        <button type="button" className="lc-p8rento" data-si={rento ? "" : undefined} onClick={rentar}>
          <span><b>{rento ? E2("Rentas silla en otro negocio", "You rent a chair elsewhere") : E2(enlace.t[0], enlace.t[1])}</b><small>{rento ? E2("En el paso 4 eliges el local.", "You pick the shop in step 4.") : E2(enlace.s[0], enlace.s[1])}</small></span>
          <em>{rento ? E2("Deshacer", "Undo") : E2("Es mi caso", "That's me")}</em>
        </button>) : null}
    </div>);
}

export function Paso2Auto({ es, P, e, t, todas, verTodas, zona, garantia, setEsp, setTool }: CtxAuto) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const opp = (k: string, si: boolean, al: () => void, l: string) => <button key={k} type="button" className={`lc-opp${si ? " lc-si" : ""}`} aria-pressed={si} onClick={al}>{l}</button>;
  const lista = (k: string, opts: [string, string][]) => { const arr = Array.isArray(e[k]) ? (e[k] as string[]) : []; return (
    <div key={k} className="lc-p8preg">
      <div className="lc-p8cta"><h2>{espEtiqueta(k, !es)}</h2><b>{arr.length ? arr.length + E2(" elegidas", " picked") : E2("Todas", "All")}</b></div>
      <div className="lc-p8opps">{opts.map(([v, l]) => opp(v, arr.includes(v), () => setEsp(k, arr.includes(v) ? arr.filter((y) => y !== v) : arr.concat([v])), l))}</div>
    </div>); };
  const si = (k: string, on: boolean, set: (v: boolean) => void, sub?: string) => (
    <button key={k} type="button" className="lc-fsw" role="checkbox" aria-checked={on} onClick={() => set(!on)}><span>{espEtiqueta(k, !es)}{sub ? <small>{sub}</small> : null}</span><i className={`lc-sw${on ? " lc-si" : ""}`} /></button>);
  return (
    <div data-screen-label="ONB-NEG-C1 · datos de tu especialidad" className="lc-p8pregs">
      <div className="lc-p8preg">
        <h2>{E2("Datos de tu especialidad", "Your specialty details")}</h2>
        <p className="lc-gris">{E2("Con esto te llegan los clientes que sí atiendes. Lo cambias cuando quieras en tu panel.", "This brings you the customers you do serve. Change it anytime in your dashboard.")}</p>
      </div>
      {P.has("tipos_veh") ? lista("tipos_veh", Object.entries(TIPOS_VEH).map(([k, v]) => [k, es ? v.es : v.en])) : null}
      {P.has("marcas") ? (
        <div className="lc-p8preg">{lista("marcas", todas ? MARCAS_TALLER : MARCAS_TALLER.slice(0, 12))}
          {!todas ? <button type="button" className="lc-lnk" onClick={verTodas}>{E2(`Ver las ${MARCAS_TALLER.length} marcas`, `See all ${MARCAS_TALLER.length} makes`)}</button> : null}
          <p className="lc-gris">{E2("Sin marcas marcadas, atiendes todas.", "With none marked, you work on all.")}</p>
        </div>) : null}
      {P.has("garantia") ? (
        <div className="lc-p8preg">
          <h2>{E2("Garantía del trabajo", "Work warranty")}</h2>
          <div className="lc-p8opps">{GARANTIAS.map(([m, mi]) => opp(String(m), garantia === m, () => setTool({ warr: [m, mi] }), E2(`${m} meses, ${mi.toLocaleString("en-US")} mi`, `${m} months, ${mi.toLocaleString("en-US")} mi`)))}</div>
          <p className="lc-gris">{E2("Sale en tu página: es de lo primero que mira quien lleva su carro.", "It shows on your page: it is one of the first things drivers look at.")}</p>
        </div>) : null}
      {zona ? (
        <div className="lc-p8preg">
          <h2>{E2("¿Hasta dónde vas?", "How far do you go?")}</h2>
          <div className="lc-p8opps">{ZONAS.map((z) => opp(String(z), t.zone === z, () => setTool({ zone: z }), `${z} mi`))}</div>
        </div>) : null}
      <div>
        {P.has("h24") ? si("h24", t.h24 === true, (v) => setTool({ h24: v }), E2("Recibes urgencias de día y de noche. Te suenan a cualquier hora, también por mensaje de texto, y las apagas en un toque.", "You take emergencies day and night. They ring at any hour, by text too, and you turn them off in one tap.")) : null}
        {PREG_ESP.filter((k) => k !== "marcas" && k !== "tipos_veh" && P.has(k)).map((k) => si(k, e[k] === true, (v) => setEsp(k, v)))}
      </div>
    </div>);
}
