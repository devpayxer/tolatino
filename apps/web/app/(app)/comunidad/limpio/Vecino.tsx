"use client";
/* 30 dic (MF) · El perfil de un vecino en la app nueva. Seguir, mensaje, el menú, editar, votar y «Ver más» son los de ../v/[id]/Vecino.tsx: aquí solo se pinta lo que manda. */
import { volverA } from "@/lib/volver-atras";
import "@tolatino/ui/limpio-vecino.css";
import { Ic } from "@tolatino/ui/limpio-cliente";
import { Grupo, Interruptor, Pildora, Renglon, Vacio } from "@tolatino/ui/limpio-mas";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { MAX_APODO, MAX_BIO } from "@/lib/comunidad-filtro";
import { marcaAnfitrion, PERFIL_ANF, rango } from "@/lib/comunidad-comun";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { refrescar } from "@/lib/nativo/senal";
import { vecPerfil } from "../acciones";
import type { ComUi } from "../Marco";
import { Editar, type CtxEditar, type CtxVecino } from "../v/[id]/Vecino";
import { Cara, Marco, numL } from "./Marco";
import { Publicacion } from "./Publicacion";

const primero = (n: string) => n.split(/\s+/)[0] ?? n, sinPunto = (n: string) => n.replace(/\.$/, "");

