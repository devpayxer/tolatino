"use client";
/* 30 dic (MF) · Una publicación y su conversación en la app nueva. Comentar, responder, votar, «Me sirvió», el menú, lo que llega en vivo y los avisos son los de ../p/[id]/Publicacion.tsx y
   ../p/[id]/Hilo.tsx: aquí solo se pinta lo que mandan. */
import "@tolatino/ui/limpio-hilo.css";
import { Ic, salta, Verificado } from "@tolatino/ui/limpio-cliente";
import { Grupo, Pildora, Vacio } from "@tolatino/ui/limpio-mas";
import { useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { MAX_COMENTARIO } from "@/lib/comunidad-filtro";
import { marcaAnfitrion, rango, TIPO } from "@/lib/comunidad-comun";
import type { Cm, Rec } from "@/lib/comunidad-hilo";
import { LINEA988 } from "@/lib/moderacion-comun";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { Hilo, type CtxHilo, type HojasHilo } from "../p/[id]/Hilo";
import type { CtxPublicacion } from "../p/[id]/Publicacion";
import { BuscaNegocio, CaraNegocio } from "./BuscaNegocio";
import { Cara, haceL, Marco, metaDe, numL } from "./Marco";
import { NegocioRec, Publicacion } from "./Publicacion";

const primero = (n: string) => n.split(/\s+/)[0] ?? n;

/* Lo que se toca mucho en un comentario: las dos hojas propias. */
const hojasDe = (es: boolean): HojasHilo => ({
  ediciones: (c, V, ahora) => ({ title: es ? "Ediciones del comentario" : "Comment edits", sub: es ? `De ${c.autor.nombre.replace(/\.$/, "")}. Lo ven todos los vecinos.` : `By ${c.autor.nombre.replace(/\.$/, "")}. All neighbors can see it.`, listo: es ? "Cerrar" : "Close",
    extra: <ol className="lc-lin" data-screen-label="Comentario · ediciones">{V.map((v, i) => <li key={i} className={v.actual ? "lc-si" : undefined} data-version={v.actual ? "actual" : "anterior"}><b>{v.actual ? (es ? "Como está ahora" : "As it is now") : i === V.length - 1 ? "Original" : es ? "Anterior" : "Previous"}</b><small>{haceL(v.at, es, ahora)}</small><p>{v.body}</p></li>)}</ol> }),
  yaEsta: (b, dup, sumar, igual) => ({ title: es ? `Ya recomendaron a ${b.nombre}` : `${b.nombre} is already recommended`,
    sub: dup.mia ? (es ? "Tú ya lo recomendaste aquí." : "You already recommended it here.") : es ? `${dup.quien} ya lo recomendó y ${dup.votos} ${dup.votos === 1 ? "vecino lo votó" : "vecinos lo votaron"}. Suma tu voto para que suba, sin repetirlo.` : `${dup.quien} already recommended it and ${dup.votos} ${dup.votos === 1 ? "neighbor voted" : "neighbors voted"}. Add your vote to lift it without repeating it.`,
    extra: <div className="lc-dosb2" data-screen-label="Comentario · ya lo recomendaron">{dup.mia ? null : <button type="button" className="lc-gde" disabled={dup.miVoto === 1} onClick={sumar}>{dup.miVoto === 1 ? (es ? "Ya sumaste tu voto" : "You already added your vote") : es ? "Sumar mi voto" : "Add my vote"}</button>}<button type="button" className="lc-b2" onClick={igual}>{es ? "Recomendarlo igual" : "Recommend it anyway"}</button></div> }),
});

export function PublicacionVista({ es, yo, ciudad, pub, h, borrada, orden, nueva, crisis, ui, tr, D, acc, alPub, dib = {} }: CtxPublicacion) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), router = useRouter();
  if (!pub || !h || borrada) return (
    <Marco es={es} yo={yo} ui={ui} code="APP-COM-POST" titulo={E2("Publicación", "Post")} back="/comunidad">
      <Vacio icono={dib.gente} data-screen-label="Publicación · no está" t={borrada ? E2("Borraste esta publicación", "You deleted this post") : E2("Esta publicación ya no está", "This post is no longer here")}
        d={borrada ? E2("Puedes deshacerlo en los siguientes segundos.", "You can undo it in the next few seconds.") : E2("La borró quien la publicó o ya no se puede ver.", "It was deleted or can no longer be seen.")} b={E2("Volver a la Comunidad", "Back to the Community")} al={() => router.push("/comunidad")} />
    </Marco>);
  const a = pub.autor, puede = yo.participa.includes(pub.ciudad), abierto = pub.estado === "visible" && !h.cerrados && puede;
  return (
    <Marco es={es} yo={yo} ui={ui} code="APP-COM-POST" titulo={es ? TIPO[pub.kind].es : TIPO[pub.kind].en} back="/comunidad" barra={abierto} antes={a.oficial ? null : (
      <div className="lc-caja lc-autr" data-screen-label="Publicación · autor"><h2>{E2("Quien publica", "Posted by")}</h2>
        <button type="button" role="link" className="lc-fcon" disabled={!a.id} onClick={() => router.push(`/comunidad/v/${a.id}`)}><Cara foto={a.foto} ini={a.ini} s={42} /><span><b>{a.nombre}</b><small>{marcaAnfitrion(a.anfitrion, es) ?? (es ? rango(a.rango).es : rango(a.rango).en)}, {es ? pub.lugar.es : pub.lugar.en}</small></span></button></div>)}>
      {crisis ? <div className="lc-ofer lc-yap" role="note" data-screen-label="Comunidad · línea 988"><Ic n="ayu" s={22} /><p><b>{E2("Aquí estamos.", "We're here.")}</b> {es ? LINEA988.es : LINEA988.en}</p></div> : null}
      {nueva ? <div className="lc-ofer lc-yap" role="status" data-screen-label="Publicación · publicada"><Ic n="ok" s={20} /><p><b>{E2(`Publicado. Lo ven tus vecinos de ${ciudad}.`, `Posted. Your ${ciudad} neighbors can see it.`)}</b> {E2("Los puntos llegan cuando otros votan o te responden.", "Points come when others vote or reply.")}</p></div> : null}
      <Publicacion p={pub} es={es} tr={tr} full ciudad={ciudad} onMenu={() => acc.menu(pub)} onAuthor={a.id && !a.oficial ? () => router.push(`/comunidad/v/${a.id}`) : undefined} onVote={puede ? (v) => void acc.votar(pub, v) : undefined} onPoll={puede ? (i) => void acc.encuesta(pub, i) : undefined}
        onSave={() => void acc.guardar(pub)} onShare={() => void acc.compartir(pub)} onBiz={(id) => router.push(`/n/${id}`)} />
      {pub.estado === "visible" ? <Hilo es={es} yo={yo} pub={pub} h0={h} orden={orden} ui={ui} D={D} tr={tr} alPub={alPub} Vista={Conversacion} hojas={hojasDe(es)} /> : <p className="lc-caja lc-gris" role="note">{E2("Los comentarios están cerrados.", "Comments are closed.")}</p>}
    </Marco>);
}

