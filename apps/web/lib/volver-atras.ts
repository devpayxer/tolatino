"use client";
/* 1 ene (MT) · La flecha de volver, en un solo lugar. Volver NUNCA añade una entrada al historial: con una pantalla que retrocede (la página del negocio) y otra que
   empuja (todo lo que cuelga de ella), la flecha daba vueltas entre las dos sin fin.
   - volverA(router, arriba): una pantalla que tiene otra encima (Urgencia → su negocio). Si esa pantalla ya está detrás, retrocede hasta ella, aunque haya formularios
     en medio; si no está (enlace directo, aviso), la pone EN LUGAR de esta.
   - volverAntes(router, siNada, salta): una pantalla a la que se llega de muchos lados (la página del negocio, una lista, Buscar): a la de antes, saltando lo que no
     es un lugar al que volver; sin nada antes, `siNada` en lugar de esta.
   Cada entrada del navegador lleva su número (history.state.tlI) y la pestaña guarda la lista de direcciones (sessionStorage): sirve tras recargar, y el «atrás» del
   navegador, el gesto del iPhone y el botón de Android siguen siendo los suyos. Lo que hubo antes de salir a otro sitio (un banco, Google) no cuenta. */
import { refrescar } from "./nativo/senal";

type Ruteador = { push: (h: string, o?: { scroll?: boolean }) => void; replace: (h: string, o?: { scroll?: boolean }) => void; refresh: () => void };
type Pila = { i: number; u: string[]; corte: number };
const LLAVE = "tl.pila";
let memoria: Pila | null = null, puesta = false, yendo = false, reemplaza = false, vuelta: URL | null = null;

const aqui = () => location.pathname + location.search;
function lee(): Pila | null {
  try { const p = JSON.parse(sessionStorage.getItem(LLAVE) ?? "null") as Pila | null; if (p && Number.isInteger(p.i) && Array.isArray(p.u) && Number.isInteger(p.corte)) return p; } catch { /* sin almacenamiento: la de memoria */ }
  return memoria;
}
function guarda(p: Pila) { memoria = p; try { sessionStorage.setItem(LLAVE, JSON.stringify(p)); } catch { /* vale la de memoria */ } }
const numero = (): number | null => { const n = (history.state as { tlI?: unknown } | null)?.tlI; return typeof n === "number" ? n : null; };

/* La lista con el número de la entrada en la que se está. Una entrada sin número (recién llegada, o un enlace con #) se numera aquí. */
function actual(nueva = false): Pila {
  const p = lee(), n = numero();
  if (n !== null && p) { p.i = n; p.u[n] = aqui(); if (n < p.corte) p.corte = 0; guarda(p); return p; }
  const deAqui = !!p && (!nueva || (!!document.referrer && new URL(document.referrer).origin === location.origin)), i = n ?? (p ? p.i + 1 : 0);
  const q: Pila = { i, u: [...(p?.u ?? []).slice(0, i)], corte: deAqui ? p!.corte : i };
  q.u[i] = aqui(); guarda(q);
  if (n === null) History.prototype.replaceState.call(history, { ...(history.state as object | null), tlI: i }, "");
  return q;
}

/* Lo carga app/_cascara/Arranque.tsx, en la raíz. Se instala al cargar el código (antes de que Next guarde su copia de pushState y replaceState): cada entrada nace con su número. */
function instala() {
  if (puesta) return;
  puesta = true;
  actual(true);
  const empuja = history.pushState, pone = history.replaceState;
  history.pushState = function (d: unknown, t: string, url?: string | URL | null) {
    const p = actual(), i = p.i + 1;
    empuja.call(history, { ...(d as object | null), tlI: i }, t, url);
    guarda({ i, u: [...p.u.slice(0, i), aqui()], corte: p.corte });
    vuelta = null; deja?.(); // se fue a otra pantalla: lo que llegue después ya no es la vuelta
  };
  history.replaceState = function (d: unknown, t: string, url?: string | URL | null) {
    const i = actual().i;
    pone.call(history, { ...(d as object | null), tlI: i }, t, url);
    actual();
  };
  window.addEventListener("popstate", () => { actual(); });
  window.addEventListener("pageshow", () => { yendo = false; actual(); });
}
if (typeof window !== "undefined") instala();

/* Detrás de esta, la más cercana que cumpla; nunca más allá de la última vez que se salió a otro sitio. */
function detras(vale: (u: URL) => boolean): { n: number; u: URL } | null {
  const p = actual();
  for (let j = p.i - 1; j >= p.corte; j--) { const d = p.u[j]; if (!d) continue; const u = new URL(d, location.origin); if (vale(u)) return { n: j - p.i, u }; }
  return null;
}
function enLugar(r: Ruteador, a: string, o?: { scroll?: boolean }) { reemplaza = true; r.replace(a, o); }