export function VecinoVista(p: CtxVecino) {
  const { es, yo, ciudad, ui, vec } = p, E2 = (a: string, b: string) => dosIdiomas(es, a, b), router = useRouter();
  if (!p.v) {
    const b = p.bloqueado, m = b ? marcaAnfitrion(b.anfitrion, es) : null;
    return (
      <Marco es={es} yo={yo} ui={ui} code="APP-COM-VECINO" titulo={E2("Vecino", "Neighbor")}>
        <div data-screen-label="APP-COM-VECINO · no está">
          <Vacio t={b ? E2(`Bloqueaste a ${b.nombre}`, `You blocked ${b.nombre}`) + (m ? ` · ${m}` : "") : E2("No encontramos a este vecino", "We could not find this neighbor")}
            d={b ? E2("No ves lo que publica y no te puede escribir. No le avisamos.", "You don't see their posts and they can't message you. We didn't tell them.") : E2("Puede que ya no esté en la Comunidad.", "They may no longer be in the Community.")}
            b={b ? E2("Desbloquear", "Unblock") : E2("Volver a Comunidad", "Back to Community")} al={b ? () => { void vec.deshacer(b.id, "block")(); } : () => volverA(router, "/comunidad")} />
        </div>
      </Marco>);
  }
  const { v, tr, sigo, pubs, mas, busy, acc, seguir, menu, verMas } = p;
  const anf = marcaAnfitrion(v.anfitrion, es), rk = rango(v.rango), pueblo = (v.ciudad ?? ciudad).split(",")[0]!;
  const lugar = [v.zona ? (es ? v.zona.es : v.zona.en) : null, v.ciudad?.split(",")[0]].filter(Boolean).join(", ");
  const meta = v.desde && v.ciudad ? E2(`En ${pueblo} desde ${v.desde}`, `In ${pueblo} since ${v.desde}`) : lugar;
  const editar = () => ui.setHoja({ title: E2("Editar mi perfil", "Edit my profile"), extra: <Editar es={es} v={v} ui={ui} Vista={EditarVista} /> });
  const lista = (l: string) => () => router.push(`/cuenta/vecinos?l=${l}`);
  const cifras = v.cuentas && !(v.yo && v.ocultar) ? ([[v.cuentas.publicaciones, v.cuentas.publicaciones === 1 ? E2("Publicación", "Post") : E2("Publicaciones", "Posts"), null],
    [v.cuentas.seguidores, v.cuentas.seguidores === 1 ? E2("Seguidor", "Follower") : E2("Seguidores", "Followers"), v.yo ? lista("seguidores") : null],
    [v.cuentas.siguiendo, E2("Siguiendo", "Following"), v.yo ? lista("siguiendo") : null]] as const) : null;
  return (
    <Marco es={es} yo={yo} ui={ui} code={v.yo ? "APP-COM-VECINO · yo" : "APP-COM-VECINO"} titulo={v.yo ? E2("Mi perfil", "My profile") : E2("Vecino", "Neighbor")}
      der={v.yo ? undefined : <button type="button" className="lc-red" aria-label={E2("Opciones", "Options")} onClick={menu}><Ic n="pts" /></button>}>
      <div data-screen-label="APP-COM-VECINO · perfil">
        <div className="lc-vcab"><Cara foto={v.foto} ini={v.ini} s={84} /><div><h2>{v.nombre}</h2>{v.apodo ? <p>{E2(`Le dicen «${v.apodo}»`, `Goes by «${v.apodo}»`)}</p> : null}{anf ? <p className="lc-gris" data-anfitrion="1">{anf}</p> : meta ? <p className="lc-gris">{meta}</p> : null}</div></div>
        <div className="lc-opps lc-vin">
          {anf ? null : v.yo ? <button type="button" className="lc-pil lc-vi lc-pbt" onClick={() => router.push("/comunidad/rango")}>{es ? rk.es : rk.en}</button> : <Pildora c="vi">{es ? rk.es : rk.en}</Pildora>}
          {v.fundador && !v.insignias.some((b) => b.k === "fund") ? <Pildora>{E2("Fundador", "Founder")}</Pildora> : null}
          {v.insignias.length ? <span className="lc-ins" data-screen-label="APP-COM-VECINO · insignias">{v.insignias.map((b) => <button key={b.k} type="button" className="lc-pil lc-pbt" onClick={() => ui.setHoja({ title: es ? b.t.es : b.t.en, sub: es ? b.s.es : b.s.en, listo: E2("Entendido", "Got it") })}>{es ? b.t.es : b.t.en}</button>)}</span> : null}
        </div>
        {anf ? <p className="lc-bio" data-screen-label="APP-COM-VECINO · voz de la casa">{es ? PERFIL_ANF.es : PERFIL_ANF.en}</p> : v.bio ? <p className="lc-bio lc-pre">{v.bio}</p> : null}
        {cifras ? <div className="lc-trio">{cifras.map(([n, l, on]) => { const x = <><b>{numL(n, es)}</b><small>{l}</small></>; return on ? <button key={l} type="button" role="link" onClick={on}>{x}</button> : <div key={l}>{x}</div>; })}</div> : null}
        {v.yo ? <button type="button" className="lc-b2 lc-anc lc-edi" onClick={editar}>{E2("Editar mi perfil", "Edit my profile")}</button> : (
          <>
            <div className="lc-vbt"><button type="button" className={sigo ? "lc-b2" : "lc-b1"} disabled={busy} onClick={() => void seguir()}>{sigo ? E2("Siguiendo", "Following") : E2("Seguir", "Follow")}</button>
              {anf ? null : <button type="button" className="lc-b2" onClick={() => (v.puedeEscribir ? router.push(`/comunidad/mensajes/${v.id}`) : ui.setHoja({ title: E2(`Todavía no le puedes escribir a ${primero(v.nombre)}`, `You can't message ${primero(v.nombre)} yet`), sub: E2(`Solo puedes escribirle si ${primero(v.nombre)} te sigue.`, `You can only message ${primero(v.nombre)} if they follow you.`) }))}>{E2("Mensaje", "Message")}</button>}</div>
          </>)}
      </div>
      {v.silenciado ? <div className="lc-anun lc-mt" role="note" data-screen-label="APP-COM-VECINO · silenciado"><p>{E2(`Silenciaste a ${v.nombre}: no ves lo que publica.`, `You muted ${v.nombre}: you don't see their posts.`)}</p><button type="button" className="lc-b2" onClick={() => void vec.deshacer(v.id, "mute")()}>{E2("Quitar", "Undo")}</button></div> : <div data-screen-label="APP-COM-VECINO · publicaciones">
        <Grupo t={v.yo ? E2("Lo que publicaste", "What you posted") : E2("Lo que publicó", "What they posted")}>
          {pubs.map((x) => <Publicacion key={x.id} p={x} es={es} tr={tr} onOpen={() => router.push(`/comunidad/p/${x.id}`)} onMenu={() => acc.menu(x)} onVote={yo.participa.includes(x.ciudad) ? (n) => void acc.votar(x, n) : undefined}
            onPoll={yo.participa.includes(x.ciudad) ? (i) => void acc.encuesta(x, i) : undefined} onSave={() => void acc.guardar(x)} onShare={() => void acc.compartir(x)} onBiz={(id) => router.push(`/n/${id}`)} />)}
          {pubs.length ? null : <p className="lc-gris">{v.yo ? E2("Todavía no has publicado.", "You have not posted yet.") : E2(`${sinPunto(v.nombre)} todavía no ha publicado.`, `${sinPunto(v.nombre)} has not posted yet.`)}</p>}
          {mas ? <button type="button" className="lc-b2 lc-anc" disabled={busy} onClick={() => void verMas()}>{busy ? E2("Cargando…", "Loading…") : E2("Ver más", "See more")}</button> : null}
        </Grupo>
      </div>}
      {v.yo ? <Grupo t={E2("Tu Comunidad", "Your Community")} data-screen-label="APP-COM-VECINO · lo mío">
        <Renglon ic="gente" t={E2("Siguiendo y seguidores", "Following and followers")} d={E2("Y a quién bloqueaste", "And who you blocked")} al={lista("siguiendo")} />
        <Renglon ic="env2" t={E2("Mensajes con vecinos", "Messages with neighbors")} d={E2("Solo con quien te sigue", "Only with people who follow you")} al={() => router.push("/comunidad/mensajes")} />
        <Renglon ic="comp" t={E2("Invita vecinos", "Invite neighbors")} d={E2("Cuenta para Capitán", "Counts toward Captain")} al={() => router.push("/cuenta/invitar")} />
        <Ocultar key={String(v.ocultar)} es={es} v={v} ui={ui} />
      </Grupo> : null}
    </Marco>);
}

