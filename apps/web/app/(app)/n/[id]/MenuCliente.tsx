"use client";
/* Pestaña Menú de la ficha (prototipo «Ficha · menú», «Menú · plato y opciones», «Menú · tu pedido», «otra igual o con
   cambios», «cuál quitas» y sus versiones desktop; menuVals). Compuesto con el sistema de diseño (MenuItemRow, MenuTile,
   OptionGroup, QtyStepper, CartLine, OrderBar). El carrito vive en este teléfono (por negocio); el precio, las opciones
   y el inventario los vuelve a decidir el servidor al enviar. */
import { flechas } from "@/lib/tec";
import * as UI from "@tolatino/ui";
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentType, type CSSProperties } from "react";
import type { MenuPublico, PItem } from "@/lib/pedir";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { CorazonGuardar, useGuardados } from "./Corazon";
import { CamposEncargo, diasAntes, etiquetasEncargo, minimoTexto, tomarAbrir, unidad } from "./encargo";
import { leerCampos } from "@/lib/encargos-comun";
import { fotoFondo } from "@tolatino/ui";

type N = "Icon" | "Button" | "Tag" | "Chip" | "MenuItemRow" | "MenuTile" | "OptionGroup" | "QtyStepper" | "CartLine" | "OrderBar";
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { Icon, Button, Tag, Chip, MenuItemRow, MenuTile, OptionGroup, QtyStepper, CartLine, OrderBar } = UI as unknown as Record<N, ComponentType<any>>;

export type Linea = { id: string; ch: Record<string, number[]>; q: number; nt: string; k: Record<string, string[]>;
  lb?: number; // C-6 · las libras de lo que va por libra (lo repetido las conserva)
  c?: Record<string, string> }; // P-2 · lo personalizado de un producto por encargo, por campo (el texto, o el id de la foto)
const CLAVE = "tl-carrito-v1", VIDA = 24 * 3600 * 1000;
import { impuestoDeGrupo, sinTasa, usd as money } from "@/lib/dinero-comun";
import { cuentaLinea, LB_MAX } from "@/lib/linea-menu";
import { enLibras, nombreUnidad, porUnidad } from "@/lib/unidad-venta";
import type { MenuFicha } from "@/lib/unidades-menu";
import { Lleva } from "./Lleva";
import { BuscaMenu, type BuscaMn } from "./BuscaMenu";
import { FotosPlato } from "./FotosPlato";
import { buscaMenu } from "@/lib/busca-menu";
import { FILTROS_DIETA, cumple } from "@/lib/dieta";
const hora = (m: number) => { m = ((Math.round(m) % 1440) + 1440) % 1440; const h = Math.floor(m / 60), mm = m % 60; return `${h % 12 || 12}:${String(mm).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`; };
const foto = (u: string | null, w: number): CSSProperties => (u ? { backgroundImage: fotoFondo(u, w), backgroundSize: "cover", backgroundPosition: "center" } : {});
/* 99 es el tope de un pedido, no lo que queda. */
const quedan = (it: PItem, cap: number, es: boolean) => cap >= 99 && it.left == null ? (es ? "Hasta 99 por pedido." : "Up to 99 per order.") : es ? `Solo quedan ${cap}.` : `Only ${cap} left.`;
const stop = (e?: { stopPropagation?: () => void }) => e?.stopPropagation?.();

/* ── Carrito en el teléfono (por negocio, 24 h) ── */
function leer(): Record<string, { at: number; lines: Linea[] }> {
  try { const o = JSON.parse(localStorage.getItem(CLAVE) || "{}"); return o && typeof o === "object" ? o : {}; } catch { return {}; }
}
export function carritoGuardado(negocio: string): Linea[] {
  const x = leer()[negocio];
  return x && Date.now() - x.at < VIDA && Array.isArray(x.lines) ? x.lines : [];
}
export function guardarCarrito(negocio: string, lines: Linea[]) {
  try {
    const o = leer();
    for (const k of Object.keys(o)) if (Date.now() - (o[k]?.at ?? 0) > VIDA) delete o[k];
    if (lines.length) o[negocio] = { at: Date.now(), lines }; else delete o[negocio];
    localStorage.setItem(CLAVE, JSON.stringify(o));
  } catch { /* sin almacenamiento: el carrito vive solo en esta pantalla */ }
}
/* Delivery o Pickup: lo último que eligió la persona en ese negocio (en este teléfono). */
const CLAVE_MODO = "tl-modo-v1";
export type Modo = "delivery" | "pickup";
export function modoGuardado(negocio: string): Modo | null {
  try { const v = JSON.parse(localStorage.getItem(CLAVE_MODO) || "{}")[negocio]; return v === "delivery" || v === "pickup" ? v : null; } catch { return null; }
}
export function guardarModo(negocio: string, modo: Modo) {
  try { const o = JSON.parse(localStorage.getItem(CLAVE_MODO) || "{}"); o[negocio] = modo; localStorage.setItem(CLAVE_MODO, JSON.stringify(o)); } catch { /* sin almacenamiento */ }
}
/* El modo que vale: el guardado si el negocio lo tiene ahora; si no, el primero que ofrece (delivery primero). */
export const modoDe = (m: MenuPublico, guardado: Modo | null): Modo => (guardado && m.estado.modes.includes(guardado) ? guardado : m.estado.modes[0] ?? "pickup");
/* Envío, mínimo, zona y platos de un solo modo (menuVals: fee, blk, blkS, freeNote): para el carrito, la tarjeta y el pago. */
export function entrega(m: MenuPublico, lines: Linea[], modo: Modo, es: boolean) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const C = calc(m, lines), D = m.estado.dlv, dl = modo === "delivery" && !!D;
  const fee = dl && C.sub > 0 ? (D!.free && C.sub >= D!.free ? 0 : D!.fee) : 0;
  const bad = lines.map((l) => m.items[l.id]).find((it) => it && (dl ? !it.dlv : !it.pick));
  const minMiss = dl && D!.min && C.sub > 0 && C.sub < D!.min ? D!.min - C.sub : 0;
  const fuera = dl && m.dir && m.dir.mi != null && !m.dir.dentro;
  // P-2 · El mínimo de un producto por encargo se cuenta en paquetes, sumando sus líneas.
  const corto = lines.map((l) => m.items[l.id]).find((it) => it?.encargo && lines.filter((x) => x.id === it.id).reduce((a, x) => a + x.q, 0) < it.encargo.min);
  const cortoT = corto?.encargo ? E2(`«${corto.name}» se encarga desde ${corto.encargo.min}${corto.encargo.pack > 1 ? ` ${unidad(E2, corto.encargo.pack, corto.encargo.min)}` : ""}.`, `“${corto.name}” starts at ${corto.encargo.min}${corto.encargo.pack > 1 ? ` ${unidad(E2, corto.encargo.pack, corto.encargo.min)}` : ""}.`) : "";
  const sinT = C.sin ? sinTasa({ es: C.sin.name, en: C.sin.name })[es ? "es" : "en"] : "";
  const blk = !lines.length ? "" : sinT ? sinT : cortoT ? cortoT : fuera ? E2(`Tu dirección queda a ${m.dir!.mi} mi y ${m.negocio.nombre} lleva hasta ${D!.zone} mi. Pide para recoger.`, `Your address is ${m.dir!.mi} mi away and ${m.negocio.nombre} delivers up to ${D!.zone} mi. Order pickup.`)
    : bad ? E2(`«${bad.name}» es solo ${dl ? "para recoger" : "delivery"}: cambia a ${dl ? "Recoger" : "Delivery"} o quítalo.`, `“${bad.name}” is ${dl ? "pickup" : "delivery"} only: switch to ${dl ? "Pickup" : "Delivery"} or remove it.`)
    : minMiss ? E2(`Delivery desde ${money(D!.min)}: agrega ${money(minMiss)} más.`, `Delivery from ${money(D!.min)}: add ${money(minMiss)} more.`) : "";
  const blkS = !blk ? "" : sinT || cortoT ? E2("Revisa tu pedido", "Check your order") : fuera ? E2("No llega a tu dirección", "Does not reach your address") : bad ? E2("Revisa tu pedido", "Check your order") : `${E2("Mínimo ", "Minimum ")}${money(D!.min)}${E2(" · faltan ", " · add ")}${money(minMiss)}`;
  const hasFree = !!blk || (dl && C.sub > 0 && !!D!.free);
  const freeNote = blk || (D?.free && C.sub >= D.free ? E2(`Envío gratis: tu pedido pasa de ${money(D.free)}.`, `Free delivery: your order is over ${money(D.free)}.`) : D?.free ? E2(`Te faltan ${money(Math.max(0, D.free - C.sub))} para envío gratis.`, `${money(Math.max(0, D.free - C.sub))} more for free delivery.`) : "");
  const freePct = blk ? (minMiss ? `${Math.round((C.sub / D!.min) * 100)}%` : "0%") : D?.free ? `${Math.min(100, Math.round((C.sub / D.free) * 100))}%` : "0%";
  const freeFg = blk ? (minMiss ? "var(--tl-pro-ink)" : "var(--tl-danger)") : D?.free && C.sub >= D.free ? "var(--tl-open-text)" : "rgba(11,14,18,.7)";
  return { dl, fee, total: C.total + fee, blk, blkS, hasFree, freeNote, freePct, freeFg };
}

/* Las líneas que ya no encajan con el menú de hoy (plato quitado, opción cambiada) se caen al cargar. */
export function limpiar(m: MenuPublico, lines: Linea[]) {
  return lines.filter((l) => {
    const it = m.items[l.id];
    if (!it || !(l.q >= 1)) return false;
    return Object.entries(l.ch || {}).every(([gk, ix]) => it.grp.includes(gk) && ix.every((i, n) => m.grps[gk]?.o[i] && (!l.k?.[gk] || l.k[gk]![n] === m.grps[gk]!.o[i]!.k)));
  });
}

/* ── Cálculos del pedido (los mismos del servidor, solo para mostrar) ── */
/* C-6 · Lo que va por libra: sus libras solo donde se cobran así (it.lb lo pone el servidor con comida.cobro_completo), el precio con la función que cobra (lib/linea-menu.ts), lo que gasta del
   contador hacia arriba (lib/linea-pedido.ts) y más o menos de a un paso. Lo demás, por unidades. */
