"use client";
/* 30 dic (MF) · «Recomienda un negocio» en la app nueva. Lo que falta, el borrador y el envío vienen de ../Recomendar.tsx; aquí solo se pinta. */
import "@tolatino/ui/limpio-traspaso.css";
import { BarraAtras, Interruptor } from "@tolatino/ui/limpio-mas";
import type { ReactNode } from "react";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { verAviso, verLista } from "@/lib/ver-aviso";
import { fijarRangos } from "@/lib/comunidad-comun";
import type { ComUi, YoCom } from "../../comunidad/Marco";
import { Marco } from "../../comunidad/limpio/Marco";
import type { CtxRecomendar } from "../Recomendar";

/* El marco de Comunidad pide dónde abrir su hoja y su aviso; esta pantalla no abre ninguno. */
const SIN_UI: ComUi = { hoja: null, setHoja: () => {}, aviso: null, setAviso: () => {} };

export function VistaRecomendar({ v, escritorio, f, up, falta, error, enviando, enviar, ctaL, atras, publicar, otra, enviada: s, who, sms, how, knows, dib, com }: CtxRecomendar & { dib: ReactNode; com: YoCom | null }) {
  const es = v.lang === "es", E2 = (a: string, b: string) => dosIdiomas(es, a, b), op = (t: string) => <em className="lc-ln"> {t}</em>;
  const pildora = (k: string, l: string, on: boolean, al: () => void) => <button key={k} type="button" className={`lc-opp${on ? " lc-si" : ""}`} aria-pressed={on} onClick={al}>{l}</button>;
  const lado = <aside>
    {v.sms ? <section className="lc-caja lc-solo-c lc-tr-sola" data-screen-label="Recomendar · lo que recibe"><h3>{E2("Lo que recibe el negocio", "What the business gets")}</h3><p className="lc-tr-sms">{sms}</p><p className="lc-gris">{E2("Solo si dejaste su teléfono. Un solo mensaje.", "Only if you left their phone. One message only.")}</p></section> : null}
    <section className="lc-caja"><h3>{E2("Cómo funciona", "How it works")}</h3><ol className="lc-tr-num">{how.map((x) => <li key={x}><span>{x}</span></li>)}</ol></section></aside>;
  fijarRangos(com?.rangos);
  const barra = <BarraAtras t={E2("Recomienda un negocio", "Recommend a business")} volver={E2("Volver", "Back")} al={atras} />;
  const todo = (dentro: ReactNode) => <div data-lc="" className="lc-tr" data-screen-label={`APP-NEG-RECOMENDAR${s ? " · enviada" : ""}${escritorio ? " · desktop" : " · móvil"}`}>{dentro}</div>;
  const cuerpo = <>{s ? <div data-screen-label="Recomendar · enviada">
        <div className="lc-listo" role="status"><span aria-hidden="true">{dib}</span><h2>{v.yo?.primero ? E2(`Gracias, ${v.yo.primero}`, `Thanks, ${v.yo.primero}`) : E2("Gracias", "Thanks")}</h2><p className="lc-gris">{E2(`Recomendación enviada. Nada se publica sin que el negocio diga que sí. Te avisamos cuando ${s.name} publique.`, `Recommendation sent. Nothing goes live until the business says yes. We tell you when ${s.name} joins.`)}</p></div>
        <ol className="lc-lin"><li className="lc-si"><b>{E2("Enviada", "Sent")}</b><small>{E2(`Hoy, ${s.at}`, `Today, ${s.at}`)}</small></li>
          <li><b>{s.con && v.sms ? E2("Le escribimos al negocio", "We text the business") : E2("Lo buscamos nosotros", "We look it up")}</b><small>{s.con && v.sms ? E2("Un solo mensaje, de tu parte", "One message, on your behalf") : E2("Revisamos que exista", "We check that it exists")}</small></li>
          <li><b>{E2("Publicó en To'Latino", "Joined To'Latino")}</b><small>{E2("Te avisamos", "We tell you")}</small></li></ol>
        <div className="lc-caja">{([[E2("Negocio", "Business"), s.name], [E2("Categoría", "Category"), s.cat], [E2("Dónde", "Where"), `${s.casa ? E2("Sin local", "No storefront") : s.where}, ${s.ciudad}`], [E2("Contacto", "Contact"), s.con || E2("No lo dejaste", "Not given")], [E2("Sale como", "Shows as"), s.show ? who : E2("Un vecino", "A neighbor")]] as const).map(([k, x]) => <div key={k} className="lc-kv"><span>{k}</span><b>{x}</b></div>)}</div>
        <div className="lc-tr-dos"><button type="button" className="lc-gde" onClick={atras}>{E2("Listo", "Done")}</button><button type="button" className="lc-b2" onClick={otra}>{E2("Recomendar otro", "Recommend another")}</button></div>
      </div> : <div>
        <p className="lc-gris">{E2(`¿Conoces un negocio de ${v.ciudad.n} que no está aquí? Cuéntanos cuál es y le escribimos de tu parte para que publique gratis.`, `Know a business in ${v.ciudad.n} that isn’t here? Tell us which one and we will reach out on your behalf so it can list for free.`)}</p>
        {v.q ? <p className="lc-gris lc-leg">{E2("Buscabas: ", "You searched: ")}<b>{v.q}</b></p> : null}
        <div data-screen-label="Recomendar · el negocio">
          <label className="lc-campo"><b>{E2("¿Cómo se llama?", "What is it called?")}</b><input value={f.name} onChange={(e) => up({ name: e.target.value.slice(0, 80) })} placeholder={E2("Ej.: Pica Pollo La Vieja Fefa", "E.g. Pica Pollo La Vieja Fefa")} /></label>
          <h3 id="rmd-cat">{E2("¿Qué hace?", "What does it do?")}</h3><div className="lc-opps" role="group" aria-labelledby="rmd-cat">{v.cats.map((c) => pildora(c.id, c.l, f.cat === c.id, () => up({ cat: f.cat === c.id ? null : c.id })))}</div>
          {!f.casa ? <label className="lc-campo"><b>{E2("¿Dónde está?", "Where is it?")}</b><input value={f.where} onChange={(e) => up({ where: e.target.value.slice(0, 120) })} placeholder={E2("Calle o dirección", "Street or address")} /></label> : null}
          <Interruptor t={E2("No tiene local", "No storefront")} d={E2("Va a domicilio o trabaja desde su casa", "Goes to you or works from home")} si={f.casa} al={() => up({ casa: !f.casa })} />
        </div>
        <div data-screen-label="Recomendar · contacto"><label className="lc-campo"><b>{E2("Su teléfono o Instagram", "Their phone or Instagram")}{op(E2("si lo tienes", "if you have it"))}</b><input value={f.con} onChange={(e) => up({ con: e.target.value.slice(0, 60) })} placeholder={E2("(570) 555-0100 o @negocio", "(570) 555-0100 or @business")} /></label>
          <p className="lc-gris lc-leg">{v.sms ? E2("Si lo dejas, le mandamos un SMS de tu parte, una sola vez. Nunca lo mostramos.", "If you leave it, we text them once on your behalf. We never show it.") : E2("Si lo dejas, solo lo ve el equipo de To'Latino. Nunca lo mostramos.", "If you leave it, only the To'Latino team sees it. We never show it.")}</p></div>
        <div data-screen-label="Recomendar · tú">
          <h3 id="rmd-know">{E2("¿Cómo lo conoces?", "How do you know it?")}</h3><div className="lc-opps" role="group" aria-labelledby="rmd-know">{knows.map(([k, l]) => pildora(k, l, f.know === k, () => up({ know: f.know === k ? null : k })))}</div>
          {f.know === "mio" ? <div className="lc-tr-mio"><p>{E2("Si es tuyo, publícalo tú mismo: es gratis y toma unos minutos.", "If it’s yours, list it yourself: it’s free and takes a few minutes.")}</p><button type="button" className="lc-b1" onClick={publicar}>{E2("Publica tu negocio", "List your business")}</button></div> : null}
          <label className="lc-campo"><span className="lc-tr-cta2"><b>{E2("¿Por qué lo recomiendas?", "Why do you recommend it?")}{op(E2("si quieres", "if you like"))}</b><small>{f.why.length} / 280</small></span><textarea className="lc-tex" rows={3} value={f.why} onChange={(e) => up({ why: e.target.value.slice(0, 280) })} placeholder={E2("Ej.: el mejor sancocho del barrio, siempre a tiempo…", "E.g. best sancocho around, always on time…")} /></label>
          <Interruptor t={E2("Decirle que fuiste tú", "Tell them it was you")} si={f.show} al={() => up({ show: !f.show })} d={v.sms ? (f.show ? E2(`El mensaje dice «${who} te recomendó».`, `The message says "${who} recommended you".`) : E2("El mensaje dice «un vecino te recomendó».", "The message says \"a neighbor recommended you\"."))
            : f.show ? E2(`Si le escribimos, le decimos «${who} te recomendó».`, `If we write to them, we say "${who} recommended you".`) : E2("Si le escribimos, le decimos «un vecino te recomendó».", "If we write to them, we say \"a neighbor recommended you\".")} />
        </div>
        {falta.length ? <div role="alert" ref={verLista} className="lc-tr-falta"><b>{E2("Te falta", "Still needed")}</b><ul>{falta.map((x) => <li key={x}>{x}</li>)}</ul></div> : null}
        {error ? <p role="alert" ref={verAviso} className="lc-err">{error}</p> : null}
        <div className="lc-barra"><button type="button" className="lc-gde" disabled={enviando} onClick={enviar}>{ctaL}</button></div>
      </div>}</>;
  if (com && escritorio) return todo(<Marco es={es} yo={com} ui={SIN_UI} titulo="" code="APP-NEG-RECOMENDAR" cabeza={barra} antes={lado}><div className="lc-tras lc-tr-com">{cuerpo}</div></Marco>);
  return todo(<div className="lc-pag lc-tras lc-tr-rmd">{barra}<div className="lc-tr-rmdg">{cuerpo}{lado}</div></div>);
}
