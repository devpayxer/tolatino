"use client";
/* 30 dic (MF) · El desplegable del buscador de computadora con el estilo nuevo. La lógica es la de Desplegable.tsx (../buscar/usar-desplegable.ts y ../buscar/voz.ts). */
import "@tolatino/ui/limpio-lista.css";
import "@tolatino/ui/limpio-buscar.css";
import { bajito, enFrase, Ic } from "@tolatino/ui/limpio-cliente";
import * as UI from "@tolatino/ui";
import { fotoFondo } from "@tolatino/ui";
import { useEffect, useRef, type ComponentType, type KeyboardEvent } from "react";
import { dosIdiomas } from "@/lib/dos-idiomas";
import type { AnclaBuscar } from "../buscar/Desplegable";
import { useDesplegable } from "../buscar/usar-desplegable";
import { useVoz } from "../buscar/voz";
import { llano, metaSug, Partes, PeligroLimpio } from "./BuscarFilas";
import { VistaPrevia } from "./DesplegableVista";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { Icon } = UI as unknown as { Icon: ComponentType<any> };

export function DesplegableNuevo({ lang, ancla, ciudad, lugar, ph, phTodo, cat, onClose, onCiudad }: { lang: "es" | "en"; ancla: AnclaBuscar | null; ciudad: string; lugar: string; ph: string; phTodo: string; cat: { slug: string; label: string } | null; onClose: () => void; onCiudad: (r: DOMRect) => void }) {
  const es = lang === "es", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const inRef = useRef<HTMLInputElement>(null), caja = useRef<HTMLDivElement>(null);
  const { q, setQ, hl, setHl, sug, ex, rec, quitarReciente, borrarRecientes, alcance, setAlcance, ir, buscar, filas, secciones, tecla } = useDesplegable(cat, onClose, inRef);
  const vz = ex?.voz;
  const V = useVoz({ lang, conSesion: !!vz?.sesion, inicial: vz?.on, onTexto: (x) => { setQ(x); buscar(x); } });
  // Al cerrar el panel se deja de escuchar.
  const cancelarVoz = useRef(V.cancelar);
  cancelarVoz.current = V.cancelar;
  useEffect(() => () => cancelarVoz.current(), []);
  // El foco vuelve a donde estaba al cerrar, y el tabulador no sale del panel.
  useEffect(() => { const antes = document.activeElement as HTMLElement | null; return () => { if (antes?.isConnected) antes.focus({ preventScroll: true }); }; }, []);
  const tab = (e: KeyboardEvent) => {
    if (e.key !== "Tab" || !caja.current) return;
    const f = [...caja.current.querySelectorAll<HTMLElement>("button:not(:disabled),input")].filter((x) => x.offsetParent !== null), a = f[0], z = f.at(-1);
    if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z?.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a?.focus(); }
  };
  const C = sug?.conteos;
  const goMeta = C ? [C.biz ? `${C.biz} ${C.biz === 1 ? E2("negocio", "business") : E2("negocios", "businesses")}` : "", C.items ? `${C.items} ${C.items === 1 ? E2("plato o servicio", "dish or service") : E2("platos y servicios", "dishes & services")}` : "", C.evts ? `${C.evts} ${C.evts === 1 ? E2("evento", "event") : E2("eventos", "events")}` : ""].filter(Boolean).join(", ") : "";
  const titulo = (x: string) => <h2 className="lc-bq-h2">{x}</h2>;

  const vozPanel = vz ? (
    <div data-voz={V.voz} className="lc-bq-voz">
      {V.voz === "escuchando" ? <div className="lc-bq-oye" aria-hidden="true"><i /><i /><i /></div> : <span className="lc-bq-mic"><Ic n="mic" s={28} /></span>}
      <h2 role="status">{V.voz === "aviso" ? E2("Buscar con la voz", "Search by voice") : V.voz === "sin" ? vz.no : vz.t}</h2>
      {V.voz === "escuchando" ? <p>{vz.sub}</p> : null}
      {V.voz === "aviso" ? <p data-aviso-voz="1">{E2("Tu voz la convierte en texto el reconocimiento de tu teléfono o de tu navegador (Apple o Google la procesan en sus servidores), no To'Latino. A To'Latino solo llega el texto que buscas. Lo apagas cuando quieras en Mi cuenta › Ajustes › Privacidad.", "Your phone's or browser's speech recognition turns your voice into text (Apple or Google process it on their servers), not To'Latino. To'Latino only gets the text you search. Turn it off anytime in My account › Settings › Privacy.")}</p> : null}
      <div>
        {V.voz === "aviso" ? <button type="button" className="lc-b1" onClick={V.aceptar}><Ic n="mic" s={19} />{E2("Activar y hablar", "Turn on and speak")}</button> : null}
        <button type="button" className="lc-b2" onClick={() => { V.cancelar(); inRef.current?.focus(); }}>{V.voz === "aviso" ? E2("Ahora no", "Not now") : vz.cancel}</button>
      </div>
    </div>) : null;

  const explorar = (
    <div className="lc-bq-ddg">
      <div>
        {rec.length > 0 ? <>
          <div className="lc-st">{titulo(E2("Recientes", "Recent"))}<button type="button" className="lc-lnk" onClick={borrarRecientes}>{E2("Borrar", "Clear")}</button></div>
          <div className="lc-bq-sug">{rec.slice(0, 6).map((x) => (
            <div key={x}><button type="button" onClick={() => buscar(x)}><Ic n="hora" s={18} /><span>{x}</span></button>
              <button type="button" className="lc-red" aria-label={`${E2("Quitar", "Remove")} ${x}`} onClick={() => quitarReciente(x)}><Ic n="x" s={16} /></button></div>))}</div>
        </> : null}
        {titulo(E2("Escribe como hablas", "Type like you talk"))}
        <div className="lc-bq-sug">{(ex?.ejemplos ?? []).map((x) => <button key={x.t} type="button" onClick={() => buscar(x.t)}><Ic n="lupa" s={17} /><span>{x.t}<small>{x.chips.map((c) => enFrase(c.l)).join(", ")}</small></span></button>)}</div>
      </div>
      <div>
        {(ex?.tendencias.length ?? 0) >= 3 ? <>
          {titulo(E2(`Lo más buscado en ${ciudad}`, `Most searched in ${ciudad}`))}
          <div className="lc-bq-opps">{ex!.tendencias.map((x, i) => <button key={x.q} type="button" className="lc-opp" onClick={() => buscar(x.q)}><small>{i + 1}</small>{x.q}{x.cat ? <small>{bajito(x.cat.toUpperCase())}</small> : null}</button>)}</div>
        </> : null}
        {titulo(E2("Categorías", "Categories"))}
        <div className="lc-bq-opps">{(ex?.cats ?? []).map((c) => <button key={c.slug} type="button" className="lc-opp" onClick={() => ir(`/c/${c.slug}`)}><Icon name={c.icon} size={16} />{c.l}</button>)}</div>
      </div>
    </div>);

  const sugerencias = sug ? (
    <div className="lc-bq-ddg" data-sug="">
      <div>
        {sug.peligro ? <PeligroLimpio p={sug.peligro} es={es} onIr={ir} /> : null}
        {sug.intenciones.length > 0 ? <div className="lc-bq-ente"><span>{E2("Entendimos", "We understood")}</span>{sug.intenciones.map((l) => <i key={l} className="lc-chip">{enFrase(l)}</i>)}</div> : null}
        <button type="button" className="lc-bq-fp" data-on={hl === 0 ? "" : undefined} onMouseEnter={() => setHl(0)} onClick={() => buscar(q)}>
          <span className="lc-bq-foto" data-ic=""><Ic n="lupa" s={19} /></span>
          <span><span className="lc-bq-tit"><b>{E2(`Buscar «${q.trim()}»`, `Search “${q.trim()}”`)}{alcance ? E2(` en ${alcance.label}`, ` in ${alcance.label}`) : ""}</b></span><small>{goMeta || E2("Ver resultados y sugerencias", "See results and suggestions")}</small></span>
          <kbd>Enter</kbd>
        </button>
        {secciones.map((s) => (
          <div key={s}>{titulo(llano(s))}
            {filas.map((x, i) => x.seccion !== s ? null : (
              <div key={i} data-fila={x.kind}>
                <button type="button" className="lc-bq-fp" data-on={hl === i + 1 ? "" : undefined} onMouseEnter={() => setHl(i + 1)} onClick={() => ir(x.href)}>
                  {x.image ? <span className="lc-bq-foto" style={{ backgroundImage: fotoFondo(x.image, 44) }} /> : <span className="lc-bq-foto" data-ic=""><Ic n="lupa" s={19} /></span>}
                  <span><span className="lc-bq-tit"><Partes p={x.parts} /></span><small>{x.pv?.k === "item" ? x.pv.biz2 : metaSug(x.kind, x.meta)}</small></span>
                  {x.right ? <b style={{ color: x.rightColor ?? undefined }}>{enFrase(x.right)}</b> : null}
                </button>
              </div>))}
          </div>))}
      </div>
      <VistaPrevia sug={sug} fila={hl > 0 ? filas[hl - 1] ?? null : hl === 0 ? null : filas[0] ?? null} es={es} ir={ir} onClose={onClose} />
    </div>) : null;

  const left = ancla?.left ?? 16, top = ancla?.top ?? 12, width = Math.max(ancla?.width ?? 0, 780);
  return (
    <div data-lc="" data-screen-label="APP-BUSCAR · desplegable desktop" className="lc-bq-dd">
      <div className="lc-bq-velo" role="presentation" onClick={onClose} />
      <div ref={caja} role="dialog" aria-modal="true" aria-label={E2("Buscar", "Search")} data-escape="propio" className="lc-bq-ddc" style={{ left, top, width: `min(${width}px, calc(100vw - ${left + 16}px))` }} onKeyDown={tab}>
        <div className="lc-bq-caja">
          <Ic n="lupa" s={20} />
          {alcance ? <button type="button" className="lc-bq-alc" aria-label={`${E2("Quitar", "Remove")} ${alcance.label}`} onClick={() => setAlcance(null)}>{alcance.label}<Ic n="x" s={15} /></button> : null}
          <input data-foco="caja" ref={inRef} value={q} onChange={(e) => setQ(e.target.value.slice(0, 120))} onKeyDown={tecla} autoComplete="off" enterKeyHint="search" aria-label={E2("Buscar", "Search")} placeholder={alcance ? ph : phTodo} />
          {q ? <button type="button" aria-label={E2("Borrar", "Clear")} onClick={() => { setQ(""); inRef.current?.focus(); }}><Ic n="x" s={18} /></button> : null}
          {vz && V.mic ? <button type="button" data-mic="1" aria-label={E2("Buscar con la voz", "Search by voice")} onClick={V.hablar}><Ic n="mic" s={20} /></button> : null}
          <button type="button" data-ciudad="1" className="lc-bq-lugar" aria-label={E2(`Ciudad que estás viendo: ${lugar}`, `City you are viewing: ${lugar}`)} onClick={(e) => onCiudad(e.currentTarget.getBoundingClientRect())}><Ic n="pin" s={17} /><b>{lugar.replace(" · ", ", ")}</b></button>
        </div>
        <div className="lc-bq-ddp">
          <div className="lc-bq-ddm">{V.voz !== "no" && vz ? vozPanel : q.trim() && sugerencias ? sugerencias : explorar}</div>
          <div className="lc-bq-ddpie"><span>{E2("↑ ↓ para moverte, Enter para abrir", "↑ ↓ to move, Enter to open")}</span><span>{E2("Esc para cerrar", "Esc to close")}</span></div>
        </div>
      </div>
    </div>);
}
