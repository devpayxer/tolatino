"use client";
/* D1 de Auto y de catálogo: los sugeridos por especialidad, sin precio (se pone en el panel), y lo propio en una hoja. Las reglas siguen en ../PasosAuto.tsx. */
import { Hoja, Ic } from "@tolatino/ui/limpio-cliente";
import { enFrase } from "@tolatino/ui/limpio-frase";
import { useState } from "react";
import { dosIdiomas } from "@/lib/dos-idiomas";
import type { CtxD1Auto } from "../PasosAuto";

export function Paso3Auto({ es, cargando, grupos, cust, add, setAdd, addOk, agregar, tog, quitar }: CtxD1Auto) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const [hoja, setHoja] = useState(false);
  if (cargando) return <div data-screen-label="ONB-NEG-D1 · lo que vendes" className="lc-p8d1"><p role="status" className="lc-gris">{E2("Cargando los servicios de tu especialidad…", "Loading your specialty’s services…")}</p></div>;
  const sumar = () => { if (!addOk) return; agregar(); setHoja(false); };
  return (
    <div data-screen-label="ONB-NEG-D1 · lo que vendes" className="lc-p8d1">
      {grupos.map((g) => (
        <section key={g.id}>
          {grupos.length > 1 ? <div className="lc-p8cta lc-p8grupo"><h2>{enFrase(g.nombre)}</h2></div> : null}
          {!g.filas.length ? <p className="lc-gris lc-p8pie">{E2("Todavía no hay sugerencias para esta especialidad: agrega lo tuyo abajo.", "No suggestions for this specialty yet: add your own below.")}</p> : null}
          <div className="lc-p8lis">
            {g.filas.map((t) => (
              <div key={t.id} data-si={t.on ? "" : undefined}>
                <div>
                  <div role="checkbox" aria-checked={t.on} tabIndex={0} className="lc-p8marca" onClick={() => tog(t.id)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); tog(t.id); } }}>
                    <i>{t.on ? <Ic n="ok" s={17} /> : null}</i>
                    <span>
                      <b>{es ? t.n[0] : t.n[1]}</b>
                      {t.permiso ? <small>{E2(`Necesitas: ${t.permiso[0]}.${t.on ? " Lo mandas a verificar en tu panel; hasta entonces no sale ni se vende." : ""}`, `You need: ${t.permiso[1]}.${t.on ? " Send it for verification in your dashboard; until then it does not show or get sold." : ""}`)}</small> : null}
                      {t.permiso ? <em>{E2("Pide permiso", "Permit needed")}</em> : null}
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
                <div className="lc-p8marca"><i data-si=""><Ic n="ok" s={17} /></i><span><b>{x.n}</b></span></div>
                <button type="button" className="lc-red lc-p8fuera" aria-label={E2("Quitar", "Remove")} onClick={() => quitar(i)}><Ic n="x" s={18} /></button>
              </div>
            </div>))}
        </div>) : null}
      <button type="button" className="lc-b2 lc-p8anc" onClick={() => setHoja(true)}><Ic n="mas" s={19} />{E2("Agregar otro", "Add another")}</button>
      <p className="lc-gris lc-p8pie">{E2("Lo que pide licencia o permiso no sale en esta lista. Lo agregas después, desde tu panel.", "Anything that needs a license or a permit is not on this list. You add it later, from your dashboard.")}</p>
      {hoja ? (
        <Hoja t={E2("Agregar", "Add")} cerrarL={E2("Cerrar", "Close")} onCerrar={() => setHoja(false)}
          pie={<button type="button" className="lc-gde" disabled={!addOk} onClick={sumar}>{E2("Agregar", "Add")}</button>}>
          <label className="lc-p8campo"><b>{E2("Nombre", "Name")}</b><input autoFocus placeholder={E2("Como lo llaman tus clientes", "What your customers call it")} value={add} onChange={(e) => setAdd(e.target.value.slice(0, 60))} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); sumar(); } }} aria-label={E2("Otro servicio", "Another service")} /></label>
        </Hoja>) : null}
    </div>);
}
