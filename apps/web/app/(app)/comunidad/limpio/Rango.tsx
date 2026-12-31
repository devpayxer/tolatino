"use client";
/* 30 dic (MF) · «Tu rango» en la app nueva. Los datos y el atajo son los de ../rango/Rango.tsx. */
import "@tolatino/ui/limpio-vecino.css";
import { Ic } from "@tolatino/ui/limpio-cliente";
import { Grupo, Pildora, Renglon } from "@tolatino/ui/limpio-mas";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { rango } from "@/lib/comunidad-comun";
import { CUANDO_PATIO } from "@/lib/puntos-comun";
import { dosIdiomas } from "@/lib/dos-idiomas";
import type { CtxRango } from "../rango/Rango";
import { haceL, Marco, numL } from "./Marco";
import { delDibujo, delPunto, sinMas } from "./textos";

/* Lo que abre el rango que sigue, en una frase: «Ahí podrás destacar 1 recomendación al mes en Negocios.» */
function ahi(es: boolean, u: { es: string; en: string }) {
  const s = (es ? u.es : u.en).replace(/\.$/, ""), m = s.charAt(0).toLowerCase() + s.slice(1);
  if (es) return /^\p{L}+[aei]r\b/u.test(s) ? `Ahí podrás ${m}${/^Destacar/.test(s) && !/Negocios/.test(s) ? " en Negocios" : ""}` : /^Tus? /.test(s) ? `Ahí ${m}` : `Ahí tendrás ${m}`;
  return /^(Post|Create|Feature|Open)\b/.test(s) ? `There you can ${m}${/^Feature/.test(s) && !/Businesses/.test(s) ? " in Businesses" : ""}` : /^Your /.test(s) ? `There ${m}` : `There you get ${m}`;
}

const barra = (a: number, b: number, l: string) => <div className="lc-barp" role="progressbar" aria-label={l} aria-valuemin={0} aria-valuemax={b} aria-valuenow={Math.min(a, b)}><i style={{ width: `${b ? Math.min(100, Math.round((100 * a) / b)) : 0}%` }} /></div>;

