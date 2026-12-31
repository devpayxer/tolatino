"use client";
/* 5d · Mi cuenta › Avisos de moderación (hueco #3; adm-data msgs0 «Recibimos tu apelación. Te respondemos en 72 h.»): el aviso
   («Ocultamos tu comentario: {motivo}») → «Apelar» (20–500 letras, una vez, 14 días) → «Recibimos tu apelación…» → el resultado
   (otra persona del equipo decide; es final). La lista junta lo oculto y las sanciones vivas, y las apelaciones ya decididas. Los
   bloques salen del marco de Mi cuenta (sección, nota, KV, formulario, acciones, filas). El servidor decide.
   R3 · Revisión automática de las fotos públicas (decisión AJ): una foto que no se publicó (retenida, rechazada u oculta por reportes) sale aquí con
   cuándo y dónde se subió (y «Foto 2 de 5» si iba con otras), su miniatura solo si sigue en revisión (/api/medios/revision/{id}; S-47), su estado, el motivo en el idioma de la persona y
   «Pedir revisión» (pedirRevisionFoto: la misma apelación de siempre, una vez, 20–500 letras). Después dice que una persona la va a mirar. */
import { refrescar } from "@/lib/nativo/senal";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { AvisoMod, MisAvisos } from "@/lib/apelaciones";
import { COSA_D, type CosaD } from "@/lib/derechos-comun";
import { APELABLE, MAX_APELACION, MIN_APELACION } from "@/lib/moderacion-comun";
import { pedirRevisionFoto } from "../../acciones";
import { apelarAccion } from "./acciones";
import { Marco, useCuentaUi, type Bloque, type Yo } from "../Marco";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { HojaForma } from "../limpio/HojaForma";
import { useLimpio, useRotulo } from "../limpio/Interruptor";
import { EstadoLf } from "@tolatino/ui/limpio-formas";

