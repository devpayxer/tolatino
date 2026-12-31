"use client";
/* 30 dic (MF) · El muro de Comunidad en la app nueva. Los filtros, lo que llega en vivo, votar, guardar, el menú y «Ver más» son los de ../Muro.tsx: aquí solo se pinta lo que manda. */
import { Ic } from "@tolatino/ui/limpio-cliente";
import { Vacio } from "@tolatino/ui/limpio-mas";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { rango, type Filtros } from "@/lib/comunidad-comun";
import { dosIdiomas } from "@/lib/dos-idiomas";
import type { CtxMuro } from "../Muro";
import { abrirReglas, Cara, Marco } from "./Marco";
import { Publicacion } from "./Publicacion";

export function MuroVista({ es, yo, ciudad, abierta, filtros, ui, tr, pubs, mas, cargando, nuevas, arriba, verNuevas, acc, ir, verMas, chips, filtOn, vacio, dib = {} }: CtxMuro) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), router = useRouter(), rk = rango(yo.rango), sig = filtros.tab === "sig";
  const filtra = () => ui.setHoja({ title: E2("Qué ves primero", "What you see first"), extra: <QueVes es={es} f={filtros} listo={(f) => { ui.setHoja(null); ir(f); }} /> });
  const cabeza = <>
    <div className="lc-cmh" data-screen-label="Comunidad · encabezado del módulo"><h1 className="lc-hola">{E2("Comunidad", "Community")}</h1>
      <button type="button" role="link" className="lc-red lc-gr lc-solo" aria-label={yo.sinLeer ? E2(`Mensajes con vecinos, ${yo.sinLeer} sin leer`, `Messages with neighbors, ${yo.sinLeer} unread`) : E2("Mensajes con vecinos", "Messages with neighbors")} onClick={() => router.push("/comunidad/mensajes")}><Ic n="env2" s={21} />{yo.sinLeer > 0 ? <i className="lc-pto lc-vi" /> : null}</button>
      <button type="button" role="link" className="lc-b2 lc-solo" data-screen-label="Comunidad · tu rango" aria-label={E2(`Tu rango: ${rk.es}`, `Your rank: ${rk.en}`)} onClick={() => router.push("/comunidad/rango")}><Ic n="estr" s={18} />{es ? rk.es : rk.en}</button></div>
    {yo.invitado ? <p className="lc-gris lc-invd">{E2(`Estás de visita en ${ciudad}. Eres de ${yo.invitado}.`, `You're visiting ${ciudad}. You're from ${yo.invitado}.`)}</p> : null}
    <div className="lc-cma lc-solo">{([["/comunidad/hoy", dib.voz, E2("Hoy en el barrio", "Today nearby")], ["/comunidad/tabla", dib.podio, E2("Tabla del mes", "Leaderboard")], ["/comunidad/monedas", dib.monedas, E2("Monedas", "Coins")]] as const).map(([h, ic, l]) => <button key={h} type="button" onClick={() => router.push(h)}><span aria-hidden="true">{ic}</span><b>{l}</b></button>)}</div>
  </>;
  return (
    <Marco es={es} yo={yo} ui={ui} code="APP-COM-FEED" titulo={E2("Comunidad", "Community")} cabeza={cabeza}>
      <div data-screen-label="APP-COM-FEED · conversación">
        <button type="button" role="link" className="lc-cme" data-screen-label="Comunidad · publicar" aria-label={E2("Publicar", "Post")} onClick={() => router.push("/comunidad/nuevo")}><Cara foto={yo.foto} ini={yo.ini} /><span>{E2(`¿Qué pasa en tu barrio, ${yo.primer}?`, `What's happening nearby, ${yo.primer}?`)}</span><Ic n="img" s={22} /></button>
        <div className="lc-chips" role="group" aria-label={E2("Qué quieres ver", "What to see")}><button type="button" className={`lc-chip${filtOn ? " lc-si" : ""}`} aria-label={E2("Distancia y orden", "Distance and order")} aria-haspopup="dialog" onClick={filtra}><Ic n="filtro" s={19} /></button>
          {chips.map(([k, l, f, on]) => <button key={k} type="button" className={`lc-chip${on ? " lc-si" : ""}`} aria-pressed={on} onClick={() => ir(f)}>{l}</button>)}</div>
        <div aria-live="polite" className="lc-nuev" style={arriba == null ? undefined : { top: arriba }}>{nuevas.length ? <button type="button" className="lc-nue" data-screen-label="Comunidad · publicaciones nuevas" onClick={verNuevas}><Ic n="env" s={17} />{nuevas.length} {nuevas.length === 1 ? E2("publicación nueva", "new post") : E2("publicaciones nuevas", "new posts")}</button> : null}</div>
        {pubs.map((p) => (
          <Publicacion key={p.id} p={p} es={es} tr={tr} onOpen={() => router.push(`/comunidad/p/${p.id}`)} onMenu={() => acc.menu(p)} onAuthor={p.autor.id && !p.autor.oficial ? () => router.push(`/comunidad/v/${p.autor.id}`) : undefined} onVote={yo.participa.includes(p.ciudad) ? (v) => void acc.votar(p, v) : undefined}
            onPoll={yo.participa.includes(p.ciudad) ? (k) => void acc.encuesta(p, k) : undefined} onSave={() => void acc.guardar(p)} onShare={() => void acc.compartir(p)} onBiz={(id) => router.push(`/n/${id}`)} />))}
        {pubs.length ? null : <Vacio icono={dib.gente} t={vacio.t} d={sig ? E2("Cuando sigas a un vecino, aquí ves lo que publica, aunque sea de otra ciudad.", "When you follow a neighbor, you see their posts here, even from another city.") : vacio.cta ? vacio.s : E2("Prueba con otra distancia.", "Try another distance.")} b={vacio.cta && abierta ? E2("Publicar", "Post") : !sig && (filtOn || filtros.kind) ? E2("Ver todo", "See all") : undefined} al={vacio.cta ? () => router.push("/comunidad/nuevo") : () => ir({ tab: "todo", kind: null, dist: 0, orden: "top" })} data-screen-label="Comunidad · vacío" />}
        {mas ? <button type="button" className="lc-b2 lc-anc" disabled={cargando} onClick={() => void verMas()}>{cargando ? E2("Cargando…", "Loading…") : E2("Ver más", "See more")}</button> : null}
        <p className="lc-gris lc-fin">{E2("Aquí nada se compra: el orden lo ponen los vecinos.", "Nothing is for sale here: neighbors set the order.")} <button type="button" className="lc-lnk lc-ln2" onClick={() => abrirReglas(ui, es, ciudad)}>{E2("Reglas del barrio", "Neighborhood rules")}</button></p>
      </div>
    </Marco>);
}

