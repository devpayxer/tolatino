"use client";
/* 30 dic (MF) · Una publicación en la app nueva: los mismos datos, permisos y avisos que ../Tarjeta.tsx (PostCard), con el dibujo aprobado. La usan el muro, el hilo, el perfil y la
   vista previa de Publicar. Las flechas de voto sí se pintan con tu voto. */
import { fotoFondo, Foto } from "@tolatino/ui";
import { Ic, salta, Verificado } from "@tolatino/ui/limpio-cliente";
import { Pildora } from "@tolatino/ui/limpio-mas";
import Link from "next/link";
import { useState } from "react";
import { LINEA911 } from "@/lib/comunidad-filtro";
import { marcaAnfitrion, rango, type Pub } from "@/lib/comunidad-comun";
import { motivoBi } from "@/lib/motivos-plantilla";
import { useAhora } from "@/lib/ahora";
import { dosIdiomas } from "@/lib/dos-idiomas";
import type { Tr } from "../../Traducir";
import { Cara, haceL, metaDe, numL } from "./Marco";

type Fn = () => void;
const cierra = (iso: string, es: boolean, ahora: number) => {
  const h = (new Date(iso).getTime() - ahora) / 3_600_000, d = Math.round(h / 24), n = Math.max(1, Math.round(h));
  if (h <= 0) return es ? "Cerrada" : "Closed";
  return h >= 24 ? (es ? `Cierra en ${d} ${d === 1 ? "día" : "días"}` : `Closes in ${d} ${d === 1 ? "day" : "days"}`) : es ? `Cierra en ${n} h` : `Closes in ${n} h`;
};
/* El negocio que se recomienda: se toca entero. */
export function NegocioRec({ n, para, es, muestra }: { n: { id: string; nombre: string; meta?: string; foto: string | null; verificado: boolean }; para?: string; es: boolean; /* la vista previa de Publicar: se ve igual y no lleva a ningún lado */ muestra?: boolean }) {
  const x = <>{n.foto ? <span className="lc-cir lc-fo" style={{ background: `${fotoFondo(n.foto, 46)} center/cover` }} /> : <span className="lc-cir"><Ic n="tienda" /></span>}<span><span className="lc-tn2"><b>{n.nombre}</b>{n.verificado ? <Verificado l={es ? "Verificado" : "Verified"} /> : null}</span>{para ? <small>{es ? `Para ${para}` : `For ${para}`}</small> : n.meta ? <small>{n.meta}</small> : null}</span></>;
  const dentro = <>{x}<span className="lc-b2" aria-hidden="true">{es ? "Ver" : "View"}</span></>;
  return muestra ? <button type="button" role="link" className="lc-fcon lc-neb" data-screen-label="Publicación · negocio">{dentro}</button>
    : <Link href={`/n/${n.id}`} prefetch={false} className="lc-fcon lc-neb" data-screen-label="Publicación · negocio">{dentro}</Link>;
}

