"use client";
/* 30 dic (MF) · Escoger boletos en la app nueva. Qué se vende, cuánto queda, el código y el apartado los decide el servidor: aquí solo se pinta lo de ../[slug]/boletos/Boletos.tsx. */
import { enFrase } from "./frase";
import { BarraAtras, Cantidad } from "@tolatino/ui/limpio-mas";
import { dinero, hora, diaCorto } from "@/lib/evt-comun";
import { verAviso } from "@/lib/ver-aviso";
import { dosIdiomas } from "@/lib/dos-idiomas";
import type { CtxEscoger } from "../[slug]/boletos/Boletos";
import { CabezaEvento, Kv, sinPunto } from "./PiezasBoletos";

export function EscogerVista({ p, es, q, mesa, extras, codigo, aplicado, codErr, error, ocupado, vista, elegido, tope, pasado, falta, cambiar, elegirMesa, alternarExtra, escribirCodigo, aplicar, seguir, volver }: CtxEscoger) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), nTk = Object.values(q).reduce((s, n) => s + n, 0), max = Math.min(p.maxPersona, p.maxOrden);
  const cuando = p.rango ? enFrase(p.rango) : `${enFrase(diaCorto(p.evento.dia, es))}, ${hora(p.evento.h0)}`, off = !elegido || ocupado || pasado;
  const boton = <><button type="button" className="lc-gde lc-bar" disabled={off} onClick={seguir}><span>{ocupado ? E2("Guardando…", "Holding…") : elegido ? E2("Continuar", "Continue") : E2("Escoge un boleto", "Pick a ticket")}</span>{elegido ? <span>{dinero(Math.max(0, vista))}</span> : null}</button></>;
  const malo = pasado ? <p className="lc-err" role="status">{falta}</p> : null;
  return (
    <div data-lc="" data-eventos-nuevo="" data-screen-label="APP-EVT-BOLETOS"><div className="lc-pag lc-pagr" data-barra="">
      <BarraAtras t={E2("Escoge tus boletos", "Pick your tickets")} volver={E2("Volver", "Back")} al={volver} /><p className="lc-gris lc-paso">{E2("Paso 1 de 2", "Step 1 of 2")}</p>
      <div className="lc-dosc"><div>
        {error ? <div role="alert" ref={verAviso} className="lc-peli"><p>{error}</p></div> : null}
        <CabezaEvento img={p.evento.img} title={p.evento.title} cuando={cuando} lugar={p.evento.venue}><button type="button" className="lc-b2" onClick={volver}>{E2("Ver evento", "See event")}</button></CabezaEvento>
        {p.tipos.length ? <section data-screen-label="Boletos · tipos"><h2 className="lc-h2c">{E2("Boletos", "Tickets")} <em className="lc-ln">{E2(`máximo ${max} por persona`, `up to ${max} per person`)}</em></h2>
          {p.tipos.map((t) => <div key={t.id} data-tipo={t.id} className={`lc-bfi${t.quedan ? "" : " lc-ag"}`}><span><b>{t.n}</b><small>{dinero(t.p)}{t.s ? `. ${t.s}` : ""}</small>{t.vale ? <small className="lc-mo">{t.vale.replace(/ · /g, ". ")}</small> : null}
            {t.quedan === 0 ? <small className="lc-cer">{E2("Agotado", "Sold out")}</small> : t.quedan <= 20 ? <small className="lc-cer">{E2(`${t.quedan === 1 ? "Solo queda" : "Solo quedan"} ${t.quedan}`, `Only ${t.quedan} left`)}</small> : null}</span>
            {t.quedan > 0 ? <Cantidad q={q[t.id] ?? 0} l={t.n} max={tope ? q[t.id] ?? 0 : t.quedan} menos={E2("Uno menos", "One less")} mas={E2("Uno más", "One more")} on={(n) => cambiar(t.id, n - (q[t.id] ?? 0))} /> : null}</div>)}
          <p className="lc-gris lc-baj">{E2("El precio que ves es el que pagas: cargos incluidos.", "The price you see is what you pay: fees included.")}</p></section> : null}
        {p.mesas.length ? <section data-screen-label="Boletos · mesas"><h2 className="lc-h2c">{E2("Mesa", "Table")} <em className="lc-ln">{E2("una por orden", "one per order")}</em></h2>
          {p.mesas.map((m) => <label key={m.id} data-mesa={m.id} className={`lc-opc lc-gdo${m.quedan ? "" : " lc-ag"}`}><input type="checkbox" disabled={!m.quedan} checked={mesa === m.id} onChange={() => elegirMesa(m.id)} />
            <span><b>{sinPunto(m.z)}</b><small>{E2(`${m.seats} personas, incluye sus entradas. Consumo mínimo ${dinero(m.min)}`, `${m.seats} people, entry included. Minimum spend ${dinero(m.min)}`)}</small><small className={m.quedan ? undefined : "lc-cer"}>{m.quedan ? E2(`${m.quedan === 1 ? "Queda" : "Quedan"} ${m.quedan}`, `${m.quedan} left`) : E2("Agotada", "Sold out")}</small></span><span className="lc-dep"><b>{dinero(m.dep)}</b><small>{E2("Depósito", "Deposit")}</small></span></label>)}
          <p className="lc-gris lc-baj">{E2("El depósito aparta tu mesa y se descuenta de tu consumo esa noche.", "The deposit holds your table and is deducted from your spend that night.")}</p></section> : null}
        {p.extras.length ? <section data-screen-label="Boletos · extras"><h2 className="lc-h2c">{E2("Para agregar", "Add-ons")}</h2>
          {p.extras.map((x) => { const no = (x.mesa && !mesa) || x.quedan === 0; return <label key={x.id} data-extra={x.id} className={`lc-opc lc-gdo${no ? " lc-ag" : ""}`}><input type="checkbox" disabled={no} checked={extras.includes(x.id)} onChange={() => alternarExtra(x.id)} />
            <span><b>{x.n}</b>{x.s ? <small>{x.s}</small> : null}{x.quedan === 0 ? <small className="lc-cer">{E2("Agotado", "Sold out")}</small> : x.mesa ? <small>{E2("Solo con mesa", "Table only")}</small> : null}</span><b className="lc-pre">{dinero(x.p)}</b></label>; })}</section> : null}
        {p.conCodigos && p.tipos.length ? <section data-screen-label="Boletos · código"><h2 className="lc-h2c">{E2("¿Tienes un código?", "Have a code?")}</h2>
          {aplicado ? <div className="lc-ofer lc-yap" role="status"><p><b>{E2(`${aplicado.codigo} aplicado.`, `${aplicado.codigo} applied.`)}</b> {E2(`Pagas ${dinero(aplicado.descuento)} menos.`, `You pay ${dinero(aplicado.descuento)} less.`)}</p><button type="button" className="lc-b2" onClick={() => escribirCodigo("")}>{E2("Quitar", "Remove")}</button></div>
            : <form className="lc-fcom" onSubmit={(z) => { z.preventDefault(); if (codigo && nTk) aplicar(); }}><input value={codigo} onChange={(e) => escribirCodigo(e.target.value)} aria-label={E2("Código de descuento", "Discount code")} placeholder={E2("Código", "Code")} autoComplete="off" autoCapitalize="characters" /><button className="lc-b2" disabled={!codigo || nTk === 0}>{E2("Aplicar", "Apply")}</button></form>}
          {codErr ? <p className="lc-err" role="alert">{codErr}</p> : null}</section> : null}
        <p className="lc-gris lc-leg">{E2(`Al continuar te guardamos boletos y mesa por ${p.apartadoMin} minutos mientras pagas.`, `When you continue we hold your tickets and table for ${p.apartadoMin} minutes while you pay.`)}</p>
      </div>
      <aside className="lc-lado lc-sal lc-solo-c lc-evsum"><h2>Total</h2>{aplicado ? <Kv k={E2("Código de descuento", "Discount code")} v={`-${dinero(aplicado.descuento)}`} /> : null}<Kv t k={E2("Cargos incluidos", "Fees included")} v={dinero(Math.max(0, vista))} />{malo}{boton}</aside></div>
      <div className="lc-barra lc-solo" data-screen-label="Boletos · barra">{malo}{boton}<small className="lc-bcar">{elegido ? E2("Cargos incluidos", "Fees included") : ""}</small></div>
    </div></div>);
}