export function Moderacion({ es, yo, uno, buscado, lista, derechos = [] }: { es: boolean; yo: Yo; uno: AvisoMod | null; buscado: boolean; lista: MisAvisos | null; derechos?: { numero: string; cosa: CosaD; n: number; negocio: string | null; at: string }[] }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const u = useRotulo(), limpio = useLimpio(), [apela, setApela] = useState<AvisoMod | null>(null);
  const router = useRouter(), ui = useCuentaUi();
  const [txt, setTxt] = useState(""), [err, setErr] = useState<string | null>(null), [busy, setBusy] = useState(false);
  const dia = (d: string) => new Date(d).toLocaleDateString(es ? "es-US" : "en-US", { day: "numeric", month: "long", timeZone: yo.tz });
  const que = (a: AvisoMod) => (es ? a.que.es : a.que.en);
  const bi = (x: { es: string; en: string }) => (es ? x.es : x.en);
  /* R3 · El estado de una foto de la revisión automática: la etiqueta y su tono en el sistema (EN REVISIÓN es un estado, no un fallo). */
  const estadoFoto = (a: AvisoMod): [string, string] | null => !a.fotoRev ? null : a.fotoRev.estado === "rechazada" ? [E2("NO SE PUBLICÓ", "NOT PUBLISHED"), "danger"]
    : a.fotoRev.estado === "oculta" ? [E2("OCULTA POR REPORTES", "HIDDEN BY REPORTS"), "neutral"] : [E2("EN REVISIÓN", "UNDER REVIEW"), "action"];
  /* S-47 · Qué foto es, sin su imagen: dónde la subió, cuál era de las que iban juntas y qué día. */
  const lugar = (a: AvisoMod) => (a.donde ? bi(a.donde.lugar) : E2("Tu foto", "Your photo"));
  const cual = (a: AvisoMod) => [a.donde && a.donde.de > 1 ? E2(`Foto ${a.donde.n} de ${a.donde.de}`, `Photo ${a.donde.n} of ${a.donde.de}`) : "", a.donde ? E2(`Subida el ${dia(a.donde.subida)}`, `Uploaded on ${dia(a.donde.subida)}`) : ""].filter(Boolean).join(" · ");
  const t = E2("Avisos de moderación", "Moderation notices"), s = E2("LO QUE OCULTAMOS Y TUS APELACIONES", "WHAT WE HID AND YOUR APPEALS");

  if (buscado) {
    if (!uno) return <Marco es={es} code="USR-MODERACION" t={t} s={s} yo={yo} ui={ui} back="/cuenta/moderacion" blocks={[
      { type: "empty", ic: "shield", t: E2("No encontramos este aviso", "We could not find this notice"), s: E2("Puede que ya se vea otra vez o que la sanción ya terminó.", "It may be visible again or the sanction may have ended."), cta: E2("Ver mis avisos", "See my notices"), onCta: () => router.push("/cuenta/moderacion") },
    ]} />;
    const a = uno, ap = a.apelacion, k = APELABLE[a.k];
    const enviar = async () => {
      if (busy) return;
      const x = txt.trim();
      if (x.length < MIN_APELACION) return setErr(E2(`Cuéntanos un poco más: al menos ${MIN_APELACION} letras.`, `Tell us a bit more: at least ${MIN_APELACION} characters.`));
      setBusy(true); setErr(null);
      const r = a.fotoRev ? await pedirRevisionFoto(a.id, x).catch(() => null) : await apelarAccion(a.k, a.id, x).catch(() => null); setBusy(false);
      if (!r || !r.ok) return setErr(r && "msg" in r && r.msg ? (es ? r.msg.es : r.msg.en) : E2("No se pudo. Revisa tu conexión.", "Could not do it. Check your connection."));
      ui.toast(a.fotoRev ? E2("Listo. Una persona va a mirar tu foto. Te respondemos en 72 h.", "Done. A person will look at your photo. We will answer within 72 h.") : E2("Recibimos tu apelación. Te respondemos en 72 h.", "We received your appeal. We will answer within 72 h.")); setTxt(""); refrescar(router);
    };
    const fr = a.fotoRev;
    const notaFoto: Bloque = !fr ? (null as never) : fr.estado === "rechazada"
      ? { type: "note", tone: ap?.estado === "lifted" ? "ok" : "danger", ic: "shield", t: `${que(a)}${fr.motivo ? `: ${bi(fr.motivo)}` : ""}`, s: E2("No se ve en ninguna parte. Nada se borra. Si crees que es un error, pide que la revise una persona.", "It does not show anywhere. Nothing is deleted. If you think it is a mistake, ask a person to review it.") }
      : fr.estado === "oculta"
        ? { type: "note", tone: "warn", ic: "shield", t: que(a), s: E2("Varias personas la reportaron: está oculta mientras se revisa. Si no rompe las reglas, vuelve a verse. También puedes pedir que la revise una persona.", "Several people reported it: it stays hidden while it is reviewed. If it does not break the rules, it shows again. You can also ask a person to review it.") }
        : { type: "note", tone: "info", ic: "clock", t: que(a), s: E2("La revisamos antes de publicarla. Te avisamos en cuanto esté lista. Si la necesitas ya, pide que la revise una persona.", "We review it before it is published. We will let you know as soon as it is ready. If you need it now, ask a person to review it.") };
    const B: (Bloque | null | false)[] = [
      fr ? notaFoto : { type: "note", tone: ap?.estado === "lifted" || a.fin === "volvio" || a.fin === "levantada" ? "ok" : a.fin ? "info" : "danger", ic: a.k === "sanction" ? "warning" : "shield", t: `${que(a)}${a.motivo && !a.auto ? `: ${bi(a.motivo)}` : ""}`,
        s: a.fin === "levantada" ? `${E2("Levantamos esta sanción: ya no tiene efecto.", "We lifted this sanction: it no longer applies.")}${a.porque && !ap ? ` ${E2("Motivo", "Reason")}: ${bi(a.porque)}` : ""}`
          : a.fin === "terminada" ? E2("Esta sanción ya terminó: ya no tiene efecto.", "This sanction has ended: it no longer applies.")
          : a.fin === "volvio" ? (a.k === "evt_org" ? E2("Ya puedes publicar eventos otra vez.", "You can publish events again.") : E2("Ya se ve otra vez.", "It is visible again."))
          : a.auto ? E2("Varios vecinos lo reportaron. Queda oculto mientras una persona de To'Latino lo revisa; si no rompe las reglas, vuelve a verse.", "Several neighbors reported it. It stays hidden while a person from To'Latino reviews it; if it does not break the rules, it shows again.")
          : a.k === "sanction" && a.efecto ? (es ? a.efecto.es : a.efecto.en) : E2("Solo tú lo ves. Nada se borra.", "Only you can see it. Nothing is deleted.") },
      { type: "kv", rows: ([
        a.k !== "sanction" && a.texto ? { k: a.k === "media" ? E2("PUBLICACIÓN", "POST") : E2(`TU ${u(k.es)}`, `YOUR ${u(k.en)}`), v: a.texto } : null,
        { k: E2("CUÁNDO", "WHEN"), v: dia(a.at) },
        a.hasta && a.fin !== "levantada" ? { k: a.fin ? E2("TERMINÓ", "ENDED") : E2("TERMINA", "ENDS"), v: dia(a.hasta) } : null,
        !ap && !a.fin && !a.derechos ? { k: E2("PUEDES APELAR HASTA", "YOU CAN APPEAL UNTIL"), v: dia(a.vence) } : null,
        a.href ? { k: E2("DÓNDE", "WHERE"), v: E2("Ver dónde estaba", "See where it was"), l: E2("Abrir", "Open"), on: () => router.push(a.href!) } : null,
      ] as ({ k: string; v: string; l?: string; on?: () => void } | null)[]).filter((x): x is { k: string; v: string; l?: string; on?: () => void } => !!x) },
    ];
    if (fr && fr.estado !== "rechazada") B.push({ type: "rows", rows: [{ key: "foto", t: lugar(a), s: E2("SOLO TÚ LA VES", "ONLY YOU SEE IT"), x: cual(a), ph: a.foto, phIc: true, tag: estadoFoto(a) }] });
    else if (a.k === "media") B.push({ type: "rows", rows: [{ key: "foto", t: lugar(a), s: fr || a.fin ? undefined : E2("LA FOTO QUE QUITAMOS", "THE PHOTO WE REMOVED"), x: cual(a), ic: "image", tag: estadoFoto(a) }] });
    if (ap) {
      B.push({ type: "sec", t: fr ? E2(`Tu pedido de revisión · ${ap.numero}`, `Your review request · ${ap.numero}`) : E2(`Tu apelación · ${ap.numero}`, `Your appeal · ${ap.numero}`) });
      B.push(ap.estado === "open"
        ? fr ? { type: "note", tone: "info", ic: "clock", t: E2("Una persona de To'Latino va a mirar tu foto.", "A person from To'Latino will look at your photo."), s: E2("Te respondemos en 72 h y te avisamos con su decisión. La revisa otra persona del equipo, no quien la decidió.", "We answer within 72 h and let you know what they decide. Another person on the team reviews it, not the one who decided.") }
          : { type: "note", tone: "info", ic: "clock", t: E2("Recibimos tu apelación. Te respondemos en 72 h.", "We received your appeal. We will answer within 72 h."), s: E2("La revisa otra persona del equipo, no quien lo decidió.", "Another person on the team reviews it, not the one who decided.") }
        : ap.estado === "lifted"
          ? { type: "note", tone: "ok", ic: "check", t: fr ? E2("Tenías razón: tu foto se publicó.", "You were right: your photo was published.") : E2("Tenías razón: lo devolvimos.", "You were right: we restored it."), s: ap.decision ? bi(ap.decision) : "" }
          : { type: "note", tone: "warn", ic: "shield", t: E2("Se mantiene la decisión. Esta revisión es final.", "The decision stands. This review is final."), s: ap.decision ? bi(ap.decision) : "" });
      B.push({ type: "kv", rows: [{ k: E2("LO QUE ESCRIBISTE", "WHAT YOU WROTE"), v: ap.texto }, { k: E2("ENVIADA", "SENT"), v: dia(ap.at) }, ...(ap.decidida ? [{ k: E2("DECIDIDA", "DECIDED"), v: dia(ap.decidida) }] : [])] });
    } else if (a.derechos) { // 24 dic · Lo oculta un aviso de derechos de autor: no se apela, se contesta desde ese aviso.
      B.push({ type: "note", tone: "info", ic: "shield", t: E2(`Lo oculta el aviso de derechos de autor ${a.derechos}`, `Copyright notice ${a.derechos} keeps it hidden`), s: E2("No se apela: si es un error, contesta el aviso.", "It can’t be appealed: if it is a mistake, answer the notice."), a: E2("Contestar", "Answer"), onA: () => router.push(`/cuenta/derechos/${a.derechos}`) });
    } else if (a.puedeApelar) {
      B.push(fr ? { type: "sec", t: E2("Pedir revisión", "Ask for a review"), s: E2("Cuéntanos qué se ve en la foto y por qué está bien. Una persona del equipo la mira y te respondemos en 72 h. Se pide una sola vez.", "Tell us what the photo shows and why it is fine. A person on the team looks at it and we answer within 72 h. You can ask once.") }
        : { type: "sec", t: E2("Apelar", "Appeal"), s: E2("Cuéntanos por qué crees que es un error. Otra persona del equipo, no quien lo decidió, lo revisa en 72 h. Se apela una sola vez.", "Tell us why you think it is a mistake. Another person on the team, not the one who decided, reviews it within 72 h. You can appeal once.") });
      B.push({ type: "form", fields: [{ k: fr ? E2("POR QUÉ ESTÁ BIEN", "WHY IT IS FINE") : E2("POR QUÉ ES UN ERROR", "WHY IT IS A MISTAKE"), v: txt, onV: (v) => { setTxt(v.slice(0, MAX_APELACION)); if (err) setErr(null); }, ta: true, max: MAX_APELACION,
        ph: fr ? E2("Por ejemplo: es la foto del mostrador de mi negocio.", "For example: it is the photo of my business counter.") : E2("Por ejemplo: era un aviso del barrio, no una venta.", "For example: it was a neighborhood notice, not a sale."), err: err ?? undefined, h: `${txt.trim().length}/${MAX_APELACION} · ${E2(`mínimo ${MIN_APELACION}`, `at least ${MIN_APELACION}`)}` }] });
      B.push({ type: "acts", btns: [[busy ? E2("Enviando…", "Sending…") : fr ? E2("Pedir revisión", "Ask for a review") : E2("Enviar apelación", "Send appeal"), "primary", "check", () => void enviar(), busy || txt.trim().length < MIN_APELACION]], cols: "minmax(0,260px)" });
    } else if (!a.fin) B.push({ type: "note", tone: "info", ic: "clock", s: E2("Ya pasaron los días para apelar.", "The time to appeal has passed.") });
    return <Marco es={es} code="USR-MODERACION" t={que(a)} s={s} yo={yo} ui={ui} back="/cuenta/moderacion" blocks={B} />;
  }

  const L = lista ?? { items: [], decididas: [] };
  const B: (Bloque | null | false)[] = [];
  if (!L.items.length && !L.decididas.length && !derechos.length) B.push({ type: "empty", ic: "shield", t: E2("Nada por aquí", "Nothing here"), s: E2("Si To'Latino oculta algo tuyo o te sanciona, lo ves aquí con el motivo y puedes apelar.", "If To'Latino hides something of yours or sanctions you, you see it here with the reason and can appeal.") });
  const fotos = L.items.filter((a) => a.fotoRev), otros = L.items.filter((a) => !a.fotoRev);
  if (derechos.length) {
    B.push({ type: "sec", t: E2("Avisos de derechos de autor", "Copyright notices"), s: E2("Alguien dice que usa una obra suya. Toca uno para verlo y contestar.", "Someone says it uses a work of theirs. Tap one to see it and answer.") });
    B.push({ type: "rows", rows: derechos.map((d) => ({ key: d.numero, ic: "shield", t: `${bi(COSA_D[d.cosa])}${d.n > 1 ? E2(` y ${d.n - 1} más`, ` and ${d.n - 1} more`) : ""}${d.negocio ? ` · ${d.negocio}` : ""}`, s: `${d.numero} · ${dia(d.at)}`, chev: true, on: () => router.push(`/cuenta/derechos/${d.numero}`) })) });
  }
  if (fotos.length && !limpio) {
    B.push({ type: "sec", t: E2("Tus fotos sin publicar", "Your unpublished photos"), s: E2("Toca una para ver por qué y pedir que la revise una persona.", "Tap one to see why and ask a person to review it.") });
    B.push({ type: "rows", rows: fotos.map((a) => ({ key: `${a.k}${a.id}`, ...(a.fotoRev?.estado === "rechazada" ? { ic: "image" } : { ph: a.foto, phIc: true }), t: que(a), s: a.fotoRev?.motivo ? u(bi(a.fotoRev.motivo)) : u(dia(a.at)),
      tag: a.apelacion ? (a.apelacion.estado === "open" ? [E2("UNA PERSONA LA VA A MIRAR", "A PERSON WILL LOOK"), "action"] : a.apelacion.estado === "lifted" ? [E2("PUBLICADA", "PUBLISHED"), "signal"] : [E2("SE MANTIENE", "STANDS"), "neutral"]) : estadoFoto(a),
      x: [`${[lugar(a), cual(a)].filter(Boolean).join(" · ")}.`, a.puedeApelar && !a.apelacion ? E2(`Puedes pedir revisión hasta el ${dia(a.vence)}.`, `You can ask for a review until ${dia(a.vence)}.`) : ""].filter(Boolean).join(" "),
      chev: true, on: () => router.push(`/cuenta/moderacion?k=${a.k}&id=${encodeURIComponent(a.id)}`) })) });
  }
  if (otros.length && !limpio) {
    B.push({ type: "sec", t: E2("Lo que ocultamos o sancionamos", "What we hid or sanctioned"), s: E2("Toca uno para ver el motivo y apelar.", "Tap one to see the reason and appeal.") });
    B.push({ type: "rows", rows: otros.map((a) => ({ key: `${a.k}${a.id}`, ic: a.k === "sanction" ? "warning" : "shield", t: que(a), s: a.motivo ? bi(a.motivo) : "",
      tag: a.apelacion ? (a.apelacion.estado === "open" ? [E2("APELACIÓN EN REVISIÓN", "APPEAL UNDER REVIEW"), "action"] : a.apelacion.estado === "lifted" ? [E2("LEVANTADA", "LIFTED"), "signal"] : [E2("SE MANTIENE", "STANDS"), "neutral"])
        : a.puedeApelar ? [E2(`APELA HASTA EL ${u(dia(a.vence))}`, `APPEAL BY ${u(dia(a.vence))}`), "danger"] : null,
      chev: true, on: () => router.push(`/cuenta/moderacion?k=${a.k}&id=${encodeURIComponent(a.id)}`) })) });
  }
  if (L.decididas.length) {
    B.push({ type: "sec", t: E2("Apelaciones decididas", "Decided appeals") });
    B.push({ type: "rows", rows: L.decididas.map((d) => ({ key: d.numero, ic: d.estado === "lifted" ? "check" : "shield", t: `${d.numero} · ${es ? APELABLE[d.k].es : APELABLE[d.k].en}`, s: bi(d.decision),
      tag: d.estado === "lifted" ? [E2("LEVANTADA", "LIFTED"), "signal"] : [E2("SE MANTIENE", "STANDS"), "neutral"], x: dia(d.decidida),
      chev: true, on: () => router.push(`/cuenta/moderacion?k=${d.k}&id=${encodeURIComponent(d.id)}`) })) });
  }
  if (limpio) {
    /* 31 dic (MJ) · El dibujo: cada aviso en su caja con el motivo y hasta cuándo se apela; apelar, en su hoja (la misma acción y los mismos límites de la página del aviso). */
    const mandar = async () => {
      if (!apela || busy) return;
      const x = txt.trim(); if (x.length < MIN_APELACION) return setErr(E2(`Cuéntanos un poco más: al menos ${MIN_APELACION} letras.`, `Tell us a bit more: at least ${MIN_APELACION} characters.`));
      setBusy(true); setErr(null);
      const r = apela.fotoRev ? await pedirRevisionFoto(apela.id, x).catch(() => null) : await apelarAccion(apela.k, apela.id, x).catch(() => null); setBusy(false);
      if (!r || !r.ok) return setErr(r && "msg" in r && r.msg ? (es ? r.msg.es : r.msg.en) : E2("No se pudo. Revisa tu conexión.", "Could not do it. Check your connection."));
      setApela(null); setTxt(""); ui.toast(E2("Recibimos tu apelación", "We received your appeal")); refrescar(router);
    };
    const caja = (a: AvisoMod): Bloque => { const ap = a.apelacion, ef = estadoFoto(a), abre = () => router.push(`/cuenta/moderacion?k=${a.k}&id=${encodeURIComponent(a.id)}`), puede = a.puedeApelar && !ap && !a.derechos;
      const pil: [string, "vi" | "av" | "ok" | ""] = ap ? (ap.estado === "open" ? [E2("La revisa otra persona", "Another person is reviewing it"), "vi"] : ap.estado === "lifted" ? [E2("Levantada", "Lifted"), "ok"] : [E2("Se mantiene", "Stands"), ""])
        : a.fotoRev ? [ef![0].charAt(0) + ef![0].slice(1).toLowerCase(), a.fotoRev.estado === "retenida" ? "vi" : "av"] : a.k === "sanction" ? [que(a), "av"] : a.auto ? [E2("Oculta por reportes", "Hidden by reports"), "av"] : [E2("Oculta", "Hidden"), "av"];
      const tit = a.k === "sanction" ? E2(`Aviso del ${dia(a.at)}`, `Notice from ${dia(a.at)}`) : a.donde ? [lugar(a), cual(a)].filter(Boolean).join(", ").replace(/ · /g, ", ") : E2(`Tu ${APELABLE[a.k].es} del ${dia(a.at)}`, `Your ${APELABLE[a.k].en} from ${dia(a.at)}`);
      const mot = a.fotoRev?.motivo ?? a.motivo, kv = [mot && [E2("Motivo", "Reason"), bi(mot)], a.hasta && [E2("Termina", "Ends"), dia(a.hasta)], puede && [E2("Puedes apelar hasta", "You can appeal until"), dia(a.vence)]].filter((x): x is string[] => !!x);
      return { type: "pieza", el: <article className="lf-caja cl-mod"><EstadoLf tono={pil[1]}>{pil[0]}</EstadoLf><h3>{tit}</h3>{a.k === "sanction" ? (a.efecto ? <p>{bi(a.efecto)}</p> : null) : a.texto ? <p>«{a.texto}»</p> : null}
        {kv.map(([k, v]) => <div key={k} className="cl-kv"><span>{k}</span><b>{v}</b></div>)}
        {ap?.estado === "open" ? <p className="cl-gris">{E2("Te contestamos en 72 horas.", "We answer within 72 hours.")}</p> : null}
        {puede ? <button type="button" className="lc-gde" onClick={() => { setTxt(""); setErr(null); setApela(a); }}>{E2("Apelar", "Appeal")}</button> : <button type="button" className="lc-b2" onClick={abre}>{E2("Ver", "View")}</button>}</article> }; };
    return (<>
      <Marco es={es} code="USR-MODERACION" t={t} s="" yo={yo} ui={ui} back="/cuenta/ajustes" blocks={[{ type: "note", s: E2("Lo que ocultamos de lo tuyo y tus apelaciones. Solo tú lo ves.", "What we hid of yours and your appeals. Only you can see it.") }, ...L.items.map(caja), ...B]} />
      {apela ? <HojaForma es={es} t={E2("Apelar", "Appeal")} cerrar={() => setApela(null)} bloques={[{ type: "note", s: E2("La revisa otra persona, no quien lo decidió. Se apela una sola vez.", "Another person reviews it, not the one who decided. You can appeal once.") },
        { type: "form", fields: [{ k: E2("¿Por qué crees que es un error?", "Why do you think it is a mistake?"), v: txt, ta: true, max: MAX_APELACION, ph: E2("Cuéntanos", "Tell us"), err: err ?? undefined, h: E2(`Al menos ${MIN_APELACION} letras.`, `At least ${MIN_APELACION} characters.`), onV: (v) => { setTxt(v.slice(0, MAX_APELACION)); if (err) setErr(null); } }] },
        { type: "acts", btns: [[busy ? E2("Enviando…", "Sending…") : E2("Enviar", "Send"), "primary", "", () => void mandar(), busy || txt.trim().length < MIN_APELACION]] }]} /> : null}
    </>);
  }
  return <Marco es={es} code="USR-MODERACION" t={t} s={s} yo={yo} ui={ui} back="/cuenta" blocks={B} />;
}
