"use client";
/* 9m · «Cerca de ti · mapa» del Inicio en escritorio (opción A del fundador; compara: Yelp, mapa alto con los más cercanos debajo; Google Maps, pines
   agrupados con su número). El mapa propio (teselas nuestras) con tu punto, un pin por negocio y, donde quedan a menos de 26 px, un círculo de tinta
   con cuántos son (agrupado en píxeles, sin librerías); la leyenda; los 3 más cercanos con «Abierto/Cerrado»; y «Ver mapa completo». Tocar el mapa abre /mapa. */
import * as UI from "@tolatino/ui";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ComponentType } from "react";
import { punto, teselas, type LL } from "@/lib/mapa-geo";
import type { Cercano } from "@/lib/mapa";
import { tec } from "@/lib/tec";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { Button, Foto, RadiusMap } = UI as unknown as Record<"Button" | "Foto" | "RadiusMap", ComponentType<any>>;
const H = 300, CELDA = 26;

type Grupo = { x: number; y: number; n: number };
/* Junta los pines que en pantalla quedan a menos de CELDA px (en píxeles, sin librerías): cada grupo es un círculo con cuántos son, en su promedio. */
export function agrupar(ps: { x: number; y: number }[]): { solos: { x: number; y: number }[]; grupos: Grupo[] } {
  const cs: { x: number; y: number; n: number }[] = [];
  for (const p of ps) {
    const c = cs.find((q) => Math.hypot(q.x - p.x, q.y - p.y) < CELDA);
    if (c) { c.x = (c.x * c.n + p.x) / (c.n + 1); c.y = (c.y * c.n + p.y) / (c.n + 1); c.n++; } else cs.push({ x: p.x, y: p.y, n: 1 });
  }
  return { solos: cs.filter((c) => c.n === 1), grupos: cs.filter((c) => c.n > 1) };
}

