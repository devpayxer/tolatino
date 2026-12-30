"use client";
/* 30 dic (MG) · Novedades en la página nueva del negocio: seguir, filtros, cada publicación con lo suyo y los comentarios en su hoja. La lógica es la de Novedades.tsx (mismas acciones,
   mismo precio de la oferta, lo que se ve lo decide el servidor); cambia la forma. */
import "./resenas.css";
import { bajito, Hoja, Ic, mayu } from "@tolatino/ui/limpio-cliente";
import { fotoFondo } from "@tolatino/ui";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import type { NovedadesFicha, Post } from "@/lib/novedades";
import { contarToque } from "@/lib/contar-toque";
import { usd as money } from "@/lib/dinero-comun";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { diaCorto } from "@/lib/evt-comun";
import { hoyEn } from "@/lib/fecha-local";
import { compartir as compartirNativo } from "@/lib/nativo/compartir";
import { refrescar } from "@/lib/nativo/senal";
import { verAviso } from "@/lib/ver-aviso";
import { fechaConSigla, fechaEn } from "@/lib/zona";
import { LineaTr, useTraducir } from "../../../Traducir";
import { novComentar, novEncuesta, novGuardar, novLikeComentario, novVista, novVoto, seguir } from "../acciones-novedades";
import { Cara, enFrase } from "./Comun";
import { Reportar } from "./Reportar";

type E2 = (es: string, en: string) => string;
/* Cómo se llama cada tipo de publicación (en la publicación y en su filtro) y cada cambio de horario. */
const tipos = (E2: E2): Record<Post["kind"], { uno: string; varios: string }> => ({
  oferta: { uno: E2("Oferta", "Deal"), varios: E2("Ofertas", "Deals") }, hoy: { uno: E2("Hoy hay", "Today"), varios: E2("Hoy hay", "Today") },
  aviso: { uno: E2("Horario", "Hours"), varios: E2("Avisos", "Notices") }, encuesta: { uno: E2("Encuesta", "Poll"), varios: E2("Encuestas", "Polls") },
  novedad: { uno: E2("Novedad", "News"), varios: E2("Novedades", "News") }, cupon: { uno: E2("Cupón", "Coupon"), varios: E2("Cupones", "Coupons") },
});
const horas = (E2: E2): Record<string, string> => ({ closed: E2("Cerrado todo el día", "Closed all day"), late: E2("Abrimos más tarde", "Opening later"), early: E2("Cerramos más temprano", "Closing early"), ext: E2("Horario extendido", "Extended hours") });

