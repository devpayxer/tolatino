"use client";
/* 30 dic (MF) · Lo de hoy de los negocios, en tarjetas altas: la rejilla de «Hoy en el barrio». Un negocio con varios avisos los pasa con los dos
   lados de la tarjeta (como la StoryCard de siempre) y al terminar abre su página o su evento. */
import { Foto } from "@tolatino/ui";
import { useState } from "react";
import Link from "next/link";
import { finHoy, type Historia } from "@/lib/hoy-comun";

export function TarjetaHoyN({ h, es, onAbre }: { h: Historia; es: boolean; onAbre: (h: Historia) => void }) {
  const [i, setI] = useState(0), n = h.avisos.length, a = h.avisos[Math.min(i, n - 1)]; if (!a) return null;
  const queda = a.dias != null ? (es ? `Hace ${a.dias} d` : `${a.dias}d ago`) : es ? `Quedan ${Math.max(1, a.quedan)} h` : `${Math.max(1, a.quedan)} h left`;
  return (
    <div className="lc-hoy" role="group" data-hoy={h.id} data-lisa={a.foto ? undefined : ""} aria-label={h.nombre}>
      {a.foto ? <Foto src={a.foto} alt="" ancho={480} /> : null}
      {n > 1 ? <span className="lc-pasos" aria-hidden="true">{h.avisos.map((x, k) => <i key={x.id} style={k <= i ? { background: "var(--tl-white)" } : undefined} />)}</span> : null}
      <span><small>{h.nombre}</small><b>{a.texto}</b><small>{queda}</small></span>
      {n > 1 && i > 0 ? <button type="button" className="lc-hoyz" data-iz="" aria-label={es ? `${h.nombre}: aviso anterior` : `${h.nombre}: previous`} onClick={() => setI(i - 1)} /> : null}
      {n === 1 ? <Link href={finHoy(h)} prefetch={false} className="lc-hoyz" aria-label={`${h.nombre}, ${a.texto}`} />
        : <button type="button" className="lc-hoyz" data-de={i > 0 ? "" : undefined} aria-label={i < n - 1 ? (es ? `${h.nombre}, ${a.texto}. Siguiente aviso` : `${h.nombre}, ${a.texto}. Next`) : `${h.nombre}, ${a.texto}`} onClick={() => (i < n - 1 ? setI(i + 1) : onAbre(h))} />}
    </div>);
}
