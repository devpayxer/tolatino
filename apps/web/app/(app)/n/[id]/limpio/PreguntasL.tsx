"use client";
/* 30 dic (MG) · Lo que pide la subcategoría del servicio (seguro y hasta 3 preguntas, todo opcional) y su aviso. Las mismas props de PreguntasServicio (Oficios.tsx). */
import { AvisoLf, CampoLf, PildoraLf } from "@tolatino/ui/limpio-formas";
import type { AskServicio } from "@/lib/catalogo-sub";
import { dosIdiomas } from "@/lib/dos-idiomas";

export function PreguntasL({ es, pide, resp, setResp, seguro, setSeguro }: { es: boolean; pide: AskServicio; resp: string[]; setResp: (r: string[]) => void; seguro: boolean | null; setSeguro: (x: boolean | null) => void }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), nm = (b: { es: string; en: string }) => (es ? b.es : b.en || b.es), L = pide.preguntas.slice(0, 3), t = E2("¿Va por seguro? (si quieres)", "Is insurance involved? (optional)");
  return <>{pide.ask.seguro ? <div role="group" aria-label={t}><h3>{t}</h3><div className="lf-pils">{([[true, E2("Sí, va por seguro", "Yes, insurance")], [false, "No"]] as const).map(([k, l]) => <PildoraLf key={String(k)} on={seguro === k} onClick={() => setSeguro(seguro === k ? null : k)}>{l}</PildoraLf>)}</div>
    <p className="lf-leg">{E2("El negocio confirma con tu aseguradora; aquí no se promete cobertura.", "The business confirms with your insurer; no coverage is promised here.")}</p></div> : null}
    {L.map((q, i) => <CampoLf key={i} l={`${nm(q)} (${E2("si quieres", "optional")})`} value={resp[i] ?? ""} maxLength={200} onChange={(e) => setResp(L.map((_, j) => (j === i ? e.target.value.slice(0, 200) : resp[j] ?? "")))} />)}
    {pide.aviso ? <AvisoLf t={nm(pide.aviso)} /> : null}</>;
}
