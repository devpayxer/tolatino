"use client";
/* APP-COM-POST · la publicación (prototipo postV): la tarjeta completa con su menú, «Publicado. Lo ven tus vecinos…» al llegar recién
   publicada, quién publica y las reglas del barrio a la derecha en escritorio, y el hilo (./Hilo.tsx, 5b): la destacada, los
   recomendados con su %, los comentarios por votos con sus respuestas, comentar y responder. */
import { volverA } from "@/lib/volver-atras";
import * as UI from "@tolatino/ui";
import { useRouter } from "next/navigation";
import { useEffect, useState, type ComponentType, useRef } from "react";
import { reglas } from "@/lib/comunidad-filtro";
import { hace, marcaAnfitrion, rango, type Pub } from "@/lib/comunidad-comun";
import { useAhora } from "@/lib/ahora";
import type { Publicacion as P } from "@/lib/comunidad";
import type { Hilo as H, OrdenHilo } from "@/lib/comunidad-hilo";
import { Avatar, MONO, Marco, Reglas, useAncho, useComUi, type ComUi, type YoCom } from "../../Marco";
import type { Dibujos } from "../../limpio/Marco";
import { useAccionesPub } from "../../Muro";
import { Tarjeta } from "../../Tarjeta";
import { useTraducir, type Tr } from "../../../Traducir";
import { Hilo } from "./Hilo";
import { Linea988 } from "../../Linea988";

import { tec } from "@/lib/tec";
import { dosIdiomas } from "@/lib/dos-idiomas";
type N = "Icon" | "Button";
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { Icon, Button } = UI as unknown as Record<N, ComponentType<any>>;