export function MapaCercano({ es, centro, puntos, cercanos }: { es: boolean; centro: LL; puntos: { lat: number; lng: number; pro: boolean }[]; cercanos: Cercano[] }) {
  const router = useRouter();
  const caja = useRef<HTMLDivElement>(null);
  const [W, setW] = useState(340);
  useEffect(() => {
    const el = caja.current; if (!el) return;
    const ro = new ResizeObserver(() => setW(Math.max(200, Math.round(el.clientWidth))));
    ro.observe(el); setW(Math.max(200, Math.round(el.clientWidth)));
    return () => ro.disconnect();
  }, []);
  /* 16 dic · Pedido del fundador («está muy lejos, debe verse cerca»): a nivel de calles, como «cerca de mí» en Google y Apple Maps. Zoom 15 o 16
     (16 si todos los pines caben), con el centro siempre en tu punto; los pines que quedan fuera se ven en «Ver mapa completo». */
  const ext = Math.max(1, ...puntos.map((p) => { const q = punto(centro, [p.lat, p.lng], 16, 1); return Math.max(Math.abs(q.left) / (W / 2 - 30), Math.abs(q.top) / (H / 2 - 30)); }));
  const z = Math.max(15, Math.min(16, 16 - Math.ceil(Math.log2(ext))));
  const tiles = teselas(centro, z, W, H, 1);
  const pts = puntos.map((p) => { const q = punto(centro, [p.lat, p.lng], z, 1); return { x: Math.round(q.left), y: Math.round(q.top) }; })
    .filter((d) => Math.abs(d.x) < W / 2 - 8 && Math.abs(d.y) < H / 2 - 8);
  const { solos, grupos } = agrupar(pts);
  const etiqueta = es ? "CERCA DE TI · MAPA" : "NEAR YOU · MAP";
  const abrir = () => router.push("/mapa");
  const en = (x: number, y: number) => ({ left: `calc(50% + ${x}px)`, top: `calc(50% + ${y}px)` });
  return (
    <div data-bloque="mini-mapa" className="rounded-[18px] border border-ink/[.08] bg-white p-3.5">
      {/* Las teselas y tu punto los dibuja RadiusMap del sistema (alto y capa propios por el parche de scripts/portar-sistema.mjs); encima, los pines. */}
      <div ref={caja} data-pieza="mini-mapa" role="link" aria-label={etiqueta} onClick={abrir} {...tec(abrir)} style={{ cursor: "pointer" }}>
        <RadiusMap desk label={etiqueta} mapHeight={H} tiles={tiles.map((t) => ({ src: t.src, left: Math.round(t.left), top: Math.round(t.top) }))} overlay={<>
          {solos.map((p, i) => (
            <svg key={`s${i}`} data-pin="negocio" width="22" height="28" viewBox="0 0 22 28" aria-hidden="true" style={{ position: "absolute", ...en(p.x - 11, p.y - 26) }}>
              <path d="M11 1.5C5.8 1.5 1.8 5.4 1.8 10.4c0 6.4 7.3 14.2 8.6 15.5a.9.9 0 0 0 1.2 0c1.3-1.3 8.6-9.1 8.6-15.5C20.2 5.4 16.2 1.5 11 1.5z" fill="var(--tl-action)" stroke="var(--tl-white)" strokeWidth="2" />
              <circle cx="11" cy="10.4" r="3.6" fill="var(--tl-white)" />
            </svg>
          ))}
          {grupos.map((g, i) => (
            <div key={`g${i}`} data-pin="grupo" style={{ position: "absolute", ...en(g.x - 15, g.y - 15), width: 30, height: 30, borderRadius: 99, background: "var(--tl-ink)", border: "2px solid var(--tl-white)", color: "var(--tl-white)", display: "grid", placeItems: "center", font: "800 12px/1 var(--font-body)" }}>{g.n}</div>
          ))}
        </>} />
      </div>
      <div className="mt-2.5 flex flex-wrap items-center gap-x-3.5 gap-y-1 text-[12px] font-medium text-ink/60">
        <span className="inline-flex items-center gap-1.5"><i style={{ width: 9, height: 9, borderRadius: 99, background: "var(--tl-action)" }} />{es ? "Negocio" : "Business"}</span>
        <span className="inline-flex items-center gap-1.5"><i style={{ width: 9, height: 9, borderRadius: 99, background: "var(--tl-ink)" }} />{es ? "Varios juntos" : "Several together"}</span>
        <span className="inline-flex items-center gap-1.5"><i style={{ width: 9, height: 9, borderRadius: 99, background: "var(--tl-action)", boxShadow: "0 0 0 3px color-mix(in srgb, var(--tl-action) 18%, transparent)" }} />{es ? "Tú" : "You"}</span>
      </div>
      {cercanos.length > 0 && <ul data-lista="cercanos" className="mt-2 flex flex-col">
        {cercanos.map((c) => (
          <li key={c.id} className="border-t border-ink/[.08] first:border-t-0">
            <a href={`/n/${c.id}`} onClick={(e) => { if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return; e.preventDefault(); router.push(`/n/${c.id}`); }} className="flex items-center gap-3 py-2.5 no-underline">
              <span style={{ flex: "none", width: 40, height: 40, borderRadius: 10, overflow: "hidden", background: "var(--tl-photo-bg)", display: "block" }}>
                {c.photo ? <Foto src={c.photo} alt="" ancho={80} width={40} height={40} style={{ width: 40, height: 40, objectFit: "cover", display: "block" }} /> : null}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[14px] font-bold text-ink">{c.name}</span>
                <span className="block truncate text-[12.5px] font-medium text-ink/60">{c.cat}{c.mi != null ? ` · ${c.mi} mi` : ""}</span>
              </span>
              <span data-estado={c.open ? "abierto" : "cerrado"} style={{ flex: "none", padding: "5px 10px", borderRadius: 999, font: "700 11.5px/1.2 var(--font-body)", background: c.open ? "var(--tl-ds-e3f4f1)" : "color-mix(in srgb, var(--tl-ink) 6%, transparent)", color: c.open ? "var(--tl-open-text)" : "var(--tl-text-2)" }}>
                {c.open ? (es ? "Abierto" : "Open") : (es ? "Cerrado" : "Closed")}
              </span>
            </a>
          </li>
        ))}
      </ul>}
      <div className="mt-2 flex"><Button variant="secondary" block size="md" onClick={abrir}>{es ? "Ver mapa completo" : "See full map"}</Button></div>
    </div>
  );
}
