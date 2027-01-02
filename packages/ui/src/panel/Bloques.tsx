"use client";
/* Bloques del Panel del negocio v2 (diseño «To'Latino Panel negocio v2», plantilla L96–360): el panel es un marco y un
   renderizador de bloques. Cada bloque se copió 1:1 de la plantilla del diseño (estilos y textos por defecto); los
   colores son tokens. Las pantallas del panel arman listas de bloques y las pinta <PanelBloques>. */
import type React from "react";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { CSSProperties, ReactNode } from "react";
import * as DS from "../ds/index";
import type { ComponentType } from "react";
import { fotoCss, fotoFondo } from "../foto";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { Icon, Button, Chip, Tag, SelectBox, QtyStepper, SelectionBar, MenuItemRow, OptionGroup } = DS as unknown as Record<"Icon" | "Button" | "Chip" | "Tag" | "SelectBox" | "QtyStepper" | "SelectionBar" | "MenuItemRow" | "OptionGroup", ComponentType<any>>;
const MONO = "'JetBrains Mono',monospace";
type Fn = () => void;
/* 21 nov · Un paso (− valor +) que guarda en el servidor en cada toque. Los cierres onM/onP de la pantalla calculan desde el valor que tenían al
   pintarse: un segundo toque antes de que vuelva el guardado salía del valor viejo y se perdía un incremento (o se guardaba dos veces el mismo).
   Con srv, el paso (Paso) lleva la cuenta: muestra y calcula desde el ÚLTIMO valor pedido (sig(base, ±1)), manda uno a la vez y, al terminar,
   lo último que se pidió; si el servidor dice que no (save devuelve false) vuelve al valor que tiene el servidor (n). Guardián pasoQueSuma.
   Dos pasos que guardan el MISMO registro entero (Desde y Hasta mandan el par `edad`) comparten un `grupo`: una sola cola de guardado, y cada
   save/sig recibe `pedido` = el último valor pedido de cada paso del grupo (por su campo), para mandar el registro con todos los valores pedidos. */
export type PasoGrupo = { id: string; campo: string }; // id: el registro (único por negocio y pantalla); campo: cuál de sus valores es este paso
export type PasoSrv = {
  n: number; // lo que tiene el servidor (el valor de la pantalla al pintarse)
  sig: (n: number, d: 1 | -1, pedido: Record<string, number>) => number | undefined; // el valor que sigue de n (undefined: ya no se puede; n: no cambia)
  fmt: (n: number) => string; // cómo se dice un valor
  save: (n: number, desde: number, pedido: Record<string, number>) => Promise<boolean> | void; // guarda n; desde = el valor que se supone que ya tiene el servidor (para quien guarda cambios)
  tope?: (d: 1 | -1) => void; // el aviso que la pantalla ya daba al tocar más allá del límite
  grupo?: PasoGrupo; // pasos de un mismo registro: comparten cola y `pedido`
};
// v: lo que dice el paso mientras nadie lo toca, si no es fmt(n) (un valor sin poner dice «—» y el primer toque sale de su valor de partida).
export function pasoSrv(p: { t: string; s?: string; v?: string } & PasoSrv): Extract<Bloque, { type: "step" }> {
  const { t, s, v, ...srv } = p;
  const va = (d: 1 | -1): Fn => () => { const x = srv.sig(srv.n, d, {}); if (x === undefined) srv.tope?.(d); else if (x !== srv.n) void srv.save(x, srv.n, {}); };
  return { type: "step", t, ...(s ? { s } : {}), v: v ?? srv.fmt(srv.n), onM: va(-1), onP: va(1), srv };
}
// 9c · Enter y Espacio activan lo que es un botón con rol (solo con el foco en el propio elemento, para no robarle la tecla a un campo de dentro).
export const tecla = (fn?: Fn) => fn ? (e: React.KeyboardEvent<HTMLElement>) => { if ((e.key === "Enter" || e.key === " ") && e.target === e.currentTarget) { e.preventDefault(); fn(); } } : undefined;
const K: CSSProperties = { font: `700 9.5px ${MONO}`, letterSpacing: ".14em", color: "rgba(11,14,18,.6)" };

/* 23 dic · Las pestañas son UNA parada del tabulador (la elegida; si no hay, la primera) y entre ellas se va con las flechas. Sin esto, las del Super Admin
   y las del panel no se alcanzaban con el teclado (axe «scrollable-region-focusable», 50 pantallas). Prueba: axe23d. */
export const foco = (L: { on: boolean }[], i: number) => (L[i]!.on || (i === 0 && !L.some((x) => x.on)) ? 0 : -1);

/* 9c · Las flechas entre pestañas (como __ds_scope.__flechas del sistema y flechas() de apps/web/lib/tec.ts): ← → en círculo, Inicio y Fin. */
export function flechas(e: React.KeyboardEvent<HTMLElement>) {
  const k = e.key;
  if (k !== "ArrowRight" && k !== "ArrowLeft" && k !== "Home" && k !== "End") return;
  const L = [...e.currentTarget.querySelectorAll<HTMLElement>('[role="tab"]')], i = L.indexOf(document.activeElement as HTMLElement);
  if (i < 0 || !L.length) return;
  e.preventDefault();
  const j = k === "Home" ? 0 : k === "End" ? L.length - 1 : (i + (k === "ArrowRight" ? 1 : -1) + L.length) % L.length;
  L[j]!.focus();
  L[j]!.scrollIntoView?.({ block: "nearest", inline: "nearest" });
}

export type Accion = { l: string; v?: string; icon?: string | null; off?: boolean; onClick?: Fn };
export type Fila = {
  t: string; s?: string; m?: string; mFg?: string; tFg?: string; img?: string; imgIni?: string; imgW?: string; icon?: string; ibg?: string; ifg?: string;
  tag?: string | null; tone?: string; r?: string; chev?: boolean; onClick?: Fn; compact?: boolean; bg?: string; bd?: string; dim?: boolean;
  acts?: Accion[]; lock?: boolean; tgOn?: boolean; tgBusy?: boolean; onTg?: Fn; sel?: { on: boolean; onClick: Fn }; key?: string;
  qv?: number; onQm?: Fn; onQp?: Fn;
};
export type Dia = { d: string; today?: boolean; h: string; hFg?: string; on: boolean; open?: boolean; onOpen?: Fn; onTg?: Fn; aL?: string; bL?: string; aM?: Fn; aP?: Fn; bM?: Fn; bP?: Fn; a2L?: string; b2L?: string; a2M?: Fn; a2P?: Fn; b2M?: Fn; b2P?: Fn; twoL?: string; onTwo?: Fn; onCopy?: Fn };
/* 28 dic (LU) · lim: qué es este bloque para la pantalla del panel nuevo que lo coloca en su sitio (Inicio y el detalle de un pedido). Al pintor de siempre no le dice nada. */
export type Bloque = BloqueDe & { lim?: string };
type BloqueDe =
  | { type: "head"; t: string; s?: string; eye?: string; onBack?: Fn; act?: Accion; h1?: number }
  | { type: "hero"; t: string; s?: string; kn?: number; ph?: string; ini?: string; st: string; stFg: string; stDot: string; plan?: string; planV?: string; kpis: { v: string; k: string; s?: string; sFg?: string; onClick?: Fn }[]; acts: { l: string; icon: string; bg?: string; fg?: string; onClick?: Fn }[] }
  | { type: "kpis"; cols?: string; items: { k: string; v: string; s?: string; sFg?: string; bg?: string; fg?: string; bd?: string; onClick?: Fn }[] }
  | { type: "tabs"; envuelve?: boolean /* panel nuevo: bajan a otra línea en vez de correr */; items: { l: string; n?: string; on: boolean; onClick: Fn }[] }
  | { type: "chips"; ancla?: string; k?: string; help?: string; items: { l: string; v: string; onClick?: Fn }[] }
  | { type: "group"; ancla?: string; k: string; first?: boolean; link?: string; onLink?: Fn; link2?: string; onLink2?: Fn }
  | { type: "rows"; k?: string; link?: string; onLink?: Fn; cols?: string; gap?: string; items: Fila[] }
  /* 24 dic · falta: es el porqué de un «Guardar» apagado; el panel en el teléfono la pone en la barra de «Guardar», a la vista. */
  | { type: "note"; t: string; tone?: "info" | "ok" | "warn" | "danger" | "ink"; icon?: string; cta?: string; onCta?: Fn; falta?: boolean; ver?: boolean /* al salir, la pantalla baja hasta ella */ }
  // 8i · Sin cta: el mismo aviso PRO, solo informativo (dentro de las apps de las tiendas no se ofrece comprar Pro).
  | { type: "lock"; t: string; s: string; cta?: string; onCta?: Fn }
  | { type: "kv"; cols?: number; items: { k: string; v: string; fg?: string }[] }
  // 23 nov · oculto: el campo no muestra lo escrito (una llave que se pega); mismo aspecto, sin autocompletar, sin corrector y sin mayúscula automática.
  | ({ type: "dinero" } & CampoDineroProps)
  | ({ type: "cantidad" } & CampoCantidadProps)
  | { type: "field"; k: string; val: string; onChange: (v: string) => void; ph?: string; area?: boolean; rows?: number; count?: string; help?: string; lock?: boolean; pre?: string; suf?: string; im?: string; max?: number; oculto?: boolean }
  /* 21 nov · srv: un paso que GUARDA EN EL SERVIDOR en cada toque (ver pasoSrv). Sin srv, onM/onP mandan (estado local de la pantalla). */
  | { type: "step"; t: string; s?: string; v: string; onM: Fn; onP: Fn; srv?: PasoSrv }
  | { type: "photos"; k?: string; count?: string; cols?: number; items: { bg: string; on?: boolean; tag?: string; onClick?: Fn; key?: string }[]; addL?: string; onAdd?: Fn; selActs?: Accion[] }
  | { type: "hours"; items: Dia[]; todayL: string; openK: string; closeK: string; copyL: string; free?: boolean }
  | { type: "empty"; icon: string; t: string; s: string; cta?: string; onCta?: Fn }
  | { type: "acts"; pt?: string; items: Accion[] }
  /* Línea de tiempo del Panel v2 (isTimeline): HISTORIAL de un pedido, una cita o la prueba. now = el punto actual (Action),
     future = lo que falta (hueco). */
  | { type: "timeline"; k?: string; items: { t: string; s?: string; now?: boolean; future?: boolean }[] }
  /* Panel v2 · bl('thread'): la reseña (o el mensaje) a la izquierda y la respuesta del negocio a la derecha. */
  /* 9t · Mensajes: img = la foto del mensaje (180 × 140, se abre aparte, como la del chat de Soporte); imgL = lo que dice en su lugar si no se
     puede ver («Foto en revisión»); tr = la línea «Ver traducción» (la misma de la Comunidad) bajo la burbuja. */
  | { type: "thread"; items: { t: string; mine?: boolean; m?: string; soft?: boolean; img?: string | null; imgL?: string; imgAlt?: string; tr?: ReactNode; key?: string }[] }
  /* Panel v2 · novPrev: «Así se ve» una novedad, con la PostCard del sistema. */
  | { type: "nprev"; k?: string; name: string; logo?: string; tags: { label: string; tone: string }[]; body: string; photos: string[]; foot?: string }
  /* Plantilla del Panel v2 (isUtabs, isSearch, isBulk, isMprev): pestañas con ícono y cuenta, buscador con enlace,
     barra de selección en lote (SelectionBar 2af) y «Así se ve en tu menú» (MenuItemRow 2i). */
  | { type: "utabs"; wrap?: boolean; items: { l: string; icon: string; n?: string; warn?: boolean; on: boolean; onClick: Fn }[] }
  | { type: "search"; val: string; ph: string; onChange: (v: string) => void; onClear?: Fn; link?: string; onLink?: Fn; linkOn?: boolean }
  | { type: "bulk"; t: string; allL?: string; onAll?: Fn; onClose: Fn; acts: { l: string; icon: string; on?: boolean; off?: boolean; onClick: Fn }[]; subK?: string; sub?: { l: string; danger?: boolean; onClick: Fn }[]; top?: string }
  | { type: "gprev"; k: string; title: string; meta: string; req: boolean; reqL: string; multi: boolean; options: { label: string; price: string; disabled?: boolean }[] }
  | { type: "mprev"; k: string; name: string; desc?: string; price: string; tags?: { label: string; tone: string }[]; image?: string; off?: boolean }
  /* Plantilla del Panel v2 (isRvar): un área de mesas (Salón, Terraza, Barra) con su interruptor y sus mesas por tamaño. */
  | { type: "rvar"; icon: string; t: string; s: string; on: boolean; onTg: Fn; onClick: Fn; chips: { l: string }[]; editL?: string; open?: boolean }
  /* Plantilla del Panel v2 (isEvbuy): tarjetas que se abren (reservaciones, compras de entradas): iniciales, nombre, hora,
     etiqueta, líneas con ícono y, abierta, el detalle y las acciones. */
  | { type: "evbuy"; items: { key?: string; ini: string; pend?: boolean; n: string; m?: string; total?: string; tag?: string; tone?: string; dim?: boolean; open: boolean; onClick: Fn;
      lines: { icon: string; l: string; tone?: "ink" | "action" | "pro" }[]; det: { l: string; v: string }[]; totL?: string; totV?: string; acts: Accion[] }[] }
  | { type: "rvsum"; icon: string; t: string; s?: string; tag?: string; tone?: string; progT: string; progR: string; pct: string; barC: string; stats: { k: string; v: string; s?: string; fg?: string }[]; tools: { l: string; icon: string; onClick?: Fn }[] }
  /* Plantilla del Panel v2 (isEvrow, DASH-EVENTOS): tarjetas de eventos con cartel 78×104 y la fecha en caja, tipo + etiqueta, título,
     cuándo, barra de lo vendido o apuntado y la cifra a la derecha. */
  | { type: "evrow"; cols?: string; items: { key?: string; img?: string; bm: string; bd: string; m: string; tag?: string; tone?: string; t: string; s: string; hasBar?: boolean; pct?: string; barC?: string; l: string; r: string; op?: number; onClick?: Fn }[] }
  /* isCal (evCalB): mes con flechas, la cuadrícula de días (fondo, color, anillo, tachado, punto) y la leyenda. */
  | { type: "cal"; month: string; onPrev?: Fn; prevOff?: boolean; onNext?: Fn; nextOff?: boolean; wd: string[]; days: { n: string; bg?: string; fg?: string; ring?: string; td?: string; fw?: number; dot?: string; off?: boolean; onClick?: Fn; label?: string }[]; leg?: { c: string; r: string; t: string }[]; s?: string }
  /* isEvhd (evView): volver, rótulo y etiqueta; cartel, título, cuándo y dónde; progreso; 3 cifras; botón principal y herramientas. */
  | { type: "evhd"; onBack?: Fn; eye: string; tag?: string; tone?: string; img?: string; t: string; when: string; where: string; progT?: string; progR?: string; pct?: string; barC?: string;
      stats: { k: string; v: string; s?: string }[]; mainL?: string; mainIcon?: string; onMain?: Fn; tools: { l: string; icon: string; onClick?: Fn }[];
      /* hasDates (evView, 6f): FECHA QUE ESTÁS VIENDO · N FECHAS: chips de las fechas de una serie; la elegida, en tinta. */
      datesK?: string; dates?: { l: string; on: boolean; onClick?: Fn; key?: string }[] }
  /* isChart (evView · VENDIDOS POR DÍA): rótulo y cifra, barras (la marcada en Action, las demás al 35 %) con su letra y una nota. */
  | { type: "chart"; k: string; v: string; bars: { h: string; on?: boolean; l?: string }[]; s?: string }
  /* 8e · El mapa en vivo de una entrega (hueco #6 de fase8-apps.md): RadiusMap del sistema (2ag) sin círculo, con las teselas, el pin (centro) y
     los puntos que arma la pantalla (lib/mapa-ruta.ts). */
  // 9m · Una pieza compuesta que no cabe en estos bloques (la dirección con sus sugerencias y el pin ajustable): la pantalla la arma con piezas del sistema.
  | { type: "pieza"; el: ReactNode }
  | { type: "mapa"; k: string; r?: string; tiles: { src: string; left: number; top: number }[]; dots: { x: number; y: number; color: string }[]; place?: string; towns?: string; note?: string };

