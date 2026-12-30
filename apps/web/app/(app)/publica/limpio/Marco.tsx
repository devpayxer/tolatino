"use client";
/* El marco del recorrido (dibujo aprobado, «Publicar»): arriba volver, «Paso n de 5», «Seguir después» y la barra; abajo fijo el botón, con lo que falta dicho encima. En computadora,
   las tres zonas de siempre: los pasos, el paso y la página en vivo. */
import * as UI from "@tolatino/ui";
import { Ic } from "@tolatino/ui/limpio-cliente";
import { enFrase } from "@tolatino/ui/limpio-frase";
import type { ComponentType, ReactNode } from "react";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { SEQ } from "../logica";
import type { CtxPublica } from "../Publica";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { BusinessPreview } = UI as unknown as Record<"BusinessPreview", ComponentType<any>>;

export function Marco({ c, children }: { c: CtxPublica; children: ReactNode }) {
  const { v, es, desk, dw, st, idx, flow, H, d } = c;
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const rail = desk && dw >= 1200 && flow, vivo = desk && dw >= 960 && (flow || st === "H1");
  const DESC = [E2("Qué haces y cómo se llama", "What you do and its name"), E2("Lo propio de tu categoría", "Your category’s details"), E2("Marca y pon el precio", "Check and set the price"), E2("Dirección y horario", "Address and hours"), E2("Foto y publicar", "Photo and publish")];
  const paso = `${E2("Paso ", "Step ")}${idx + 1}${E2(" de 5", " of 5")}`;
  const sinPunto = (t: string) => t.replace(/ · /g, ", "), fin = st === "H1";
  const nota = c.note ? <p className="lc-p8falta" data-mal={c.goB.disabled ? "" : undefined}>{sinPunto(enFrase(c.note))}</p> : null;
  const boton = <button type="button" className="lc-gde" disabled={c.goB.disabled} onClick={c.goB.onClick}>{sinPunto(c.goB.label)}</button>;
  return (
    <div data-lc="" data-publica-nueva="" data-screen-label={`ONB-NEG-${st}${desk ? " · desktop" : " · móvil"}`} className="lc-p8raiz">
      <div className={`lc-p8pag${fin ? " lc-p8fin" : ""}${vivo ? " lc-p8vivo" : ""}${rail ? " lc-p8rl" : ""}`}>
        {flow ? (<>
          <div className="lc-p8cab">
            <button type="button" className="lc-red" aria-label={E2("Atrás", "Back")} onClick={c.atras}><Ic n="atras" /></button>
            {rail ? <span /> : <span className="lc-p8num"><b>{paso}</b>{d.started ? <small>{E2("Guardado", "Saved")}</small> : null}</span>}
            <button type="button" className="lc-lnk" onClick={c.salir}>{E2("Seguir después", "Continue later")}</button>
          </div>
          {rail ? null : <div className="lc-p8bar" role="progressbar" aria-valuemin={0} aria-valuemax={5} aria-valuenow={idx + 1} aria-label={paso}>{SEQ.map((x, i) => <i key={x} data-si={i <= idx ? "" : undefined} />)}</div>}
        </>) : null}
        <div className="lc-p8tres">
          {rail ? (
            <aside data-screen-label="Publica tu negocio · pasos" className="lc-p8lado">
              <ol className="lc-p8rail">{SEQ.map((x, i) => (
                <li key={x} data-si={i === idx ? "" : undefined} data-ya={i < idx ? "" : undefined}>
                  <button type="button" disabled={!c.pasos[i]?.onClick} aria-current={i === idx ? "step" : undefined} onClick={c.pasos[i]?.onClick}>
                    <span>{i < idx ? <Ic n="ok" s={17} /> : i + 1}</span><span><b>{c.NAMES[i]}</b><small>{i < idx && c.subsDone[i] ? enFrase(c.subsDone[i]) : DESC[i]}</small></span>
                  </button>
                </li>))}</ol>
            </aside>) : null}
          <main className="lc-p8cue">
            {fin ? <span className="lc-p8ok"><Ic n="ok" s={40} /></span> : null}
            {H.show ? (<div className="lc-p8tit">{H.tag ? <span className="lc-p8tag">{enFrase(H.tag)}</span> : null}<h1>{H.t}</h1>{H.s ? <p>{H.s}</p> : null}</div>) : null}
            {fin ? <div className="lc-p8abre">{boton}{nota}</div> : null}
            {children}
            {desk && !fin ? <div className="lc-p8bot">{nota}{boton}{d.started && flow ? <p className="lc-gris">{E2("Se guarda solo.", "It saves itself.")}</p> : null}</div> : null}
          </main>
          {vivo ? (
            <aside data-screen-label="Publica tu negocio · tu página en vivo" className="lc-p8lado">
              <div className="lc-p8vis">
                <div className="lc-p8visc"><small>{E2("Así te ven los vecinos", "This is how neighbors see you")}</small>{v.vende ? <span className="lc-p8tag">Pro</span> : null}</div>
                <div className="lc-p8viv"><BusinessPreview pv={c.pv} mode="page" view="pro" lang={v.lang} /></div>
                <p className="lc-gris">{st === "H1" ? E2(`Así la ven hoy los vecinos de ${v.ciudad}.`, `This is how ${v.ciudad} neighbors see it today.`) : v.vende ? E2("Se arma con lo que llenas. Así te verán los vecinos con Pro.", "It builds as you fill it in. This is how neighbors will see you with Pro.") : E2("Se arma con lo que llenas. Así te verán los vecinos.", "It builds as you fill it in. This is how neighbors will see you.")}</p>
              </div>
            </aside>) : null}
        </div>
      </div>
      {desk || fin ? null : <div className="lc-p8barra">{nota}{boton}</div>}
      {c.toastT ? <div role="status" className="lc-avi lc-p8avisa">{c.toastT}</div> : null}
    </div>);
}
