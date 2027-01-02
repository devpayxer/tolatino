"use client";
/* 30 dic (LV, MF) · El mapa en la app nueva del cliente, del dibujo aprobado: en el teléfono ocupa la pantalla y «Lista» lo cambia por la lista; en la computadora van los dos juntos. Lo que hace es lo
   de mapa/Mapa.tsx (useMapa): mismos pines, filtros, radio, arrastre y teselas propias. */
import { volverAntes } from "@/lib/volver-atras";
import { Foto, fotoFondo } from "@tolatino/ui";
import { enFrase, Ic, lineaNegocio, Nota, seguido, Verificado, SinFoto } from "@tolatino/ui/limpio-cliente";
import "@tolatino/ui/limpio-lista.css";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import type { Pin } from "@/lib/mapa";
import { useMapa, type VistaMapa } from "../mapa/Mapa";

const ANCHO_PIN = 52, ALTO_PIN = 36; // lo que ocupa una píldora: la que tape a otra más importante sale como punto

type M = ReturnType<typeof useMapa>;
/* La medida del lienzo manda en la cuenta de teselas y pines. */
function useLienzo(v: VistaMapa) {
  const [med, setMed] = useState({ W: 0, H: 0 }), m = useMapa(v, med), { caja } = m;
  useEffect(() => {
    const e = caja.current; if (!e) return;
    const f = () => { if (e.clientWidth && e.clientHeight) setMed((x) => (x.W === e.clientWidth && x.H === e.clientHeight ? x : { W: e.clientWidth, H: e.clientHeight })); };
    f(); const ro = new ResizeObserver(f); ro.observe(e); return () => ro.disconnect();
  }, [caja, m.dw]);
  return { med, m };
}
/* Sin `alTocar` lleva a la página del negocio (un enlace); con él, escoge su pin en el mapa (un botón). */
function Fila({ b, v, m, on, alTocar }: { b: Pin; v: VistaMapa; m: M; on?: boolean; alTocar?: () => void }) {
  const { E2, conPin } = m;
  const donde = (b: Pin) => (conPin(b) ? (b.mi == null ? "" : E2(`a ${b.mi} mi`, `${b.mi} mi`)) : b.domicilio ? E2("va a tu casa", "comes to you") : E2("sin local", "no venue"));
  const c = { className: "lc-filn", "data-negocio": b.id, "data-on": on ? "" : undefined }, dentro = <><span className="lc-rf0"><SinFoto s={30} />{b.photo ? <Foto src={b.photo} alt="" ancho={192} /> : null}</span>
      <span><span className="lc-tn"><b>{b.name}</b>{b.verified ? <Verificado l={E2("Verificado", "Verified")} /> : null}</span><small>{b.reviews >= 5 && b.rating ? <><Nota r={b.rating.toFixed(1)} n={b.reviews} />, </> : null}{[donde(b), seguido(b.sub ?? "", v.lang === "es")].filter(Boolean).join(", ")}</small>{b.eta ? <small>{lineaNegocio([enFrase(b.eta)], v.lang === "es")}</small> : null}{b.pro ? <small className="lc-abi">{E2("Destacado", "Featured")}</small> : null}</span></>;
  return alTocar ? <button type="button" {...c} onClick={alTocar}>{dentro}</button> : <Link href={`/n/${b.id}`} prefetch={false} {...c}>{dentro}</Link>;
}
function Lienzo({ v, m, med }: { v: VistaMapa; m: M; med: { W: number; H: number } }) {
  const { E2, caja, seleccion } = m;
  const por = useMemo(() => new Map(v.pins.map((b) => [b.id, b])), [v.pins]);
  // Píldora con la nota si cabe; si no, un punto (el mismo negocio, sin sitio para su nota: acercar o tocarlo la enseña). Los destacados y el elegido van primero.
  const puestos: { x: number; y: number }[] = [], grandes = new Set<string>();
  for (const p of [...m.pins].sort((a, b) => b.z - a.z)) { if (p.on || !puestos.some((q) => Math.abs(q.x - p.x) < ANCHO_PIN && Math.abs(q.y - p.y) < ALTO_PIN)) { puestos.push(p); grandes.add(p.id); } }
  const nota = (b: Pin) => (b.reviews >= 5 && b.rating ? b.rating.toFixed(1) : E2("Nuevo", "New"));
  return (
          <div ref={caja} className="lc-mapa" data-screen-label="Mapa · pines" data-va={m.arrastrando ? "" : undefined} role="presentation" {...m.gestos} onClick={m.clicMapa}>
            {med.W ? <>
              <div className="lc-tes" style={{ transform: `scale(${m.sc})` }}>{m.tiles.map((t) => <span key={t.src} style={{ left: t.left, top: t.top, backgroundImage: fotoFondo(t.src) }} />)}</div>
              <div className="lc-rad" style={{ left: `calc(50% + ${Math.round(m.rc[0])}px)`, top: `calc(50% + ${Math.round(m.rc[1])}px)`, width: m.rd, height: m.rd }} />
              <span className="lc-yo" aria-hidden="true" style={{ left: `calc(50% + ${Math.round(m.rc[0])}px)`, top: `calc(50% + ${Math.round(m.rc[1])}px)`, pointerEvents: "none" }} />
              {m.pins.map((p) => { const b = por.get(p.id)!, l = nota(b), mudo = !p.on && (!l || !grandes.has(p.id)); return (
                <button key={p.id} type="button" className="lc-pinb" aria-label={b.open === false ? `${p.name}, ${E2("cerrado", "closed")}` : p.name} data-ce={b.open === false ? "" : undefined} data-casa={b.casa ? "" : undefined} data-mudo={mudo ? "" : undefined} data-on={p.on ? "" : undefined}
                  style={{ left: `calc(50% + ${p.x}px)`, top: `calc(50% + ${p.y}px)`, zIndex: mudo ? p.z - 5 : p.z }} onClick={(e) => { e.stopPropagation(); if (!m.movio.current) m.setSel((mudo && e.detail > 0 && m.cercano(e, p.id)) || p.id); }}><span>{mudo ? null : l || p.name}</span></button>); })}
            </> : null}
            <div className="lc-mbt" onPointerDown={m.parar} onClick={m.parar}><button type="button" aria-label={E2("Acercar", "Zoom in")} onClick={() => m.setDz(Math.min(6, m.d + 1))}><Ic n="mas" s={20} /></button><button type="button" aria-label={E2("Alejar", "Zoom out")} onClick={() => m.setDz(Math.max(-2, m.d - 1))}><Ic n="menos" s={20} /></button>
              <button type="button" aria-label={E2("Volver a mi punto", "Back to my point")} onClick={() => { m.setDz(null); m.setCen(null); }}><Ic n="mira" s={20} /></button></div>
            <span className="lc-osm">© OpenMapTiles, © OpenStreetMap</span>
            {seleccion ? <div className="lc-mpc" onClick={m.parar} onPointerDown={m.parar}><Fila b={seleccion} v={v} m={m} />
              {seleccion.casa ? <p className="lc-gris">{E2("Trabaja desde casa: el pin es la zona. La dirección exacta te llega al confirmar.", "Works from home: the pin is the area. The exact address arrives on confirmation.")}</p> : null}</div> : null}
          </div>);
}
/* El mapa dentro de la lista de una categoría (el modelo: se abre ahí mismo, con los filtros puestos). */
export function MapaEnLista({ v }: { v: VistaMapa }) {
  const { med, m } = useLienzo(v);
  return <div className="lc-mapw" data-screen-label="APP-NEG-CAT · mapa"><Lienzo v={v} m={m} med={med} /></div>;
}