const toque = (on: boolean): CSSProperties => ({ width: 42, height: 24, borderRadius: 99, background: on ? "var(--tl-ink)" : "rgba(11,14,18,.18)", position: "relative", flex: "none", cursor: "pointer", transition: "background .2s" });
const bolita = (on: boolean): CSSProperties => ({ position: "absolute", top: 3, left: 3, width: 18, height: 18, borderRadius: 99, background: "var(--tl-white)", transform: `translateX(${on ? 18 : 0}px)`, transition: "transform .2s" });
/* Una nota con `ver`: cuando sale, la pantalla baja hasta ella (una confirmación al final de una hoja larga no se queda sin ver). */
export const llevaAqui = (el: HTMLElement | null) => { el?.scrollIntoView?.({ block: "center" }); };
const NOTA = { info: ["rgba(75,55,245,.07)", "var(--tl-action-ink)", "info"], ok: ["rgba(0,229,196,.12)", "var(--tl-open-text)", "check"], warn: ["rgba(255,176,32,.14)", "var(--tl-pro-ink)", "warning"], danger: ["rgba(192,57,43,.06)", "var(--tl-danger)", "warning"], ink: ["var(--tl-ink)", "var(--tl-white)", "bolt"] } as const;
/* 24 dic · Doble toque en un botón de una fila: al contestar la primera, la lista sube y el segundo toque caía en la MISMA posición sobre la fila de otra persona (aceptaba su pedido).
   Un toque en el mismo lugar, sobre otra fila y a menos de 600 ms del anterior, no cuenta. El teclado (detail 0) no pasa por aquí.
   28 dic · Con el servidor lento, 600 ms desde el toque no bastan. Va por estado: filasOcupadas(true) al mandar la acción deja sin efecto TODOS los botones de
   fila; filasOcupadas(false), con la lista ya vuelta a pintar, los suelta 600 ms después. Quien sigue tocando renueva ese margen. Mientras tanto el botón lo
   dice (aria-disabled, useFilasDetenidas), sin apagarse: no pierde el foco del teclado. */
let ultimoToque = { t: 0, x: 0, y: 0, fila: "" }, enCurso = false, margen: ReturnType<typeof setTimeout> | undefined;
const alSoltar = new Set<() => void>(), detener = (si: boolean) => { if (enCurso !== si) { enCurso = si; alSoltar.forEach((f) => f()); } };
export const filasOcupadas = (si: boolean): void => {
  clearTimeout(margen); margen = undefined;
  if (si) detener(true); else if (enCurso) margen = setTimeout(() => { margen = undefined; detener(false); }, 600);
};
export const useFilasDetenidas = (): true | undefined => useSyncExternalStore((f) => { alSoltar.add(f); return () => { alSoltar.delete(f); }; }, () => enCurso, () => false) || undefined;
export const toqueDeRebote = (e: React.MouseEvent | undefined, fila: string): boolean => {
  if (enCurso) { if (margen) filasOcupadas(false); return true; }
  if (!e || !e.detail) return false;
  const a = ultimoToque, t = Date.now(), rebote = t - a.t < 600 && a.fila !== fila && Math.abs(e.clientX - a.x) < 48 && Math.abs(e.clientY - a.y) < 48;
  if (!rebote) ultimoToque = { t, x: e.clientX, y: e.clientY, fila };
  return rebote;
};
const BotonActo = ({ a, fila }: { a: Accion; fila: string }) => { const quieto = useFilasDetenidas(); return <Button variant={a.v ?? "secondary"} size="sm" icon={a.icon ?? undefined} disabled={a.off} aria-disabled={a.off || quieto} onClick={(e?: React.MouseEvent) => { e?.stopPropagation?.(); if (!toqueDeRebote(e, fila)) a.onClick?.(); }}>{a.l}</Button>; };
/* El rol y el teclado de lo que se toca; el onClick va en la caja de afuera, y desde aquí sube solo. */
const BOTON = (fn?: Fn) => (fn ? { role: "button", tabIndex: 0, onKeyDown: tecla(fn) } as const : {});
const para = (e: { stopPropagation: () => void }) => e.stopPropagation();

/* 10 dic (W4, LAUNCH «Interruptores con el mismo patrón en el panel y el admin») · El interruptor del sistema ESPERA SU ACCIÓN. Decenas de `onTg: () => run(… !x.on …)`
   del panel del negocio y del Super Admin mandan lo CONTRARIO de las props que ven; dos toques rápidos, antes de que la pantalla se refresque, mandaban el mismo
   valor dos veces (o lo dejaban al revés). Ahora, por interruptor: un toque pone un candado SÍNCRONO (una referencia: dos toques en el mismo cuadro no pasan los
   dos) que se suelta cuando cambia el valor que se muestra (llegó la respuesta), o 1,5 s después de que la acción terminó (si devolvió una promesa; mientras
   la promesa sigue pendiente el candado sigue puesto) o de que se tocó (si no devolvió nada); tope de seguridad: a los 15 s se suelta de todos modos (una
   promesa que nunca termina no deja el interruptor muerto). Mientras tanto se ve ocupado (aria-busy, media opacidad) y no llama a onTg. `busy` (tgBusy) sigue
   siendo el pendiente de quien lo pasa. Con stop={false} el toque sigue subiendo a la fila (como antes el de «rvar»).
   Guardián interruptorEsperaSuAccion. */
export function Interruptor({ on, label, busy, onTg, stop = true, limpio }: { on: boolean; label: string; busy?: boolean; onTg?: () => unknown; stop?: boolean; limpio?: boolean /* 28 dic · el aspecto del panel «Limpio» (limpio.css); el candado es el mismo */ }) {
  const [espera, setEspera] = useState(false);
  const llave = useRef(false), timer = useRef<ReturnType<typeof setTimeout> | null>(null), tope = useRef<ReturnType<typeof setTimeout> | null>(null), vivo = useRef(true);
  const soltar = () => { llave.current = false; if (timer.current) { clearTimeout(timer.current); timer.current = null; } if (tope.current) { clearTimeout(tope.current); tope.current = null; } if (vivo.current) setEspera(false); };
  useEffect(() => { soltar(); }, [on]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { vivo.current = true; return () => { vivo.current = false; if (timer.current) clearTimeout(timer.current); if (tope.current) clearTimeout(tope.current); }; }, []);
  const ocupado = !!busy || espera;
  const toca = () => {
    if (busy || llave.current || !onTg) return;
    llave.current = true; setEspera(true);
    tope.current = setTimeout(soltar, 15000); // tope de seguridad: una promesa que no termina no deja el interruptor muerto
    const luego = () => { if (timer.current) clearTimeout(timer.current); timer.current = setTimeout(soltar, 1500); };
    let r: unknown;
    try { r = onTg(); } catch (e) { soltar(); throw e; }
    if (r && typeof (r as { then?: unknown }).then === "function") (r as Promise<unknown>).then(luego, luego); else luego();
  };
  return <span role="switch" aria-checked={on} aria-label={label} aria-busy={ocupado || undefined} aria-disabled={ocupado || undefined} tabIndex={0}
    onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); toca(); } }} onClick={(e) => { if (stop) para(e); toca(); }}
    {...(limpio ? { className: "lm-sw" } : { style: ocupado ? { ...toque(on), opacity: .5, cursor: "progress" } : toque(on) })}>{limpio ? <i /> : <span style={bolita(on)} />}</span>;
}