export function PestNovedades({ v, logo, sesion, es, onItem, onHoras }: { v: NovedadesFicha; logo: string | null; sesion: boolean; es: boolean; onItem: (id: string) => void; onHoras: () => void }) {
  const router = useRouter(), tr = useTraducir(es), E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const [f, setF] = useState("all"), [open, setOpen] = useState<string | null>(null), [draft, setDraft] = useState(""), [busy, setBusy] = useState(false), [err, setErr] = useState<string | null>(null), [fol, setFol] = useState(v.fol);
  useEffect(() => { void novVista(v.negocio.id); }, [v.negocio.id]);
  const entrar = () => router.push(`/entrar?volver=${encodeURIComponent(`/n/${v.negocio.id}?tab=nov`)}`);
  const hacer = async (fn: () => Promise<{ ok: boolean; msg?: { es: string; en: string }; entrar?: true }>, after?: () => void) => {
    if (!sesion) return entrar();
    if (busy) return;
    setBusy(true); setErr(null);
    const r = await fn().catch(() => ({ ok: false as const, msg: { es: "No se pudo. Revisa tu conexión.", en: "Could not do it. Check your connection." } }));
    setBusy(false);
    if (r.ok) { after?.(); refrescar(router); return; }
    if ("entrar" in r && r.entrar) return entrar();
    if (r.msg) setErr(es ? r.msg.es : r.msg.en);
  };
  const hace = (h: number) => h < 1 ? E2("Ahora", "Now") : h < 24 ? E2(`Hace ${h} h`, `${h} h ago`) : h < 48 ? E2("Ayer", "Yesterday") : E2(`Hace ${Math.floor(h / 24)} días`, `${Math.floor(h / 24)} days ago`);
  const hasta = (iso: string | null) => {
    if (!iso) return E2("Sin fecha", "No end");
    const d = new Date(iso), mismo = hoyEn(v.tz, d) === hoyEn(v.tz), hora = fechaConSigla(d, false, v.tz, { hour: "numeric", minute: "2-digit" }, v.tzYo);
    return mismo ? E2(`Hasta hoy, ${hora}`, `Until today, ${hora}`) : E2(`Hasta el ${fechaEn(d, true, v.tz, { weekday: "short", day: "numeric", month: "short" }).replace(/\./g, "")}, ${hora}`, `Until ${fechaEn(d, false, v.tz, { weekday: "short", month: "short", day: "numeric" })}, ${hora}`);
  };
  const nom = (p: Post) => (es ? p.item!.name.es : p.item!.name.en || p.item!.name.es), lb = (p: Post) => (p.item?.peso ? "/lb" : "");
  const plato = (p: Post) => p.item ? <div className="lcr-prod">{p.item.ph ? <i style={{ backgroundImage: fotoFondo(p.item.ph, 64) }} /> : null}<span><b>{nom(p)}</b><em>{money(p.kind === "oferta" && p.now ? p.now : p.item.cents)}{lb(p)}</em>{p.kind === "oferta" && p.was ? <s><span className="lc-oculto">{E2("Antes ", "Was ")}</span>{money(p.was)}{lb(p)}</s> : null}</span></div> : null;
  const cuerpo = (p: Post) => {
    if (p.kind === "oferta" && p.item) return <div className="lcr-acc">{plato(p)}<p className="lc-gris" style={{ marginBottom: 8 }}>{hasta(p.ends)}</p>
      <button type="button" className="lc-b1" onClick={() => onItem(p.item!.id)}>{`${p.item.k === "tienda" ? E2("Apartar por ", "Hold for ") : E2("Pedir por ", "Order for ")}${money(p.now ?? p.item.cents)}${lb(p)}`}</button></div>;
    if (p.kind === "hoy" && p.link === "item" && p.item) return <div className="lcr-acc">{plato(p)}<button type="button" className="lc-b1" onClick={() => onItem(p.item!.id)}>{p.item.k === "tienda" ? E2("Apartar", "Hold") : E2("Agregar al pedido", "Add to order")}</button></div>;
    if (p.kind === "aviso" && p.aviso) {
      const H = horas(E2), h = H[p.aviso.hrs] ?? H.closed!;
      return <div className="lcr-acc"><div className="lcr-liga"><span className="lcn-cir"><Ic n="hora" /></span><span><small>{mayu(bajito(p.aviso.day))}</small><b>{h + (p.aviso.hrsT && p.aviso.hrs !== "closed" ? `, ${p.aviso.hrsT}` : "")}</b></span><button type="button" className="lc-lnk" onClick={onHoras}>{E2("Ver horario", "See hours")}</button></div></div>;
    }
    if (p.kind === "cupon" && p.cupon) {
      const C = p.cupon;
      return <div className="lcr-acc"><div className="lcr-liga" data-cupon={C.code ? "visible" : "oculto"}><span className="lcn-cir"><Ic n={C.code ? "tarj" : "cand"} /></span><span><b className="lcr-cod">{C.code ?? E2("Solo para seguidores", "Followers only")}</b>
        <small>{E2(`−${money(C.off)} en pedidos de ${money(C.min)} o más`, `−${money(C.off)} on orders of ${money(C.min)} or more`)}{C.usado ? E2(", ya lo usaste", ", you used it") : C.quedan > 0 ? E2(`, quedan ${C.quedan}`, `, ${C.quedan} left`) : E2(", se terminó", ", ran out")}</small></span>
        {C.code ? (!C.usado && C.quedan > 0 ? <button type="button" className="lc-b2" onClick={() => onItem("")}>{E2("Pedir", "Order")}</button> : null)
          : <button type="button" className="lc-b2" disabled={busy} onClick={() => hacer(() => seguir(v.negocio.id), () => setFol(true))}>{E2("Seguir para verlo", "Follow to see it")}</button>}</div></div>;
    }
    if (p.kind === "encuesta" && p.poll) {
      const P = p.poll, voto = P.mine != null, tot = P.total;
      return <div className="lcr-acc"><div className="lcr-enc">{P.opts.map((o, j) => { const pc = tot ? Math.round((100 * o.n) / tot) : 0;
        return <button key={j} type="button" aria-pressed={P.mine === j} disabled={voto || P.aparato} onClick={() => hacer(() => novEncuesta(p.id, j))}>{voto ? <i style={{ width: `${pc}%` }} /> : null}<span>{o.l}</span>{voto ? <b>{pc}%</b> : null}</button>; })}</div>
        <small style={{ marginTop: 8 }}>{`${tot} ${tot === 1 ? E2("voto", "vote") : E2("votos", "votes")}${P.closesH != null ? E2(`, cierra en ${P.closesH} h`, `, closes in ${P.closesH} h`) : ""}${voto ? E2(", ya votaste", ", you voted") : ""}`}</small>
        {P.aparato ? <small>{E2("Ya se votó desde este teléfono. En una encuesta cuenta un voto por aparato.", "Someone already voted from this phone. A poll counts one vote per device.")}</small> : null}</div>;
    }
    if ((p.kind === "novedad" || p.kind === "hoy") && p.link !== "none") {
      let L: { t: string; s: string; ic: "bolsa" | "menu" | "tel" | "msj" | "bol" | "mal" | "flecha"; bg?: string; cta: string; on: () => void } | null = null;
      if (p.link === "item" && p.item) L = { t: nom(p), s: `${money(p.item.cents)}${lb(p)}`, ic: "bolsa", bg: p.item.ph ?? undefined, cta: E2("Ver", "See"), on: () => onItem(p.item!.id) };
      else if (p.link === "menu") L = { t: E2("Menú", "Menu"), s: "", ic: "menu", cta: E2("Ver", "See"), on: () => onItem("") };
      else if (p.link === "tel" && v.negocio.tel) L = { t: E2(`Llama a ${v.negocio.name}`, `Call ${v.negocio.name}`), s: "", ic: "tel", cta: E2("Llamar", "Call"), on: () => { location.href = `tel:${v.negocio.tel}`; } };
      else if (p.link === "msg" && v.negocio.chat) L = { t: E2(`Escríbele a ${v.negocio.name}`, `Message ${v.negocio.name}`), s: "", ic: "msj", cta: E2("Escribir", "Message"), on: () => { contarToque(v.negocio.id, "message", "novedad"); router.push(`/cuenta/mensajes/${v.negocio.id}`); } };
      else if (p.link === "event" && p.evento) { const ev = p.evento; L = { t: es ? ev.t.es : ev.t.en || ev.t.es, s: mayu(bajito(diaCorto(ev.dia, es))), ic: "bol", cta: E2("Ver evento", "See event"), on: () => router.push(ev.href) }; }
      else if (p.link === "job" && p.vacante) { const vc = p.vacante; L = { t: es ? vc.t.es : vc.t.en || vc.t.es, s: E2("Vacante abierta", "Open position"), ic: "mal", cta: E2("Ver vacante", "See opening"), on: () => router.push(vc.href) }; }
      else if (p.link === "web" && p.url) { let h = p.url; try { h = new URL(p.url).host.replace(/^www\./, ""); } catch { /* enlace raro: se muestra entero */ } L = { t: h, s: E2("Sale de To’Latino", "Leaves To’Latino"), ic: "flecha", cta: E2("Abrir", "Open"), on: () => window.open(p.url!, "_blank", "noopener,noreferrer") }; }
      if (L) return <div className="lcr-acc"><button type="button" className="lcr-liga" onClick={L.on}><span className="lcn-cir" style={L.bg ? { backgroundImage: fotoFondo(L.bg, 56), backgroundSize: "cover" } : undefined}>{L.bg ? null : <Ic n={L.ic} />}</span><span><b>{L.t}</b>{L.s ? <small>{L.s}</small> : null}</span><span className="lc-b2">{L.cta}</span></button></div>;
    }
    return null;
  };

  const kinds = [...new Set(v.posts.map((p) => p.kind))], lista = v.posts.filter((p) => f === "all" || p.kind === f), abierto = v.posts.find((p) => p.id === open);
  const cms = abierto ? [...abierto.cm].sort((a, z) => z.up - a.up || z.h - a.h) : [];
  const TT = tipos(E2), error = err ? <p role="alert" ref={verAviso} className="lcn-err">{err}</p> : null;
  return (
    <div data-screen-label="Ficha · novedades">
      <div className="lcr-segu"><div><b>{fol ? E2(`Sigues a ${v.negocio.name}`, `You follow ${v.negocio.name}`) : E2(`Sigue a ${v.negocio.name}`, `Follow ${v.negocio.name}`)}</b>
        <small>{fol ? E2("Ves las publicaciones solo para seguidores.", "You see follower-only posts.") : v.seguidores ? E2(`${v.seguidores} ${v.seguidores === 1 ? "vecino lo sigue" : "vecinos lo siguen"}. Ve las publicaciones solo para seguidores.`, `${v.seguidores} ${v.seguidores === 1 ? "neighbor follows" : "neighbors follow"}. See follower-only posts.`) : E2("Ve las publicaciones solo para seguidores.", "See follower-only posts.")}</small></div>
        <button type="button" className={fol ? "lc-b2" : "lc-b1"} aria-pressed={fol} disabled={busy} onClick={() => hacer(() => seguir(v.negocio.id), () => setFol(!fol))}>{fol ? E2("Siguiendo", "Following") : E2("Seguir", "Follow")}</button></div>
      {kinds.length > 1 ? <div className="lcn-chips" role="group" aria-label={E2("Tipo de publicación", "Kind of post")} style={{ marginTop: 12 }}>{[["all", E2("Todo", "All")], ...kinds.map((k) => [k, TT[k].varios])].map(([k, l]) => <button key={k} type="button" className="lcn-chip" aria-pressed={f === k} onClick={() => { setF(k!); setOpen(null); }}>{l}</button>)}</div> : null}
      {open ? null : error}
      {lista.map((p) => (
        <article key={p.id} className="lcr-post" data-screen-label="Novedades · publicación">
          <small>{[p.pinned ? E2("Fijado", "Pinned") : null, TT[p.kind].uno, hace(p.h)].filter(Boolean).map((x, i) => (i ? bajito(x!).toLowerCase() : x)).join(", ")}</small>
          {p.hoy ? <small data-hoy="">{E2(`En Hoy en el barrio, quedan ${p.hoy} h`, `In Today nearby, ${p.hoy} h left`)}</small> : null}
          <h3>{p.title}</h3>{p.body ? <p>{p.body}</p> : null}
          {p.fotos.length ? <div className="lcr-pfo" data-n={p.fotos.length > 1 ? "2" : "1"}>{p.fotos.map((u, i) => <i key={i} role="img" aria-label={E2(`Foto ${i + 1}`, `Photo ${i + 1}`)} style={{ backgroundImage: fotoFondo(u, p.fotos.length > 1 ? 200 : 400) }} />)}</div> : null}
          {cuerpo(p)}
          <div className="lcr-votos">
            <button type="button" className="lcr-util" aria-label={E2("Votar a favor", "Upvote")} aria-pressed={p.myVote === 1} data-voto={p.myVote === 1 ? "mas" : undefined} onClick={() => hacer(() => novVoto(p.id, 1))}><Ic n="gus" s={20} /></button>
            <b>{p.score}</b>
            <button type="button" className="lcr-util" aria-label={E2("Votar en contra", "Downvote")} aria-pressed={p.myVote === -1} data-voto={p.myVote === -1 ? "menos" : undefined} onClick={() => hacer(() => novVoto(p.id, -1))}><span className="lcr-abajo"><Ic n="gus" s={20} /></span></button>
            <button type="button" className="lcr-util" aria-label={E2("Comentarios", "Comments")} aria-haspopup="dialog" onClick={() => { setOpen(p.id); setDraft(""); setErr(null); }}><Ic n="msj" s={20} />{p.cm.length || E2("Comentar", "Comment")}</button>
            {p.kind === "oferta" ? <button type="button" className="lcr-util" aria-label={E2("Guardar", "Save")} aria-pressed={p.saved} data-guardada={p.saved ? "" : undefined} onClick={() => hacer(() => novGuardar(p.id))}><Ic n="cor" s={20} lleno={p.saved} />{p.saved ? E2("Guardada", "Saved") : E2("Guardar", "Save")}</button> : null}
            <button type="button" className="lcr-util" onClick={() => { void compartirNativo({ titulo: p.title, url: `${location.origin}/n/${v.negocio.id}?tab=nov` }); }}><Ic n="comp" s={20} />{E2("Compartir", "Share")}</button>
            <Reportar kind="post" id={p.id} es={es} conSesion={sesion} volver={`/n/${v.negocio.id}?tab=nov`} clase="lcr-util" corto />
          </div>
        </article>
      ))}
      {!lista.length ? <p className="lc-gris lcr-vac">{E2("No hay publicaciones de este tipo.", "No posts of this type.")}</p> : null}
      {abierto ? <Hoja t={E2("Comentarios", "Comments")} cerrarL={E2("Cerrar", "Close")} onCerrar={() => { setOpen(null); setErr(null); }} data-screen-label="Novedades · comentarios"
        pie={<div className="lcr-fcom-caja">{error}<form className="lcr-fcom" onSubmit={(e) => { e.preventDefault(); if (draft.trim()) void hacer(() => novComentar(abierto.id, draft), () => setDraft("")); }}>
          <input value={draft} onChange={(e) => setDraft(e.target.value.slice(0, 300))} placeholder={E2("Escribe un comentario…", "Write a comment…")} aria-label={E2("Comentario", "Comment")} />
          <button type="submit" className="lc-b1" disabled={!draft.trim() || busy}>{E2("Enviar", "Send")}</button></form></div>}>
        {!cms.length ? <p className="lc-gris lcr-vac">{E2("Todavía no hay comentarios.", "No comments yet.")}</p> : cms.map((c, j) => { const t = tr("post_comment", c.id, c.lang, c.body, c.propio); return (
          <div key={c.id} className="lcr-com"><Cara nombre={c.name} /><div><b>{c.name}</b>{j === 0 && cms.length > 1 && c.up >= 5 ? <em>{E2("Más votado", "Top")}</em> : null}<small>{hace(c.h)}</small>
            <p>{t.body}</p><LineaTr t={t.translate} mt={3} />
            <button type="button" className="lcr-util" aria-label={E2(`Me gusta, ${c.up}`, `Like, ${c.up}`)} aria-pressed={c.mine} disabled={c.propio} onClick={() => hacer(() => novLikeComentario(c.id))}><Ic n="gus" s={18} />{c.up}</button>
            {c.reply ? <div className="lcr-resp"><span>{logo ? <i style={{ backgroundImage: fotoFondo(logo, 24) }} /> : null}<b>{v.negocio.name}</b><small>{enFrase(E2("Del negocio", "From the business"))}</small></span><div>{c.reply}</div></div> : null}
          </div></div>); })}
      </Hoja> : null}
    </div>
  );
}
