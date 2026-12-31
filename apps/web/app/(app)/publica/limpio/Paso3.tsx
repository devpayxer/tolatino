"use client";
/* D1 · Lo que vendes: la lista sugerida con su precio, lo propio en una hoja, y el aviso de lo que se agrega en el panel. Las reglas siguen en ../PasosDE.tsx. */
import { Hoja, Ic } from "@tolatino/ui/limpio-cliente";
import { useContext } from "react";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { CampoDineroLf } from "@tolatino/ui/limpio-formas";
import { cajaDinero } from "@/lib/dinero-comun";
import { hayRetenidas, precioFrase } from "../logica";
import type { CtxD1 } from "../PasosDE";
import { Dibujos } from "./dib";

export function Paso3({ d, es, R, on, enPanel, add, setAdd, addOk, agregar, volver, setRow, ponPropio, quitarPropio }: CtxD1) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), dib = useContext(Dibujos);
  const mal = (p: unknown) => { const m = precioFrase(p); return m ? <p role="alert" className="lc-p8mal">{es ? m.es : m.en}</p> : null; };
  const precio = (val: string, pon: (v: string) => void) => {
    const c = cajaDinero(E2, { k: E2("Precio", "Price"), val, cero: true, onChange: pon });
    return (
      <div className="lc-p8pre">
        <CampoDineroLf k={c.k} val={val} onChange={c.onChange} leido={null} />
      </div>);
  };
  if (enPanel) return (
    <div data-screen-label="ONB-NEG-D1 · en tu panel" className="lc-p8pan">
      {d.cat ? dib[d.cat] : null}<h2>{E2(enPanel.t[0], enPanel.t[1])}</h2><p className="lc-gris">{E2(enPanel.s[0], enPanel.s[1])}</p>
    </div>);
  return (
    <div data-screen-label="ONB-NEG-D1 · lo que vendes" className="lc-p8d1">
      {Object.keys(d.sel || {}).length && !on ? <button type="button" className="lc-lnk" onClick={volver}>{E2("Volver a la lista sugerida", "Back to the suggested list")}</button> : null}
      <div className="lc-p8lis">
        {R.map((r) => { const free = r.u === "gratis"; return (
          <div key={r.key} data-si={r.on ? "" : undefined}>
            <div>
              <div role="checkbox" aria-checked={r.on} tabIndex={0} className="lc-p8marca" onClick={() => setRow(r.key, { on: !r.on })} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setRow(r.key, { on: !r.on }); } }}>
                <i>{r.on ? <Ic n="ok" s={17} /> : null}</i>
                <span><b>{r.n[es ? 0 : 1]}</b>{r.flag ? <em>{E2("Revisa", "Check")}</em> : null}</span>
              </div>
              {free ? <b className="lc-p8gratis">{E2("Gratis", "Free")}</b> : r.on ? precio(r.praw != null ? String(r.praw) : r.p > 0 ? String(r.p) : "", (p) => setRow(r.key, { p, on: true, flag: false })) : null}
            </div>
            {r.on && !free ? mal(r.praw) : null}
          </div>); })}
        {(d.cust || []).map((x, i) => (
          <div key={"c" + i} data-si="">
            <div>
              <div className="lc-p8marca"><i data-si=""><Ic n="ok" s={17} /></i><span><b>{x.n}</b></span></div>
              {precio(String(x.p), (v) => ponPropio(i, v))}
              <button type="button" className="lc-red lc-p8fuera" aria-label={E2("Quitar", "Remove")} onClick={() => quitarPropio(i)}><Ic n="x" s={18} /></button>
            </div>
            {mal(x.p)}
          </div>))}
      </div>
      <button type="button" className="lc-b2 lc-p8anc" onClick={() => setAdd({ ...add, open: true })}><Ic n="mas" s={19} />{E2("Agregar otro", "Add another")}</button>
      {hayRetenidas(d) ? <p data-retenidas="1" className="lc-gris lc-p8pie">{!R.length ? E2("Para lo tuyo todavía no tenemos sugerencias. Lo que pide licencia, permiso o revisión legal se agrega después, desde tu panel.", "We have no suggestions for your type of business yet. Anything that needs a license, a permit or a legal review is added later, from your dashboard.") : E2("Lo que pide licencia o permiso no sale en esta lista. Lo agregas después, desde tu panel.", "Anything that needs a license or a permit is not on this list. You add it later, from your dashboard.")}</p> : null}
      {add.open ? (
        <Hoja t={E2("Agregar", "Add")} cerrarL={E2("Cerrar", "Close")} onCerrar={() => setAdd({ ...add, open: false })}
          pie={<button type="button" className="lc-gde" disabled={!addOk} onClick={agregar}>{E2("Agregar", "Add")}</button>}>
          <label className="lc-p8campo"><b>{E2("Nombre", "Name")}</b><input autoFocus value={add.n} onChange={(e) => setAdd({ ...add, n: e.target.value.slice(0, 60) })} placeholder={E2("Como lo llaman tus clientes", "What your customers call it")} aria-label={E2("Nombre", "Name")} /></label>
          {(() => { const c = cajaDinero(E2, { k: E2("Precio", "Price"), val: add.p, cero: true, max: 1_000_000, onChange: (p) => setAdd({ ...add, p }) }); return (
            <><p className="lc-p8campo lc-p8solo"><b>{E2("Precio en dólares", "Price in dollars")} <span className="lc-gris">{E2("si quieres", "optional")}</span></b></p><CampoDineroLf k={c.k} val={add.p} onChange={c.onChange} leido={c.leido} ph="15" ayuda={c.leido?.ok ? c.leido.t : undefined} /></>); })()}
        </Hoja>) : null}
    </div>);
}
