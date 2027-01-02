"use client";
/* La lógica de la página de Buscar (estado, sugerencias, recientes, avisos, voz), una sola para el diseño de siempre (Buscar.tsx) y el nuevo (limpio/Buscar.tsx). */
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type RefObject } from "react";
import { conRed, esFallo } from "@/lib/con-red";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { avisameBusqueda } from "../acciones";
import { useAvisoFallo } from "../AvisoFallo";
import { vacantesAvisame, vecinosMas } from "./acciones";
import type { Fila, VistaBuscar } from "./Buscar";
import type { PeligroBuscar } from "./Peligro";
import { anotar, guardar, leer } from "./usar-recientes";
import type { FilaVecino } from "./vecinos";
import { useVoz } from "./voz";

export type SugPagina = { filas: Fila[]; intenciones: string[]; total: number; peligro?: PeligroBuscar | null; conteos?: { items: number; evts: number } };

export function useBuscar(v: VistaBuscar, inRef: RefObject<HTMLInputElement | null>) {
  const router = useRouter();
  const ruta = usePathname();
  const t = v.t;
  const f = (s: string, x: Record<string, string | number>) => Object.entries(x).reduce((a, [k, val]) => a.replaceAll(`{${k}}`, String(val)), s);
  const [q, setQ] = useState(v.q);
  const [foco, setFoco] = useState(false);
  const [sug, setSug] = useState<SugPagina | null>(null);
  const [rec, setRec] = useState<string[]>([]);
  const [alerta, setAlerta] = useState(false);
  const [vecL, setVecL] = useState<FilaVecino[]>(v.res?.vecinos?.items ?? []), [vecMas, setVecMas] = useState<string | null>(v.res?.vecinos?.mas ?? null), [vecCarga, setVecCarga] = useState(false);
  useEffect(() => { setVecL(v.res?.vecinos?.items ?? []); setVecMas(v.res?.vecinos?.mas ?? null); }, [v.res?.vecinos]);
  useEffect(() => setRec(leer()), []);
  useEffect(() => setQ(v.q), [v.q]);

  // Sugerencias en vivo (150 ms después de dejar de escribir), solo si lo escrito es distinto a lo ya buscado.
  useEffect(() => {
    if (!q.trim() || q === v.q) { setSug(null); return; }
    const c = new AbortController();
    const id = setTimeout(() => {
      fetch(`/api/buscar?q=${encodeURIComponent(q)}${v.cat ? `&cat=${v.cat.slug}` : ""}`, { signal: c.signal })
        .then((r) => r.json()).then(setSug).catch(() => {});
    }, 150);
    return () => { clearTimeout(id); c.abort(); };
  }, [q, v.q, v.cat]);

  const buscar = (texto: string, extra?: Record<string, string>) => {
    const s = texto.trim();
    if (s) setRec(anotar(s));
    const p = new URLSearchParams();
    if (s) p.set("q", s);
    if (v.cat) p.set("cat", v.cat.slug);
    for (const [k, val] of Object.entries(extra ?? {})) p.set(k, val);
    setSug(null);
    inRef.current?.blur();
    router.push(`${ruta}?${p}`);
  };
  const borrarRecientes = () => { guardar([]); setRec([]); };
  const quitarReciente = (x: string) => { const l = rec.filter((y) => y !== x); guardar(l); setRec(l); };
  const ir = (p: Record<string, string | number | null>) => {
    const u = new URL(location.href);
    for (const [k, val] of Object.entries(p)) val == null || val === "" ? u.searchParams.delete(k) : u.searchParams.set(k, String(val));
    router.push(`${u.pathname}?${u.searchParams}`);
  };
  const recomendar = `/recomendar?${new URLSearchParams(v.res?.falta || v.q ? { q: v.res?.falta?.t ?? v.q } : {})}`;
  const [fallo, decir] = useAvisoFallo();
  const es = v.lang === "es", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const pedirAlerta = async () => {
    const r = await conRed(() => avisameBusqueda(v.res?.falta?.t ?? v.q, v.res?.falta?.slug ?? v.cat?.slug ?? null));
    if (r.ok) setAlerta(true);
    else if ("entrar" in r && r.entrar) router.push(`/entrar?volver=${encodeURIComponent(location.pathname + location.search)}`);
    else decir(esFallo(r) ? E2(r.msg.es, r.msg.en) : E2("No se pudo. Prueba de nuevo.", "Could not do it. Try again."));
  };
  // 9m · Buscar con la voz (L95): el aviso la primera vez, la respuesta en Mi cuenta (o en este teléfono sin cuenta); 9t-2 · la misma lógica
  // que el desplegable de escritorio (./voz.ts). Lo que se oye se busca como si se hubiera escrito.
  const { voz, mic, hablar, aceptar: aceptarVoz, cancelar: cancelarVoz } = useVoz({ lang: v.lang, conSesion: v.conSesion, inicial: v.voz, onTexto: (x) => { setQ(x); buscar(x); } });

  const placeholder = v.cat ? f(t.phCat, { x: v.cat.name }) : t.ph;
  const verSugerencias = foco && !!q.trim() && q !== v.q && !!sug;
  const R = v.res;
  // 9t · «N NEGOCIOS · N PLATOS Y SERVICIOS · N EVENTOS» (prototipo sugVals cnt): lo que hay en cada parte de los resultados.
  const conteoGo = [sug?.total ? `${sug.total} ${sug.total === 1 ? t.negocio : t.negocios}` : "",
    sug?.conteos?.items ? `${sug.conteos.items} ${sug.conteos.items === 1 ? E2("PLATO O SERVICIO", "DISH OR SERVICE") : E2("PLATOS Y SERVICIOS", "DISHES & SERVICES")}` : "",
    sug?.conteos?.evts ? `${sug.conteos.evts} ${sug.conteos.evts === 1 ? E2("EVENTO", "EVENT") : E2("EVENTOS", "EVENTS")}` : ""].filter(Boolean).join(" · ") || t.irMeta;
  const secciones = sug ? [...new Set(sug.filas.map((x) => x.seccion))] : [];

  const aPreguntar = `/comunidad/nuevo?k=pregunta${v.q ? `&q=${encodeURIComponent(v.q)}` : ""}`, preguntar = () => router.push(aPreguntar);
  const vecinosMasCargar = async () => {
    if (!vecMas || vecCarga) return; setVecCarga(true);
    try { const r = await vecinosMas(v.q, vecMas); setVecL((l) => [...l, ...r.items.filter((y) => !l.some((z) => z.id === y.id))]); setVecMas(r.mas); } catch { /* sin red */ } finally { setVecCarga(false); }
  };
  // 9m · Vacantes en Buscar (L311): «Avísame de nuevas vacantes» (con cuenta; si no, entra primero).
  const [alertaVac, setAlertaVac] = useState(!!v.res?.vacantes?.alerta);
  const avisame = async () => {
    if (!v.conSesion) { router.push(`/entrar?volver=${encodeURIComponent(`/buscar?q=${encodeURIComponent(v.q)}`)}`); return; }
    const r = await conRed(() => vacantesAvisame());
    if (r.ok) setAlertaVac(true);
    else decir(esFallo(r) ? E2(r.msg.es, r.msg.en) : E2("No se pudo. Prueba de nuevo.", "Could not do it. Try again."));
  };

  return { router, ruta, t, f, q, setQ, foco, setFoco, sug, rec, quitarReciente, borrarRecientes, alerta, vecL, vecMas, vecCarga, vecinosMasCargar, buscar, ir, recomendar, fallo, pedirAlerta,
    voz, mic, hablar, aceptarVoz, cancelarVoz, placeholder, verSugerencias, R, es, E2, conteoGo, secciones, aPreguntar, preguntar, alertaVac, avisame };
}
