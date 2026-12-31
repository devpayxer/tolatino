"use client";
/* 30 dic (MF) · APP-EVT-EDITAR en la app nueva (cliente.limpio). El borrador, lo que falta, la foto y el envío son los de publicar/Publicar.tsx; aquí solo se pinta:
   quién lo organiza, el evento, cuándo y dónde, cómo se entra, especiales y, al lado (o al final en el teléfono), cómo lo ven los vecinos. */
import "@tolatino/ui/limpio-eventos.css";
import "@tolatino/ui/limpio-evento.css";
import { CampoCantidad, CampoDinero } from "@tolatino/ui";
import { Ic } from "@tolatino/ui/limpio-cliente";
import { diaLargo } from "./frase";
import { BarraAtras } from "@tolatino/ui/limpio-mas";
import { useRouter } from "next/navigation";
import { verAviso, verLista } from "@/lib/ver-aviso";
import { bi, hora, sumarDias } from "@/lib/evt-comun";
import { cajaCantidad, cajaDinero, centavosDe, LIM_NUM, usd } from "@/lib/dinero-comun";
import { dosIdiomas } from "@/lib/dos-idiomas";
import type { CtxPublicar } from "../publicar/Publicar";
import { AficheE } from "./TarjetaEvento";

/* Cada frase de «falta» de Publicar.tsx, en corto. */
const FALTA: Record<string, string> = {
  "Elige qué negocio lo organiza": "el negocio", "Pick the business hosting it": "the business", "Ponle nombre al evento": "el nombre", "Name the event": "the name", "Elige el tipo": "el tipo", "Pick the type": "the type",
  "Sube el cartel": "el cartel", "Upload the poster": "the poster", "Escribe el lugar y la dirección": "el lugar", "Enter the place and address": "the place", "Escribe el código postal del lugar": "el código postal", "Enter the venue ZIP code": "the ZIP code",
  "Elige cómo se entra": "cómo se entra", "Pick how people get in": "how people get in", "Pon el precio de la entrada": "el precio", "Set the ticket price": "the price", "Pon cuántos caben": "el cupo", "Set the capacity": "the capacity",
};

