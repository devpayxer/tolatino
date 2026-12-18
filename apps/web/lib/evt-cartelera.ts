/* C-022 · La cartelera de Eventos (APP-EVT-BUSQ): la lógica de filtros, conteos, orden y páginas (el `TLEVQ` del Prototipo, con datos reales). Es PURA (sin base
   ni red): recibe una fila ligera por fecha viva (lib/evt-publico.ts · carteleraFilas, UNA consulta) y el estado que pide la dirección, y devuelve lo que se
   ve: qué eventos, cuántos hay en cada opción, cuántos en cada día. El servidor decide: el estado se valida contra listas CERRADAS (lo que no está en la lista
   se tira) y los conteos se agregan aquí, sin una consulta por opción (sin N+1). Una serie sale UNA vez (su primera fecha que pasa los filtros).
   Reglas de cada opción (el diseño dice el nombre; esto dice de dónde sale el dato):
   - Iconos: Bachata, Salsa, Merengue y típico, Reguetón y dembow, Banda y norteño → `events.genres` (event_genres, lo que el Super Admin ofrece); Karaoke y Comedia →
     el nombre del evento (no hay género «karaoke» ni «comedia» en el catálogo); Comida, Comunidad, Fe y Clases → `events.format` (comida · comunidad · fe · clase).
   - Cuándo (uno solo): Hoy · Esta noche (hoy, desde las 6 PM) · Este fin de semana (vie–dom de la ciudad) · Próximos 7 días (hoy y 6 días más).
   - Precio: Gratis (`entry` ≠ tickets) · Con boleto · Hasta $20 (gratis, o el boleto más barato ≤ $20).
   - Edad (`min_age`): Todas las edades (0) · Desde 18 (18) · 21 o más (21).
   - En el lugar: Mesas y VIP (`tables_cfg` con mesas) · Con artistas en vivo (línea de programa vigente) · Se repite cada semana (serie con `rep.k` = «w»).
   - Distancia: Todo · 1 mi · 3 mi (desde el punto de quien mira; un evento sin punto no pasa un tope de distancia). */
import { sumarDias } from "./evt-comun";

export const POR_PAGINA_DESKTOP = 12;
export const POR_PAGINA_MOVIL = 8;
/* Hasta cuántos días adelante se leen fechas (más allá no hay ni carrusel ni conteo) y cuántas filas como máximo (la lista de la ciudad cabe de sobra). */
export const DIAS_ADELANTE = 120;
export const FILAS_MAX = 4000;
/* «Esta noche»: eventos de hoy que empiezan desde las 6 PM (minuto del día de la ciudad). */
export const NOCHE_DESDE = 18 * 60;

export type FilaCartelera = {
  did: string; eid: string; ldate: string; h0: number; at: number; free: boolean; desde: number | null; edad: number; genres: string[]; fmt: string;
  repW: boolean; mesas: boolean; vivo: boolean; karaoke: boolean; comedia: boolean; van: number; mi: number | null;
};
export type DiasCartelera = { hoy: string; vie: string; dom: string };

type Sel = { id: string; test: (f: FilaCartelera, D: DiasCartelera) => boolean };
const tieneG = (f: FilaCartelera, ks: string[]) => f.genres.some((g) => ks.includes(g));
/* Los iconos de arriba. `icono` es el id del dibujo (tge-*): nada depende de cuál es. */
export const ICONOS: (Sel & { icono: string })[] = [
  { id: "bachata", icono: "tge-notes", test: (f) => tieneG(f, ["bachata"]) },
  { id: "salsa", icono: "tge-disco", test: (f) => tieneG(f, ["salsa"]) },
  { id: "merengue", icono: "tge-bunting", test: (f) => tieneG(f, ["merengue", "tipico"]) },
  { id: "urbano", icono: "tge-cocktail", test: (f) => tieneG(f, ["reggaeton", "dembow"]) },
  { id: "banda", icono: "tge-champagne", test: (f) => tieneG(f, ["banda", "norteno"]) },
  { id: "karaoke", icono: "tge-mic", test: (f) => f.karaoke || tieneG(f, ["karaoke"]) },
  { id: "comedia", icono: "tge-chat", test: (f) => f.comedia || tieneG(f, ["comedia"]) },
  { id: "comida", icono: "tge-plate", test: (f) => f.fmt === "comida" },
  { id: "comunidad", icono: "tge-soccer", test: (f) => f.fmt === "comunidad" },
  { id: "fe", icono: "tge-candle", test: (f) => f.fmt === "fe" },
  { id: "clase", icono: "tge-book", test: (f) => f.fmt === "clase" },
];