/* 21 nov · El paso (− valor +). Sin srv es el de siempre. Con srv: `want` es el último valor pedido (lo que se ve y de donde sale el siguiente
   toque); se manda al servidor de uno en uno y, al terminar, lo último pedido; `known` es lo que se supone que ya tiene el servidor. Se suelta
   `want` cuando la pantalla ya trae el valor del servidor, si el servidor dijo que no, o a los 4 s por si nunca cambia (el servidor lo ajustó).
   La cola (`busy`) es del grupo: un paso sin grupo tiene la suya; los pasos de un mismo registro (srv.grupo) comparten una sola, y lo que se
   manda lleva el último valor pedido de todos (pedido), así que el segundo toque no guarda con el valor viejo del otro campo. */
type Miembro = { r: { current: Estado }; sv: { current: PasoSrv }; suelta: () => void };
type Estado = { want: number | null; known: number | null; settled: boolean; nSettle: number; timer: ReturnType<typeof setTimeout> | null };
type Cola = { busy: boolean; m: Map<string, Miembro> };
const COLAS = new Map<string, Cola>(); // las colas de los grupos (un registro con varios pasos): se crean al montar el primero y se quitan al desmontar el último
const pedidoDe = (g: Cola): Record<string, number> => { const q: Record<string, number> = {}; for (const [k, m] of g.m) if (m.r.current.want !== null) q[k] = m.r.current.want; return q; };
function Paso({ b }: { b: Extract<Bloque, { type: "step" }> }): ReactNode {
  const srv = b.srv, [want, setWant] = useState<number | null>(null);
  const sv = useRef(srv as PasoSrv); sv.current = srv as PasoSrv; // solo se usa con srv
  const r = useRef<Estado>({ want: null, known: null, settled: false, nSettle: 0, timer: null });
  const propia = useRef<Cola>({ busy: false, m: new Map() });
  const gid = srv?.grupo?.id ?? null, campo = srv?.grupo?.campo ?? "_";
  const cola = (): Cola => { if (gid === null) return propia.current; let g = COLAS.get(gid); if (!g) { g = { busy: false, m: new Map() }; COLAS.set(gid, g); } return g; };
  const suelta = () => { const x = r.current; if (x.timer) clearTimeout(x.timer); x.timer = null; x.want = null; x.known = null; x.settled = false; setWant(null); };
  const yo = useRef<Miembro>({ r, sv, suelta }); yo.current.suelta = suelta;
  // Se anota en la cola de su grupo (antes de cualquier toque) y se quita al desmontar.
  useEffect(() => {
    const g = cola(), m = yo.current; g.m.set(campo, m);
    return () => { if (g.m.get(campo) === m) g.m.delete(campo); if (gid !== null && !g.m.size && COLAS.get(gid) === g) COLAS.delete(gid); };
  }, [gid, campo]); // eslint-disable-line react-hooks/exhaustive-deps
  const manda = (): void => {
    const g = cola();
    if (g.busy) return;
    let pick: Miembro | null = null;
    for (const m of g.m.values()) { const x = m.r.current; if (x.want !== null && x.want !== (x.known ?? m.sv.current.n)) { pick = m; break; } }
    if (!pick) return;
    const x = pick.r.current, cur = pick.sv.current, v = x.want as number, desde = x.known ?? cur.n, pedido = pedidoDe(g);
    g.busy = true;
    for (const m of g.m.values()) { m.r.current.settled = false; if (m.r.current.timer) clearTimeout(m.r.current.timer); m.r.current.timer = null; }
    void Promise.resolve().then<boolean | void>(() => cur.save(v, desde, pedido)).catch(() => false).then((ok) => {
      g.busy = false;
      if (ok === false) { for (const m of [...g.m.values()]) m.suelta(); return; }
      for (const [k, val] of Object.entries(pedido)) { const m = g.m.get(k); if (m) m.r.current.known = val; } // el servidor tiene ya todo lo pedido en este guardado
      for (const m of g.m.values()) { const y = m.r.current; if (y.want !== null && y.want !== (y.known ?? m.sv.current.n)) { manda(); return; } }
      for (const m of [...g.m.values()]) {
        const y = m.r.current; if (y.want === null) continue;
        if (m.sv.current.n === y.known) { m.suelta(); continue; } // la pantalla ya trajo el valor guardado
        y.settled = true; y.nSettle = m.sv.current.n;
        if (y.timer) clearTimeout(y.timer);
        y.timer = setTimeout(() => { if (!g.busy) m.suelta(); }, 4000);
      }
    });
  };
  const toca = (d: 1 | -1) => {
    if (!srv) return;
    const x = r.current, base = x.want ?? sv.current.n, nx = sv.current.sig(base, d, pedidoDe(cola()));
    if (nx === undefined) { sv.current.tope?.(d); return; }
    if (nx === base) return;
    x.want = nx; x.settled = false; setWant(nx); manda();
  };
  // La pantalla ya trae lo que se pidió (o, ya guardado, otro valor del servidor): se deja de mostrar lo pedido.
  const n = srv?.n;
  useEffect(() => { const x = r.current; if (!cola().busy && x.want !== null && (n === x.want || (x.settled && n !== x.nSettle))) suelta(); }, [n]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => { const t = r.current.timer; if (t) clearTimeout(t); }, []);
  const v = srv && want !== null ? srv.fmt(want) : b.v;
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "12px 14px", borderRadius: 16, background: "var(--tl-white)", border: "1px solid rgba(11,14,18,.08)" }}>
      <span style={{ flex: 1, minWidth: 0 }}><span style={{ display: "block", font: "700 14px Manrope,sans-serif" }}>{b.t}</span>{b.s ? <span style={{ display: "block", marginTop: 3, font: "500 12.5px/1.4 Manrope,sans-serif", color: "rgba(11,14,18,.6)" }}>{b.s}</span> : null}</span>
      <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <button type="button" aria-label={`${b.t} −`} onClick={srv ? () => toca(-1) : b.onM} style={{ width: 32, height: 32, borderRadius: 10, border: 0, padding: 0, background: "var(--tl-paper)", display: "grid", placeItems: "center", cursor: "pointer" }}><Icon name="minus" size={14} /></button>
        <span style={{ minWidth: 64, textAlign: "center", font: "800 14px Sora,sans-serif" }}>{v}</span>
        <button type="button" aria-label={`${b.t} +`} onClick={srv ? () => toca(1) : b.onP} style={{ width: 32, height: 32, borderRadius: 10, border: 0, padding: 0, background: "var(--tl-paper)", display: "grid", placeItems: "center", cursor: "pointer" }}><Icon name="plus" size={14} /></button>
      </span>
    </div>);
}

/* Lo que va a la derecha de una fila: su etiqueta y, detrás, el precio, la cantidad, el interruptor y la flecha. */
const etiquetaFila = (x: Fila) => (x.tag ? <Tag tone={x.tone ?? "neutral"}>{x.tag}</Tag> : null);
const restoFila = (x: Fila, tg: boolean, chev: boolean, gris: string) => <>
  {x.r ? <span style={{ font: "800 15px/1 Sora,sans-serif", flex: "none", textAlign: "right", color: x.dim ? gris : undefined }}>{x.r}</span> : null}
  {x.qv !== undefined ? <span onClick={para} style={{ flex: "none" }}><QtyStepper value={x.qv} size="sm" onDec={x.onQm} onInc={x.onQp} /></span> : null}
  {tg ? <Interruptor on={!!x.tgOn} label={x.t} busy={x.tgBusy} onTg={x.onTg} /> : null}
  {chev ? <Icon name="chevronRight" size={15} color="rgba(11,14,18,.35)" /> : null}
  {x.lock ? <Chip variant="pro">PRO</Chip> : null}
