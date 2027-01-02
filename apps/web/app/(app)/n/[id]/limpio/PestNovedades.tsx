"use client";
/* 30 dic (MG) · Novedades en la página nueva del negocio: seguir, cada publicación con lo suyo y, en la hoja de comentarios, el voto en contra, guardar la oferta y reportar. La lógica es la de Novedades.tsx (mismas acciones,
   mismo precio de la oferta, lo que se ve lo decide el servidor); cambia la forma. */
import "./resenas.css";
import { bajito, Hoja, Ic, mayu } from "@tolatino/ui/limpio-cliente";
import { fotoFondo } from "@tolatino/ui";
import Link from "next/link";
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

type Tr = (es: string, en: string) => string;
/* Cómo se llama cada cambio de horario. */
const horas = (E2: Tr): Record<string, string> => ({ closed: E2("Cerrado todo el día", "Closed all day"), late: E2("Abrimos más tarde", "Opening later"), early: E2("Cerramos más temprano", "Closing early"), ext: E2("Horario extendido", "Extended hours") });

export function PestNovedades({ v, logo, sesion, es, onItem, onHoras }: { v: NovedadesFicha; logo: string | null; sesion: boolean; es: boolean; onItem: (id: string) => void; onHoras: () => void }) {
  const router = useRouter(), tr = useTraducir(es), E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const [open, setOpen] = useState<string | null>(null), [draft, setDraft] = useState(""), [busy, setBusy] = useState(false), [err, setErr] = useState<string | null>(null), [fol, setFol] = useState(v.fol);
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
  const hasta = (iso: string) => {
    const d = new Date(iso), mismo = hoyEn(v.tz, d) === hoyEn(v.tz), hora = fechaConSigla(d, false, v.tz, { hour: "numeric", minute: "2-digit" }, v.tzYo);
    return mismo ? E2(`Hasta hoy, ${hora}`, `Until today, ${hora}`) : E2(`Hasta el ${fechaEn(d, true, v.tz, { weekday: "short", day: "numeric", month: "short" }).replace(/\./g, "")}, ${hora}`, `Until ${fechaEn(d, false, v.tz, { weekday: "short", month: "short", day: "numeric" })}, ${hora}`);
  };
  const nom = (p: Post) => (es ? p.item!.name.es : p.item!.name.en || p.item!.name.es), lb = (p: Post) => (p.item?.peso ? "/lb" : "");
  const plato = (p: Post) => p.item ? <div className="lcr-prod">{p.item.ph ? <i style={{ backgroundImage: fotoFondo(p.item.ph, 64) }} /> : null}<span><b>{nom(p)}</b><em>{money(p.kind === "oferta" && p.now ? p.now : p.item.cents)}{lb(p)}</em>{p.kind === "oferta" && p.was ? <s><span className="lc-oculto">{E2("Antes ", "Was ")}</span>{money(p.was)}{lb(p)}</s> : null}</span></div> : null;
  const agrega = (p: Post) => <button type="button" className="lc-b1" onClick={() => onItem(p.item!.id)}>{p.item!.k === "tienda" ? E2("Apartar", "Hold") : E2("Agregar al pedido", "Add to order")}</button>;
  const cuerpo = (p: Post) => {
    if (p.kind === "oferta" && p.item) return <div className="lcr-acc">{plato(p)}{p.ends ? <p className="lc-gris" style={{ marginBottom: 8 }}>{hasta(p.ends)}</p> : null}
      {agrega(p)}</div>;
    if ((p.kind === "hoy" || p.kind === "novedad") && p.link === "item" && p.item) return <div className="lcr-acc">{plato(p)}{agrega(p)}</div>;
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
      let L: { t: string; s: string; tz: "menu" | "tel" | "msj" | "bol" | "mal" | "flecha"; cta: string; on?: () => void; href?: string; fuera?: boolean /* sale de la app */ } | null = null;
      if (p.link === "menu") L = { t: E2("Menú", "Menu"), s: "", tz: "menu", cta: E2("Ver", "See"), on: () => onItem("") };
      else if (p.link === "tel" && v.negocio.tel) L = { t: E2(`Llama a ${v.negocio.name}`, `Call ${v.negocio.name}`), s: "", tz: "tel", cta: E2("Llamar", "Call"), href: `tel:${v.negocio.tel}`, fuera: true };
      else if (p.link === "msg" && v.negocio.chat) L = { t: E2(`Escríbele a ${v.negocio.name}`, `Message ${v.negocio.name}`), s: "", tz: "msj", cta: E2("Escribir", "Message"), href: `/cuenta/mensajes/${v.negocio.id}`, on: () => contarToque(v.negocio.id, "message", "novedad") };
      else if (p.link === "event" && p.evento) { const ev = p.evento; L = { t: es ? ev.t.es : ev.t.en || ev.t.es, s: mayu(bajito(diaCorto(ev.dia, es))), tz: "bol", cta: E2("Ver evento", "See event"), href: ev.href }; }
      else if (p.link === "job" && p.vacante) { const vc = p.vacante; L = { t: es ? vc.t.es : vc.t.en || vc.t.es, s: E2("Vacante abierta", "Open position"), tz: "mal", cta: E2("Ver vacante", "See opening"), href: vc.href }; }
      else if (p.link === "web" && p.url) { let h = p.url; try { h = new URL(p.url).host.replace(/^www\./, ""); } catch { /* enlace raro: se muestra entero */ } L = { t: h, s: E2("Sale de To’Latino", "Leaves To’Latino"), tz: "flecha", cta: E2("Abrir", "Open"), ...(/^https?:\/\//i.test(p.url) ? { href: p.url, fuera: true } : { on: () => window.open(p.url!, "_blank", "noopener,noreferrer") }) }; }
      if (L) {
        const x = <><span className="lcn-cir"><Ic n={L.tz} /></span><span><b>{L.t}</b>{L.s ? <small>{L.s}</small> : null}</span><span className="lc-b2">{L.cta}</span></>;
        return <div className="lcr-acc">{!L.href ? <button type="button" className="lcr-liga" onClick={L.on}>{x}</button>
          : L.fuera ? <a className="lcr-liga" href={L.href} {...(L.href.startsWith("tel:") ? {} : { target: "_blank", rel: "noopener noreferrer" })}>{x}</a>
            : <Link className="lcr-liga" href={L.href} prefetch={false} onClick={L.on}>{x}</Link>}</div>;
      }
    }
    return null;
  };

  const abierto = v.posts.find((p) => p.id === open);
  const cms = abierto ? [...abierto.cm].sort((a, z) => z.up - a.up || z.h - a.h) : [];
  const error = err ? <p role="alert" ref={verAviso} className="lcn-err">{err}</p> : null;
  return (
    <div className="lcr-novs" data-screen-label="Ficha · novedades">
      <div className="lcr-segu"><p>{fol ? E2("Te avisamos cuando publique algo.", "We let you know when they post.") : E2("Síguelo y te avisamos cuando publique.", "Follow and we let you know when they post.")}</p>
        <button type="button" className={fol ? "lc-b2" : "lc-b1"} aria-pressed={fol} disabled={busy} onClick={() => hacer(() => seguir(v.negocio.id), () => setFol(!fol))}>{fol ? E2("Siguiendo", "Following") : E2("Seguir", "Follow")}</button></div>
      {open ? null : error}
      {v.posts.map((p) => (
        <article key={p.id} className="lcr-post" data-screen-label="Novedades · publicación">
          <small>{p.pinned ? `${E2("Fijado", "Pinned")}, ${hace(p.h).toLowerCase()}` : hace(p.h)}</small>
          <h3>{p.title}</h3>{p.body ? <p>{p.body}</p> : null}
          {p.fotos.length ? <div className="lcr-pfo" data-n={p.fotos.length > 1 ? "2" : "1"}>{p.fotos.map((u, i) => <i key={i} role="img" aria-label={E2(`Foto ${i + 1}`, `Photo ${i + 1}`)} style={{ backgroundImage: fotoFondo(u, p.fotos.length > 1 ? 200 : 400) }} />)}</div> : null}
          {cuerpo(p)}
          <footer>
            <button type="button" aria-label={E2(`Me gusta, ${p.score}`, `Like, ${p.score}`)} aria-pressed={p.myVote === 1} onClick={() => hacer(() => novVoto(p.id, 1))}><Ic n="cor" s={20} lleno={p.myVote === 1} />{p.score}</button>
            <button type="button" aria-label={p.cm.length ? E2(`Comentarios, ${p.cm.length}`, `Comments, ${p.cm.length}`) : undefined} aria-haspopup="dialog" onClick={() => { setOpen(p.id); setDraft(""); setErr(null); }}><Ic n="msj" s={20} />{p.cm.length || E2("Comentar", "Comment")}</button>
            <button type="button" onClick={() => { void compartirNativo({ titulo: p.title, url: `${location.origin}/n/${v.negocio.id}?tab=nov` }); }}><Ic n="comp" s={20} />{E2("Compartir", "Share")}</button>
          </footer>
        </article>
      ))}
      {abierto ? <Hoja t={E2("Comentarios", "Comments")} cerrarL={E2("Cerrar", "Close")} onCerrar={() => { setOpen(null); setErr(null); }} data-screen-label="Novedades · comentarios"
        pie={<div className="lcr-fcom-caja">{error}<form className="lcr-fcom" onSubmit={(e) => { e.preventDefault(); if (draft.trim()) void hacer(() => novComentar(abierto.id, draft), () => setDraft("")); }}>
          <input value={draft} onChange={(e) => setDraft(e.target.value.slice(0, 300))} placeholder={E2("Escribe un comentario…", "Write a comment…")} aria-label={E2("Comentario", "Comment")} />
          <button type="submit" className="lc-b1" disabled={!draft.trim() || busy}>{E2("Enviar", "Send")}</button></form></div>}>
        <div className="lcr-mas" data-screen-label="Novedades · más de esta publicación">
          <button type="button" className="lcr-util" aria-pressed={abierto.myVote === -1} onClick={() => hacer(() => novVoto(abierto.id, -1))}><span className="lcr-abajo"><Ic n="gus" s={18} /></span>{E2("No me gusta", "Dislike")}</button>
          {abierto.kind === "oferta" ? <button type="button" className="lcr-util" aria-pressed={abierto.saved} onClick={() => hacer(() => novGuardar(abierto.id))}><Ic n="cor" s={18} lleno={abierto.saved} />{abierto.saved ? E2("Oferta guardada", "Deal saved") : E2("Guardar oferta", "Save deal")}</button> : null}
          <Reportar kind="post" id={abierto.id} es={es} conSesion={sesion} volver={`/n/${v.negocio.id}?tab=nov`} clase="lcr-util" corto />
        </div>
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
