"use client";
/* APP-COM-POST · el hilo (prototipo postV · Thread 2r; 16 dic: estilo Facebook, maqueta aprobada por el fundador): la que le sirvió a quien preguntó o la
   más votada destacada (TopAnswer 17d); los negocios recomendados con su barra de % y el voto (AlsoRecommended 17c); cada comentario en su burbuja
   (FilaComentario: «hace N · Me gusta · Responder · Editado») con sus respuestas en «Ver N respuestas» (una respuesta a otra va un nivel abajo con
   «@Nombre»). Orden «Más relevantes» / «Más recientes» (ChipOrden). Escribir: la CajaComentar, fija abajo en el teléfono y pegajosa al pie del hilo
   en escritorio, con «Respondiendo a X · ✕» o «Editando · ✕» (Esc cancela, Ctrl + Enter envía). «Me gusta» único en comentarios (el mismo toque lo
   quita; sin voto en contra); «Me sirvió» solo para quien preguntó. Menú «…»: Editar (solo el autor), Ver ediciones (todos), Borrar, Reportar, silenciar…
   En vivo (useComunidadVivo): un comentario nuevo de otro aparece solo en «Más recientes»; en «Más relevantes» sale el aviso «N comentarios nuevos · Ver»
   (nada salta); uno editado se actualiza, uno borrado se quita y los votos cambian con las cifras que traen los avisos. Los avisos de comentarios se
   juntan 1,5 s antes de pedir nada. El servidor decide y cuenta todo (votos, %, quién puede qué); aquí solo se muestra. */
import { refrescar } from "@/lib/nativo/senal";
import * as UI from "@tolatino/ui";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ComponentType, type ReactNode } from "react";
import { MAX_COMENTARIO } from "@/lib/comunidad-filtro";
import { hace, marcaAnfitrion, rango, type Pub } from "@/lib/comunidad-comun";
import { useAhora } from "@/lib/ahora";
import type { Cm, Hilo as H, NegocioCm, OrdenHilo, Rec } from "@/lib/comunidad-hilo";
import { MONO, type ComUi, type Hoja as HojaCom, type YoCom } from "../../Marco";
import { comBorrarCm, comComentar, comEdiciones, comEditarCm, comHilo, comMeSirvio, comNegocios, comRespuestas, comVotarCm, comReportar } from "../../acciones";
import { YA_NO_LO_VES, abrirReporte } from "../../Reportar";
import { LINEA988 } from "@/lib/moderacion-comun";
import { useVecinoAcciones } from "../../vecinoAcciones";
import { useComunidadVivo, type AvisoComunidad } from "@/lib/comunidad-vivo-cliente";
import type { Tr } from "../../../Traducir";

import { tec } from "@/lib/tec";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { fotoFondo, FilaComentario, EnlaceRespuestas, CajaComentar, ChipOrden } from "@tolatino/ui"; // nombrados (no por UI.*): así el empaquetador los trae
import { fechaEn } from "@/lib/zona";
type N = "Icon" | "Button" | "TopAnswer" | "AlsoRecommended";
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { Icon, Button, TopAnswer, AlsoRecommended } = UI as unknown as Record<N, ComponentType<any>>;
type Bi = { es: string; en: string };
type R = { ok: boolean; msg?: Bi; entrar?: boolean };
type Resp = { items: Cm[]; mas: string | null; abierta: boolean };
type Destino = { root: string; to: string | null; nombre: string } | null;
type Adjunto = { id: string; nombre: string; foto: string | null; meta: string } | null;
const fondo = (u: string | null, w: number) => (u ? fotoFondo(u, w) : undefined);
const primero = (n: string) => n.split(/\s+/)[0] ?? n;
/* «hasta las 7:42 PM»: la hora del teléfono de quien mira (como el menú de una publicación). */
const horaCorta = (iso: string, es: boolean, tz: string) => fechaEn(iso, es, tz, { hour: "numeric", minute: "2-digit" });
const JUNTAR_MS = 1500; // los avisos de comentarios se juntan antes de pedir nada: muchos espectadores no piden en cada comentario

/* 30 dic (MF) · Con cliente.limpio encendido, limpio/Hilo.tsx pone `Vista` (la conversación) y `hojas` (sus dos hojas propias): pintan con todo lo que esta ya sabe hacer. Sin ellas, lo de siempre. */
export type VersionCm = { actual?: boolean; at: string; body: string };
export type HojasHilo = { ediciones: (c: Cm, V: VersionCm[], ahora: number) => HojaCom; yaEsta: (b: { nombre: string }, dup: Rec, sumar: () => void, igual: () => void) => HojaCom };
export type CtxHilo = { es: boolean; yo: YoCom; pub: Pub; h: H; orden: OrdenHilo; ui: ComUi; ahora: number; puede: boolean; busy: boolean; destacada: Cm | null; raices: Cm[]; mas: string | null; masRaices: () => Promise<void>;
  resp: Record<string, Resp>; abrir: (root: string) => Promise<void>; masResp: (root: string) => Promise<void>; votar: (c: Cm, v: 1) => Promise<void>; votarRec: (b: Rec) => Promise<void>; responder: (root: Cm, a: Cm | null) => void; sirvio: (c: Cm) => Promise<void>;
  menu: (c: Cm, raiz: boolean) => void; verEdiciones: (c: Cm) => Promise<void>; cuerpo: (c: Cm) => { body?: string; translate?: { label: ReactNode } }; san: { es: string; en: string } | null; cajaOn: boolean; dest: Destino; editando: Cm | null; cancelar: () => void;
  txt: string; setTxt: (t: string) => void; att: Adjunto; setAtt: (a: Adjunto) => void; elegido: (b: NegocioCm & { metaT: string }) => void; puedeEnviar: boolean; enviar: () => Promise<void>; tecla: (e: React.KeyboardEvent<HTMLTextAreaElement>) => void; area: React.RefObject<HTMLTextAreaElement | null>;
  nuevos: Cm[]; verNuevos: () => void; irOrden: (k: string) => void };
