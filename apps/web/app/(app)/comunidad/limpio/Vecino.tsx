"use client";
/* 30 dic (MF) · El perfil de un vecino en la app nueva. Seguir, mensaje, el menú, editar, votar y «Ver más» son los de ../v/[id]/Vecino.tsx: aquí solo se pinta lo que manda. */
import "@tolatino/ui/limpio-vecino.css";
import { Ic } from "@tolatino/ui/limpio-cliente";
import { Grupo, Interruptor, Pildora, Renglon, Vacio } from "@tolatino/ui/limpio-mas";
import { useRouter } from "next/navigation";
import { MAX_APODO, MAX_BIO } from "@/lib/comunidad-filtro";
import { marcaAnfitrion, PERFIL_ANF, rango } from "@/lib/comunidad-comun";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { Editar, type CtxEditar, type CtxVecino } from "../v/[id]/Vecino";
import { Cara, Marco, numL } from "./Marco";
import { Publicacion } from "./Publicacion";

const primero = (n: string) => n.split(/\s+/)[0] ?? n;

export function VecinoVista(p: CtxVecino) {
  const { es, yo, ciudad, ui, vec } = p, E2 = (a: string, b: string) => dosIdiomas(es, a, b), router = useRouter();
  if (!p.v) {
    const b = p.bloqueado, m = b ? marcaAnfitrion(b.anfitrion, es) : null;
    return (
      <Marco es={es} yo={yo} ui={ui} code="APP-COM-VECINO" titulo={E2("Vecino", "Neighbor")}>
        <div data-screen-label="APP-COM-VECINO · no está">
          <Vacio t={b ? E2(`Bloqueaste a ${b.nombre}`, `You blocked ${b.nombre}`) + (m ? ` · ${m}` : "") : E2("No encontramos a este vecino", "We could not find this neighbor")}
            d={b ? E2("No ves lo que publica y no te puede escribir. No le avisamos.", "You don't see their posts and they can't message you. We didn't tell them.") : E2("Puede que ya no esté en la Comunidad.", "They may no longer be in the Community.")}
            b={b ? E2("Desbloquear", "Unblock") : E2("Volver a la Comunidad", "Back to the Community")} al={b ? () => { void vec.deshacer(b.id, "block")(); } : () => router.push("/comunidad")} />
          {b ? <button type="button" className="lc-b2 lc-anc" onClick={() => router.push("/comunidad")}>{E2("Volver a la Comunidad", "Back to the Community")}</button> : null}
        </div>
      </Marco>);
  }
  const { v, tr, sigo, pubs, mas, busy, acc, seguir, menu, verMas } = p;
  const anf = marcaAnfitrion(v.anfitrion, es), rk = rango(v.rango), pueblo = (v.ciudad ?? ciudad).split(",")[0]!;
  const lugar = [v.zona ? (es ? v.zona.es : v.zona.en) : null, v.ciudad?.split(",")[0]].filter(Boolean).join(", ");
  const meta = [lugar || null, v.desde && v.ciudad ? E2(`En ${pueblo} desde ${v.desde}`, `In ${pueblo} since ${v.desde}`) : null].filter(Boolean).join(". ");
  const editar = () => ui.setHoja({ title: E2("Editar mi perfil", "Edit my profile"), sub: E2("Lo ven los vecinos con cuenta. Sin teléfonos, correos ni direcciones.", "Neighbors with an account see it. No phones, emails or addresses."), extra: <Editar es={es} v={v} ui={ui} Vista={EditarVista} /> });
  const lista = (l: string) => () => router.push(`/cuenta/vecinos?l=${l}`);
  const cifras = v.cuentas ? ([[v.cuentas.publicaciones, v.cuentas.publicaciones === 1 ? E2("Publicación", "Post") : E2("Publicaciones", "Posts"), null],
    [v.cuentas.seguidores, v.cuentas.seguidores === 1 ? E2("Seguidor", "Follower") : E2("Seguidores", "Followers"), v.yo ? lista("seguidores") : null],
    [v.cuentas.siguiendo, E2("Siguiendo", "Following"), v.yo ? lista("siguiendo") : null]] as const) : null;
  return (
    <Marco es={es} yo={yo} ui={ui} code={v.yo ? "APP-COM-VECINO · yo" : "APP-COM-VECINO"} titulo={v.yo ? E2("Mi perfil", "My profile") : E2("Vecino", "Neighbor")}
      der={v.yo ? undefined : <button type="button" className="lc-red" aria-label={E2("Opciones", "Options")} onClick={menu}><Ic n="pts" /></button>}>
      <div data-screen-label="APP-COM-VECINO · perfil">
        <div className="lc-vcab"><span className={v.fundador ? "lc-vfun" : undefined}><Cara foto={v.foto} ini={v.ini} s={v.fundador ? 75 : 84} /></span><div><h2>{v.nombre}</h2>{v.apodo ? <p>{E2(`Le dicen «${v.apodo}»`, `Goes by «${v.apodo}»`)}</p> : null}{meta ? <p className="lc-gris">{meta}</p> : null}</div></div>
        <div className="lc-opps lc-vin">
          {anf ? <span data-anfitrion="1"><Pildora c="vi">{anf}</Pildora></span> : v.yo ? <button type="button" className="lc-pil lc-vi lc-pbt" onClick={() => router.push("/comunidad/rango")}>{es ? rk.es : rk.en}</button> : <Pildora c="vi">{es ? rk.es : rk.en}</Pildora>}
          {v.fundador && !v.insignias.some((b) => b.k === "fund") ? <Pildora>{v.yo ? E2(`Fundadores, #${numL(v.fundador, es)}`, `Founders, #${numL(v.fundador, es)}`) : E2(`Fundador de ${pueblo}`, `${pueblo} founder`)}</Pildora> : null}
          {v.insignias.length ? <span className="lc-ins" data-screen-label="APP-COM-VECINO · insignias">{v.insignias.map((b) => <button key={b.k} type="button" className="lc-pil lc-pbt" onClick={() => ui.setHoja({ title: es ? b.t.es : b.t.en, sub: es ? b.s.es : b.s.en, listo: E2("Entendido", "Got it") })}>{es ? b.t.es : b.t.en}{b.k === "fund" && v.yo && v.fundador ? `, #${numL(v.fundador, es)}` : ""}</button>)}</span> : null}
        </div>
        {anf ? <p className="lc-bio" data-screen-label="APP-COM-VECINO · voz de la casa">{es ? PERFIL_ANF.es : PERFIL_ANF.en}</p> : v.bio ? <p className="lc-bio lc-pre">{v.bio}</p> : null}
        {cifras ? <div className="lc-trio">{cifras.map(([n, l, on]) => { const x = <><b>{numL(n, es)}</b><small>{l}</small></>; return on ? <button key={l} type="button" role="link" onClick={on}>{x}</button> : <div key={l}>{x}</div>; })}</div> : null}
        {v.yo ? <button type="button" className="lc-b2 lc-anc lc-edi" onClick={editar}>{E2("Editar mi perfil", "Edit my profile")}</button> : (
          <>
            <div className="lc-vbt"><button type="button" className={sigo ? "lc-b2" : "lc-b1"} disabled={busy} onClick={() => void seguir()}>{sigo ? E2("Siguiendo", "Following") : E2("Seguir", "Follow")}</button>
              {anf ? null : <button type="button" className="lc-b2" disabled={!v.puedeEscribir} onClick={() => router.push(`/comunidad/mensajes/${v.id}`)}>{E2("Mensaje", "Message")}</button>}</div>
            {!v.puedeEscribir && !anf ? <p className="lc-gris lc-vno">{E2(`Solo puedes escribirle si ${primero(v.nombre)} te sigue.`, `You can only message ${primero(v.nombre)} if they follow you.`)}</p> : null}
          </>)}
      </div>
      {v.silenciado ? <div className="lc-anun lc-mt" role="note" data-screen-label="APP-COM-VECINO · silenciado"><p>{E2(`Silenciaste a ${primero(v.nombre)}: no ves lo que publica ni comenta. No se entera.`, `You muted ${primero(v.nombre)}: you don't see their posts or comments. They don't know.`)}</p><button type="button" className="lc-lnk" onClick={() => void vec.deshacer(v.id, "mute")()}>{E2("Quitar", "Undo")}</button></div> : null}
      <div data-screen-label="APP-COM-VECINO · publicaciones">
        <Grupo t={v.yo ? E2("Lo que publicaste", "What you posted") : E2("Lo que publicó", "What they posted")}>
          {pubs.map((x) => <Publicacion key={x.id} p={x} es={es} tr={tr} onOpen={() => router.push(`/comunidad/p/${x.id}`)} onMenu={() => acc.menu(x)} onVote={yo.participa.includes(x.ciudad) ? (n) => void acc.votar(x, n) : undefined}
            onPoll={yo.participa.includes(x.ciudad) ? (i) => void acc.encuesta(x, i) : undefined} onSave={() => void acc.guardar(x)} onShare={() => void acc.compartir(x)} onBiz={(id) => router.push(`/n/${id}`)} />)}
          {pubs.length ? null : <Vacio t={v.silenciado ? E2("Lo silenciaste", "You muted them") : v.yo ? E2("Todavía no has publicado", "You have not posted yet") : E2("Todavía no hay nada aquí", "Nothing here yet")}
            d={v.silenciado ? E2("Quita el silencio para ver lo que publica.", "Unmute them to see their posts.") : v.yo ? E2("Pregunta o recomienda a alguien: los puntos llegan cuando otros votan.", "Ask or recommend someone: points come when others vote.") : E2(`${primero(v.nombre)} todavía no ha publicado.`, `${primero(v.nombre)} has not posted yet.`)}
            b={v.yo ? E2("Publicar", "Post") : undefined} al={() => router.push("/comunidad/nuevo")} />}
          {mas ? <button type="button" className="lc-b2 lc-anc" disabled={busy} onClick={() => void verMas()}>{busy ? E2("Cargando…", "Loading…") : E2("Ver más", "See more")}</button> : null}
        </Grupo>
      </div>
      {v.yo ? <Grupo t={E2("Tu Comunidad", "Your Community")} data-screen-label="APP-COM-VECINO · lo mío">
        <Renglon ic="estr" t={es ? rk.es : rk.en} d={E2(`${numL(v.puntos, es)} puntos, tu rango y la tabla`, `${numL(v.puntos, es)} points, your rank and the board`)} al={() => router.push("/comunidad/rango")} />
        <Renglon ic="mon" t={E2(`${numL(v.monedas ?? 0, es)} monedas`, `${numL(v.monedas ?? 0, es)} coins`)} d={E2("Cupones del barrio, sin valor en dinero", "Neighborhood coupons, no cash value")} al={() => router.push("/comunidad/monedas")} />
        <Renglon ic="gente" t={E2("Siguiendo y seguidores", "Following and followers")} d={v.cuentas ? `${v.cuentas.siguiendo} ${E2("siguiendo", "following")}, ${v.cuentas.seguidores} ${v.cuentas.seguidores === 1 ? E2("seguidor", "follower") : E2("seguidores", "followers")}` : undefined} al={lista("siguiendo")} />
        <Renglon ic="x" t={E2("Bloqueados y silenciados", "Blocked and muted")} d={E2("Con deshacer", "With undo")} al={lista("bloqueados")} />
        <Renglon ic="env2" t={E2("Mensajes", "Messages")} d={E2("Solo con quien te sigue", "Only with people who follow you")} al={() => router.push("/comunidad/mensajes")} />
        <Renglon ic="comp" t={E2("Invita vecinos", "Invite neighbors")} d={E2("Cuenta para Capitán, sin dinero", "Counts toward Captain, no money")} al={() => router.push("/cuenta/invitar")} />
      </Grupo> : null}
    </Marco>);
}