type PorLb = Pick<PItem, "lb"> | undefined;
export const lbDe = (it: PorLb, l: Linea): number | null => (it?.lb && l.lb ? l.lb : null);
export const unidades = (it: PorLb, l: Linea) => { const lb = lbDe(it, l); return lb ? Math.ceil(lb) : l.q; };
export function masMenos(it: PorLb, l: Linea, d: 1 | -1): Linea {
  const lb = lbDe(it, l); if (!lb) return { ...l, q: l.q + d };
  const n = lb + d * it!.lb!; return n > LB_MAX ? l : n > 0 ? { ...l, lb: n } : { ...l, q: 0 };
}
const unitDe = (m: Pick<MenuPublico, "grps">, it: PItem, ch: Record<string, number[]>) => it.cents + it.grp.reduce((a, gk) => a + (ch[gk] || []).reduce((x, i) => x + (m.grps[gk]?.o[i]?.cents ?? 0), 0), 0);
export const precioLinea = (m: Pick<MenuPublico, "items" | "grps">, l: Linea): number => { const it = m.items[l.id]!, lb = lbDe(it, l); return lb ? cuentaLinea(it, m.grps, { ch: l.ch, k: l.k, q: l.q, lb }).total : unitDe(m, it, l.ch) * l.q; };
export function calc(m: MenuPublico, lines: Linea[]) {
  const unit = (it: PItem, ch: Record<string, number[]>) => unitDe(m, it, ch);
  let sub = 0, count = 0, extra = 0, subAlc = 0, sin: PItem | null = null;
  const pcts = new Set<number>(), G: { c: number; pct: number }[] = [], A: { c: number; pct: number }[] = [];
  for (const l of lines) {
    const it = m.items[l.id];
    if (!it) continue;
    const t = precioLinea(m, l);
    sub += t; count += l.q; extra = Math.max(extra, it.extra);
    // Porción C (regla 12) · Sin tasa no entra a la cuenta como 0: `sin` lo dice y el pedido no se envía hasta quitarlo.
    if (it.tax === null) { sin ??= it; continue; }
    if (it.alc) { A.push({ c: t, pct: it.tax }); subAlc += t; } else G.push({ c: t, pct: it.tax });
    if (it.tax > 0) pcts.add(it.tax);
  }
  // La cuenta entera, con los dos grupos del servidor (lib/pedir.ts): lo que no es alcohol y el alcohol, cada uno redondeado una vez. El cupón solo toca lo primero.
  const taxBase = impuestoDeGrupo(G) ?? 0, taxAlc = impuestoDeGrupo(A) ?? 0, tax = taxBase + taxAlc;
  return { sub, tax, taxBase, taxAlc, subCupon: sub - subAlc, sin: sin as PItem | null, total: sub + tax, count, extra, unit, taxPct: pcts.size === 1 ? [...pcts][0]! : null };
}

/* Lo personalizado de una línea, en una frase: los textos entre comillas y si lleva foto. */
export function resumenCampos(es: boolean, campos: { k: string; tipo: string }[], c?: Record<string, string>) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  return campos.filter((x) => c?.[x.k]).map((x) => (x.tipo === "foto" ? E2("con foto", "with photo") : `“${c![x.k]}”`)).join(" · ");
}

type Ask = { kind: "again" | "which"; id: string; desk: boolean } | null;

