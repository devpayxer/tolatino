"use client";
/* 30 dic (MF) · «Cerca de ti» del Inicio nuevo: el mapa propio (teselas nuestras) con tu punto y los negocios de cerca, y al lado los tres más cercanos con su estado. */
import { Foto } from "@tolatino/ui";
import { Tesela, SinFoto } from "@tolatino/ui/limpio-cliente";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { agrupar } from "@/app/_dir/MapaCercano";
import { dosIdiomas } from "@/lib/dos-idiomas";
import type { Cercano } from "@/lib/mapa";
import { punto, teselas, type LL } from "@/lib/mapa-geo";

export type MapaDatos = { centro: LL; puntos: { lat: number; lng: number; pro: boolean }[]; rad: number; cercanos?: Cercano[] };
export function CercaMapa({ es, m }: { es: boolean; m: MapaDatos }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), router = useRouter(), caja = useRef<HTMLButtonElement>(null), [t, setT] = useState<[number, number] | null>(null);
  useEffect(() => { const el = caja.current; if (!el) return; const f = () => setT([Math.max(200, el.clientWidth), Math.max(160, el.clientHeight)]), ro = new ResizeObserver(f); ro.observe(el); f(); return () => ro.disconnect(); }, []);
  const [W, H] = t ?? [360, 230], en = (x: number, y: number) => ({ left: `calc(50% + ${x}px)`, top: `calc(50% + ${y}px)` });
  const z = 15, pts = m.puntos.map((p) => { const q = punto(m.centro, [p.lat, p.lng], z, 1); return { x: Math.round(q.left), y: Math.round(q.top) }; }).filter((d) => Math.abs(d.x) < W / 2 - 16 && Math.abs(d.y) < H / 2 - 16), { solos, grupos } = agrupar(pts);
  return (<>
    <button ref={caja} type="button" className="lc-cermm" data-bloque="mini-mapa" aria-label={E2("Ver mapa completo", "See full map")} onClick={() => router.push("/mapa")}>
      {t ? teselas(m.centro, z, W, H, 1).map((x) => (
        <Tesela key={x.key} src={x.src} lado={256} style={en(Math.round(x.left), Math.round(x.top))} />)) : null}
      <span className="lc-yo" style={en(0, 0)} />
      {solos.map((p, i) => <span key={i} className="lc-pin" data-mudo="" data-pin="negocio" style={en(p.x, p.y)} />)}
      {grupos.map((g, i) => <span key={i} className="lc-pin" data-pin="grupo" style={en(g.x, g.y)}>{g.n}</span>)}
    </button>
    <p className="lc-leyc" data-leyenda=""><span><i />{E2("Negocio", "Business")}</span><span><i data-n="">2</i>{E2("Varios juntos", "Several together")}</span><span><i data-yo="" />{E2("Tú", "You")}</span></p></>);
}
export function CercaLista({ es, l }: { es: boolean; l: Cercano[] }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), router = useRouter();
  return <ul className="lc-cerl" data-lista="cercanos">{l.map((c) => (
    <li key={c.id}><button type="button" data-negocio={c.id} onClick={() => router.push(`/n/${c.id}`)}><span className="lc-mini"><SinFoto s={22} />{c.photo ? <Foto src={c.photo} alt="" ancho={64} /> : null}</span>
      <span><b>{c.name}</b><small><i className={c.open ? "lc-abi" : "lc-cer"} data-estado={c.open ? "abierto" : "cerrado"}>{c.open ? E2("Abierto", "Open") : E2("Cerrado", "Closed")}</i>{c.mi != null ? `, ${E2("a ", "")}${c.mi} mi` : ""}, {c.cat}</small></span></button></li>))}</ul>;
}
