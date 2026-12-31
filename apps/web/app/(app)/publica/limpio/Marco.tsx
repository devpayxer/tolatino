"use client";
/* El marco del recorrido (dibujo aprobado, «Publicar»): arriba volver, «Paso n de 5», «Seguir después» y la barra; abajo fijo el botón, con lo que falta dicho encima. En computadora,
   las tres zonas de siempre: los pasos, el paso y la página en vivo. */
import { Ic } from "@tolatino/ui/limpio-cliente";
import { enFrase } from "@tolatino/ui/limpio-frase";
import { useEffect, useState, type ReactNode } from "react";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { panelDe, SEQ } from "../logica";
import type { CtxPublica } from "../Publica";
import { Tarjeta } from "./Tarjeta";

/* Lo que falta, dicho como en el dibujo (la clave es la nota de ../Publica.tsx); lo que el dibujo no trae sale con su texto de siempre. */
const FALTA = (E2: (a: string, b: string) => string): Record<string, string> => ({
  "ELIGE TU CATEGORÍA": E2("Escoge lo que haces", "Choose what you do"), "ELIGE QUÉ HACES": E2("Escoge lo que haces", "Choose what you do"), "FALTA EL NOMBRE": E2("Escribe el nombre de tu negocio", "Type your business name"), "DINOS SI ES TUYO": E2("Dinos si ese negocio es tuyo", "Tell us if that business is yours"),
  "MARCA AL MENOS UNO": E2("Marca al menos una cosa", "Check at least one thing"), "ELIGE EL NEGOCIO": E2("Escoge en qué negocio", "Choose the business"), "FALTA LA DIRECCIÓN": E2("Escribe la dirección", "Type the address"), "FALTA TU PUNTO BASE": E2("Escribe la dirección", "Type the address"),
  "ACEPTA LA LÍNEA DE LEYES DE COMIDA": E2("Falta aceptar la ley de comida", "You still need to accept the food law"), "FALTA TU FOTO": E2("Falta una foto", "A photo is missing"),
});
const EN: Record<string, string> = { "PICK YOUR CATEGORY": "ELIGE TU CATEGORÍA", "PICK WHAT YOU DO": "ELIGE QUÉ HACES", "NAME MISSING": "FALTA EL NOMBRE", "TELL US IF IT’S YOURS": "DINOS SI ES TUYO", "CHECK AT LEAST ONE": "MARCA AL MENOS UNO", "PICK THE BUSINESS": "ELIGE EL NEGOCIO", "ADDRESS MISSING": "FALTA LA DIRECCIÓN", "HOME BASE MISSING": "FALTA TU PUNTO BASE", "ACCEPT THE FOOD LAWS LINE": "ACEPTA LA LÍNEA DE LEYES DE COMIDA", "PHOTO MISSING": "FALTA TU FOTO" };

