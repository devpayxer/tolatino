"use client";
/* 30 dic (MG) · Lo que pide la subcategoría del servicio (seguro y hasta 3 preguntas, todo opcional) y su aviso. Las mismas props de PreguntasServicio (Oficios.tsx). */
import { AvisoLf, PildoraLf } from "@tolatino/ui/limpio-formas";
import type { AskServicio } from "@/lib/catalogo-sub";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { NotaL } from "./Flujo";
import { SiQ } from "./Pide";

export function PreguntasL({ es, pide, resp, setResp, seguro, setSeguro }: { es: boolean; pide: AskServicio; resp: string[]; setResp: (r: string[]) => void; seguro: boolean | null; setSeguro: (x: boolean | null) => void }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), nm = (b: { es: string; en: string }) => (es ? b.es : b.en || b.es), L = pide.preguntas.slice(0, 3), t = E2("¿Lo paga un seguro?", "Does insurance pay for it?");
  return <>{pide.ask.seguro ? <section className="lcf-tr" role="group" aria-label={t}><h2>{t}<SiQ es={es} /></h2><div className="lf-pils">{([[true, E2("Sí", "Yes")], [false, "No"]] as const).map(([k, l]) => <PildoraLf key={String(k)} on={seguro === k} onClick={() => setSeguro(seguro === k ? null : k)}>{l}</PildoraLf>)}</div>
    <p className="lf-leg">{E2("El negocio confirma con tu aseguradora; aquí no se promete cobertura.", "The business confirms with your insurer; no coverage is promised here.")}</p></section> : null}
    {L.map((q, i) => <NotaL key={i} l={nm(q)} es={es} tope={200} value={resp[i] ?? ""} onCambio={(x) => setResp(L.map((_, j) => (j === i ? x : resp[j] ?? "")))} />)}
    {pide.aviso ? <AvisoLf t={nm(pide.aviso)} /> : null}</>;
}
