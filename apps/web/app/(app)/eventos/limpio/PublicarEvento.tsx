"use client";
/* 30 dic (MF) · APP-EVT-EDITAR en la app nueva (cliente.limpio). El borrador, lo que falta, la foto y el envío son los de publicar/Publicar.tsx; aquí solo se pinta:
   quién lo organiza, el evento, cuándo y dónde, cómo se entra, especiales y, al lado (o al final en el teléfono), cómo lo ven los vecinos. */
import "@tolatino/ui/limpio-eventos.css";
import "@tolatino/ui/limpio-evento.css";
import { CampoCantidad, CampoDinero } from "@tolatino/ui";
import { Ic } from "@tolatino/ui/limpio-cliente";
import { enFrase } from "./frase";
import { BarraAtras } from "@tolatino/ui/limpio-mas";
import { useRouter } from "next/navigation";
import { verAviso, verLista } from "@/lib/ver-aviso";
import { bi, diaCorto, hora, sumarDias } from "@/lib/evt-comun";
import { cajaCantidad, cajaDinero, centavosDe, LIM_NUM, usd } from "@/lib/dinero-comun";
import { dosIdiomas } from "@/lib/dos-idiomas";
import type { CtxPublicar } from "../publicar/Publicar";
import { AficheE } from "./TarjetaEvento";