export function Publicacion({ p, es, full, tr, abre, autor, muestra, onMenu, onVote, onPoll, onSave, onShare }: {
  p: Pub; es: boolean; full?: boolean; tr?: Tr; /* el texto, las fotos y «Comentar» llevan a la publicación */ abre?: boolean; /* la cara y el nombre llevan al perfil (la cuenta oficial no tiene) */ autor?: boolean; muestra?: boolean; onMenu?: Fn; onVote?: (v: 1 | -1) => void; onPoll?: (i: number) => void; onSave: Fn; onShare: Fn;
}) {
  const ahora = useAhora(), E2 = (a: string, b: string) => dosIdiomas(es, a, b), [ix, setIx] = useState(0);
  const a = p.autor, anf = marcaAnfitrion(a.anfitrion, es), marca = anf ?? (a.oficial ? E2("Cuenta oficial", "Official account") : a.rango >= 4 ? (es ? rango(a.rango).es : rango(a.rango).en) : null);
  const lugar = (es ? p.lugar.es : p.lugar.en) + (p.mi != null ? (es ? `, a ${p.mi} mi` : `, ${p.mi} mi`) : ""), enc = p.encuesta, ver = !!enc && enc.ver, fija = !!enc && (enc.mio != null || enc.aparato || enc.cerrada);
  const t = tr ? tr("com_post", p.id, p.lang, p.body, p.mia) : { body: p.body, translate: undefined };
  const quien = <><Cara foto={a.foto} ini={a.ini} oficial={a.oficial} /><span><b>{a.nombre}{p.mia ? E2(", tú", ", you") : ""}</b>{marca ? <Pildora c={anf || a.oficial ? "vi" : undefined}>{marca}</Pildora> : null}<small>{haceL(p.at, es, ahora)}, {lugar}{p.editada ? E2(", editada", ", edited") : ""}</small></span></>;
  const vota = (v: 1 | -1) => (e: React.MouseEvent<HTMLButtonElement>) => { salta(e.currentTarget.firstElementChild); onVote?.(v); };
  const suya = `/comunidad/p/${p.id}`;
  return (
    <article className={`lc-pub${full ? " lc-full" : ""}`} data-pub={p.id} data-screen-label={full ? "APP-COM-POST · publicación" : "Comunidad · publicación"}>
      {p.fijada ? <p className="lc-pfi"><Ic n="pin" s={16} />{p.kind === "pregunta" ? E2("Pregunta de la semana", "Question of the week") : E2("Fijada", "Pinned")}</p> : null}
      <header>{autor && a.id && !a.oficial ? <Link href={`/comunidad/v/${a.id}`} prefetch={false} className="lc-pqu">{quien}</Link> : <div className="lc-pqu">{quien}</div>}{onMenu ? <button type="button" className="lc-red" aria-label={E2("Opciones", "Options")} onClick={onMenu}><Ic n="pts" /></button> : null}</header>
      {p.estado === "hidden" ? <div className="lc-peli" role="note"><p><Ic n="ale" s={20} /><span><b>{E2("Ocultamos tu publicación.", "We hid your post.")}</b> {E2("Solo tú la ves.", "Only you can see it.")}{p.motivo ? ` ${E2("Motivo", "Reason")}: ${motivoBi(p.motivo)[es ? "es" : "en"].replace(/^\p{Lu}(?=\p{Ll})/u, (l) => l.toLowerCase()).replace(/\.$/, "")}.` : ""}</span></p>{p.mia ? <div><a className="lc-b1" href={`/cuenta/moderacion?k=com_post&id=${p.id}`}>{E2("Apelar", "Appeal")}</a></div> : null}</div> : null}
      {p.kind === "pregunta" && p.resuelta ? <Pildora c="ok">{E2("Resuelta", "Solved")}</Pildora> : null}
      {abre ? <Link href={suya} prefetch={false} className="lc-ptx"><b>{t.body}</b></Link> : <p className="lc-ptx"><b>{t.body}</b></p>}
      {t.translate ? <div className="lc-trd">{t.translate.label}</div> : null}
      {p.fotos.length ? <div className="lc-pfs" data-screen-label="Publicación · fotos"><div className="lc-pfr" onScroll={(e) => { const c = e.currentTarget; setIx(Math.round(c.scrollLeft / Math.max(1, c.clientWidth))); }}>
        {p.fotos.map((f, i) => { const l = E2(`Foto ${i + 1} de ${p.fotos.length}`, `Photo ${i + 1} of ${p.fotos.length}`); return abre ? <Link key={i} href={suya} prefetch={false} aria-label={l}><Foto src={f} alt="" ancho={640} /></Link> : <span key={i} className="lc-pfn"><Foto src={f} alt={l} ancho={640} /></span>; })}</div>
        {p.fotos.length > 1 ? <em>{E2(`${ix + 1} de ${p.fotos.length}`, `${ix + 1} of ${p.fotos.length}`)}</em> : null}</div> : null}
      {p.revision > 0 ? <p className="lc-gris lc-nor" role="note" data-screen-label="Publicación · fotos en revisión">{p.revision === 1 ? E2("Tu foto espera revisión antes de verse. Solo tú ves este aviso.", "Your photo is waiting for review before it shows. Only you see this notice.") : E2(`Tus ${p.revision} fotos esperan revisión antes de verse. Solo tú ves este aviso.`, `Your ${p.revision} photos are waiting for review before they show. Only you see this notice.`)}</p> : null}
      {p.negocio ? <NegocioRec n={{ ...p.negocio, meta: metaDe(es ? p.negocio.meta.es : p.negocio.meta.en) }} para={p.negocio.para[0]?.toLowerCase()} es={es} muestra={muestra} /> : null}
      {p.fuente ? <a className="lc-fcon lc-neb" data-screen-label="Publicación · fuente" href={p.fuente.url} target="_blank" rel="noopener noreferrer nofollow"><span className="lc-cir"><Ic n="nov" /></span><span><b>{p.fuente.medio}</b><small>{E2("Fuente", "Source")}: {p.fuente.dominio}</small></span><span className="lc-b2" aria-label={E2("Leer en el medio", "Read at the source")}>{E2("Leer", "Read")}</span></a> : null}
      {enc ? <div className="lc-encu" data-screen-label="Publicación · encuesta">
        {enc.opts.map((o, i) => { const mia = enc.mio === i; return <button key={i} type="button" className={mia ? "lc-si" : undefined} disabled={fija || !onPoll} aria-pressed={mia || undefined} onClick={() => onPoll?.(i)}><i style={{ width: ver ? `${o.pc}%` : 0 }} /><span>{o.l}</span>{mia ? <Ic n="ok" s={18} /> : null}{ver ? <b>{o.pc}%</b> : null}</button>; })}
        <small>{ver ? `${numL(enc.total, es)} ${enc.total === 1 ? E2("voto", "vote") : E2("votos", "votes")}` : enc.aparato ? E2("Se ve al cerrar", "Results show when it closes") : E2("Vota para ver cómo va", "Vote to see results")}. {cierra(enc.cierra, es, ahora)}.{enc.mio != null ? E2(" Tu voto no se cambia.", " Your vote is final.") : ""}</small>
        {enc.aparato && !enc.cerrada ? <small>{E2("Ya se votó desde este teléfono. En una encuesta cuenta un voto por aparato.", "Someone already voted from this phone. A poll counts one vote per device.")}</small> : null}
      </div> : null}
      {p.salud ? <p className="lc-nor lc-sal9" role="note"><Ic n="ale" s={18} />{es ? LINEA911.es : LINEA911.en}</p> : null}
      <footer>
        <span className="lc-vts">
          <button type="button" aria-label={E2("Votar a favor", "Upvote")} aria-pressed={p.miVoto === 1} className={p.miVoto === 1 ? "lc-si" : undefined} disabled={!onVote} onClick={vota(1)}><Ic n="env" s={19} /></button><b data-votos={p.score}>{numL(p.score, es)}</b>
          <button type="button" aria-label={E2("Votar en contra", "Downvote")} aria-pressed={p.miVoto === -1} className={p.miVoto === -1 ? "lc-no" : undefined} disabled={!onVote} onClick={vota(-1)}><Ic n="env" s={19} /></button></span>
        {abre ? <Link href={suya} prefetch={false} className="lc-pac" aria-label={p.comentarios ? `${E2("Comentarios", "Comments")}: ${p.comentarios}` : undefined}><Ic n="msj" s={20} />{p.comentarios ? numL(p.comentarios, es) : E2("Comentar", "Comment")}</Link> : <span className="lc-pac"><Ic n="msj" s={20} />{p.comentarios ? numL(p.comentarios, es) : E2("Comentar", "Comment")}</span>}
        <i /><button type="button" className={`lc-red${p.guardada ? " lc-gsi" : ""}`} aria-label={E2("Guardar", "Save")} aria-pressed={p.guardada} onClick={(e) => { salta(e.currentTarget.firstElementChild); onSave(); }}><Ic n="cor" s={21} lleno={p.guardada} /></button><button type="button" className="lc-red" aria-label={E2("Compartir", "Share")} onClick={onShare}><Ic n="comp" s={21} /></button>
      </footer>
    </article>);
}
