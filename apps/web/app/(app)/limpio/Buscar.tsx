"use client";
/* 30 dic (LV, MF) · Buscar nuevo del cliente, del dibujo aprobado: la barra con volver, explorar, las sugerencias, los resultados y la voz. La lógica es la de Buscar.tsx (../buscar/usar-buscar.ts). */
import { volverAntes } from "@/lib/volver-atras";
import { fotoFondo } from "@tolatino/ui";
import "@tolatino/ui/limpio-lista.css";
import "@tolatino/ui/limpio-buscar.css";
import { enFrase, Ic } from "@tolatino/ui/limpio-cliente";
import Link from "next/link";
import { useEffect, useId, useRef, useState, type KeyboardEvent as Tecla, type ReactNode } from "react";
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
  /* Las flechas del teclado, como en el desplegable de siempre: 0 es «Buscar …» y después las filas en el orden en que se ven. El foco no sale de la caja. */
  const lista = useId(), [hl, setHl] = useState(-1), hay = voz === "no" && verSugerencias && !!sug;
  const filas = sug ? secciones.flatMap((s) => sug.filas.filter((x) => x.seccion === s)) : [];
  useEffect(() => setHl(-1), [sug, hay]);
  useEffect(() => { if (hl >= 0) document.getElementById(`${lista}-${hl}`)?.scrollIntoView({ block: "nearest" }); }, [hl, lista]);
  const opcion = (i: number) => ({ id: `${lista}-${i}`, role: "option" as const, "aria-selected": hl === i });
  const tecla = (e: Tecla) => {
    if (e.nativeEvent.isComposing) return;
    if (e.key === "Escape") { setQ(v.q); inRef.current?.blur(); return; }
    if (!hay) return;
    if (e.key === "ArrowDown") { e.preventDefault(); setHl((h) => Math.min(filas.length, h + 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setHl((h) => Math.max(0, h - 1)); }
    else if (e.key === "Enter" && hl > 0 && filas[hl - 1]) { e.preventDefault(); ir(filas[hl - 1]!.href); }
  };
  const X = v.explorar;
  const AVISO = E2("Tu voz la convierte en texto el reconocimiento de tu teléfono o de tu navegador (Apple o Google la procesan en sus servidores), no To'Latino. A To'Latino solo llega el texto que buscas. Lo apagas cuando quieras en Mi cuenta › Ajustes › Privacidad.", "Your phone's or browser's speech recognition turns your voice into text (Apple or Google process it on their servers), not To'Latino. To'Latino only gets the text you search. Turn it off anytime in My account › Settings › Privacy.");

  return (
    <div data-lc="" data-pantalla="APP-BUSCAR" className="lc-pag lc-bq">
      <div className="lc-bq-cab">
        <button type="button" className="lc-red" aria-label={E2("Volver", "Back")} onClick={() => volverAntes(router, "/")}><Ic n="atras" /></button>
        <form className="lc-bq-caja" role="search" onSubmit={(e) => { e.preventDefault(); buscar(q); }}>
          <Ic n="lupa" s={20} />
          <input data-foco="caja" ref={inRef} value={q} onChange={(e) => setQ(e.target.value.slice(0, 120))} onFocus={() => setFoco(true)} onBlur={() => setTimeout(() => { if (document.activeElement !== inRef.current) setFoco(false); }, 150)}
            onKeyDown={tecla} role="combobox" aria-autocomplete="list" aria-expanded={hay} aria-controls={hay ? lista : undefined} aria-activedescendant={hay && hl >= 0 ? `${lista}-${hl}` : undefined} placeholder={v.cat ? placeholder : E2("Negocio, plato o servicio", "Business, dish or service")} enterKeyHint="search" autoComplete="off" aria-label={t.search} />
          {q ? <button type="button" aria-label={t.clear} onClick={() => { setQ(""); inRef.current?.focus(); }}><Ic n="x" s={18} /></button>
            : mic ? <button type="button" aria-label={E2("Buscar hablando", "Search by voice")} onClick={hablar}><Ic n="mic" s={20} /></button> : null}
        </form>
      </div>
      <div className="lc-bq-cuerpo">
        {v.cat ? <button type="button" className="lc-chip lc-bq-alcance" data-si="" aria-label={`${E2("Quitar", "Remove")} ${v.cat.label}`} onClick={() => ir(`${ruta}${v.q ? `?q=${encodeURIComponent(v.q)}` : ""}`)}>{v.cat.label}<Ic n="x" s={15} /></button> : null}
        {voz === "escuchando" ? <div className="lc-bq-oye" role="status" data-voz={voz}><i /><i /><i /><b>{E2("Te escucho", "Listening")}</b><button type="button" className="lc-lnk" onClick={cancelarVoz}>{E2("Parar", "Stop")}</button></div>
          : voz !== "no" ? <div className="lc-bq-voz" data-voz={voz}><h2 role="status">{voz === "sin" ? t.vozNo : E2("Buscar hablando", "Search by voice")}</h2>
            {voz === "aviso" ? <><p data-aviso-voz="1">{AVISO}</p><button type="button" className="lc-gde" onClick={aceptarVoz}>{E2("Activar y hablar", "Turn on and speak")}</button></> : null}
            <button type="button" className="lc-b2" onClick={cancelarVoz}>{voz === "aviso" ? E2("Ahora no", "Not now") : t.cancel}</button></div>
          : verSugerencias && sug ? (
          <div data-screen-label="APP-BUSCAR · sugerencias" onMouseDown={(e) => e.preventDefault()}>
            {sug.peligro ? <PeligroLimpio p={sug.peligro} es={es} onIr={ir} /> : null}
            {sug.intenciones.length > 0 ? <div className="lc-bq-ente"><span>{llano(t.und)}</span>{sug.intenciones.map((l) => <i key={l} className="lc-chip">{enFrase(l)}</i>)}</div> : null}
            <div id={lista} role="listbox" aria-label={E2("Sugerencias", "Suggestions")}>
            <button type="button" className="lc-bq-fp" {...opcion(0)} onClick={() => buscar(q)}>
              <span className="lc-bq-foto" data-ic=""><Ic n="lupa" /></span>
              <span><span className="lc-bq-tit"><b>{f(t.ir, { q: q.trim() })}{v.cat ? f(t.irEn, { x: v.cat.label }) : ""}</b></span><small>{llano(conteoGo)}</small></span><Ic n="sig" s={20} />
            </button>
            {secciones.map((s) => (
              <section key={s} role="group" aria-label={llano(s)}><h2 className="lc-bq-h2" role="presentation">{llano(s)}</h2>
                {filas.map((x, i) => (x.seccion !== s ? null :
                  <button key={i} type="button" className="lc-bq-fp" {...opcion(i + 1)} onClick={() => ir(x.href)}>
                    {x.image ? <span className="lc-bq-foto" style={{ backgroundImage: fotoFondo(x.image, 96) }} /> : <span className="lc-bq-foto" data-ic=""><Ic n="lupa" /></span>}
                    <span><span className="lc-bq-tit"><Partes p={x.parts} /></span><small>{metaSug(x.kind, x.meta)}</small></span>
                    {x.right ? <b style={{ color: x.rightColor ?? undefined }}>{enFrase(x.right)}</b> : <Ic n="sig" s={20} />}
                  </button>))}
              </section>))}
            </div>
          </div>
        ) : R ? <Resultados v={v} B={B} gente={gente} />
          : X ? (
            <div data-screen-label="APP-BUSCAR · explorar">
              <div className="lc-oculto"><small>{enFrase(f(t.ebCity, { C: v.ciudad }))}</small><h1>{t.hero}</h1><p className="lc-gris">{t.heroSub}</p></div>
              {rec.length > 0 ? <>
                <div className="lc-st"><h2 className="lc-bq-h2">{E2("Lo último que buscaste", "Your recent searches")}</h2><button type="button" className="lc-lnk" onClick={borrarRecientes}>{E2("Borrar", "Clear")}</button></div>
                <div className="lc-bq-sug">{rec.slice(0, 5).map((x) => (
                  <div key={x}><button type="button" onClick={() => buscar(x)}><Ic n="hora" s={19} /><span>{x}</span></button>
                    <button type="button" className="lc-red" aria-label={`${E2("Quitar", "Remove")} ${x}`} onClick={() => quitarReciente(x)}><Ic n="x" s={17} /></button></div>))}</div>
              </> : null}
              <h2 className="lc-bq-h2">{E2("Escribe como hablas", "Type like you talk")}</h2>
              <div className="lc-bq-sug">{X.ejemplos.slice(0, 3).map((x) => (
                <button key={x.t} type="button" onClick={() => buscar(x.t)}><Ic n="lupa" s={18} />{x.t}</button>))}</div>
              {X.tendencias.length >= 3 ? <>
                <h2 className="lc-bq-h2">{E2(`Lo más buscado en ${v.ciudad}`, `Most searched in ${v.ciudad}`)}</h2>
                <div className="lc-bq-opps">{X.tendencias.slice(0, 6).map((x) => (
                  <button key={x.q} type="button" className="lc-opp" onClick={() => buscar(x.q)}>{x.q}</button>))}</div>
              </> : null}
              <h2 className="lc-bq-h2">{E2("Categorías", "Categories")}</h2>
              <nav className="lc-cats lc-bq-cats" data-en4="" aria-label={t.cats}>
                {X.cats.slice(0, 7).map((c) => <Link key={c.slug} href={`/c/${c.slug}`} prefetch={false}><span aria-hidden="true">{iconos[c.slug]}</span>{c.l}</Link>)}
                <Link href="/negocios" prefetch={false}><span className="lc-mast"><Ic n="mas" s={24} /></span>{E2("Todas (17)", "All (17)")}</Link>
              </nav>
            </div>
          ) : null}
      </div>
      {fallo}
    </div>);
}