export function Hilo({ es, yo, pub, h0, orden, ui, D, tr, alPub, Vista, hojas }: { es: boolean; yo: YoCom; pub: Pub; h0: H; orden: OrdenHilo; ui: ComUi; D: boolean; tr: Tr; alPub?: (f: (p: Pub) => Pub) => void; Vista?: ComponentType<CtxHilo>; hojas?: HojasHilo }) {
  const ahora = useAhora(); // 4 dic · «hace N min»: el mismo ahora en el servidor y en la hidratación (lib/ahora.tsx; CI 47199074230, error 418 en com5c)
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const router = useRouter();
  const [h, setH] = useState(h0), [extra, setExtra] = useState<Cm[]>([]), [mas, setMas] = useState(h0.mas);
  const [resp, setResp] = useState<Record<string, Resp>>({});
  const [dest, setDest] = useState<Destino>(null), [txt, setTxt] = useState(""), [att, setAtt] = useState<Adjunto>(null), [editando, setEditando] = useState<Cm | null>(null);
  const [nuevos, setNuevos] = useState<Cm[]>([]); // «Más relevantes»: lo nuevo de otros espera su «Ver» (nada salta solo)
  const [busy, setBusy] = useState(false);
  // 11 dic (OP1 · D) · De otra ciudad (ni la de su perfil ni la que está viendo): se lee; sin caja de comentar, sin responder, sin votos (el servidor
  // tampoco lo deja: lib/comunidad-hilo.ts › fueraDeSuCiudad).
  const puede = yo.participa.includes(pub.ciudad);
  const area = useRef<HTMLTextAreaElement | null>(null);
  useEffect(() => { setH(h0); setExtra([]); setMas(h0.mas); setNuevos([]); }, [h0]);
  const red: R = { ok: false, msg: { es: "No se pudo. Revisa tu conexión.", en: "Could not do it. Check your connection." } };
  const fallo = (r: R) => { if (r.entrar) { router.push(`/entrar?volver=${encodeURIComponent(location.pathname)}`); return; } if (r.msg) ui.setAviso({ t: es ? r.msg.es : r.msg.en }); };
  const correr = async <T extends R>(fn: () => Promise<T>) => { if (busy) return null; setBusy(true); try { return await fn().catch(() => red as T); } finally { setBusy(false); } };
  const foco = () => setTimeout(() => area.current?.focus(), 30);

  /* Un comentario cambió (voto, edición): en la destacada, en las raíces, en las respuestas abiertas y en los recomendados. */
  const poner = (id: string, f: (c: Cm) => Cm) => {
    setH((x) => ({ ...x, destacada: x.destacada?.id === id ? f(x.destacada) : x.destacada, raices: x.raices.map((c) => (c.id === id ? f(c) : c)) }));
    setExtra((L) => L.map((c) => (c.id === id ? f(c) : c)));
    setResp((m) => Object.fromEntries(Object.entries(m).map(([k, v]) => [k, { ...v, items: v.items.map((c) => (c.id === id ? f(c) : c)) }])));
  };
  // «Me gusta» (16 dic): un toque = voto a favor (+1); otro toque lo quita (com_votar: el mismo signo quita). Sin voto en contra en comentarios.
  const votar = async (c: Cm, v: 1) => {
    if (c.mia) return ui.setAviso({ t: E2("Lo tuyo lo votan los demás.", "Others vote on yours.") });
    const r = await correr(() => comVotarCm(c.id, v)); if (!r) return;
    if (!r.ok || !("score" in r)) return fallo(r);
    poner(c.id, (x) => ({ ...x, score: r.score, up: r.up, miVoto: r.miVoto }));
    if (c.negocio) refrescar(router); // los % de los recomendados los recalcula el servidor
  };
  const votarRec = async (b: Rec) => {
    if (b.mia) return ui.setAviso({ t: E2("Esta la recomendaste tú.", "You recommended this one.") });
    const r = await correr(() => comVotarCm(b.comentario, 1)); if (!r) return;
    if (!r.ok || !("score" in r)) return fallo(r);
    ui.setAviso({ t: r.miVoto === 1 ? E2(`Sumaste tu voto a ${b.negocio.nombre}.`, `You added your vote to ${b.negocio.nombre}.`) : E2(`Quitaste tu voto a ${b.negocio.nombre}.`, `You removed your vote from ${b.negocio.nombre}.`) });
    poner(b.comentario, (x) => ({ ...x, score: r.score, up: r.up, miVoto: r.miVoto }));
    refrescar(router);
  };
  const abrir = async (root: string, forzar = false) => {
    const ya = resp[root];
    if (ya && !forzar) return setResp((m) => ({ ...m, [root]: { ...ya, abierta: !ya.abierta } }));
    const r = await comRespuestas(root, null).catch(() => red);
    if (!r.ok || !("items" in r)) return fallo(r);
    setResp((m) => ({ ...m, [root]: { items: r.items, mas: r.mas, abierta: true } }));
  };
  /* 18 dic · Desde un aviso (la campana o el push): «#c<id>» lleva justo a ese comentario. Si es una respuesta, «?r=<raíz>» abre antes sus respuestas.
     Se baja hasta él (sin animación si se pidió menos movimiento) y queda marcado un momento, como en Facebook. */
  useEffect(() => {
    const m = /^#c(\d{1,18})$/.exec(window.location.hash), r = new URLSearchParams(window.location.search).get("r");
    if (!m) return;
    let vivo = true;
    void (async () => {
      if (r && /^\d{1,18}$/.test(r) && r !== m[1]) await abrir(r, true);
      for (let i = 0; i < 20 && vivo; i++) {
        const el = document.getElementById(`c${m[1]}`);
        if (el) {
          const quieto = matchMedia("(prefers-reduced-motion: reduce)").matches;
          el.scrollIntoView({ block: "center", behavior: quieto ? "auto" : "smooth" });
          el.dataset.marcado = "1"; el.style.transition = "background-color .6s"; el.style.borderRadius = "14px"; el.style.backgroundColor = "rgba(75,55,245,.08)";
          setTimeout(() => { el.style.backgroundColor = ""; delete el.dataset.marcado; }, 2500);
          return;
        }
        await new Promise((x) => setTimeout(x, 100));
      }
    })();
    return () => { vivo = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pub.id]);
  const masResp = async (root: string) => {
    const ya = resp[root]; if (!ya?.mas) return;
    const r = await comRespuestas(root, ya.mas).catch(() => red);
    if (!r.ok || !("items" in r)) return fallo(r);
    setResp((m) => ({ ...m, [root]: { items: [...ya.items, ...r.items], mas: r.mas, abierta: true } }));
  };
  const masRaices = async () => {
    if (!mas) return;
    const r = await correr(() => comHilo(pub.id, orden, mas)); if (!r) return;
    if (!r.ok || !("h" in r)) return fallo(r);
    setExtra((L) => [...L, ...r.h.raices.filter((c) => !L.some((x) => x.id === c.id))]); setMas(r.h.mas);
  };

  /* En vivo (16 dic). Los votos traen sus cifras: se ponen directo. Los comentarios nuevos, editados o quitados se juntan JUNTAR_MS y se pide UNA vez
     la primera página del hilo (y las respuestas abiertas de lo que cambió). Lo propio no se repite (ya se puso al enviarlo). */
  const est = useRef({ h, extra, resp, orden }); est.current = { h, extra, resp, orden };
  const propios = useRef(new Set<string>());
  const pend = useRef({ raices: new Set<string>(), quitados: new Set<string>() });
  const reloj = useRef<ReturnType<typeof setTimeout> | null>(null), primera = useRef(true);
  const traer = async () => {
    reloj.current = null;
    const p = pend.current; pend.current = { raices: new Set(), quitados: new Set() };
    const e = est.current;
    const r = await comHilo(pub.id, e.orden, null).catch(() => null);
    if (!r || !r.ok || !("h" in r)) return;
    const fresco = r.h, frescos = new Map(fresco.raices.map((c) => [c.id, c])), conocidos = new Set([...e.h.raices, ...e.extra].map((c) => c.id));
    const idsNuevos = fresco.raices.filter((c) => !conocidos.has(c.id));
    const fuera = new Set([...p.quitados].filter((id) => !frescos.has(id) && !(fresco.destacada && fresco.destacada.id === id)));
    const sinFuera = (c: Cm) => !fuera.has(c.id);
    setH((x) => ({ ...x, destacada: fresco.destacada, kicker: fresco.kicker, recs: fresco.recs, recsTodos: fresco.recsTodos, puedeMarcar: fresco.puedeMarcar, resuelta: fresco.resuelta, cerrados: fresco.cerrados,
      raices: [...(e.orden === "new" ? idsNuevos : []), ...x.raices.filter(sinFuera).map((c) => frescos.get(c.id) ?? c)] }));
    setExtra((L) => L.filter(sinFuera));
    if (e.orden === "top" && idsNuevos.length) setNuevos((L) => [...L, ...idsNuevos.filter((c) => !L.some((x) => x.id === c.id))]);
    setResp((m) => Object.fromEntries(Object.entries(m).map(([k, v]) => [k, { ...v, items: v.items.filter(sinFuera) }])));
    for (const raiz of p.raices) {
      if (!e.resp[raiz]) continue; // sus respuestas no están cargadas: el contador de la raíz ya viene en la página nueva
      const q = await comRespuestas(raiz, null).catch(() => null);
      if (q && q.ok && "items" in q) setResp((m) => (m[raiz] ? { ...m, [raiz]: { ...m[raiz]!, items: q.items, mas: q.mas } } : m));
    }
  };
  const juntar = () => { if (reloj.current) clearTimeout(reloj.current); reloj.current = setTimeout(() => void traer(), JUNTAR_MS); };
  useComunidadVivo({
    post: pub.id,
    on: (x: AvisoComunidad) => {
      if (x.k === "voto") {
        if (x.p !== pub.id) return;
        if (x.c === null) alPub?.((p) => ({ ...p, up: x.u, dn: x.d, score: x.s }));
        else poner(x.c, (c) => ({ ...c, up: x.u, dn: x.d, score: x.s }));
        return;
      }
      if (x.k !== "cm" || x.p !== pub.id || propios.current.has(x.c)) return;
      pend.current.raices.add(x.r ?? x.c);
      if (x.e === "b") { pend.current.quitados.add(x.c); alPub?.((p) => ({ ...p, comentarios: Math.max(0, p.comentarios - 1) })); }
      if (x.e === "n") alPub?.((p) => ({ ...p, comentarios: p.comentarios + 1 }));
      juntar();
    },
    listo: () => { // al reconectar (no la primera vez) se trae UNA vez lo que se perdió
      if (primera.current) { primera.current = false; return; }
      for (const k of Object.keys(est.current.resp)) pend.current.raices.add(k);
      juntar();
    },
  });
  useEffect(() => () => { if (reloj.current) clearTimeout(reloj.current); }, []);
  const verNuevos = () => { setH((x) => ({ ...x, raices: [...nuevos.filter((c) => !x.raices.some((y) => y.id === c.id)), ...x.raices] })); setNuevos([]); };

  /* Escribir: un comentario, una respuesta («Respondiendo a X») o editar el propio («Editando»). Una sola caja: fija en el teléfono, pegajosa en escritorio. */
  const responder = (root: Cm, a: Cm | null) => {
    if (h.cerrados) return;
    const t = a ?? root;
    setEditando(null);
    setDest({ root: root.id, to: a?.id ?? null, nombre: t.autor.nombre });
    setTxt(`@${primero(t.autor.nombre)} `); foco();
  };
  const cancelar = () => { setDest(null); setEditando(null); setTxt(""); setAtt(null); };
  const editar = (c: Cm) => { setDest(null); setAtt(null); setEditando(c); setTxt(c.body); foco(); };
  const san = yo.sancion && !yo.sancion.puedeComentar ? yo.sancion : null; // 11 dic (QA1) · con silencio no se comenta: el aviso con su fecha y la caja apagada (el servidor niega igual)
  const sinMencion = (t: string) => t.replace(/^@\S+\s*/, "").trim();
  const puedeEnviar = !san && !busy && (editando ? !!txt.trim() && txt.trim() !== editando.body.trim() : !!(dest ? sinMencion(txt) : txt.trim()) || (!!att && !dest));
  const enviar = async () => {
    const t = txt.trim();
    if (!puedeEnviar || san) return;
    if (editando) {
      const c = editando;
      const r = await correr(() => comEditarCm(c.id, t)); if (!r) return;
      if (!r.ok) return fallo(r); // la moderación rechaza con su motivo; la caja queda como estaba
      propios.current.add(c.id);
      poner(c.id, (x) => ({ ...x, body: t, editado: true }));
      setEditando(null); setTxt("");
      ui.setAviso("crisis" in r && r.crisis ? { t: es ? LINEA988.es : LINEA988.en, ms: 14000 } : { t: E2("Cambios guardados.", "Changes saved.") });
      return;
    }
    const d = dest;
    const r = await correr(() => comComentar(pub.id, { body: t, business: att?.id ?? null, parent: d?.root ?? null, replyTo: d?.to ?? null })); if (!r) return;
    if (!r.ok) return fallo(r);
    if ("id" in r && typeof r.id === "string") propios.current.add(r.id);
    setTxt(""); setAtt(null); setDest(null);
    // 5d · Si el texto habla de hacerse daño, la línea del 988 (sin juzgar; el comentario se publicó).
    ui.setAviso("crisis" in r && r.crisis ? { t: es ? LINEA988.es : LINEA988.en, ms: 14000 } : { t: d ? E2("Respuesta publicada.", "Reply posted.") : E2("Comentario publicado.", "Comment posted.") });
    if (d) await abrir(d.root, true);
    refrescar(router);
  };
  const tecla = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Escape" && (dest || editando)) { e.preventDefault(); cancelar(); }
    else if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); void enviar(); }
  };

  const elegirNegocio = () => ui.setHoja({ title: E2("Recomienda un negocio", "Recommend a business"), extra: <BuscaNegocio es={es} onPick={(b) => elegido(b)} /> });
  const elegido = (b: NegocioCm & { metaT: string }) => {
    const dup = h.recsTodos.find((x) => x.negocio.id === b.id);
    if (!dup) { setAtt({ id: b.id, nombre: b.nombre, foto: b.foto, meta: b.metaT }); ui.setHoja(null); if (!D) setTimeout(() => area.current?.focus(), 30); return; }
    if (hojas) { ui.setHoja(hojas.yaEsta(b, dup, () => { ui.setHoja(null); void votarRec(dup); }, () => { setAtt({ id: b.id, nombre: b.nombre, foto: b.foto, meta: b.metaT }); ui.setHoja(null); })); return; }
    ui.setHoja({ title: E2("Recomienda un negocio", "Recommend a business"), extra: (
      <div data-screen-label="Comentario · ya lo recomendaron" style={{ marginTop: 14 }}>
        <div style={{ padding: 14, borderRadius: 14, background: "var(--tl-paper)" }}>
          <div style={{ font: `700 9.5px ${MONO}`, letterSpacing: ".14em", color: "var(--tl-action)" }}>{E2("YA LO RECOMENDARON AQUÍ", "ALREADY RECOMMENDED HERE")}</div>
          <div style={{ marginTop: 6, font: "800 16px/1.25 Sora,sans-serif", letterSpacing: "-.02em" }}>{b.nombre}</div>
          <div style={{ marginTop: 6, font: "500 13px/1.5 Manrope,sans-serif", color: "rgba(11,14,18,.62)", textWrap: "pretty" }}>
            {dup.mia ? E2("Tú ya lo recomendaste en este hilo.", "You already recommended it in this thread.")
              : E2(`${dup.quien} ya lo recomendó en este hilo y ${dup.votos} ${dup.votos === 1 ? "vecino lo votó" : "vecinos lo votaron"}. Sumar tu voto lo sube, sin repetirlo.`, `${dup.quien} already recommended it here and ${dup.votos} ${dup.votos === 1 ? "neighbor voted" : "neighbors voted"}. Your vote lifts it without repeating.`)}
          </div>
        </div>
        <div style={{ marginTop: 14, display: "flex", flexDirection: "column", gap: 8 }}>
          {!dup.mia && <div style={{ display: "flex" }}><Button variant="primary" block disabled={dup.miVoto === 1} onClick={() => { ui.setHoja(null); void votarRec(dup); }}>{dup.miVoto === 1 ? E2("Ya sumaste tu voto", "You already added your vote") : E2("Sumar mi voto", "Add my vote")}</Button></div>}
          <div style={{ display: "flex" }}><Button variant="secondary" block onClick={() => { setAtt({ id: b.id, nombre: b.nombre, foto: b.foto, meta: b.metaT }); ui.setHoja(null); }}>{E2("Recomendarlo con mi comentario", "Recommend it in my comment")}</Button></div>
        </div>
      </div>) });
  };

  /* Menú «…» de un comentario: Editar (solo el autor), Ver ediciones (si se editó; lo ve cualquiera), Borrar el propio; cambiar la que le sirvió (quien
     preguntó); (5c) ver el perfil, silenciar o bloquear; (5d) reportar. */
  const vec = useVecinoAcciones(es, ui);
  const verEdiciones = async (c: Cm) => {
    const r = await comEdiciones(c.id).catch(() => red);
    if (!r.ok || !("versiones" in r)) return fallo(r);
    const V = r.versiones, ahoraE = ahora;
    if (hojas) { ui.setHoja(hojas.ediciones(c, V, ahoraE)); return; }
    ui.setHoja({ title: E2("Ediciones del comentario", "Comment edits"), sub: E2(`${c.autor.nombre} · visible para todos los vecinos`, `${c.autor.nombre} · visible to all neighbors`), listo: E2("Cerrar", "Close"),
      extra: (
        <div data-screen-label="Comentario · ediciones" style={{ marginTop: 14, display: "flex", flexDirection: "column", gap: 10 }}>
          {V.map((v, i) => (
            <div key={i} data-version={v.actual ? "actual" : "anterior"} style={{ padding: "12px 14px", borderRadius: 14, background: v.actual ? "rgba(75,55,245,.06)" : "var(--tl-paper)", border: v.actual ? "1px solid rgba(75,55,245,.25)" : "1px solid rgba(11,14,18,.06)" }}>
              <div style={{ font: `700 9.5px ${MONO}`, letterSpacing: ".12em", color: v.actual ? "var(--tl-action)" : "rgba(11,14,18,.6)" }}>{`${v.actual ? E2("VERSIÓN ACTUAL", "CURRENT VERSION") : i === V.length - 1 ? E2("ORIGINAL", "ORIGINAL") : E2("ANTERIOR", "PREVIOUS")} · ${hace(v.at, es, ahoraE).toUpperCase()}`}</div>
              <div style={{ marginTop: 6, font: "500 14px/1.5 Manrope,sans-serif", textWrap: "pretty", overflowWrap: "anywhere" }}>{v.body}</div>
            </div>))}
        </div>) });
  };
  const menu = (c: Cm, raiz: boolean) => {
    const rows: { t: string; s?: string; ic?: string; peligro?: boolean; sep?: boolean; off?: boolean; on: () => void }[] = [];
    // 17 dic · Editar tiene plazo (com_editar_min, el mismo de las publicaciones; el servidor manda): pasado, la fila queda apagada con el porqué.
    const aTiempo = !!c.editarHasta && new Date(c.editarHasta).getTime() > Date.now();
    if (c.mia && c.estado === "visible" && !h.cerrados) rows.push({ t: E2("Editar comentario", "Edit comment"), ic: "edit", off: !aTiempo,
      s: aTiempo ? E2(`Puedes editarlo hasta las ${horaCorta(c.editarHasta!, true, yo.tz).replace(/\.$/, "")}. Los vecinos verán «Editado» y podrán ver los cambios.`, `You can edit it until ${horaCorta(c.editarHasta!, false, yo.tz)}. Neighbors will see “Edited” and can view the changes.`)
        : E2("Ya no se puede editar: pasó el tiempo. Puedes borrarlo y comentar otra vez.", "It can no longer be edited: the time has passed. You can delete it and comment again."),
      on: () => { if (!aTiempo) return; ui.setHoja(null); editar(c); } });
    if (c.editado && c.estado === "visible") rows.push({ t: E2("Ver ediciones", "View edits"), ic: "clock", on: () => void verEdiciones(c) });
    if (c.mia) rows.push({ t: E2("Borrar comentario", "Delete comment"), s: E2("Deja de verse en el hilo.", "It stops showing in the thread."), ic: "trash", peligro: true, sep: true, on: () => ui.setHoja({ title: E2("¿Borrar este comentario?", "Delete this comment?"), sub: E2("Si tiene respuestas, queda «Comentario eliminado».", "If it has replies, it shows as «Comment deleted»."), yes: E2("Borrar", "Delete"), peligro: true, onYes: () => void borrarCm(c) }) });
    if (raiz && h.puedeMarcar && h.resuelta && !c.mejor && !c.mia && c.estado === "visible") rows.push({ t: E2("Esta me sirvió más", "This one helped me more"), s: E2("Pasa a ser la respuesta que te sirvió.", "It becomes the answer that helped you."), ic: "check", on: () => { ui.setHoja(null); void sirvio(c); } });
    if (!c.mia && c.autor.id) rows.push(...vec.filas(c.autor.id, c.autor.nombre, () => refrescar(router)));
    // 5d · Reportar el comentario: deja de verse para quien reporta y va a la cola de To'Latino.
    if (!c.mia && c.estado === "visible") rows.push({ t: E2("Reportar comentario", "Report comment"), s: E2("Ya no lo verás. Lo revisamos en 48 h.", "You won't see it anymore. We review it within 48 h."), ic: "warning", peligro: true, sep: true,
      on: () => abrirReporte(ui, es, { enviar: (m, n) => comReportar("comment", c.id, m, n), despues: YA_NO_LO_VES, alEnviado: () => refrescar(router) }) });
    if (rows.length) ui.setHoja({ title: c.mia ? E2("Tu comentario", "Your comment") : E2(`Comentario de ${c.autor.nombre}`, `Comment by ${c.autor.nombre}`), rows });
  };
  const borrarCm = async (c: Cm) => { const r = await correr(() => comBorrarCm(c.id)); if (!r) return; if (!r.ok) return fallo(r); propios.current.add(c.id); ui.setAviso({ t: E2("Comentario borrado.", "Comment deleted.") }); refrescar(router); };
  const sirvio = async (c: Cm) => {
    const r = await correr(() => comMeSirvio(pub.id, c.id)); if (!r) return;
    if (!r.ok) return fallo(r);
    ui.setAviso({ t: E2(`Marcaste que te sirvió. Le avisamos a ${c.autor.nombre}.`, `Marked as helpful. We let ${c.autor.nombre} know.`) });
    refrescar(router);
  };

  /* Lo que el sistema de diseño necesita de cada comentario. */
  /* Lo que el sistema de diseño necesita de cada comentario. */
  const quien = (c: Cm) => ({
    // AO · La marca de una voz de la casa en el lugar del rango (nunca su rango).
    rank: c.autor.anfitrion ? { label: marcaAnfitrion(c.autor.anfitrion, es)!.toUpperCase(), tone: "ink" } : c.autor.rango >= 4 ? { label: (es ? rango(c.autor.rango).es : rango(c.autor.rango).en).toUpperCase(), tone: c.autor.rango >= 9 ? "ink" : "neutral" } : null,
  });
  const marca = (c: Cm) => { const r = quien(c).rank; return r ? { texto: r.label, oscura: r.tone === "ink" } : null; };
  // Solo «Me gusta» (voto a favor) en comentarios; responder pone «@Nombre» y la franja «Respondiendo a X».
  const acciones = (c: Cm, root: Cm) => ({
    vote: { onUp: puede ? () => void votar(c, 1) : undefined },
    onReply: h.cerrados || !puede ? undefined : () => responder(root, c.id === root.id ? null : c),
  });
  // 5h · El texto del comentario y «Ver traducción» si está en el otro idioma (nunca en lo propio).
  const cuerpo = (c: Cm) => { const t = tr("com_comment", c.id, c.lang, c.body, c.mia); return { body: t.body || undefined, translate: t.translate }; };
    // La destacada (TopAnswer): solo voto a favor, como el resto de los comentarios.
  
  /* Un comentario (raíz o respuesta) en su burbuja; `hijos` = lo que va debajo, sangrado (sus respuestas). */
  const fila = (c: Cm, root: Cm, chico: boolean, hijos?: ReactNode, sinMejor = false): ReactNode => {
    if (c.estado !== "visible") return (
      <div key={c.id} id={`c${c.id}`} data-screen-label="Publicación · comentario eliminado" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <div style={{ padding: "10px 14px", borderRadius: 18, background: "var(--tl-paper)", font: "600 13px/1.4 Manrope,sans-serif", color: "rgba(11,14,18,.6)", alignSelf: "flex-start" }}>{c.estado === "hidden" ? E2("Comentario oculto por las reglas del barrio", "Comment hidden under the neighborhood rules") : E2("Comentario eliminado", "Comment deleted")}</div>
        {hijos}
      </div>);
    const u = cuerpo(c), m = /^(@\S+)\s*([\s\S]*)$/.exec(u.body ?? ""), ac = acciones(c, root);
    return (
      <FilaComentario key={c.id} id={`c${c.id}`} chico={chico} foto={c.autor.foto} ini={c.autor.ini} nombre={c.autor.nombre} tu={c.mia ? E2("tú", "you") : undefined} marca={marca(c)}
        mejor={c.mejor && !sinMejor ? E2("LE SIRVIÓ A QUIEN PREGUNTÓ", "HELPED THE ASKER") : undefined}
        mencion={m ? m[1] : c.replyTo ? `@${primero(c.replyTo.nombre)}` : undefined} texto={m ? (m[2] ?? "") : (u.body ?? "")} traduccion={u.translate?.label}
        negocio={c.negocio ? { nombre: c.negocio.nombre, meta: es ? c.negocio.meta.es : c.negocio.meta.en, foto: c.negocio.foto, onAbrir: () => router.push(`/n/${c.negocio!.id}`) } : null}
        hace={hace(c.at, es, ahora)} meGusta={c.up} meGustaOn={c.miVoto === 1} onMeGusta={c.mia ? undefined : ac.vote.onUp} labelMeGusta={E2("Me gusta", "Like")} labelMeGustaCuenta={E2(`${c.up} Me gusta`, `${c.up} likes`)}
        labelResponder={E2("Responder", "Reply")} onResponder={ac.onReply}
        me_sirvio={!chico && h.puedeMarcar && !h.resuelta && !c.mia ? { label: E2("Me sirvió", "Helped me"), onClick: () => void sirvio(c) } : undefined}
        editado={c.editado ? E2("Editado", "Edited") : undefined} onEditado={c.editado ? () => void verEdiciones(c) : undefined}
        onMenu={() => menu(c, !chico)} labelMenu={chico ? E2("Opciones de la respuesta", "Reply options") : E2("Opciones del comentario", "Comment options")}>{hijos}</FilaComentario>);
  };
  /* Las respuestas de una raíz: «Ver N respuestas» y, abiertas, las cabezas con las que contestan a alguien de esa cabeza un nivel abajo. */
  const respuestasDe = (c: Cm): ReactNode => {
    const st = resp[c.id], n = st ? st.items.length : c.respuestas;
    if (!n) return null;
    if (!st?.abierta) return <EnlaceRespuestas label={E2(`Ver ${n} ${n === 1 ? "respuesta" : "respuestas"}`, `View ${n} ${n === 1 ? "reply" : "replies"}`)} onClick={() => void abrir(c.id)} />;
    const cab = new Map<string, string>(), grupos: { c: Cm; kids: Cm[] }[] = [];
    for (const r of st.items) {
      const h1 = r.replyTo ? cab.get(r.replyTo.id) : undefined;
      const g = h1 ? grupos.find((x) => x.c.id === h1) : undefined;
      if (g) { g.kids.push(r); cab.set(r.id, g.c.id); } else { grupos.push({ c: r, kids: [] }); cab.set(r.id, r.id); }
    }
    return (
      <>
        {grupos.map((g) => fila(g.c, c, true, g.kids.length ? g.kids.map((k) => fila(k, c, true)) : undefined))}
        {st.mas && <span role="button" onClick={() => void masResp(c.id)} {...tec(() => void masResp(c.id))} style={{ font: "700 12px Manrope,sans-serif", color: "var(--tl-action)", cursor: "pointer" }}>{E2("Ver más respuestas", "See more replies")}</span>}
        <EnlaceRespuestas label={E2("Ocultar respuestas", "Hide replies")} onClick={() => void abrir(c.id)} />
      </>);
  };
  const adjunto = att && !editando ? (
    <div style={{ marginBottom: 8, padding: "7px 9px", borderRadius: 12, background: "var(--tl-white)", border: "1px solid rgba(75,55,245,.3)", display: "flex", gap: 9, alignItems: "center" }}>
      <span style={{ width: 30, height: 30, borderRadius: 9, background: fondo(att.foto, 30), backgroundSize: "cover", backgroundPosition: "center", backgroundColor: "var(--tl-photo-bg)", flex: "none" }} />
      <div style={{ flex: 1, minWidth: 0 }}><div style={{ font: "700 12.5px Manrope,sans-serif", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{att.nombre}</div><div style={{ marginTop: 2, font: `600 8.5px ${MONO}`, letterSpacing: ".06em", color: "var(--tl-action)" }}>{E2("RECOMIENDAS ESTE NEGOCIO", "YOU RECOMMEND THIS BUSINESS")}</div></div>
      <span role="button" aria-label={E2("Quitar el negocio", "Remove the business")} onClick={() => setAtt(null)} {...tec(() => setAtt(null))} style={{ display: "grid", cursor: "pointer", padding: 4 }}><Icon name="close" size={14} color="var(--tl-ink)" /></span>
    </div>) : null;

  const T = h.destacada, raices = [...h.raices, ...extra], n = pub.comentarios;
  const kick = T ? `${h.kicker === "mejor" ? E2(`LE SIRVIÓ A ${primero(pub.autor.nombre).toUpperCase()}`, `HELPED ${primero(pub.autor.nombre).toUpperCase()}`) : E2("MÁS VOTADA", "TOP VOTED")} · ${T.up} ${E2(T.up === 1 ? "VOTO" : "VOTOS", T.up === 1 ? "VOTE" : "VOTES")}` : "";
  const ph = dest ? E2("Escribe tu respuesta…", "Write your reply…") : editando ? E2("Edita tu comentario…", "Edit your comment…") : pub.kind === "pregunta" ? E2("¿Conoces a alguien? Recomiéndalo…", "Know someone? Recommend them…") : E2("Escribe un comentario…", "Write a comment…");
  const cajaOn = !h.cerrados && !san && puede;
  const irOrden = (k: string) => router.replace(`/comunidad/p/${pub.id}${k === "new" ? "?o=new" : ""}`, { scroll: false });
  if (Vista) return <Vista {...{ es, yo, pub, h, orden, ui, ahora, puede, busy, destacada: T, raices, mas, masRaices, resp, abrir, masResp, votar, votarRec, responder, sirvio, menu, verEdiciones, cuerpo, san, cajaOn, dest, editando, cancelar, txt, setTxt, att, setAtt, elegido, puedeEnviar, enviar, tecla, area, nuevos, verNuevos, irOrden }} />;
  const caja = (
    <CajaComentar modo={D ? "enlinea" : "fija"} screenLabel={D ? "Publicación · comentar desktop" : "Publicación · comentar"} foto={yo.foto} ini={yo.ini} valor={txt} onCambiar={setTxt} onTecla={tecla} areaRef={area} maxLength={MAX_COMENTARIO}
      placeholder={ph} labelCampo={dest ? E2("Tu respuesta", "Your reply") : editando ? E2("Editar tu comentario", "Edit your comment") : E2("Tu comentario", "Your comment")}
      labelEnviar={editando ? E2("Guardar cambios", "Save changes") : dest ? E2("Responder", "Reply") : E2("Comentar", "Comment")} onEnviar={() => void enviar()} puedeEnviar={puedeEnviar} ocupado={busy}
      onNegocio={editando ? undefined : elegirNegocio} labelNegocio={E2("Recomendar un negocio", "Recommend a business")}
      franja={editando ? { prefijo: E2("Editando", "Editing"), labelCerrar: E2("Cancelar edición", "Cancel editing"), onCerrar: cancelar } : dest ? { prefijo: E2("Respondiendo a", "Replying to"), nombre: dest.nombre, labelCerrar: E2("No responder", "Don't reply"), onCerrar: cancelar } : null}
      adjunto={adjunto} pista={D ? E2("CTRL + ENTER PARA ENVIAR · ESC CANCELA", "CTRL + ENTER TO SEND · ESC CANCELS") : undefined}
      aviso={nuevos.length > 0 ? (
        <button type="button" data-screen-label="Publicación · comentarios nuevos" onClick={verNuevos} style={{ display: "flex", width: "100%", justifyContent: "center", marginBottom: 8, padding: "8px 12px", borderRadius: 99, border: 0, background: "rgba(75,55,245,.1)", color: "var(--tl-action)", font: "700 12.5px Manrope,sans-serif", cursor: "pointer" }}>
          {E2(`${nuevos.length} ${nuevos.length === 1 ? "comentario nuevo" : "comentarios nuevos"} · Ver`, `${nuevos.length} new ${nuevos.length === 1 ? "comment" : "comments"} · View`)}</button>) : undefined} />);
  const alertaSancion = san && !h.cerrados ? <div role="alert" style={{ padding: "12px 14px", borderRadius: 14, background: "rgba(192,57,43,.08)", font: "600 13px/1.5 Manrope,sans-serif", color: "var(--tl-danger)" }}>{es ? san.es : san.en} <a href="/cuenta/moderacion" style={{ font: "800 13px Manrope,sans-serif", color: "var(--tl-action)", textDecoration: "none" }}>{E2("Ver y apelar", "View and appeal")}</a></div> : null;
  return (
    <div data-screen-label="Publicación · hilo" style={{ display: "flex", flexDirection: "column", gap: 12, padding: D ? 0 : "12px 16px 0", paddingBottom: !D && cajaOn ? 150 : undefined }}>
      {T && (
        <div id={`c${T.id}`} data-screen-label="Publicación · la más votada" style={{ borderRadius: 18, border: "1.5px solid rgba(0,229,196,.6)", background: "var(--tl-white)", overflow: "hidden" }}>
          <div style={{ padding: "8px 14px", background: "rgba(0,229,196,.12)", display: "flex", alignItems: "center", gap: 6, font: `700 9.5px ${MONO}`, letterSpacing: ".12em", color: "var(--tl-open-text)" }}><Icon name="star" size={12} color="var(--tl-open-text)" />{kick}</div>
          <div style={{ padding: "14px 16px 16px" }}>{fila(T, T, false, respuestasDe(T), true)}</div>
        </div>
      )}
      {h.recs.length > 0 && (
        <AlsoRecommended lang={es ? "ES" : "EN"} screenLabel="Publicación · recomendados" title={T?.negocio ? E2("También recomiendan", "Also recommended") : E2("Recomendados en este hilo", "Recommended in this thread")}
          sub={E2("POR VOTOS DE VECINOS · VOTA SI TÚ TAMBIÉN LO RECOMIENDAS", "BY NEIGHBOR VOTES · VOTE IF YOU RECOMMEND IT TOO")}
          items={h.recs.map((b) => ({ name: b.negocio.nombre, meta: (es ? b.negocio.meta.es : b.negocio.meta.en) || E2(`${b.recomiendan} ${b.recomiendan === 1 ? "VECINO LO RECOMIENDA" : "VECINOS LO RECOMIENDAN"}`, `${b.recomiendan} ${b.recomiendan === 1 ? "NEIGHBOR RECOMMENDS IT" : "NEIGHBORS RECOMMEND IT"}`), image: fondo(b.negocio.foto, 36), pct: `${b.pct}%`, count: String(b.votos),
            border: b.miVoto === 1 ? "var(--tl-action)" : undefined, color: b.miVoto === 1 || b.mia ? "var(--tl-action)" : "var(--tl-ink)", onOpen: () => router.push(`/n/${b.negocio.id}`), onVote: puede ? () => void votarRec(b) : undefined }))} />
      )}
      <div data-screen-label="Publicación · comentarios" style={{ display: "flex", flexDirection: "column", gap: 10, ...(D ? { padding: "18px 20px 20px", background: "var(--tl-white)", borderRadius: 20, border: "1px solid rgba(11,14,18,.08)" } : {}) }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "6px 4px 8px" }}>
          <span style={{ flex: 1, minWidth: 0, font: "800 18px/1.2 Sora,sans-serif", letterSpacing: "-.03em" }}>{n ? E2(`${n} ${n === 1 ? "comentario" : "comentarios"}`, `${n} ${n === 1 ? "comment" : "comments"}`) : E2("Comentarios", "Comments")}</span>
          <ChipOrden label={E2("Orden de los comentarios", "Comment order")} valor={orden} onElegir={irOrden} opciones={[{ id: "top", label: E2("Más relevantes", "Most relevant") }, { id: "new", label: E2("Más recientes", "Newest") }]} />
        </div>
        {D && alertaSancion}
        {D && !h.cerrados && !san && puede && (
          caja
        )}
        {!h.cerrados && !puede && <div role="note" data-screen-label="Publicación · de otra ciudad" style={{ padding: "12px 14px", borderRadius: 14, background: "var(--tl-paper)", font: "600 13px/1.45 Manrope,sans-serif", color: "rgba(11,14,18,.62)" }}>{E2("Solo comentas y votas en la Comunidad de tu ciudad. Esta publicación es de otra ciudad: la puedes leer y compartir.", "You only comment and vote in your own city's Community. This post is from another city: you can read and share it.")}</div>}
        {h.cerrados && <div role="note" style={{ padding: "12px 14px", borderRadius: 14, background: "var(--tl-paper)", font: "600 13px/1.45 Manrope,sans-serif", color: "rgba(11,14,18,.62)" }}>{E2("Los comentarios de esta publicación están cerrados.", "Comments on this post are closed.")}</div>}
        {!raices.length && !T ? (
          <div style={{ padding: "8px 4px" }}>
            <div style={{ font: "700 14px/1.35 Manrope,sans-serif" }}>{pub.kind === "pregunta" ? E2("Nadie ha respondido todavía", "No answers yet") : E2("Sin comentarios todavía", "No comments yet")}</div>
            <div style={{ marginTop: 4, font: "500 13px/1.45 Manrope,sans-serif", color: "rgba(11,14,18,.6)" }}>{pub.kind === "pregunta" ? E2("Si conoces a alguien, recomiéndalo con el botón de negocio.", "If you know someone, recommend them with the business button.") : E2("Sé el primero en comentar.", "Be the first to comment.")}</div>
          </div>
        ) : <div style={{ display: "flex", flexDirection: "column", gap: 20, padding: "0 4px 6px" }}>{raices.map((c) => fila(c, c, false, respuestasDe(c)))}</div>}
        {mas && <div style={{ display: "flex", justifyContent: "center", padding: "4px 0 8px" }}><Button variant="secondary" size="md" disabled={busy} onClick={() => void masRaices()}>{E2("Ver más comentarios", "See more comments")}</Button></div>}
      </div>
      {!D && alertaSancion && <div style={{ position: "fixed", left: 0, right: 0, bottom: 0, zIndex: 40, background: "rgba(247,246,243,.96)", borderTop: "1px solid rgba(11,14,18,.08)", padding: "10px 14px 26px" }}>{alertaSancion}</div>}
      {!D && !h.cerrados && !san && puede && (
        caja
      )}
    </div>
  );
}