/* La hoja de «Editar mi perfil»: los mismos campos y topes. */
function EditarVista({ es, bio, setBio, apodo, setApodo, desde, setDesde, ocultar, setOcultar, err, busy, guardar }: CtxEditar) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  return (
    <div className="lc-edf" data-screen-label="APP-COM-VECINO · editar">
      <label><span>{E2("Preséntate", "Introduce yourself")} <small>{bio.length}/{MAX_BIO}</small></span><textarea value={bio} onChange={(e) => setBio(e.target.value.slice(0, MAX_BIO))} rows={3} aria-label={E2("Presentación", "Intro")} placeholder={E2("Ej.: Mamá de dos, enfermera de noche.", "E.g.: Mom of two, night nurse.")} /></label>
      <label><span>{E2("¿Cómo te dicen?", "What do people call you?")} <small>{E2("Opcional", "Optional")}</small></span><input value={apodo} onChange={(e) => setApodo(e.target.value.slice(0, MAX_APODO))} aria-label={E2("Cómo te dicen", "Nickname")} placeholder={E2("Ej.: Anita", "E.g. Anita")} /></label>
      <label><span>{E2("¿Desde qué año vives aquí?", "Since what year have you lived here?")} <small>{E2("Opcional", "Optional")}</small></span><input value={desde} onChange={(e) => setDesde(e.target.value.replace(/\D/g, "").slice(0, 4))} inputMode="numeric" aria-label={E2("Desde qué año", "Since what year")} placeholder="2014" /></label>
      <Interruptor t={E2("Ocultar mis cuentas", "Hide my counts")} d={E2("Los vecinos no ven cuántas publicaciones, seguidores ni seguidos tienes.", "Neighbors don't see how many posts, followers or following you have.")} si={ocultar} al={() => setOcultar(!ocultar)} />
      {err ? <p className="lc-err" role="alert">{err}</p> : null}
      <button type="button" className="lc-gde" disabled={busy} onClick={() => void guardar()}>{busy ? E2("Guardando…", "Saving…") : E2("Guardar", "Save")}</button>
    </div>);
}
