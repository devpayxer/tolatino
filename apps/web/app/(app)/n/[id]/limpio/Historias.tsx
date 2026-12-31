"use client";
/* 30 dic (MG) · «Hoy en el barrio» de este negocio (Pro): lo que publicó hoy, en tarjetas, y su visor a pantalla completa. Los mismos avisos que abre VisorHoy (VideoNegocio.tsx). */
import { Foto } from "@tolatino/ui";
import { Ic, Riel } from "@tolatino/ui/limpio-cliente";
import { enFrase } from "./Comun";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useAhora } from "@/lib/ahora";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { HOY_T, quedanH, type AvisoHoy, type Historia } from "@/lib/hoy-comun";

export function Historias({ h, es, novedades }: { h: Historia; es: boolean; novedades: (() => void) | null }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), router = useRouter(), L = h.avisos, [i, setI] = useState<number | null>(null), x = i == null ? null : L[i] ?? null, cerrar = useRef<HTMLButtonElement>(null), caja = useRef<HTMLDivElement>(null);
  const va = (k: number) => setI((n) => (n == null || n + k < 0 ? n : n + k >= L.length ? null : n + k)), ahora = useAhora();
  useEffect(() => {
    if (i == null) return;
    const antes = document.activeElement as HTMLElement | null, o = document.body.style.overflow; cerrar.current?.focus(); document.body.style.overflow = "hidden";
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") setI(null); else if (e.key === "ArrowLeft") va(-1); else if (e.key === "ArrowRight") va(1);
      else if (e.key === "Tab" && caja.current) { const f = [...caja.current.querySelectorAll<HTMLElement>("button")], a = f[0], z = f.at(-1); if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z?.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a?.focus(); } } };
    addEventListener("keydown", k);
    return () => { removeEventListener("keydown", k); document.body.style.overflow = o; antes?.focus?.(); };
  }, [i == null]); // eslint-disable-line react-hooks/exhaustive-deps
  const que = (a: AvisoHoy) => enFrase((es ? HOY_T[a.t].es : HOY_T[a.t].en).split(" · ")[0]);
  const hace = (a: AvisoHoy) => { if (a.dias != null) return E2(`Hace ${a.dias} d`, `${a.dias} d ago`); const n = ahora ? Math.floor((+ahora - +new Date(a.at)) / 3600000) : null; return n == null || !Number.isFinite(n) ? enFrase(quedanH(a.quedan, es)) : n < 1 ? E2("Hace un momento", "Just now") : E2(`Hace ${n} h`, `${n} h ago`); };
  return <div className="lcn-hist" data-historias={L.length}>
    <Riel antes={E2("Anteriores", "Previous")} despues={E2("Más", "More")}>{L.map((a, k) => <button key={a.id} type="button" aria-haspopup="dialog" onClick={() => setI(k)}><i>{a.foto ? <Foto src={a.foto} alt="" ancho={150} /> : <Ic n="nov" s={38} />}</i><b>{a.texto}</b><small>{hace(a)}</small></button>)}</Riel>
    {x && i != null ? <div className="lc-visor" role="dialog" aria-modal="true" aria-label={`${E2("Hoy en el barrio", "Today nearby")}, ${h.nombre}`} data-escape="propio"><div className="lc-vic" ref={caja}>
      <div className="lc-vib">{L.map((a, k) => <i key={a.id} data-si={k <= i ? "" : undefined} />)}</div>
      <button ref={cerrar} type="button" className="lc-red lc-vix" aria-label={E2("Cerrar", "Close")} onClick={() => setI(null)}><Ic n="x" /></button>
      <div className="lc-vifo" key={x.id}>{x.foto ? <Foto src={x.foto} alt="" ancho={640} urgente /> : null}</div>
      <button type="button" className="lc-vz" data-iz="" aria-label={E2("Anterior", "Previous")} onClick={() => va(-1)} /><button type="button" className="lc-vz" data-de="" aria-label={E2("Siguiente", "Next")} onClick={() => va(1)} />
      <div className="lc-vip" aria-live="polite"><p className="lc-vig">{que(x)}, {hace(x).toLowerCase()}</p><h2>{x.texto}</h2>
        {x.ev || novedades ? <div className="lc-viac"><button type="button" className="lc-gde" onClick={() => { setI(null); if (x.ev) router.push(x.ev); else novedades?.(); }}>{x.ev ? E2("Ver el evento", "See the event") : E2("Ver sus novedades", "See their updates")}</button></div> : null}</div>
    </div></div> : null}
  </div>;
}