/* «Ocultar mis cuentas»: lo mismo que guardaba la hoja de editar (vecPerfil), con lo demás del perfil tal como está. */
function Ocultar({ es, v, ui }: { es: boolean; v: NonNullable<CtxVecino["v"]>; ui: ComUi }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), router = useRouter(), [si, setSi] = useState(v.ocultar), [busy, setBusy] = useState(false);
  const cambia = async () => {
    if (busy) return;
    const n = !si; setSi(n); setBusy(true);
    const r = await vecPerfil({ bio: v.bio ?? "", apodo: v.apodo ?? "", desde: v.desde, ocultar: n }).catch(() => null);
    setBusy(false);
    if (r?.ok) { refrescar(router); return; }
    setSi(!n); ui.setAviso({ t: r && r.msg ? (es ? r.msg.es : r.msg.en) : E2("No se pudo. Revisa tu conexión.", "Could not do it. Check your connection.") });
  };
  return <Interruptor t={E2("Ocultar mis cuentas", "Hide my counts")} d={E2("Nadie ve cuántos seguidores tienes", "Nobody sees how many followers you have")} si={si} off={busy} al={() => void cambia()} />;
}

/* La hoja de «Editar mi perfil»: los mismos campos y topes. */
function EditarVista({ es, bio, setBio, apodo, setApodo, desde, setDesde, err, busy, guardar }: CtxEditar) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), op = <em className="lc-ln"> {E2("si quieres", "if you want")}</em>;
  return (
    <div data-screen-label="APP-COM-VECINO · editar">
      <label className="lc-campo"><b>{E2("Preséntate", "Introduce yourself")}{op}</b><input value={bio} onChange={(e) => setBio(e.target.value.slice(0, MAX_BIO))} aria-label={E2("Presentación", "Intro")} placeholder={E2("Mamá de dos, enfermera de noche", "Mom of two, night nurse")} /></label>
      <label className="lc-campo"><b>{E2("¿Cómo te dicen?", "What do people call you?")}{op}</b><input value={apodo} onChange={(e) => setApodo(e.target.value.slice(0, MAX_APODO))} aria-label={E2("Cómo te dicen", "Nickname")} placeholder="Anita" /></label>
      <label className="lc-campo"><b>{E2("¿Desde qué año vives aquí?", "Since what year have you lived here?")}{op}</b><input value={desde} onChange={(e) => setDesde(e.target.value.replace(/\D/g, "").slice(0, 4))} inputMode="numeric" aria-label={E2("Desde qué año", "Since what year")} placeholder="2012" /></label>
      <p className="lc-gris lc-baj">{E2("Lo ven los vecinos con cuenta. Sin teléfonos ni direcciones.", "Neighbors with an account see it. No phone numbers or addresses.")}</p>
      {err ? <p className="lc-err" role="alert">{err}</p> : null}
      <button type="button" className="lc-gde" disabled={busy} onClick={() => void guardar()}>{busy ? E2("Guardando…", "Saving…") : E2("Guardar", "Save")}</button>
    </div>);
}
