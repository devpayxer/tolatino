"use client";
/* 30 dic (MG) · La reseña como la ven los vecinos (sin pie), en el estilo de la pestaña de reseñas. Lo que se muestra lo arma propsTarjeta, la misma de siempre. */
import "../limpio/resenas.css";
import { Estrella } from "@tolatino/ui/limpio-cliente";
import type { Tarjeta } from "@/lib/resenas";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { propsTarjeta } from "../Resenas";
import { Cara, enFrase } from "../limpio/Comun";

export function VistaResena({ c, es, negocio }: { c: Tarjeta; es: boolean; negocio: string }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), p = propsTarjeta(c, { es, negocio, preview: true });
  return <article className="lcr-rsn" data-mia="">
    <header><Cara nombre={c.name} /><div><b>{c.name}</b><small><span role="img" aria-label={E2(`${c.stars} de 5 estrellas`, `${c.stars} out of 5 stars`)}>{Array.from({ length: c.stars }, (_, i) => <Estrella key={i} s={15} />)}</span></small><small>{enFrase(p.who)}</small></div></header>
    {p.facts.length ? <ul className="lcr-hechos">{p.facts.map((f) => <li key={f.label} data-tono={f.color.includes("danger") ? "mal" : f.color.includes("open") ? "bien" : undefined}>{f.label}</li>)}</ul> : null}
    <p>{p.body}</p>
    {p.recommend ? <p className="lc-gris">{p.recommend.label} {p.recommend.text.replace(/ · /g, ", ")}</p> : null}
    {p.photos.length ? <div className="lcr-fot">{p.photos.map((f, i) => <span key={i} role="img" aria-label={E2(`Foto ${i + 1}`, `Photo ${i + 1}`)} style={{ display: "block", width: 84, height: 84, borderRadius: 14, background: `${f.image} center/cover` }} />)}</div> : null}
    {p.reply && c.reply ? <div className="lcr-resp"><b>{c.reply.offer ? E2(`Quiere arreglarlo, ${negocio}`, `Wants to make it right, ${negocio}`) : E2(`Respuesta de ${negocio}`, `Reply from ${negocio}`)}</b><div>{p.reply.text}</div></div> : null}
  </article>;
}
