/* La lógica del desplegable del buscador (computadora), una sola para el diseño de siempre (Desplegable.tsx) y el nuevo (limpio/Desplegable.tsx). La voz va en cada panel (./voz.ts). */
import { useRouter } from "next/navigation";
import { useEffect, useState, type KeyboardEvent as TeclaReact, type RefObject } from "react";
import type { ExplorarBuscar, FilaSug, SugBuscar } from "@/app/api/buscar/route";
import { anotar, guardar, leer } from "./usar-recientes";

export function useDesplegable(cat: { slug: string; label: string } | null, onClose: () => void, inRef: RefObject<HTMLInputElement | null>) {
  const router = useRouter();
  const [q, setQ] = useState(""), [hl, setHl] = useState(-1);
  const [sug, setSug] = useState<SugBuscar | null>(null), [ex, setEx] = useState<ExplorarBuscar | null>(null), [rec, setRec] = useState<string[]>([]);
  const [alcance, setAlcance] = useState(cat);
  useEffect(() => { setRec(leer()); inRef.current?.focus(); }, []);
  useEffect(() => {
    const c = new AbortController();
    fetch("/api/buscar?explorar=1", { signal: c.signal }).then((r) => r.json()).then(setEx).catch(() => {});
    return () => c.abort();
  }, []);
  useEffect(() => {
    if (!q.trim()) { setSug(null); setHl(-1); return; }
    const c = new AbortController();
    const id = setTimeout(() => {
      fetch(`/api/buscar?drop=1&q=${encodeURIComponent(q)}${alcance ? `&cat=${alcance.slug}` : ""}`, { signal: c.signal })
        .then((r) => r.json()).then((x: SugBuscar) => { setSug(x); setHl(-1); }).catch(() => {});
    }, 150);
    return () => { clearTimeout(id); c.abort(); };
  }, [q, alcance]);

  const ir = (href: string) => { onClose(); router.push(href); };
  const buscar = (texto: string) => {
    const s = texto.trim();
    if (!s && !alcance) return;
    if (s) anotar(s);
    const p = new URLSearchParams();
    if (s) p.set("q", s);
    if (alcance) p.set("cat", alcance.slug);
    ir(`/buscar?${p}`);
  };
  const borrarRecientes = () => { guardar([]); setRec([]); };
  const quitarReciente = (x: string) => { const l = rec.filter((y) => y !== x); guardar(l); setRec(l); };
  // Las filas en el orden de las flechas: 0 = «Buscar …», luego las de cada sección.
  const filas: FilaSug[] = sug?.filas ?? [];
  const secciones = [...new Set(filas.map((x) => x.seccion))];
  const tecla = (e: TeclaReact) => {
    if (e.key === "Escape") { e.preventDefault(); onClose(); return; }
    if (!sug) { if (e.key === "Enter") buscar(q); return; }
    if (e.key === "ArrowDown") { e.preventDefault(); setHl((h) => Math.min(filas.length, h + 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setHl((h) => Math.max(0, h - 1)); }
    else if (e.key === "Enter") { e.preventDefault(); const r = hl > 0 ? filas[hl - 1] : null; if (r) ir(r.href); else buscar(q); }
  };
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);
  return { q, setQ, hl, setHl, sug, ex, rec, quitarReciente, borrarRecientes, alcance, setAlcance, ir, buscar, filas, secciones, tecla };
}
