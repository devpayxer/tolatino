"use client";
/* 30 dic (MG) · «Cómo va tu reseña» en el diseño nuevo. La lógica (estado, pasos, plazo para editar, borrar) es la de Tuya.tsx (useTuya). */
import "../../limpio/ficha.css";
import "../../limpio/flujo.css";
import "../../limpio/resenas.css";
import { AvisoLf, BarraLf, EstadoLf, type TonoLf } from "@tolatino/ui/limpio-formas";
import { useAncho } from "@/app/_ancho/Ancho";
import { verAviso } from "@/lib/ver-aviso";
import { enFrase } from "../../limpio/Comun";
import { VistaResena } from "../VistaResena";
import { useTuya, type PropsTuya } from "./Tuya";

const TONO: Record<string, TonoLf> = { star: "ok", chat: "ok", ban: "ro" };
export function TuyaL(props: PropsTuya) {
  const { es, E2, router, m, b, c, borrar, setBorrar, ocupado, error, hasta, ficha, h, pasos, quitar, flash } = useTuya(props), desk = useAncho() >= 1024;
  const tono = TONO[h[0]] ?? "", hecho = pasos.map((s) => s.done).lastIndexOf(true);
  return <div data-lc="" className="lf-raiz" data-pantalla="APP-NEG-RESENA-ESTADO">
    <div className="lf-pag" data-screen-label={`APP-NEG-RESENA-ESTADO · ${desk ? "desktop" : "móvil"}`}>
      <BarraLf t={E2("Tu reseña", "Your review")} atrasL={E2(`Volver a ${b.name}`, `Back to ${b.name}`)} onAtras={ficha} />
      <div className="lf-dosc"><div className="lf-izq lcf-izq">
        {flash > 0 ? <AvisoLf tono="ok" t={flash === 2 ? E2("Listo: actualizamos tu reseña.", "Done: your review was updated.") : E2("Listo: tu reseña está publicada.", "Done: your review is posted.")} /> : null}
        <section className="lcf-tr"><EstadoLf tono={tono}>{enFrase(h[3])}</EstadoLf><h2 className="lcf-gran">{h[4]}</h2><p className="lc-gris">{h[5]}</p></section>
        <section className="lcf-tr"><h2>{E2("Así la ven los vecinos", "How neighbors see it")}</h2><VistaResena c={c} es={es} negocio={b.name} /></section>
      </div><aside className="lf-lado lcf-lado">
        <section className="lcf-tr"><h2>{E2("Estado", "Status")}</h2><ol className="lcf-mom">{pasos.map((s, i) => <li key={i} data-hecho={s.done ? "" : undefined} data-hoy={i === hecho ? "" : undefined}><span><b>{s.l}</b></span>{s.tm ? <strong>{s.tm}</strong> : null}</li>)}</ol></section>
        {!m.oculta ? <section className="lcf-tr"><p className="lc-gris">{E2("Puedes editarla hasta el", "You can edit it until")}</p><h2>{hasta.replace(/ · /g, ", ")}</h2>
          <div className="lcf-par"><button type="button" className="lc-b2" disabled={!m.puede} onClick={() => router.push(`/n/${b.id}/resena`)}>{E2("Editar", "Edit")}</button><button type="button" className="lc-b2" onClick={() => setBorrar(true)}>{E2("Borrar", "Delete")}</button></div>
          {borrar ? <AvisoLf tono="ro" t={E2(`¿Borrar tu reseña? Se quita de la página de ${b.name} y no se puede recuperar.`, `Delete your review? It is removed from ${b.name}’s page and cannot be recovered.`)}>
            <button type="button" className="lc-b2" disabled={ocupado} onClick={quitar}>{E2("Sí, borrar", "Yes, delete")}</button><button type="button" className="lc-b2" onClick={() => setBorrar(false)}>{E2("No", "No")}</button></AvisoLf> : null}
          {error ? <p role="alert" ref={verAviso} className="lf-err">{error}</p> : null}</section> : null}
        <section className="lcf-tr"><button type="button" className="lc-gde" onClick={ficha}>{E2(`Ver en la página de ${b.name}`, `See it on ${b.name}`)}</button></section>
      </aside></div>
    </div>
  </div>;
}
