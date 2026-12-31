"use client";
/* 30 dic (MF) · «Cerca de ti» del Inicio nuevo: el mapa propio (teselas nuestras) con tu punto y los abiertos más cercanos, cada uno con su nota; tocar uno abre su página y tocar el mapa lo abre entero. */
import { Tesela } from "@tolatino/ui/limpio-cliente";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { punto, teselas, type LL } from "@/lib/mapa-geo";

export type MapaDatos = { centro: LL; pines: { id: string; name: string; lat: number; lng: number; nota: string }[] };
export function CercaMapa({ es, m }: { es: boolean; m: MapaDatos }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), router = useRouter(), caja = useRef<HTMLDivElement>(null), [t, setT] = useState<[number, number] | null>(null);
  useEffect(() => { const el = caja.current; if (!el) return; const f = () => setT([Math.max(200, el.clientWidth), Math.max(160, el.clientHeight)]), ro = new ResizeObserver(f); ro.observe(el); f(); return () => ro.disconnect(); }, []);
  const [W, H] = t ?? [360, 230], en = (x: number, y: number) => ({ left: `calc(50% + ${x}px)`, top: `calc(50% + ${y}px)` });
  const z = 15, puestos: { x: number; y: number }[] = [];
  // Solo los que caben sin taparse: el más cercano primero.
  const L = m.pines.flatMap((p) => { const q = punto(m.centro, [p.lat, p.lng], z, 1), x = Math.round(q.left), y = Math.round(q.top); if (Math.abs(x) > W / 2 - 34 || Math.abs(y) > H / 2 - 24 || puestos.some((o) => Math.abs(o.x - x) < 56 && Math.abs(o.y - y) < 40)) return []; puestos.push({ x, y }); return [{ ...p, x, y }]; });
  return (
    <div ref={caja} className="lc-cermm" data-bloque="mini-mapa">
      <button type="button" className="lc-cerab" aria-label={E2("Ver mapa completo", "See full map")} onClick={() => router.push("/mapa")}>{t ? teselas(m.centro, z, W, H, 1).map((x) => <Tesela key={x.key} src={x.src} lado={256} style={en(Math.round(x.left), Math.round(x.top))} />) : null}<span className="lc-yo" style={en(0, 0)} /></button>
      {L.map((p) => <button key={p.id} type="button" className="lc-pin" data-pin="negocio" aria-label={p.name} style={en(p.x, p.y)} onClick={() => router.push(`/n/${p.id}`)}>{p.nota}</button>)}
    </div>);
}
