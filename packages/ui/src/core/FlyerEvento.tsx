/* 17 dic · FlyerEvento — el flyer 4:5 de la cartelera de Eventos (C-022; Eventbrite y Fever los ponen así: el cartel manda). Es UN solo enlace a la ficha del
   evento. Sobre la foto: el día en caja blanca (HOY / VIE 25), la edad (18+ / 21+) arriba a la derecha y el precio abajo («Desde $15», o «Gratis» en verde).
   Debajo: título (2 líneas), «hora · lugar» y «34 van». `ancho` marca la variante ancha 16:10 de Patrocinados (con la palabra PATROCINADO arriba a la izquierda y
   día · hora, título y precio sobre la foto). Todo texto llega por props, ya traducido. Sin "use client": sirve en servidor y en cliente. */
import type { ElementType, MouseEventHandler } from "react";
import { Foto } from "./Foto";

export type FlyerEventoProps = {
  id: string;
  href: string;
  titulo: string;
  foto?: string | null;
  /* «HOY» / «VIE 25» */
  dia: string;
  /* «21+» o null (todas las edades: no se muestra) */
  edad?: string | null;
  /* «Desde $15» / «Gratis» / «Con boletos» */
  precio: string;
  gratis: boolean;
  /* «10 PM» */
  hora: string;
  lugar: string;
  /* «34 van»; vacío = sin línea */
  van?: string;
  /* Variante ancha de Patrocinados. */
  ancho?: boolean;
  /* La palabra de la insignia de la variante ancha («PATROCINADO»). */
  patrocinado?: string;
  /* data-patrocinado-evt de la variante ancha (el id del patrocinio). */
  sid?: string;
  Enlace?: ElementType;
  onClick?: MouseEventHandler;
};

export function FlyerEvento({ id, href, titulo, foto, dia, edad, precio, gratis, hora, lugar, van, ancho, patrocinado, sid, Enlace = "a", onClick }: FlyerEventoProps) {
  const L = Enlace as ElementType;
  const chip = { padding: "5px 10px", borderRadius: 10, background: gratis ? "var(--tl-ds-e3f4f1)" : "var(--tl-white)", color: gratis ? "var(--tl-open-text)" : "var(--tl-ink)", font: "800 13px var(--font-body)" } as const;
  if (ancho) {
    return (
      <L href={href} onClick={onClick} data-tl="FlyerEvento" data-flyer-ancho={id} data-patrocinado-evt={sid} aria-label={titulo} className="tl-cat tl-cat-flyer"
        style={{ position: "relative", display: "block", aspectRatio: "16 / 10", borderRadius: 18, background: "var(--tl-photo-bg)", overflow: "hidden", color: "var(--tl-white)", minWidth: 0 }}>
        {foto ? <Foto src={foto} alt="" ancho={420} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", display: "block" }} /> : null}
        <span aria-hidden="true" style={{ position: "absolute", inset: 0, background: "linear-gradient(180deg, rgba(11,14,18,0) 35%, rgba(11,14,18,.82))" }} />
        {patrocinado ? <span style={{ position: "absolute", left: 12, top: 12, padding: "4px 8px", borderRadius: 8, background: "rgba(255,255,255,.92)", font: "700 9.5px var(--font-mono)", letterSpacing: ".14em", color: "var(--tl-action)" }}>{patrocinado}</span> : null}
        <span style={{ position: "absolute", left: 14, right: 14, bottom: 12, display: "flex", alignItems: "flex-end", gap: 10 }}>
          <span style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 2 }}>
            <span style={{ font: "700 10px var(--font-mono)", letterSpacing: ".12em", opacity: 0.85 }}>{dia} · {hora}</span>
            <span style={{ font: "800 16px/1.15 var(--font-display)", letterSpacing: "-.02em", display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>{titulo}</span>
          </span>
          <span style={{ flex: "none", ...chip }}>{precio}</span>
        </span>
      </L>
    );
  }
  return (
    <L href={href} onClick={onClick} data-tl="FlyerEvento" data-evento={id} className="tl-cat tl-cat-flyer" style={{ display: "flex", flexDirection: "column", gap: 8, borderRadius: 16, minWidth: 0, color: "var(--tl-ink)" }}>
      <span style={{ position: "relative", display: "block", aspectRatio: "4 / 5", borderRadius: 16, background: "var(--tl-photo-bg)", overflow: "hidden" }}>
        {foto ? <Foto src={foto} alt="" ancho={300} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", display: "block" }} /> : null}
        <span style={{ position: "absolute", left: 10, top: 10, padding: "6px 9px", borderRadius: 11, background: "var(--tl-white)", textAlign: "center", lineHeight: 1, font: "800 12px var(--font-mono)", letterSpacing: ".08em", color: "var(--tl-ink)" }}>{dia}</span>
        {edad ? <span style={{ position: "absolute", right: 10, top: 10, padding: "4px 8px", borderRadius: 8, background: "rgba(11,14,18,.72)", color: "var(--tl-white)", font: "700 11px var(--font-mono)" }}>{edad}</span> : null}
        <span style={{ position: "absolute", left: 10, bottom: 10, ...chip }}>{precio}</span>
      </span>
      <span style={{ display: "flex", flexDirection: "column", gap: 3, padding: "0 2px", minWidth: 0 }}>
        <span style={{ font: "800 14px/1.2 var(--font-display)", letterSpacing: "-.02em", display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>{titulo}</span>
        <span style={{ font: "600 12px var(--font-body)", color: "var(--tl-text-3)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{hora} · {lugar}</span>
        {van ? <span style={{ font: "600 12px var(--font-body)", color: "var(--tl-text-3)" }}>{van}</span> : null}
      </span>
    </L>
  );
}
