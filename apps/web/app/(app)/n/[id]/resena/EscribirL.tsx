"use client";
/* 30 dic (MG) · Escribir o editar la reseña en el diseño nuevo: las estrellas grandes primero y enviar siempre a la vista (como Google Maps y Yelp). Quién reseña, límites, plazo,
   fotos y moderación: el servidor, igual que antes; la lógica es la de Escribir.tsx (useEscribir). */
import { Estrella } from "@tolatino/ui/limpio-cliente";
import { CampoLf, EstadoLf, OpcionLf, PildoraLf } from "@tolatino/ui/limpio-formas";
import { Flujo, NotasL, QueEs, ResumenL, Tramo } from "../limpio/Flujo";
import { FotosL } from "../limpio/FotosL";
import { enFrase } from "../limpio/Comun";
import { useEscribir, type PropsEscribir } from "./Escribir";
import { VistaResena } from "./VistaResena";

/* Los rótulos vienen en mayúsculas: como frase, con la mayúscula después de «¿» y el nombre de la marca. */
const fr = (s: string) => enFrase(s).replace(/^¿(\p{Ll})/u, (_, c: string) => `¿${c.toUpperCase()}`).replace(/to'latino/gi, "To'Latino");
export function EscribirL(props: PropsEscribir) {
  const { es, E2, router, b, editar, src, setSrc, stars, setStars, ans, setAns, text, setText, fotos, setFotos, subiendo, enviando, error, recSel, setRec, len, pii, miss, title, volver, srcs, SL, grupos, d, rub, tm, subir, publicar, borrador, low,
    reglas, quien, notaVer, impT, tmT, tmNota, ejemplo, bajoT, ayudaPed, ayudaCita, notaNino, notaFe } = useEscribir(props);
  const falta = miss ? `${E2("Falta: ", "Missing: ")}${enFrase(miss).replace(/^./, (c) => c.toLowerCase())}` : null;
  const ayudas = [ayudaPed, ayudaCita].filter((a): a is { ruta: string; l: string } => !!a);
  const cuerpo = <>
    <QueEs foto={b.logo} t={b.name} d={b.meta.replace(/ · /g, ", ")} ic="estr" />
    <Tramo t={E2("Tu calificación", "Your rating")} data-screen-label="Reseña · estrellas">
      <div className="lcf-cinco">{[1, 2, 3, 4, 5].map((n) => <button key={n} type="button" aria-label={`${n} ★`} aria-pressed={n <= stars} onClick={() => setStars(n)}><Estrella s={44} /></button>)}</div>
      <p className="lcf-dicho" role="status">{SL[stars]}</p>
    </Tramo>
    <Tramo t={E2("¿Sobre qué visita?", "Which visit?")}>
      <div role="radiogroup" aria-label={E2("¿Sobre qué visita?", "Which visit?")}>{srcs.map((x) => <OpcionLf key={x.k} tipo="radio" nombre="visita" on={src === x.k} off={editar} onCambio={() => setSrc(x.k)} t={x.t}
        d={<>{x.s ? <span className="lcf-l">{x.s}</span> : null}<EstadoLf tono={x.tone === "signal" ? "ok" : ""}>{enFrase(x.tag)}</EstadoLf></>} />)}</div>
      <p className="lf-leg">{notaVer}</p>
    </Tramo>
    {grupos.length > 0 ? <Tramo t={fr(impT)} d={E2("Opcional", "Optional")} data-screen-label="Reseña · lo que importa">
      {grupos.map((g) => <div key={g.key} className="lcf-preg" role="group" aria-label={g.key === "who" ? E2(`¿Llegó ${quien}?`, `Did ${quien} come?`) : fr(g.k)}><b>{g.key === "who" ? E2(`¿Llegó ${quien}?`, `Did ${quien} come?`) : fr(g.k)}</b>
        <div className="lf-pils">{g.opts.map(([v, l]) => <PildoraLf key={String(v)} on={ans[g.key] === v} onClick={() => setAns((a) => ({ ...a, [g.key]: a[g.key] === v ? undefined : v }))}>{l}</PildoraLf>)}</div></div>)}
      {tm.length > 0 ? <><h3>{fr(tmT)}</h3><ResumenL filas={tm.map((x) => [x.k, <span key={x.k} className={x.fg.includes("danger") ? "lcf-mal" : x.fg.includes("open") ? "lcf-bien" : undefined}>{x.v}</span>] as const)} /><p className="lf-leg">{tmNota}</p></> : null}
    </Tramo> : null}
    {b.food && d.pool.length > 0 ? <Tramo t={E2("¿Qué recomiendas?", "What do you recommend?")} d={E2('Opcional. Sale en tu reseña y en "Los más recomendados".', 'Optional. Shows in your review and in "Most recommended".')}>
      <div className="lf-pils">{d.pool.map((p) => { const on = recSel.includes(p.id); return <PildoraLf key={p.id} on={on} onClick={() => setRec(on ? recSel.filter((z) => z !== p.id) : [...recSel, p.id])}>{es ? p.name.es : p.name.en || p.name.es}</PildoraLf>; })}</div>
    </Tramo> : null}
    <Tramo data-screen-label="Reseña · texto">
      <CampoLf area rows={6} l={E2(`Cuéntale a ${b.ciudad}`, `Tell ${b.ciudad}`)} aria-label={E2("Tu reseña", "Your review")} value={text} onChange={(e) => setText(e.target.value.slice(0, 1000))} placeholder={ejemplo}
        ayuda={len < 20 ? E2(`${len} de 20 letras como mínimo`, `${len} of 20 characters minimum`) : E2(`${len} de 1000`, `${len} of 1000`)} />
      {pii ? <p className="lf-err">{E2("Quita teléfonos y correos: por seguridad, la reseña no se publica con ellos.", "Remove phones and emails: for safety, reviews cannot include them.")}</p> : null}
    </Tramo>
    {rub === "ninos" ? <NotasL data-screen-label="Reseña · niños" l={[["escu", notaNino]]} /> : null}
    {rub === "fe" ? <NotasL data-screen-label="Reseña · iglesia" l={[["escu", notaFe]]} /> : null}
    {rub === "fe" || rub === "ninos" ? null : <Tramo t={E2("Fotos (si quieres)", "Photos (optional)")} d={E2(`${fotos.length} de 6`, `${fotos.length} of 6`)}>
      <FotosL es={es} fotos={fotos} max={6} subiendo={subiendo} subir={() => undefined} varias={(l) => subir(l as unknown as FileList)} quitar={(id) => setFotos((x) => x.filter((z) => z.id !== id))} />
    </Tramo>}
    {low ? <NotasL data-screen-label="Reseña · calificación baja" l={[["ayu", <>{bajoT}{ayudas.map((a) => <button key={a.ruta} type="button" className="lc-b2" onClick={() => router.push(a.ruta)}>{a.l}</button>)}</>]]} /> : null}
    <NotasL l={[["cand", reglas]]} />
  </>;
  return <Flujo es={es} pantalla="APP-NEG-RESENA" etiqueta="APP-NEG-RESENA" barraEtiqueta="Reseña · barra" titulo={title} volver={volver} error={error}
    pasos={[{ t: title, c: <div data-screen-label="APP-NEG-RESENA · móvil">{cuerpo}</div> }]} izq={cuerpo}
    lado={<section className="lcf-tr"><h2>{E2("Así la van a ver", "How others will see it")}</h2><VistaResena c={borrador} es={es} negocio={b.name} /></section>}
    barra={{ cta: editar ? E2("Guardar cambios", "Save changes") : E2("Publicar reseña", "Post review"), al: publicar, off: !!miss || enviando || subiendo, falta, nota: miss ? undefined : E2("Se publica al instante", "Posts instantly") }} />;
}
