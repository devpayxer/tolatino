"use client";
/* 30 dic (MF) · «Hoy en el barrio» en la app nueva, con cuenta (dentro de Comunidad) y sin ella (público). La lista y «Ver más» son los de ../hoy/Hoy.tsx. */
import { volverA } from "@/lib/volver-atras";
import "@tolatino/ui/limpio-comunidad.css";
import "@tolatino/ui/limpio-vecino.css";
import "@tolatino/ui/limpio-lista.css";
import { Ic } from "@tolatino/ui/limpio-cliente";
import { BarraAtras, Grupo, Vacio } from "@tolatino/ui/limpio-mas";
import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { finHoy, HOY_CATS, type PaginaHoy } from "@/lib/hoy-comun";
import type { Tarjeta } from "@/lib/tarjeta";
import { dosIdiomas } from "@/lib/dos-idiomas";
import type { TarjetaL } from "@/lib/tarjetas-limpias";
import { TarjetaLimpia } from "../../limpio/Tarjeta";
import { useAncho, useComUi, type YoCom } from "../Marco";
import { CuerpoHoy, type CtxHoy, type TextosTarjeta } from "../hoy/Hoy";
import { Marco } from "./Marco";
import { TarjetaHoyN } from "./TiraHoy";

type Dib = { gente?: ReactNode; pagina?: ReactNode };
type Base = { vende: boolean; es: boolean; ciudad: string; cat: string; d: PaginaHoy; nuevos: Tarjeta[]; tx: TextosTarjeta; dib?: Dib };

function Cuerpo({ es, ciudad, cat, nuevos, historias, mas, cargando, verMas }: CtxHoy) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), router = useRouter();
  return (
    <div data-screen-label="APP-COM-HOY · Hoy en el barrio">
      <p className="lc-gris">{E2(`Lo que traen hoy los negocios de ${ciudad}. Se borra a las 24 horas.`, `What ${ciudad} businesses have today. Gone in 24 hours.`)}</p>
      <div className="lc-chips lc-quieto" role="group" aria-label={E2("Categorías", "Categories")}>{HOY_CATS.map((c) => <button key={c.k} type="button" className={`lc-chip${cat === c.k ? " lc-si" : ""}`} aria-pressed={cat === c.k} onClick={() => router.push(c.k === "todo" ? "/comunidad/hoy" : `/comunidad/hoy?c=${c.k}`)}>{es ? c.l.es : c.l.en}</button>)}</div>
      {historias.length ? <div className="lc-hoyg" data-screen-label="Hoy en el barrio · historias">{historias.map((h) => <TarjetaHoyN key={h.id} h={h} es={es} onAbre={(x) => router.push(finHoy(x))} />)}</div> : (
        <div data-screen-label="Hoy en el barrio · vacío">
          {cat !== "todo" ? <p className="lc-gris lc-mt">{E2("Hoy no hay avisos de esta clase.", "No notices of this kind today.")}</p> : <Vacio t={E2("Hoy todavía no hay avisos", "No notices yet today")} d={E2("Cuando un negocio publique una oferta o una novedad, sale aquí 24 horas.", "When a business posts a deal or an update, it shows here for 24 hours.")} />}
          {nuevos.length > 0 ? <Grupo t={E2("Nuevos en el barrio", "New in the neighborhood")}>
            {(["pro", "free"] as const).map((pl) => (nuevos.some((b) => b.plan === pl) ? <div key={pl} className="lc-rejl lc-nvo" data-lista={pl}>
              {nuevos.filter((b) => b.plan === pl).map((b) => <TarjetaLimpia key={b.id} es={es} b={b as TarjetaL} origen="hoy" />)}</div> : null))}
          </Grupo> : null}
        </div>)}
      {mas ? <button type="button" className="lc-b2 lc-anc" disabled={cargando} onClick={() => void verMas()}>{cargando ? E2("Cargando…", "Loading…") : E2("Ver más", "See more")}</button> : null}
    </div>);
}
/* En el teléfono, las dos pestañas del módulo (en la computadora ya están en el menú de la izquierda). */
function Pestanas({ es, al }: { es: boolean; al: () => void }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  return <nav className="lc-cmt lc-solo" aria-label={E2("Comunidad", "Community")} data-screen-label="Comunidad · pestañas">
    <button type="button" onClick={al}>{E2("Conversación", "Conversation")}</button>
    <button type="button" aria-current="page">{E2("Hoy en el barrio", "Today nearby")}</button></nav>;
}
function Negocio({ es, dib }: { es: boolean; dib?: Dib }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), router = useRouter();
  return <section className="lc-publi lc-sec" data-screen-label="Hoy en el barrio · para negocios"><span aria-hidden="true">{dib?.pagina ?? <Ic n="tienda" />}</span><div><h2>{E2("¿Tienes un negocio?", "Have a business?")}</h2>
    <p>{E2("Publica tus novedades y salen aquí 24 horas.", "Post your updates and they show here for 24 hours.")}</p>
    <button type="button" role="link" className="lc-b1" onClick={() => router.push("/publica")}>{E2("Publicar mi negocio", "List my business")}</button></div></section>;
}

export function HoyVecinoVista({ es, yo, ciudad, cat, d, nuevos, tx, vende, dib }: Base & { yo: YoCom }) {
  const ui = useComUi(yo), router = useRouter();
  return (
    <Marco es={es} yo={yo} ui={ui} code="APP-COM-HOY" titulo={es ? "Hoy en el barrio" : "Today nearby"} aside={false}>
      <Pestanas es={es} al={() => volverA(router, "/comunidad")} />
      <CuerpoHoy vende={vende} es={es} ciudad={ciudad} cat={cat} d={d} nuevos={nuevos} ancho={0} tx={tx} Vista={Cuerpo} />
      <Negocio es={es} dib={dib} />
    </Marco>);
}

export function HoyPublicoVista({ es, ciudad, cat, d, nuevos, conSesion, tx, vende, dib }: Base & { estado: string; conSesion: boolean }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), router = useRouter(), D = useAncho() >= 1024;
  const entrar = () => router.push(conSesion ? "/comunidad" : `/entrar?volver=${encodeURIComponent("/comunidad")}`);
  return (
    <div data-lc="" data-comunidad-nueva="" data-screen-label={`APP-COM-HOY · ${D ? "desktop" : "móvil"} · público`}><div className="lc-pag lc-cmp">
      <BarraAtras t={E2("Hoy en el barrio", "Today nearby")} volver={E2("Volver", "Back")} al={() => volverA(router, "/comunidad")} />
      <Pestanas es={es} al={entrar} />
      <CuerpoHoy vende={vende} es={es} ciudad={ciudad} cat={cat} d={d} nuevos={nuevos} ancho={0} tx={tx} Vista={Cuerpo} />
      <section className="lc-publi lc-sec" data-screen-label="Hoy en el barrio · la conversación"><span aria-hidden="true">{dib?.gente}</span><div><h2>{E2("La conversación es para vecinos", "The conversation is for neighbors")}</h2>
        <p>{E2("Entra para leer las respuestas y recomendar.", "Sign in to read the answers and recommend.")}</p>
        <button type="button" className="lc-b1" onClick={entrar}>{conSesion ? E2("Ir a la comunidad", "Go to community") : E2("Entrar", "Sign in")}</button></div></section>
      <Negocio es={es} dib={dib} />
    </div></div>);
}