export type GrupoId = "cuando" | "precio" | "edad" | "lugar";
export const GRUPOS: { id: GrupoId; unico: boolean; opciones: Sel[] }[] = [
  { id: "cuando", unico: true, opciones: [
    { id: "hoy", test: (f, D) => f.ldate === D.hoy },
    { id: "noche", test: (f, D) => f.ldate === D.hoy && f.h0 >= NOCHE_DESDE },
    { id: "finde", test: (f, D) => f.ldate >= D.vie && f.ldate <= D.dom },
    { id: "semana", test: (f, D) => f.ldate <= sumarDias(D.hoy, 6) }] },
  { id: "precio", unico: false, opciones: [
    { id: "gratis", test: (f) => f.free },
    { id: "boleto", test: (f) => !f.free },
    { id: "20", test: (f) => f.free || (f.desde != null && f.desde <= 2000) }] },
  { id: "edad", unico: false, opciones: [
    { id: "todas", test: (f) => f.edad === 0 },
    { id: "18", test: (f) => f.edad === 18 },
    { id: "21", test: (f) => f.edad === 21 }] },
  { id: "lugar", unico: false, opciones: [
    { id: "mesas", test: (f) => f.mesas },
    { id: "vivo", test: (f) => f.vivo },
    { id: "rep", test: (f) => f.repW }] },
];
export const DISTANCIAS = [["all", 99], ["1", 1], ["3", 3]] as const;
export const ORDENES = ["fecha", "cerca", "pop"] as const;
export type OrdenCartelera = (typeof ORDENES)[number];

/* Lo que pide la dirección, ya validado. `dia`: «AAAA-MM-DD» (hoy … hoy+6), «mas» (de hoy+7 en adelante) o null. */
export type EstadoCartelera = {
  dia: string | null; iconos: string[]; cuando: string[]; precio: string[]; edad: string[]; lugar: string[]; dist: "all" | "1" | "3"; orden: OrdenCartelera; p: number;
};
export const ESTADO_VACIO: EstadoCartelera = { dia: null, iconos: [], cuando: [], precio: [], edad: [], lugar: [], dist: "all", orden: "fecha", p: 1 };

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const lista = (x: unknown): string[] => (typeof x === "string" ? [...new Set(x.split(",").map((k) => k.trim()).filter(Boolean))].slice(0, 20) : []);
const de = (x: unknown, validos: readonly string[]) => lista(x).filter((k) => validos.includes(k));
/* Lee la dirección contra las listas cerradas. Un día pasado, mal escrito o a más de 120 días no filtra; de hoy+7 en adelante es «mas»; elegir un día y un «Cuándo»
   a la vez deja el que se eligió después (en la dirección, «Cuándo» manda: igual que en el Prototipo, uno borra al otro). */
export function leerEstado(sp: Record<string, unknown>, hoy: string): EstadoCartelera {
  const raw = typeof sp.dia === "string" ? sp.dia : "";
  const dia = raw === "mas" ? "mas" : ISO.test(raw) && raw >= hoy && raw <= sumarDias(hoy, DIAS_ADELANTE) ? (raw >= sumarDias(hoy, 7) ? "mas" : raw) : null;
  const cuando = de(sp.cuando, GRUPOS[0]!.opciones.map((o) => o.id)).slice(0, 1);
  const dist = sp.dist === "1" || sp.dist === "3" ? sp.dist : "all";
  const orden = (ORDENES as readonly string[]).includes(String(sp.orden)) ? (sp.orden as OrdenCartelera) : "fecha";
  const p = Math.max(1, Math.min(9999, parseInt(String(sp.p ?? "1"), 10) || 1));
  return { dia: cuando.length ? null : dia, iconos: de(sp.i, ICONOS.map((x) => x.id)), cuando, precio: de(sp.precio, GRUPOS[1]!.opciones.map((o) => o.id)),
    edad: de(sp.edad, GRUPOS[2]!.opciones.map((o) => o.id)), lugar: de(sp.lugar, GRUPOS[3]!.opciones.map((o) => o.id)), dist, orden, p };
}
export const filtrosPuestos = (s: EstadoCartelera) => s.iconos.length + s.cuando.length + s.precio.length + s.edad.length + s.lugar.length + (s.dia ? 1 : 0) + (s.dist !== "all" ? 1 : 0);

/* La dirección de un estado (lo que cambia el criterio vuelve a la página 1: no lleva ?p). */
export function hrefCartelera(s: EstadoCartelera, cambio: Partial<EstadoCartelera> = {}, ancla = ""): string {
  const x = { ...s, p: 1, ...cambio }, q = new URLSearchParams();
  if (x.dia) q.set("dia", x.dia);
  if (x.cuando.length) q.set("cuando", x.cuando.join(","));
  if (x.iconos.length) q.set("i", x.iconos.join(","));
  if (x.precio.length) q.set("precio", x.precio.join(","));
  if (x.edad.length) q.set("edad", x.edad.join(","));
  if (x.lugar.length) q.set("lugar", x.lugar.join(","));
  if (x.dist !== "all") q.set("dist", x.dist);
  if (x.orden !== "fecha") q.set("orden", x.orden);
  if (x.p > 1) q.set("p", String(x.p));
  return `/eventos${q.size ? `?${q}` : ""}${ancla}`;
}
export const alternar = (xs: string[], k: string) => (xs.includes(k) ? xs.filter((x) => x !== k) : [...xs, k]);