/* Qué tan cerca y en qué orden: se escogen los dos y «Listo» los pone (las mismas distancias y el mismo orden que da el servidor). */
function QueVes({ es, f, listo }: { es: boolean; f: Filtros; listo: (f: Pick<Filtros, "dist" | "orden">) => void }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), [dist, setDist] = useState(f.dist), [orden, setOrden] = useState(f.orden);
  const op = (k: string, l: string, on: boolean, al: () => void) => <button key={k} type="button" className={`lc-opp${on ? " lc-si" : ""}`} aria-pressed={on} onClick={al}>{l}</button>;
  return (
    <div data-screen-label="Comunidad · qué ves primero">
      <h3>{E2("Qué tan cerca", "How close")}</h3><div className="lc-opps">{([0, 5, 10, 30] as const).map((n) => op(String(n), n ? E2(`A ${n} millas`, `Within ${n} miles`) : E2("Toda la ciudad", "The whole city"), dist === n, () => setDist(n)))}</div>
      <h3>{E2("En qué orden", "In what order")}</h3><div className="lc-opps">{op("new", E2("Lo más nuevo", "Newest"), orden === "new", () => setOrden("new"))}{op("top", E2("Lo más votado", "Top voted"), orden === "top", () => setOrden("top"))}</div>
      <button type="button" className="lc-gde lc-mt" onClick={() => listo({ dist, orden })}>{E2("Listo", "Done")}</button>
    </div>);
}
