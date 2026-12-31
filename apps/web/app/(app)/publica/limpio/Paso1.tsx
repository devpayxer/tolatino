"use client";
/* B1 · ¿Qué haces?: buscar, la rejilla con las categorías que hoy se ofrecen, hasta 3 cosas que haces, el nombre y si ya existe. Las reglas siguen en ../PasosBC.tsx. */
import { Hoja, Ic } from "@tolatino/ui/limpio-cliente";
import { TOPE_SUBS } from "@/lib/especialidades-comun";
import { useContext, useState } from "react";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { cap, TILES, X } from "../logica";
import type { CtxB1 } from "../PasosBC";
import { Dibujos } from "./dib";

const llano = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

export function Paso1({ d, up, ui, setUi, es, dup, onClaim, q, res, cats, top, extra, todas, phNombre, setCat, togSub, elegir, cambiar }: CtxB1) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), dib = useContext(Dibujos);
  const [otra, setOtra] = useState(false), [qo, setQo] = useState("");
  const nombreCat = (k: string) => { const t = TILES.find((x) => x[0] === k); if (t) return es ? t[1] : t[2]; const c = X.cat(k); return c ? (es ? c[1] : c[2]) : ""; };
  const subs = d.subs || [], buscando = res.length > 0;
  return (
    <div data-screen-label="ONB-NEG-B1 · tu negocio" className="lc-p8b1">
      <div className="lc-p8bus">
        <Ic n="lupa" s={20} />
        <input data-foco="caja" value={q} onChange={(e) => setUi({ q: e.target.value.slice(0, 40) })} placeholder={E2("Barbería, taller, panadería", "Barbershop, auto shop, bakery")} aria-label={E2("¿Qué haces?", "What do you do?")} />
        {q ? <button type="button" className="lc-red" aria-label={E2("Borrar", "Clear")} onClick={() => setUi({ q: "" })}><Ic n="x" s={18} /></button> : null}
      </div>
      {buscando ? (
        <div className="lc-p8res">
          {res.map((r, i) => (
            <button key={i} type="button" className="lc-p8fila" onClick={() => elegir(r)}>
              <span className="lc-p8ci">{dib[r.cat]}</span><span><b>{es ? cap(r.sub) : r.en}</b><small>{nombreCat(r.cat)}</small></span><Ic n="mas" s={20} />
            </button>))}
        </div>) : null}
      {q.trim().length >= 2 && !buscando ? <p className="lc-gris lc-p8nada">{E2("No lo encontramos. Elige tu categoría abajo y búscalo en «Buscar otra».", "We could not find it. Pick your category below and look under “Search another”.")}</p> : null}
      {buscando ? null : d.cat ? (
        <div className="lc-p8elc">{dib[d.cat]}<b>{nombreCat(d.cat)}</b><button type="button" className="lc-b2" onClick={cambiar}>{E2("Cambiar", "Change")}</button></div>
      ) : (
        <div className="lc-p8cats">
          {cats.map((k) => <button key={k[0]} type="button" onClick={() => setCat(k[0]!)}><i>{dib[k[0]!]}</i><span>{nombreCat(k[0]!)}</span></button>)}
        </div>)}
      {d.cat && !buscando ? (<>
        <h2>{E2("¿Qué haces en ", "What do you do in ")}{nombreCat(d.cat)}?</h2>
        <p className="lc-gris lc-p8cta"><span>{E2(`Hasta ${TOPE_SUBS}. Así te encuentran.`, `Up to ${TOPE_SUBS}. That’s how they find you.`)}</span>{subs.length ? <b>{subs.length}{E2(` de ${TOPE_SUBS}`, ` of ${TOPE_SUBS}`)}</b> : null}</p>
        <div className="lc-p8opps">
          {extra.concat(top).map((t) => { const si = subs.includes(t[2]!); return <button key={t[2]} type="button" className={`lc-opp${si ? " lc-si" : ""}`} aria-pressed={si} onClick={() => togSub(t[2]!)}>{es ? t[0] : t[1]}</button>; })}
        </div>
        <button type="button" className="lc-lnk" onClick={() => { setQo(""); setOtra(true); }}><Ic n="lupa" s={18} />{E2("Buscar otra", "Search another")}</button>
        <label className="lc-p8campo">
          <b>{E2("El nombre de tu negocio", "Your business name")}</b>
          <input value={d.name || ""} onChange={(e) => { up({ name: e.target.value.slice(0, 48) }); if (ui.dupOk) setUi({ dupOk: false }); }} placeholder={phNombre} autoComplete="organization" aria-label={E2("Nombre del negocio", "Business name")} />
          <small>{E2("Así sale en la búsqueda y en tu página.", "This is how it shows in search and on your page.")}</small>
        </label>
        {dup && !ui.dupOk ? (
          <div className="lc-p8dup">
            <span className="lc-p8ci">{dib[d.cat]}</span>
            <div>
              <b>{E2(`Ya hay un «${dup.name}» en To’Latino. ¿Es tuyo?`, `There is already a “${dup.name}” on To’Latino. Is it yours?`)}</b>
              <div><button type="button" className="lc-b1" onClick={onClaim}>{E2("Es mío, recuperarlo", "It’s mine, claim it")}</button><button type="button" className="lc-b2" onClick={() => setUi({ dupOk: true })}>{E2("Es otro negocio", "It’s a different one")}</button></div>
            </div>
          </div>) : null}
      </>) : null}
      {otra ? (
        <Hoja t={E2("Busca lo que haces", "Search what you do")} cerrarL={E2("Cerrar", "Close")} onCerrar={() => setOtra(false)}>
          <div className="lc-p8bus"><Ic n="lupa" s={20} /><input data-foco="caja" autoFocus value={qo} onChange={(e) => setQo(e.target.value)} placeholder={E2("Busca lo que haces", "Search what you do")} aria-label={E2("Busca lo que haces", "Search what you do")} /></div>
          {(() => { const L = todas.filter((t) => llano(`${t[0]} ${t[1]}`).includes(llano(qo))).slice(0, 60); return L.length ? L.map((t) => (
            <label key={t[2]} className="lc-opc"><input type="checkbox" checked={subs.includes(t[2]!)} onChange={() => togSub(t[2]!)} /><span>{es ? t[0] : t[1]}</span></label>
          )) : null; })()}
          <p className="lc-gris lc-p8nada">{E2("No está en la lista. Elige la más parecida.", "Not on the list. Pick the closest one.")}</p>
        </Hoja>) : null}
    </div>);
}
