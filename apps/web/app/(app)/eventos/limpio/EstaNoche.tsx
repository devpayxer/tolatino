"use client";
/* 30 dic (MF) · APP-EVT-NOCHE en la app nueva (cliente.limpio): los afiches de hoy, uno por uno a pantalla completa (el visor del Inicio nuevo). Mismo RSVP, mismo guardar y mismo compartir
   que esta-noche/EstaNoche.tsx. Se pasa tocando a los lados, con las flechas o con el teclado. */
import "@tolatino/ui/limpio-eventos.css";
import "@tolatino/ui/limpio-evento.css";
import { Ic } from "@tolatino/ui/limpio-cliente";
import { diaLargo, enFrase } from "./frase";
import { dinero, hora } from "@/lib/evt-comun";
import { Vacio } from "@tolatino/ui/limpio-mas";
import Link from "next/link";
import { useEffect, useRef } from "react";
import { dosIdiomas } from "@/lib/dos-idiomas";
import type { CtxNoche } from "../esta-noche/EstaNoche";
import { Enlace } from "../../comunidad/limpio/Enlace";
import { AficheE } from "./TarjetaEvento";

export function EstaNocheLimpia({ es, ciudad, slides, i, setI, on, guardar, aviso, cerrar, compartir, cta, vas }: CtxNoche) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), k = Math.min(i, slides.length - 1), s = slides[k];
  const mover = (n: number) => setI(Math.max(0, Math.min(slides.length - 1, k + n)));
  useEffect(() => {
    const t = (e: KeyboardEvent) => { if (e.key === "Escape") cerrar(); else if (e.key === "ArrowLeft") mover(-1); else if (e.key === "ArrowRight") mover(1); };
    addEventListener("keydown", t); return () => removeEventListener("keydown", t);
  });
  const t0 = useRef<[number, number] | null>(null); // en el teléfono también se pasa deslizando, a los lados o hacia arriba y abajo
  const suelta = (x: number, y: number) => { const a = t0.current; t0.current = null; if (!a) return; const dx = a[0] - x, dy = a[1] - y, d = Math.abs(dx) > Math.abs(dy) ? dx : dy; if (Math.abs(d) > 45) mover(d > 0 ? 1 : -1); };
  if (!s) return (
    <div data-lc=""><div className="lc-pag lc-evp" data-pantalla="APP-EVT-NOCHE">
      <h1 className="lc-oculto">{E2("Eventos de esta noche", "Tonight's events")}</h1>
      <Vacio chico={false} icono={<Ic n="cal" s={44} />} t={E2(`Hoy no hay eventos en ${ciudad}`, `No events in ${ciudad} today`)} d={E2("Mira lo que viene este fin de semana y más adelante.", "See what is coming this weekend and later.")} b={E2("Ver todos los eventos", "See all events")} href="/eventos" Enlace={Enlace} />
      {aviso}
    </div></div>);
  const g = !!on[s.id], rep = s.serie ? enFrase(s.serie.split(" · ")[0]) : "";
  const donde = [s.mi != null ? E2(`A ${s.mi} mi`, `${s.mi} mi away`) : "", rep, s.edad ? E2(`Desde ${s.edad} años`, `${s.edad} and over`) : ""].filter(Boolean).join(". ");
  const boton = vas[s.fecha] ? E2("Ver el evento", "See the event") : s.ctaRsvp ? E2("Apartar lugar", "Save my spot") : s.free ? E2("Ver el evento", "See the event") : s.desde != null ? E2(`Boletos, desde ${dinero(s.desde)}`, `Tickets, from ${dinero(s.desde)}`) : E2("Boletos", "Tickets");
  return (
    <div data-lc="" data-pantalla="APP-EVT-NOCHE"><div className="lc-visor lc-noche"><div className="lc-vic" data-evento={s.id} onTouchStart={(e) => { t0.current = [e.touches[0]!.clientX, e.touches[0]!.clientY]; }} onTouchEnd={(e) => suelta(e.changedTouches[0]!.clientX, e.changedTouches[0]!.clientY)}>
      <h1 className="lc-oculto">{E2("Eventos de esta noche", "Tonight's events")}</h1>
      <div className="lc-vib">{slides.map((v, n) => <i key={v.fecha} data-si={n <= k ? "" : undefined} />)}</div>
      <button type="button" className="lc-red lc-vix" aria-label={E2("Cerrar", "Close")} onClick={cerrar}><Ic n="x" /></button>
      <div className="lc-vifo" key={s.fecha}><AficheE src={s.img} ancho={540} urgente /></div>
      <button type="button" className="lc-vz" data-iz="" aria-label={E2("Anterior", "Previous")} disabled={k === 0} onClick={() => mover(-1)} /><button type="button" className="lc-vz" data-de="" aria-label={E2("Siguiente", "Next")} disabled={k >= slides.length - 1} onClick={() => mover(1)} />
      <div className="lc-vip">
        <div className="lc-hnt lc-enl"><em className="lc-queda" data-cl="">{s.g !== "hoy" ? diaLargo(s.ldate, es, false) : s.h0 >= 18 * 60 ? E2("Esta noche", "Tonight") : E2("Hoy", "Today")}</em></div>
        <h2>{s.title}</h2><p>{s.venue}, {hora(s.h0)}</p>
        {donde ? <p className="lc-vig">{donde}</p> : null}
        {s.free ? null : <p className="lc-vig">{enFrase(s.precioT)}</p>}
        <div className="lc-viac">
          {!s.ctaRsvp || vas[s.fecha] ? <Link href={s.href} prefetch={false} className="lc-gde">{boton}</Link> : <button type="button" className="lc-gde" onClick={() => cta(s)}>{boton}</button>}
          <button type="button" className="lc-red" aria-label={g ? E2("Quitar de guardados", "Remove from saved") : E2("Guardar", "Save")} aria-pressed={g} onClick={() => guardar(s.id)}><Ic n="cor" lleno={g} /></button>
          <button type="button" className="lc-red" aria-label={E2("Compartir", "Share")} onClick={() => compartir(s)}><Ic n="comp" /></button>
        </div>
        {s.ctaRsvp && !vas[s.fecha] ? <Link href={s.href} prefetch={false} className="lc-b2 lc-vmas">{E2("Ver el evento", "See the event")}</Link> : null}
      </div>
    </div></div>{aviso}</div>);
}
