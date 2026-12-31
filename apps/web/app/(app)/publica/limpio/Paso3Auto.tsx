"use client";
/* D1 de Auto y de catálogo: los sugeridos por especialidad, sin precio (se pone en el panel), y lo propio en una hoja. Las reglas siguen en ../PasosAuto.tsx. */
import { Hoja, Ic } from "@tolatino/ui/limpio-cliente";
import { enFrase } from "@tolatino/ui/limpio-frase";
import { useState } from "react";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { TOPE_ALTA } from "@/lib/onb/alta-auto-comun";
import { durL } from "../logica";
import type { CtxD1Auto } from "../PasosAuto";

export function Paso3Auto({ es, cargando, gen, total, grupos, cust, add, setAdd, addOk, agregar, tog, quitar }: CtxD1Auto) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const [hoja, setHoja] = useState(false);
  if (cargando) return <div data-screen-label="ONB-NEG-D1 · lo que vendes" className="lc-p8d1"><p role="status" className="lc-gris">{E2("Cargando los servicios de tu especialidad…", "Loading your specialty’s services…")}</p></div>;
  const otro = gen ? E2("Otro que ofreces", "Something else you offer") : E2("Otro servicio que haces", "Another service you do");
  const sumar = () => { if (!addOk) return; agregar(); setHoja(false); };
  return (
    <div data-screen-label="ONB-NEG-D1 · lo que vendes" className="lc-p8d1">
      <p className="lc-p8nota"><Ic n="ayu" s={19} /><span>{gen ? E2("Marca lo que ofreces. En tu panel le pones el precio o lo marcas «Gratis»: hasta entonces no sale en tu página ni se vende.", "Check what you offer. In your dashboard you set the price or mark it “Free”: until then it does not show on your page or get sold.") : E2("Marca lo que haces. El precio lo pones en tu panel: hasta entonces el servicio no sale en tu página ni se reserva.", "Check what you do. You set the price in your dashboard: until then the service does not show on your page or get booked.")}</span></p>
      <div className="lc-p8cta lc-p8cuenta"><small className="lc-gris">{E2(`${total} ${total === 1 ? "marcado" : "marcados"}, hasta ${TOPE_ALTA}`, `${total} checked, up to ${TOPE_ALTA}`)}</small></div>
      {grupos.map((g) => (
        <section key={g.id}>
          <div className="lc-p8cta lc-p8grupo"><h2>{enFrase(g.nombre)}</h2><small className="lc-gris">{g.filas.length}</small></div>
          {!g.filas.length ? <p className="lc-gris lc-p8pie">{E2("Todavía no hay sugerencias para esta especialidad: agrega lo tuyo abajo.", "No suggestions for this specialty yet: add your own below.")}</p> : null}
          <div className="lc-p8lis">
            {g.filas.map((t) => (
              <div key={t.id} data-si={t.on ? "" : undefined}>
                <div>
                  <div role="checkbox" aria-checked={t.on} tabIndex={0} className="lc-p8marca" onClick={() => tog(t.id)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); tog(t.id); } }}>
                    <i>{t.on ? <Ic n="ok" s={17} /> : null}</i>
                    <span>
                      <b>{es ? t.n[0] : t.n[1]}</b>
                      {t.dur ? <small>{enFrase(durL(t.dur))}</small> : null}
                      {t.permiso ? <small>{E2(`Necesitas: ${t.permiso[0]}.${t.on ? " Lo mandas a verificar en tu panel; hasta entonces no sale ni se vende." : ""}`, `You need: ${t.permiso[1]}.${t.on ? " Send it for verification in your dashboard; until then it does not show or get sold." : ""}`)}</small> : null}
                      {t.permiso ? <em>{E2("Pide permiso", "Permit needed")}</em> : t.on ? <em>{E2("Precio después", "Price later")}</em> : null}
                    </span>
                  </div>
                </div>
              </div>))}
          </div>
        </section>))}
      {cust.length ? (
        <div className="lc-p8lis">
          {cust.map((x, i) => (
            <div key={"c" + i} data-si="">
              <div>
                <div className="lc-p8marca"><i data-si=""><Ic n="ok" s={17} /></i><span><b>{x.n}</b><small>{E2("Agregado por ti", "Added by you")}</small></span></div>
                <button type="button" className="lc-red lc-p8fuera" aria-label={E2("Quitar", "Remove")} onClick={() => quitar(i)}><Ic n="x" s={18} /></button>
              </div>
            </div>))}
        </div>) : null}
      <button type="button" className="lc-b2 lc-p8anc" onClick={() => setHoja(true)}><Ic n="mas" s={19} />{E2("Agregar otro", "Add another")}</button>
      {hoja ? (
        <Hoja t={E2("Agregar", "Add")} cerrarL={E2("Cerrar", "Close")} onCerrar={() => setHoja(false)}
          pie={<button type="button" className="lc-gde" disabled={!addOk} onClick={sumar}>{E2("Agregar", "Add")}</button>}>
          <label className="lc-p8campo"><b>{otro}</b><input autoFocus value={add} onChange={(e) => setAdd(e.target.value.slice(0, 60))} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); sumar(); } }} aria-label={E2("Otro servicio", "Another service")} /></label>
        </Hoja>) : null}
    </div>);
}