function Conversacion(x: CtxHilo) {
  const { es, yo, pub, h, orden, ui, ahora, puede, busy, destacada: T, resp, cajaOn, san } = x, E2 = (a: string, b: string) => dosIdiomas(es, a, b), router = useRouter();
  const raices = T ? [T, ...x.raices.filter((c) => c.id !== T.id)] : x.raices, n = pub.comentarios;

  /* Un comentario (raíz o respuesta); `hijos` = lo que va debajo, sangrado. */
  const fila = (c: Cm, root: Cm, hija: boolean, hijos?: ReactNode): ReactNode => {
    const una = !hija && !!resp[c.id]?.abierta;
    if (c.estado !== "visible") return (
      <div key={c.id} id={`c${c.id}`} className={`lc-com${hija ? " lc-hij" : ""}`} data-hilo={una ? "" : undefined} data-screen-label="Publicación · comentario eliminado"><span className="lc-cir lc-cvac" aria-hidden="true"><Ic n="menos" s={17} /></span><div><p className="lc-gris lc-celi">{c.estado === "hidden" ? E2("Comentario oculto por las reglas del barrio", "Comment hidden under the neighborhood rules") : E2("Comentario eliminado", "Comment deleted")}</p>{hijos}</div></div>);
    const u = x.cuerpo(c), m = /^(@\S+)\s*([\s\S]*)$/.exec(u.body ?? ""), men = m ? m[1] : c.replyTo ? `@${primero(c.replyTo.nombre)}` : null, texto = m ? m[2] : u.body;
    const anf = marcaAnfitrion(c.autor.anfitrion, es), on = c.miVoto === 1, hh = haceL(c.at, es, ahora), nom = c.autor.nombre;
    const mejor = !hija && c.mejor, top = !hija && T?.id === c.id && !mejor, cara = <Cara foto={c.autor.foto} ini={c.autor.ini} s={hija ? 30 : 38} />;
    return (
      <div key={c.id} id={`c${c.id}`} data-tl="FilaComentario" className={`lc-com${hija ? " lc-hij" : ""}${hh === "Ahora" || hh === "Now" ? " lc-rec1" : ""}`} data-hilo={una ? "" : undefined} data-destacada={mejor || top ? "" : undefined}>
        {c.autor.id ? <button type="button" className="lc-ccar" aria-label={E2(`Ver a ${nom}`, `See ${nom}`)} onClick={() => router.push(`/comunidad/v/${c.mia ? "yo" : c.autor.id}`)}>{cara}</button> : <span className="lc-ccar">{cara}</span>}
        <div>
          {mejor ? <Pildora c="ok">{pub.mia ? E2("Te sirvió", "Helped you") : E2(`Le sirvió a ${primero(pub.autor.nombre)}`, `Helped ${primero(pub.autor.nombre)}`)}</Pildora> : top ? <Pildora>{E2("Más votada", "Top voted")}</Pildora> : null}
          <p className="lc-cno"><b>{nom}{c.mia ? E2(", tú", ", you") : ""}</b>{anf ? <Pildora c="vi">{anf}</Pildora> : c.autor.rango >= 4 ? <small>{es ? rango(c.autor.rango).es : rango(c.autor.rango).en}</small> : null}</p>
          {men || texto ? <p className="lc-ctx">{men ? <b className="lc-men">{men}</b> : null}{men && texto ? " " : ""}{texto}</p> : null}
          {u.translate ? <div className="lc-trd">{u.translate.label}</div> : null}
          {c.negocio ? <NegocioRec n={{ ...c.negocio, meta: metaDe(es ? c.negocio.meta.es : c.negocio.meta.en) }} es={es} onBiz={(id) => router.push(`/n/${id}`)} /> : null}
          <div className="lc-cac"><small>{hh}</small>
            {puede ? <button type="button" aria-label={E2("Me gusta", "Like")} aria-pressed={on} className={on ? "lc-si" : undefined} onClick={(e) => { salta(e.currentTarget.firstElementChild); void x.votar(c, 1); }}><Ic n="gus" s={17} lleno={on} />{c.up || E2("Me gusta", "Like")}</button> : <span className="lc-cgu"><Ic n="gus" s={17} />{c.up}</span>}
            {c.up > 0 ? <span className="lc-oculto" role="img" aria-label={E2(`${c.up} Me gusta`, `${c.up} likes`)} /> : null}
            {h.cerrados || !puede ? null : <button type="button" onClick={() => x.responder(root, c.id === root.id ? null : c)}>{E2("Responder", "Reply")}</button>}
            {c.editado ? <button type="button" onClick={() => void x.verEdiciones(c)}>{E2("Editado", "Edited")}</button> : null}
            {!hija && h.puedeMarcar && !h.resuelta && !c.mia ? <button type="button" className="lc-mes" onClick={() => void x.sirvio(c)}>{E2("Me sirvió", "Helped me")}</button> : null}
            <button type="button" className="lc-cpt" aria-label={hija ? E2("Opciones de la respuesta", "Reply options") : E2("Opciones del comentario", "Comment options")} onClick={() => x.menu(c, !hija)}><Ic n="pts" s={19} /></button></div>
          {hijos}
        </div></div>);
  };
  /* «Ver N respuestas» y, abiertas, cada una con las que le contestan un nivel abajo. */
  const respuestas = (c: Cm): ReactNode => {
    const st = resp[c.id], k = st ? st.items.length : c.respuestas;
    if (!k) return null;
    if (!st?.abierta) return <button type="button" className="lc-lnk lc-vrs" aria-expanded={false} onClick={() => void x.abrir(c.id)}>{E2(`Ver ${k} ${k === 1 ? "respuesta" : "respuestas"}`, `View ${k} ${k === 1 ? "reply" : "replies"}`)}</button>;
    const cab = new Map<string, string>(), grupos = new Map<string, { c: Cm; kids: Cm[] }>();
    for (const r of st.items) { const g = r.replyTo ? grupos.get(cab.get(r.replyTo.id) ?? "") : undefined; if (g) { g.kids.push(r); cab.set(r.id, g.c.id); } else { grupos.set(r.id, { c: r, kids: [] }); cab.set(r.id, r.id); } }
    return <><button type="button" className="lc-lnk lc-vrs" aria-expanded onClick={() => void x.abrir(c.id)}>{E2("Ocultar respuestas", "Hide replies")}</button>
      {[...grupos.values()].map((g) => fila(g.c, c, true, g.kids.length ? g.kids.map((r) => fila(r, c, true)) : undefined))}
      {st.mas ? <button type="button" className="lc-lnk lc-vrs" onClick={() => void x.masResp(c.id)}>{E2("Ver más respuestas", "See more replies")}</button> : null}</>;
  };

  return (
    <div data-screen-label="Publicación · hilo">
      {h.recs.length ? <Grupo t={T?.negocio ? E2("También recomiendan", "Also recommended") : E2("Recomendados aquí", "Recommended here")} data-screen-label="Publicación · recomendados"><p className="lc-gris lc-mb">{E2("Vota si tú también lo recomiendas.", "Vote if you recommend it too.")}</p>{h.recs.map((b) => <Recomendado key={b.negocio.id} b={b} x={x} />)}</Grupo> : null}
      <section data-screen-label="Publicación · comentarios">
        <div className="lc-st lc-cst"><h2>{n ? `${numL(n, es)} ${n === 1 ? E2("comentario", "comment") : E2("comentarios", "comments")}` : E2("Comentarios", "Comments")}</h2>
          {raices.length > 1 || orden === "new" ? <button type="button" className="lc-lnk" aria-label={E2(`Orden de los comentarios: ${orden === "new" ? "más nuevos" : "más votados"}. Cambiar`, `Comment order: ${orden === "new" ? "newest" : "top voted"}. Change`)} onClick={() => x.irOrden(orden === "new" ? "top" : "new")}>{orden === "new" ? E2("Más nuevos", "Newest") : E2("Más votados", "Top voted")}<Ic n="abajo" s={16} /></button> : null}</div>
        {raices.map((c) => (T?.id === c.id ? <div key={c.id} data-screen-label="Publicación · la más votada">{fila(c, c, false, respuestas(c))}</div> : fila(c, c, false, respuestas(c))))}
        {raices.length || x.nuevos.length ? null : <p className="lc-gris">{pub.kind === "pregunta" ? E2("Nadie ha respondido todavía. Si conoces a alguien, recomiéndalo.", "No answers yet. If you know someone, recommend them.") : E2("Sé el primero en comentar.", "Be the first to comment.")}</p>}
        {x.mas ? <button type="button" className="lc-b2 lc-anc" disabled={busy} onClick={() => void x.masRaices()}>{E2("Ver más comentarios", "See more comments")}</button> : null}
      </section>
      {h.cerrados ? <p className="lc-caja lc-gris" role="note">{E2("Los comentarios están cerrados.", "Comments are closed.")}</p>
        : !puede ? <p className="lc-caja lc-gris" role="note" data-screen-label="Publicación · de otra ciudad">{E2("Esta publicación es de otra ciudad. La puedes leer y compartir. Comentas y votas en la Comunidad de tu ciudad.", "This post is from another city. You can read and share it. You comment and vote in your own city's Community.")}</p> : null}
      {!h.cerrados && san ? <div className="lc-barra"><div className="lc-peli lc-san" role="alert"><p><Ic n="ale" s={20} /><span>{es ? san.es : san.en}</span></p><div><a className="lc-b1" href="/cuenta/moderacion">{E2("Ver y apelar", "View and appeal")}</a></div></div></div> : null}
      {cajaOn ? <Caja {...x} abrirBusca={() => ui.setHoja({ title: E2("Recomienda un negocio", "Recommend a business"), extra: <BuscaNegocio es={es} onPick={(b) => x.elegido({ ...b, metaT: es ? b.meta.es : b.meta.en })} /> })} yo={yo} /> : null}
    </div>);
}