/* Buscar un negocio de la ciudad para recomendarlo en el comentario (la hoja «Recomienda un negocio»). */
function BuscaNegocio({ es, onPick }: { es: boolean; onPick: (b: NegocioCm & { metaT: string }) => void }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const [q, setQ] = useState(""), [L, setL] = useState<{ id: string; nombre: string; meta: Bi; foto: string | null; verificado: boolean }[]>([]), [listo, setListo] = useState(false);
  useEffect(() => {
    const t = q.trim();
    if (t.length < 2) { setL([]); setListo(false); return; }
    const x = setTimeout(async () => { const r = await comNegocios(t).catch(() => ({ ok: true as const, items: [] })); setL(r.items); setListo(true); }, 250);
    return () => clearTimeout(x);
  }, [q]);
  return (
    <div data-screen-label="Comentario · buscar negocio" style={{ marginTop: 14 }}>
      <input autoFocus aria-label={E2("Buscar negocio", "Search business")} value={q} onChange={(e) => setQ(e.target.value)} placeholder={E2("Nombre o qué hace: sastre, pan, frenos…", "Name or what they do: tailor, bread, brakes…")}
        style={{ width: "100%", height: 46, boxSizing: "border-box", padding: "0 14px", borderRadius: 14, border: "1.5px solid rgba(11,14,18,.14)", background: "var(--tl-white)", font: "600 14.5px Manrope,sans-serif", outline: "none" }} />
      <div role="listbox" aria-label={E2("Negocios", "Businesses")} style={{ marginTop: 10 }}>
        {L.map((b, i) => (
          <div key={b.id} role="option" aria-selected={false} onClick={() => onPick({ ...b, metaT: es ? b.meta.es : b.meta.en })} {...tec(() => onPick({ ...b, metaT: es ? b.meta.es : b.meta.en }))} style={{ display: "flex", alignItems: "center", gap: 12, padding: "11px 2px", borderTop: i ? "1px solid rgba(11,14,18,.07)" : "none", cursor: "pointer" }}>
            <span style={{ width: 40, height: 40, borderRadius: 11, background: fondo(b.foto, 40), backgroundSize: "cover", backgroundPosition: "center", backgroundColor: "var(--tl-photo-bg)", flex: "none" }} />
            <div style={{ flex: 1, minWidth: 0 }}><div style={{ font: "700 14px/1.3 Manrope,sans-serif" }}>{b.nombre}</div><div style={{ marginTop: 3, font: `600 9.5px/1.4 ${MONO}`, color: "rgba(11,14,18,.6)" }}>{(es ? b.meta.es : b.meta.en).toUpperCase()}</div></div>
          </div>))}
        {listo && !L.length && <div style={{ padding: "10px 2px", font: "500 13px/1.45 Manrope,sans-serif", color: "rgba(11,14,18,.6)" }}>{E2("No lo encontramos en tu ciudad. Si todavía no está, invítalo a publicar gratis.", "Not found in your city. If they are not listed yet, invite them to list for free.")}</div>}
      </div>
    </div>
  );
}