</>;
export function PanelBloque({ b, h1 = 24 }: { b: Bloque; h1?: number }): ReactNode {
  switch (b.type) {
    case "pieza": return <div data-bloque="pieza">{b.el}</div>;
    case "mapa": return (
      <div data-bloque="mapa" style={{ padding: "14px 15px", borderRadius: 17, background: "var(--tl-white)", border: "1px solid rgba(11,14,18,.08)" }}>
        <DS.RadiusMap label={b.k} radius={b.r} tiles={b.tiles} dots={b.dots} circle={0} place={b.place} towns={b.towns} note={b.note} />
      </div>);
    case "nprev": return (
      <div>
        {b.k ? <div style={{ ...K, color: "rgba(11,14,18,.6)", marginBottom: 8 }}>{b.k}</div> : null}
        <DS.PostCard card screenLabel="Novedades · publicación" avatar={b.logo ? `${fotoFondo(b.logo, 40)} center/cover` : undefined} avatarColor="var(--tl-photo-bg)" initials={b.logo ? undefined : b.name.slice(0, 1)}
          name={b.name} nameFont="700 14.5px/1.2" tags={b.tags} body={b.body} bodyFont="500 14px/1.55" bodyGap={10}
          vote={{ score: 0 }} voteStyle={{ marginTop: 14, paddingTop: 12, borderTop: "1px solid rgba(11,14,18,.07)", gap: 6 }}>
          {b.photos.length ? (
            <div style={{ marginTop: 12, display: "grid", gridTemplateColumns: `repeat(${Math.min(2, b.photos.length)},minmax(0,1fr))`, gap: 6, borderRadius: 14, overflow: "hidden" }}>
              {b.photos.map((u, i) => <span key={i} style={{ height: b.photos.length > 2 ? 120 : b.photos.length > 1 ? 150 : 200, background: `${fotoFondo(u, b.photos.length > 1 ? 200 : 400)} center/cover`, backgroundColor: "var(--tl-photo-bg)" }} />)}
            </div>) : null}
          {b.foot ? <div style={{ marginTop: 12, padding: 13, borderRadius: 16, background: "var(--tl-paper)", font: "700 13px/1.4 Manrope,sans-serif" }}>{b.foot}</div> : null}
        </DS.PostCard>
      </div>);
    case "thread": return (
      <div style={{ display: "flex", flexDirection: "column", gap: 8, padding: 14, borderRadius: 18, background: "var(--tl-white)", border: "1px solid rgba(11,14,18,.08)" }}>
        {b.items.map((m, i) => (
          <div key={m.key ?? i} data-msg-foto={m.img || m.imgL ? (m.img ? "si" : "espera") : undefined} style={{ display: "flex", flexDirection: "column", alignItems: m.mine ? "flex-end" : "flex-start", gap: 3 }}>
            <span style={{ maxWidth: "82%", padding: "10px 13px", borderRadius: m.mine ? "16px 16px 4px 16px" : "16px 16px 16px 4px", background: m.soft ? "rgba(75,55,245,.07)" : m.mine ? "var(--tl-ink)" : "var(--tl-paper)", color: m.soft ? "rgba(11,14,18,.62)" : m.mine ? "var(--tl-white)" : "var(--tl-ink)", font: "600 13px/1.45 Manrope,sans-serif", whiteSpace: "pre-wrap", overflowWrap: "anywhere", display: "flex", flexDirection: "column", gap: m.img || m.imgL ? 8 : 0 }}>
              {m.img ? <a href={m.img} target="_blank" rel="noopener noreferrer" aria-label={m.imgAlt} data-toque="" style={{ display: "block", width: 180, height: 140, maxWidth: "100%", borderRadius: 10, background: `${fotoFondo(m.img, 180)} center/cover`, backgroundColor: "var(--tl-photo-bg)" }} />
                : m.imgL ? <span role="img" aria-label={m.imgL} style={{ width: 180, height: 140, maxWidth: "100%", borderRadius: 10, background: "var(--tl-photo-bg)", display: "grid", placeItems: "center", alignContent: "center", gap: 6, padding: 10, boxSizing: "border-box", textAlign: "center", color: "rgba(11,14,18,.6)", font: "600 12px/1.35 Manrope,sans-serif" }}><Icon name="image" size={20} color="rgba(11,14,18,.6)" />{m.imgL}</span> : null}
              {m.t ? <span>{m.t}</span> : null}
            </span>
            {m.tr ?? null}
            {m.m ? <span style={{ font: "600 8.5px 'JetBrains Mono',monospace", letterSpacing: ".06em", color: "rgba(11,14,18,.6)" }}>{m.m}</span> : null}
          </div>
        ))}
      </div>);
    case "timeline": return (
      <div style={{ padding: "14px 15px", borderRadius: 17, background: "var(--tl-white)", border: "1px solid rgba(11,14,18,.08)", display: "flex", flexDirection: "column", gap: 2 }}>
        {b.k ? <span style={{ ...K, color: "rgba(11,14,18,.6)", marginBottom: 8 }}>{b.k}</span> : null}
        {b.items.map((x, i) => (
          <div key={i} style={{ display: "grid", gridTemplateColumns: "16px minmax(0,1fr)", gap: 10 }}>
            <span style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
              <span style={{ width: 10, height: 10, borderRadius: 99, background: x.now ? "var(--tl-action)" : x.future ? "transparent" : "var(--tl-ink)", marginTop: 4, flex: "none", boxSizing: "border-box", border: x.future ? "2px solid rgba(11,14,18,.25)" : "none" }} />
              <span style={{ flex: 1, width: 2, background: i === b.items.length - 1 ? "transparent" : "rgba(11,14,18,.12)", margin: "3px 0" }} />
            </span>
            <span style={{ paddingBottom: 12, minWidth: 0 }}>
              <span style={{ display: "block", font: "700 13px/1.35 Manrope,sans-serif", color: x.future ? "rgba(11,14,18,.6)" : "var(--tl-ink)" }}>{x.t}</span>
              {x.s ? <span style={{ display: "block", marginTop: 2, font: `600 9.5px ${MONO}`, letterSpacing: ".06em", color: "rgba(11,14,18,.6)" }}>{x.s}</span> : null}
            </span>
          </div>
        ))}
      </div>);
    case "head": return ( // 24 dic · En un teléfono angosto (320) el botón baja de renglón en vez de tapar el título.
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "flex-start", gap: 12, paddingTop: 2 }}>
        {b.onBack ? <span role="button" aria-label="Atrás" onClick={b.onBack} tabIndex={0} onKeyDown={tecla(b.onBack)} style={{ width: 36, height: 36, borderRadius: 12, background: "var(--tl-white)", border: "1px solid rgba(11,14,18,.08)", display: "grid", placeItems: "center", cursor: "pointer", flex: "none", marginTop: 2 }}><Icon name="chevronLeft" size={17} strokeWidth={2} /></span> : null}
        <div style={{ flex: "1 1 100px", minWidth: 0, display: "flex", flexDirection: "column", gap: 5 }}>
          {b.eye ? <span style={{ ...K, color: "rgba(11,14,18,.6)" }}>{b.eye}</span> : null}
          <h1 style={{ margin: 0, font: `800 ${b.h1 ?? h1}px/1.12 Sora,sans-serif`, letterSpacing: "-.035em" }}>{b.t}</h1>
          {b.s ? <span style={{ font: "500 13.5px/1.5 Manrope,sans-serif", color: "rgba(11,14,18,.6)" }}>{b.s}</span> : null}
        </div>
        {b.act ? <div style={{ flex: "none", marginTop: 2 }}><Button variant={b.act.v ?? "primary"} size="md" icon={b.act.icon ?? undefined} onClick={b.act.onClick}>{b.act.l}</Button></div> : null}
      </div>);
    case "hero": return (
      <div style={{ padding: 18, borderRadius: 22, background: "var(--tl-ink)", color: "var(--tl-white)", display: "flex", flexDirection: "column", gap: 14 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <span style={{ width: 46, height: 46, borderRadius: 14, backgroundImage: fotoCss(b.ph, 46), backgroundSize: "cover", backgroundPosition: "center", backgroundColor: "rgba(255,255,255,.12)", display: "grid", placeItems: "center", font: "800 16px/1 Sora,sans-serif", flex: "none" }}>{b.ini}</span>
          <span style={{ flex: 1, minWidth: 0 }}>
            <span style={{ display: "block", font: "800 19px/1.15 Sora,sans-serif", letterSpacing: "-.03em" }}>{b.t}</span>
            {b.s ? <span style={{ display: "block", marginTop: 3, font: "500 12.5px/1.4 Manrope,sans-serif", color: "rgba(255,255,255,.7)" }}>{b.s}</span> : null}
            <span style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 4, font: `700 9.5px ${MONO}`, letterSpacing: ".1em", color: b.stFg }}><span style={{ width: 6, height: 6, borderRadius: 99, background: b.stDot }} />{b.st}</span>
          </span>
          {b.plan ? <Chip variant={b.planV ?? "pro"}>{b.plan}</Chip> : null}
        </div>
        <div style={{ display: "grid", gridTemplateColumns: `repeat(${b.kn ?? 3},minmax(0,1fr))`, gap: 8 }}>
          {b.kpis.map((k, i) => (
            <span key={i} role={k.onClick ? "button" : undefined} onClick={k.onClick} style={{ padding: 10, borderRadius: 13, background: "rgba(255,255,255,.08)", display: "flex", flexDirection: "column", gap: 3, cursor: "pointer" }}>
              <span style={{ font: "800 20px/1 Sora,sans-serif", letterSpacing: "-.02em" }}>{k.v}</span>
              <span style={{ font: `700 8px ${MONO}`, letterSpacing: ".1em", color: "rgba(255,255,255,.55)" }}>{k.k}</span>
              {k.s ? <span style={{ font: "600 10.5px Manrope,sans-serif", color: k.sFg ?? "rgba(255,255,255,.7)" }}>{k.s}</span> : null}
            </span>))}
        </div>
        {b.acts.length ? <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
          {b.acts.map((a, i) => <span key={i} role="button" onClick={a.onClick} tabIndex={0} onKeyDown={tecla(a.onClick)} style={{ height: 36, padding: "0 13px", borderRadius: 11, background: a.bg ?? "rgba(255,255,255,.12)", color: a.fg ?? "var(--tl-white)", display: "flex", alignItems: "center", gap: 7, font: "700 12.5px Manrope,sans-serif", cursor: "pointer" }}><Icon name={a.icon} size={15} color={a.fg ?? "var(--tl-white)"} />{a.l}</span>)}
        </div> : null}
      </div>);
    case "kpis": return (
      <div style={{ display: "grid", gridTemplateColumns: b.cols ?? "repeat(2,minmax(0,1fr))", gap: 8 }}>
        {b.items.map((x, i) => (
          <div key={i} role={x.onClick ? "button" : undefined} onClick={x.onClick} tabIndex={x.onClick ? 0 : undefined} onKeyDown={tecla(x.onClick)} style={{ minWidth: 0, padding: "13px 14px", borderRadius: 16, background: x.bg ?? "var(--tl-white)", color: x.fg ?? "var(--tl-ink)", border: x.bd ?? "1px solid rgba(11,14,18,.08)", display: "flex", flexDirection: "column", gap: 5, cursor: x.onClick ? "pointer" : "default" }}>
            <span style={{ font: `700 8.5px ${MONO}`, letterSpacing: ".12em", opacity: 0.62 }}>{x.k}</span>
            <span style={{ font: "800 22px/1 Sora,sans-serif", letterSpacing: "-.03em" }}>{x.v}</span>
            {x.s ? <span style={{ font: "600 11px/1.3 Manrope,sans-serif", color: x.sFg === "var(--tl-danger)" && x.bg === "var(--tl-ink)" ? "var(--tl-pro)" : x.sFg ?? x.fg ?? "rgba(11,14,18,.6)", opacity: !x.sFg && x.fg ? 0.7 : 1 }}>{x.s}</span> : null}
          </div>))}
      </div>);
    case "tabs": return (
      <div className="d2hs" role="tablist" onKeyDown={flechas} style={{ display: "flex", gap: 6, overflowX: "auto", margin: "0 -2px", padding: 2, scrollbarWidth: "none" }}>
        {b.items.map((x, i) => (
          <span key={i} role="tab" aria-selected={x.on} tabIndex={foco(b.items, i)} onClick={x.onClick} onKeyDown={tecla(x.onClick)} style={{ flex: "none", height: 36, padding: "0 13px", borderRadius: 12, background: x.on ? "var(--tl-ink)" : "var(--tl-white)", color: x.on ? "var(--tl-white)" : "var(--tl-ink)", border: x.on ? "1px solid var(--tl-ink)" : "1px solid rgba(11,14,18,.1)", display: "flex", alignItems: "center", gap: 7, font: "700 12.5px Manrope,sans-serif", cursor: "pointer", whiteSpace: "nowrap", boxSizing: "border-box" }}>
            {x.l}{x.n ? <span style={{ font: `800 10px ${MONO}`, opacity: 0.75 }}>{x.n}</span> : null}
          </span>))}
      </div>);
    case "chips": return (
      <div data-ancla={b.ancla} style={{ scrollMarginTop: 96, display: "flex", flexDirection: "column", gap: 8 }}>
        {b.k ? <span style={{ ...K, display: "flex", justifyContent: "space-between", gap: 10 }}><span>{b.k}</span>{b.help ? <span style={{ fontWeight: 600, letterSpacing: ".06em" }}>{b.help}</span> : null}</span> : null}
        <div style={{ display: "flex", flexWrap: "wrap", gap: 7 }}>{b.items.map((x, i) => <Chip key={i} variant={x.v} onClick={x.onClick}>{x.l}</Chip>)}</div>
      </div>);
    case "group": return (
      <div data-ancla={b.ancla} style={{ scrollMarginTop: 96, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, paddingTop: b.first ? 0 : 14, borderTop: b.first ? "none" : "1px solid rgba(11,14,18,.08)", marginTop: b.first ? 0 : 6 }}>
        <span style={K}>{b.k}</span>
        <span style={{ display: "flex", alignItems: "center", gap: 16, flex: "none" }}>
          {b.link2 ? <span role="button" onClick={b.onLink2} tabIndex={0} onKeyDown={tecla(b.onLink2)} style={{ font: "700 12px Manrope,sans-serif", color: "var(--tl-action)", cursor: "pointer" }}>{b.link2}</span> : null}
          {b.link ? <span role="button" onClick={b.onLink} tabIndex={0} onKeyDown={tecla(b.onLink)} style={{ font: "700 12px Manrope,sans-serif", color: "var(--tl-action)", cursor: "pointer" }}>{b.link}</span> : null}
        </span>
      </div>);
    case "rows": return (
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        {b.k ? <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, marginTop: 4 }}><span style={K}>{b.k}</span>{b.link ? <span role="button" onClick={b.onLink} tabIndex={0} onKeyDown={tecla(b.onLink)} style={{ font: "700 12px Manrope,sans-serif", color: "var(--tl-action)", cursor: "pointer" }}>{b.link}</span> : null}</div> : null}
        {/* 9w-12e · Cada fila es un elemento de la lista (lectores de pantalla: «lista, N elementos»; sin filas, sin rol: una lista vacía no se anuncia). Las pruebas buscan la fila de una persona por
            role=listitem (pruebas/lib/fila.cjs): con un <div> cualquiera, la lista entera puede pasar por la fila y el botón ser el de otra (beta8f). */}
        <div role={b.items.length ? "list" : undefined} style={{ display: "grid", gridTemplateColumns: b.cols ?? "minmax(0,1fr)", gap: b.gap ?? "8px" }}>
          {b.items.map((x, i) => { const tg = x.tgOn !== undefined, dentro = !!x.sel || x.qv !== undefined || tg, gris = "rgba(11,14,18,.6)", chev = x.chev !== undefined ? x.chev : !!x.onClick && !x.acts && !tg, varios = [x.tag, x.r, x.qv !== undefined, tg].filter(Boolean).length > 1; return (
            <div key={x.key ?? i} role="listitem" style={{ minWidth: 0, padding: x.compact ? "10px 12px" : "13px 14px", borderRadius: x.compact ? 14 : 17, background: x.bg ?? "var(--tl-white)", border: x.bd ?? "1px solid rgba(11,14,18,.08)", display: "flex", flexDirection: "column", gap: 11 }}>
              {/* 23 dic · Un botón no lleva otro control dentro: si la fila trae casilla, cantidad o interruptor, el botón es el texto (tocar el resto de la fila hace lo mismo). */}
              <div {...(dentro ? {} : BOTON(x.onClick))} onClick={x.onClick} style={{ display: "flex", flexWrap: varios ? "wrap" : "nowrap", alignItems: "center", gap: varios ? "9px 12px" : 12, cursor: x.onClick ? "pointer" : "default" }}>
                {x.sel ? <SelectBox on={x.sel.on} onClick={x.sel.onClick} /> : null}
                {x.img || x.imgIni ? <span style={{ width: x.imgW ?? "44px", height: x.imgW ?? "44px", borderRadius: 13, backgroundImage: fotoCss(x.img, parseInt(String(x.imgW ?? 44)) || 44), backgroundSize: "cover", backgroundPosition: "center", backgroundColor: "var(--tl-photo-bg)", flex: "none", display: "grid", placeItems: "center", font: "800 15px/1 Sora,sans-serif", color: "rgba(11,14,18,.6)", opacity: x.dim && x.img ? 0.55 : 1 }}>{x.img ? "" : x.imgIni}</span>
                  : x.icon ? <span style={{ width: 40, height: 40, borderRadius: 12, background: x.ibg ?? "rgba(75,55,245,.08)", display: "grid", placeItems: "center", flex: "none", opacity: x.dim ? 0.55 : 1 }}><Icon name={x.icon} size={18} color={x.ifg ?? "var(--tl-action)"} /></span> : null}
                {/* HGR-52 · Con dos o más a la derecha (etiqueta, precio, cantidad, interruptor), el texto guarda al menos 110 px: si no caben a su lado, bajan juntos a otro renglón. */}
                <span {...(dentro ? BOTON(x.onClick) : {})} style={{ flex: varios ? "1000 1 110px" : 1, minWidth: 0 }}>
                  <span style={{ display: "block", font: "700 14px/1.3 Manrope,sans-serif", color: x.dim ? gris : x.tFg ?? "var(--tl-ink)", overflowWrap: "anywhere" }}>{x.t}</span>
                  {x.s ? <span style={{ display: "block", marginTop: 3, font: "500 12.5px/1.4 Manrope,sans-serif", color: "rgba(11,14,18,.6)", overflowWrap: "anywhere" }}>{x.s}</span> : null}
                  {x.m ? <span style={{ display: "block", marginTop: 4, font: `600 9.5px ${MONO}`, letterSpacing: ".06em", color: x.mFg ?? "rgba(11,14,18,.6)", overflowWrap: "anywhere" }}>{x.m}</span> : null}
                </span>
                {varios ? <span style={{ flex: "1 1 auto", minWidth: 0, display: "flex", flexWrap: "wrap", alignItems: "center", gap: "8px 12px" }}>{etiquetaFila(x)}<span style={{ marginLeft: "auto", display: "flex", alignItems: "center", gap: 12 }}>{restoFila(x, tg, chev, gris)}</span></span> : <>{etiquetaFila(x)}{restoFila(x, tg, chev, gris)}</>}
              </div>
              {x.acts?.length ? <div style={{ display: "flex", flexWrap: "wrap", gap: 7 }}>{x.acts.map((a, j) => <BotonActo key={j} a={a} fila={`${x.key ?? ""}|${x.t}|${x.s ?? ""}`} />)}</div> : null}
            </div>); })}
        </div>
      </div>);
    case "note": { const T = NOTA[b.tone ?? "info"]; return (
      <div ref={b.ver ? llevaAqui : undefined} style={{ padding: "13px 14px", borderRadius: 16, background: T[0], color: T[1], display: "flex", alignItems: "center", gap: 11 }}>
        <Icon name={b.icon ?? T[2]} size={18} color={T[1]} />
        <span style={{ flex: 1, minWidth: 0, font: "600 13px/1.45 Manrope,sans-serif", overflowWrap: "anywhere" }}>{b.t}</span>
        {b.cta ? <span role="button" onClick={b.onCta} tabIndex={0} onKeyDown={tecla(b.onCta)} style={{ font: "800 12.5px Manrope,sans-serif", color: b.tone === "ink" ? "var(--tl-signal)" : "var(--tl-action)", cursor: "pointer", flex: "none" }}>{b.cta}</span> : null}
      </div>); }
    case "lock": return (
      <div style={{ padding: 18, borderRadius: 20, background: "rgba(255,176,32,.08)", border: "1px solid rgba(255,176,32,.3)", display: "flex", flexDirection: "column", gap: 10 }}>
        <div style={{ display: "flex" }}><Chip variant="pro">PRO</Chip></div>
        <span style={{ font: "800 17px/1.3 Sora,sans-serif", letterSpacing: "-.02em" }}>{b.t}</span>
        <span style={{ font: "500 13px/1.5 Manrope,sans-serif", color: "rgba(11,14,18,.65)" }}>{b.s}</span>
        {b.cta ? <div style={{ display: "flex" }}><Button size="md" onClick={b.onCta}>{b.cta}</Button></div> : null}
      </div>);
    case "kv": return (
      <div style={{ padding: "14px 15px", borderRadius: 17, background: "var(--tl-white)", border: "1px solid rgba(11,14,18,.08)", display: "grid", gridTemplateColumns: `repeat(${b.cols ?? 2},minmax(0,1fr))`, gap: "12px 14px" }}>
        {b.items.map((x, i) => <span key={i} style={{ minWidth: 0, display: "flex", flexDirection: "column", gap: 3 }}><span style={{ font: `700 8.5px ${MONO}`, letterSpacing: ".12em", color: "rgba(11,14,18,.6)" }}>{x.k}</span><span style={{ font: "700 13.5px/1.35 Manrope,sans-serif", color: x.fg ?? "var(--tl-ink)" }}>{x.v}</span></span>)}
      </div>);
    case "field": { const bg = b.lock ? "var(--tl-paper)" : "var(--tl-white)"; return (
      <label style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        <span style={{ ...K, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}><span style={{ display: "flex", alignItems: "center", gap: 7 }}>{b.k}{b.lock ? <Chip variant="pro">PRO</Chip> : null}</span>{b.count ? <span style={{ fontWeight: 600 }}>{b.count}</span> : null}</span>
        {b.area ? <textarea aria-label={b.k} value={b.val} onChange={(e) => b.onChange(e.target.value.slice(0, b.max ?? 300))} placeholder={b.ph} rows={b.rows ?? 3} disabled={b.lock} style={{ width: "100%", boxSizing: "border-box", padding: "12px 15px", borderRadius: 14, border: "1.5px solid rgba(11,14,18,.14)", outline: "none", resize: "none", background: bg, font: "500 14.5px/1.55 Manrope,sans-serif", color: "var(--tl-ink)" }} />
          : <span data-foco-marco style={{ height: 50, padding: "0 15px", borderRadius: 14, border: "1.5px solid rgba(11,14,18,.14)", background: bg, display: "flex", alignItems: "center", gap: 8, boxSizing: "border-box" }}>
              {b.pre ? <span style={{ font: "800 16px Sora,sans-serif", color: "rgba(11,14,18,.6)" }}>{b.pre}</span> : null}
              <input data-foco="caja" aria-label={b.k} value={b.val} onChange={(e) => b.onChange(e.target.value.slice(0, b.max ?? 80))} placeholder={b.ph} disabled={b.lock} inputMode={(b.im ?? "text") as "text"}
                {...(b.oculto ? { type: "password", autoComplete: "off", spellCheck: false, autoCapitalize: "off", autoCorrect: "off", "data-oculto": "1" } : {})} style={{ flex: 1, minWidth: 0, border: "none", outline: "none", background: "transparent", font: "700 15px Manrope,sans-serif", color: "var(--tl-ink)" }} />
              {b.suf ? <span style={{ font: `700 11px ${MONO}`, color: "rgba(11,14,18,.6)" }}>{b.suf}</span> : null}
            </span>}
        {b.help ? <span style={{ font: "500 12px/1.4 Manrope,sans-serif", color: "rgba(11,14,18,.6)" }}>{b.help}</span> : null}
      </label>); }
    case "dinero": return <CampoDinero {...b} />;
    case "cantidad": return <CampoCantidad {...b} />;
    case "step": return <Paso b={b} />;
    case "photos": return (
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        {b.k ? <span style={{ ...K, display: "flex", justifyContent: "space-between" }}><span>{b.k}</span><span style={{ fontWeight: 600 }}>{b.count}</span></span> : null}
        <div style={{ display: "grid", gridTemplateColumns: `repeat(${b.cols ?? 3},minmax(0,1fr))`, gap: 8 }}>
          {b.items.map((p, i) => (
            <div key={p.key ?? i} role="button" onClick={p.onClick} tabIndex={0} onKeyDown={tecla(p.onClick)} style={{ position: "relative", aspectRatio: "1", borderRadius: 14, backgroundImage: fotoCss(p.bg, 240), backgroundSize: "cover", backgroundPosition: "center", backgroundColor: "var(--tl-photo-bg)", boxSizing: "border-box", border: p.on ? "3px solid var(--tl-action)" : "3px solid transparent", cursor: "pointer" }}>
              {p.tag ? <span style={{ position: "absolute", left: 6, top: 6, padding: "3px 6px", borderRadius: 6, background: "rgba(11,14,18,.75)", color: "var(--tl-white)", font: `800 8.5px ${MONO}`, letterSpacing: ".1em" }}>{p.tag}</span> : null}
            </div>))}
          {b.onAdd ? (
            <div role="button" onClick={b.onAdd} tabIndex={0} onKeyDown={tecla(b.onAdd)} style={{ aspectRatio: "1", borderRadius: 14, border: "1.5px dashed rgba(11,14,18,.22)", boxSizing: "border-box", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 6, cursor: "pointer", background: "var(--tl-white)" }}>
              <Icon name="plus" size={20} color="var(--tl-action)" /><span style={{ font: "700 11.5px Manrope,sans-serif", color: "var(--tl-action)", textAlign: "center", padding: "0 6px" }}>{b.addL}</span>
            </div>) : null}
        </div>
        {b.selActs?.length ? <div style={{ display: "flex", flexWrap: "wrap", gap: 7 }}>{b.selActs.map((a, i) => <Button key={i} variant={a.v ?? "secondary"} size="sm" icon={a.icon ?? undefined} disabled={a.off} onClick={a.onClick}>{a.l}</Button>)}</div> : null}
      </div>);
    case "hours": return (
      <div style={{ border: "1px solid rgba(11,14,18,.08)", borderRadius: 18, background: "var(--tl-white)", overflow: "hidden" }}>
        {b.items.map((x, i) => (
          <div key={i} style={{ borderBottom: "1px solid rgba(11,14,18,.06)" }}>
            <div onClick={x.onOpen} style={{ display: "flex", alignItems: "center", gap: 12, padding: "12px 14px", cursor: "pointer" }}>
              <span {...BOTON(x.onOpen)} aria-expanded={!!x.open} style={{ flex: 1, minWidth: 0, display: "flex", alignItems: "center", gap: 12 }}>
              <span style={{ width: 92, flex: "none", display: "flex", alignItems: "center", gap: 6, font: "700 13.5px Manrope,sans-serif" }}>{x.d}{x.today ? <span style={{ font: `800 8.5px ${MONO}`, letterSpacing: ".1em", color: "var(--tl-action)" }}>{b.todayL}</span> : null}</span>
              <span style={{ flex: 1, minWidth: 0, font: "600 13px Manrope,sans-serif", color: x.hFg ?? "var(--tl-ink)" }}>{x.h}</span>
              </span>
              <Interruptor on={x.on} label={x.d} onTg={x.onTg} />
            </div>
            {x.open ? (
              <div style={{ padding: "2px 14px 14px", display: "flex", flexDirection: "column", gap: 10 }}>
                {/* Segundo tramo (Pro): las mismas cajas, para poder ajustarlo (el prototipo lo agregaba sin controles). */}
                {([[x.aL, x.aM, x.aP, x.bL, x.bM, x.bP]] as const).concat(x.a2L ? [[x.a2L, x.a2M, x.a2P, x.b2L, x.b2M, x.b2P]] as const : []).map(([aL, aM, aP, bL, bM, bP], t) => (
                <div key={t} style={{ display: "grid", gridTemplateColumns: "repeat(2,minmax(0,1fr))", gap: 8 }}>
                  {([[b.openK, aL, aM, aP], [b.closeK, bL, bM, bP]] as const).map(([k, v, m, p]) => (
                    <div key={k} style={{ padding: 9, borderRadius: 13, background: "var(--tl-paper)", display: "flex", flexDirection: "column", alignItems: "center", gap: 6 }}>
                      <span style={{ font: `700 9px ${MONO}`, letterSpacing: ".14em", color: "rgba(11,14,18,.6)" }}>{k}</span>
                      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        <button type="button" aria-label="−" onClick={m} style={{ width: 30, height: 30, borderRadius: 10, border: 0, padding: 0, background: "var(--tl-white)", display: "grid", placeItems: "center", cursor: "pointer" }}><Icon name="minus" size={14} /></button>
                        <span style={{ minWidth: 66, textAlign: "center", font: "800 14px Sora,sans-serif" }}>{v}</span>
                        <button type="button" aria-label="+" onClick={p} style={{ width: 30, height: 30, borderRadius: 10, border: 0, padding: 0, background: "var(--tl-white)", display: "grid", placeItems: "center", cursor: "pointer" }}><Icon name="plus" size={14} /></button>
                      </div>
                    </div>))}
                </div>))}
                <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "8px 16px" }}>
                  {x.twoL ? <span role="button" onClick={x.onTwo} tabIndex={0} onKeyDown={tecla(x.onTwo)} style={{ display: "flex", alignItems: "center", gap: 7, font: "700 12.5px Manrope,sans-serif", color: "var(--tl-action)", cursor: "pointer" }}>{x.twoL}{b.free ? <Chip variant="pro">PRO</Chip> : null}</span> : null}
                  <span role="button" onClick={x.onCopy} tabIndex={0} onKeyDown={tecla(x.onCopy)} style={{ font: "700 12.5px Manrope,sans-serif", color: "rgba(11,14,18,.6)", cursor: "pointer" }}>{b.copyL}</span>
                </div>
              </div>) : null}
          </div>))}
      </div>);
    case "empty": return (
      <div style={{ padding: "22px 18px", borderRadius: 18, background: "var(--tl-white)", border: "1px dashed rgba(11,14,18,.16)", display: "flex", flexDirection: "column", alignItems: "center", gap: 6, textAlign: "center" }}>
        <Icon name={b.icon} size={22} color="rgba(11,14,18,.35)" />
        <span style={{ font: "800 15px/1.3 Sora,sans-serif", letterSpacing: "-.02em" }}>{b.t}</span>
        <span style={{ font: "500 12.5px/1.45 Manrope,sans-serif", color: "rgba(11,14,18,.6)" }}>{b.s}</span>
        {b.cta ? <span role="button" onClick={b.onCta} tabIndex={0} onKeyDown={tecla(b.onCta)} style={{ marginTop: 6, font: "700 13px Manrope,sans-serif", color: "var(--tl-action)", cursor: "pointer" }}>{b.cta}</span> : null}
      </div>);
    case "rvar": return (
      <div style={{ padding: "13px 14px", borderRadius: 17, background: "var(--tl-white)", border: b.open ? "1.5px solid var(--tl-ink)" : "1px solid rgba(11,14,18,.08)", display: "flex", flexDirection: "column", gap: 11 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <span role="button" onClick={b.onClick} tabIndex={0} onKeyDown={tecla(b.onClick)} style={{ flex: 1, minWidth: 0, display: "flex", alignItems: "center", gap: 12, cursor: "pointer" }}>
            <span style={{ width: 40, height: 40, flex: "none", borderRadius: 12, background: "rgba(75,55,245,.08)", display: "grid", placeItems: "center", opacity: b.on ? 1 : 0.7 }}><Icon name={b.icon} size={18} color="var(--tl-action)" /></span>
            <span style={{ flex: 1, minWidth: 0 }}><span style={{ display: "block", font: "700 14px/1.3 Manrope,sans-serif", color: b.on ? "var(--tl-ink)" : "rgba(11,14,18,.6)" }}>{b.t}</span><span style={{ display: "block", marginTop: 2, font: "500 12px/1.4 Manrope,sans-serif", color: "rgba(11,14,18,.6)" }}>{b.s}</span></span>
          </span>
          <Interruptor on={b.on} label={b.t} onTg={b.onTg} stop={false} />
        </div>
        {b.on && (b.chips.length > 0 || !b.open) ? (
          <div role="button" onClick={b.onClick} tabIndex={0} onKeyDown={tecla(b.onClick)} style={{ display: "flex", flexWrap: "wrap", gap: 6, cursor: "pointer" }}>
            {b.chips.map((l, i) => <span key={i} style={{ display: "inline-flex", alignItems: "center", gap: 6, height: 28, padding: "0 10px", borderRadius: 9, background: "rgba(11,14,18,.05)", font: "700 11.5px Manrope,sans-serif", color: "var(--tl-ink)" }}><span style={{ display: "grid" }}><Icon name="users" size={13} color="rgba(11,14,18,.6)" /></span>{l.l}</span>)}
            {b.editL ? <span style={{ display: "inline-flex", alignItems: "center", height: 28, padding: "0 4px", font: "700 12px Manrope,sans-serif", color: "var(--tl-action)" }}>{b.editL}</span> : null}
          </div>) : null}
      </div>);
    case "evbuy": return (
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        {b.items.map((x, i) => (
          <div key={x.key ?? i} style={{ padding: "13px 14px", borderRadius: 17, background: "var(--tl-white)", border: x.pend ? "1.5px solid var(--tl-ink)" : x.open ? "1.5px solid rgba(11,14,18,.5)" : "1px solid rgba(11,14,18,.08)", display: "flex", flexDirection: "column", gap: 10 }}>
            <div role="button" aria-expanded={x.open} onClick={x.onClick} tabIndex={0} onKeyDown={tecla(x.onClick)} style={{ display: "flex", alignItems: "center", gap: 12, cursor: "pointer" }}>
              <span style={{ width: 40, height: 40, flex: "none", borderRadius: 99, background: x.pend ? "rgba(75,55,245,.1)" : "rgba(11,14,18,.06)", color: x.pend ? "var(--tl-action)" : "var(--tl-ink)", display: "grid", placeItems: "center", font: "800 13px Sora,sans-serif", letterSpacing: "-.02em", opacity: x.dim ? 0.6 : 1 }}>{x.ini}</span>
              <span style={{ flex: 1, minWidth: 0 }}><span style={{ display: "block", font: "700 14px/1.3 Manrope,sans-serif", color: x.dim ? "rgba(11,14,18,.6)" : "var(--tl-ink)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{x.n}</span>{x.m ? <span style={{ display: "block", marginTop: 3, font: `600 9.5px ${MONO}`, letterSpacing: ".06em", color: "rgba(11,14,18,.6)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{x.m}</span> : null}</span>
              <span style={{ flex: "none", display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 5 }}>{x.total ? <span style={{ font: "800 15px/1 Sora,sans-serif", letterSpacing: "-.02em", color: "var(--tl-ink)" }}>{x.total}</span> : null}{x.tag ? <Tag tone={x.tone ?? "neutral"}>{x.tag}</Tag> : null}</span>
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
              {x.lines.map((l, j) => { const [bg, fg] = ({ ink: ["rgba(11,14,18,.05)", "var(--tl-ink)"], action: ["rgba(75,55,245,.08)", "var(--tl-action-ink)"], pro: ["rgba(255,176,32,.14)", "var(--tl-pro-ink)"] } as const)[l.tone ?? "ink"]; return (
                <span key={j} style={{ display: "inline-flex", alignItems: "center", gap: 6, height: 28, padding: "0 10px", borderRadius: 9, background: bg, color: fg, font: "700 11.5px Manrope,sans-serif", maxWidth: "100%", boxSizing: "border-box" }}><span style={{ display: "grid", flex: "none" }}><Icon name={l.icon} size={13} color={fg} /></span><span style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{l.l}</span></span>); })}
            </div>
            {x.open ? (
              <div style={{ paddingTop: 11, borderTop: "1px solid rgba(11,14,18,.07)", display: "flex", flexDirection: "column", gap: 8 }}>
                {x.det.map((d, j) => <div key={j} style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 12, font: "500 12.5px/1.45 Manrope,sans-serif", color: "rgba(11,14,18,.68)" }}><span style={{ minWidth: 0 }}>{d.l}</span><span style={{ flex: "none", maxWidth: "55%", textAlign: "right", font: `700 12px ${MONO}`, color: "var(--tl-ink)" }}>{d.v}</span></div>)}
                {x.totL ? <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 12, paddingTop: 8, borderTop: "1px solid rgba(11,14,18,.07)" }}><span style={{ font: "700 13px Manrope,sans-serif" }}>{x.totL}</span><span style={{ font: "800 15px Sora,sans-serif", letterSpacing: "-.02em" }}>{x.totV}</span></div> : null}
                {x.acts.length ? <div style={{ display: "flex", flexWrap: "wrap", gap: 8, paddingTop: 2 }}>{x.acts.map((a, j) => <Button key={j} variant={a.v ?? "secondary"} size="md" icon={a.icon ?? undefined} disabled={a.off} onClick={a.onClick}>{a.l}</Button>)}</div> : null}
              </div>) : null}
          </div>))}
      </div>);
    case "rvsum": return (
      <div style={{ padding: 14, borderRadius: 22, background: "var(--tl-white)", border: "1px solid rgba(11,14,18,.08)", display: "flex", flexDirection: "column", gap: 14 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <span style={{ width: 44, height: 44, flex: "none", borderRadius: 13, background: "var(--tl-paper)", display: "grid", placeItems: "center" }}><Icon name={b.icon} size={20} /></span>
          <span style={{ flex: 1, minWidth: 0 }}><span style={{ display: "block", font: "800 17px/1.2 Sora,sans-serif", letterSpacing: "-.02em", color: "var(--tl-ink)" }}>{b.t}</span>{b.s ? <span style={{ display: "block", marginTop: 3, font: "600 12px/1.4 Manrope,sans-serif", color: "rgba(11,14,18,.62)" }}>{b.s}</span> : null}</span>
          {b.tag ? <span style={{ flex: "none", display: "flex" }}><Tag tone={b.tone ?? "neutral"}>{b.tag}</Tag></span> : null}
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 7 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 10 }}><span style={{ minWidth: 0, font: "700 13px Manrope,sans-serif", color: "var(--tl-ink)" }}>{b.progT}</span><span style={{ flex: "none", font: `700 11px ${MONO}`, color: "rgba(11,14,18,.6)" }}>{b.progR}</span></div>
          <span style={{ display: "block", height: 6, borderRadius: 99, background: "rgba(11,14,18,.07)", overflow: "hidden" }}><span style={{ display: "block", height: "100%", width: b.pct, borderRadius: 99, background: b.barC }} /></span>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3,minmax(0,1fr))", paddingTop: 12, borderTop: "1px solid rgba(11,14,18,.07)" }}>
          {b.stats.map((x, i) => (
            <span key={i} style={{ minWidth: 0, padding: i === 0 ? "0 10px 0 0" : "0 10px", borderLeft: i === 0 ? "none" : "1px solid rgba(11,14,18,.07)" }}>
              <span style={{ display: "block", font: `700 9px ${MONO}`, letterSpacing: ".12em", color: "rgba(11,14,18,.6)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{x.k}</span>
              <span style={{ display: "block", marginTop: 6, font: "800 17px/1 Sora,sans-serif", letterSpacing: "-.03em", color: x.fg ?? "var(--tl-ink)", whiteSpace: "nowrap" }}>{x.v}</span>
              {x.s ? <span style={{ display: "block", marginTop: 5, font: "500 11px Manrope,sans-serif", color: "rgba(11,14,18,.6)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{x.s}</span> : null}
            </span>))}
        </div>
        <div style={{ display: "grid", gridTemplateColumns: `repeat(${b.tools.length},minmax(0,1fr))`, gap: 4, margin: "-4px -4px -6px" }}>
          {b.tools.map((x, i) => (
            <span key={i} role="button" onClick={x.onClick} tabIndex={0} onKeyDown={tecla(x.onClick)} style={{ minWidth: 0, padding: "8px 2px", borderRadius: 12, display: "flex", flexDirection: "column", alignItems: "center", gap: 6, cursor: "pointer", textAlign: "center" }}>
              <span style={{ width: 40, height: 40, borderRadius: 12, background: "rgba(11,14,18,.05)", display: "grid", placeItems: "center" }}><Icon name={x.icon} size={18} /></span>
              <span style={{ font: "700 11px/1.25 Manrope,sans-serif", color: "var(--tl-ink)" }}>{x.l}</span>
            </span>))}
        </div>
      </div>);
    case "evrow": return (
      <div style={{ display: "grid", gridTemplateColumns: b.cols ?? "minmax(0,1fr)", gap: 10 }}>
        {b.items.map((x, i) => (
          <button type="button" key={x.key ?? i} onClick={x.onClick} style={{ font: "inherit", color: "inherit", textAlign: "left", width: "100%", minWidth: 0, padding: 12, borderRadius: 17, background: "var(--tl-white)", border: "1px solid rgba(11,14,18,.08)", display: "flex", gap: 13, cursor: "pointer", opacity: x.op ?? 1 }}>
            <span style={{ position: "relative", width: 78, height: 104, flex: "none", borderRadius: 13, backgroundImage: fotoCss(x.img, 78), backgroundSize: "cover", backgroundPosition: "center", backgroundColor: "var(--tl-photo-bg)" }}>
              <span style={{ position: "absolute", left: 6, top: 6, minWidth: 34, padding: "5px 6px 4px", boxSizing: "border-box", borderRadius: 9, background: "var(--tl-white)", textAlign: "center" }}>
                <span style={{ display: "block", font: `700 8.5px/1 ${MONO}`, letterSpacing: ".1em", color: "var(--tl-danger)" }}>{x.bm}</span>
                <span style={{ display: "block", marginTop: 3, font: "800 16px/1 Sora,sans-serif", letterSpacing: "-.03em", color: "var(--tl-ink)" }}>{x.bd}</span>
              </span>
            </span>
            <span style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 5 }}>
              <span style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                <span style={{ minWidth: 0, font: `700 9px ${MONO}`, letterSpacing: ".12em", color: "rgba(11,14,18,.6)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{x.m}</span>
                {x.tag ? <span style={{ flex: "none", display: "flex" }}><Tag tone={x.tone ?? "neutral"}>{x.tag}</Tag></span> : null}
              </span>
              <span style={{ font: "800 15px/1.22 Sora,sans-serif", letterSpacing: "-.02em", color: "var(--tl-ink)", display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>{x.t}</span>
              <span style={{ font: "500 12px/1.4 Manrope,sans-serif", color: "rgba(11,14,18,.6)" }}>{x.s}</span>
              <span style={{ marginTop: "auto", paddingTop: 4, display: "flex", flexDirection: "column", gap: 6 }}>
                {x.hasBar ? <span style={{ display: "block", height: 5, borderRadius: 99, background: "rgba(11,14,18,.07)", overflow: "hidden" }}><span style={{ display: "block", height: "100%", width: x.pct, borderRadius: 99, background: x.barC }} /></span> : null}
                <span style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 8 }}>
                  <span style={{ minWidth: 0, font: `700 10.5px ${MONO}`, letterSpacing: ".04em", color: "rgba(11,14,18,.6)" }}>{x.l}</span>
                  <span style={{ flex: "none", font: "800 14px Sora,sans-serif", letterSpacing: "-.02em", color: "var(--tl-ink)" }}>{x.r}</span>
                </span>
              </span>
            </span>
          </button>))}
      </div>);
    case "cal": return (
      <div style={{ padding: 14, borderRadius: 18, background: "var(--tl-white)", border: "1px solid rgba(11,14,18,.08)", display: "flex", flexDirection: "column", gap: 10 }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
          <span style={{ font: "800 15px Sora,sans-serif", letterSpacing: "-.02em" }}>{b.month}</span>
          <span style={{ display: "flex", gap: 6 }}>
            <button type="button" aria-label="Mes anterior" disabled={b.prevOff} onClick={b.onPrev} style={{ padding: 0, background: "transparent", color: "inherit", width: 36, height: 36, borderRadius: 11, border: "1px solid rgba(11,14,18,.1)", display: "grid", placeItems: "center", cursor: b.prevOff ? "default" : "pointer", opacity: b.prevOff ? 0.3 : 1 }}><Icon name="chevronLeft" size={16} /></button>
            <button type="button" aria-label="Mes siguiente" disabled={b.nextOff} onClick={b.onNext} style={{ padding: 0, background: "transparent", color: "inherit", width: 36, height: 36, borderRadius: 11, border: "1px solid rgba(11,14,18,.1)", display: "grid", placeItems: "center", cursor: b.nextOff ? "default" : "pointer", opacity: b.nextOff ? 0.3 : 1 }}><Icon name="chevronRight" size={16} /></button>
          </span>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(7,minmax(0,1fr))", gap: 3 }}>
          {b.wd.map((w, i) => <span key={`w${i}`} style={{ textAlign: "center", padding: "2px 0 4px", font: `700 9.5px ${MONO}`, letterSpacing: ".1em", color: "rgba(11,14,18,.6)" }}>{w}</span>)}
          {b.days.map((x, i) => (
            <button type="button" key={i} aria-label={x.label} aria-pressed={!!x.bg && x.bg !== "transparent"} disabled={x.off || !x.onClick} onClick={x.onClick}
              style={{ font: "inherit", padding: 0, border: 0, height: 44, borderRadius: 12, background: x.bg ?? "transparent", color: x.fg ?? (x.off ? "rgba(11,14,18,.22)" : "var(--tl-ink)"), boxShadow: x.ring ?? "none", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 3, cursor: x.onClick && !x.off ? "pointer" : "default" }}>
              <span style={{ font: `${x.fw ?? 600} 13.5px Manrope,sans-serif`, textDecoration: x.td ?? "none" }}>{x.n}</span>
              <span style={{ width: 5, height: 5, borderRadius: 99, background: x.dot ?? "transparent" }} />
            </button>))}
        </div>
        {b.leg && b.leg.length > 1 ? <div style={{ display: "flex", flexWrap: "wrap", gap: "6px 14px", paddingTop: 8, borderTop: "1px solid rgba(11,14,18,.07)" }}>
          {b.leg.map((l, i) => <span key={i} style={{ display: "flex", alignItems: "center", gap: 6, font: "600 11px Manrope,sans-serif", color: "rgba(11,14,18,.6)" }}><span style={{ width: 10, height: 10, borderRadius: l.r, background: l.c, flex: "none" }} />{l.t}</span>)}
        </div> : null}
        {b.s ? <span style={{ font: "700 12.5px/1.45 Manrope,sans-serif", color: "var(--tl-ink)", textWrap: "pretty" } as CSSProperties}>{b.s}</span> : null}
      </div>);
    case "evhd": return (
      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          {b.onBack ? <button type="button" aria-label="Atrás" onClick={b.onBack} style={{ padding: 0, color: "inherit", width: 36, height: 36, flex: "none", borderRadius: 12, background: "var(--tl-white)", border: "1px solid rgba(11,14,18,.1)", display: "grid", placeItems: "center", cursor: "pointer" }}><Icon name="chevronLeft" size={16} /></button> : null}
          <span style={{ flex: 1, minWidth: 0, font: `700 9.5px ${MONO}`, letterSpacing: ".14em", color: "rgba(11,14,18,.6)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{b.eye}</span>
          {b.tag ? <span style={{ flex: "none", display: "flex" }}><Tag tone={b.tone ?? "neutral"}>{b.tag}</Tag></span> : null}
        </div>
        {b.dates && b.dates.length ? <div style={{ display: "flex", flexDirection: "column", gap: 7 }}>
          <span style={{ font: `700 9.5px ${MONO}`, letterSpacing: ".14em", color: "rgba(11,14,18,.6)" }}>{b.datesK}</span>
          <div className="d2hs" role="group" aria-label={b.datesK} style={{ display: "flex", gap: 6, overflowX: "auto", margin: "0 -2px", padding: 2 }}>
            {b.dates.map((x, i) => (
              <button type="button" key={x.key ?? i} aria-pressed={x.on} onClick={x.onClick} style={{ flex: "none", height: 34, padding: "0 12px", borderRadius: 10, background: x.on ? "var(--tl-ink)" : "var(--tl-white)", color: x.on ? "var(--tl-white)" : "var(--tl-ink)",
                border: x.on ? "1px solid var(--tl-ink)" : "1px solid rgba(11,14,18,.12)", display: "grid", placeItems: "center", font: "700 12px Manrope,sans-serif", cursor: "pointer", whiteSpace: "nowrap" }}>{x.l}</button>))}
          </div>
        </div> : null}
        <div style={{ padding: 14, borderRadius: 22, background: "var(--tl-white)", border: "1px solid rgba(11,14,18,.08)", display: "flex", flexDirection: "column", gap: 14 }}>
          <div style={{ display: "flex", gap: 13 }}>
            <span style={{ width: 72, height: 96, flex: "none", borderRadius: 12, backgroundImage: fotoCss(b.img, 72), backgroundSize: "cover", backgroundPosition: "center", backgroundColor: "var(--tl-photo-bg)" }} />
            <span style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 7 }}>
              <span style={{ font: "800 19px/1.18 Sora,sans-serif", letterSpacing: "-.03em", color: "var(--tl-ink)", display: "-webkit-box", WebkitLineClamp: 3, WebkitBoxOrient: "vertical", overflow: "hidden", textWrap: "pretty" } as CSSProperties}>{b.t}</span>
              <span style={{ display: "flex", alignItems: "flex-start", gap: 6, font: "600 12px/1.4 Manrope,sans-serif", color: "rgba(11,14,18,.65)" }}><span style={{ display: "grid", flex: "none", paddingTop: 1 }}><Icon name="calendar" size={14} color="rgba(11,14,18,.6)" /></span><span style={{ minWidth: 0 }}>{b.when}</span></span>
              <span style={{ display: "flex", alignItems: "flex-start", gap: 6, font: "600 12px/1.4 Manrope,sans-serif", color: "rgba(11,14,18,.65)" }}><span style={{ display: "grid", flex: "none", paddingTop: 1 }}><Icon name="pin" size={14} color="rgba(11,14,18,.6)" /></span><span style={{ minWidth: 0 }}>{b.where}</span></span>
            </span>
          </div>
          {b.progT ? <div style={{ display: "flex", flexDirection: "column", gap: 7 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 10 }}><span style={{ minWidth: 0, font: "700 13px Manrope,sans-serif", color: "var(--tl-ink)" }}>{b.progT}</span><span style={{ flex: "none", font: `700 11px ${MONO}`, color: "rgba(11,14,18,.6)" }}>{b.progR}</span></div>
            {b.pct ? <span style={{ display: "block", height: 6, borderRadius: 99, background: "rgba(11,14,18,.07)", overflow: "hidden" }}><span style={{ display: "block", height: "100%", width: b.pct, borderRadius: 99, background: b.barC }} /></span> : null}
          </div> : null}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3,minmax(0,1fr))", paddingTop: 12, borderTop: "1px solid rgba(11,14,18,.07)" }}>
            {b.stats.map((x, i) => (
              <span key={i} style={{ minWidth: 0, padding: i === 0 ? "0 12px 0 0" : "0 0 0 12px", borderLeft: i === 0 ? "none" : "1px solid rgba(11,14,18,.07)" }}>
                <span style={{ display: "block", font: `700 9px ${MONO}`, letterSpacing: ".12em", color: "rgba(11,14,18,.6)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{x.k}</span>
                <span style={{ display: "block", marginTop: 6, font: "800 17px/1 Sora,sans-serif", letterSpacing: "-.03em", color: "var(--tl-ink)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{x.v}</span>
                {x.s ? <span style={{ display: "block", marginTop: 5, font: "500 11px Manrope,sans-serif", color: "rgba(11,14,18,.6)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{x.s}</span> : null}
              </span>))}
          </div>
          {b.mainL ? <div style={{ display: "flex" }}><Button variant="primary" size="md" block icon={b.mainIcon ?? "check"} onClick={b.onMain}>{b.mainL}</Button></div> : null}
          {b.tools.length ? <div style={{ display: "grid", gridTemplateColumns: `repeat(${b.tools.length},minmax(0,1fr))`, gap: 4, margin: "-4px -4px -6px" }}>
            {b.tools.map((x, i) => (
              <button type="button" key={i} onClick={x.onClick} style={{ font: "inherit", border: 0, background: "transparent", minWidth: 0, padding: "8px 2px", borderRadius: 12, display: "flex", flexDirection: "column", alignItems: "center", gap: 6, cursor: "pointer", textAlign: "center" }}>
                <span style={{ width: 40, height: 40, borderRadius: 12, background: "rgba(11,14,18,.05)", display: "grid", placeItems: "center" }}><Icon name={x.icon} size={18} /></span>
                <span style={{ font: "700 11px/1.25 Manrope,sans-serif", color: "var(--tl-ink)" }}>{x.l}</span>
              </button>))}
          </div> : null}
        </div>
      </div>);
    case "chart": return (
      <div style={{ padding: 15, borderRadius: 18, background: "var(--tl-white)", border: "1px solid rgba(11,14,18,.08)", display: "flex", flexDirection: "column", gap: 12 }}>
        <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 10 }}><span style={K}>{b.k}</span><span style={{ font: "800 18px Sora,sans-serif", letterSpacing: "-.02em", color: "var(--tl-ink)" }}>{b.v}</span></div>
        <div role="img" aria-label={`${b.k}: ${b.v}`} style={{ display: "flex", alignItems: "flex-end", gap: b.bars.length > 12 ? 2 : 6, height: 84 }}>
          {b.bars.map((x, i) => (
            <span key={i} style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", alignItems: "center", gap: 5, height: "100%", justifyContent: "flex-end" }}>
              <span style={{ width: "100%", height: x.h, borderRadius: "5px 5px 2px 2px", background: x.on ? "var(--tl-action)" : "rgba(75,55,245,.35)" }} />
              {x.l ? <span style={{ font: `700 8.5px ${MONO}`, color: "rgba(11,14,18,.6)" }}>{x.l}</span> : null}
            </span>))}
        </div>
        {b.s ? <span style={{ font: "600 12px/1.4 Manrope,sans-serif", color: "rgba(11,14,18,.6)" }}>{b.s}</span> : null}
      </div>);
    case "utabs": return (
      <div className="d2hs" role="tablist" onKeyDown={flechas} style={{ display: "flex", flexWrap: b.wrap ? "wrap" : "nowrap", columnGap: b.wrap ? 20 : 22, overflowX: "auto", borderBottom: "1px solid rgba(11,14,18,.08)" }}>
        {b.items.map((x, i) => { const fg = x.on ? "var(--tl-ink)" : "rgba(11,14,18,.6)", nbg = x.warn ? "var(--tl-danger)" : x.on ? "var(--tl-ink)" : "rgba(11,14,18,.08)"; return (
          <span key={i} role="tab" aria-selected={x.on} tabIndex={foco(b.items, i)} onClick={x.onClick} onKeyDown={tecla(x.onClick)} style={{ flex: "none", display: "flex", alignItems: "center", gap: 7, height: 42, marginBottom: -1, borderBottom: `2.5px solid ${x.on ? "var(--tl-ink)" : "transparent"}`, color: fg, font: `800 12px ${MONO}`, letterSpacing: ".06em", textTransform: "uppercase", cursor: "pointer", whiteSpace: "nowrap", boxSizing: "border-box" }}>
            <Icon name={x.icon} size={15} color={fg} />{x.l}
            {x.n && x.n !== "0" ? <span style={{ minWidth: 18, height: 18, padding: "0 5px", borderRadius: 999, background: nbg, color: x.warn || x.on ? "var(--tl-white)" : "rgba(11,14,18,.6)", display: "grid", placeItems: "center", font: `800 10px ${MONO}`, letterSpacing: 0, boxSizing: "border-box" }}>{x.n}</span> : null}
          </span>); })}
      </div>);
    case "search": return (
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <span data-foco-marco style={{ flex: 1, minWidth: 0, height: 46, padding: "0 14px", borderRadius: 14, border: "1.5px solid rgba(11,14,18,.14)", background: "var(--tl-white)", display: "flex", alignItems: "center", gap: 9, boxSizing: "border-box" }}>
          <Icon name="search" size={17} color="rgba(11,14,18,.6)" />
          <input data-foco="caja" value={b.val} onChange={(e) => b.onChange(e.target.value)} placeholder={b.ph} aria-label={b.ph} style={{ flex: 1, minWidth: 0, border: "none", outline: "none", background: "transparent", font: "600 14.5px Manrope,sans-serif", color: "var(--tl-ink)" }} />
          {b.val ? <span role="button" aria-label="Borrar" onClick={b.onClear} tabIndex={0} onKeyDown={tecla(b.onClear)} style={{ width: 24, height: 24, borderRadius: 8, background: "rgba(11,14,18,.06)", display: "grid", placeItems: "center", cursor: "pointer", flex: "none" }}><Icon name="close" size={12} strokeWidth={2.2} /></span> : null}
        </span>
        {b.link ? <span role="button" onClick={b.onLink} tabIndex={0} onKeyDown={tecla(b.onLink)} style={{ flex: "none", height: 46, padding: "0 14px", borderRadius: 14, background: b.linkOn ? "var(--tl-ink)" : "var(--tl-white)", color: b.linkOn ? "var(--tl-white)" : "var(--tl-ink)", border: "1px solid rgba(11,14,18,.1)", boxSizing: "border-box", display: "flex", alignItems: "center", font: "700 13px Manrope,sans-serif", cursor: "pointer", whiteSpace: "nowrap" }}>{b.link}</span> : null}
      </div>);
    case "bulk": return <SelectionBar title={b.t} allLabel={b.allL} onAll={b.onAll} onClose={b.onClose} top={b.top ?? "12px"}
      actions={b.acts.map((a) => ({ label: a.l, icon: a.icon, on: !!a.on, disabled: !!a.off, onClick: a.onClick }))} subLabel={b.subK} sub={(b.sub ?? []).map((a) => ({ label: a.l, danger: !!a.danger, onClick: a.onClick }))} />;
    case "gprev": return (
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        <span style={K}>{b.k}</span>
        <div style={{ padding: "0 14px 14px", borderRadius: 17, background: "var(--tl-white)", border: "1px solid rgba(11,14,18,.08)" }}>
          <OptionGroup title={b.title} meta={b.meta} required={b.req} reqLabel={b.reqL} options={b.options} multi={b.multi} />
        </div>
      </div>);
    case "mprev": return (
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        <span style={K}>{b.k}</span>
        <div style={{ padding: "0 14px", borderRadius: 17, background: "var(--tl-white)", border: "1px solid rgba(11,14,18,.08)", overflow: "hidden" }}>
          <MenuItemRow name={b.name} desc={b.desc ?? ""} price={b.price} tags={b.tags ?? []} image={b.image ?? ""} off={!!b.off} />
        </div>
      </div>);
    case "acts": return (
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, paddingTop: b.pt ?? 0 }}>
        {b.items.map((a, i) => <Button key={i} variant={a.v ?? "secondary"} size="md" icon={a.icon ?? undefined} disabled={a.off} onClick={a.onClick}>{a.l}</Button>)}
      </div>);
  }
}

/* 9b-1 · La llave de cada bloque es su tipo y cuántos del mismo tipo van antes («field#2»), no su posición en la lista: si aparece un bloque de
   otro tipo arriba (las plantillas del estimado, que llegan después), los de abajo no se desmontan. Con la posición como llave, el campo
   «QUÉ ES» se volvía a montar mientras se escribía: se perdía lo escrito y el foco (en el teléfono se cerraba el teclado); est4d lo cazó con
   la máquina cargada. No usa el rótulo: un rótulo que cambia al escribir volvería a montar el campo en cada tecla. Guardián bloquesConLlave. */
export function llavesDeBloques(bloques: Bloque[]): string[] {
  const n = new Map<string, number>();
  // 20 nov · Un paso (− valor +) no guarda nada adentro y su rótulo no se escribe: su llave es el rótulo. Con «step#n», al quitarse un paso de
  // arriba el nodo que era «Mensualidad +» pasaba a ser «Cuota de inscripción +» bajo el dedo (dep4c lo vio: el toque caía en otro control).
  return bloques.map((b) => { const k = b.type === "step" ? `step:${b.t}` : b.type; const i = n.get(k) ?? 0; n.set(k, i + 1); return `${k}#${i}`; });
}
export function PanelBloques({ bloques, h1 }: { bloques: (Bloque | null | false | undefined)[]; h1?: number }) {
  const bs = bloques.filter((b): b is Bloque => !!b), ks = llavesDeBloques(bs);
  return <>{bs.map((b, i) => <PanelBloque key={ks[i]} b={b} h1={h1} />)}</>;
}

/* 23 dic (ADM-10) · Un monto y una cantidad que se escriben: el campo de siempre («field») con teclado decimal; se ve lo que se escribió y, debajo, lo ya leído («Se lee $6.75») o qué
   corregir. Lo lee la app con SU lector (cajaDinero y cajaCantidad de apps/web/lib/dinero-comun.ts), el mismo del servidor: aquí no se interpreta nada. */
export type CampoLeido = { ok: boolean; t: string } | null;
type CampoNumeroBase = { k: string; val: string; onChange: (v: string) => void; leido: CampoLeido; ph?: string; help?: string; lock?: boolean };
export type CampoDineroProps = CampoNumeroBase;
export type CampoCantidadProps = CampoNumeroBase & { suf?: string; entero?: boolean };
function CampoNumero({ leido, ...b }: CampoNumeroBase & { pre?: string; suf?: string; im: string }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
      <PanelBloque b={{ type: "field", max: 20, ...b }} />
      <span role="status" data-leido={leido ? (leido.ok ? "si" : "no") : undefined} style={{ font: "600 12px/1.4 Manrope,sans-serif", color: leido && !leido.ok ? "var(--tl-danger)" : "var(--tl-ink)" }}>{leido?.t ?? ""}</span>
    </div>);
}
export function CampoDinero({ k, val, onChange, leido, ph, help, lock }: CampoDineroProps) { return <CampoNumero {...{ k, val, onChange, leido, ph, help, lock }} pre="$" im="decimal" />; }
/* La misma caja de dinero, en una fila con − y + (los precios de «Publica tu negocio»): solo «$» y lo escrito; la frase de lo mal leído la pone la fila debajo. */
export function CampoDineroFila({ k, val, onChange }: Pick<CampoDineroProps, "k" | "val" | "onChange">) {
  return (<>
    <span style={{ font: "800 14px Sora,sans-serif" }}>$</span>
    <input value={val} onChange={(e) => onChange(e.target.value)} inputMode="decimal" aria-label={k} style={{ width: Math.max(22, val.length * 9.5) + "px", border: 0, outline: "none", background: "none", padding: 0, font: "800 14px Sora,sans-serif", letterSpacing: "-.02em", color: "var(--tl-ink)" }} />
  </>);
}
export function CampoCantidad({ k, val, onChange, leido, ph, help, lock, suf, entero }: CampoCantidadProps) { return <CampoNumero {...{ k, val, onChange, leido, ph, help, lock, suf }} im={entero ? "numeric" : "decimal"} />; }
