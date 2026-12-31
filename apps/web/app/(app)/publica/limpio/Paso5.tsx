"use client";
/* F1 · Tu página: las fotos, cómo la ven, lo que trae Pro (solo donde se ofrece), el código y lo que se acepta. Subir, aplicar y publicar lo deciden ../PasosFH.tsx y ../Publica.tsx. */
import { fotoFondo } from "@tolatino/ui";
import { Ic } from "@tolatino/ui/limpio-cliente";
import { enFrase } from "@tolatino/ui/limpio-frase";
import { useState } from "react";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { mesLargo } from "@/lib/mes-largo";
import { PRECIO_PRO } from "@/lib/plan";
import { foto, type CtxF1 } from "../PasosFH";
import { Tarjeta } from "./Tarjeta";

/* Lo que trae Pro, dicho como el dibujo. Los topes («Free muestra 5») son los de ../PasosFH.tsx. */
const deFree = (s: string) => s.replace(/^Free: sin tu equipo$/, "Free: sin equipo").replace(/^Free: después de los pro$/i, "Free: después de Pro");
const deFotos = (s: string) => s.replace(/^Free muestra (\d+)$/, "Free: $1 fotos").replace(/^Free shows (\d+)$/, "Free: $1 photos");

export function Paso5(c: CtxF1) {
  const { vende, d, es, desk, dw, todas, subiendo, escrito, malo, len, fechas } = c;
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const [todo, setTodo] = useState(false);
  const filas = vende ? c.filas(d, es) : [];
  return (
    <div data-screen-label="ONB-NEG-F1 · tu foto y tu página" className="lc-p8f1">
      <div className="lc-p8fts">
        {todas.map((id, i) => (
          <div key={id} style={{ background: `${fotoFondo(foto(id, 600), i ? 260 : 540)} center/cover, var(--s)` }}>
            {i ? null : <em>{E2("Portada", "Cover")}</em>}
            <span>
              {i ? <button type="button" onClick={() => c.portada(id)}>{E2("Usar de portada", "Use as cover")}</button> : null}
              <button type="button" className="lc-red" aria-label={E2("Quitar foto", "Remove photo")} onClick={() => c.quitar(id)}><Ic n="x" s={18} /></button>
            </span>
          </div>))}
        {Array.from({ length: subiendo }).map((_, i) => <div key={"s" + i} className="lc-p8subiendo" role="status">{E2("Subiendo…", "Uploading…")}</div>)}
        {todas.length + subiendo < 13 ? (
          <label className="lc-p8sub"><Ic n="img" s={28} /><b>{todas.length ? E2("Otra foto", "Another photo") : E2("Poner una foto", "Add a photo")}</b><small>{E2("De tu cámara o de tus fotos", "From your camera or your photos")}</small>
            <input ref={c.rollo} type="file" accept="image/*" multiple disabled={subiendo > 0} onChange={(e) => { void c.subir(e.target.files); e.target.value = ""; }} /></label>) : null}
      </div>
      {!desk || dw < 960 ? (
        <div className="lc-p8vis lc-p8veo">
          <div className="lc-p8visc"><small>{E2("Así te ven los vecinos", "This is how neighbors see you")}</small></div>
          <Tarjeta pv={c.pv as Parameters<typeof Tarjeta>[0]["pv"]} d={d} es={es} />
        </div>) : null}
      {vende ? (
        <div className="lc-p8pro">
          <div className="lc-p8pct"><h2>{E2(`Pro, ${len} días gratis`, `Pro, ${len} days free`)}</h2><b>{E2("Hoy pagas $0", "You pay $0 today")}</b></div>
          <ul>{filas.slice(0, todo ? 6 : 3).map((x) => <li key={x.t}><Ic n="ok" s={19} /><span><b>{x.t}</b><small>{x.icon === "image" ? deFotos(enFrase(x.f)) : deFree(enFrase(x.f.replace(/ · /g, ". ")))}</small></span></li>)}</ul>
          {!todo && filas.length > 3 ? <button type="button" className="lc-lnk" onClick={() => setTodo(true)}>{E2("Ver todo lo que incluye", "See everything it includes")}</button> : null}
          <p>{vende ? E2(`Sin tarjeta. Te avisamos el ${mesLargo(fechas.aviso)}. Si no sigues, tu página pasa a Free y no se borra nada. Seguir en Pro cuesta $${PRECIO_PRO} al mes.`, `No card. We remind you on ${fechas.aviso}. If you don’t continue, your page moves to Free and nothing is deleted. Staying on Pro costs $${PRECIO_PRO} a month.`) : null}</p>
        </div>) : null}
      {d.promoOk ? (
        <div className="lc-p8elc"><Ic n="ok" /><b>{vende ? E2(`Con ${d.promo} tienes ${len} días gratis`, `With ${d.promo} you get ${len} days free`) : E2(`Código ${d.promo} aplicado`, `Code ${d.promo} applied`)}</b><button type="button" className="lc-b2" onClick={c.quitarCodigo}>{E2("Quitar", "Remove")}</button></div>
      ) : (<>
        <div className="lc-p8codigo">
          <label className="lc-p8campo"><b>{E2("Código de promotor", "Promoter code")} <span className="lc-gris">{E2("si quieres", "optional")}</span></b><input value={escrito} onChange={(e) => c.escribir(e.target.value)} placeholder="FELLO" aria-label={E2("Código de promotor", "Promoter code")} aria-invalid={malo} /></label>
          <button type="button" className="lc-b2" disabled={!escrito} onClick={() => void c.aplicar()}>{E2("Aplicar", "Apply")}</button>
        </div>
        {malo ? <p role="alert" className="lc-p8mal">{E2("Ese código no existe o ya venció.", "That code does not exist or has expired.")}</p> : null}
      </>)}
      {/* 9e · Lo que se acepta al publicar (el mismo texto de la pantalla de hoy). */}
      <p data-acepta-publica="" className="lc-gris lc-p8pie">
        {E2("Al publicar aceptas los ", "By publishing you accept To'Latino's ")}<a href="/terminos" target="_blank" rel="noopener">{E2("Términos", "Terms")}</a>
        {E2(" y la ", " and ")}<a href="/privacidad" target="_blank" rel="noopener">{E2("Privacidad", "Privacy policy")}</a>{E2(" de To'Latino para negocios.", " for businesses.")}
      </p>
    </div>);
}