export function PublicarLimpio(c: CtxPublicar) {
  const { v, es, f, up, O, Fs, F, hoy, ages, miss, error, enviando, subiendo, sent } = c, E2 = (a: string, b: string) => dosIdiomas(es, a, b), router = useRouter();
  const boton = <button type="button" className="lc-gde" disabled={enviando || subiendo} onClick={c.enviar}>{enviando ? E2("Enviando…", "Sending…") : c.ctaL}</button>;
  const tarjeta = (x: typeof f, donde: string) => (
    <article className="lc-crt lc-vis">
      <span className="lc-afo"><AficheE src={x.foto?.url ?? null} ancho={260} /><em>{diaLargo(sumarDias(hoy, x.dia), es, false)}</em></span>
      <b>{x.name.trim() || E2("Nombre del evento", "Event name")}</b><small>{donde}</small>
      <small>{hora(x.h0)}. {x.entrada === "tickets" ? (centavosDe(x.precio) > 0 ? usd(centavosDe(x.precio)) : E2("Precio", "Price")) : x.entrada ? E2("Gratis", "Free") : E2("Entrada", "Entry")}</small>
    </article>);
  const Vista = tarjeta(f, c.whereL);
  // Lo que falta, como el modelo: «Falta el nombre, el tipo, el cartel.» (la lista es la de Publicar.tsx; lo que no es un dato que falta se dice entero).
  const cortos = miss.map((t) => FALTA[t]).filter((t): t is string => !!t).slice(0, 3), enteros = miss.filter((t) => !FALTA[t]);
  const falta = [cortos.length ? `${E2("Falta", "Missing")} ${cortos.join(", ")}.` : "", ...enteros.map((t) => `${t}.`)].filter(Boolean).join(" ");
  const Falta = falta ? <p role="alert" ref={verLista} className="lc-gris lc-fal">{falta}</p> : null;
  const repetido = (n: string) => v.orgs.filter((o) => o.name === n).length > 1; // dos locales con el mismo nombre: la dirección los distingue
  const opc = (on: boolean, t: string, d: string, al: () => void, name: string, off?: boolean) => (
    <label className={`lc-opc lc-gdo${off ? " lc-ag" : ""}`}><input type="radio" name={name} checked={on} onChange={al} /><span><b>{t}</b><small>{d}</small></span></label>);
  const chips = <T,>(l: { k: T; t: string; on: boolean; al: () => void; a?: string }[]) => <div className="lc-opps">{l.map((x) => <button key={String(x.k)} type="button" className={`lc-opp${x.on ? " lc-si" : ""}`} aria-pressed={x.on} aria-label={x.a} onClick={x.al}>{x.t}</button>)}</div>;
  return <div data-lc=""><div className="lc-pag lc-pagr" data-screen-label={`APP-EVT-EDITAR${sent ? " · en revisión" : ""}`}>
    <BarraAtras t={E2("Publica tu evento", "Publish your event")} volver={E2("Volver a Eventos", "Back to Events")} al={c.atras} h1={!sent} />
    {sent ? (
      <div className="lc-reci1 lc-evpu" data-screen-label="Publica tu evento · en revisión">
        <div className="lc-listo"><h1>{sent.publicado ? E2("Tu evento ya está publicado", "Your event is live") : E2("Tu evento está en revisión", "Your event is under review")}</h1>
          <p className="lc-gris">{sent.publicado ? E2("Eres organizador verificado: ya sale en Eventos y en tu página. Lo manejas desde el panel.", "You are a verified organizer: it already shows in Events and on your page. You manage it from the dashboard.")
            : E2(`Contestamos en ${v.revisionH} horas y te avisamos.`, `We answer within ${v.revisionH} hours and let you know.`)}</p></div>
        {tarjeta(sent.f, sent.f.donde === "other" ? sent.f.lugar : v.orgs.find((o) => o.id === sent.org)?.name ?? "")}
        <ol className="lc-lin">
          <li className="lc-si"><b>{E2("Enviado", "Sent")}</b><small>{sent.at}</small></li>
          <li className={sent.publicado ? "lc-si" : undefined}><b>{E2("Lo revisa To'Latino", "To'Latino reviews it")}</b><small>{sent.publicado ? E2("Organizador verificado", "Verified organizer") : E2(`Hasta ${v.revisionH} horas`, `Up to ${v.revisionH} hours`)}</small></li>
          <li className={sent.publicado ? "lc-si" : undefined}><b>{E2("Sale en Eventos", "It shows in Events")}</b><small>{E2("Lo manejas desde tu panel", "You manage it from your dashboard")}</small></li>
        </ol>
        <button type="button" className="lc-gde lc-mt" onClick={c.atras}>{E2("Volver a Eventos", "Back to Events")}</button>
        <button type="button" className="lc-b2 lc-anc" onClick={() => router.push(`/panel/${sent.org}/eventos?det=evt:${sent.id}`)}>{E2("Ver en el panel", "See in the panel")}</button>
      </div>
    ) : (
      <div className="lc-dosc">
        <div className="lc-evpu">
          <p className="lc-gris">{E2("Va incluido en Pro. To'Latino lo revisa antes de publicarlo.", "Included in Pro. To'Latino reviews it before it goes live.")}</p>
          <section data-screen-label="Publica tu evento · quién">
            <h2 className="lc-h2c">{E2("Quién lo organiza", "Who is hosting")}</h2>
            {v.orgs.map((o) => <div key={o.id}>{opc(f.org === o.id, o.name, `${repetido(o.name) ? `${o.addr ?? o.ciudad}. ` : ""}${o.bloqueado ? E2("No puede publicar", "Cannot publish") : o.pro ? E2("Plan Pro", "Pro plan") : E2("Los eventos vienen con Pro", "Events come with Pro")}`, () => up({ org: o.id, fmt: o.formatos.some((x) => x.key === f.fmt) ? f.fmt : null }), "org")}</div>)}
            {!v.yo ? <p className="lc-gris">{E2("Entra para publicar. Así sabemos qué negocio lo organiza.", "Sign in to publish. That way we know which business is hosting.")}</p> : null}
            <button type="button" className="lc-lnk" onClick={() => router.push("/publica")}>{E2("Mi negocio no está aquí", "My business isn't here")}</button>
          </section>

          <section data-screen-label="Publica tu evento · el evento">
            <h2 className="lc-h2c">{E2("El evento", "The event")}</h2>
            <label className="lc-campo"><b>{E2("Nombre", "Name")}</b><input value={f.name} onChange={(e) => up({ name: e.target.value.slice(0, 70) })} placeholder={F ? bi(F.f.ph, es).replace(/^(ej|e\.g)\.:? */i, "") : E2("Noche de merengue en vivo", "Live merengue night")} /></label>
            <h3>{E2("Tipo", "Type")}</h3>
            {Fs.length ? chips(Fs.map((x) => ({ k: x.key, t: bi(x.label, es), on: f.fmt === x.key, al: () => up({ fmt: x.key, h0: x.f.h0, h1: x.f.h0 + x.f.len, puertas: x.f.dr, edad: x.ages.includes(f.edad) ? f.edad : x.f.age0, entrada: f.entrada ?? x.f.entry }) })))
              : <p className="lc-gris">{E2("Elige primero el negocio: cada uno publica sus tipos.", "Pick the business first: each one publishes its own types.")}</p>}
            <h3>{E2("Cartel", "Poster")}</h3>
            <label className="lc-fta lc-car1" style={f.foto ? { border: 0, padding: 0 } : undefined}>
              <input type="file" accept="image/*" aria-label={E2("Subir cartel", "Upload poster")} onChange={(e) => c.subir(e.target.files?.[0])} />
              {f.foto ? <AficheE src={f.foto.url} ancho={130} /> : <><Ic n="img" s={28} />{subiendo ? E2("Subiendo…", "Uploading…") : E2("Subir cartel", "Upload poster")}</>}
            </label>
            <label className="lc-campo"><b>{E2("De qué se trata", "What it's about")}<em className="lc-ln"> {E2("si quieres", "optional")}</em></b>
              <textarea className="lc-tex" rows={3} value={f.desc} onChange={(e) => up({ desc: e.target.value.slice(0, 400) })} placeholder={E2("Quién toca, qué hay de comer, si hay parqueo", "Who plays, what food there is, if there is parking")} /></label>
          </section>

          <section data-screen-label="Publica tu evento · cuándo y dónde">
            <h2 className="lc-h2c">{E2("Cuándo", "When")}</h2>
            <div className="lc-opps lc-pdias">
              {Array.from({ length: 14 }, (_, i) => { const iso = sumarDias(hoy, i), on = f.dia === i; return (
                <button type="button" key={i} className={`lc-opp${on ? " lc-si" : ""}`} aria-pressed={on} aria-label={diaLargo(iso, es)} onClick={() => up({ dia: i })}>{diaLargo(iso, es, false)}</button>); })}
            </div>
            <div className="lc-dosi">
              {([["h0", E2("Empieza", "Starts")], ["h1", E2("Termina", "Ends")]] as const).map(([k, l]) => (
                <label key={k} className="lc-campo"><b>{l}</b><select value={String(f[k])} onChange={(e) => up(k === "h0" ? { h0: Number(e.target.value) } : { h1: Number(e.target.value) })}>{c.horas.map((h) => <option key={h} value={h}>{hora(h)}</option>)}</select></label>))}
            </div>
            <h3>{E2("Abren puertas", "Doors open")}</h3>
            {chips(([0, 30, 60] as const).map((p) => ({ k: p, t: p === 0 ? E2("Al empezar", "At start") : p === 60 ? E2("1 hora antes", "1 hour before") : E2(`${p} min antes`, `${p} min before`), on: f.puertas === p, al: () => up({ puertas: p }) })))}
            <h2 className="lc-h2c">{E2("Dónde", "Where")}</h2>
            <div className="lc-dosb">
              <button type="button" className={f.donde === "own" ? "lc-si" : undefined} aria-pressed={f.donde === "own"} onClick={() => up({ donde: "own" })}>{E2("En tu negocio", "At your business")}<small>{O ? O.addr ?? O.ciudad : E2("La dirección de tu página", "Your page address")}</small></button>
              <button type="button" className={f.donde === "other" ? "lc-si" : undefined} aria-pressed={f.donde === "other"} onClick={() => up({ donde: "other" })}>{E2("En otro lugar", "Somewhere else")}<small>{E2("Salón, parque, iglesia", "Hall, park, church")}</small></button>
            </div>
            {f.donde === "other" ? <>
              <label className="lc-campo"><b>{E2("Nombre del lugar", "Venue name")}</b><input value={f.lugar} aria-label={E2("Nombre del lugar", "Venue name")} placeholder="Salón Quisqueya" onChange={(e) => up({ lugar: e.target.value.slice(0, 60) })} /></label>
              <div className="lc-dosi"><label className="lc-campo"><b>{E2("Dirección", "Address")}</b><input value={f.dir} aria-label={E2("Dirección", "Address")} placeholder="90 E Broad St" onChange={(e) => up({ dir: e.target.value.slice(0, 100) })} /></label>
                <label className="lc-campo"><b>{E2("Código postal", "ZIP code")}</b><input value={f.cp} inputMode="numeric" aria-label={E2("Código postal", "ZIP code")} placeholder="18201" onChange={(e) => up({ cp: e.target.value.replace(/\D/g, "").slice(0, 5) })} /></label></div>
            </> : null}
          </section>

          <section data-screen-label="Publica tu evento · entrada">
            <h2 className="lc-h2c">{E2("Cómo se entra", "How people get in")}</h2>
            {opc(f.entrada === "free", E2("Entrada libre", "Free entry"), E2("Sin lista. Llegan y entran", "No list. They just show up"), () => up({ entrada: "free" }), "ent")}
            {opc(f.entrada === "rsvp", E2("Gratis con lista", "Free with a list"), E2("Los vecinos apartan su lugar", "Neighbors save their spot"), () => up({ entrada: "rsvp" }), "ent")}
            {opc(f.entrada === "tickets", E2("Boletos en la app", "Tickets in the app"), E2("Pagan con tarjeta y entran con código", "They pay by card and get in with a code"), () => up({ entrada: "tickets" }), "ent")}
            {f.entrada === "rsvp" || f.entrada === "tickets" ? (
              <div className={`lc-cifras${f.entrada === "tickets" ? " lc-dosi" : ""}`}>
                {f.entrada === "tickets" ? <CampoDinero {...cajaDinero(E2, { k: E2("Precio", "Price"), val: f.precio, onChange: (x) => up({ precio: x }), ph: "20", cero: false, ...LIM_NUM.boletoVenta })} /> : null}
                <CampoCantidad {...cajaCantidad(E2, { k: E2("Cuántos caben", "How many fit"), val: f.cupo, onChange: (x) => up({ cupo: x }), ph: "100", decimales: 0, cero: false, max: LIM_NUM.boletos.max })} />
              </div>) : null}
            {f.entrada === "tickets" ? <p className="lc-gris lc-baj">{E2(`El vecino paga ${c.precioC ? usd(c.precioC) : "$—"}: el precio que ve es el que paga, cargos incluidos. La comisión de To'Latino sale de lo tuyo. En la puerta no se vende.`, `Neighbors pay ${c.precioC ? usd(c.precioC) : "$—"}: the price they see is what they pay, fees included. To'Latino's fee comes out of your side. No sales at the door.`)}</p> : null}
            <h3>{E2("Edad", "Age")}</h3>
            {chips(ages.map((a) => ({ k: a, t: a ? E2(`Desde ${a}`, `${a} and over`) : E2("Todas", "All"), on: f.edad === a, al: () => up({ edad: a }) })))}
          </section>

          <section data-screen-label="Publica tu evento · especiales">
            <h2 className="lc-h2c">{E2("Especiales", "Specials")} <em className="lc-ln">{E2("si quieres", "optional")}</em></h2>
            {f.esp.map((x, i) => (
              <div key={i} className="lc-esp1">
                <label className="lc-campo"><b>{E2(`Especial ${i + 1}`, `Special ${i + 1}`)}</b><input value={x.es} aria-label={E2(`Especial ${i + 1}`, `Special ${i + 1}`)} placeholder={i === 0 ? E2("Alitas 2 por 1", "2-for-1 wings") : E2("Otro especial", "Another special")} onChange={(e) => up({ esp: f.esp.map((y, j) => (j === i ? { ...y, es: e.target.value.slice(0, 80) } : y)) })} /></label>
                <div className="lc-esph">
                  <select value={x.hasta == null ? "" : String(x.hasta)} aria-label={E2(`Hasta qué hora · especial ${i + 1}`, `Until what time · special ${i + 1}`)} onChange={(e) => up({ esp: f.esp.map((y, j) => (j === i ? { ...y, hasta: e.target.value === "" ? null : Number(e.target.value) } : y)) })}>
                    <option value="">{E2("Toda la noche", "All night")}</option>{c.hastas.map((h) => <option key={h} value={h}>{E2(`Hasta las ${hora(h)}`, `Until ${hora(h)}`)}</option>)}</select>
                  <button type="button" className="lc-lnk" onClick={() => up({ esp: f.esp.filter((_, j) => j !== i) })}>{E2("Quitar", "Remove")}</button>
                </div>
              </div>))}
            {f.esp.length < 6 ? <button type="button" className="lc-lnk" onClick={() => up({ esp: [...f.esp, { es: "", hasta: null }] })}><Ic n="mas" s={18} />{E2("Agregar especial", "Add special")}</button> : null}
          </section>
          <p className="lc-gris lc-leg" data-screen-label="Publica tu evento · si algo cambia">{c.pol.replace("Si cancelas el evento, avisamos", "Si cancelas, avisamos").replace("If you cancel the event, we let", "If you cancel, we let")}</p>
          <div className="lc-solo lc-mt"><h2 className="lc-h2c">{E2("Así lo ven los vecinos", "How neighbors see it")}</h2>{Vista}</div>
          {error ? <p role="alert" ref={verAviso} className="lc-err">{error}</p> : null}
        </div>
        <aside className="lc-lado lc-evsum"><h2>{E2("Así lo ven los vecinos", "How neighbors see it")}</h2>{Vista}{boton}{Falta}</aside>
      </div>
    )}
    {!sent ? <div className="lc-barra lc-solo">{Falta}{boton}</div> : null}
  </div></div>;
}
