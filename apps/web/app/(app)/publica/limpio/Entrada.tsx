"use client";
/* A1 · La entrada: «Empezar» y el teléfono en una hoja (mismos manejadores que ../Publica.tsx: teléfono, código, nombre, reenviar, errores); con cuenta, seguir o borrar el
   borrador, o publicar otro. */
import * as UI from "@tolatino/ui";
import { Hoja, Ic } from "@tolatino/ui/limpio-cliente";
import { enFrase } from "@tolatino/ui/limpio-frase";
import { useRouter } from "next/navigation";
import { useState, type ComponentType } from "react";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { dig, fmtPh, SEQ } from "../logica";
import type { CtxPublica } from "../Publica";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { BusinessPreview } = UI as unknown as Record<"BusinessPreview", ComponentType<any>>;

export function Entrada({ c }: { c: CtxPublica }) {
  const { v, es, desk, d, ui, setUi, usuario, publicado, H, goB, alt, ph, cd } = c;
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const router = useRouter(), [hoja, setHoja] = useState(false);
  const anonimo = !usuario && !ui.back, abierta = anonimo && (hoja || ui.codeSent || ui.needName);
  const cerrar = () => { setHoja(false); if (ui.codeSent || ui.needName) c.atras(); else setUi({ err: null }); };
  const idxU = Math.max(0, (SEQ as readonly string[]).indexOf(d.last));
  const cuerpoPag = (): React.ReactNode => {
    if (ui.back) return (
      <div className="lc-p8volv">
        <span className="lc-p8ini">{(ui.bkName[0] || "T").toUpperCase()}</span>
        <h1>{E2("Qué bueno verte de nuevo, ", "Good to see you again, ")}{ui.bkName}.</h1>
        <p className="lc-gris">{E2("Entrando…", "Signing in…")}</p>
      </div>);
    const t = anonimo ? E2("Publica tu negocio en 5 minutos", "List your business in 5 minutes") : H.t;
    const s = anonimo ? E2("Los vecinos te encuentran y te escriben desde el primer día.", "Neighbors find you and message you from day one.")
      : publicado ? H.s : `${d.name || E2("Tu negocio", "Your business")}, ${E2("paso ", "step ")}${idxU + 1}${E2(" de 5", " of 5")}. ${H.s}`;
    return (
      <div className="lc-p8eg">
        <div className="lc-p8cue" data-screen-label="ONB-NEG-A1 · entrada">
          {!anonimo && H.tag ? <span className="lc-p8tag">{enFrase(H.tag)}</span> : null}
          <h1>{t}</h1><p className="lc-p8sub1">{s}</p>
          {anonimo ? <button type="button" className="lc-gde" onClick={() => setHoja(true)}>{E2("Empezar", "Start")}</button>
            : <button type="button" className="lc-gde" disabled={goB.disabled} onClick={goB.onClick}>{goB.label}</button>}
          {!anonimo && alt ? <button type="button" className="lc-b2 lc-p8anc" disabled={ui.busy} onClick={alt.onClick}>{alt.label}</button> : null}
          {!anonimo && ui.err ? <p role="alert" className="lc-err">{ui.err}</p> : null}
          {anonimo && d.started && d.cat ? <p className="lc-p8neo">{E2(`«${d.name || "Tu negocio"}» está guardado. Entra para seguir donde lo dejaste.`, `“${d.name || "Your business"}” is saved. Sign in to pick up where you left off.`)}</p> : null}
          {!publicado ? (
            <ul className="lc-p8pun">
              {[...(v.vende ? [E2("Pro 30 días gratis, sin tarjeta", "Pro free for 30 days, no card")] : []), E2("Publicas con lo mínimo; lo demás, después", "Publish the basics; finish later"), E2("Un solo teléfono para tu cuenta y tu negocio", "One phone for your account and your business")]
                .map((x) => <li key={x}><Ic n="ok" s={20} />{x}</li>)}
            </ul>) : null}
          {anonimo ? <p className="lc-p8leg">{E2("Al seguir aceptas los Términos y la Privacidad de To'Latino para negocios. Nunca te pedimos tu estatus ni tu seguro social.", "By continuing you accept To'Latino's Terms and Privacy for businesses. We never ask for your status or social security number.")}</p> : null}
        </div>
        {usuario && !ui.back ? <div className="lc-p8pv"><BusinessPreview pv={c.pv} mode="mini" view="pro" lang={v.lang} onOpen={() => publicado ? router.push(`/n/${publicado.id}`) : c.go((SEQ as readonly string[]).includes(d.last) ? (d.last as (typeof SEQ)[number]) : "B1")} /></div> : null}
      </div>);
  };
  return (
    <div data-lc="" data-publica-nueva="" data-screen-label={`ONB-NEG-A1${desk ? " · desktop" : " · móvil"}`} className="lc-p8raiz">
      <div className="lc-p8pag lc-p8ent">
        {ui.back ? null : <button type="button" className="lc-red lc-p8atr" aria-label={E2("Atrás", "Back")} onClick={c.atras}><Ic n="atras" /></button>}
        {cuerpoPag()}
      </div>
      {abierta ? (
        <Hoja t={E2("Entrar", "Sign in")} cerrarL={E2("Cerrar", "Close")} onCerrar={cerrar} pie={<button type="button" className="lc-gde" disabled={goB.disabled} onClick={goB.onClick}>{goB.label}</button>}>
          <div className="lc-p8hj">
            <h2>{ui.needName ? H.t : ui.codeSent ? E2("Escribe el código", "Enter the code") : E2("¿Cuál es tu teléfono?", "What’s your phone number?")}</h2>
            <p className="lc-gris">{ui.needName || !ui.codeSent ? H.s : `${E2("Lo mandamos al ", "Sent to ")}${fmtPh(ph)}`}</p>
            {!ui.needName ? (
              <div className="lc-p8tel" data-lleno={!ui.codeSent && ph.length === 10 ? "" : undefined}>
                <span>+1</span>
                <input data-foco="caja" value={fmtPh(ph)} onChange={(e) => setUi({ ph: dig(e.target.value).slice(0, 10), err: null })} inputMode="numeric" autoComplete="tel" placeholder="(570) 555-0134" readOnly={ui.codeSent} aria-label={E2("Tu teléfono", "Your phone")} />
                {ui.codeSent ? <button type="button" className="lc-lnk" onClick={() => setUi({ codeSent: false, cd: "", err: null })}>{E2("Cambiar", "Change")}</button> : null}
              </div>) : <p className="lc-p8bie"><Ic n="ok" s={19} />{E2("Teléfono verificado", "Phone verified")}, {fmtPh(ph)}</p>}
            {ui.codeSent && !ui.needName ? (<>
              <input className="lc-p8cod" data-foco="caja" value={cd} onChange={(e) => setUi({ cd: dig(e.target.value).slice(0, 6), err: null })} data-letra-propia inputMode="numeric" autoComplete="one-time-code" placeholder="······" aria-label={E2("Código", "Code")} autoFocus />
              <button type="button" className="lc-lnk" onClick={() => void c.pedirCodigo(true)}>{ui.sendN ? E2("Reenviado", "Resent") : E2("Reenviar", "Resend")}</button>
              {ui.prueba ? <div data-modo-pruebas className="lc-p8prueba">{E2("Sandbox, código: ", "Sandbox, code: ")}<b>{ui.prueba}</b></div> : null}
            </>) : null}
            {ui.needName ? (
              <div className="lc-p8dos">
                {([["fn", E2("NOMBRE", "FIRST NAME"), "Rafael", "given-name"], ["ln", E2("APELLIDO", "LAST NAME"), "Núñez", "family-name"]] as const).map(([k, l, ej, ac]) => (
                  <label key={k} className="lc-p8campo"><b>{enFrase(l)}</b><input value={ui[k]} onChange={(e) => setUi({ [k]: e.target.value.slice(0, 24) } as Partial<CtxPublica["ui"]>)} autoComplete={ac} placeholder={ej} aria-label={l} /></label>
                ))}
              </div>) : null}
            {ui.err ? <p role="alert" className="lc-err">{ui.err}</p> : null}
          </div>
        </Hoja>) : null}
      {ui.askNew ? (
        <Hoja t={E2("¿Empezar de nuevo?", "Start over?")} cerrarL={E2("Cerrar", "Close")} onCerrar={() => setUi({ askNew: false })}>
          <p className="lc-p8sub1">{E2(`Se borra lo que llenaste de «${d.name || "tu negocio"}».`, `What you filled in for “${d.name || "your business"}” is deleted.`)}</p>
          <button type="button" className="lc-gde" data-peligro="" onClick={() => void c.reiniciar()}>{E2("Borrar y empezar", "Delete and start over")}</button>
          <button type="button" className="lc-b2 lc-p8anc" onClick={() => setUi({ askNew: false })}>{E2("Cancelar", "Cancel")}</button>
        </Hoja>) : null}
      {c.toastT ? <div role="status" className="lc-avi lc-p8avisa">{c.toastT}</div> : null}
    </div>);
}