export function MapaNuevo({ v }: { v: VistaMapa }) {
  const [lista, setLista] = useState(false), { med, m } = useLienzo(v), { E2, conPin } = m;
  const mas = Math.min(20, v.pins.length - m.n), sinFiltros = () => m.ir({ m: null, ...(v.ctx ? {} : { cat: null }) });
  const desk = m.desk, router = useRouter(), aLista = () => volverAntes(router, v.volver!); // «Lista» vuelve a la lista de donde vino, con sus filtros
  return (
    <div data-lc="" data-pantalla="APP-NEG-MAPA" data-screen-label={`APP-NEG-MAPA · ${desk ? "desktop" : "móvil"}`} data-vista={lista ? "lista" : "mapa"} className="lc-pag lc-map">
      <div className="lc-ata"><button type="button" className="lc-red" aria-label={E2("Volver", "Back")} onClick={m.atras}><Ic n="atras" /></button><h1>{v.titulo}</h1>
        <button type="button" className="lc-b2" data-radio="" aria-label={E2(`${v.ciudad}, ${m.rad} mi. Cambiar`, `${v.ciudad}, ${m.rad} mi. Change`)} onClick={m.cambiarRadio}><Ic n="pin" s={18} />{desk ? `${v.ciudad}, ${m.rad} mi` : `${m.rad} mi`}</button>{desk && v.ctx && v.volver ? <button type="button" className="lc-b2" onClick={aLista}><Ic n="lista" s={18} />{E2("Lista", "List")}</button> : null}</div>
      <div className="lc-chips">{m.chips.map((c) => <button key={c.key} type="button" className="lc-chip" data-si={c.v === "selected" ? "" : undefined} aria-pressed={c.v === "selected"} onClick={c.onClick}>{c.l}</button>)}</div>
      <div className="lc-mapg">
        <div className="lc-mapd">
          <Lienzo v={v} m={m} med={med} />
          {desk ? <p className="lc-ley"><span><i />{E2("Abierto", "Open")}</span><span><i data-ce="" />{E2("Cerrado", "Closed")}</span><span><i data-casa="" />{E2("Trabaja desde casa, zona aproximada", "Works from home, approximate area")}</span></p> : null}
        </div>
        <div className="lc-mapl">
          <div className="lc-st"><p className="lc-gris">{v.total} {v.total === 1 ? E2("negocio", "business") : E2("negocios", "businesses")}, {E2("el más cerca primero", "nearest first")}{v.ctx ? E2(", con tus filtros", ", with your filters") : ""}</p>{m.hayFiltros ? <button type="button" className="lc-lnk" onClick={sinFiltros}>{E2("Quitar filtros", "Clear filters")}</button> : null}</div>
          {v.pins.length ? null : <div className="lc-nada"><h2>{E2("Nada con ese filtro", "Nothing with that filter")}</h2><p>{E2("Quita un filtro o amplía el radio.", "Remove a filter or widen the radius.")}</p></div>}
          {v.pins.slice(0, m.n).map((b) => <div key={b.id} onMouseEnter={m.wide ? () => m.setHov(b.id) : undefined} onMouseLeave={m.wide ? () => m.setHov(null) : undefined}><Fila b={b} v={v} m={m} on={m.hot === b.id} alTocar={m.wide ? () => { m.setSel(b.id); if (conPin(b)) m.setCen([b.lat, b.lng]); } : undefined} /></div>)}
          {mas > 0 ? <button type="button" className="lc-b2" style={{ width: "100%", marginTop: 16 }} onClick={() => m.setN(m.n + 20)}>{E2(`Ver ${mas} más`, `See ${mas} more`)}</button> : null}
          {v.sinPin > 0 ? <p className="lc-mnota"><Ic n="ale" s={20} />{v.sinPin === 1 ? E2("1 negocio no tiene local (va a domicilio o atiende por teléfono): sale en la lista, no en el mapa.", "1 business has no venue (comes to you or works by phone): it is listed, not pinned.")
            : E2(`${v.sinPin} negocios no tienen local (van a domicilio o atienden por teléfono): salen en la lista, no en el mapa.`, `${v.sinPin} businesses have no venue (they come to you or work by phone): they are listed, not pinned.`)}</p> : null}
        </div>
      </div>
      {desk ? null : <button type="button" className="lc-flot" onClick={() => { if (v.ctx && v.volver) return aLista(); setLista(!lista); window.scrollTo(0, 0); }}><Ic n={lista ? "mapa" : "lista"} s={20} />{lista ? E2("Mapa", "Map") : E2("Lista", "List")}</button>}
    </div>);
}