/* ¿Esta fecha pasa los filtros? `salta` deja fuera un grupo (para contar «qué daría esta opción»): «dia», «icono», «dist» o un GrupoId. */
function pasa(f: FilaCartelera, s: EstadoCartelera, D: DiasCartelera, salta?: string): boolean {
  if (salta !== "icono" && s.iconos.length && !ICONOS.some((t) => s.iconos.includes(t.id) && t.test(f, D))) return false;
  if (salta !== "dia" && s.dia && (s.dia === "mas" ? f.ldate < sumarDias(D.hoy, 7) : f.ldate !== s.dia)) return false;
  for (const g of GRUPOS) {
    if (salta === g.id) continue;
    const on = s[g.id];
    if (on.length && !g.opciones.some((o) => on.includes(o.id) && o.test(f, D))) return false;
  }
  if (salta !== "dist" && s.dist !== "all") { const tope = DISTANCIAS.find((d) => d[0] === s.dist)![1]; if (f.mi == null || f.mi > tope) return false; }
  return true;
}
const contar = (filas: FilaCartelera[], ok: (f: FilaCartelera) => boolean) => { const v = new Set<string>(); for (const f of filas) if (ok(f)) v.add(f.eid); return v.size; };

export type Cartelera = {
  /* Los eventos que pasan, ordenados: una fecha por evento (la primera que pasa). */
  lista: FilaCartelera[]; total: number; pagina: number; paginas: number; porPagina: number; desde: number; hasta: number; pagina_ids: string[];
  /* 0 = hoy … 6 = hoy+6, 7 = «más» */
  dias: { i: number; fecha: string; n: number }[];
  iconos: Record<string, number>; grupos: Record<string, Record<string, number>>;
  cifras: { eventos: number; hoy: number; gratisSemana: number };
};

export function armarCartelera(filas: FilaCartelera[], s: EstadoCartelera, D: DiasCartelera, movil: boolean, fijados: string[] = []): Cartelera {
  const por = movil ? POR_PAGINA_MOVIL : POR_PAGINA_DESKTOP;
  // La fecha de cada evento: la primera (filas en orden starts_at, id) que pasa todos los filtros.
  const primera = new Map<string, FilaCartelera>();
  for (const f of filas) if (!primera.has(f.eid) && pasa(f, s, D)) primera.set(f.eid, f);
  const todos = [...primera.values()];
  const cmp: Record<OrdenCartelera, (a: FilaCartelera, b: FilaCartelera) => number> = {
    fecha: (a, b) => a.at - b.at,
    cerca: (a, b) => (a.mi ?? 1e9) - (b.mi ?? 1e9) || a.at - b.at,
    pop: (a, b) => b.van - a.van || a.at - b.at,
  };
  let lista = todos.slice().sort((a, b) => cmp[s.orden](a, b) || Number(a.did) - Number(b.did));
  // Lo que fijó el equipo (Destacados de Eventos, 9t) sale primero en el orden por fecha, en el orden en que se fijaron.
  if (s.orden === "fecha" && fijados.length) {
    const pos = new Map(fijados.map((e, i) => [e, i]));
    lista = [...lista.filter((f) => pos.has(f.eid)).sort((a, b) => pos.get(a.eid)! - pos.get(b.eid)!), ...lista.filter((f) => !pos.has(f.eid))];
  }
  const paginas = Math.max(1, Math.ceil(lista.length / por)), pagina = Math.min(s.p, paginas);
  const ini = (pagina - 1) * por, trozo = lista.slice(ini, ini + por);
  const dias = Array.from({ length: 8 }, (_, i) => {
    const fecha = i === 7 ? "mas" : sumarDias(D.hoy, i);
    return { i, fecha, n: contar(filas, (f) => (i === 7 ? f.ldate >= sumarDias(D.hoy, 7) : f.ldate === fecha) && pasa(f, s, D, "dia")) };
  });
  const iconos: Record<string, number> = {};
  for (const t of ICONOS) iconos[t.id] = contar(filas, (f) => t.test(f, D) && pasa(f, s, D, "icono"));
  const grupos: Record<string, Record<string, number>> = {};
  for (const g of GRUPOS) { grupos[g.id] = {}; for (const o of g.opciones) grupos[g.id]![o.id] = contar(filas, (f) => o.test(f, D) && pasa(f, s, D, g.id)); }
  const sem = sumarDias(D.hoy, 6);
  return {
    lista, total: lista.length, pagina, paginas, porPagina: por, desde: lista.length ? ini + 1 : 0, hasta: ini + trozo.length, pagina_ids: trozo.map((f) => f.did),
    dias, iconos, grupos,
    cifras: { eventos: contar(filas, () => true), hoy: contar(filas, (f) => f.ldate === D.hoy), gratisSemana: contar(filas, (f) => f.free && f.ldate <= sem) },
  };
}