/* El controlador del menú (menuVals): lo usan la pestaña, el Resumen, la barra y el carrito. */
export function useMenu(m: MenuFicha | null, es: boolean, opts: { onPay: () => void; sesion: boolean }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const biz = m?.negocio.id ?? "";
  const [cart, setCartS] = useState<Linea[]>([]);
  const [listo, setListo] = useState(false);
  const [sel, setSel] = useState<string | null>(null);
  const [ch, setCh] = useState<Record<string, number[]>>({});
  const [qty, setQty] = useState(1);
  const [note, setNote] = useState("");
  const [edit, setEdit] = useState<number | null>(null);
  const [backCart, setBackCart] = useState(false);
  const [custom, setCustom] = useState(false);
  const [vista, setVista] = useState<"" | "sheet" | "dlg">("");
  const [ask, setAsk] = useState<Ask>(null);
  const [abierto, setAbierto] = useState<string | null>(null);
  const [toast, setToast] = useState<{ msg: string; undo: Linea[] | null } | null>(null);
  const [cartOpen, setCartOpen] = useState(false);
  const [noAsk, setNoAsk] = useState(false);
  const [cat, setCat] = useState<string | null>(null);
  const [modoG, setModoG] = useState<Modo | null>(null);
  const [campos, setCampos] = useState<Record<string, string>>({});
  const [campoErr, setCampoErr] = useState<{ campo: string; msg: string } | null>(null);
  const [subiendo, setSubiendo] = useState(false);
  const [otraVez, setOtraVez] = useState(false);
  // 9t · Platos guardados (./Corazon): lo que la persona ya guardó de este menú lo trae el servidor; sin sesión, a entrar y de vuelta a la hoja (?plato=).
  const gd = useGuardados(m?.guardados, opts.sesion, (id) => `/n/${biz}?${m?.negocio.pro ? "tab=menu&" : ""}plato=${id}`, es);
  const tt = useRef<ReturnType<typeof setTimeout> | undefined>(undefined), to = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  // C-6, pieza 3 · Buscar dentro del menú, y lo que se cayó del pedido guardado porque el menú cambió (antes se iba sin decirlo).
  const [busQ, setBusQ] = useState(""), [busF, setBusF] = useState<string[]>([]), [caidos, setCaidos] = useState<{ n: number; nombres: string[] } | null>(null);
  useEffect(() => { if (m) { const g0 = carritoGuardado(biz), q0 = limpiar(m, g0), C0 = g0.filter((l) => !q0.includes(l)); setCaidos(C0.length ? { n: C0.length, nombres: [...new Set(C0.map((l) => m.items[l.id]?.name).filter((x): x is string => !!x))] } : null); setCartS(q0); setModoG(modoGuardado(biz)); setListo(true); } }, [m, biz]);
  const setCart = useCallback((c: Linea[]) => { setCartS(c); guardarCarrito(biz, c); }, [biz]);
  const flash = useCallback((msg: string, undo: Linea[] | null = null) => {
    setToast({ msg, undo }); clearTimeout(tt.current); tt.current = setTimeout(() => setToast(null), undo ? 4000 : 1800);
  }, []);

  // 23 nov (fundador) · La categoría marcada sigue a la página: al bajar por el menú se enciende la categoría que estás viendo y la tira de
  // categorías se desliza sola para enseñarla (como las apps de pedidos). Tocar una categoría manda durante el salto (saltando) para que no parpadee.
  const saltando = useRef(0);
  useEffect(() => {
    if (!m) return;
    let pend = 0;
    const ver = () => {
      pend = 0;
      if (Date.now() < saltando.current) return;
      const desk = window.innerWidth >= 1024, barra = desk ? null : document.querySelector<HTMLElement>("[data-mchips]");
      if (!desk && !barra) return;
      const linea = desk ? 150 : barra!.getBoundingClientRect().bottom + 16;
      let k: string | null = null;
      for (const el of document.querySelectorAll<HTMLElement>(`[data-msec^="${desk ? "d-" : "m-"}"]`)) {
        const r = el.getBoundingClientRect();
        if (!r.height) continue;
        if (r.top <= linea) k = el.dataset.msec!.slice(2); else break;
      }
      // Al fondo de la página manda la última sección aunque su título no llegue a la línea.
      if (k && window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2) { const t = [...document.querySelectorAll<HTMLElement>(`[data-msec^="${desk ? "d-" : "m-"}"]`)].filter((e) => e.getBoundingClientRect().height); k = t[t.length - 1]?.dataset.msec!.slice(2) ?? k; }
      if (k) setCat((c) => (c === k ? c : k));
    };
    const alMover = () => { if (!pend) pend = requestAnimationFrame(ver); };
    window.addEventListener("scroll", alMover, { passive: true });
    return () => { window.removeEventListener("scroll", alMover); if (pend) cancelAnimationFrame(pend); };
  }, [m]);
  // 23 nov (fundador: «la de turno centrada, y efectos menos bruscos») · La categoría marcada va al CENTRO de su tira con un deslizamiento propio
  // (350 ms, frena al final; si llega otra antes de terminar, sigue desde donde va, sin saltos). Se mueve solo la tira (scrollLeft), nunca la página.
  const anim = useRef(0);
  useEffect(() => {
    if (!cat) return;
    const chip = document.querySelector<HTMLElement>(`[data-mchips] [data-chip="${CSS.escape(cat)}"]`), tira = chip?.parentElement;
    if (!chip || !tira) return;
    const t = tira.getBoundingClientRect(), b = chip.getBoundingClientRect();
    const de = tira.scrollLeft, a = Math.max(0, Math.min(tira.scrollWidth - tira.clientWidth, de + (b.left + b.width / 2) - (t.left + t.width / 2)));
    cancelAnimationFrame(anim.current);
    if (Math.abs(a - de) < 1) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) { tira.scrollLeft = a; return; }
    const t0 = performance.now(), dur = 350;
    const paso = (ahora: number) => { const p = Math.min(1, (ahora - t0) / dur), e = 1 - Math.pow(1 - p, 3); tira.scrollLeft = de + (a - de) * e; if (p < 1) anim.current = requestAnimationFrame(paso); };
    anim.current = requestAnimationFrame(paso);
    return () => cancelAnimationFrame(anim.current);
  }, [cat]);
  // P-2 · Lo que el pago o «Volver a pedir» dejaron para abrir: una línea con su error, o el producto para personalizarlo otra vez.
  const pendiente = useRef<() => void>(() => undefined);
  useEffect(() => { if (listo) pendiente.current(); }, [listo]);
  if (!m) return null;
  const est = m.estado;
  // P-2 · Un encargo es para otro día: se pide aunque hoy esté cerrado, y con él el pedido entero sale para esa fecha, solo para recoger.
  const hayEnc = cart.some((l) => !!m.items[l.id]?.encargo);
  // F-1 · Con el local cerrado y el negocio recibiendo pedidos para otro día, el menú se pide igual: el día y la hora se eligen al pagar.
  const paraOtro = !hayEnc && !est.canOrd && !!est.otroDia, paraL = est.otroDia ? E2(`Para el ${est.otroDia.corto.es}`, `For ${est.otroDia.corto.en}`) : "";
  // C-9 · Un camión: el pedido es para una de sus paradas; cuál y a qué hora se elige al pagar.
  const enParada = !hayEnc && !est.canOrd && !est.otroDia && !!est.camion?.paradas.length;
  const canOrd = est.canOrd || !!est.otroDia || enParada || (est.encargos.on && hayEnc);
  const puede = (it: PItem) => canOrd || (est.encargos.on && !!it.encargo);
  // P-2b · Recoger o entrega se elige al pagar; aquí «delivery» solo cuando lo del encargo no se puede recoger.
  const soloLleva = hayEnc && est.encargos.entrega && cart.some((l) => !m.items[l.id]?.pick) && cart.every((l) => m.items[l.id]?.dlv);
  const modo: Modo = hayEnc ? (soloLleva ? "delivery" : "pickup") : modoDe(m, modoG), dl = modo === "delivery";
  // Un plato que es solo pickup no se pide en delivery (y al revés): sale atenuado con su etiqueta.
  const offOf = (it: PItem) => (it.encargo ? !it.pick && !(est.encargos.entrega && it.dlv) : dl ? !it.dlv : !it.pick) || it.ago || it.nosell || it.hrsOff;
  const { unit } = calc(m, []);
  const noSePide = (it: PItem): string => it.ago ? E2("Agotado hoy", "Sold out today") : it.sinCobro ? E2("No se puede pedir ahora", "Can’t be ordered now") : it.nosell ? E2("Solo en el local", "In store only") : it.hrsOff ? it.hrsC ?? E2("Fuera de su horario", "Outside its hours")
    : offOf(it) ? (it.pick ? E2("Solo para recoger", "Pickup only") : it.dlv ? E2("Solo con entrega", "Delivery only") : E2("No se puede pedir ahora", "Can’t be ordered now")) : !puede(it) ? est.closedT || E2("Sin pedidos en línea", "No online orders") : "";
  const miss = (it: PItem, c: Record<string, number[]>) => it.grp.filter((gk) => m.grps[gk]!.req && !(c[gk] || []).length);
  const sumTxt = (it: PItem, c: Record<string, number[]>) => it.grp.flatMap((gk) => (c[gk] || []).map((i) => m.grps[gk]!.o[i]?.l ?? "")).join(" · ");
  const capOf = (it: PItem) => Math.min(it.left ?? 99, it.maxQ || 99);
  const qOf = (id: string) => cart.filter((l) => l.id === id).reduce((a, l) => a + unidades(m.items[id], l), 0);
  const linesOf = (id: string) => cart.map((l, i) => [l, i] as const).filter(([l]) => l.id === id);
  const keysOf = (c: Record<string, number[]>) => Object.fromEntries(Object.entries(c).map(([gk, ix]) => [gk, ix.map((i) => m.grps[gk]?.o[i]?.k ?? "")]));
  const push = (c0: Linea[], id: string, c: Record<string, number[]>, q: number, nt = "", cp?: Record<string, string>) => {
    const it = m.items[id]!, cap = capOf(it), had = c0.filter((l) => l.id === id).reduce((a, l) => a + unidades(it, l), 0);
    if (had + q > cap) {
      setTimeout(() => flash(it.maxQ && it.maxQ <= (it.left ?? 99) ? E2(`Máximo ${it.maxQ} por pedido.`, `Up to ${it.maxQ} per order.`) : quedan(it, cap, es)), 0);
      q = cap - had; if (q <= 0) return c0;
    }
    const clave = (l: { id: string; ch: Record<string, number[]>; nt: string; c?: Record<string, string> }) => l.id + JSON.stringify(l.ch) + l.nt + JSON.stringify(l.c ?? {});
    const key = clave({ id, ch: c, nt, c: cp }), c1 = c0.map((l) => ({ ...l })), f = c1.find((l) => !l.lb && clave(l) === key);
    if (f) f.q += q; else c1.push({ id, ch: c, q, nt, k: keysOf(c), ...(cp && Object.keys(cp).length ? { c: cp } : {}) });
    return c1;
  };
  const expand = (id: string, desk = false) => { setAbierto(id); if (desk) return; clearTimeout(to.current); to.current = setTimeout(() => setAbierto(null), 3500); };
  // 9t-2 · Dice si la abrió: desde Buscar (?plato=), uno que ya no está en la carta deja la ficha en su menú.
  const open = (id: string, desk = false): boolean => {
    const it = m.items[id]; if (!it) return false; // el plato se abre siempre: si no se puede pedir, su botón dice por qué
    setSel(id); setCh({}); setQty(Math.max(1, (it.encargo?.min ?? 1) - qOf(id))); setNote(""); setEdit(null); setCustom(false); setAsk(null); setCartOpen(false); setVista(desk ? "dlg" : "sheet");
    setCampos({}); setCampoErr(null); setSubiendo(false); setOtraVez(false);
    return true;
  };
  const quick = (id: string, desk = false) => {
    const it = m.items[id]; if (!it || offOf(it) || !puede(it)) return;
    const q = qOf(id);
    // P-2 · Lo que se personaliza se pide siempre por su hoja (cada uno con lo suyo); el primero de un encargo, también (su mínimo).
    if (it.encargo && (!q || it.encargo.campos.length)) return open(id, desk);
    if (!it.grp.length) { setCart(push(cart, id, {}, 1)); expand(id, desk); return; }
    if (!q) return open(id, desk);
    const LL = linesOf(id), last = LL[LL.length - 1]![0];
    if (noAsk) { setCart(push(cart, id, last.ch, 1, last.nt)); expand(id, desk); flash(E2(`Otra igual · ${q + 1} en tu pedido`, `One more · ${q + 1} in your order`)); return; }
    setAsk({ kind: "again", id, desk });
  };
  const minus = (id: string, desk = false) => {
    const it = m.items[id]!, LL = linesOf(id), q = qOf(id); if (!q) return;
    if (q === 1 || (it.encargo && q <= it.encargo.min)) { const antes = cart; setCart(cart.filter((l) => l.id !== id)); setAbierto(null); flash(E2(`Quitaste ${it.name}`, `Removed ${it.name}`), antes); return; }
    if (LL.length > 1) return setAsk({ kind: "which", id, desk });
    const c = cart.map((l) => ({ ...l })); c[LL[0]![1]] = masMenos(m.items[id], c[LL[0]![1]]!, -1); setCart(c.filter((l) => l.q > 0)); expand(id, desk);
  };
  const tagsOf = (it: PItem) => [
    est.modes.length > 1 && it.pick !== it.dlv && !it.ago && !it.encargo ? { label: it.pick ? E2("SOLO RECOGER", "PICKUP ONLY") : E2("SOLO DELIVERY", "DELIVERY ONLY"), tone: "neutral" } : null,
    ...(it.encargo ? etiquetasEncargo(E2, it.encargo) : []),
    it.ago ? { label: E2("AGOTADO HOY", "SOLD OUT TODAY"), tone: "danger" } : null,
    it.sinCobro && !it.ago ? { label: E2("NO SE PUEDE PEDIR AHORA", "CAN’T BE ORDERED NOW"), tone: "neutral" } : it.nosell && !it.ago ? { label: E2("SOLO EN EL LOCAL", "IN STORE ONLY"), tone: "neutral" } : null,
    it.edad > 0 && !it.nosell ? { label: "21+", tone: "ink" } : null, // 9al-8 · el alcohol que la base deja vender: se confirma la edad al pagar
    it.left != null && !it.ago && !it.nosell && it.left > 0 && it.left <= (est.low || 3) ? { label: E2(`QUEDAN ${it.left}`, `ONLY ${it.left} LEFT`), tone: "danger" } : null,
    m.pop.includes(it.id) ? { label: "POPULAR", tone: "neutral" } : null,
    it.hrsL ? { label: it.hrsL, tone: "neutral" } : null,
    it.extra ? { label: E2(`TARDA ${it.extra} MIN`, `TAKES ${it.extra} MIN`), tone: "neutral" } : null,
  ].filter(Boolean) as { label: string; tone: string }[];
  const precioDe = (it: PItem) => `${money(it.cents)}${it.encargo && it.encargo.pack > 1 ? ` / ${unidad(E2, it.encargo.pack)}` : porUnidad(E2, m.mas?.[it.id]?.u)}`; // porción C · «$12.00 por persona»
  const card = (it: PItem) => {
    const q = qOf(it.id), off = offOf(it) || !puede(it), nF = cart.filter((l) => l.id === it.id).length;
    return {
      id: it.id, name: it.name, desc: it.desc, price: precioDe(it), image: it.img, tags: tagsOf(it), qty: q, off, open: q > 0 && abierto === it.id,
      // C-008 · el precio de siempre, tachado, solo cuando una oferta en vivo (Novedades) lo baja; el lector de pantalla oye «Antes».
      was: it.was != null ? <><span className="sr-only">{E2("Antes ", "Was ")}</span><span data-precio-antes>{money(it.was)}</span></> : null,
      selected: sel === it.id && !!vista && !off, forms: nF > 1 ? E2(`${nF} FORMAS`, `${nF} WAYS`) : "",
      onOpen: () => open(it.id), onDesk: () => open(it.id, true), onPlus: (e?: unknown) => { stop(e as Event); quick(it.id); }, onPlusD: (e?: unknown) => { stop(e as Event); quick(it.id, true); },
      onMinus: (e?: unknown) => { stop(e as Event); minus(it.id); }, onMinusD: (e?: unknown) => { stop(e as Event); minus(it.id, true); }, onExp: () => expand(it.id),
      onEnter: () => { if (q > 0 && abierto !== it.id) setAbierto(it.id); }, onLeave: () => { if (abierto === it.id) setAbierto(null); },
    };
  };
  const pop = m.pop.map((id) => card(m.items[id]!));
  const dichoDe = (id: string) => m.mas?.[id]?.d ?? {};
  const halla = buscaMenu({ secs: m.secs, platos: m.items, dicho: dichoDe, q: busQ, filtros: busF });
  const cats = m.secs.map((s) => ({ k: s.id, title: s.name, note: s.note, items: s.items.filter((id) => !halla || halla.has(id)).map((id) => card(m.items[id]!)) })).filter((c) => !halla || c.items.length);
  const busca: BuscaMn | null = Object.keys(m.items).length < 6 ? null : { q: busQ, onQ: setBusQ, filtros: busF, ofrece: FILTROS_DIETA.filter((f) => Object.keys(m.items).some((id) => cumple(dichoDe(id), f.id))).map((f) => f.id),
    onFiltro: (id) => setBusF((F) => (F.includes(id) ? F.filter((x) => x !== id) : [...F, id])), n: halla ? halla.size : null, onLimpiar: () => { setBusQ(""); setBusF([]); } };
  const catSel = cat ?? (pop.length ? "pop" : cats[0]?.k ?? "");
  const jump = (k: string, desk: boolean) => {
    setCat(k); saltando.current = Date.now() + 900;
    setTimeout(() => {
      const el = document.querySelector(`[data-msec="${desk ? "d-" : "m-"}${k}"]`);
      // 23 nov · En el teléfono la sección queda justo debajo de la barra de categorías, esté donde esté pegada (ficha Free: bajo la cabecera; ficha nueva: bajo el nombre y las pestañas).
      const barra = desk ? null : document.querySelector<HTMLElement>("[data-mchips]");
      const hueco = desk ? 140 : barra ? (parseFloat(getComputedStyle(barra).top) || 57) + barra.offsetHeight + 8 : 120;
      if (el) window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - hueco, behavior: "smooth" });
    }, 0);
  };
  const chips = (pop.length && !halla ? [{ k: "pop", l: E2("Populares", "Popular") }] : []).concat(m.secs.filter((s) => !halla || cats.some((c) => c.k === s.id)).map((s) => ({ k: s.id, l: s.name })))
    .map((c) => ({ ...c, on: catSel === c.k, onClick: () => jump(c.k, false), onDesk: () => jump(c.k, true) }));

  /* La hoja del plato */
  const it = sel ? m.items[sel] : undefined;
  const ms = it ? miss(it, ch) : [], u = it ? unit(it, ch) : 0;
  const shortN = (gk: string) => m.grps[gk]!.name.replace(/^(Elige (la |el )?|Choose (the )?)/i, "").toLowerCase();
  const add = () => {
    if (!it || ms.length || subiendo || noSePide(it)) return;
    const nt = note.trim();
    let cp: Record<string, string> | undefined;
    if (it.encargo) {
      const v = leerCampos(it.encargo.campos, campos);
      if (!v.ok) {
        setCampoErr({ campo: v.campo, msg: es ? v.msg.es : v.msg.en });
        setTimeout(() => [...document.querySelectorAll<HTMLElement>(`[data-campo="${CSS.escape(v.campo)}"]`)].forEach((e) => e.scrollIntoView({ block: "center", behavior: "smooth" })), 0);
        return;
      }
      cp = Object.fromEntries(v.campos.map((x) => [x.k, x.texto ?? x.foto ?? ""]));
    }
    if (edit != null && cart[edit]) {
      const c = cart.map((l) => ({ ...l })); c[edit] = { id: it.id, ch, q: qty, nt, k: keysOf(ch), ...(qty === 1 && cart[edit]!.lb ? { lb: cart[edit]!.lb } : {}), ...(cp && Object.keys(cp).length ? { c: cp } : {}) }; setCart(c);
      setVista(""); setEdit(null); setCartOpen(backCart); flash(E2("Plato actualizado", "Dish updated")); return;
    }
    const had = qOf(it.id); setCart(push(cart, it.id, ch, qty, nt, cp)); setVista(""); setCustom(false);
    flash(had ? `${custom ? E2("Otra con cambios · ", "One more, changed · ") : E2("Agregado · ", "Added · ")}${had + qty}${E2(" en tu pedido", " in your order")}` : `${E2("Agregado: ", "Added: ")}${it.name}`);
    expand(it.id, vista === "dlg");
  };
  const sh = it && vista ? {
    it, desk: vista === "dlg", name: it.name, desc: it.desc, price: precioDe(it),
    enc: it.encargo ? {
      campos: it.encargo.campos, valores: campos, error: campoErr, otraVez,
      onValor: (k: string, v: string) => { setCampos((s) => ({ ...s, [k]: v })); setCampoErr((x) => (x?.campo === k ? null : x)); },
      nota: [est.encargos.entrega && it.dlv ? E2(`Se hace por encargo: pídelo ${diasAntes(E2, it.encargo.lead)}. Al pagar eliges el día y cómo te llega.`, `Made to order: order ${diasAntes(E2, it.encargo.lead)}. At checkout you pick the day and how you get it.`) : E2(`Se hace por encargo: pídelo ${diasAntes(E2, it.encargo.lead)}. Eliges el día al pagar y lo recoges en el negocio.`, `Made to order: order ${diasAntes(E2, it.encargo.lead)}. You pick the day at checkout and pick it up at the business.`),
        it.encargo.pack > 1 ? E2(`Se vende por ${unidad(E2, it.encargo.pack)}.`, `Sold by the ${unidad(E2, it.encargo.pack)}.`) : "", it.encargo.min > 1 ? `${minimoTexto(E2, it.encargo).replace(/^./, (x) => x.toUpperCase())}.` : ""].filter(Boolean).join(" "),
    } : null, tags: tagsOf(it), img: it.img, fotos: m.mas?.[it.id]?.f ?? [], isCustom: custom, qty, note,
    // 9m · «Lleva o es» (L246): lo que el negocio marcó en su panel (Menú › Para el cliente), como etiquetas; ayuda con las alergias.
    lleva: it.tags, dieta: m.mas?.[it.id]?.d ?? {}, contiene: m.mas?.[it.id]?.sug === true,
    elegidas: it.grp.flatMap((gk) => (ch[gk] || []).map((i) => m.dOp?.[gk]?.[i] ?? {})), // C-6 · lo que dicen las opciones elegidas; {} = no lo ha dicho
    customNote: E2("Empezamos con lo de la anterior. Cambia lo que quieras; se agrega aparte.", "We started from your last one. Change anything; it is added separately."),
    tNote: it.extra && !it.encargo ? E2(`Se hace al momento: tarda unos ${it.extra} minutos.`, `Made to order: takes about ${it.extra} minutes.`) : "",
    groups: it.grp.map((gk) => {
      const g = m.grps[gk]!, cur = ch[gk] || [], multi = g.max > 1;
      return {
        k: gk, title: g.name, required: g.req, done: g.req && cur.length > 0, multi,
        meta: g.req ? (multi ? E2(`ELIGE HASTA ${g.max}`, `CHOOSE UP TO ${g.max}`) : E2("ELIGE 1", "CHOOSE 1")) : E2(`OPCIONAL · HASTA ${g.max}`, `OPTIONAL · UP TO ${g.max}`),
        options: g.o.map((o, i) => {
          const on = cur.includes(i), sold = o.off && !on, full = (multi && !on && cur.length >= g.max) || sold;
          return { label: o.l + (sold ? E2(" · agotada", " · sold out") : ""), price: o.cents ? `+${money(o.cents)}` : "", selected: on, disabled: full };
        }),
        onToggle: (i: number) => {
          if (g.o[i]?.off && !cur.includes(i)) return;
          setCh((s) => { const c0 = s[gk] || []; const nx = g.max === 1 ? [i] : c0.includes(i) ? c0.filter((x) => x !== i) : c0.length < g.max ? c0.concat(i) : c0; return { ...s, [gk]: nx }; });
        },
      };
    }),
    no: noSePide(it), disabled: ms.length > 0 || subiendo || !!noSePide(it),
    cta: noSePide(it) || (ms.length === 1 ? `${E2("Elige: ", "Choose: ")}${shortN(ms[0]!)}` : ms.length ? E2(`Elige ${ms.length} opciones`, `Choose ${ms.length} options`) : `${edit != null ? E2("Guardar cambios · ", "Save changes · ") : E2("Agregar · ", "Add · ")}${money(u * qty)}`),
    onNote: (v: string) => setNote(v.slice(0, 200)),
    onInc: () => { const c2 = Math.min(99, capOf(it)); if (qty + 1 > c2) { flash(it.maxQ && it.maxQ === c2 ? E2(`Máximo ${c2} por pedido.`, `Up to ${c2} per order.`) : quedan(it, c2, es)); return; } setQty(qty + 1); },
    onDec: () => setQty(Math.max(1, (it.encargo?.min ?? 1) - (qOf(it.id) - (edit != null ? cart[edit]?.q ?? 0 : 0)), qty - 1)), onAdd: add,
    saved: gd.guardado(it.id), onSave: () => { void gd.cambiar(it.id).then((x) => { if (x) flash(x); }); },
    onClose: () => { setVista(""); if (edit != null && backCart) setCartOpen(true); setEdit(null); },
  } : null;

  /* El pedido */
  const C = calc(m, cart);
  const lines = cart.map((l, i) => {
    const li = m.items[l.id]; if (!li) return null;
    return {
      i, name: li.name, img: li.img, q: l.q, price: money(precioLinea(m, l)), sum: [lbDe(li, l) ? enLibras(E2, lbDe(li, l)!) : nombreUnidad(E2, m.mas?.[l.id]?.u), sumTxt(li, l.ch), li.encargo ? resumenCampos(es, li.encargo.campos, l.c) : "", l.nt ? `“${l.nt}”` : ""].filter(Boolean).join(" · "),
      onEdit: (desk = false) => { setSel(l.id); setCh(l.ch); setQty(l.q); setNote(l.nt); setCampos(l.c ?? {}); setCampoErr(null); setSubiendo(false); setOtraVez(false); setEdit(i); setBackCart(cartOpen); setCartOpen(false); setVista(desk ? "dlg" : "sheet"); },
      onInc: () => { const it2 = m.items[l.id]!; const n = masMenos(it2, l, 1); if (n === l || qOf(l.id) - unidades(it2, l) + unidades(it2, n) > capOf(it2)) return flash(quedan(it2, capOf(it2), es)); setCart(cart.map((x, j) => (j === i ? n : x))); },
      // P-2 · Por debajo del mínimo no se queda: se quita la línea (con «Deshacer»).
      onDec: () => {
        if (li.encargo && qOf(l.id) <= li.encargo.min && linesOf(l.id).length === 1) { setCart(cart.filter((_, j) => j !== i)); flash(E2(`Quitaste ${li.name}`, `Removed ${li.name}`), cart); return; }
        setCart(cart.map((x, j) => (j === i ? masMenos(li, x, -1) : x)).filter((x) => x.q > 0));
      },
    };
  }).filter(Boolean) as { i: number; name: string; img: string | null; q: number; price: string; sum: string; onEdit: (d?: boolean) => void; onInc: () => void; onDec: () => void }[];
  const items = (n: number) => `${n} ${es ? (n === 1 ? "artículo" : "artículos") : n === 1 ? "item" : "items"}`;
  const listoA = est.now + est.readyMin + C.extra, D = est.dlv;
  const llega = dl && D ? [est.now + D.d1 + C.extra, est.now + D.d2 + C.extra] : null;
  const paradaL = E2("Recoges en su parada", "Pick up at its stop");
  const etaL = hayEnc ? E2("Por encargo · eliges el día al pagar", "Made to order · pick the day at checkout") : enParada ? paradaL : paraOtro ? paraL : est.later && est.openAt != null ? E2(`Abre a las ${hora(est.openAt)}`, `Opens at ${hora(est.openAt)}`)
    : llega ? E2(`Llega entre ${hora(llega[0]!)} y ${hora(llega[1]!)}`, `Arrives ${hora(llega[0]!)}–${hora(llega[1]!)}`) : E2(`Listo a las ${hora(listoA)}`, `Ready at ${hora(listoA)}`);
  // Cerrado hoy, en pausa o ya sin pedidos: la barra dice eso, no una hora de llegada que nadie va a cumplir.
  const etaCaps = enParada ? paradaL.toUpperCase() : paraOtro ? paraL.toUpperCase() : !hayEnc && !est.canOrd && est.closedT ? est.closedT.toUpperCase() : !hayEnc && est.later && est.openAt != null ? E2(`ABRE A LAS ${hora(est.openAt)} · PROGRAMA TU PEDIDO`, `OPENS AT ${hora(est.openAt)} · SCHEDULE YOUR ORDER`) : etaL.toUpperCase();
  const ENT = entrega(m, cart, modo, es);

  /* Preguntas «otra igual o con cambios» y «cuál quitas» */
  const A = ask && m.items[ask.id] ? ask : null;
  const askV = A ? (() => {
    const ai = m.items[A.id]!, AL = linesOf(A.id), aq = qOf(A.id), ag = A.kind === "again";
    const sm = (l: Linea) => [sumTxt(ai, l.ch), l.nt ? `“${l.nt}”` : ""].filter(Boolean).join(" · ") || ai.desc;
    return {
      ...A, img: ai.img, title: ag ? `${E2("Otra: ", "One more: ")}${ai.name}` : E2("¿Cuál quitas?", "Which one?"),
      meta: ag ? E2(`YA TIENES ${aq} EN TU PEDIDO`, `YOU HAVE ${aq} IN YOUR ORDER`) : E2(`TIENES ${ai.name.toUpperCase()} DE ${AL.length} FORMAS`, `${ai.name.toUpperCase()} · ${AL.length} WAYS`),
      rows: ag ? [...AL].reverse().map(([l], k) => ({
        sum: sm(l), price: money(unit(ai, l.ch)),
        inL: (AL.length > 1 ? (k === 0 ? E2("LA ÚLTIMA · ", "LAST ONE · ") : "") : E2("IGUAL A LA ANTERIOR · ", "SAME AS BEFORE · ")) + E2(`TIENES ${l.q}`, `YOU HAVE ${l.q}`),
        onAdd: () => { setCart(push(cart, A.id, l.ch, 1, l.nt)); setAsk(null); expand(A.id, A.desk); flash(E2(`Otra igual · ${aq + 1} en tu pedido`, `One more · ${aq + 1} in your order`)); },
      })) : AL.map(([l, i]) => ({
        sum: sm(l), price: money(precioLinea(m, l)), q: l.q,
        onMinus: () => { const c = cart.map((x) => ({ ...x })); c[i] = masMenos(ai, c[i]!, -1); if (c[i]!.q < 1) { c.splice(i, 1); if (AL.length <= 2) setAsk(null); } setCart(c); },
        onPlus: () => { const n = masMenos(ai, l, 1); if (n === l || aq - unidades(ai, l) + unidades(ai, n) > capOf(ai)) return flash(quedan(ai, capOf(ai), es)); setCart(cart.map((x, j) => (j === i ? n : x))); },
      })),
      onCustom: () => { const last = AL[AL.length - 1]![0]; setAsk(null); setSel(A.id); setCh(JSON.parse(JSON.stringify(last.ch))); setQty(1); setNote(last.nt); setEdit(null); setCustom(true); setVista(A.desk ? "dlg" : "sheet"); },
      sameK: AL.length > 1 ? E2("REPETIR UNA DE ESTAS", "REPEAT ONE OF THESE") : E2("OTRA IGUAL", "SAME AGAIN"),
    };
  })() : null;

  pendiente.current = () => {
    const p = tomarAbrir(biz); if (!p) return;
    const desk = window.innerWidth >= 1024, l = p.i != null ? cart[p.i] : undefined;
    if (l && l.id === p.id && m.items[l.id]) {
      setSel(l.id); setCh(l.ch); setQty(l.q); setNote(l.nt); setEdit(p.i!); setBackCart(false); setCampos(l.c ?? {}); setVista(desk ? "dlg" : "sheet");
      if (p.campo && p.msg) setCampoErr({ campo: p.campo, msg: es ? p.msg.es : p.msg.en });
    } else if (open(p.id, desk) && p.otra) setOtraVez(true);
  };

  // A-2 · D3 · Lo que se suma al pagar con tarjeta: se nombra, sin montos (los calcula el pago; la propina la elige la persona ahí).
  const R = m.cargos, conSvc = R.max > 0 && (R.bp > 0 || R.min > 0), conPeq = R.pequeno > 0 && R.bajo > 0;
  const cargos = [conSvc && conPeq ? E2("Con tarjeta se suman el cargo de servicio y, en pedidos chicos, el de pedido pequeño.", "By card, a service fee is added, plus a small order fee on small orders.")
    : conSvc ? E2("Con tarjeta se suma el cargo de servicio.", "By card, a service fee is added.") : conPeq ? E2("Con tarjeta, los pedidos chicos llevan el cargo de pedido pequeño.", "By card, small orders carry a small order fee.") : "",
    dl && est.dlv?.tip ? E2("Ahí eliges la propina.", "You choose the tip there.") : ""].filter(Boolean).join(" ");

  // Con encargo o alcohol se paga como dice su texto; lo demás, lo que viene puesto al pagar: la tarjeta si el negocio cobra con ella, o efectivo.
  const especial = hayEnc ? (est.encargos.entrega ? E2("Por encargo: al pagar eliges el día, la hora y si lo recoges o te lo llevan. Con tarjeta, el total se retiene al enviar y se cobra cuando el negocio acepta.", "Made to order: at checkout you pick the day, the time, and pickup or delivery. By card, the total is held when you send it and charged when the business accepts.") : E2("Por encargo: eliges el día y la hora al pagar, y lo recoges en el negocio. Con tarjeta, el total se retiene al enviar y se cobra cuando el negocio acepta.", "Made to order: you pick the day and time at checkout and pick it up at the business. By card, the total is held when you send it and charged when the business accepts."))
    : cart.some((l) => (m.items[l.id]?.edad ?? 0) > 0) ? E2("Tu pedido lleva alcohol: se paga con tarjeta en la app y la identificación se revisa al entregar.", "Your order has alcohol: it is paid by card in the app and ID is checked at handover.") : "";
  const payNote = especial ? [especial, m.tarjeta ? cargos : ""].filter(Boolean).join(" ")
    : m.tarjeta ? [E2("Al pagar viene puesta la tarjeta. El impuesto ya está en el total.", "At checkout your card comes selected. Tax is already in the total."), cargos].filter(Boolean).join(" ")
    : dl ? E2("Pagas en efectivo al recibir: no se cobra nada en la app.", "You pay cash on delivery: nothing is charged in the app.") : E2("Pagas en el local al recoger: no se cobra nada en la app.", "You pay at the store when you pick up: nothing is charged in the app.");

  return {
    // Abrir un plato desde fuera del menú (Novedades · «Pedir · $X»).
    abrir: open,
    m, es, E2, est, canOrd, listo, sesion: opts.sesion, onSubiendo: setSubiendo, cart, busca, pop: halla ? [] : pop, cats,
    caidos: caidos ? { t: caidos.nombres.length === caidos.n ? E2(`Quitamos ${caidos.nombres.join(", ")} de tu pedido: el menú cambió. Si lo quieres, agrégalo otra vez.`, `We removed ${caidos.nombres.join(", ")} from your order: the menu changed. Add it again if you still want it.`)
      : E2(`Quitamos ${caidos.n} ${caidos.n === 1 ? "plato" : "platos"} de tu pedido: ya no ${caidos.n === 1 ? "está" : "están"} en el menú como lo pediste.`, `We removed ${caidos.n} ${caidos.n === 1 ? "dish" : "dishes"} from your order: no longer on the menu the way you ordered.`), onCerrar: () => { setCaidos(null); guardarCarrito(biz, cart); } } : null, chips, sh, lines, has: lines.length > 0, empty: !lines.length, count: C.count,
    countL: items(C.count), countCaps: items(C.count).toUpperCase(), sub: money(C.sub), tax: money(C.tax), total: money(ENT.total), totalC: ENT.total,
    modo, dl, fee: ENT.fee ? money(ENT.fee) : E2("Gratis", "Free"), ENT,
    hayEnc, encargos: est.encargos,
    modes: (hayEnc ? ([] as Modo[]) : est.modes).map((k) => ({ k, l: k === "delivery" ? "Delivery" : E2("Recoger", "Pickup"), icon: k === "delivery" ? "truck" : "bag", on: k === modo, onClick: () => { setModoG(k); guardarModo(biz, k); } })),
    taxL: C.taxPct != null ? E2(`Impuestos (${C.taxPct}%)`, `Taxes (${C.taxPct}%)`) : E2("Impuestos", "Taxes"), etaCaps, etaL, listoA,
    cta: lines.length ? (ENT.blk ? ENT.blkS : `${E2("Ir a pagar · ", "Go to checkout · ")}${money(ENT.total)}`) : E2("Agrega platos para pedir", "Add dishes to order"),
    onPay: () => { if (!lines.length) return; if (ENT.blk) { flash(ENT.blk); return; } setCartOpen(false); setVista(""); opts.onPay(); },
    cartOpen, openCart: () => { setCartOpen(true); setVista(""); }, closeCart: () => setCartOpen(false),
    toast, onUndo: () => { if (toast?.undo) setCart(toast.undo); setToast(null); },
    ask: askV, closeAsk: () => setAsk(null), noAsk, toggleNoAsk: () => setNoAsk(!noAsk),
    tiles: (m.pop.length ? m.pop : m.secs.flatMap((s) => s.items)).filter((id) => !offOf(m.items[id]!)).slice(0, 4).map((id) => card(m.items[id]!)),
    lbl: {
      order: E2("Tu pedido", "Your order"), sub: "Subtotal", total: "Total", fee: E2("Envío", "Delivery"), pop: E2("Populares", "Popular"), req: E2("OBLIGATORIO", "REQUIRED"), ready: E2("LISTO", "DONE"),
      kitchen: E2("Instrucciones para la cocina", "Kitchen instructions"), kitchenPh: E2("Ej.: sin cebolla, la salsa aparte", "E.g. no onion, sauce on the side"),
      undo: E2("Deshacer", "Undo"), empty: E2("Tu pedido está vacío", "Your order is empty"), emptySub: E2("Agrega platos del menú.", "Add dishes from the menu."),
      payNote,
      edit: E2("Editar", "Edit"), customT: E2("Otra, con cambios", "Another, with changes"), customS: E2("Empieza con lo de la última y cambia lo que quieras.", "Starts from your last one; change what you want."),
      noAsk: E2("Repetir la última sin preguntar en este pedido", "Repeat the last one without asking in this order"), done: E2("Listo", "Done"), close: E2("Cerrar", "Close"),
    },
  };
}
export type Mn = NonNullable<ReturnType<typeof useMenu>>;