/* Un negocio recomendado en la conversación: se toca para verlo, con la parte de los votos que lleva y el voto a la derecha. */
function Recomendado({ b, x }: { b: Rec; x: CtxHilo }) {
  const { es, puede } = x, router = useRouter(), n = b.negocio, si = b.miVoto === 1 || b.mia, meta = metaDe(es ? n.meta.es : n.meta.en);
  const cuenta = <><Ic n="env" s={17} />{numL(b.votos, es)}</>;
  return (
    <div className="lc-fcon lc-neb"><button type="button" className="lc-nebt" onClick={() => router.push(`/n/${n.id}`)}><CaraNegocio foto={n.foto} /><span><span className="lc-tn2"><b>{n.nombre}</b>{n.verificado ? <Verificado l={es ? "Verificado" : "Verified"} /> : null}</span>
      <small>{meta || (es ? `${b.recomiendan} ${b.recomiendan === 1 ? "vecino lo recomienda" : "vecinos lo recomiendan"}` : `${b.recomiendan} ${b.recomiendan === 1 ? "neighbor recommends it" : "neighbors recommend it"}`)}</small>{b.votos > 0 ? <span className="lc-rpc"><i><i style={{ width: `${b.pct}%` }} /></i><em>{b.pct}%</em></span> : null}</span></button>
      {puede ? <button type="button" className={`lc-b2 lc-sum${si ? " lc-si" : ""}`} aria-pressed={b.miVoto === 1} aria-label={es ? `Votar por ${n.nombre}: ${b.votos} ${b.votos === 1 ? "voto" : "votos"}` : `Vote for ${n.nombre}: ${b.votos} ${b.votos === 1 ? "vote" : "votes"}`} onClick={() => void x.votarRec(b)}>{cuenta}</button> : <span className={`lc-b2 lc-sum${si ? " lc-si" : ""}`}>{cuenta}</span>}</div>);
}

