"use client";
/* B1 · ¿Qué haces?: buscar, la rejilla con las categorías que hoy se ofrecen, hasta 3 cosas que haces, el nombre y si ya existe. Las reglas siguen en ../PasosBC.tsx. */
import { Hoja, Ic } from "@tolatino/ui/limpio-cliente";
import { TOPE_SUBS } from "@/lib/especialidades-comun";
import { useContext, useState } from "react";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { cap, TILES, X } from "../logica";
import type { CtxB1 } from "../PasosBC";
import { Dibujos, Nombres } from "./dib";

const llano = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

export function Paso1({ d, up, ui, setUi, es, dup, onClaim, q, res, cats, top, extra, todas, phNombre, setCat, togSub, elegir, cambiar }: CtxB1) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), dib = useContext(Dibujos), nombres = useContext(Nombres);
  const [otra, setOtra] = useState(false), [qo, setQo] = useState("");
  const nombreCat = (k: string) => { const n = nombres.find((x) => x.id === k); if (n) return n.l; const t = TILES.find((x) => x[0] === k); if (t) return es ? t[1] : t[2]; const c = X.cat(k); return c ? (es ? c[1] : c[2]) : ""; };
  const lugar = (k: string) => { const i = nombres.findIndex((x) => x.id === k); return i < 0 ? nombres.length : i; }, enOrden = [...cats].sort((a, b) => lugar(a[0]!) - lugar(b[0]!));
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
      {q.trim().length >= 2 && !buscando ? <p className="lc-gris lc-p8nada">{E2("No lo encontramos. Escoge tu categoría abajo y búscalo en «Otra».", "We could not find it. Pick your category below and look under “Another”.")}</p> : null}
      {buscando ? null : d.cat ? (
        <div className="lc-p8elc">{dib[d.cat]}<b>{nombreCat(d.cat)}</b><button type="button" className="lc-b2" onClick={cambiar}>{E2("Cambiar", "Change")}</button></div>
      ) : (
        <div className="lc-p8cats">
          {enOrden.map((k) => <button key={k[0]} type="button" onClick={() => setCat(k[0]!)}><i>{dib[k[0]!]}</i><span>{nombreCat(k[0]!)}</span></button>)}
        </div>)}
      {d.cat && !buscando ? (<>
        <h2>{E2("¿Qué haces en ", "What do you do in ")}{nombreCat(d.cat)}?</h2>
        <p className="lc-gris">{E2(`Hasta ${TOPE_SUBS}. Así te encuentran.`, `Up to ${TOPE_SUBS}. That’s how they find you.`)}</p>
        <div className="lc-p8opps">
          {extra.concat(top).map((t) => { const si = subs.includes(t[2]!); return <button key={t[2]} type="button" className={`lc-opp${si ? " lc-si" : ""}`} aria-pressed={si} onClick={() => togSub(t[2]!)}>{es ? t[0] : t[1]}</button>; })}
        </div>
        {todas.length > top.length ? <button type="button" className="lc-lnk" onClick={() => { setQo(""); setOtra(true); }}><Ic n="lupa" s={18} />{E2("Buscar otra", "Search another")}</button> : null}
        <label className="lc-p8campo">
          <b>{E2("El nombre de tu negocio", "Your business name")}</b>
          <input value={d.name || ""} onChange={(e) => { up({ name: e.target.value.slice(0, 48) }); if (ui.dupOk) setUi({ dupOk: false }); }} placeholder={phNombre} autoComplete="organization" aria-label={E2("Nombre del negocio", "Business name")} />
        </label>
        {dup && !ui.dupOk ? (
          <div className="lc-p8dup">
            <span className="lc-p8ci">{dib[d.cat]}</span>
            <div>
              <b>{E2(`Ya hay un «${dup.name}» en To'Latino`, `There is already a “${dup.name}” on To'Latino`)}</b><small>{E2("¿Es tuyo?", "Is it yours?")}</small>
              <div><button type="button" className="lc-b1" onClick={onClaim}>{E2("Es mío", "It’s mine")}</button><button type="button" className="lc-b2" onClick={() => setUi({ dupOk: true })}>{E2("Es otro negocio", "It’s a different one")}</button></div>
            </div>
          </div>) : null}
      </>) : null}
      {otra ? (
        <Hoja t={E2("Busca lo que haces", "Search what you do")} cerrarL={E2("Cerrar", "Close")} onCerrar={() => setOtra(false)}>
          <div className="lc-p8bus"><Ic n="lupa" s={20} /><input data-foco="caja" autoFocus value={qo} onChange={(e) => setQo(e.target.value)} placeholder={E2("Escribe", "Type")} aria-label={E2("Busca lo que haces", "Search what you do")} /></div>
          {(() => { const L = todas.filter((t) => llano(`${t[0]} ${t[1]}`).includes(llano(qo))).slice(0, 60); return L.length ? L.map((t) => (
            <label key={t[2]} className="lc-opc"><input type="checkbox" checked={subs.includes(t[2]!)} onChange={() => togSub(t[2]!)} /><span>{es ? t[0] : t[1]}</span></label>
          )) : null; })()}
          <p className="lc-gris lc-p8nada">{E2("¿No está? Escoge la más parecida.", "Not there? Choose the closest one.")}</p>
        </Hoja>) : null}
    </div>);
}