/* ── Piezas ── */
const k10 = "font-mono text-[10px] font-semibold tracking-[0.06em] text-ink/60";

export function Modos({ modes }: { modes: { k: string; l: string; icon: string; on: boolean; onClick: () => void }[] }) {
  return (
    <div role="tablist" onKeyDown={flechas} className="flex gap-1.5 rounded-[14px] bg-ink/5 p-1">
      {modes.map((x) => (
        <button key={x.k} type="button" role="tab" aria-selected={x.on} onClick={x.onClick}
          className={`flex h-11 flex-1 items-center justify-center gap-[7px] rounded-[11px] text-[12.5px] font-bold ${x.on ? "bg-white text-ink shadow-[0_1px_4px_rgba(11,14,18,.1)]" : "bg-transparent text-ink/60"}`}>
          <Icon name={x.icon} size={15} />{x.l}
        </button>
      ))}
    </div>
  );
}
function Modo({ mn, card }: { mn: Mn; card?: boolean }) {
  return (
    <div className={card ? "rounded-[17px] border border-line bg-white p-3.5" : ""}>
      {mn.hayEnc ? (mn.encargos.entrega ? <div data-encargo-como className="rounded-[14px] bg-ink/5 px-3.5 py-3 text-[12.5px] font-semibold leading-[1.45] text-ink/75">{mn.E2("Lleva algo por encargo: al pagar eliges el día y si lo recoges o te lo llevan.", "Has something made to order: at checkout you pick the day, and pickup or delivery.")}</div> : <SoloRecoger es={mn.es} />) : <Modos modes={mn.modes} />}
      <div className={`mt-[9px] flex items-center gap-[7px] ${k10}`}><Icon name="clock" size={13} color="var(--tl-open)" />{mn.etaCaps}</div>
    </div>
  );
}