export function Marco({ c, children }: { c: CtxPublica; children: ReactNode }) {
  const { es, desk, dw, st, idx, flow, d } = c;
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const rail = desk && dw >= 1200 && flow, vivo = desk && dw >= 960 && (flow || st === "H1");
  const DESC = [E2("Qué haces y cómo se llama", "What you do and its name"), E2("Lo propio de tu categoría", "Your category’s details"), E2("Marca y pon el precio", "Check and set the price"), E2("Dirección y horario", "Address and hours"), E2("Foto y publicar", "Photo and publish")];
  const NOMBRE = [E2("Tu negocio", "Your business"), E2("Cómo trabajas", "How you work"), E2("Lo que vendes", "What you sell"), E2("Dónde y cuándo", "Where and when"), E2("Tu página", "Your page")];
  const paso = `${E2("Paso ", "Step ")}${idx + 1}${E2(" de 5", " of 5")}`;
  const fin = st === "H1", nada = st === "F1" && !!d.cover; // con la foto puesta, un botón apagado es que se está publicando
  const TITULO: Partial<Record<typeof st, [string, string]>> = {
    B1: [E2("¿Qué haces?", "What do you do?"), ""], E1: [E2("¿Dónde atiendes?", "Where do you work?"), ""],
    F1: [E2("Tu página", "Your page"), E2("Con una foto ya puedes publicar. La primera es tu portada.", "One photo is enough to publish. The first one is your cover.")],
    H1: [c.H.t, `${c.publicado?.minutos && c.publicado.minutos <= 30 ? E2(`Te tomó ${c.publicado.minutos} ${c.publicado.minutos === 1 ? "minuto" : "minutos"}. `, `It took you ${c.publicado.minutos} minute${c.publicado.minutos === 1 ? "" : "s"}. `) : ""}${E2("Los vecinos ya te pueden encontrar.", "Neighbors can already find you.")}`],
  };
  // Sin sugeridos o con lo que se agrega en el panel, vale el texto de siempre: el del dibujo promete una lista.
  if (st === "D1" && c.H.s && !/Agregar otro|Add another/.test(c.H.s) && !panelDe(d)) TITULO.D1 = [c.H.t, E2("Es lo que más se pide de lo tuyo. Marca lo que haces", "It’s what people ask for most. Check what you do") + (c.conCat ? E2(". El precio lo pones en tu panel, y ahí sale en tu página.", ". You set the price in your dashboard, and then it shows on your page.") : E2(" y pon tu precio.", " and set your price."))];
  const [t, s] = TITULO[st] ?? [c.H.t, c.H.s];
  // Como en el dibujo, «Seguir» siempre se toca: si falta algo, lo dice encima del botón.
  const [dicho, setDicho] = useState(false), falta = c.goB.disabled && !nada && c.note ? c.note : "", par = FALTA(E2)[EN[falta] ?? falta];
  useEffect(() => setDicho(false), [st, d]);
  const toca = () => { if (!falta) return c.goB.onClick(); setDicho(true); setTimeout(() => document.querySelector(".lc-p8dup,[data-falta]")?.scrollIntoView({ block: "center", behavior: "smooth" }), 60); };
  const nota = dicho && falta ? <p role="alert" className="lc-p8falta" data-mal="">{par ? par : enFrase(falta.replace(/ · /g, ", "))}</p> : null;
  const boton = <button type="button" className="lc-gde" disabled={c.goB.disabled && !falta} onClick={toca}>{fin ? E2("Abrir mi panel", "Open my dashboard") : st !== "F1" ? E2("Seguir", "Continue") : c.goB.disabled && nada ? E2("Publicando", "Publishing") : E2("Publicar mi negocio", "Publish my business")}</button>;
  return (
    <div data-lc="" data-publica-nueva="" data-screen-label={`ONB-NEG-${st}${desk ? " · desktop" : " · móvil"}`} className="lc-p8raiz">
      <div className={`lc-p8pag${fin ? " lc-p8fin" : ""}${vivo ? " lc-p8vivo" : ""}${rail ? " lc-p8rl" : ""}`}>
        {flow ? (<>
          <div className="lc-p8cab">
            <button type="button" className="lc-red" aria-label={E2("Atrás", "Back")} onClick={c.atras}><Ic n="atras" /></button>
            {rail ? <span /> : <span className="lc-p8num"><b>{paso}</b></span>}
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
                    <span>{i < idx ? <Ic n="ok" s={17} /> : i + 1}</span><span><b>{NOMBRE[i]}</b><small>{DESC[i]}</small></span>
                  </button>
                </li>))}</ol>
            </aside>) : null}
          <main className="lc-p8cue">
            {fin ? <span className="lc-p8ok"><Ic n="ok" s={40} /></span> : null}
            {c.H.show ? <div className="lc-p8tit"><h1>{t}</h1>{s ? <p>{s}</p> : null}</div> : null}
            {fin ? <div className="lc-p8abre">{boton}{nota}</div> : null}
            {children}
            {desk && !fin ? <div className="lc-p8bot">{nota}{boton}{flow ? <p className="lc-gris">{E2("Se guarda solo.", "It saves itself.")}</p> : null}</div> : null}
          </main>
          {vivo ? (
            <aside data-screen-label="Publica tu negocio · tu página en vivo" className="lc-p8lado">
              <div className="lc-p8vis">
                <div className="lc-p8visc"><small>{E2("Así te ven los vecinos", "This is how neighbors see you")}</small></div>
                <Tarjeta pv={c.pv} d={d} es={es} />
              </div>
            </aside>) : null}
        </div>
      </div>
      {desk || fin ? null : <div className="lc-p8barra">{nota}{boton}</div>}
      {c.toastT ? <div role="status" className="lc-avi lc-p8avisa">{c.toastT}</div> : null}
    </div>);
}
