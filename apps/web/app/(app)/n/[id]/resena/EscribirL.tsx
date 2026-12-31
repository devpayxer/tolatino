"use client";
/* 30 dic (MG) · Escribir o editar la reseña en el diseño nuevo: las estrellas grandes primero y enviar siempre a la vista (como Google Maps y Yelp). Quién reseña, límites, plazo,
   fotos y moderación: el servidor, igual que antes; la lógica es la de Escribir.tsx (useEscribir). */
import { Foto } from "@tolatino/ui";
import { Estrella, Ic } from "@tolatino/ui/limpio-cliente";
import { CampoLf, OpcionLf, PildoraLf } from "@tolatino/ui/limpio-formas";
import { Flujo, NotasL, ResumenL, Tramo } from "../limpio/Flujo";
import { FotosL } from "../limpio/FotosL";
import { cerca, FotosTr, SiQ } from "../limpio/Pide";
import { enFrase } from "../limpio/Comun";
import { useEscribir, type PropsEscribir } from "./Escribir";
import { VistaResena } from "./VistaResena";

/* Los rótulos vienen en mayúsculas: como frase, con la mayúscula después de «¿» y el nombre de la marca. */
const fr = (s: string) => enFrase(s).replace(/^¿(\p{Ll})/u, (_, c: string) => `¿${c.toUpperCase()}`).replace(/to'latino/gi, "To'Latino");
export function EscribirL(props: PropsEscribir) {
  const { es, E2, router, b, editar, src, setSrc, stars, setStars, ans, setAns, text, setText, fotos, setFotos, subiendo, enviando, error, recSel, setRec, len, pii, miss, title, volver, srcs, SL, grupos, d, rub, tm, subir, publicar, borrador, low,
    reglas, quien, notaVer, impT, tmT, tmNota, bajoT, ayudaPed, ayudaCita, notaNino, notaFe } = useEscribir(props);
  const falta = !miss ? null : !stars ? E2("Escoge las estrellas", "Choose the stars") : len < 20 ? (len ? E2(`Escribe ${20 - len} letras más`, `Write ${20 - len} more characters`) : E2("Escribe tu reseña", "Write your review")) : enFrase(miss).replace(/^Quitar/, "Quita");
  const verif = srcs.find((x) => x.k === src)?.tone === "signal";
  const ayudas = [ayudaPed, ayudaCita].filter((a): a is { ruta: string; l: string } => !!a);
  const cuerpo = <>
    <section className="lcpb-res" data-screen-label="Reseña · estrellas">{b.logo ? <Foto src={b.logo} alt="" ancho={96} /> : <span className="lcpb-ic" aria-hidden="true"><Ic n="tienda" s={34} /></span>}<h2>{E2("¿Cómo te fue?", "How was it?")}</h2>
      <div className="lcf-cinco">{[1, 2, 3, 4, 5].map((n) => <button key={n} type="button" aria-label={`${n} ★`} aria-pressed={n <= stars} onClick={() => setStars(n)}><Estrella s={44} /></button>)}</div>
      {stars ? <p className="lcf-dicho" role="status">{SL[stars]}</p> : null}</section>
    <div data-screen-label="Reseña · texto"><CampoLf area rows={4} oculta l={E2("Tu reseña", "Your review")} value={text} onChange={(e) => setText(e.target.value.slice(0, 1000))} placeholder={E2("Cuéntale al barrio", "Tell the neighborhood")} ayuda={cerca(len, 1000)} />
      {pii ? <p className="lf-err">{E2("Quita teléfonos y correos: por seguridad, la reseña no se publica con ellos.", "Remove phones and emails: for safety, reviews cannot include them.")}</p> : null}</div>
    {srcs.length > 1 ? <Tramo t={E2("¿Sobre qué visita?", "Which visit?")}><div role="radiogroup" aria-label={E2("¿Sobre qué visita?", "Which visit?")}>{srcs.map((x) => <OpcionLf key={x.k} tipo="radio" nombre="visita" on={src === x.k} off={editar} onCambio={() => setSrc(x.k)} t={x.t} d={[x.s, enFrase(x.tag)].filter(Boolean).join(", ")} />)}</div></Tramo> : null}
    {grupos.length > 0 ? <Tramo t={<>{fr(impT)}<SiQ es={es} /></>} data-screen-label="Reseña · lo que importa">
      {grupos.map((g) => <div key={g.key} className="lcf-preg" role="group" aria-label={g.key === "who" ? E2(`¿Llegó ${quien}?`, `Did ${quien} come?`) : fr(g.k)}><b>{g.key === "who" ? E2(`¿Llegó ${quien}?`, `Did ${quien} come?`) : fr(g.k)}</b>
        <div className="lf-pils">{g.opts.map(([v, l]) => <PildoraLf key={String(v)} on={ans[g.key] === v} onClick={() => setAns((a) => ({ ...a, [g.key]: a[g.key] === v ? undefined : v }))}>{l}</PildoraLf>)}</div></div>)}
      {tm.length > 0 ? <><h3>{fr(tmT)}</h3><ResumenL filas={tm.map((x) => [x.k, <span key={x.k} className={x.fg.includes("danger") ? "lcf-mal" : x.fg.includes("open") ? "lcf-bien" : undefined}>{x.v}</span>] as const)} /><p className="lf-leg">{tmNota}</p></> : null}
    </Tramo> : null}
    {b.food && d.pool.length > 0 ? <Tramo t={<>{E2("¿Qué recomiendas?", "What do you recommend?")}<SiQ es={es} /></>}>
      <div className="lf-pils">{d.pool.map((p) => { const on = recSel.includes(p.id); return <PildoraLf key={p.id} on={on} onClick={() => setRec(on ? recSel.filter((z) => z !== p.id) : [...recSel, p.id])}>{es ? p.name.es : p.name.en || p.name.es}</PildoraLf>; })}</div>
    </Tramo> : null}
    {rub === "ninos" ? <NotasL data-screen-label="Reseña · niños" l={[["escu", notaNino]]} /> : null}
    {rub === "fe" ? <NotasL data-screen-label="Reseña · iglesia" l={[["escu", notaFe]]} /> : null}
    {rub === "fe" || rub === "ninos" ? null : <FotosTr es={es}><FotosL es={es} fotos={fotos} max={6} subiendo={subiendo} subir={() => undefined} varias={(l) => subir(l as unknown as FileList)} quitar={(id) => setFotos((x) => x.filter((z) => z.id !== id))} /></FotosTr>}
    {low ? <NotasL data-screen-label="Reseña · calificación baja" l={[["ayu", <>{bajoT}{ayudas.map((a) => <button key={a.ruta} type="button" className="lc-b2" onClick={() => router.push(a.ruta)}>{a.l}</button>)}</>]]} /> : null}
    <p className="lf-leg">{verif ? E2("Sale como verificada: viene de algo que hiciste aquí.", "It shows as verified: it comes from something you did here.") : notaVer} {reglas}</p>
  </>;
  return <Flujo es={es} pantalla="APP-NEG-RESENA" etiqueta="APP-NEG-RESENA" barraEtiqueta="Reseña · barra" titulo={editar ? title : b.name} volver={volver} error={error}
    ladoEsc izq={cuerpo}
    lado={<section className="lcf-tr"><h2>{E2("Así la van a ver", "How others will see it")}</h2><VistaResena c={borrador} es={es} negocio={b.name} /></section>}
    barra={{ cta: editar ? E2("Guardar cambios", "Save changes") : E2("Publicar", "Post"), al: publicar, off: !!miss || enviando || subiendo, falta }} />;
}