/* 30 dic (MF) · Con cliente.limpio encendido, limpio/PuertaHilo.tsx pone `Vista`. Sin ella, la de siempre. */
export type PropsPublicacion = { es: boolean; yo: YoCom; ciudad: string; d: P | null; h: H | null; orden: OrdenHilo; nueva: boolean; editada: boolean; crisis?: boolean; Vista?: ComponentType<CtxPublicacion>; dib?: Dibujos };
export type CtxPublicacion = { es: boolean; yo: YoCom; ciudad: string; pub: Pub | null; h: H | null; borrada: boolean; orden: OrdenHilo; nueva: boolean; crisis: boolean; ui: ComUi; tr: Tr; D: boolean; acc: ReturnType<typeof useAccionesPub>; alPub: (f: (p: Pub) => Pub) => void; dib?: Dibujos };
export function Publicacion({ es, yo, ciudad, d, h, orden, nueva, editada, crisis = false, Vista, dib }: PropsPublicacion) {
  const ahora = useAhora(); // 4 dic · «hace N min»: el mismo ahora en el servidor y en la hidratación (lib/ahora.tsx; CI 47199074230, error 418 en com5c)
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const router = useRouter(), ui = useComUi(yo), D = useAncho() >= 1024, tr = useTraducir(es);
  const [pub, setPub] = useState<Pub | null>(d?.pub ?? null);
  const [borrada, setBorrada] = useState(false);
  // Votar mientras llega la actualización de antes (p. ej. la de tu comentario): esa trae la página sin tu voto y lo pisaba. Tu voto solo lo cambias tú: si no coincide, manda el tuyo.
  const mio = useRef<Pick<Pub, "score" | "miVoto"> | null>(null);
  useEffect(() => { const m = mio.current, p = d?.pub ?? null; mio.current = null; setPub(p && m && p.miVoto !== m.miVoto ? { ...p, ...m } : p); }, [d]);
  useEffect(() => { if (editada) ui.setAviso({ t: E2("Cambios guardados.", "Changes saved.") }); }, [editada]); // eslint-disable-line react-hooks/exhaustive-deps
  const acc = useAccionesPub(es, yo.tz, ui, (_id, f) => setPub((p) => { if (!p) return p; const n = f(p); if (n && n.miVoto !== p.miVoto) mio.current = { score: n.score, miVoto: n.miVoto }; return n; }), () => setBorrada(true), (p) => { setBorrada(false); setPub(p); }, () => router.push("/comunidad"), () => router.push("/comunidad"));
  const R = reglas(yo.ciudad);
  if (Vista) return <Vista {...{ es, yo, ciudad, pub: d ? pub : null, h, borrada, orden, nueva, crisis, ui, tr, D, acc, dib }} alPub={(f) => setPub((x) => (x ? f(x) : x))} />;
  if (!d || !pub || !h || borrada) {
    return (
      <Marco es={es} yo={yo} ui={ui} code="APP-COM-POST" titulo={E2("Publicación", "Post")} sub={ciudad.toUpperCase()} back="/comunidad">
        <div data-screen-label="Publicación · no está" style={{ margin: D ? 0 : "14px 16px", maxWidth: 720, borderRadius: 18, background: "var(--tl-white)", border: "1px solid rgba(11,14,18,.08)", padding: 18 }}>
          <div style={{ font: "800 18px/1.25 Sora,sans-serif", letterSpacing: "-.02em" }}>{borrada ? E2("Borraste esta publicación", "You deleted this post") : E2("Esta publicación ya no está", "This post is no longer here")}</div>
          <div style={{ marginTop: 6, font: "500 13.5px/1.5 Manrope,sans-serif", color: "rgba(11,14,18,.62)" }}>{borrada ? E2("Puedes deshacerlo en los siguientes segundos.", "You can undo it in the next few seconds.") : E2("La borró quien la publicó o ya no se puede ver.", "It was deleted or can no longer be seen.")}</div>
          <div style={{ marginTop: 14, display: "flex" }}><Button variant="secondary" size="md" icon="chevronLeft" onClick={() => volverA(router, "/comunidad")}>{E2("Volver a la Comunidad", "Back to the Community")}</Button></div>
        </div>
      </Marco>);
  }
  const a = pub.autor, puede = yo.participa.includes(pub.ciudad); // 11 dic (OP1 · D) · de otra ciudad: se lee, no se comenta ni se vota
  return (
    <Marco es={es} yo={yo} ui={ui} code="APP-COM-POST" titulo={E2("Publicación", "Post")} sub={`${ciudad.toUpperCase()} · ${hace(pub.at, es, ahora).toUpperCase()}`} back="/comunidad"
      aside={<>
        {!a.oficial && (
          <div data-screen-label="Publicación · autor" style={{ borderRadius: 18, background: "var(--tl-white)", border: "1px solid rgba(11,14,18,.08)", padding: 16 }}>
            <div style={{ font: `700 9.5px ${MONO}`, letterSpacing: ".18em", color: "rgba(11,14,18,.6)" }}>{E2("QUIEN PUBLICA", "POSTED BY")}</div>
            <div role="link" onClick={() => a.id && router.push(`/comunidad/v/${a.id}`)} {...tec(() => a.id && router.push(`/comunidad/v/${a.id}`))} style={{ marginTop: 10, display: "flex", gap: 10, alignItems: "center", cursor: "pointer" }}><Avatar foto={a.foto} ini={a.ini} size={38} />
              <div style={{ minWidth: 0 }}><div style={{ font: "700 13.5px Manrope,sans-serif" }}>{a.nombre}</div><div style={{ marginTop: 3, font: `600 9px ${MONO}`, letterSpacing: ".06em", color: "rgba(11,14,18,.6)" }}>{`${(marcaAnfitrion(a.anfitrion, es) ?? (es ? rango(a.rango).es : rango(a.rango).en)).toUpperCase()} · ${(es ? pub.lugar.es : pub.lugar.en).toUpperCase()}`}</div></div></div>
          </div>
        )}
        <Reglas es={es} R={R} />
      </>}>
      <div style={{ maxWidth: 720, display: "flex", flexDirection: "column", gap: D ? 14 : 0 }}>
        {crisis && <Linea988 es={es} margen={D ? "0" : "12px 16px 0"} />}
        {nueva && (
          <div data-screen-label="Publicación · publicada" role="status" style={{ margin: D ? 0 : "12px 16px 0", padding: "13px 14px", borderRadius: 14, background: "rgba(0,229,196,.12)", display: "flex", gap: 10, alignItems: "flex-start" }}>
            <span style={{ display: "grid", flex: "none", paddingTop: 1 }}><Icon name="check" size={16} strokeWidth={2.4} color="var(--tl-open-text)" /></span>
            <div><div style={{ font: "700 13.5px/1.35 Manrope,sans-serif", color: "var(--tl-open-text)" }}>{E2(`Publicado. Lo ven tus vecinos de ${ciudad}.`, `Posted. Your ${ciudad} neighbors can see it.`)}</div>
              <div style={{ marginTop: 3, font: "500 12.5px/1.45 Manrope,sans-serif", color: "var(--tl-open-text)" }}>{E2("Los puntos llegan cuando otros votan o te responden.", "Points come when others vote or reply.")}</div></div>
          </div>
        )}
        <div style={{ background: "var(--tl-white)", overflow: "hidden" }} className="lg:rounded-[20px] lg:border lg:border-ink/[.08]">
          <Tarjeta p={pub} es={es} tr={tr} full onMenu={() => acc.menu(pub)} onAuthor={a.id && !a.oficial ? () => router.push(`/comunidad/v/${a.id}`) : undefined} onVote={puede ? (v) => void acc.votar(pub, v) : undefined} onPoll={puede ? (i) => void acc.encuesta(pub, i) : undefined} onSave={() => void acc.guardar(pub)} onShare={() => void acc.compartir(pub)} onBiz={(id) => router.push(`/n/${id}`)} />
        </div>
        {pub.estado === "visible" && <Hilo es={es} yo={yo} pub={pub} h0={h} orden={orden} ui={ui} D={D} tr={tr} alPub={(f) => setPub((x) => (x ? f(x) : x))} />}
      </div>
    </Marco>
  );
}
