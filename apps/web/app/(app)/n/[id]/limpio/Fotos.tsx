"use client";
/* 30 dic (MG) · La portada de la página del negocio: una foto en el teléfono y hasta cinco en la computadora; con video (Pro), el video va primero, sin sonido y en bucle, con su pausa.
   Las reglas del video son las de VideoPortada (VideoNegocio.tsx): no se mueve solo con ahorro de datos ni con menos movimiento, y para al salir de la pantalla. */
import Link from "next/link";
import { Foto } from "@tolatino/ui";
import { Ic } from "@tolatino/ui/limpio-cliente";
import { useEffect, useRef, useState } from "react";
import { dosIdiomas } from "@/lib/dos-idiomas";

const quieto = () => { const c = (navigator as unknown as { connection?: { saveData?: boolean } }).connection; return !!c?.saveData || matchMedia("(prefers-reduced-data: reduce)").matches || matchMedia("(prefers-reduced-motion: reduce)").matches; };

export function VideoFicha({ src, poster, es, alTocar }: { src: string; poster: string; es: boolean; alTocar: () => void }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), r = useRef<HTMLVideoElement>(null), pausado = useRef(false), [va, setVa] = useState(false), [son, setSon] = useState(false);
  useEffect(() => {
    const v = r.current; if (!v) return;
    const on = () => setVa(true), off = () => setVa(false), vis = () => { if (document.hidden) v.pause(); };
    v.addEventListener("play", on); v.addEventListener("pause", off); document.addEventListener("visibilitychange", vis);
    const io = new IntersectionObserver(([x]) => { if (x?.isIntersecting && !pausado.current && !quieto() && !document.hidden) void v.play().catch(() => undefined); else if (!x?.isIntersecting) v.pause(); }, { threshold: 0.25 });
    io.observe(v);
    return () => { io.disconnect(); v.removeEventListener("play", on); v.removeEventListener("pause", off); document.removeEventListener("visibilitychange", vis); };
  }, []);
  const seguir = () => { const v = r.current; if (!v) return; pausado.current = !v.paused; if (v.paused) void v.play().catch(() => undefined); else v.pause(); };
  const sonido = () => { const v = r.current; if (!v) return; v.muted = !v.muted; setSon(!v.muted); pausado.current = false; void v.play().catch(() => undefined); };
  return <div data-f="" data-portada-video="">
    <video ref={r} src={src} poster={poster} muted loop playsInline preload="metadata" disablePictureInPicture disableRemotePlayback aria-hidden="true" data-video-portada={va ? "mueve" : "quieto"} role="presentation" onClick={alTocar} />
    <span className="lcn-vid"><button type="button" aria-label={va ? E2("Pausar el video", "Pause the video") : E2("Ver el video", "Play the video")} onClick={seguir}><Ic n={va ? "pausa" : "toca"} s={20} lleno={!va} /></button><button type="button" aria-pressed={son} aria-label={son ? E2("Quitar el sonido", "Mute") : E2("Activar el sonido", "Turn on sound")} onClick={sonido}>{son ? E2("Con sonido", "Sound on") : E2("Sin sonido", "Muted")}</button></span>
  </div>;
}

export function Fotos({ fotos, hero, video, desk, es, ver, href }: { fotos: string[]; hero: string | null; video: { src: string; poster: string } | null; desk: boolean; es: boolean; ver: (i?: number) => void; href: (i?: number) => string }) {
  const l = dosIdiomas(es, "Ver las fotos", "See the photos"), L = desk ? fotos.slice(0, 5) : [hero ?? fotos[0]].filter(Boolean) as string[], celdas = desk && (L.length === 3 || L.length === 4) ? L.slice(0, 3) : L;
  return <>{video ? <VideoFicha src={video.src} poster={video.poster} es={es} alTocar={() => ver(0)} /> : null}
    {(video ? celdas.slice(1) : celdas).map((u, i) => <Link key={u + i} data-f="" aria-label={l} href={href(video ? i + 1 : i)} prefetch={false}><Foto src={i || video ? u : hero ?? u} alt="" ancho={desk && !(i || video) ? 800 : desk ? 360 : 540} urgente={!i} /></Link>)}
    {!celdas.length && !video ? <span className="lcn-sinf"><Ic n="tienda" s={56} /></span> : null}</>;
}
export const celdasDe = (n: number, video: boolean) => { const x = Math.max(Math.min(n, 5), video ? 1 : 0); return x === 4 ? 3 : x; };