export function PublicarLimpio(c: CtxPublicar) {
  const { v, es, f, up, O, Fs, F, hoy, ages, miss, error, enviando, subiendo, sent } = c, E2 = (a: string, b: string) => dosIdiomas(es, a, b), router = useRouter();
  const boton = <button type="button" className="lc-gde" disabled={enviando || subiendo} onClick={c.enviar}>{enviando ? E2("Enviando…", "Sending…") : c.ctaL}</button>;
  const Vista = (
    <article className="lc-crt lc-vis">
      <span className="lc-afo"><AficheE src={f.foto?.url ?? null} ancho={260} /><em>{enFrase(diaCorto(sumarDias(hoy, f.dia), es))}</em></span>
      <b>{f.name.trim() || E2("Nombre del evento", "Event name")}</b><small>{c.whereL}</small>
      <small>{hora(f.h0)}. {f.entrada === "tickets" ? c.entL : f.entrada ? E2("Gratis", "Free") : E2("Entrada", "Entry")}</small>
    </article>);
  const Resumen = <>{c.pvRows.map(([k, val], i) => <div key={k} className="lc-kv"><span>{k}</span><b>{i === 1 ? val : enFrase(val)}</b></div>)}</>;
  const opc = (on: boolean, t: string, d: string, al: () => void, name: string, off?: boolean) => (
    <label className={`lc-opc lc-gdo${off ? " lc-ag" : ""}`}><input type="radio" name={name} checked={on} onChange={al} /><span><b>{t}</b><small>{d}</small></span></label>);
  const chips = <T,>(l: { k: T; t: string; on: boolean; al: () => void; a?: string }[]) => <div className="lc-opps">{l.map((x) => <button key={String(x.k)} type="button" className={`lc-opp${x.on ? " lc-si" : ""}`} aria-pressed={x.on} aria-label={x.a} onClick={x.al}>{x.t}</button>)}</div>;
  return <div data-lc=""><div className="lc-pag lc-pagr" data-screen-label={`APP-EVT-EDITAR${sent ? " · en revisión" : ""}`}>
    <BarraAtras t={E2("Publica tu evento", "Publish your event")} volver={E2("Volver a Eventos", "Back to Events")} al={c.atras} h1={!sent} />
    {sent ? (
      <div className="lc-reci1 lc-evpu" data-screen-label="Publica tu evento · en revisión">
        <div className="lc-listo"><h1>{sent.publicado ? E2("Tu evento ya está publicado", "Your event is live") : E2("Tu evento está en revisión", "Your event is under review")}</h1>
          <p className="lc-gris">{sent.publicado ? E2("Eres organizador verificado: ya sale en Eventos y en tu página. Lo manejas desde el panel.", "You are a verified organizer: it already shows in Events and on your page. You manage it from the dashboard.")
            : E2(`To'Latino lo revisa en ${v.revisionH} h y te avisa. Cuando se publique, lo manejas desde el panel.`, `To'Latino reviews it within ${v.revisionH} h and lets you know. Once live, you manage it from the dashboard.`)}</p></div>
        <ol className="lc-lin">
          <li className="lc-si"><b>{E2("Enviado", "Sent")}</b><small>{sent.at}</small></li>
          <li className={sent.publicado ? "lc-si" : undefined}><b>{E2("Revisión de To'Latino", "To'Latino review")}</b><small>{sent.publicado ? E2("Organizador verificado", "Verified organizer") : E2(`Hasta ${v.revisionH} h`, `Up to ${v.revisionH} h`)}</small></li>
          <li className={sent.publicado ? "lc-si" : undefined}><b>{E2("Publicado en Eventos", "Live in Events")}</b><small>{E2("Lo manejas desde tu panel", "You manage it from your dashboard")}</small></li>
        </ol>
        <div className="lc-caja">{([[E2("Evento", "Event"), sent.f.name], [E2("Cuándo", "When"), `${enFrase(diaCorto(sumarDias(hoy, sent.f.dia), es))}, ${hora(sent.f.h0)} – ${hora(sent.f.h1)}`], [E2("Dónde", "Where"), sent.f.donde === "other" ? `${sent.f.lugar}, ${sent.f.dir}` : O?.name ?? ""],
          [E2("Entrada", "Entry"), sent.f.entrada === "free" ? E2("Entrada libre", "Free entry") : sent.f.entrada === "rsvp" ? E2(`Gratis con RSVP, ${sent.f.cupo}`, `Free with RSVP, ${sent.f.cupo}`) : `${usd(centavosDe(sent.f.precio))}, ${sent.f.cupo}${E2(" boletos", " tickets")}`]] as [string, string][]).map(([k, val]) => <div key={k} className="lc-kv"><span>{k}</span><b>{val}</b></div>)}</div>
        <button type="button" className="lc-gde lc-mt" onClick={() => router.push(`/panel/${sent.org}/eventos?det=evt:${sent.id}`)}>{E2("Ver en el panel", "See in the panel")}</button>
        <button type="button" className="lc-b2 lc-anc" onClick={c.atras}>{E2("Volver a Eventos", "Back to Events")}</button>
      </div>
    ) : (
      <div className="lc-dosc">
        <div className="lc-evpu">
          <p className="lc-gris">{E2("Va incluido en Pro. To'Latino lo revisa antes de publicarlo y te avisa.", "Included in Pro. To'Latino reviews it before it goes live and lets you know.")}</p>
          <section data-screen-label="Publica tu evento · quién">
            <h2 className="lc-h2c">{E2("Quién lo organiza", "Who is hosting")}</h2>
            {v.orgs.map((o) => <div key={o.id}>{opc(f.org === o.id, o.name, `${o.addr ?? o.ciudad}${o.bloqueado ? E2(". No puede publicar", ". Cannot publish") : !o.pro ? E2(". Eventos es Pro", ". Events is Pro") : ""}`, () => up({ org: o.id, fmt: o.formatos.some((x) => x.key === f.fmt) ? f.fmt : null }), "org")}</div>)}
            {!v.yo ? <p className="lc-gris">{E2("Entra con tu teléfono para elegir tu negocio.", "Sign in with your phone to pick your business.")}</p> : null}
            <button type="button" className="lc-lnk" onClick={() => router.push("/publica")}>{E2("Mi negocio no está aquí. Publícalo gratis", "My business isn't here. List it free")}</button>
          </section>

          <section data-screen-label="Publica tu evento · el evento">
            <h2 className="lc-h2c">{E2("El evento", "The event")}</h2>
            <label className="lc-campo"><b>{E2("Nombre", "Name")}</b><input value={f.name} onChange={(e) => up({ name: e.target.value.slice(0, 70) })} placeholder={F ? bi(F.f.ph, es) : E2("Ej.: Noche de merengue en vivo", "E.g. Live merengue night")} /></label>
            <h3>{E2("Tipo", "Type")}</h3>
            {Fs.length ? chips(Fs.map((x) => ({ k: x.key, t: bi(x.label, es), on: f.fmt === x.key, al: () => up({ fmt: x.key, h0: x.f.h0, h1: x.f.h0 + x.f.len, puertas: x.f.dr, edad: x.ages.includes(f.edad) ? f.edad : x.f.age0, entrada: f.entrada ?? x.f.entry }) })))
              : <p className="lc-gris">{E2("Elige primero el negocio: cada uno publica sus tipos.", "Pick the business first: each one publishes its own types.")}</p>}
            <h3>{E2("Cartel", "Poster")}</h3>
            <label className="lc-fta lc-car1" style={f.foto ? { border: 0, padding: 0 } : undefined}>
              <input type="file" accept="image/*" aria-label={E2("Subir cartel", "Upload poster")} onChange={(e) => c.subir(e.target.files?.[0])} />
              {f.foto ? <AficheE src={f.foto.url} ancho={130} /> : <><Ic n="img" s={28} />{subiendo ? E2("Subiendo…", "Uploading…") : E2("Subir cartel", "Upload poster")}</>}
            </label>
            <label className="lc-campo"><b>{E2("De qué se trata", "What it's about")}<em className="lc-ln"> {E2("si quieres", "optional")}</em></b>
              <textarea className="lc-tex" rows={3} value={f.desc} onChange={(e) => up({ desc: e.target.value.slice(0, 400) })} placeholder={E2("Quién toca, qué hay de comer, si hay parqueo…", "Who plays, what food there is, parking…")} /></label>
            <p className="lc-gris lc-cuenta">{f.desc.length} / 400</p>
          </section>

          <section data-screen-label="Publica tu evento · cuándo y dónde">
            <h2 className="lc-h2c">{E2("Cuándo", "When")}</h2>
            <div className="lc-dias lc-evs lc-pdias">
              {Array.from({ length: 14 }, (_, i) => { const iso = sumarDias(hoy, i), [y, m, dd] = iso.split("-").map(Number), w = new Date(Date.UTC(y!, m! - 1, dd!)).getUTCDay(), on = f.dia === i; return (
                <button type="button" key={i} className={on ? "lc-si" : undefined} aria-pressed={on} aria-label={diaCorto(iso, es)} onClick={() => up({ dia: i })}><small>{enFrase(c.semana[w]!)}</small><b>{dd}</b></button>); })}
            </div>
            <div className="lc-dosi">
              {([["h0", E2("Empieza", "Starts")], ["h1", E2("Termina", "Ends")]] as const).map(([k, l]) => (
                <label key={k} className="lc-campo"><b>{l}</b><select value={String(f[k])} onChange={(e) => up(k === "h0" ? { h0: Number(e.target.value) } : { h1: Number(e.target.value) })}>{c.horas.map((h) => <option key={h} value={h}>{hora(h)}</option>)}</select></label>))}
            </div>
            <h3>{E2("Abren puertas", "Doors open")}</h3>
            {chips(([0, 30, 60] as const).map((p) => ({ k: p, t: p === 0 ? E2("Al empezar", "At start") : p === 60 ? E2("1 h antes", "1 h before") : E2(`${p} min antes`, `${p} min before`), on: f.puertas === p, al: () => up({ puertas: p }) })))}
            <h3>{E2("¿Dónde es?", "Where is it?")}</h3>
            <div className="lc-dosb">
              <button type="button" className={f.donde === "own" ? "lc-si" : undefined} aria-pressed={f.donde === "own"} onClick={() => up({ donde: "own" })}>{O ? E2(`En ${O.name}`, `At ${O.name}`) : E2("En tu negocio", "At your business")}<small>{O ? O.addr ?? O.ciudad : E2("La dirección de tu página", "Your page address")}</small></button>
              <button type="button" className={f.donde === "other" ? "lc-si" : undefined} aria-pressed={f.donde === "other"} onClick={() => up({ donde: "other" })}>{E2("En otro lugar", "Somewhere else")}<small>{E2("Salón, parque, iglesia…", "Hall, park, church…")}</small></button>
            </div>
            {f.donde === "other" ? <>
              <label className="lc-campo"><b>{E2("Nombre del lugar", "Venue name")}</b><input value={f.lugar} aria-label={E2("Nombre del lugar", "Venue name")} onChange={(e) => up({ lugar: e.target.value.slice(0, 60) })} /></label>
              <label className="lc-campo"><b>{E2("Dirección", "Address")}</b><input value={f.dir} aria-label={E2("Dirección", "Address")} onChange={(e) => up({ dir: e.target.value.slice(0, 100) })} /></label>
              <label className="lc-campo"><b>{E2("Código postal", "ZIP code")}</b><input value={f.cp} inputMode="numeric" aria-label={E2("Código postal", "ZIP code")} onChange={(e) => up({ cp: e.target.value.replace(/\D/g, "").slice(0, 5) })} /></label>
            </> : null}
          </section>

          <section data-screen-label="Publica tu evento · entrada">
            <h2 className="lc-h2c">{E2("Cómo se entra", "How people get in")}</h2>
            {opc(f.entrada === "free", E2("Entrada libre", "Free entry"), E2("Sin lista. Llegas y entras.", "No list. Just show up."), () => up({ entrada: "free" }), "ent")}
            {opc(f.entrada === "rsvp", E2("Gratis con RSVP", "Free with RSVP"), E2("Los vecinos apartan su lugar. Tú pones el cupo.", "Neighbors save a spot. You set the capacity."), () => up({ entrada: "rsvp" }), "ent")}
            {opc(f.entrada === "tickets", E2("Boletos en la app", "Tickets in the app"), E2("Pagan con tarjeta en la app y entran con QR. En la puerta no se vende.", "They pay by card in the app and get in with a QR. No sales at the door."), () => up({ entrada: "tickets" }), "ent")}
            {f.entrada === "rsvp" || f.entrada === "tickets" ? (
              <div className={`lc-cifras${f.entrada === "tickets" ? " lc-dosi" : ""}`}>
                {f.entrada === "tickets" ? <CampoDinero {...cajaDinero(E2, { k: E2("PRECIO", "PRICE"), val: f.precio, onChange: (x) => up({ precio: x }), ph: "15", cero: false, ...LIM_NUM.boletoVenta })} /> : null}
                <CampoCantidad {...cajaCantidad(E2, { k: E2("CUÁNTOS CABEN", "CAPACITY"), val: f.cupo, onChange: (x) => up({ cupo: x }), ph: "80", decimales: 0, cero: false, max: LIM_NUM.boletos.max })} />
              </div>) : null}
            {f.entrada === "tickets" ? <p className="lc-gris lc-baj">{E2(`El vecino paga ${c.precioC ? usd(c.precioC) : "$—"}: el precio que ve es el que paga, cargos incluidos. La comisión de To'Latino sale de lo tuyo.`, `Neighbors pay ${c.precioC ? usd(c.precioC) : "$—"}: the price they see is what they pay, fees included. To'Latino's fee comes out of your side.`)}</p> : null}
            <h3>{E2("Edad", "Age")}</h3>
            {chips(ages.map((a) => ({ k: a, t: a ? `${a}+` : E2("Todas las edades", "All ages"), on: f.edad === a, al: () => up({ edad: a }) })))}
            <div className="lc-caja"><h3>{E2("Si algo cambia", "If something changes")}</h3><p className="lc-gris">{c.pol}</p></div>
          </section>

          <section data-screen-label="Publica tu evento · especiales">
            <h2 className="lc-h2c">{E2("Especiales", "Specials")} <em className="lc-ln">{E2("si quieres", "optional")}</em></h2>
            <p className="lc-gris">{E2("Lo que ofreces esa noche. Con hora, los vecinos ven cuánto le queda.", "What you offer that night. With a time, neighbors see how long is left.")}</p>
            {f.esp.map((x, i) => (
              <div key={i} className="lc-esp1">
                <label className="lc-campo"><b>{E2(`Especial ${i + 1}`, `Special ${i + 1}`)}</b><input value={x.es} aria-label={E2(`Especial ${i + 1}`, `Special ${i + 1}`)} placeholder={i === 0 ? E2("Ej.: Alitas 2×1", "E.g. 2-for-1 wings") : E2("Otro especial", "Another special")} onChange={(e) => up({ esp: f.esp.map((y, j) => (j === i ? { ...y, es: e.target.value.slice(0, 80) } : y)) })} /></label>
                <div className="lc-esph">
                  <select value={x.hasta == null ? "" : String(x.hasta)} aria-label={E2(`Hasta qué hora · especial ${i + 1}`, `Until what time · special ${i + 1}`)} onChange={(e) => up({ esp: f.esp.map((y, j) => (j === i ? { ...y, hasta: e.target.value === "" ? null : Number(e.target.value) } : y)) })}>
                    <option value="">{E2("Toda la noche", "All night")}</option>{c.hastas.map((h) => <option key={h} value={h}>{E2(`Hasta las ${hora(h)}`, `Until ${hora(h)}`)}</option>)}</select>
                  <button type="button" className="lc-lnk" onClick={() => up({ esp: f.esp.filter((_, j) => j !== i) })}>{E2("Quitar", "Remove")}</button>
                </div>
              </div>))}
            {f.esp.length < 6 ? <button type="button" className="lc-lnk" onClick={() => up({ esp: [...f.esp, { es: "", hasta: null }] })}><Ic n="mas" s={18} />{E2("Agregar especial", "Add special")}</button> : null}
          </section>
          <div className="lc-solo lc-mt"><h2 className="lc-h2c">{E2("Así lo ven los vecinos", "How neighbors see it")}</h2>{Vista}{Resumen}</div>
          {miss.length ? <div role="alert" ref={verLista} className="lc-caja"><h3>{E2("Te falta", "Still needed")}</h3>{miss.map((t) => <p key={t} className="lc-gris">{t}</p>)}</div> : null}
          {error ? <p role="alert" ref={verAviso} className="lc-err">{error}</p> : null}
        </div>
        <aside className="lc-lado lc-evsum"><h2>{E2("Así lo ven los vecinos", "How neighbors see it")}</h2>{Vista}{Resumen}{boton}<p className="lc-gris lc-leg">{c.revS}</p></aside>
      </div>
    )}
    {!sent ? <div className="lc-barra lc-solo">{boton}<p className="lc-gris lc-fal">{c.revS}</p></div> : null}
  </div></div>;
}
