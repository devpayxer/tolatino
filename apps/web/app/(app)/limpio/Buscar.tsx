"use client";
/* 30 dic (LV, MF) · Buscar nuevo del cliente, del dibujo aprobado: la barra con volver, explorar, las sugerencias, los resultados y la voz. La lógica es la de Buscar.tsx (../buscar/usar-buscar.ts). */
import { fotoFondo } from "@tolatino/ui";
import "@tolatino/ui/limpio-lista.css";
import "@tolatino/ui/limpio-buscar.css";
import { bajito, enFrase, Hoja, Ic } from "@tolatino/ui/limpio-cliente";
import Link from "next/link";
import { useEffect, useRef, type ReactNode } from "react";
import { dosIdiomas } from "@/lib/dos-idiomas";
import type { VistaBuscar } from "../buscar/Buscar";
import { usarTeclado } from "../buscar/teclado";
import { useBuscar } from "../buscar/usar-buscar";
import { llano, metaSug, Partes, PeligroLimpio } from "./BuscarFilas";
import { Resultados } from "./BuscarResultados";

export type BuscarNuevoProps = { v: VistaBuscar; iconos: Record<string, ReactNode>; gente: ReactNode };

export function BuscarNuevo({ v, iconos, gente }: BuscarNuevoProps) {
  const inRef = useRef<HTMLInputElement>(null);
  const B = useBuscar(v, inRef);
  const { router, ruta, t, f, q, setQ, setFoco, sug, rec, quitarReciente, borrarRecientes, buscar, fallo, voz, mic, hablar, aceptarVoz, cancelarVoz, placeholder, verSugerencias, R, es, E2, conteoGo, secciones } = B;
  useEffect(() => {
    const { tomar, evento } = usarTeclado(inRef);
    tomar();
    window.addEventListener(evento, tomar);
    return () => window.removeEventListener(evento, tomar);
  }, []);
  const ir = (h: string) => router.push(h);
  const X = v.explorar;

  return (
    <div data-lc="" data-pantalla="APP-BUSCAR" className="lc-pag lc-bq">
      <div className="lc-bq-cab">
        <button type="button" className="lc-red" aria-label={E2("Volver", "Back")} onClick={() => router.back()}><Ic n="atras" /></button>
        <form className="lc-bq-caja" role="search" onSubmit={(e) => { e.preventDefault(); buscar(q); }}>
          <Ic n="lupa" s={20} />
          <input data-foco="caja" ref={inRef} value={q} onChange={(e) => setQ(e.target.value.slice(0, 120))} onFocus={() => setFoco(true)} onBlur={() => setTimeout(() => setFoco(false), 150)}
            onKeyDown={(e) => { if (e.key === "Escape") { setQ(v.q); inRef.current?.blur(); } }} placeholder={v.cat ? placeholder : E2("Negocio, plato o servicio", "Business, dish or service")} enterKeyHint="search" autoComplete="off" aria-label={t.search} />
          {q ? <button type="button" aria-label={t.clear} onClick={() => { setQ(""); inRef.current?.focus(); }}><Ic n="x" s={18} /></button>
            : mic ? <button type="button" aria-label={E2("Buscar con la voz", "Search by voice")} onClick={hablar}><Ic n="mic" s={20} /></button> : null}
        </form>
      </div>
      <div className="lc-bq-cuerpo">
        {v.cat ? <button type="button" className="lc-chip lc-bq-alcance" data-si="" aria-label={`${E2("Quitar", "Remove")} ${v.cat.label}`} onClick={() => ir(`${ruta}${v.q ? `?q=${encodeURIComponent(v.q)}` : ""}`)}>{v.cat.label}<Ic n="x" s={15} /></button> : null}
        {verSugerencias && sug ? (
          <div data-screen-label="APP-BUSCAR · sugerencias" onMouseDown={(e) => e.preventDefault()}>
            {sug.peligro ? <PeligroLimpio p={sug.peligro} es={es} onIr={ir} /> : null}
            {sug.intenciones.length > 0 ? <div className="lc-bq-ente"><span>{llano(t.und)}</span>{sug.intenciones.map((l) => <i key={l} className="lc-chip">{enFrase(l)}</i>)}</div> : null}
            <button type="button" className="lc-bq-fp" onClick={() => buscar(q)}>
              <span className="lc-bq-foto" data-ic=""><Ic n="lupa" /></span>
              <span><span className="lc-bq-tit"><b>{f(t.ir, { q: q.trim() })}{v.cat ? f(t.irEn, { x: v.cat.label }) : ""}</b></span><small>{llano(conteoGo)}</small></span><Ic n="sig" s={20} />
            </button>
            {secciones.map((s) => (
              <section key={s}><h2 className="lc-bq-h2">{llano(s)}</h2>
                {sug.filas.filter((x) => x.seccion === s).map((x, i) => (
                  <button key={i} type="button" className="lc-bq-fp" onClick={() => ir(x.href)}>
                    {x.image ? <span className="lc-bq-foto" style={{ backgroundImage: fotoFondo(x.image, 96) }} /> : <span className="lc-bq-foto" data-ic=""><Ic n="lupa" /></span>}
                    <span><span className="lc-bq-tit"><Partes p={x.parts} /></span><small>{metaSug(x.kind, x.meta)}</small></span>
                    {x.right ? <b style={{ color: x.rightColor ?? undefined }}>{enFrase(x.right)}</b> : <Ic n="sig" s={20} />}
                  </button>))}
              </section>))}
          </div>
        ) : R ? <Resultados v={v} B={B} gente={gente} />
          : X ? (
            <div data-screen-label="APP-BUSCAR · explorar">
              <div className="lc-oculto"><small>{enFrase(f(t.ebCity, { C: v.ciudad }))}</small><h1>{t.hero}</h1><p className="lc-gris">{t.heroSub}</p></div>
              {rec.length > 0 ? <>
                <div className="lc-st"><h2 className="lc-bq-h2">{t.recent}</h2><button type="button" className="lc-lnk" onClick={borrarRecientes}>{t.clear}</button></div>
                <div className="lc-bq-sug">{rec.slice(0, 6).map((x) => (
                  <div key={x}><button type="button" onClick={() => buscar(x)}><Ic n="hora" s={19} /><span>{x}</span></button>
                    <button type="button" className="lc-red" aria-label={`${E2("Quitar", "Remove")} ${x}`} onClick={() => quitarReciente(x)}><Ic n="x" s={17} /></button></div>))}</div>
              </> : null}
              <h2 className="lc-bq-h2">{t.talk}</h2><p className="lc-gris">{t.talkSub}</p>
              <div className="lc-bq-sug" data-dos="">{X.ejemplos.map((x) => (
                <button key={x.t} type="button" onClick={() => buscar(x.t)}><Ic n="lupa" s={18} /><span>{x.t}<small>{x.chips.map((c) => enFrase(c.l)).join(", ")}</small></span></button>))}</div>
              {X.tendencias.length >= 3 ? <>
                <div className="lc-st"><h2 className="lc-bq-h2">{f(t.trend, { c: v.ciudad })}</h2><small>{enFrase(t.week)}</small></div>
                <div className="lc-bq-opps">{X.tendencias.map((x, i) => (
                  <button key={x.q} type="button" className="lc-opp" onClick={() => buscar(x.q)}><small>{i + 1}</small>{x.q}{x.cat ? <small>{bajito(x.cat.toUpperCase())}</small> : null}</button>))}</div>
              </> : null}
              <h2 className="lc-bq-h2">{t.cats}</h2>
              <nav className="lc-cats lc-bq-cats" data-todas="" aria-label={t.cats}>
                {X.cats.map((c) => <Link key={c.slug} href={`/c/${c.slug}`} prefetch={false}><span aria-hidden="true">{iconos[c.slug]}</span><i>{c.l}</i></Link>)}
              </nav>
            </div>
          ) : null}
      </div>
      {voz !== "no" ? (
        <Hoja t={dosIdiomas(es, "Buscar con la voz", "Search by voice")} cerrarL={t.cancel} onCerrar={cancelarVoz} data-voz={voz}>
          <div className="lc-bq-voz">
            {voz === "escuchando" ? <div className="lc-bq-oye" aria-hidden="true"><i /><i /><i /></div> : <span className="lc-bq-mic"><Ic n="mic" s={28} /></span>}
            {voz !== "aviso" ? <h2 role="status">{voz === "sin" ? t.vozNo : t.voz}</h2> : null}
            {voz === "escuchando" ? <p>{t.vozSub}</p> : null}
            {voz === "aviso" ? <p data-aviso-voz="1">{E2("Tu voz la convierte en texto el reconocimiento de tu teléfono o de tu navegador (Apple o Google la procesan en sus servidores), no To'Latino. A To'Latino solo llega el texto que buscas. Lo apagas cuando quieras en Mi cuenta › Ajustes › Privacidad.", "Your phone's or browser's speech recognition turns your voice into text (Apple or Google process it on their servers), not To'Latino. To'Latino only gets the text you search. Turn it off anytime in My account › Settings › Privacy.")}</p> : null}
            {voz === "aviso" ? <button type="button" className="lc-gde" onClick={aceptarVoz}><Ic n="mic" s={20} />{E2("Activar y hablar", "Turn on and speak")}</button> : null}
            <button type="button" className="lc-b2" onClick={cancelarVoz}>{voz === "aviso" ? E2("Ahora no", "Not now") : t.cancel}</button>
          </div>
        </Hoja>) : null}
      {fallo}
    </div>);
}