export function SoloRecoger({ es }: { es: boolean }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  return (
    <div data-solo-recoger className="flex items-start gap-[9px] rounded-[14px] bg-ink/5 px-3.5 py-3 text-[12.5px] font-semibold leading-[1.45] text-ink/75">
      <span className="grid flex-none pt-px"><Icon name="bag" size={15} /></span>{E2("Lleva algo por encargo: solo para recoger en el negocio.", "Has something made to order: pickup at the business only.")}
    </div>
  );
}

function Cerrado({ mn, className = "" }: { mn: Mn; className?: string }) {
  if (!mn.est.closed) return null;
  return (
    <div className={`flex items-start gap-[11px] rounded-2xl bg-ink/5 px-3.5 py-[13px] ${className}`}>
      <span className="grid flex-none pt-px"><Icon name="clock" size={17} color="var(--tl-danger)" /></span>
      <div className="min-w-0">
        <div className="text-[13.5px] font-bold leading-[1.35]">{mn.est.closedT}</div>
        <div className="mt-[3px] text-pretty text-[12.5px] font-medium leading-[1.5] text-ink/65">{mn.est.closedS}</div>
        {mn.encargos.on && <div data-encargos-abiertos className="mt-1.5 text-pretty text-[12.5px] font-bold leading-[1.5]">{mn.E2("Los encargos sí se pueden pedir.", "You can still place special orders.")}</div>}
      </div>
    </div>
  );
}

