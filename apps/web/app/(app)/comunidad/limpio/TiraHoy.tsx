"use client";
/* 30 dic (MF) · Lo de hoy de los negocios, en tarjetas altas: la fila que se corre dentro del muro y la rejilla de «Hoy en el barrio». Un negocio con varios avisos los pasa con los dos
   lados de la tarjeta (como la StoryCard de siempre) y al terminar abre su página o su evento. */
import { Foto } from "@tolatino/ui";
import { enFrase, Riel } from "@tolatino/ui/limpio-cliente";
import { useState } from "react";
import { HOY_T, type Historia } from "@/lib/hoy-comun";

const LLENO = { position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover" } as const;
export function TarjetaHoyN({ h, es, onAbre }: { h: Historia; es: boolean; onAbre: (h: Historia) => void }) {
  const [i, setI] = useState(0), n = h.avisos.length, a = h.avisos[Math.min(i, n - 1)]; if (!a) return null;
  const queda = a.dias != null ? (es ? `Hace ${a.dias} d` : `${a.dias}d ago`) : es ? `Quedan ${Math.max(1, a.quedan)} h` : `${Math.max(1, a.quedan)} h left`, lugar = h.mi != null ? `${h.mi} mi` : h.domicilio ? (es ? "A domicilio" : "Mobile") : "";
  return (
    <div className="lc-hoy" role="group" data-hoy={h.id} data-lisa={a.foto ? undefined : ""} aria-label={h.nombre}>
      {a.foto ? <Foto src={a.foto} alt="" ancho={240} style={LLENO} /> : null}
      {n > 1 ? <span className="lc-pasos" aria-hidden="true">{h.avisos.map((x, k) => <i key={x.id} style={k <= i ? { background: "var(--tl-white)" } : undefined} />)}</span> : null}
      <span><small>{h.nombre}</small><b>{a.texto}</b><small>{[enFrase((es ? HOY_T[a.t].es : HOY_T[a.t].en).split(" · ")[0]), queda, lugar].filter(Boolean).join(", ")}</small></span>
      {n > 1 && i > 0 ? <button type="button" className="lc-hoyz" data-iz="" aria-label={es ? `${h.nombre}: aviso anterior` : `${h.nombre}: previous`} onClick={() => setI(i - 1)} /> : null}
      <button type="button" className="lc-hoyz" data-de={n > 1 && i > 0 ? "" : undefined} aria-label={i < n - 1 ? (es ? `${h.nombre}, ${a.texto}. Siguiente aviso` : `${h.nombre}, ${a.texto}. Next`) : `${h.nombre}, ${a.texto}`} onClick={() => (i < n - 1 ? setI(i + 1) : onAbre(h))} />
    </div>);
}
export function TiraHoy({ es, historias, t, ver, al, onAbre }: { es: boolean; historias: Historia[]; t: string; ver: string; al: () => void; onAbre: (h: Historia) => void }) {
  return <section className="lc-tira" data-screen-label="Comunidad · Hoy en el barrio"><div className="lc-st"><h2>{t}</h2><button type="button" className="lc-lnk" aria-label={`${ver}: ${t}`} onClick={al}>{ver}</button></div><p className="lc-gris lc-t24">{es ? "De los negocios del barrio. Se borra a las 24 horas." : "From neighborhood businesses. Gone in 24 hours."}</p>
    <Riel className="lc-hoyr" antes={es ? "Anterior" : "Previous"} despues={es ? "Siguiente" : "Next"}>{historias.map((h) => <TarjetaHoyN key={h.id} h={h} es={es} onAbre={onAbre} />)}</Riel></section>;
}
