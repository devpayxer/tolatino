"use client";
/* 30 dic (MF) · La Tabla del Barrio en la app nueva: el mes, las pestañas, tu lugar, el podio y las filas. Los datos y «Ver más» son los de ../tabla/Tabla.tsx. */
import "@tolatino/ui/limpio-vecino.css";
import { Vacio } from "@tolatino/ui/limpio-mas";
import { useRouter } from "next/navigation";
import { rango } from "@/lib/comunidad-comun";
import { nombreMes, type FilaTabla } from "@/lib/puntos-comun";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { flechas } from "@/lib/tec";
import type { CtxTabla } from "../tabla/Tabla";
import { Cara, Marco, numL } from "./Marco";

const fecha = (iso: string, es: boolean) => new Date(`${iso}T12:00:00Z`).toLocaleDateString(es ? "es-US" : "en-US", { day: "numeric", month: "long", timeZone: "UTC" });
const vispera = (iso: string) => new Date(Date.parse(`${iso}T12:00:00Z`) - 86400000).toISOString().slice(0, 10);
const may = (s: string) => s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();

export function TablaVista(p: CtxTabla) {
  const { es, yo, ciudad, ui } = p, E2 = (a: string, b: string) => dosIdiomas(es, a, b), router = useRouter();
  if (!p.d) return <Marco es={es} yo={yo} ui={ui} code="APP-GAM-TABLA" titulo={E2("Tabla del Barrio", "Leaderboard")}><Vacio t={E2("Esta ciudad todavía no tiene tabla.", "This city has no board yet.")} d={ciudad} /></Marco>;
  const { d, filas, cursor, busy, ir, verMas } = p;
  const e = d.estado, termina = E2(`Termina el ${Number(vispera(e.reinicia).slice(8))}`, `Ends ${fecha(vispera(e.reinicia), false)}`);
  const anterior = d.mes === "actual" ? E2("Mes anterior", "Last month") : e.cerrada ? (e.ganador ? E2(`Ganó ${e.ganador}`, `${e.ganador} won`) : E2("Cerrada", "Closed")) : E2(`Congelada, se cierra el ${fecha(e.cierraEl ?? d.meses.actual, true)}`, `Frozen, closes ${fecha(e.cierraEl ?? d.meses.actual, false)}`);
  const podio = filas.length >= 3 ? filas.slice(0, 3) : [], resto = filas.slice(podio.length);
  const abre = (x: FilaTabla) => () => router.push(`/comunidad/v/${x.yo ? "yo" : x.id}`);
  const nom = (x: FilaTabla) => (x.yo ? `${x.nombre}, ${E2("tú", "you")}` : x.nombre);
  return (
    <Marco es={es} yo={yo} ui={ui} code="APP-GAM-TABLA" titulo={E2("Tabla del Barrio", "Leaderboard")}>
      <div data-screen-label="APP-GAM-TABLA · Tabla del Barrio">
        <div className="lc-dosb" role="tablist" onKeyDown={flechas} aria-label={E2("Mes", "Month")}>
          {(["actual", "anterior"] as const).map((k) => <button key={k} type="button" role="tab" aria-selected={d.mes === k} tabIndex={d.mes === k ? 0 : -1} className={d.mes === k ? "lc-si" : undefined} onClick={() => ir({ m: k })}>
            {may(nombreMes(k === "actual" ? d.meses.actual : d.meses.anterior, es))}<small>{k === "actual" ? termina : anterior}</small></button>)}
        </div>
        <div className="lc-chips lc-quieto" role="group" aria-label={E2("Qué se cuenta", "What counts")}>
          {([["general", E2("General", "Overall")], ["rec", E2("Recomendaciones", "Recommendations")], ["resp", E2("Respuestas", "Answers")]] as const).map(([k, l]) => <button key={k} type="button" className={`lc-chip${d.tab === k ? " lc-si" : ""}`} aria-pressed={d.tab === k} onClick={() => ir({ t: k })}>{l}</button>)}
        </div>
        <div data-screen-label="Tabla · filas">
          {podio.length ? <div className="lc-podio">{[1, 0, 2].map((i) => { const x = podio[i]!; return <button key={x.id} type="button" role="link" className={`lc-p${i + 1}`} data-fila={x.pos} onClick={abre(x)}><Cara foto={x.foto} ini={x.ini} s={i === 0 ? 76 : 60} /><b>{x.nombre.split(" ")[0]}</b><small>{numL(x.v, es)} {E2("puntos", "points")}</small><i>{x.pos}</i></button>; })}</div> : null}
          {resto.map((x) => <button key={x.id} type="button" role="link" className={`lc-tbl lc-gr${x.yo ? " lc-yoq" : ""}`} data-fila={x.pos} onClick={abre(x)}><i>{x.pos}</i><Cara foto={x.foto} ini={x.ini} />
            <span><b>{nom(x)}</b><small>{[es ? rango(x.rango).es : rango(x.rango).en, x.zona ? (es ? x.zona.es : x.zona.en) : null].filter(Boolean).join(", ")}</small></span><span>{numL(x.v, es)}</span></button>)}
          {filas.length ? null : <Vacio t={E2("Todavía nadie suma puntos", "Nobody has points yet")} d={E2("Pregunta, responde o recomienda: los votos de tus vecinos te ponen aquí.", "Ask, answer or recommend: your neighbors’ votes put you here.")} />}
        </div>
        {d.yo && !filas.some((x) => x.yo) ? <div data-screen-label="Tabla · tu lugar"><button type="button" role="link" className="lc-tbl lc-gr lc-yoq" data-fila={d.yo.pos} onClick={() => router.push("/comunidad/v/yo")}><i>{numL(d.yo.pos, es)}</i><Cara foto={yo.foto} ini={yo.ini} />
          <span><b>{yo.nombre}, {E2("tú", "you")}</b><small>{es ? rango(yo.rango).es : rango(yo.rango).en}</small></span><span>{numL(d.yo.v, es)}</span></button></div> : null}
        {d.excluido ? <p className="lc-nor lc-sal9" role="note">{E2("No sales en la tabla de este mes. Te avisamos el motivo. Tus puntos y tu rango siguen igual.", "You are off this month's board. We told you why. Your points and rank stay the same.")}</p> : null}
        {cursor ? <button type="button" className="lc-b2 lc-anc" disabled={busy} onClick={() => void verMas()}>{busy ? E2("Cargando…", "Loading…") : E2("Ver más", "See more")}</button> : null}
        <p className="lc-gris lc-leg">{d.premio > 0 ? E2(`Los 3 primeros reciben la insignia «Top del mes» y ${d.premio} monedas para cupones.`, `The top 3 get the «Top of the month» badge and ${d.premio} coins for coupons.`) : E2("Los 3 primeros reciben la insignia «Top del mes».", "The top 3 get the «Top of the month» badge.")} {E2("Aquí nada se compra: el orden lo ponen los votos. Quien hizo trampa no sale.", "Nothing here is bought: votes set the order. Cheaters are left out.")}</p>
      </div>
    </Marco>);
}
