"use client";
/* 30 dic (MF) · APP-EVT-LISTING en la app nueva (cliente.limpio). Qué se puede hacer, los textos, los precios, los enlaces de compra y las acciones los decide FichaEvento.tsx;
   aquí solo se pinta: la foto, el título, el aviso de estado, cuándo y dónde, fechas, personas, boletos y mesas, especiales, programa, fotos, mapa, quién lo organiza, antes de ir y lo parecido.
   Teléfono: la barra de abajo. Computadora: la columna de la derecha. */
import "@tolatino/ui/limpio-eventos.css";
import "@tolatino/ui/limpio-evento.css";
import { Foto, fotoFondo } from "@tolatino/ui";
import { Ic, Verificado, type TrazoLc } from "@tolatino/ui/limpio-cliente";
import { enFrase } from "./frase";
import { Cantidad, Pildora } from "@tolatino/ui/limpio-mas";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { MiniMapa } from "@/app/_dir/MiniMapa";
import { dinero, diaCorto, hora } from "@/lib/evt-comun";
import { quedan as quedanEsp } from "@/lib/eventos-especiales";
import { dosIdiomas } from "@/lib/dos-idiomas";
import type { CtxFicha } from "../[slug]/FichaEvento";
import { AficheE, Corazon, TarjetaEvento } from "./TarjetaEvento";

const ICO: Record<string, TrazoLc> = { calendar: "cal", pin: "pin", users: "gente", info: "ayu" };