/* Retrocede hasta esa entrada. Si el navegador no la tenía (una pestaña abierta desde otra hereda la lista, no el historial), cae en `a` en lugar de esta.
   2 ene · En un teléfono cargado el retroceso puede tardar más que la espera: entonces se pone `a`, pero se sigue escuchando, y si el retroceso llega después y
   la pisa, se hace lo que tocaba al llegar (antes se quedaba sin la pestaña pedida, en «Resumen»). */
const ESPERA = 4000;
let deja: (() => void) | null = null;
function retrocede(r: Ruteador, n: number, ruta: string, a: string, alLlegar?: () => void) {
  deja?.();
  if (history.length <= -n) { enLugar(r, a); return; }
  yendo = true;
  let tarde = false;
  const llega = () => { setTimeout(() => { if (deja !== suelta) return; suelta(); if (location.pathname === ruta) alLlegar?.(); else if (!tarde) enLugar(r, a); }, 0); };
  const reloj = setTimeout(() => { tarde = true; yendo = false; enLugar(r, a); }, ESPERA);
  const suelta = () => { window.removeEventListener("popstate", llega); clearTimeout(reloj); yendo = false; deja = null; };
  deja = suelta;
  window.addEventListener("popstate", llega);
  history.go(n);
}

export function volverA(r: Ruteador, arriba: string, o?: { scroll?: boolean }): void {
  if (yendo) return;
  const a = new URL(arriba, location.href), misma = a.pathname === location.pathname;
  const d = detras((u) => u.pathname === a.pathname && (!misma || u.search === a.search));
  if (!d) { enLugar(r, a.pathname + a.search + a.hash, o); return; }
  /* Lo que pide la flecha (?tab=, ?fecha=) manda; lo demás que tuviera esa pantalla (sus filtros) se queda. */
  const q = new URLSearchParams(d.u.search); a.searchParams.forEach((v, k) => q.set(k, v));
  const igual = [...a.searchParams].every(([k, v]) => d.u.searchParams.get(k) === v), destino = q.size ? `${a.pathname}?${q}` : a.pathname;
  vuelta = a;
  /* Al volver se ve lo de ahora (un pedido cancelado, una ayuda pedida), como cuando se entraba de nuevo. */
  retrocede(r, d.n, a.pathname, destino, () => { if (igual) refrescar(r); else r.replace(destino, { scroll: false }); });
}

/* Lo que no es un lugar al que volver: entrar, elegir la dirección a mitad de un pedido y los pagos. */
const DE_PASO = /^\/(entrar|pago)(\/|$)|\/pagar(\/|$)|^\/cuenta\/direcciones(\/|$)/;
export function volverAntes(r: Ruteador, siNada: string, salta?: (ruta: string) => boolean): void {
  if (yendo) return;
  const d = detras((u) => !DE_PASO.test(u.pathname) && !salta?.(u.pathname));
  if (!d) { enLugar(r, siNada); return; }
  vuelta = null;
  retrocede(r, d.n, d.u.pathname, d.u.pathname + d.u.search);
}
/* La página del negocio: a donde se encontró (lista, Buscar, Inicio, Pedidos…), nunca a otra vista de ella misma. */
export const volverDelNegocio = (r: Ruteador, id: string, lista: string): void => volverAntes(r, lista, (ruta) => ruta === `/n/${id}` || ruta.startsWith(`/n/${id}/`));

/* Mi cuenta: a la pantalla de arriba; un chat, a donde se abrió (el negocio, un pedido, la lista de mensajes). */
export const volverDeCuenta = (r: Ruteador, arriba?: string | null): void => (/^\/cuenta\/mensajes\/./.test(location.pathname) ? volverAntes(r, arriba ?? "/cuenta", (ruta) => ruta === location.pathname) : volverA(r, arriba ?? "/cuenta"));
/* Un enlace de verdad (se puede abrir en otra pestaña) que al tocarlo vuelve. */
export function alTocar(e: { preventDefault: () => void; metaKey: boolean; ctrlKey: boolean; shiftKey: boolean }, f: () => void): void { if (e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); f(); }
/* El panel: su flecha llama a las mismas funciones que su menú; dentro de `volviendo`, ir a una pantalla es volver a ella. */
let sube = false;
export function volviendo(f: () => void): void { sube = true; try { f(); } finally { sube = false; } }
export const conVolver = <R extends Ruteador>(r: R): R => ({ ...r, push: (h: string, o?: { scroll?: boolean }) => (sube ? volverA(r, h, o) : r.push(h, o)) });

/* El ?tab= que pidió la flecha al volver a esta pantalla: la entrada a la que se retrocede puede no llevarlo. */
export const alVolverCon = (clave: string): string | null => (vuelta && typeof location !== "undefined" && vuelta.pathname === location.pathname ? vuelta.searchParams.get(clave) : null);
/* ¿El cambio de pantalla que acaba de pasar fue un «volver» que puso una en lugar de otra? (limpio/Pasos.tsx la desliza desde la izquierda.) */
export const fueVuelta = (): boolean => { const x = reemplaza; reemplaza = false; return x; };
