"use client";
/* H1 · Publicada: ver la página, compartirla y lo que sigue en el panel. El título y «Ir a mi panel» los pone el marco. */
import * as UI from "@tolatino/ui";
import { Ic, type TrazoLc } from "@tolatino/ui/limpio-cliente";
import { Grupo, Renglon } from "@tolatino/ui/limpio-mas";
import { cloneElement, isValidElement, createContext, useContext, useState, type ComponentType } from "react";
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

/* «Lo que sigue» con las palabras y los trazos del dibujo; lo que el dibujo no trae (sello, correo, preguntas…) sale como lo dice ../PasosFH.tsx. */
const TRAZO_SIGUE: Record<string, TrazoLc> = { grid: "lista", image: "img", users: "yo", store: "tienda" };
const SIGUE: [RegExp, string][] = [[/^Agrega 3 o más (.+)$/, "Agrega 3 $1 o más"], [/^Con 3 o más, la gente compara y se decide\.$/, "La gente compara y se decide"], [/^With 3 or more, people compare and decide\.$/, "People compare and decide"], [/^La gente elige a quien conoce\.$/, "La gente escoge a quien conoce"], [/\.$/, ""]];
const comoDibujo = (s: string) => { for (const [r, x] of SIGUE) if (r.test(s)) return s.replace(r, x); return s; };

export const IrAlPanel = createContext<() => void>(() => {});
export function Publicada({ es, d, pv, tareas, ver, compartir, irA, sigue }: CtxH1) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const panel = useContext(IrAlPanel), [todo, setTodo] = useState(false), lista = tareas, fotos = [d.cover, ...(d.gallery ?? [])].filter(Boolean).length;
  return (
    <div data-screen-label="ONB-NEG-H1 · publicada" className="lc-p8h1">
      <div className="lc-p8dosb"><button type="button" className="lc-b2" onClick={ver}>{E2("Ver como cliente", "View as client")}</button><button type="button" className="lc-b2" onClick={() => void compartir()}>{E2("Compartir", "Share")}</button></div>
      {isValidElement<{ Vista?: ComponentType<CtxSigue> }>(sigue) ? cloneElement(sigue, { Vista: Sigue }) : sigue}
      <Grupo t={E2("Lo que sigue, cuando quieras", "What’s next, whenever you want")} ver={!todo && lista.length > 4 ? E2(`Ver los ${lista.length}`, `See all ${lista.length}`) : undefined} al={() => setTodo(true)}>
        {lista.slice(0, todo ? 9 : 4).map((x) => <Renglon key={x.t} cara={<span className="lc-cir">{TRAZO_SIGUE[x.icon] ? <Ic n={TRAZO_SIGUE[x.icon]!} s={20} /> : <Icon name={x.icon} size={20} />}</span>} t={comoDibujo(x.t)} d={x.g ? comoDibujo(x.g) : x.icon === "image" && fotos ? E2(`Tienes ${fotos}`, `You have ${fotos}`) : undefined} al={() => (x.part ? irA(x.part) : panel())} />)}
      </Grupo>
      <div className="lc-p8vis lc-p8soloMovil"><div className="lc-p8visc"><small>{E2("Así te ven los vecinos", "This is how neighbors see you")}</small></div><Tarjeta pv={pv as Parameters<typeof Tarjeta>[0]["pv"]} d={d} es={es} /></div>
      <a className="lc-lnk" href="/cuenta">{E2("Volver a mi cuenta", "Back to my account")}</a>
    </div>);
}
