"use client";
/* 30 dic (MF) · Los tres pasos de Reportar en la app nueva: solo se pintan. Los motivos, el envío, el error y a dónde lleva cada paso son los de ../Reportar.tsx. */
import "@tolatino/ui/limpio-hilo.css";
import { Ic } from "@tolatino/ui/limpio-cliente";
import { MAX_NOTA } from "@/lib/moderacion-comun";
import { dosIdiomas } from "@/lib/dos-idiomas";

type Fn = () => void;
type P = { es: boolean } & ({ paso: 1; M: [string, { es: string; en: string }][]; m: string | null; setM: (k: string) => void; seguir: Fn }
  | { paso: 2; nota: string; setNota: (t: string) => void; err: string | null; busy: boolean; enviar: Fn; atras: Fn } | { paso: 3; despues: string; cerrar: Fn });

export function PasoReportar(p: P) {
  const E2 = (a: string, b: string) => dosIdiomas(p.es, a, b);
  if (p.paso === 1) return (
    <div data-screen-label="Reportar · motivo"><div role="radiogroup" aria-label={E2("Motivo", "Reason")}>
      {p.M.map(([k, l]) => <label key={k} className="lc-opc"><span><b>{p.es ? l.es : l.en}</b></span><input type="radio" name="motivo-reporte" checked={p.m === k} onChange={() => p.setM(k)} /></label>)}</div>
      <button type="button" className="lc-gde lc-mt" disabled={!p.m} onClick={p.seguir}>{E2("Seguir", "Continue")}</button></div>);
  if (p.paso === 2) return (
    <div data-screen-label="Reportar · detalle">
      <textarea className="lc-tex" rows={4} value={p.nota} onChange={(e) => p.setNota(e.target.value.slice(0, MAX_NOTA))} aria-label={E2("Qué pasó (opcional)", "What happened (optional)")} placeholder={E2("Si quieres, cuéntanos qué pasó", "If you want, tell us what happened")} />
      <p className="lc-gris lc-cta">{p.nota.length}/{MAX_NOTA}</p>
      <p className="lc-nor lc-sal9 lc-avr" role="note"><Ic n="ale" s={18} />{E2("Si alguien está en peligro ahora mismo, llama al 911.", "If someone is in danger right now, call 911.")}</p>
      {p.err ? <p className="lc-err" role="alert">{p.err}</p> : null}
      <div className="lc-dosb2"><button type="button" className="lc-gde" disabled={p.busy} onClick={p.enviar}>{p.busy ? E2("Enviando…", "Sending…") : E2("Enviar reporte", "Send report")}</button><button type="button" className="lc-b2" disabled={p.busy} onClick={p.atras}>{E2("Atrás", "Back")}</button></div></div>);
  return (
    <div data-screen-label="Reportar · recibido"><div role="status" className="lc-caja lc-rbd"><b>{p.despues}</b><p className="lc-gris">{E2("Si rompe las reglas, se quita para todos y te avisamos. Nadie sabe que fuiste tú.", "If it breaks the rules it is removed for everyone and we tell you. Nobody knows it was you.")}</p></div>
      <button type="button" className="lc-gde lc-mt" onClick={p.cerrar}>{E2("Listo", "Done")}</button></div>);
}
