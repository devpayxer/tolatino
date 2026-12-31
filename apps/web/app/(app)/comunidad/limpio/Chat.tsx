"use client";
/* 30 dic (MF) · La conversación con un vecino en la app nueva. Enviar, la foto, lo en vivo, la traducción y el menú son los de ../mensajes/[id]/Chat.tsx. */
import "@tolatino/ui/limpio-vecino.css";
import { fotoFondo } from "@tolatino/ui";
import { Ic } from "@tolatino/ui/limpio-cliente";
import { Vacio } from "@tolatino/ui/limpio-mas";
import { useRouter } from "next/navigation";
import { LineaTr } from "../../Traducir";
import { MAX_MENSAJE } from "@/lib/comunidad-filtro";
import { rango } from "@/lib/comunidad-comun";
import { dosIdiomas } from "@/lib/dos-idiomas";
import type { CtxChat } from "../mensajes/[id]/Chat";
import { Cara, haceL, Marco } from "./Marco";

const primero = (n: string) => n.split(/\s+/)[0] ?? n;

export function ChatVista(p: CtxChat) {
  const { es, yo, ui } = p, E2 = (a: string, b: string) => dosIdiomas(es, a, b), router = useRouter();
  if (!p.c) return (
    <Marco es={es} yo={yo} ui={ui} code="APP-COM-CHAT" titulo={E2("Mensajes", "Messages")} back="/comunidad/mensajes" aside={false}>
      <div data-screen-label="APP-COM-CHAT · no está"><Vacio t={E2("No encontramos esta conversación", "We could not find this conversation")} d={E2("Puede que esta persona ya no esté en la Comunidad.", "This person may no longer be in the Community.")} b={E2("Volver a Mensajes", "Back to Messages")} al={() => router.push("/comunidad/mensajes")} /></div>
    </Marco>);
  const { c, ahora, msjs, mas, t, setT, err, setErr, busy, tr, fin, file, foto, setFoto, subiendo, subir, enviar, anteriores, menu } = p;
  const o = c.otro, rk = rango(o.rango), listo = !!t.trim() || !!foto;
  const meta = [es ? rk.es : rk.en, o.zona ? (es ? o.zona.es : o.zona.en) : null, o.meSigue ? E2("te sigue", "follows you") : null].filter(Boolean).join(", ");
  return (
    <Marco es={es} yo={yo} ui={ui} code="APP-COM-CHAT" titulo={o.nombre} back="/comunidad/mensajes" aside={false} barra={c.puede}
      der={<button type="button" className="lc-red" aria-label={E2("Opciones", "Options")} onClick={menu}><Ic n="pts" /></button>}>
      <div data-screen-label="APP-COM-CHAT · conversación" className="lc-cht">
        <button type="button" role="link" className="lc-gris lc-chh lc-chq" onClick={() => router.push(`/comunidad/v/${o.id}`)}><Cara foto={o.foto} ini={o.ini} s={34} />{meta}</button>
        {mas ? <button type="button" className="lc-lnk lc-chh" disabled={busy} onClick={() => void anteriores()}>{E2("Ver anteriores", "See earlier")}</button> : null}
        {msjs.map((m) => {
          const x = m.oculto ? { body: m.t, translate: undefined } : tr("dm_message", m.id, m.lang, m.t, m.mio);
          const quitada = m.fotoEst === "quitada" && !m.t, suave = m.oculto || quitada;
          const fotoL = m.foto || !m.fotoEst || m.fotoEst === "quitada" || m.oculto ? null : m.fotoEst === "revision" ? E2("Foto en revisión", "Photo under review") : E2("Foto", "Photo");
          return (
            <div key={m.id} data-screen-label="Chat · mensaje" data-msg-foto={m.foto || fotoL ? (m.foto ? "si" : "espera") : undefined} className={`lc-msj${m.mio ? " lc-mio" : ""}`}>
              <div className={`lc-glo${m.mio && !suave ? " lc-mio" : ""}${suave ? " lc-sua" : ""}`}>
                {!m.oculto && m.foto ? <a href={m.foto} target="_blank" rel="noopener noreferrer" aria-label={E2("Foto", "Photo")} className="lc-gfo" style={{ background: `${fotoFondo(m.foto, 200)} center/cover` }} />
                  : fotoL ? <span role="img" aria-label={fotoL} className="lc-gfo lc-gfe"><Ic n="img" />{fotoL}</span> : null}
                {m.oculto ? <p>{E2("Mensaje oculto por To'Latino", "Message hidden by To'Latino")}</p> : quitada ? <p>{E2("Foto quitada por To’Latino.", "Photo removed by To’Latino.")}</p> : x.body ? <p>{x.body}</p> : null}
                <small>{m.fotoEst === "revision" && m.mio ? E2("En revisión, ", "Under review, ") : ""}{haceL(m.at, es, ahora)}</small>
              </div>
              {x.translate ? <LineaTr t={x.translate} mt={0} /> : null}
            </div>);
        })}
        {!msjs.length && c.puede ? <p className="lc-gris lc-chh">{E2(`Escríbele a ${primero(o.nombre)}. Texto o una foto, sin teléfonos ni datos.`, `Write to ${primero(o.nombre)}. Text or a photo, no phone numbers or personal details.`)}</p> : null}
        {!c.puede && c.motivo ? <p className="lc-gris lc-chh" role="note">{es ? c.motivo.es : c.motivo.en}</p> : null}
        <div ref={fin} />
      </div>
      {c.puede ? (
        <form className="lc-barra lc-chb" data-screen-label="Chat · escribir" onSubmit={(e) => { e.preventDefault(); void enviar(); }}>
          {err ? <p className="lc-err" role="alert">{err}</p> : null}
          {foto ? <div className="lc-adj" data-chat-adjunto=""><span style={{ background: `${fotoFondo(foto.url, 60)} center/cover` }} /><button type="button" className="lc-lnk" onClick={() => setFoto(null)}>{E2("Quitar foto", "Remove photo")}</button>{foto.revision ? <small className="lc-gris">{E2("To’Latino la revisa antes de que se vea.", "To’Latino reviews it before it shows.")}</small> : null}</div> : null}
          <input ref={file} type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) void subir(f); e.target.value = ""; }} />
          <div className="lc-fcom">
            <button type="button" className="lc-red lc-gr" aria-label={E2("Agregar una foto", "Add a photo")} onClick={() => { if (!subiendo) file.current?.click(); }}><Ic n="img" s={21} /></button>
            <input value={t} onChange={(e) => { setT(e.target.value.slice(0, MAX_MENSAJE)); if (err) setErr(null); }} aria-label={E2("Tu mensaje", "Your message")} placeholder={subiendo ? E2("Subiendo la foto…", "Uploading the photo…") : E2("Escribe un mensaje…", "Write a message…")} />
            <button type="submit" className="lc-red lc-ngr" aria-label={E2("Enviar", "Send")} disabled={!listo || busy || subiendo}><Ic n="env" s={21} /></button>
          </div>
        </form>) : null}
    </Marco>);
}
