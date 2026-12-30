"use client";
/* 30 dic (MF) · Publicar y editar en la app nueva. Lo escrito, las fotos, las reglas de cada tipo, el filtro y el envío son los de ../nuevo/Nuevo.tsx: aquí solo se pinta. */
import "@tolatino/ui/limpio-hilo.css";
import { Foto } from "@tolatino/ui";
import { Ic, Verificado, type TrazoLc } from "@tolatino/ui/limpio-cliente";
import { Pildora, Vacio } from "@tolatino/ui/limpio-mas";
import { useRouter } from "next/navigation";
import { verAviso } from "@/lib/ver-aviso";
import { useAhora } from "@/lib/ahora";
import { EMERGENCIA911, LINEA911, MAX_FOTOS, MAX_OPCION, MAX_TEXTO, MIN_TEXTO, RANGO_ENCUESTA, TEMAS, type Tipo } from "@/lib/comunidad-filtro";
import { rango, TIPO, type Pub } from "@/lib/comunidad-comun";
import { dosIdiomas } from "@/lib/dos-idiomas";
import type { CtxNuevo } from "../nuevo/Nuevo";
import { BuscaNegocio, CaraNegocio } from "./BuscaNegocio";
import { abrirReglas, Marco, metaDe, Reglas } from "./Marco";
import { Publicacion } from "./Publicacion";

const TIPOS: [Tipo, TrazoLc][] = [["pregunta", "ayu"], ["recomendacion", "estr"], ["encuesta", "ok"], ["publicacion", "nov"]];
const nada = () => {};

