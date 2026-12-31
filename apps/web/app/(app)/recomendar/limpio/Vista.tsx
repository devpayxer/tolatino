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

/* El mensaje solo puede ir a un teléfono, una vez en la vida y nunca de noche (../acciones.ts): la pantalla no lo promete. */
const esTel = (x: unknown) => String(x ?? "").replace(/\D/g, "").length >= 10;
export function VistaRecomendar({ v, escritorio, f, up, falta, error, enviando, enviar, ctaL, atras, otra, enviada: s, who, knows, dib, com }: CtxRecomendar & { dib: ReactNode; com: YoCom | null }) {
  const es = v.lang === "es", E2 = (a: string, b: string) => dosIdiomas(es, a, b), op = (t: string) => <em className="lc-ln"> {t}</em>;
  const pildora = (k: string, l: string, on: boolean, al: () => void) => <button key={k} type="button" className={`lc-opp${on ? " lc-si" : ""}`} aria-pressed={on} onClick={al}>{l}</button>;
  // Como en el dibujo, el botón espera a lo que hace falta (lo mismo que pide ../Recomendar.tsx).
  const listo = f.name.trim().length > 1 && !!f.cat && !!f.know && (f.casa || f.where.trim().length > 2);
  fijarRangos(com?.rangos);
  const barra = <BarraAtras t={E2("Recomienda un negocio", "Recommend a business")} volver={E2("Volver", "Back")} al={atras} />;
  const todo = (dentro: ReactNode) => <div data-lc="" className="lc-tr" data-screen-label={`APP-NEG-RECOMENDAR${s ? " · enviada" : ""}${escritorio ? " · desktop" : " · móvil"}`}>{dentro}</div>;
  const cuerpo = <>{s ? <div data-screen-label="Recomendar · enviada">
        <div className="lc-listo" role="status"><span aria-hidden="true">{dib}</span><h2>{v.yo?.primero ? E2(`Gracias, ${v.yo.primero}`, `Thanks, ${v.yo.primero}`) : E2("Gracias", "Thanks")}</h2><p className="lc-gris">{E2("Nada se publica sin que el negocio diga que sí. Te avisamos cuando publique.", "Nothing goes live until the business says yes. We tell you when it joins.")}</p></div>
        <ol className="lc-lin"><li className="lc-si"><b>{E2("Enviada", "Sent")}</b><small>{E2("Hoy", "Today")}</small></li>
          <li><b>{E2("Lo buscamos", "We look it up")}</b><small>{v.sms && esTel(s.con) ? E2("Revisamos que exista. Puede recibir un solo mensaje, de tu parte", "We check that it exists. It may get one message, on your behalf") : E2("Revisamos que exista", "We check that it exists")}</small></li>
          <li><b>{E2("Publicó en To'Latino", "Joined To'Latino")}</b><small>{E2("Te avisamos", "We tell you")}</small></li></ol>
        <div className="lc-tr-dos"><button type="button" className="lc-gde" onClick={atras}>{E2("Listo", "Done")}</button><button type="button" className="lc-b2" onClick={otra}>{E2("Recomendar otro", "Recommend another")}</button></div>
      </div> : <div>
        <p className="lc-gris">{E2("¿No está aquí? Cuéntanos cuál es, para que publique gratis.", "Not here? Tell us which one, so they can list for free.")}</p>
        <div data-screen-label="Recomendar · el negocio">
          <label className="lc-campo"><b>{E2("¿Cómo se llama?", "What is it called?")}</b><input value={f.name} onChange={(e) => up({ name: e.target.value.slice(0, 80) })} placeholder={"Pica Pollo La Vieja Fefa"} /></label>
          <h3 id="rmd-cat">{E2("¿Qué hace?", "What does it do?")}</h3><div className="lc-opps" role="group" aria-labelledby="rmd-cat">{v.cats.map((c) => pildora(c.id, c.l, f.cat === c.id, () => up({ cat: f.cat === c.id ? null : c.id })))}</div>
          {!f.casa ? <label className="lc-campo"><b>{E2("¿Dónde está?", "Where is it?")}</b><input value={f.where} onChange={(e) => up({ where: e.target.value.slice(0, 120) })} placeholder={E2("Calle o dirección", "Street or address")} /></label> : null}
          <Interruptor t={E2("No tiene local", "No storefront")} d={E2("Va a domicilio o trabaja desde su casa", "Goes to you or works from home")} si={f.casa} al={() => up({ casa: !f.casa })} />
        </div>
        <div data-screen-label="Recomendar · contacto"><label className="lc-campo"><b>{E2("Su teléfono o Instagram", "Their phone or Instagram")}{op(E2("si lo tienes", "if you have it"))}</b><input value={f.con} onChange={(e) => up({ con: e.target.value.slice(0, 60) })} placeholder={"(570) 555-0100"} /></label>
          <p className="lc-gris lc-leg">{v.sms ? E2("Si es un teléfono, puede recibir un solo mensaje nuestro. Nunca lo mostramos.", "If it is a phone, it may get one message from us. We never show it.") : E2("Si lo dejas, solo lo ve el equipo de To'Latino. Nunca lo mostramos.", "If you leave it, only the To'Latino team sees it. We never show it.")}</p></div>
        <div data-screen-label="Recomendar · tú">
          <h3 id="rmd-know">{E2("¿Cómo lo conoces?", "How do you know it?")}</h3><div className="lc-opps" role="group" aria-labelledby="rmd-know">{knows.filter(([k]) => k !== "mio").map(([k, l]) => pildora(k, l, f.know === k, () => up({ know: f.know === k ? null : k })))}</div>
          <label className="lc-campo"><b>{E2("¿Por qué lo recomiendas?", "Why do you recommend it?")}{op(E2("si quieres", "if you like"))}</b><input value={f.why} onChange={(e) => up({ why: e.target.value.slice(0, 280) })} placeholder={E2("El mejor sancocho del barrio", "The best sancocho around")} /></label>
          <Interruptor t={E2("Decirle que fuiste tú", "Tell them it was you")} si={f.show} al={() => up({ show: !f.show })} d={!v.sms ? (f.show ? E2(`Si le escribimos, le decimos «${who} te recomendó».`, `If we write to them, we say "${who} recommended you".`) : E2("Si le escribimos, le decimos «un vecino te recomendó».", "If we write to them, we say \"a neighbor recommended you\".")) : f.show ? E2(`«${who} te recomendó»`, `“${who} recommended you”`) : E2("«Un vecino te recomendó»", "“A neighbor recommended you”")} />
        </div>
        {falta.length ? <div role="alert" ref={verLista} className="lc-tr-falta"><b>{E2("Te falta", "Still needed")}</b><ul>{falta.map((x) => <li key={x}>{x}</li>)}</ul></div> : null}
        {error ? <p role="alert" ref={verAviso} className="lc-err">{error}</p> : null}
        <div className="lc-barra"><button type="button" className="lc-gde" disabled={enviando || !listo} onClick={enviar}>{ctaL}</button></div>
      </div>}</>;
  if (com && escritorio) return todo(<Marco es={es} yo={com} ui={SIN_UI} titulo="" code="APP-NEG-RECOMENDAR" cabeza={barra}><div className="lc-tras lc-tr-com">{cuerpo}</div></Marco>);
  return todo(<div className="lc-pag lc-tras lc-tr-rmd">{barra}<div className="lc-tr-rmdg">{cuerpo}</div></div>);
}