/* C-6, pieza 3 · Lo que se cayó del pedido guardado, dicho en la misma nota de «cerrado». */
function Caidos({ mn, className = "" }: { mn: Mn; className?: string }) {
  if (!mn.caidos) return null;
  return (
    <div data-caidos="" role="status" className={`flex items-start gap-[11px] rounded-2xl bg-ink/5 py-1 pl-3.5 pr-1 ${className}`}>
      <span className="grid flex-none pt-3"><Icon name="info" size={17} /></span>
      <div className="min-w-0 flex-1 text-pretty py-3 text-[12.5px] font-semibold leading-[1.5]">{mn.caidos.t}</div>
      <button type="button" aria-label={mn.lbl.close} onClick={mn.caidos.onCerrar} className="grid size-11 flex-none place-items-center"><Icon name="close" size={14} strokeWidth={2.2} /></button>
    </div>
  );
}

/* Ficha · menú (móvil) */
/* C-008 · menú «C» (canvas, Comida/Mercado/Tienda en la ficha nueva): cada plato en su tarjeta con foto y + (`card`) y «Lo más pedido» más grande.
   Sin `card`, la lista de siempre (la ficha Free). */
export function MenuMovil({ mn, card = false }: { mn: Mn; card?: boolean }) {
  return (
    <div data-screen-label="Ficha · menú" className="lg:hidden">
      <Cerrado mn={mn} className="mx-5 mt-4" />
      <Caidos mn={mn} className="mx-5 mt-4" />
      {mn.canOrd && <div className="px-5 pt-4"><Modo mn={mn} /></div>}
      {mn.busca && <BuscaMenu b={mn.busca} es={mn.es} className="px-5 pt-4" />}
      {/* 23 nov · En la ficha nueva (card) arriba ya hay pegados el nombre (44) y las pestañas (50): las categorías se pegan debajo, no detrás. */}
      <div data-mchips="" className={`sticky z-[15] mt-3 border-b border-ink/[.07] bg-white py-[11px] ${card ? "top-[151px]" : "top-[57px]"}`}>
        <div className="hs flex gap-2 overflow-x-auto px-5">{mn.chips.map((c) => <span key={c.k} data-chip={c.k} className="flex flex-none [&>*]:transition-colors [&>*]:duration-300 [&>*]:ease-out"><Chip variant={c.on ? "selected" : "filter"} onClick={c.onClick}>{c.l}</Chip></span>)}</div>
      </div>
      {mn.pop.length > 0 && (
        <div data-msec="m-pop" className="pt-[18px]">
          <div className="px-5 font-display text-[18px] font-extrabold leading-none tracking-[-0.03em]">{mn.lbl.pop}</div>
          {/* relative: el «Antes » solo para lectores (sr-only, position:absolute) de un plato en oferta queda DENTRO de la tira; sin esto contaba como
              contenido de la página y la ensanchaba 18 px en el teléfono (cazado por fic9cab). */}
          <div className="hs relative mt-3 flex gap-2.5 overflow-x-auto px-5 pb-1.5" data-pieza="tira-populares">
            {mn.pop.map((it) => <MenuTile lang={mn.es ? "ES" : "EN"} key={it.id} off={it.off} name={it.name} price={it.price} was={it.was} image={it.image} qty={it.qty} selected={it.selected} open={it.open} width={card ? 156 : 148} height={card ? 124 : 112} onOpen={it.onOpen} onPlus={it.onPlus} onMinus={it.onMinus} onExpand={it.onExp} />)}
          </div>
        </div>
      )}
      {mn.cats.map((c) => (
        <div key={c.k} data-msec={`m-${c.k}`} className="px-5 pt-6">
          <div className="flex items-baseline gap-2.5">
            <span className="font-display text-[18px] font-extrabold leading-none tracking-[-0.03em]">{c.title}</span>
            {c.note && <span className="font-mono text-[9.5px] font-semibold tracking-[0.08em] text-ink/60">{c.note}</span>}
          </div>
          {c.items.map((it) => (
            <div key={it.id} className={card ? "mt-2.5 grid min-w-0" : "grid min-w-0"}>
              <MenuItemRow lang={mn.es ? "ES" : "EN"} card={card} name={it.name} desc={it.desc} price={it.price} was={it.was} tags={it.tags} image={it.image} qty={it.qty} forms={it.forms} off={it.off} abre selected={it.selected} open={it.open}
                onOpen={it.onOpen} onPlus={it.onPlus} onMinus={it.onMinus} onExpand={it.onExp} />
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

/* La tarjeta del pedido (desktop: columna derecha o debajo). */
export function PedidoTarjeta({ mn }: { mn: Mn }) {
  return (
    <div data-screen-label="Ficha · menú · tu pedido" className="flex flex-col gap-3.5 rounded-[22px] border border-ink/10 bg-white p-5 shadow-[var(--shadow-float)]">
      <div className="flex items-baseline justify-between gap-2.5">
        <span className="font-display text-[20px] font-extrabold leading-none tracking-[-0.03em]">{mn.lbl.order}</span>
        <span className="font-mono text-[10px] font-semibold tracking-[0.06em] text-ink/60">{mn.countCaps}</span>
      </div>
      {mn.canOrd && <Modo mn={mn} />}
      {mn.empty && <div className="py-[22px] text-center text-[13px] font-medium text-ink/60">{mn.lbl.emptySub}</div>}
      {mn.has && (
        <>
          <div>
            {mn.lines.map((l, k) => (
              <div key={l.i} className="grid"><CartLine name={l.name} summary={l.sum} price={l.price} qty={l.q} image={l.img} first={k === 0} editLabel={mn.lbl.edit} onEdit={() => l.onEdit(true)} onDec={l.onDec} onInc={l.onInc} /></div>
            ))}
          </div>
          <EnvioGratis e={mn.ENT} plano />
          <Totales mn={mn} plano />
        </>
      )}
      <div className="flex"><Button block disabled={mn.empty} onClick={mn.onPay}>{mn.cta}</Button></div>
      <div className="text-pretty text-[11.5px] font-medium leading-[1.5] text-ink/60">{mn.lbl.payNote}</div>
    </div>
  );
}

export function EnvioGratis({ e, plano }: { e: { hasFree: boolean; freeNote: string; freePct: string; freeFg: string }; plano?: boolean }) {
  if (!e.hasFree) return null;
  return (
    <div className={plano ? "" : "rounded-[17px] border border-line bg-white px-3.5 py-[13px]"}>
      <div role={e.freeFg.includes("danger") ? "alert" : undefined} className="text-[12px] font-semibold" style={{ color: e.freeFg }}>{e.freeNote}</div>
      <div className="mt-2 h-1 overflow-hidden rounded-full bg-ink/[.08]"><div className="h-full bg-open" style={{ width: e.freePct }} /></div>
    </div>
  );
}
function Totales({ mn, plano }: { mn: Mn; plano?: boolean }) {
  const fila = (a: string, b: string) => <div className="flex justify-between"><span>{a}</span><span className="font-mono text-ink">{b}</span></div>;
  return (
    <div className={`flex flex-col gap-[9px] text-[12.5px] font-medium text-ink/60 ${plano ? "border-t border-line pt-3" : "rounded-[17px] border border-line bg-white p-[15px]"}`}>
      {fila(mn.lbl.sub, mn.sub)}
      {mn.dl && fila(mn.lbl.fee, mn.fee)}
      {fila(mn.taxL, mn.tax)}
      {!plano && <div className="h-px bg-line" />}
      <div className="flex items-baseline justify-between"><span className="text-[13.5px] font-bold text-ink">{mn.lbl.total}</span><span className="font-display text-[20px] font-extrabold leading-none tracking-[-0.02em] text-ink">{mn.total}</span></div>
    </div>
  );
}

/* Ficha · menú · desktop: índice de categorías a la izquierda y los platos en tarjetas. */
export function MenuDesk({ mn, unaColumna, pegaEn = 20 }: { mn: Mn; unaColumna: boolean; pegaEn?: number }) {
  return (
    <div className="hidden lg:block">
      <Cerrado mn={mn} className="mt-6" />
      <Caidos mn={mn} className="mt-6" />
      <div data-screen-label="Ficha · menú · desktop" className="grid grid-cols-[170px_minmax(0,1fr)] items-start gap-8 pt-6">
        <div className="sticky flex flex-col" style={{ top: pegaEn }}>{/* 23 nov · En la ficha nueva el índice se pega debajo del nombre y las pestañas (pegaEn), no detrás. */}
          {mn.chips.map((c) => (
            <button key={c.k} type="button" onClick={c.onDesk} className="py-2.5 pl-3.5 text-left text-[13.5px]"
              style={{ borderLeft: `2.5px solid ${c.on ? "var(--tl-ink)" : "transparent"}`, fontWeight: c.on ? 800 : 600, color: c.on ? "var(--tl-ink)" : "rgba(11,14,18,.6)" }}>{c.l}</button>
          ))}
        </div>
        <div className="min-w-0">
          {mn.busca && <BuscaMenu b={mn.busca} es={mn.es} className="mb-6" />}
          {mn.pop.length > 0 && (
            <div data-msec="d-pop">
              <div className="font-display text-[20px] font-extrabold leading-none tracking-[-0.03em]">{mn.lbl.pop}</div>
              <div className="mt-3 grid grid-cols-[repeat(auto-fill,minmax(140px,1fr))] gap-3">
                {mn.pop.map((it) => <div key={it.id} className="grid min-w-0"><MenuTile lang={mn.es ? "ES" : "EN"} off={it.off} name={it.name} price={it.price} was={it.was} image={it.image} qty={it.qty} selected={it.selected} open={it.open} width="100%" height={118} onOpen={it.onDesk} onPlus={it.onPlusD} onMinus={it.onMinusD} onExpand={it.onExp} onEnter={it.onEnter} onLeave={it.onLeave} /></div>)}
              </div>
            </div>
          )}
          {mn.cats.map((c) => (
            <div key={c.k} data-msec={`d-${c.k}`} className="pt-[30px]">
              <div className="flex items-baseline gap-2.5">
                <span className="font-display text-[20px] font-extrabold leading-none tracking-[-0.03em]">{c.title}</span>
                {c.note && <span className="font-mono text-[10px] font-semibold tracking-[0.08em] text-ink/60">{c.note}</span>}
              </div>
              <div className="mt-3 grid grid-cols-[repeat(auto-fill,minmax(280px,1fr))] gap-2.5">
                {c.items.map((it) => (
                  <div key={it.id} className="grid min-w-0">
                    <MenuItemRow lang={mn.es ? "ES" : "EN"} card name={it.name} desc={it.desc} price={it.price} was={it.was} tags={it.tags} image={it.image} qty={it.qty} forms={it.forms} off={it.off} abre selected={it.selected} open={it.open}
                      onOpen={it.onDesk} onPlus={it.onPlusD} onMinus={it.onMinusD} onExpand={it.onExp} onEnter={it.onEnter} onLeave={it.onLeave} />
                  </div>
                ))}
              </div>
            </div>
          ))}
          {unaColumna && <div className="mt-7 max-w-[520px]"><PedidoTarjeta mn={mn} /></div>}
        </div>
      </div>
    </div>
  );
}

/* Resumen · menú (móvil y desktop): hasta 4 platos para pedir directo. */
export function MenuResumen({ mn, desk, onAll }: { mn: Mn; desk: boolean; onAll?: () => void }) {
  if (!mn.tiles.length) return null;
  return (
    <div data-screen-label={desk ? "Resumen desktop · menú" : "Resumen · menú"}>
      <div className="flex items-baseline justify-between gap-3 lg:items-end lg:gap-5">
        <span className="font-display text-[18px] font-extrabold leading-[1.1] tracking-[-0.03em] lg:text-[24px] lg:tracking-[-0.035em]">{mn.E2("Menú", "Menu")}</span>
        {onAll && <button type="button" onClick={onAll} className="inline-flex min-h-11 flex-none items-center text-[12.5px] font-bold text-action lg:text-[13.5px]">{mn.E2("Ver el menú", "See the menu")}{desk ? " →" : ""}</button>}
      </div>
      <div className={desk ? "mt-4 grid grid-cols-[repeat(auto-fill,minmax(188px,1fr))] gap-4" : "mt-3 grid grid-cols-2 gap-x-3 gap-y-4"}>
        {mn.tiles.map((it) => (
          <div key={it.id} className="grid min-w-0">
            <MenuTile lang={mn.es ? "ES" : "EN"} off={it.off} name={it.name} price={it.price} was={it.was} image={it.image} qty={it.qty} selected={it.selected} open={it.open} width="100%" height={desk ? 136 : 120}
              onOpen={desk ? it.onDesk : it.onOpen} onPlus={desk ? it.onPlusD : it.onPlus} onMinus={desk ? it.onMinusD : it.onMinus} onExpand={it.onExp}
              onEnter={desk ? it.onEnter : undefined} onLeave={desk ? it.onLeave : undefined} />
          </div>
        ))}
      </div>
    </div>
  );
}

/* Hoja del plato (móvil) y ventana (desktop). */
function Plato({ mn }: { mn: Mn }) {
  const sh = mn.sh;
  if (!sh) return null;
  const E2 = (a: string, b: string) => dosIdiomas(mn.es, a, b);
  const cuerpo = (
    <>
      <div className="relative bg-photo-bg" style={{ height: sh.desk ? 230 : 210, ...(sh.fotos.length ? {} : foto(sh.img, 540)) }}>
        {sh.fotos.length > 0 && <FotosPlato fotos={sh.fotos} alto={sh.desk ? 230 : 210} es={mn.es} nombre={sh.name} />}
        {!sh.desk && <div className="absolute left-1/2 top-2.5 -ml-[19px] h-1 w-[38px] rounded-[9px] bg-white/85" />}
        <button type="button" aria-label={mn.lbl.close} onClick={sh.onClose} className="absolute right-3.5 top-3.5 grid size-11 place-items-center rounded-xl bg-white/95"><Icon name="close" size={15} strokeWidth={2.4} /></button>
      </div>
      <div className={sh.desk ? "px-6 pb-6 pt-5" : "px-5 pb-6 pt-[18px]"}>
        <div className={`font-display font-extrabold leading-[1.15] tracking-[-0.035em] ${sh.desk ? "text-[24px]" : "text-[22px]"}`}>{sh.name}</div>
        <div className="mt-[9px] flex flex-wrap items-center gap-2">
          <span className="font-display text-[17px] font-extrabold leading-none tracking-[-0.02em]">{sh.price}</span>
          {sh.tags.map((t) => <Tag key={t.label} tone={t.tone}>{t.label}</Tag>)}
        </div>
        {sh.desc && <p className="mt-2.5 text-pretty text-[13px] leading-[1.6] text-ink/65">{sh.desc}</p>}
        <Lleva d={sh.dieta} tags={sh.lleva} contiene={sh.contiene} es={mn.es} elegidas={sh.elegidas} />
        {sh.isCustom && (
          <div className="mt-3 flex items-start gap-[9px] rounded-[13px] bg-action/[.07] px-[13px] py-[11px]">
            <span className="grid flex-none pt-px"><Icon name="edit" size={15} color="var(--tl-action)" /></span>
            <span className="text-pretty text-[12.5px] font-semibold leading-[1.5] text-action-hover">{sh.customNote}</span>
          </div>
        )}
        {sh.tNote && <div className="mt-3 flex items-center gap-[9px] rounded-[14px] bg-ink/[.04] px-[13px] py-[11px] text-[12px] font-medium leading-[1.45] text-ink/70"><Icon name="clock" size={15} />{sh.tNote}</div>}
        {sh.enc?.otraVez && <div data-personaliza-otra className="mt-3 rounded-[13px] bg-action/[.07] px-[13px] py-[11px] text-[12.5px] font-semibold leading-[1.5] text-action-hover">{E2("Vuelve a personalizarlo: lo que escribiste y la foto de la otra vez no se copian.", "Personalize it again: last time’s text and photo are not copied.")}</div>}
        {sh.enc && <div data-nota-encargo className="mt-3 flex items-start gap-[9px] rounded-[14px] bg-ink/[.04] px-[13px] py-[11px] text-[12px] font-medium leading-[1.45] text-ink/70"><span className="grid flex-none pt-px"><Icon name="calendar" size={15} /></span><span className="text-pretty">{sh.enc.nota}</span></div>}
        {sh.groups.map((g) => (
          <div key={g.k} className="mt-5 grid">
            <OptionGroup title={g.title} meta={g.meta} required={g.required} done={g.done} reqLabel={mn.lbl.req} doneLabel={mn.lbl.ready} options={g.options} multi={g.multi} onToggle={g.onToggle} />
          </div>
        ))}
        {sh.enc && <CamposEncargo campos={sh.enc.campos} valores={sh.enc.valores} onValor={sh.enc.onValor} error={sh.enc.error} es={mn.es} sesion={mn.sesion} volver={`/n/${mn.m.negocio.id}?tab=menu`} onSubiendo={mn.onSubiendo} />}
        <div className="mt-[22px] border-t border-line pt-[18px]">
          <div className="text-[15px] font-bold">{mn.lbl.kitchen}</div>
          <textarea value={sh.note} onChange={(e) => sh.onNote(e.target.value)} placeholder={mn.lbl.kitchenPh} maxLength={200}
            className="mt-2.5 h-[72px] w-full resize-none rounded-[14px] border border-ink/[.12] bg-white px-3.5 py-3 text-[13px] font-medium leading-[1.5] text-ink outline-none" />
        </div>
      </div>
    </>
  );
  const pie = (
    <div className={`flex flex-none items-center gap-[11px] border-t border-line bg-white ${sh.desk ? "px-5 py-3.5" : "px-4 pb-[22px] pt-3"}`}>
      {/* 9t · Guardar el plato: el cuadro del corazón de la barra de la vacante (50 px), a la izquierda del contador (decisión del 19 nov). */}
      <CorazonGuardar etiqueta={E2("Guardar plato", "Save dish")} guardado={sh.saved} onClick={sh.onSave} />
      {!sh.no && <div className="flex-none"><QtyStepper decLabel={mn.E2("Uno menos", "One less")} incLabel={mn.E2("Uno más", "One more")} value={sh.qty} onDec={sh.onDec} onInc={sh.onInc} /></div>}
      <div data-no-se-pide={sh.no ? "" : undefined} className="flex min-w-0 flex-1"><Button block disabled={sh.disabled} onClick={sh.onAdd}>{sh.cta}</Button></div>
    </div>
  );
  if (sh.desk) return (
    <div data-screen-label="Menú · plato · desktop" onClick={sh.onClose} className="fixed inset-0 z-[60] hidden bg-ink/45 lg:block">
      <div role="dialog" aria-modal="true" aria-label={sh.name} onClick={stop} className="absolute left-1/2 top-[60px] flex max-h-[calc(100vh-100px)] w-[560px] -translate-x-1/2 flex-col overflow-hidden rounded-[24px] bg-white shadow-[0_30px_60px_-20px_rgba(11,14,18,.5)]">
        <div className="hs flex-1 overflow-y-auto">{cuerpo}</div>{pie}
      </div>
    </div>
  );
  return (
    <div data-screen-label="Menú · plato y opciones" className="fixed inset-0 z-[60] lg:hidden">
      <div onClick={sh.onClose} className="absolute inset-0 bg-ink/50" />
      <div role="dialog" aria-modal="true" aria-label={sh.name} className="absolute inset-x-0 bottom-0 top-[60px] flex flex-col overflow-hidden rounded-t-[26px] bg-white">
        <div className="hs flex-1 overflow-y-auto">{cuerpo}</div>{pie}
      </div>
    </div>
  );
}

function Pregunta({ mn }: { mn: Mn }) {
  const a = mn.ask;
  if (!a) return null;
  const cab = (
    <div className={`flex items-center gap-3 ${a.desk ? "px-[22px] pt-5" : "px-5 pt-3"}`}>
      <span className="size-[52px] flex-none rounded-[14px] bg-photo-bg" style={foto(a.img, 52)} />
      <div className="min-w-0 flex-1">
        <div className="font-display text-[18px] font-extrabold leading-[1.15] tracking-[-0.025em]">{a.title}</div>
        <div className="mt-[5px] font-mono text-[9.5px] font-bold tracking-[0.1em] text-ink/60">{a.meta}</div>
      </div>
      <button type="button" aria-label={mn.lbl.close} onClick={mn.closeAsk} className="grid size-11 flex-none place-items-center rounded-xl bg-ink/5"><Icon name="close" size={15} strokeWidth={2.2} /></button>
    </div>
  );
  const otra = a.kind === "again" ? (
    <div className="hs flex flex-col gap-2.5 overflow-y-auto px-5 pb-[22px] pt-[18px]">
      <div className="font-mono text-[10px] font-bold tracking-[0.18em] text-ink/60">{a.sameK}</div>
      {a.rows.map((x, k) => "onAdd" in x && (
        <button key={k} type="button" onClick={x.onAdd} className="flex items-center gap-3 rounded-[15px] border-[1.5px] border-ink py-[13px] pl-[15px] pr-3 text-left">
          <div className="min-w-0 flex-1">
            <div className="text-pretty text-[13.5px] font-bold leading-[1.4]">{x.sum}</div>
            <div className="mt-1 font-mono text-[9.5px] font-bold tracking-[0.08em] text-ink/60">{x.inL}</div>
          </div>
          <span className="flex h-10 flex-none items-center gap-1.5 rounded-xl bg-ink px-[13px] font-display text-[13px] font-extrabold leading-none text-white"><Icon name="plus" size={14} color="var(--tl-white)" strokeWidth={2.4} />{x.price}</span>
        </button>
      ))}
      <button type="button" onClick={a.onCustom} className="mt-1 flex items-center gap-3 rounded-[15px] border border-ink/[.12] px-[15px] py-[13px] text-left">
        <span className="grid size-[38px] flex-none place-items-center rounded-xl bg-action/[.08]"><Icon name="edit" size={17} color="var(--tl-action)" /></span>
        <div className="min-w-0 flex-1">
          <div className="text-[13.5px] font-bold leading-[1.3]">{mn.lbl.customT}</div>
          <div className="mt-[3px] text-[12px] font-medium leading-[1.45] text-ink/60">{mn.lbl.customS}</div>
        </div>
        <Icon name="chevronRight" size={16} color="rgba(11,14,18,.35)" />
      </button>
      <button type="button" onClick={mn.toggleNoAsk} className="mt-2 flex items-center gap-2.5 text-left">
        <span className="grid size-5 flex-none place-items-center rounded-md" style={{ background: mn.noAsk ? "var(--tl-ink)" : "var(--tl-white)", border: mn.noAsk ? "1.5px solid var(--tl-ink)" : "1.5px solid rgba(11,14,18,.25)" }}>
          {mn.noAsk && <Icon name="check" size={12} color="var(--tl-white)" strokeWidth={2.8} />}
        </span>
        <span className="text-[12.5px] font-semibold leading-[1.4] text-ink/70">{mn.lbl.noAsk}</span>
      </button>
    </div>
  ) : (
    <>
      <div className="hs overflow-y-auto px-5 pb-2 pt-3.5">
        {a.rows.map((x, k) => "onMinus" in x && (
          <div key={k} className={`flex items-center gap-3 py-[13px] ${k ? "border-t border-ink/[.07]" : ""}`}>
            <div className="min-w-0 flex-1">
              <div className="text-pretty text-[13.5px] font-bold leading-[1.4]">{x.sum}</div>
              <div className="mt-1 font-mono text-[11.5px] font-bold">{x.price}</div>
            </div>
            <div className="flex-none"><QtyStepper decLabel={mn.E2("Uno menos", "One less")} incLabel={mn.E2("Uno más", "One more")} size="sm" value={x.q} onDec={x.onMinus} onInc={x.onPlus} /></div>
          </div>
        ))}
      </div>
      <div className="flex px-5 pb-[22px] pt-2.5"><Button variant="secondary" block onClick={mn.closeAsk}>{mn.lbl.done}</Button></div>
    </>
  );
  const etiqueta = a.kind === "again" ? "Menú · otra igual o con cambios" : "Menú · cuál quitas";
  if (a.desk) return (
    <div data-screen-label={`${etiqueta} · desktop`} onClick={mn.closeAsk} className="fixed inset-0 z-[60] hidden bg-ink/45 lg:block">
      <div role="dialog" aria-modal="true" aria-label={a.kind === "again" ? mn.E2("¿Otra igual o con cambios?", "Same again or with changes?") : mn.E2("¿Cuál quitas?", "Which one do you remove?")} onClick={stop} className="absolute left-1/2 top-[80px] flex max-h-[80vh] w-[460px] -translate-x-1/2 flex-col overflow-hidden rounded-[22px] bg-white">{cab}{otra}</div>
    </div>
  );
  return (
    <div data-screen-label={etiqueta} className="fixed inset-0 z-[60] lg:hidden">
      <div onClick={mn.closeAsk} className="absolute inset-0 bg-ink/50" />
      <div role="dialog" aria-modal="true" aria-label={a.kind === "again" ? mn.E2("¿Otra igual o con cambios?", "Same again or with changes?") : mn.E2("¿Cuál quitas?", "Which one do you remove?")} className="absolute inset-x-0 bottom-0 flex max-h-[88%] flex-col overflow-hidden rounded-t-[26px] bg-white">
        <div className="grid place-items-center pt-2.5"><span className="h-[5px] w-10 rounded-[9px] bg-ink/15" /></div>
        {cab}{otra}
      </div>
    </div>
  );
}

/* Menú · tu pedido (hoja móvil). */
function Carrito({ mn, nombre }: { mn: Mn; nombre: string }) {
  if (!mn.cartOpen) return null;
  return (
    <div data-screen-label="Menú · tu pedido" className="fixed inset-0 z-[60] lg:hidden">
      <div onClick={mn.closeCart} className="absolute inset-0 bg-ink/50" />
      <div role="dialog" aria-modal="true" aria-label={mn.lbl.order} className="absolute inset-x-0 bottom-0 top-24 flex flex-col overflow-hidden rounded-t-[26px] bg-paper">
        <div className="flex flex-none items-center gap-3 border-b border-line pb-[13px] pl-5 pr-4 pt-[17px]">
          <div className="min-w-0 flex-1">
            <div className="font-display text-[18px] font-extrabold leading-none tracking-[-0.03em]">{mn.lbl.order}</div>
            <div className="mt-[5px] font-mono text-[9.5px] font-semibold tracking-[0.06em] text-ink/60">{nombre} · {mn.countCaps}</div>
          </div>
          <button type="button" aria-label={mn.lbl.close} onClick={mn.closeCart} className="grid size-11 flex-none place-items-center rounded-xl bg-ink/5"><Icon name="close" size={15} strokeWidth={2.4} /></button>
        </div>
        <div className="hs flex flex-1 flex-col gap-2.5 overflow-y-auto px-4 pb-[18px] pt-3.5">
          {mn.canOrd && <Modo mn={mn} card />}
          {mn.empty && <div className="px-4 py-10 text-center"><div className="text-[14px] font-bold">{mn.lbl.empty}</div><div className="mt-1.5 text-[12.5px] font-medium text-ink/60">{mn.lbl.emptySub}</div></div>}
          {mn.has && (
            <>
              <div className="rounded-[17px] border border-line bg-white px-3.5">
                {mn.lines.map((l, k) => <div key={l.i} className="grid"><CartLine name={l.name} summary={l.sum} price={l.price} qty={l.q} image={l.img} first={k === 0} editLabel={mn.lbl.edit} onEdit={() => l.onEdit(false)} onDec={l.onDec} onInc={l.onInc} /></div>)}
              </div>
              <EnvioGratis e={mn.ENT} />
              <Totales mn={mn} />
              <div className="flex items-start gap-[9px] px-1 py-0.5 text-[12px] font-medium leading-[1.5] text-ink/60">
                <span className="grid flex-none pt-px"><Icon name="info" size={15} color="rgba(11,14,18,.6)" /></span><span className="text-pretty">{mn.lbl.payNote}</span>
              </div>
            </>
          )}
        </div>
        <div className="flex flex-none border-t border-line bg-white px-4 pb-[22px] pt-3"><Button block disabled={mn.empty} onClick={mn.onPay}>{mn.cta}</Button></div>
      </div>
    </div>
  );
}

/* Todo lo que flota sobre la ficha: barra del pedido (móvil), aviso, hoja del plato, preguntas y carrito. */
export function MenuCapas({ mn, nombre }: { mn: Mn; nombre: string }) {
  const t = mn.toast;
  return (
    <>
      {mn.has && !mn.cartOpen && !mn.sh && (
        <div data-screen-label="Ficha · barra del pedido" className="fixed inset-x-3.5 bottom-[22px] z-30 grid grid-cols-[minmax(0,1fr)] lg:hidden">{/* 23 nov · minmax(0,1fr): con un texto largo («ABRE A LAS 11:00 AM · PROGRAMA TU PEDIDO») la banda medía lo que su texto y se salía por la derecha (el total quedaba cortado). */}
          <OrderBar label={mn.countL} sub={mn.etaCaps} total={mn.total} onClick={mn.openCart} />
        </div>
      )}
      {t && (
        <div role="status" className="fixed inset-x-4 top-[58px] z-[70] flex items-center gap-[9px] rounded-[13px] bg-ink px-3.5 py-[11px] text-[12.5px] font-bold text-white lg:left-auto lg:right-[30px] lg:top-[90px] lg:w-[372px]">
          <Icon name="check" size={15} color="var(--tl-signal)" strokeWidth={2.4} />
          <span className="min-w-0 flex-1 truncate">{t.msg}</span>
          {t.undo && <button type="button" onClick={mn.onUndo} className="flex-none text-[12.5px] font-extrabold text-signal">{mn.lbl.undo}</button>}
        </div>
      )}
      <Plato mn={mn} />
      <Pregunta mn={mn} />
      <Carrito mn={mn} nombre={nombre} />
    </>
  );
}