export function NuevoVista(x: CtxNuevo) {
  const { es, yo, ciudad, editar, ed, ui, kind, body, biz, opts, fotos, err, local, bloqueada, busy, dib = {} } = x, E2 = (a: string, b: string) => dosIdiomas(es, a, b), router = useRouter(), ahora = useAhora();
  const titulo = editar ? E2("Editar publicación", "Edit post") : E2("Nueva publicación", "New post"), si = <em className="lc-ln">{E2("si quieres", "if you want")}</em>;
  if (editar && (!ed || !ed.a_tiempo)) return (
    <Marco es={es} yo={yo} ui={ui} code="APP-COM-NUEVO" titulo={titulo} back={`/comunidad/p/${editar.id}`}>
      <div role="alert"><Vacio icono={dib.gente} data-screen-label="Publicar · ya no se edita" t={ed ? E2("Ya no se puede editar", "It can no longer be edited") : E2("Esta publicación ya no está", "This post is no longer here")}
        d={ed ? E2("Ya pasó el tiempo para editarla. Puedes borrarla y publicar otra.", "The time to edit it has passed. You can delete it and post again.") : E2("La borraste o ya no es tuya.", "You deleted it or it is not yours.")} b={E2("Volver", "Back")} al={() => router.push(ed ? `/comunidad/p/${editar.id}` : "/comunidad")} /></div>
    </Marco>);
  /* [lo que se lee, el ejemplo, el nombre del campo para quien no ve la pantalla] */
  const TX: Record<Tipo, [string, string, string]> = {
    pregunta: [E2("¿Qué quieres saber?", "What do you want to know?"), E2("¿Quién arregla lavadoras en el North End?", "Who fixes washers in the North End?"), E2("Tu pregunta", "Your question")],
    recomendacion: [E2("¿Por qué lo recomiendas?", "Why do you recommend them?"), E2("Qué te hicieron, cuánto pagaste y cómo te trataron.", "What they did, what you paid and how they treated you."), ""],
    encuesta: [E2("¿Qué quieres preguntar?", "What do you want to ask?"), E2("¿A qué hora debería abrir el mercado del sábado?", "What time should the Saturday market open?"), E2("La pregunta de la encuesta", "Poll question")],
    publicacion: [E2("¿Qué quieres contar?", "What do you want to share?"), E2("Un aviso, algo que viste, una foto del barrio.", "A notice, something you saw, a neighborhood photo."), ""],
  };
  const [lab, ej, nom] = TX[kind], n = body.trim().length, san = yo.sancion ?? null, enc = kind === "encuesta", rec = kind === "recomendacion";
  /* Lo que falta para poder publicar se ve en el botón; lo que el filtro no deja, se dice al tocarlo. */
  const falta = n < MIN_TEXTO || (!ed && rec && (!biz || !x.noEsMio)) || (!ed && enc && opts.filter((o) => o.trim()).length < 2), empezo = n > 0 || (rec && !!biz) || opts.some((o) => o.trim());
  const busca = () => ui.setHoja({ title: E2("Recomienda un negocio", "Recommend a business"), extra: <BuscaNegocio es={es} onPick={(b) => { x.setBiz(b); x.setPara(null); x.setNoEsMio(false); x.setErr(null); ui.setHoja(null); }} /> });
  const muestra: Pub = { id: "muestra", kind, topic: x.topic || null, body: body.trim() || ej, lang: es ? "es" : "en", at: new Date(ahora).toISOString(), editada: false, mia: true, editarHasta: null, fijada: false, salud: kind === "pregunta" && x.topic === "salud", resuelta: false, cerrados: false, estado: "visible", motivo: null,
    autor: { id: null, nombre: yo.nombre, ini: yo.ini, foto: yo.foto, rango: yo.rango, oficial: false }, lugar: { es: yo.ciudad, en: yo.ciudad }, invitado: !!yo.invitado, mi: null, ciudad: "", negocio: rec && biz ? { ...biz, para: x.para ? [x.para] : [] } : null, fotos: enc ? [] : fotos.map((f) => f.url), revision: 0, fuente: null,
    encuesta: enc ? { opts: opts.map((o, i) => ({ l: o.trim() || E2(`Opción ${i + 1}`, `Option ${i + 1}`), n: 0, pc: 0 })), mio: null, total: 0, cierra: new Date(ahora + x.dias * 86_400_000).toISOString(), cerrada: false, ver: false, aparato: false } : null, up: 0, dn: 0, score: 0, miVoto: 0, guardada: false, comentarios: 0 };
  const lado = <><div className="lc-caja" data-screen-label="Publicar · vista previa"><h2>{E2("Así se ve", "How it looks")}</h2><div className="lc-mues" inert><Publicacion p={muestra} es={es} full onMenu={nada} onSave={nada} onShare={nada} onBiz={nada} /></div></div>
    <div className="lc-caja" data-screen-label="Publicación · reglas"><h2>{E2("Reglas del barrio", "Neighborhood rules")}</h2><Reglas es={es} ciudad={yo.ciudad} /></div></>;
  return (
    <Marco es={es} yo={yo} ui={ui} code="APP-COM-NUEVO" titulo={titulo} back={ed ? `/comunidad/p/${ed.id}` : "/comunidad"} aside={lado} barra={!bloqueada}>
      <div data-screen-label="APP-COM-NUEVO · publicar">
        {san ? <div className="lc-peli lc-pav" role="alert"><p><Ic n="ale" s={20} /><span>{es ? san.es : san.en}</span></p><div><a className="lc-b1" href="/cuenta/moderacion">{E2("Ver y apelar", "View and appeal")}</a></div></div> : null}
        {x.abierta ? null : <div className="lc-ofer lc-yap" role="note"><Ic n="cand" s={20} /><p>{E2("La Comunidad de esta ciudad abre cuando abra la ciudad.", "This city's Community opens when the city opens.")}</p></div>}
        {ed ? <p><Pildora>{es ? TIPO[kind].es : TIPO[kind].en}</Pildora></p> : <div className="lc-tips" role="radiogroup" aria-label={E2("Qué quieres publicar", "What you want to post")}>{TIPOS.map(([k, ic]) => <button key={k} type="button" role="radio" aria-checked={k === kind} className={k === kind ? "lc-si" : undefined} onClick={() => { x.setKind(k); x.setErr(null); }}><Ic n={ic} s={22} />{k === "encuesta" && yo.rango < RANGO_ENCUESTA ? <span className="lc-tcan"><Ic n="cand" s={17} /></span> : null}<b>{es ? TIPO[k].es : TIPO[k].en}</b><small>{es ? TIPO[k].s.es : TIPO[k].s.en}</small></button>)}</div>}
        {bloqueada ? <div className="lc-caja lc-blo" data-screen-label="Publicar · encuesta bloqueada"><span className="lc-cir"><Ic n="cand" /></span><div><b>{E2("Las encuestas se abren en Cabo", "Polls open at Corporal")}</b><p className="lc-gris">{E2(`Llegas a Cabo con 5 comentarios que reciban votos a favor. Hoy eres ${rango(yo.rango).es}.`, `You reach Corporal with 5 comments that get upvotes. Today you are ${rango(yo.rango).en}.`)}</p></div></div> : <>
          {rec ? <><h3>{E2("El negocio", "The business")}</h3>
            {biz ? <div className="lc-fcon lc-neb"><CaraNegocio foto={biz.foto} /><span><span className="lc-tn2"><b>{biz.nombre}</b>{biz.verificado ? <Verificado l={E2("Verificado", "Verified")} /> : null}</span>{(es ? biz.meta.es : biz.meta.en) ? <small>{metaDe(es ? biz.meta.es : biz.meta.en)}</small> : null}</span>{ed ? null : <button type="button" className="lc-b2" onClick={busca}>{E2("Cambiar", "Change")}</button>}</div>
              : <button type="button" className="lc-fcon lc-neb" onClick={busca}><span className="lc-cir"><Ic n="lupa" /></span><span><b>{E2("Busca el negocio que recomiendas", "Find the business you recommend")}</b><small>{E2("Nombre o qué hace", "Name or what they do")}</small></span><Ic n="sig" s={20} /></button>}</> : null}
          <label className="lc-campo"><span className="lc-ctt"><b>{lab}</b>{n ? <small>{n < MIN_TEXTO ? `${n}/${MIN_TEXTO}+` : `${n}/${MAX_TEXTO}`}</small> : null}</span>
            <textarea id="com-texto" className="lc-tex" rows={5} maxLength={MAX_TEXTO} value={body} onChange={(e) => { x.setBody(e.target.value.slice(0, MAX_TEXTO)); x.setErr(null); }} placeholder={ej} aria-label={nom ? `${nom}: ${lab}` : lab} aria-invalid={!!err || undefined} /></label>
          {err ? <p className="lc-err" role="alert" ref={verAviso}>{es ? err.es : err.en}</p> : null}
          {x.emergencia ? <p className="lc-nor lc-sal9 lc-avr" role="note"><Ic n="ale" s={18} />{es ? EMERGENCIA911.es : EMERGENCIA911.en}</p> : null}
          {rec && biz && biz.subs.length ? <><h3>{E2("¿Para qué lo recomiendas?", "What for?")}</h3><div className="lc-opps">{biz.subs.map((s) => { const l = es ? s.es : s.en || s.es, on = x.para === l; return <button key={l} type="button" className={`lc-opp${on ? " lc-si" : ""}`} aria-pressed={on} onClick={() => x.setPara(on ? null : l)}>{l}</button>; })}</div></> : null}
          {rec && x.biz && !ed ? <label className="lc-opc lc-gdo lc-nom" data-screen-label="Publicar · no es mi negocio"><input type="checkbox" checked={x.noEsMio} onChange={() => x.setNoEsMio(!x.noEsMio)} /><span><b>{E2("No es mi negocio y no trabajo ahí", "It is not my business and I don't work there")}</b><small>{E2("Si es tuyo, publícalo en sus Novedades.", "If it is yours, post it in its Updates.")}</small></span></label> : null}
          {kind === "pregunta" ? <><h3>{E2("Tema", "Topic")} {si}</h3><div className="lc-opps">{TEMAS(es).map(([id, l]) => <button key={id} type="button" className={`lc-opp${x.topic === id ? " lc-si" : ""}`} aria-pressed={x.topic === id} onClick={() => x.setTopic(x.topic === id ? "" : id)}>{l}</button>)}</div>
            {x.topic === "salud" ? <p className="lc-nor lc-sal9" role="note"><Ic n="ale" s={18} /><span>{E2("Sale con este aviso: ", "It shows this notice: ")}{es ? LINEA911.es : LINEA911.en}</span></p> : null}</> : null}
          {enc ? <><h3>{E2("Opciones", "Options")}</h3>{opts.map((o, i) => <div className="lc-fila2" key={i}><label className="lc-campo"><input value={o} maxLength={MAX_OPCION} disabled={!!ed} onChange={(e) => { x.setOpts(opts.map((y, j) => (j === i ? e.target.value.slice(0, MAX_OPCION) : y))); x.setErr(null); }} placeholder={E2(`Opción ${i + 1}`, `Option ${i + 1}`)} aria-label={E2(`Opción ${i + 1}`, `Option ${i + 1}`)} /></label>{opts.length > 2 && !ed ? <button type="button" className="lc-red" aria-label={E2("Quitar opción", "Remove option")} onClick={() => x.setOpts(opts.filter((_, j) => j !== i))}><Ic n="x" s={18} /></button> : null}</div>)}
            {opts.length < 4 && !ed ? <button type="button" className="lc-lnk" onClick={() => x.setOpts([...opts, ""])}><Ic n="mas" s={18} />{E2("Agregar opción", "Add option")}</button> : null}
            {ed ? null : <><h3>{E2("Cuánto dura", "How long it runs")}</h3><div className="lc-opps">{x.diasEnc.map((d) => <button key={d} type="button" className={`lc-opp${x.dias === d ? " lc-si" : ""}`} aria-pressed={x.dias === d} onClick={() => x.setDias(d)}>{d === 1 ? E2("1 día", "1 day") : E2(`${d} días`, `${d} days`)}</button>)}</div></>}</>
            : <><h3>{E2("Fotos", "Photos")} {si}</h3><div className="lc-fts">{fotos.map((f, i) => <span key={f.id}><Foto src={f.url} alt="" ancho={88} /><button type="button" aria-label={E2(`Quitar foto ${i + 1}`, `Remove photo ${i + 1}`)} onClick={() => x.setFotos(fotos.filter((y) => y.id !== f.id))}><Ic n="x" s={16} /></button></span>)}
              {fotos.length < MAX_FOTOS ? <label className="lc-fta" aria-busy={x.subiendo || undefined}><input type="file" accept="image/*" multiple className="lc-oculto" disabled={x.subiendo} onChange={(e) => { void x.subir(e.target.files); e.target.value = ""; }} aria-label={E2("Agregar foto", "Add photo")} /><Ic n="img" s={24} />{x.subiendo ? E2("Subiendo…", "Uploading…") : E2("Agregar", "Add")}</label> : null}</div>
              <p className="lc-gris lc-baj">{E2("Sin fotos de otras personas sin su permiso. Les quitamos la ubicación de la cámara.", "No photos of other people without their permission. We remove the camera location.")}</p></>}
          <p className="lc-gris lc-leg">{E2(`Lo ven tus vecinos de ${ciudad}, con tu nombre y tu barrio, nunca tu dirección.`, `Your ${ciudad} neighbors see it, with your name and neighborhood, never your address.`)} {ed ? null : E2("Los puntos llegan cuando otros votan.", "Points come when others vote.")}{yo.invitado ? ` ${E2(`Sales como invitado, de ${yo.invitado}.`, `You show as a visitor, from ${yo.invitado}.`)}` : ""} <button type="button" className="lc-lnk lc-ln2" onClick={() => abrirReglas(ui, es, yo.ciudad)}>{E2("Reglas", "Rules")}</button></p>
        </>}
        {bloqueada ? null : <div className="lc-barra" data-screen-label="Publicar · barra">{falta && empezo && local && !err ? <p className="lc-gris lc-bfa">{es ? local.es : local.en}</p> : null}<button type="button" className="lc-gde" disabled={!x.puede || busy || falta} onClick={() => void x.publicar()}>{busy ? E2("Publicando…", "Posting…") : ed ? E2("Guardar cambios", "Save changes") : E2("Publicar", "Post")}</button></div>}
      </div>
    </Marco>);
}
