"use client";
/* 30 dic (MF) · «Tu rango» en la app nueva. Los datos y el atajo son los de ../rango/Rango.tsx. */
import "@tolatino/ui/limpio-vecino.css";
import { Ic } from "@tolatino/ui/limpio-cliente";
import { Grupo, Pildora, Renglon } from "@tolatino/ui/limpio-mas";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { rango } from "@/lib/comunidad-comun";
import { CUANDO_PATIO, LINEA_PUNTOS } from "@/lib/puntos-comun";
import { dosIdiomas } from "@/lib/dos-idiomas";
import type { CtxRango } from "../rango/Rango";
import { haceL, Marco, numL } from "./Marco";

const barra = (a: number, b: number, l: string) => <div className="lc-barp" role="progressbar" aria-label={l} aria-valuemin={0} aria-valuemax={b} aria-valuenow={Math.min(a, b)}><i style={{ width: `${b ? Math.min(100, Math.round((100 * a) / b)) : 0}%` }} /></div>;

export function RangoVista({ es, yo, d, ahora, ui, cta, reglas, dib }: CtxRango) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), router = useRouter(), [todos, setTodos] = useState(false);
  const rk = rango(d.n), sig = d.siguiente, R = d.rangos, nx = sig ? R.find((x) => x.n === sig.n) ?? null : null, desde = Math.max(0, Math.min(d.n - 2, R.length - 4));
  const escalera = todos ? R : R.slice(desde, desde + 4);
  const noGana = <ul className="lc-regl lc-pun">{reglas.map((x) => <li key={x.es}>{es ? x.es : x.en}</li>)}</ul>;
  const signo = (v: number) => (v > 0 ? `+${v}` : `−${Math.abs(v)}`);
  return (
    <Marco es={es} yo={yo} ui={ui} code="APP-GAM-RANGO" titulo={E2("Tu rango", "Your rank")} aside={<div className="lc-caja"><h2>{E2("Así no se gana", "How it is not earned")}</h2>{noGana}</div>}>
      <div data-screen-label="APP-GAM-RANGO · tu rango">
        <div className="lc-rgh"><span aria-hidden="true">{dib}</span><div><small>{E2(`Rango ${d.n} de 10`, `Rank ${d.n} of 10`)}</small><h2>{es ? rk.es : rk.en}</h2><p className="lc-gris">{E2(`${numL(d.puntos, es)} puntos en total, ${d.hoy} de ${d.tope} hoy`, `${numL(d.puntos, es)} total points, ${d.hoy} of ${d.tope} today`)}</p></div></div>
        {sig && nx ? <div className="lc-caja" data-screen-label="Rango · siguiente">
          <h3>{E2(`Para ${nx.name.es}`, `To ${nx.name.en}`)}</h3>
          {sig.puntos ? <><div className="lc-kv"><span>{E2("Puntos", "Points")}</span><b>{E2(`${numL(sig.puntos.cur, es)} de ${numL(sig.puntos.tot, es)}`, `${numL(sig.puntos.cur, es)} of ${numL(sig.puntos.tot, es)}`)}</b></div>{barra(sig.puntos.cur, sig.puntos.tot, E2("Puntos", "Points"))}</> : null}
          {sig.cond ? <><div className="lc-kv lc-mt"><span className="lc-may">{es ? sig.cond.unidad.es : sig.cond.unidad.en}</span><b>{E2(`${sig.cond.cur} de ${sig.cond.tot}`, `${sig.cond.cur} of ${sig.cond.tot}`)}</b></div>{barra(sig.cond.cur, sig.cond.tot, es ? sig.cond.unidad.es : sig.cond.unidad.en)}</> : null}
          <p className="lc-gris lc-mt">{es ? nx.req.es : nx.req.en}</p>
          {sig.equipo ? <p className="lc-gris">{E2("Lo da el equipo de To'Latino a quien modera con buen criterio. No se pide.", "The To'Latino team gives it to people who moderate well. It cannot be requested.")}</p> : null}
        </div> : null}
        {d.n === 10 ? <p className="lc-gris lc-mt">{E2("Eres una de las 3 plazas de General del Barrio de tu ciudad hasta el próximo cierre de la Tabla.", "You hold one of the 3 Neighborhood General seats of your city until the next Table close.")}</p> : null}
        {cta ? <div className="lc-dosb2"><button type="button" className="lc-gde" onClick={() => router.push(cta.h)}>{cta.l}</button></div> : null}
        <p className="lc-gris lc-mt">{es ? LINEA_PUNTOS.es : LINEA_PUNTOS.en}</p>
      </div>
      <Grupo t={E2("Lo que ya puedes hacer", "What you can do")} data-screen-label="Rango · lo que ya puedes">
        {R.filter((x) => x.n <= d.n).map((x) => <p key={x.n} className={`lc-pue${x.patio ? " lc-gris" : ""}`}><Ic n="ok" s={18} /><span>{`${es ? x.unl.es : x.unl.en}${x.patio ? ` · ${es ? CUANDO_PATIO.es : CUANDO_PATIO.en}` : ""}`}</span></p>)}
      </Grupo>
      <Grupo t={E2("Cómo se ganan los puntos", "How points are earned")} data-screen-label="Rango · puntos">
        {d.reglas.filter((x) => x.on).map((x) => <div className="lc-kv lc-ry" key={x.key}><span>{es ? x.label.es : x.label.en}</span><b>+{x.v}</b></div>)}
        <div className="lc-solo lc-mt">{noGana}</div>
      </Grupo>
      <Grupo t={E2("La escalera del barrio", "The neighborhood ladder")} ver={todos ? E2("Ver menos", "See less") : E2("Ver los 10", "See all 10")} al={() => setTodos(!todos)} data-screen-label="Rango · escalera">
        {escalera.map((x) => (
          <div key={x.n} className={`lc-esc${x.n < d.n ? " lc-ya" : x.n === d.n ? " lc-si" : ""}`}><i>{x.n < d.n ? <Ic n="ok" s={18} /> : x.n}</i><div><b>{es ? x.name.es : x.name.en}</b>
            {x.n === d.n ? <Pildora c="vi">{E2("Tú", "You")}</Pildora> : x.n === 10 ? <Pildora>{E2("3 plazas", "3 seats")}</Pildora> : x.n === 9 ? <Pildora>{E2("Por invitación", "Invite only")}</Pildora> : null}
            <small className="lc-gris">{`${x.min ? `${numL(x.min, es)} ${E2("puntos", "points")}. ` : ""}${es ? x.req.es : x.req.en}`}</small><small className="lc-esd">{`${es ? x.unl.es : x.unl.en}${x.patio ? ` · ${es ? CUANDO_PATIO.es : CUANDO_PATIO.en}` : ""}`}</small></div></div>))}
      </Grupo>
      {d.log.length > 0 ? <Grupo t={E2("Tus puntos", "Your points")} data-screen-label="Rango · tus puntos">
        {d.log.map((x, i) => <div className="lc-kvb" key={i}><span><b>{es ? x.t.es : x.t.en}</b><small className="lc-gris">{haceL(x.at, es, ahora)}</small></span><b className={x.v < 0 ? "lc-rojo" : undefined}>{signo(x.v)}</b></div>)}
      </Grupo> : null}
      {d.insignias.length > 0 ? <Grupo t={E2("Insignias", "Badges")} data-screen-label="Rango · insignias">
        {d.insignias.map((b) => <Renglon key={b.k} ic="estr" t={es ? b.t.es : b.t.en} d={es ? b.s.es : b.s.en} />)}
      </Grupo> : null}
      <Grupo>
        <Renglon ic="cup2" t={E2("Tabla del Barrio", "Leaderboard")} d={E2("Quién va primero este mes", "Who is ahead this month")} al={() => router.push("/comunidad/tabla")} />
        <Renglon ic="mon" t={E2("Mis monedas", "My coins")} d={E2("Para cupones del barrio", "For neighborhood coupons")} al={() => router.push("/comunidad/monedas")} />
      </Grupo>
    </Marco>);
}