export function FichaLimpia(c: CtxFicha) {
  const { f, es, barra, pend } = c, E2 = (a: string, b: string) => dosIdiomas(es, a, b), L = (x: { es: string; en: string }) => (es ? x.es : x.en || x.es);
  const router = useRouter();
  // El precio con cargos incluidos se dice una sola vez: junto a los boletos.
  const junto = !f.free && c.tiposV.length > 0 && (c.abierta || !c.aviso);
  const tix = !f.free, agotado = c.lista && !c.abierta;
  const Barra = (
    <div className="lc-evl">
      <span><b>{barra.p}</b><small>{enFrase(barra.s)}</small></span>
      {barra.alt ? <button type="button" className="lc-b2" onClick={barra.alt.on}>{barra.alt.t}</button> : null}
      <button type="button" className={barra.activo ? "lc-gde" : "lc-b2"} disabled={pend} onClick={() => barra.on?.()}>{pend ? E2("Un momento…", "One moment…") : barra.cta}</button>
    </div>);
  const pills = [f.hoy && !f.pasado ? <Pildora key="h" c="vi">{E2("Hoy", "Today")}</Pildora> : null, agotado ? <Pildora key="a" c="ro">{E2("Agotado", "Sold out")}</Pildora> : null,
    ...c.tags.map((x) => <Pildora key={x} c={/FAMILIA|FAMILY|NIÑOS|CHILD|GRATIS|FREE/.test(x) ? "ok" : undefined}>{x.charAt(0) + x.slice(1).toLowerCase()}</Pildora>)].filter(Boolean);
  const lineaTexto = enFrase(c.linea);
  return (
    <div data-lc=""><div className="lc-pag lc-evdt" data-pantalla="APP-EVT-LISTING" data-screen-label="APP-EVT-LISTING" data-tema={f.dark ? "oscuro" : "claro"}>
      <div className="lc-evf0">
        <div className="lc-foto1"><AficheE src={f.img} ancho={800} urgente alt="" /></div>
        <div className="lc-flotb">
          <button type="button" className="lc-red" aria-label={E2("Volver a Eventos", "Back to Events")} onClick={() => router.push("/eventos")}><Ic n="atras" /></button><i />
          <button type="button" className="lc-red" aria-label={E2("Compartir", "Share")} onClick={c.compartir}><Ic n="comp" s={21} /></button>
          <Corazon className="lc-red lc-corr" on={c.saved} al={c.guardar} titulo={f.title} es={es} />
        </div>
        {f.mio.rsvp ? <span className="lc-queda lc-vas" data-cl="">{f.mio.rsvp.party > 1 ? E2(`Vas, ${f.mio.rsvp.party}`, `Going, ${f.mio.rsvp.party}`) : E2("Vas", "Going")}</span> : null}
      </div>
      <div className="lc-dosc">
        <div>
          <div className="lc-evt1">
            <p className="lc-opps">{pills}</p>
            <h1>{f.title.replace(/ · /g, "\u00a0· ")}</h1>
            <Link href={`/n/${f.org.id}`} className="lc-lnk lc-evo">{f.org.name}{f.org.verified ? <Verificado l={E2("Verificado", "Verified")} /> : null}</Link>
          </div>
          {c.st ? <div className="lc-evav lc-yap" data-screen-label="Ficha del evento · estado" role="status"><p><b>{c.st.t}.</b> {c.st.s}</p></div> : null}
          <div className="lc-gru">
            {c.rows.map((r) => {
              const x = <><span className="lc-cir"><Ic n={ICO[r.ic] ?? "sig"} /></span><span className="lc-fct"><b>{r.ic === "calendar" ? enFrase(f.rango ?? f.dia) : r.t}</b><small>{r.ic === "calendar" ? `${hora(f.h0)} – ${hora(f.h1)}. ${r.s}` : r.ic === "pin" && f.mi != null ? `${r.s}, ${E2(`a ${f.mi} mi`, `${f.mi} mi away`)}` : r.s.replaceAll(" · ", ", ")}</small></span>{r.link ? <span className="lc-b2">{enFrase(r.link)}</span> : null}</>;
              return r.on ? <button key={r.ic + r.t} type="button" className="lc-fcon" onClick={r.on}>{x}</button> : <div key={r.ic + r.t} className="lc-fcon">{x}</div>;
            })}
          </div>
          {!f.pasado && !junto ? <p className="lc-gris lc-baj lc-evlin">{lineaTexto}</p> : null}

          {f.fechas.length > 1 ? <div data-screen-label="Ficha del evento · fechas">
            <h2 className="lc-h2c">{f.serie ? enFrase(`${E2("FECHAS · ", "DATES · ")}${f.serie.toUpperCase()}`) : E2("Escoge la fecha", "Pick a date")}</h2>
            <p className="lc-gris lc-baj">{tix ? E2("Cada fecha tiene sus boletos.", "Each date has its own tickets.") : E2("Dices que vas a la fecha que elijas.", "You RSVP for the date you pick.")}</p>
            <div className="lc-opps">{f.fechas.map((x) => <button key={x.id} type="button" className={`lc-opp${x.on ? " lc-si" : ""}`} aria-pressed={x.on} onClick={() => !x.on && router.push(`/eventos/${f.slug}?fecha=${x.id}`)}>{enFrase(x.l)}</button>)}</div>
          </div> : null}

          {f.dias.length > 1 ? <div data-screen-label="Ficha del evento · días y horario">
            <h2 className="lc-h2c">{E2("Días y horario", "Days and hours")}</h2>
            {f.entry === "rsvp" ? <p className="lc-gris lc-baj">{E2("Dices que vas al día que elijas.", "You RSVP for the day you pick.")}</p> : null}
            {f.dias.map((x) => (f.entry === "rsvp"
              ? <button key={x.id} type="button" className={`lc-kv lc-ry lc-diar${x.on ? " lc-si" : ""}`} aria-pressed={x.on} onClick={() => !x.on && router.push(`/eventos/${f.slug}?fecha=${x.id}`)}><span>{x.l}</span><b>{x.s}</b></button>
              : <div key={x.id} className="lc-kv lc-ry"><span>{x.l}</span><b>{x.s}</b></div>))}
          </div> : null}

          {c.personas && f.free ? <Personas p={c.personas} es={es} pend={pend} /> : null}
          {f.free ? <div data-screen-label="Ficha del evento · RSVP" className="lc-caja"><h3>{c.freeT}</h3><p className="lc-gris">{c.freeS}</p></div> : null}

          {tix && c.tiposV.length ? <div data-screen-label="Ficha del evento · boletos">
            <h2 className="lc-h2c">{L(f.F.f.tkL)}</h2>
            {c.tiposV.map((b) => {
              const fuera = !f.pasado && b.quedan === 0;
              return <div key={b.n} className={`lc-bfi${fuera ? " lc-ag" : ""}`}><span><b>{b.n}</b>{b.s || b.vale ? <small>{b.s || b.vale}</small> : null}
                {!f.pasado && b.quedan >= 0 && b.quedan <= 20 ? <small className="lc-cer">{b.quedan ? E2(`Quedan ${b.quedan}`, `${b.quedan} left`) : E2("Agotado", "Sold out")}</small> : null}</span><b>{dinero(b.p)}</b></div>;
            })}
            {!f.pasado ? <p className="lc-gris lc-baj">{c.abierta ? E2("El precio que ves es el que pagas: cargos incluidos.", "The price you see is what you pay: fees included.") : c.aviso || E2("El precio que ves es el que pagas: cargos incluidos.", "The price you see is what you pay: fees included.")}</p> : null}
            {c.lista ? <p data-screen-label="Ficha del evento · lista de espera" className="lc-gris lc-baj">{c.espera === "offered" ? E2("Se liberó un lugar: lo guardamos a tu nombre. Págalo antes de que se acabe tu tiempo o pasa a la siguiente persona.", "A spot opened up: we hold it in your name. Pay before your time runs out or it goes to the next person.") : E2(`Se agotó. Anótate: si alguien cancela, el lugar es para la lista en orden de llegada y te lo guardamos ${f.espera!.min} min.`, `Sold out. Join the list: if someone cancels, the spot goes to the list in order and we hold it ${f.espera!.min} min for you.`)}</p> : null}
            {c.lista && c.personas ? <Personas p={c.personas} es={es} pend={pend} /> : null}
          </div> : null}

          {c.mesasV.length ? <div data-screen-label="Ficha del evento · mesas">
            <h2 className="lc-h2c">{E2("Mesas", "Tables")} <em className="lc-ln">{E2("se venden una sola vez", "each sold only once")}</em></h2>
            {c.mesasV.map((m) => <div key={m.z} className={`lc-bfi${m.quedan === 0 ? " lc-ag" : ""}`}><span><b>{m.z}</b><small>{E2(`${m.seats} personas, incluye sus entradas, consumo mínimo ${dinero(m.min)}`, `${m.seats} people, entry included, minimum spend ${dinero(m.min)}`)}</small>
              {m.quedan === 0 ? <small className="lc-cer">{E2("Agotada", "Sold out")}</small> : m.quedan > 0 ? <small>{E2(`Quedan ${m.quedan}`, `${m.quedan} left`)}</small> : null}</span><span className="lc-dep"><b>{dinero(m.dep)}</b><small>{E2("Depósito", "Deposit")}</small></span></div>)}
            <p className="lc-gris lc-baj">{c.mesaNota}</p>
          </div> : null}

          {f.esp.length ? <div data-screen-label="Ficha del evento · especiales">
            <h2 className="lc-h2c">{E2("Especiales", "Specials")}</h2>
            {f.esp.map((x, i) => {
              const q = f.hoy && !f.pasado ? quedanEsp({ t: { es: x.t, en: x.t }, hasta: x.hasta }, c.ahora, f.h0) : null, off = f.pasado || q === 0;
              return <div key={i} className={`lc-kv lc-ry${off ? " lc-acab" : ""}`}><span className="lc-fu">{x.t}{q != null ? <small>{off ? E2("Se acabó", "Ended") : enFrase(E2(`Quedan ${c.resta(q)}`, `${c.resta(q)} left`))}</small> : null}</span><b className={off ? undefined : "lc-abi"}>{x.hasta == null ? E2("Toda la noche", "All night") : E2(`Hasta las ${hora(x.hasta)}`, `Until ${hora(x.hasta)}`)}</b></div>;
            })}
          </div> : null}

          {f.lu.length ? <div data-screen-label="Ficha del evento · programa">
            <h2 className="lc-h2c">{L(f.F.f.luL)}</h2>
            <ol className="lc-lin">{f.lu.map((l, i) => <li key={i} className="lc-si"><small>{enFrase(l.t)}</small><b>{l.who}</b>{l.role ? <small>{l.role}</small> : null}</li>)}</ol>
          </div> : null}

          {f.desc ? <><h2 className="lc-h2c">{E2("De qué se trata", "What it's about")}</h2><p>{f.desc}</p></> : null}
          {f.gal.length ? <div data-screen-label="Ficha del evento · fotos"><h2 className="lc-h2c">{L(f.F.f.galL)}</h2><div className="lc-riel lc-evr">{f.gal.map((x) => <Foto key={x} src={x} alt="" ancho={360} />)}</div></div> : null}
          {c.van ? <p className="lc-gris lc-baj lc-van">{`${c.van} · ${E2("de To’Latino", "from To’Latino")}`.replace(" · ", ", ")}</p> : null}
          {!f.zona && f.lat != null && f.lng != null ? <div className="lc-mapn lc-evm"><MiniMapa centro={[f.lat, f.lng]} z={16} etiqueta="" al={c.llegar ?? undefined} /></div> : null}

          <h2 className="lc-h2c">{E2("Quién lo organiza", "Organized by")}</h2>
          <Link href={`/n/${f.org.id}`} className="lc-fcon lc-neb" aria-label={E2("Ver negocio", "View business")}>
            <span className="lc-cir" aria-hidden="true"><b>{f.org.ini}</b></span>
            <span><span className="lc-tn"><b>{f.org.name}</b>{f.org.verified ? <Verificado l={E2("Verificado", "Verified")} /> : null}</span><small>{f.org.verified ? E2("Negocio verificado, organiza", "Verified business, organizer") : E2("Organizador en To’Latino", "Organizer on To’Latino")}</small></span>
            <span className="lc-b2">{E2("Ver", "View")}</span>
          </Link>

          {c.antes.length ? <div data-screen-label="Ficha del evento · antes de ir"><h2 className="lc-h2c">{E2("Antes de ir", "Before you go")}</h2><ul className="lc-regl lc-pun">{c.antes.map((x) => <li key={x}>{x}</li>)}</ul></div> : null}
          <div className="lc-caja"><h3>{E2("Si algo cambia: la política de este evento", "If something changes: this event's policy")}</h3><p className="lc-gris">{c.pol}</p></div>
        </div>
        <aside className="lc-lado lc-evlado" data-screen-label="Ficha del evento · columna">
          <h2>{enFrase(f.rango ?? f.dia)}</h2><p className="lc-gris">{hora(f.h0)} – {hora(f.h1)}, {f.venue}</p>{Barra}
          {tix ? <p className="lc-gris lc-leg">{E2("En la puerta no se venden boletos: tu código es la entrada.", "No tickets are sold at the door: your code is your entry.")}</p> : null}
        </aside>
      </div>
      {f.rel.length ? <section className="lc-sec" data-screen-label="Ficha del evento · te puede gustar">
        <div className="lc-st"><h2>{E2("Te puede gustar", "You may also like")}</h2><Link href="/eventos" className="lc-lnk">{E2("Ver todo", "See all")}</Link></div>
        <div className="lc-crts lc-otr">{f.rel.map((x) => <TarjetaEvento key={x.fecha} k={x} es={es} hoy="" on={c.otros.on[x.id] ?? x.saved} alGuardar={() => void c.otros.toggle(x.id)} />)}</div>
      </section> : null}
      <div className="lc-barra lc-solo" data-screen-label="Ficha del evento · barra">{Barra}</div>
      {c.toastEl}
    </div></div>);
}