export function RangoVista({ es, yo, d, ahora, ui, dib }: CtxRango) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), router = useRouter(), [todos, setTodos] = useState(false);
  const rk = rango(d.n), sig = d.siguiente, R = d.rangos, nx = sig ? R.find((x) => x.n === sig.n) ?? null : null, desde = Math.max(0, Math.min(d.n - 2, R.length - 4));
  const escalera = todos ? R : R.slice(desde, desde + 4);
  const noGana = <ul className="lc-regl lc-pun">{[E2(`Máximo ${d.tope} puntos al día.`, `Up to ${d.tope} points a day.`), E2("Estar conectado o tener seguidores no da puntos.", "Being online or having followers earns no points."),
    E2("Un voto en contra baja la publicación, no tu rango.", "A downvote lowers the post, not your rank."), E2("Si algo se borra por las reglas, se restan sus puntos.", "If something is removed for breaking the rules, its points go too.")].map((x) => <li key={x}>{x}</li>)}</ul>;
  const signo = (v: number) => (v > 0 ? `+${v}` : `-${Math.abs(v)}`);
  return (
    <Marco es={es} yo={yo} ui={ui} code="APP-GAM-RANGO" titulo={E2("Tu rango", "Your rank")} aside={<div className="lc-caja"><h2>{E2("Así no se gana", "How it is not earned")}</h2>{noGana}</div>}>
      <div data-screen-label="APP-GAM-RANGO · tu rango">
        <div className="lc-rgh"><span aria-hidden="true">{dib}</span><div><small>{E2(`Rango ${d.n} de 10`, `Rank ${d.n} of 10`)}</small><h2>{es ? rk.es : rk.en}</h2><p className="lc-gris">{E2(`${numL(d.puntos, es)} puntos en total, ${d.hoy} hoy`, `${numL(d.puntos, es)} total points, ${d.hoy} today`)}</p></div></div>
        {sig && nx ? <div className="lc-caja" data-screen-label="Rango · siguiente">
          <h3>{E2(`Para ${nx.name.es}`, `To ${nx.name.en}`)}</h3>
          {sig.puntos ? <><div className="lc-kv"><span>{E2("Puntos", "Points")}</span><b>{E2(`${numL(sig.puntos.cur, es)} de ${numL(sig.puntos.tot, es)}`, `${numL(sig.puntos.cur, es)} of ${numL(sig.puntos.tot, es)}`)}</b></div>{barra(sig.puntos.cur, sig.puntos.tot, E2("Puntos", "Points"))}</> : null}
          {sig.cond ? <><div className="lc-kv lc-mt"><span className="lc-may">{sinMas(es ? sig.cond.unidad.es : sig.cond.unidad.en)}</span><b>{E2(`${sig.cond.cur} de ${sig.cond.tot}`, `${sig.cond.cur} of ${sig.cond.tot}`)}</b></div>{barra(sig.cond.cur, sig.cond.tot, sinMas(es ? sig.cond.unidad.es : sig.cond.unidad.en))}</> : null}
          {sig.cond ? null : <p className="lc-gris lc-mt">{sinMas(es ? nx.req.es : nx.req.en)}.</p>}
          <p className="lc-gris lc-mt">{ahi(es, nx.unl)}{nx.patio ? E2(", cuando abra El Patio", ", when El Patio opens") : ""}.</p>
        </div> : null}
        {d.n === 10 ? <p className="lc-gris lc-mt">{E2("Eres una de las 3 plazas de General del Barrio de tu ciudad hasta el próximo cierre de la Tabla.", "You hold one of the 3 Neighborhood General seats of your city until the next Table close.")}</p> : null}
        <div className="lc-dosb2"><button type="button" className="lc-gde" onClick={() => router.push("/comunidad/nuevo?k=recomendacion")}>{E2("Recomendar un negocio", "Recommend a business")}</button><button type="button" className="lc-b2" onClick={() => router.push("/comunidad/nuevo")}>{E2("Publicar algo", "Post something")}</button></div>
      </div>
      <Grupo t={E2("Cómo se ganan los puntos", "How points are earned")} data-screen-label="Rango · puntos">
        {d.reglas.filter((x) => x.on).map((x) => <div className="lc-kv lc-ry" key={x.key}><span>{delDibujo(es ? x.label.es : x.label.en)}</span><b>+{x.v}</b></div>)}
        <div className="lc-solo lc-mt">{noGana}</div>
      </Grupo>
      <Grupo t={E2("La escalera", "The ladder")} ver={todos ? E2("Ver menos", "See less") : E2("Ver los 10", "See all 10")} al={() => setTodos(!todos)} data-screen-label="Rango · escalera">
        {escalera.map((x) => (
          <div key={x.n} className={`lc-esc${x.n < d.n ? " lc-ya" : x.n === d.n ? " lc-si" : ""}`}><i>{x.n < d.n ? <Ic n="ok" s={18} /> : x.n}</i><div><b>{es ? x.name.es : x.name.en}</b>
            {x.n === d.n ? <Pildora c="vi">{E2("Aquí estás", "You are here")}</Pildora> : null}
            <small className="lc-gris">{`${x.min ? `${numL(x.min, es)} ${E2("puntos", "points")}. ` : ""}${sinMas(es ? x.req.es : x.req.en)}`}</small><small className="lc-esd">{`${es ? x.unl.es : x.unl.en}${x.patio ? `. ${es ? CUANDO_PATIO.es : CUANDO_PATIO.en}` : ""}`}</small></div></div>))}
      </Grupo>
      {d.log.length > 0 ? <Grupo t={E2("Tus puntos", "Your points")} data-screen-label="Rango · tus puntos">
        {d.log.map((x, i) => <div className="lc-kvb" key={i}><span><b>{delPunto(delDibujo(es ? x.t.es : x.t.en))}</b><small className="lc-gris">{haceL(x.at, es, ahora)}</small></span><b>{signo(x.v)}</b></div>)}
      </Grupo> : null}
      {d.insignias.length > 0 ? <Grupo t={E2("Insignias", "Badges")} data-screen-label="Rango · insignias">
        {d.insignias.map((b) => <Renglon key={b.k} ic="estr" t={es ? b.t.es : b.t.en} d={es ? b.s.es : b.s.en} />)}
      </Grupo> : null}
      <Grupo>
        <Renglon ic="cup2" t={E2("Tabla del Barrio", "Leaderboard")} d={yo.tabla5?.yo ? E2(`Vas en el puesto ${numL(yo.tabla5.yo.pos, es)} este mes`, `You are in place ${numL(yo.tabla5.yo.pos, es)} this month`) : E2("Quién va primero este mes", "Who is ahead this month")} al={() => router.push("/comunidad/tabla")} />
        <Renglon ic="mon" t={E2("Mis monedas", "My coins")} d={E2("Para cupones del barrio", "For neighborhood coupons")} al={() => router.push("/comunidad/monedas")} />
      </Grupo>
    </Marco>);
}
