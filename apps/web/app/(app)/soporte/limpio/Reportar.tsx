"use client";
/* «Reportar un problema» en la app nueva. Solo pinta: qué sale del teléfono y cuándo lo decide ../reportar/Reportar.tsx. */
import "@tolatino/ui/limpio-ayuda.css";
import { Foto, fotoFondo } from "@tolatino/ui";
import { Ic } from "@tolatino/ui/limpio-cliente";
import { BarraAtras, Pildora } from "@tolatino/ui/limpio-mas";
import { useRef } from "react";
import { dosIdiomas } from "@/lib/dos-idiomas";
import type { CtxReportar } from "../reportar/Reportar";

export function ReportarVista(c: CtxReportar) {
  const E2 = (a: string, b: string) => dosIdiomas(c.es, a, b), file = useRef<HTMLInputElement>(null), [envia, cancela] = c.acciones;
  const falta = c.txt.replace(/\s+/g, "").length < 10; // el mismo mínimo de ../reportar/Reportar.tsx
  return (
    <div data-lc="" data-ayn="" data-pantalla="APP-REPORTAR" data-screen-label="Reportar un problema" className="lc-pag"><div className="lc-ayp">
      <input ref={file} type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) c.elegir(f); e.target.value = ""; }} />
      <BarraAtras t={E2("Reportar un problema", "Report a problem")} volver={E2("Volver", "Back")} al={c.atras} h1={false} />
      {c.hecho !== null ? (
        <div className="lc-nada" data-numero={c.hecho}>{c.dib}<h1 className="lc-hola">{E2("Recibimos tu reporte", "We got your report")}</h1>
          <p>{E2(`Es el ${c.hecho}. Una persona del equipo lo revisa (${c.horario.es}) y te contesta en Ayuda y soporte.`, `It is ${c.hecho}. A person on the team reviews it (${c.horario.en}) and replies in Help and support.`)}</p>
          <button type="button" className="lc-gde" onClick={c.verCaso}>{E2("Ver el caso", "See the case")}</button><button type="button" className="lc-b2" onClick={c.atras}>{E2("Listo", "Done")}</button></div>
      ) : <>
        {c.negocio ? <p className="lc-gris">{c.negocio.name}</p> : null}
        <h1 className="lc-hola">{E2("¿Qué no funcionó?", "What did not work?")}</h1>
        <p className="lc-gris">{E2("Algo no funciona en la app: cuéntanos qué pasó. Te contesta una persona del equipo.", "Something is not working in the app: tell us what happened. A person on the team replies.")}</p>
        <h3>{E2("Captura", "Capture")} <span className="lc-ln">{E2("si quieres", "if you like")}</span></h3>
        {c.cap ? <div className="lc-k7cx">
          <button type="button" className="lc-k7cap" aria-label={E2("Ver grande", "View large")} onClick={() => c.setGrande(true)} style={{ backgroundImage: fotoFondo(c.cap.url, 240) }} />
          <div>{c.cap.origen === "agitar" ? <Pildora c="vi">{E2("Esta pantalla", "This screen")}</Pildora> : null}<button type="button" className="lc-b2" onClick={c.quitar}>{E2("Quitar", "Remove")}</button></div>
        </div> : <button type="button" className="lc-subf" onClick={() => file.current?.click()}><Ic n="img" s={26} /><b>{E2("Agregar una captura", "Add a capture")}</b><small>{E2("La foto de la pantalla que falló", "A picture of the screen that failed")}</small></button>}
        <label className="lc-campo"><b>{E2("Cuéntanos qué pasó", "Tell us what happened")}</b>
          <textarea className="lc-tex" rows={4} maxLength={800} value={c.txt} onChange={(e) => c.setTxt(e.target.value)} placeholder={E2("Qué estabas haciendo, qué esperabas y qué pasó…", "What you were doing, what you expected and what happened…")} /></label>
        <small className="lc-cta">{c.txt.length}/800</small>
        <p className="lc-gris lc-baj">{E2("No escribas números de tarjeta ni contraseñas. Nunca te los pedimos.", "Do not write card numbers or passwords. We never ask for them.")}</p>
        <p className="lc-gris lc-mt">{E2("Se envía también: el modelo del teléfono, la versión de la app y las últimas pantallas, sin lo que escribiste.", "Also sent: the phone model, the app version and the last screens, without what you typed.")}</p>
        <button type="button" className="lc-lnk" aria-expanded={!!c.lineas} onClick={c.ver}>{c.lineas ? E2("Ocultar", "Hide") : E2("Ver lo que se envía", "See what is sent")}</button>
        {c.lineas ? (c.lineas.length ? <div className="lc-caja"><p><b>{E2("Lo que se envía, últimas pantallas", "What is sent, last screens")}</b></p>{c.lineas.map((l, i) => <div key={i} className="lc-reg"><small>{l.slice(0, 8)}</small><span>{l.slice(9)}</span></div>)}</div>
          : <p className="lc-gris">{E2("Todavía no hay pantallas anotadas en este teléfono.", "No screens noted on this phone yet.")}</p>) : null}
        <div className="lc-barra">
          {c.err ? <p role="alert" className="lc-err">{c.err}</p> : null}
          {envia ? <button type="button" className="lc-gde" disabled={envia.off || falta} onClick={envia.onClick}>{falta && !c.pend ? E2("Cuéntanos qué pasó", "Tell us what happened") : envia.l}</button> : null}
          {cancela ? <button type="button" className="lc-b2" disabled={cancela.off} onClick={cancela.onClick}>{cancela.l}</button> : null}
        </div>
      </>}
      {c.grande && c.cap ? (
        <div role="dialog" aria-modal="true" aria-label={E2("Captura", "Capture")} className="fixed inset-0 z-[95] flex flex-col items-center justify-center gap-3 bg-ink/90 p-4" onClick={() => c.setGrande(false)}>
          <Foto src={c.cap.url} ancho={540} alt={E2("La captura que se envía con tu reporte", "The capture sent with your report")} className="max-h-[80dvh] max-w-full rounded-[14px] object-contain" />
          <button type="button" className="lc-b2" onClick={() => c.setGrande(false)}>{E2("Cerrar", "Close")}</button>
        </div>) : null}
    </div></div>
  );
}