/* «¿Cuántos van?»: quitar y agregar, sin pasar de lo que cabe (el servidor decide igual). */
function Personas({ p, es, pend }: { p: NonNullable<CtxFicha["personas"]>; es: boolean; pend: boolean }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  let tope = 1; for (let n = 1; n <= p.max; n++) if (p.cabe(n)) tope = n;
  return <div aria-busy={pend || undefined}><h2 className="lc-h2c">{E2("¿Cuántos van?", "How many are going?")}</h2>
    <div className="lc-cua"><Cantidad q={p.valor} min={pend ? p.valor : 1} max={pend ? p.valor : tope} on={p.elegir} menos={E2("Uno menos", "One fewer")} mas={E2("Uno más", "One more")} l={E2("Personas", "People")} /><small className="lc-gris">{p.nota}</small></div></div>;
}

/* La ficha de un evento cancelado (mismos textos que la de siempre; no se indexa). */
export function FichaCancelada({ x, es }: { x: { title: string; org: string; dia: string; h0: number; motivo: string; tix: boolean; img: string | null }; es: boolean }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  return (
    <div data-lc=""><div className="lc-pag lc-evdt" data-pantalla="APP-EVT-LISTING" data-screen-label="Ficha del evento · cancelado">
      <div className="lc-evf0">
        <div className="lc-foto1 lc-cancel">{x.img ? <div role="img" aria-label={x.title} style={{ width: "100%", height: "100%", background: `${fotoFondo(x.img, 540)} center/cover` }} /> : <AficheE src={null} />}</div>
        <div className="lc-flotb"><Link href="/eventos" className="lc-red" aria-label={E2("Eventos", "Events")}><Ic n="atras" /></Link></div>
      </div>
      <div className="lc-evpu">
        <div className="lc-evt1">
          <p className="lc-opps"><Pildora c="ro">{E2("Cancelado", "Cancelled")}</Pildora></p>
          <h1 className="lc-tachado">{x.title}</h1>
          <p className="lc-gris">{x.org}, {enFrase(diaCorto(x.dia, es))}, {hora(x.h0)}</p>
        </div>
        <div role="alert" className="lc-evav lc-yap"><p><b>{E2("Evento cancelado", "Event cancelled")}.</b> {`${x.motivo}. ${x.tix ? E2("Si compraste, te devolvemos todo en 3–5 días hábiles. No tienes que hacer nada.", "If you bought, you get everything back in 3–5 business days. Nothing to do.") : E2("Si ibas, no tienes que hacer nada.", "If you were going, nothing to do.")}`}</p></div>
        <Link href="/eventos" className="lc-gde">{E2("Ver otros eventos", "See other events")}</Link>
      </div>
    </div></div>);
}
