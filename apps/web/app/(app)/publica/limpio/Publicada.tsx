"use client";
/* H1 · Publicada: ver la página, compartirla y lo que sigue en el panel. El título y «Ir a mi panel» los pone el marco. */
import * as UI from "@tolatino/ui";
import { Ic, type TrazoLc } from "@tolatino/ui/limpio-cliente";
import { cloneElement, isValidElement, useState, type ComponentType } from "react";
import { dosIdiomas } from "@/lib/dos-idiomas";
import type { CtxSigue } from "../PasosAuto";
import type { CtxH1 } from "../PasosFH";
import { Tarjeta } from "./Tarjeta";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { Icon } = UI as unknown as Record<"Icon", ComponentType<any>>;

/* Cada paso, con su trazo (la clave es la de lib/onb/alta-auto-comun.ts, con su número detrás). */
const TRAZO: Record<string, TrazoLc> = { precio: "efec", cobro: "tarj", revision: "hora", permiso: "escu", especialidad: "lista", vender: "bolsa", h24: "hora", pro: "estr", punto: "pin", grua: "tel", cotiza: "reci", medida: "lista", destino: "mapa", salidas: "hora", asientos: "gente", muestra: "lista", citas: "cal", foto: "img", menu: "lista" };

/* «Para empezar a recibir clientes»: lo arma ../PasosAuto.tsx (SigueAuto); aquí solo se pinta. */
function Sigue({ es, faltan, filas }: CtxSigue) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  return (
    <div data-sigue-auto>
      <div className="lc-p8cta lc-p8sig"><h2>{E2("Para empezar a recibir clientes", "To start getting customers")}</h2>{faltan ? <b>{faltan === 1 ? E2("Falta 1", "1 left") : E2(`Faltan ${faltan}`, `${faltan} left`)}</b> : null}</div>
      <div>{filas.map((f) => (
        <button key={f.key} type="button" role="link" className="lc-p8fila" data-ok={f.ok ? "" : undefined} onClick={f.ir}>
          <span className="lc-p8ci"><Ic n={f.ok ? "ok" : TRAZO[f.key.replace(/\d+$/, "")] ?? "lista"} s={20} /></span><span><b>{f.t}</b><small>{f.s}</small></span><em>{f.ok ? E2("Listo", "Done") : E2("Pendiente", "To do")}</em>
        </button>))}</div>
    </div>);
}

export function Publicada({ es, d, pv, sc, tareas, ver, compartir, irA, sigue }: CtxH1) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const [todo, setTodo] = useState(false), lista = tareas.slice(0, 6);
  return (
    <div data-screen-label="ONB-NEG-H1 · publicada" className="lc-p8h1">
      <div className="lc-p8dosb"><button type="button" className="lc-b2" onClick={ver}>{E2("Ver como cliente", "View as client")}</button><button type="button" className="lc-b2" onClick={() => void compartir()}>{E2("Compartir", "Share")}</button></div>
      {isValidElement<{ Vista?: ComponentType<CtxSigue> }>(sigue) ? cloneElement(sigue, { Vista: Sigue }) : sigue}
      <div className="lc-p8cta lc-p8sig"><h2>{E2("Lo que sigue en tu panel", "What’s next in your dashboard")}</h2>{!todo && lista.length > 4 ? <button type="button" className="lc-lnk" onClick={() => setTodo(true)}>{E2(`Ver las ${lista.length}`, `See all ${lista.length}`)}</button> : null}</div>
      <div className="lc-p8fuerza"><span><i style={{ width: `${sc}%` }} /></span><b>{sc} %</b></div>
      <div>{lista.slice(0, todo ? 6 : 4).map((x) => {
        const cuerpo = <><span className="lc-p8ci"><Icon name={x.icon} size={20} /></span><span><b>{x.t}</b>{x.g ? <small>{x.g}</small> : null}</span><em>+{x.p} %</em>{x.part ? <Ic n="sig" s={18} /> : null}</>;
        return x.part ? <button key={x.t} type="button" role="link" className="lc-p8fila" onClick={() => irA(x.part)}>{cuerpo}</button> : <div key={x.t} className="lc-p8fila">{cuerpo}</div>;
      })}</div>
      <div className="lc-p8vis lc-p8soloMovil"><div className="lc-p8visc"><small>{E2("Así te ven los vecinos", "This is how neighbors see you")}</small></div><Tarjeta pv={pv as Parameters<typeof Tarjeta>[0]["pv"]} d={d} es={es} /></div>
    </div>);
}