/* Escribir: abajo, siempre a la mano. Un comentario, una respuesta o cambiar el propio. */
function Caja({ es, pub, busy, dest, editando, cancelar, txt, setTxt, att, setAtt, puedeEnviar, enviar, tecla, area, nuevos, verNuevos, abrirBusca }: CtxHilo & { abrirBusca: () => void }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), k = nuevos.length, quedan = MAX_COMENTARIO - txt.length;
  useEffect(() => { const e = area.current; if (e) { e.style.height = "auto"; e.style.height = `${Math.min(132, e.scrollHeight + 3)}px`; } }, [txt, area]);
  const ph = dest ? E2("Escribe tu respuesta", "Write your reply") : editando ? E2("Edita tu comentario", "Edit your comment") : pub.kind === "pregunta" ? E2("¿Conoces a alguien?", "Know someone?") : E2("Escribe un comentario", "Write a comment");
  return (
    <form className="lc-barra lc-chb lc-cmb" data-screen-label="Publicación · comentar" onSubmit={(e) => { e.preventDefault(); void enviar(); }}>
      {k ? <button type="button" className="lc-nue lc-nuc" data-screen-label="Publicación · comentarios nuevos" aria-label={E2(`${k} ${k === 1 ? "comentario nuevo" : "comentarios nuevos"} · Ver`, `${k} new ${k === 1 ? "comment" : "comments"} · View`)} onClick={verNuevos}><Ic n="env" s={17} />{E2(`${k} ${k === 1 ? "comentario nuevo" : "comentarios nuevos"}`, `${k} new ${k === 1 ? "comment" : "comments"}`)}</button> : null}
      {dest || editando ? <p className="lc-rsa"><span>{editando ? E2("Editando tu comentario", "Editing your comment") : E2(`Respondes a ${dest!.nombre}`, `Replying to ${dest!.nombre}`)}</span><button type="button" aria-label={editando ? E2("Cancelar edición", "Cancel editing") : E2("No responder", "Don't reply")} onClick={cancelar}>{E2("Quitar", "Remove")}</button></p> : null}
      {att && !editando ? <div className="lc-rsb"><div className="lc-fcon lc-neb"><CaraNegocio foto={att.foto} /><span><b>{att.nombre}</b><small>{E2("Recomiendas este negocio", "You recommend this business")}</small></span></div><button type="button" className="lc-red" aria-label={E2("Quitar el negocio", "Remove the business")} onClick={() => setAtt(null)}><Ic n="x" s={18} /></button></div> : null}
      <div className="lc-fcom">{editando ? null : <button type="button" className="lc-red lc-gr" aria-label={E2("Recomendar un negocio", "Recommend a business")} onClick={abrirBusca}><Ic n="tienda" s={21} /></button>}
        <textarea ref={area} rows={1} className="lc-cta1" value={txt} maxLength={MAX_COMENTARIO} onChange={(e) => setTxt(e.target.value)} onKeyDown={tecla} placeholder={ph} aria-label={dest ? E2("Tu respuesta", "Your reply") : editando ? E2("Editar tu comentario", "Edit your comment") : E2("Tu comentario", "Your comment")} />
        <button type="submit" className="lc-red lc-ngr" aria-label={editando ? E2("Guardar cambios", "Save changes") : dest ? E2("Responder", "Reply") : E2("Comentar", "Comment")} disabled={!puedeEnviar || busy}><Ic n={editando ? "ok" : "env"} s={21} /></button></div>
      <p className="lc-gris lc-tec lc-solo-c">{dest || editando ? E2("Ctrl + Enter para enviar, Esc para cancelar.", "Ctrl + Enter to send, Esc to cancel.") : E2("Ctrl + Enter para enviar.", "Ctrl + Enter to send.")}</p>
      {quedan <= 100 ? <p className="lc-gris lc-cta">{txt.length}/{MAX_COMENTARIO}</p> : null}
    </form>);
}
