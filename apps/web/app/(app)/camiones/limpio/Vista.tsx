"use client";
/* 30 dic (LV, MG) · «Camiones hoy» con el dibujo aprobado (interruptor cliente.limpio). Solo pinta lo que le da Camiones.tsx. Como StreetFoodFinder y Roaming Hunger: el mapa del día y quién está abierto. */
import { Foto } from "@tolatino/ui";
import { Ic, SinFoto } from "@tolatino/ui/limpio-cliente";
import { BarraLf, EstadoLf, Kv, VacioLf } from "@tolatino/ui/limpio-formas";
import { fotoFondo } from "@tolatino/ui";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { CamionHoy } from "@/lib/camion";
import { abrirComoLlegar } from "@/lib/como-llegar";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { horaPared } from "@/lib/encargos-comun";
import { punto, teselas, type LL } from "@/lib/mapa-geo";
import "./camiones.css";

export type CamionL = CamionHoy & { mi: number };

export function CamionesLimpio({ L, yo, z, sub, es, pin, vacio }: { L: CamionL[]; yo: LL; z: number; sub: string; es: boolean; pin?: ReactNode; vacio?: ReactNode }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), router = useRouter(), [sel, setSel] = useState("");
  return (
    <div data-lc="" data-pantalla="CAMIONES" className="lf-raiz"><div className="lf-pag lf-media es-cam">
      <BarraLf t={E2("Camiones hoy", "Food trucks today")} atrasL={E2("Volver", "Back")} onAtras={() => router.push("/c/comida")} />
      {!L.length ? <VacioLf dib={vacio} t={E2("Hoy no hay camiones", "No food trucks today")} d={E2("Vuelve mañana: aquí sale dónde están y a qué hora llegan.", "Come back tomorrow: you’ll see where they are and when they arrive.")} /> : (
        <div className="lf-dosc">
          <div className="lf-izq">
            <Mapa L={L} yo={yo} z={z} sel={sel} onSel={(id) => setSel((s) => (s === id ? "" : id))} etiqueta={E2("CERCA DE TI", "NEAR YOU")} pin={pin} />
            <ul className="es-ley"><li><i data-c="yo" />{E2("Tú", "You")}</li><li><i data-c="aqui" />{E2("Está ahora", "Here now")}</li><li><i />{E2("Llega hoy", "Arrives today")}</li></ul>
            <p className="es-sub">{sub}</p>
          </div>
          <div className="es-lista">{L.map((x) => (
            <article key={x.negocio} data-camion={x.negocio} data-si={sel === x.negocio ? "" : undefined} className="es-t">
              <a className="es-cab" href={`/n/${x.negocio}`} onClick={(e) => { if (e.metaKey || e.ctrlKey) return; e.preventDefault(); router.push(`/n/${x.negocio}`); }}>
                <span className="es-foto">{x.foto ? <Foto src={x.foto} alt="" ancho={192} /> : <SinFoto dibujo={pin} />}</span>
                <span><EstadoLf tono={x.estado === "aqui" ? "ok" : ""}>{x.estado === "aqui" ? E2("Ahora", "Now") : E2("Más tarde", "Later")}</EstadoLf><b>{x.nombre}</b><small>{E2(`a ${x.mi} mi`, `${x.mi} mi away`)}</small></span>
              </a>
              <Kv k={x.lugar} v={E2(`${horaPared(x.desde)} a ${horaPared(x.hasta)}`, `${horaPared(x.desde)} to ${horaPared(x.hasta)}`)} />
              {x.estado !== "aqui" && x.tarde ? <p className="lc-cer">{E2("Todavía no llega", "Not there yet")}</p> : null}
              <div className="es-dos"><button type="button" className="lc-b2" onClick={() => abrirComoLlegar({ lat: x.lat, lng: x.lng, nombre: x.nombre })}><Ic n="giro" s={18} />{E2("Cómo llegar", "Directions")}</button>
                <button type="button" className="lc-b1" onClick={() => router.push(`/n/${x.negocio}`)}>{E2("Pedir", "Order")}</button></div>
            </article>))}</div>
        </div>)}
    </div></div>);
}

/* El mapa propio (teselas nuestras), tu punto en el centro y un pin por camión. */
function Mapa({ L, yo, z, sel, onSel, etiqueta, pin }: { L: CamionL[]; yo: LL; z: number; sel: string; onSel: (id: string) => void; etiqueta: string; pin?: ReactNode }) {
  const r = useRef<HTMLDivElement>(null), [m, setM] = useState({ W: 0, H: 0 });
  useEffect(() => { const e = r.current; if (!e) return; const f = () => setM({ W: e.clientWidth, H: e.clientHeight }); f(); const ro = new ResizeObserver(f); ro.observe(e); return () => ro.disconnect(); }, []);
  return (
    <div ref={r} className="es-mapa" data-pieza="mini-mapa" role="group" aria-label={etiqueta}>
      {m.W ? <>
        <div className="es-tes" aria-hidden="true">{teselas(yo, z, m.W, m.H, 1).map((t) => <span key={t.src} style={{ left: t.left, top: t.top, backgroundImage: fotoFondo(t.src) }} />)}</div>
        <span className="es-yo" aria-hidden="true" />
        {L.map((x) => { const q = punto(yo, [x.lat, x.lng], z, 1); return <button key={x.negocio} type="button" className="es-pin" data-aqui={x.estado === "aqui" ? "" : undefined} aria-pressed={sel === x.negocio} aria-label={`${x.nombre}, ${x.lugar}`}
          style={{ left: `calc(50% + ${Math.round(q.left)}px)`, top: `calc(50% + ${Math.round(q.top)}px)` }} onClick={() => onSel(x.negocio)}>{pin ?? <Ic n="pin" />}</button>; })}
        <span className="es-osm">© OpenMapTiles, © OpenStreetMap</span>
      </> : null}
    </div>);
}
