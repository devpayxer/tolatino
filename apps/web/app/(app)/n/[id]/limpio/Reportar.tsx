"use client";
/* 30 dic (MG) · «Reportar», en la hoja del dibujo: los mismos motivos y la misma acción de ReportarContenido.tsx. Sin cuenta, primero Entra y vuelve. */
import { Hoja } from "@tolatino/ui/limpio-cliente";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { contenidoReportar } from "../acciones-reportar";
import { motivos, type Kind } from "../ReportarContenido";

const ROT: Record<Kind, [string, string]> = { business: ["Reportar este negocio", "Report this business"], property: ["Reportar esta propiedad", "Report this property"], job: ["Reportar esta vacante", "Report this job"], post: ["Reportar esta publicación", "Report this post"] };
export function Reportar({ kind, id, es, conSesion, volver, clase = "lcn-rep", corto }: { kind: Kind; id: string; es: boolean; conSesion: boolean; volver: string; clase?: string; corto?: boolean }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), router = useRouter(), [pend, start] = useTransition(), t = E2(...ROT[kind]);
  const [abierta, setAbierta] = useState(false), [m, setM] = useState<string | null>(null), [nota, setNota] = useState(""), [res, setRes] = useState<{ ok: boolean; t: string } | null>(null);
  const abrir = () => { if (!conSesion) { router.push(`/entrar?volver=${encodeURIComponent(volver)}`); return; } setRes(null); setAbierta(true); };
  const enviar = () => start(async () => {
    if (!m) return;
    const r = await contenidoReportar(kind, id, m, nota).catch(() => ({ ok: false as const, msg: { es: "No se pudo. Revisa tu conexión.", en: "Could not. Check your connection." } }));
    setRes(r.ok ? { ok: true, t: r.ya ? E2("Ya lo habías reportado. To’Latino lo revisa.", "You had already reported it. To’Latino reviews it.") : kind === "business" || kind === "property" ? E2("Gracias. To’Latino lo revisa y te avisa.", "Thank you. To’Latino reviews it and lets you know.") : E2("Gracias. To’Latino lo revisa en 48 horas.", "Thank you. To’Latino reviews it within 48 hours.") } : { ok: false, t: es ? r.msg.es : r.msg.en });
    if (r.ok) { setM(null); setNota(""); }
  });
  return <div data-reportar={`${kind}:${id}`}>
    <button type="button" className={clase} aria-haspopup="dialog" aria-label={corto ? t : undefined} onClick={abrir}>{corto ? E2("Reportar", "Report") : t}</button>
    {abierta ? <Hoja t={t} cerrarL={E2("Cerrar", "Close")} onCerrar={() => setAbierta(false)} pie={res?.ok ? <button type="button" className="lc-gde" onClick={() => setAbierta(false)}>{E2("Listo", "Done")}</button> : <button type="button" className="lc-gde" disabled={!m || pend} onClick={enviar}>{E2("Enviar reporte", "Send report")}</button>}>
      {res?.ok ? <p role="status">{res.t}</p> : <>
        <div role="radiogroup" aria-label={E2("¿Qué pasa?", "What is wrong?")}>{motivos(kind, es).map(([k, l]) => <label key={k} className="lcn-opc"><input type="radio" name={`rep-${id}`} checked={m === k} onChange={() => setM(k)} /><span>{l}</span></label>)}</div>
        <textarea className="lcn-tex" rows={3} value={nota} onChange={(e) => setNota(e.target.value.slice(0, 300))} placeholder={E2("Cuéntanos más (opcional)", "Tell us more (optional)")} aria-label={E2("Nota", "Note")} />
        {res ? <p role="alert" className="lcn-err">{res.t}</p> : null}</>}
    </Hoja> : null}
  </div>;
}
