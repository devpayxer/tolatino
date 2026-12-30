"use client";
/* F-3 (plan docs/diseno/plan/fogon-f3.md; dibujos aprobados) · El Fogón en el panel del negocio de Comida: la entrada en «Lo que vendes», la lista, «Qué cocinar» y «Quién recoge». Prender uno va en
   FogonNuevo.tsx. Todo con los bloques del panel; lo que se puede hacer lo decide el servidor (lib/fogon-panel*.ts y acciones-fogon.ts).
   Comparado (BU): DoorDash y Toast (lista de preparación por producto y hora) y Square Online (venta anticipada con cupo y entrega por fecha). */
import { createPortal } from "react-dom";
import { useEffect, useState, type ComponentType, type ReactNode } from "react";
import * as UI from "@tolatino/ui";
import { fotoFondo, PanelBloques, type PanelBloqueT as Bloque, type PanelFila as Fila } from "@tolatino/ui";
import { conRed, esFallo } from "@/lib/con-red";
import { enteroDe, leerEntero, usd } from "@/lib/dinero-comun";
import { diaLargo, diaTexto, horaPared } from "@/lib/encargos-comun";
import type { CambiarF, CancelarF, CocinarF, FogonPanel, ManoF, PlatoFogon, RecogeF, VentaPanel } from "@/lib/fogon-panel-lee";
import type { AvisarF } from "@/lib/fogon-avisar";
import type { VentaIn } from "@/lib/fogon-panel";
import { compartir as compartirNativo } from "@/lib/nativo/compartir";
import { fogonHechas } from "./acciones-fogon";
import { pedidoPaso } from "./acciones-pedidos";
import { prenderBloques } from "./FogonNuevo";
import { avisarBloques, cambiarBloques, cancelarBloques, despuesBloques, HojaFogon, manoBloques } from "./FogonVenta";
import type { Ctx, Editor } from "./Panel";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { Button, QtyStepper, Tag } = UI as unknown as Record<"Button" | "QtyStepper" | "Tag", ComponentType<any>>;

export type FogData = {
  vista: "entrada" | "lista" | "nuevo" | "cocinar" | "recoge" | "cancelar" | "avisar" | "mano" | "cambiar";
  panel: FogonPanel;
  venta: string | null; de: string | null;
  platos?: PlatoFogon[]; guardada?: { id: string; estado: string; v: VentaIn } | null;
  cocinar?: CocinarF | null; recoge?: RecogeF | null;
  cancelar?: CancelarF | null; avisar?: AvisarF | null; mano?: ManoF | null; cambiar?: CambiarF | null;
};
type Sec = { blocks: (Bloque | null)[]; ed: Editor | null };
export type Lista = (Bloque | null | false)[];

const limpia = (B: Lista) => B.filter(Boolean) as Bloque[];
/* El título arriba y, en computadora, dos columnas; en el teléfono, una debajo de la otra. */
export function dos(c: Ctx, arriba: Lista, izq: Lista, der: Lista, ancho = "minmax(0,1.15fr) minmax(0,1fr)"): Bloque[] {
  if (!c.desk || !limpia(izq).length || !limpia(der).length) return limpia([...arriba, ...izq, ...der]);
  return limpia([...arriba, { type: "pieza", el: (
    <div style={{ display: "grid", gridTemplateColumns: ancho, gap: 24, alignItems: "start" }}>
      {[izq, der].map((B, i) => <div key={i} style={{ display: "flex", flexDirection: "column", gap: 12, minWidth: 0 }}><PanelBloques bloques={limpia(B)} h1={24} /></div>)}
    </div>) }]);
}
export const grupo = (k: string): Bloque => ({ type: "group", k, first: true });
export const mayus = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
export const enZona = (iso: string | Date, tz: string): { d: string; h: string } => {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date(iso)).map((x) => [x.type, x.value]));
  return { d: `${p.year}-${p.month}-${p.day}`, h: `${p.hour}:${p.minute}` };
};
const enDia = (c: Ctx, ymd: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(c.es ? "es-US" : "en-US", { timeZone: "UTC", ...o }).format(new Date(`${ymd}T12:00:00Z`)).replace(/\.(?=[\s,]|$)/g, "");
export const diaNum = (ymd: string) => String(Number(ymd.slice(8)));
export const mesCorto = (c: Ctx, ymd: string) => enDia(c, ymd, { month: "short" }).toUpperCase();
/* «Sáb 2» · «Sat 2». */
export const diaChip = (c: Ctx, ymd: string) => `${mayus(enDia(c, ymd, { weekday: "short" }))} ${diaNum(ymd)}`;
/* «viernes 1, 6:00 PM» · «Friday 1, 6:00 PM» (y con la semana corta: «vie 1, 6:00 PM»). */
export const momento = (c: Ctx, m: { d: string; h: string }, corto = false) => `${enDia(c, m.d, { weekday: corto ? "short" : "long" })} ${diaNum(m.d)}, ${horaPared(m.h)}`;
export const juntos = (c: Ctx, L: string[]) => (L.length < 2 ? L.join("") : `${L.slice(0, -1).join(", ")} ${c.E2("y", "and")} ${L[L.length - 1]}`);
const nombre = (c: Ctx, b: { es: string; en: string }) => (c.es ? b.es : b.en || b.es);
/* «Sáb 2 de enero» · «Sat, January 2». */
const diaCabeza = (c: Ctx, ymd: string) => (c.es ? `${mayus(enDia(c, ymd, { weekday: "short" }))} ${enDia(c, ymd, { day: "numeric", month: "long" })}` : enDia(c, ymd, { weekday: "short", month: "long", day: "numeric" }));

/* Una fila con su acción a la derecha: la tarjeta y los textos de «rows» del panel. */
export const Linea = ({ t, s, m, pct, dim, der, onClick }: { t: string; s?: string; m?: string; pct?: number; dim?: boolean; der: ReactNode; onClick?: () => void }) => (
  <div role="listitem" style={{ minWidth: 0, padding: "10px 12px", borderRadius: 14, background: "var(--tl-white)", border: "1px solid rgba(11,14,18,.08)", display: "flex", alignItems: "center", gap: 12 }}>
    <span {...(onClick ? { role: "button", tabIndex: 0, onClick, onKeyDown: (e: React.KeyboardEvent) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onClick(); } } } : {})} style={{ flex: 1, minWidth: 0, minHeight: onClick ? 44 : undefined, cursor: onClick ? "pointer" : "default" }}>
      <span style={{ display: "block", font: "700 14px/1.3 Manrope,sans-serif", color: dim ? "rgba(11,14,18,.6)" : "var(--tl-ink)" }}>{t}</span>
      {s ? <span style={{ display: "block", marginTop: 3, font: "500 12.5px/1.4 Manrope,sans-serif", color: "rgba(11,14,18,.6)" }}>{s}</span> : null}
      {m ? <span style={{ display: "block", marginTop: 4, font: "600 9.5px 'JetBrains Mono',ui-monospace,monospace", letterSpacing: ".06em", color: "rgba(11,14,18,.6)" }}>{m}</span> : null}
      {pct != null ? <span style={{ display: "block", marginTop: 7, height: 5, borderRadius: 99, background: "rgba(11,14,18,.07)", overflow: "hidden" }}><span style={{ display: "block", height: "100%", width: `${pct}%`, borderRadius: 99, background: "var(--tl-ink)" }} /></span> : null}
    </span>
    <span style={{ flex: "none" }}>{der}</span>
  </div>);
export const lineas = (cols: number, L: ReactNode[]): Bloque => ({ type: "pieza", el: <div role="list" style={{ display: "grid", gridTemplateColumns: `repeat(${cols},minmax(0,1fr))`, gap: 8 }}>{L}</div> });

const ruta = (c: Ctx, x: string) => `/panel/${c.d.id}/fogon${x}`;
/* Cancelar devuelve dinero ya cobrado: además de «Hoy y pedidos», pide «Cobros» (el servidor lo vuelve a mirar). */
export const puedeCancelar = (c: Ctx) => !c.d.soloVer && (c.d.kind === "owner" || c.d.partes.includes("all") || c.d.partes.includes("pay"));
/* Empezar o seguir el formulario: cada vez que se entra, uno nuevo (lo escrito antes no se cuela). */
export const abrirPrender = (c: Ctx, q = "") => { c.setUi((u) => ({ fgN: Number(u.fgN ?? 0) + 1, fgPaso: 1, fgEd: null, fgQ: null, fgMas: null })); c.nav(ruta(c, `/nuevo${q}`)); };

/* Lo que vendes · la entrada. null: la ciudad no lo tiene y nunca se prendió uno. */
export function filaFogon(c: Ctx): Bloque | null {
  const { E2 } = c, p = c.fog?.panel;
  if (!p || (!p.ciudad && !p.ventas.length)) return null;
  const n = p.ventas.filter(prendida).length;
  return { type: "rows", items: [{ icon: "bolt", t: "Fogón", s: n ? E2(`${n} ${n === 1 ? "prendido" : "prendidos"}`, `${n} live`) : E2("Vende por adelantado y cocina solo lo que te pidieron.", "Sell ahead and cook only what was ordered."),
    tag: n ? E2("PRENDIDO", "LIVE") : null, tone: "signal", chev: true, onClick: () => c.nav(ruta(c, "")) }] };
}

/* Hoy · los pedidos ya pagados de un Fogón para otros días. null: no hay ninguno. */
export function filaFogonHoy(c: Ctx): Bloque | null {
  const { E2 } = c, n = c.ped?.hoy?.nFogFuturos ?? 0;
  return n ? { type: "rows", k: "FOGÓN", items: [{ icon: "bolt", t: E2("Pedidos de tu Fogón", "Your Fogón orders"), s: E2(`${n} ${n === 1 ? "pagado" : "pagados"} para otros días`, `${n} paid for later days`), chev: true, onClick: () => c.nav(ruta(c, "")) }] } : null;
}

/* La cerró antes de tiempo: hasta que llegue su cierre se puede volver a abrir. */
const reabre = (v: VentaPanel) => v.estado === "cerrada" && !!v.cierra && new Date(v.cierra).getTime() > Date.now();
const prendida = (v: VentaPanel) => v.estado === "abierta" || (v.estado === "cerrada" && v.porEntregar > 0);
export const compartirVenta = (c: Ctx, v: { enlace: string; titulo: { es: string; en: string } }) => {
  const u = `${location.origin}/venta/${v.enlace}`;
  void compartirNativo({ titulo: nombre(c, v.titulo), url: u }).then((r) => { if (r === "copiado") c.toast(`${u.replace(/^https?:\/\//, "")}${c.E2(" · link copiado", " · link copied")}`); });
};

function listaBloques(c: Ctx, f: FogData): Bloque[] {
  const { E2 } = c, P = f.panel, V = P.ventas, ver = !!c.d.soloVer;
  const motivo = P.pausado ? E2(`To’Latino lo pausó en tu negocio. Motivo: ${P.pausado}`, `To’Latino paused this for your business. Reason: ${P.pausado}`)
    : P.falta ? nombre(c, P.falta) : !P.ciudad ? E2("No está disponible en tu ciudad ahora.", "It is not available in your city right now.") : null;
  // El arreglo se ofrece a quien puede hacerlo.
  const ir = !P.pausado && P.falta && P.arreglar && (c.d.kind === "owner" || c.d.partes.includes("all") || c.d.partes.includes(P.arreglar.parte)) ? P.arreglar : null;
  const puede = !ver && !motivo;
  const prender = { l: E2("Prender un Fogón", "Start a Fogón"), icon: "plus", onClick: () => abrirPrender(c) };
  const vivas = V.filter((v) => prendida(v) || reabre(v)), prog = V.filter((v) => v.estado === "programada"), borr = V.filter((v) => v.estado === "borrador"), ant = V.filter((v) => v.estado === "cancelada" || (v.estado === "cerrada" && !v.porEntregar && !reabre(v)));
  const vendidas = (v: VentaPanel) => E2(`${v.van} vendidas de ${v.hay}`, `${v.van} of ${v.hay} sold`);
  const dias = (v: VentaPanel) => juntos(c, v.dias.map((d) => `${enDia(c, d, { weekday: "short" })} ${diaNum(d)}`));
  const arriba: Lista = [{ type: "head", eye: E2("LO QUE VENDES", "WHAT YOU SELL"), t: "Fogón", s: c.desk ? E2("Vende por adelantado y cocina solo lo que te pidieron.", "Sell ahead and cook only what was ordered.") : undefined, act: puede ? prender : undefined },
    !ver && motivo ? { type: "note", tone: "warn", icon: "warning", t: motivo, ...(ir ? { cta: E2(ir.l.es, ir.l.en), onCta: () => c.nav(`/panel/${c.d.id}${ir.a}`) } : {}) } : null,
    !ver && motivo ? { type: "acts", items: [{ ...prender, v: "primary", off: true }] } : null];
  if (!V.length) return limpia([...arriba, { type: "empty", icon: "calendar", t: E2("Sin Fogones todavía", "No Fogones yet"), s: E2("Vende por adelantado y cocina solo lo que te pidieron.", "Sell ahead and cook only what was ordered."), ...(puede ? { cta: prender.l, onCta: prender.onClick } : {}) }]);
  const cambiar = (v: VentaPanel) => ({ l: E2("Cambiar la venta", "Edit the sale"), v: "secondary", icon: "edit", onClick: () => c.nav(ruta(c, `/${v.id}/cambiar`)) });
  const izq: Lista = vivas.flatMap((v): Lista => {
    const abierta = v.estado === "abierta", pct = v.hay ? Math.round((v.van / v.hay) * 100) : 0;
    return [{ type: "evhd", eye: abierta || v.porEntregar ? E2("PRENDIDO AHORA", "LIVE NOW") : E2("CERRADO ANTES DE TIEMPO", "CLOSED EARLY"), tag: abierta ? E2("PRENDIDO", "LIVE") : v.porEntregar ? E2("POR ENTREGAR", "TO HAND OVER") : E2("CERRADO", "CLOSED"), tone: abierta ? "signal" : v.porEntregar ? "action" : "neutral", img: v.foto ? fotoFondo(v.foto, 360) : undefined, t: nombre(c, v.titulo),
      when: abierta && v.cierra ? E2(`Pedidos hasta el ${momento(c, enZona(v.cierra, v.tz))}`, `Orders until ${momento(c, enZona(v.cierra, v.tz))}`) : E2("Ya no recibe pedidos", "No longer taking orders"),
      where: E2(`Entrega ${dias(v)}`, `Handed over ${dias(v)}`), progT: vendidas(v), progR: `${pct}%`, pct: `${pct}%`, barC: "var(--tl-ink)",
      stats: [{ k: E2("VENTAS", "SALES"), v: usd(v.ventas) }, { k: E2("PEDIDOS", "ORDERS"), v: String(v.pedidos) }, { k: E2("QUEDAN", "LEFT"), v: String(v.quedan) }],
      tools: [{ l: E2("Qué cocinar", "Prep list"), icon: "restaurant", onClick: () => c.nav(ruta(c, `/${v.id}/cocinar`)) }, { l: E2("Quién recoge", "Pickups"), icon: "bag", onClick: () => c.nav(ruta(c, `/${v.id}/recoge`)) },
        ...(abierta ? [{ l: E2("Compartir", "Share"), icon: "share", onClick: () => compartirVenta(c, v) }] : []),
        ...(ver ? [] : [...(abierta ? [{ l: E2("Pedido a mano", "Manual order"), icon: "plus", onClick: () => c.nav(ruta(c, `/${v.id}/mano`)) }] : []), ...(v.pedidos ? [{ l: E2("Avisar", "Message"), icon: "bell", onClick: () => c.nav(ruta(c, `/${v.id}/avisar`)) }] : []),
          ...(puedeCancelar(c) ? [{ l: E2("Cancelar", "Cancel"), icon: "close", onClick: () => c.nav(ruta(c, `/${v.id}/cancelar`)) }] : [])])] },
      !ver && (abierta || reabre(v)) && { type: "acts", items: [cambiar(v)] }];
  });
  const foto = (v: VentaPanel) => (v.foto ? { img: fotoFondo(v.foto, 360), imgW: "64px" } : { icon: "restaurant" });
  const der: Lista = [
    ...(prog.length ? [grupo(E2("PROGRAMADO", "SCHEDULED")), ...prog.flatMap((v): Bloque[] => { const a = enZona(v.abre!, v.tz);
      return [{ type: "evrow", items: [{ key: v.id, img: v.foto ? fotoFondo(v.foto, 360) : undefined, bm: mesCorto(c, a.d), bd: diaNum(a.d), m: E2(`ABRE EL ${enDia(c, a.d, { weekday: "long" }).toUpperCase()}`, `OPENS ${enDia(c, a.d, { weekday: "long" }).toUpperCase()}`), t: nombre(c, v.titulo),
        s: mayus(momento(c, a)), l: E2(`${v.hay} A LA VENTA`, `${v.hay} FOR SALE`), r: v.desde != null ? usd(v.desde) : "", onClick: () => compartirVenta(c, v) }] },
        ...(ver ? [] : [{ type: "acts", items: [{ l: E2("Compartir", "Share"), v: "secondary", icon: "share", onClick: () => compartirVenta(c, v) }, cambiar(v), ...(puedeCancelar(c) ? [{ l: E2("Cancelar", "Cancel"), v: "secondary", icon: "close", onClick: () => c.nav(ruta(c, `/${v.id}/cancelar`)) }] : [])] } as Bloque])]; })] : []),
    ...(borr.length ? [grupo(E2("SIN TERMINAR", "NOT FINISHED")), { type: "rows", items: borr.map((v): Fila => ({ key: v.id, ...foto(v), t: nombre(c, v.titulo), s: ver ? E2("Borrador", "Draft") : E2("Toca para seguir", "Tap to continue"), chev: !ver, ...(ver ? {} : { onClick: () => abrirPrender(c, `?venta=${v.id}`) }) })) } as Bloque] : []),
    ...(ant.length ? [grupo(E2("ANTERIORES", "PAST")), { type: "rows", items: ant.map((v): Fila => ({ key: v.id, ...foto(v), t: nombre(c, v.titulo),
      s: v.estado === "cancelada" ? E2("Cancelada", "Cancelled") : `${v.dias.length ? `${diaTexto(v.dias[v.dias.length - 1]!)[c.es ? "es" : "en"].replace(/^[^,]+, /, "")} · ` : ""}${vendidas(v)}`, chev: false,
      ...(puede ? { acts: [{ l: E2("Hacer otro igual", "Run it again"), v: "secondary", icon: "plus", onClick: () => abrirPrender(c, `?de=${v.id}`) }] } : {}) })) } as Bloque] : []),
  ];
  return dos(c, arriba, izq, der);
}

/* ── Qué cocinar ── «Hechas» suma sobre lo que haya en el servidor: los toques van en fila y se pinta lo que contesta. */
const COLAS = new Map<string, Promise<unknown>>();
type Puesta = { v: number; base: number };
function sumar(c: Ctx, dia: string, producto: string, base: number, mas: number) {
  if (!mas) return;
  const k = `fgH:${dia}:${producto}`, cola = `${c.d.id}:${k}`;
  COLAS.set(cola, (COLAS.get(cola) ?? Promise.resolve()).then(async () => {
    const r = await conRed(() => fogonHechas(c.d.id, producto, dia, mas)).catch(() => null);
    if (!r || esFallo(r) || !r.ok) { c.toast(r ? nombre(c, "msg" in r ? r.msg : r.mensaje) : c.E2("No se pudo guardar.", "Could not save.")); return; }
    c.setUi({ [k]: { v: r.hechas!, base } satisfies Puesta });
  }));
}
function cocinarBloques(c: Ctx, f: FogData): Bloque[] {
  const { E2 } = c, C = f.cocinar, atras = () => c.nav(ruta(c, ""));
  const vacio: Bloque = { type: "empty", icon: "restaurant", t: E2("Sin pedidos para ese día", "No orders for that day"), s: E2("Cuando te pidan, sale aquí lo que hay que cocinar.", "When orders come in, what to cook shows here.") };
  if (!C) return [{ type: "head", onBack: atras, eye: E2("QUÉ COCINAR", "PREP LIST"), t: E2("Sin pedidos", "No orders") }, vacio];
  const dia = C.dias.find((d) => d.id === C.dia)!;
  const hechas = (p: CocinarF["productos"][number]) => { const x = c.ui[`fgH:${C.dia}:${p.id}`] as Puesta | undefined; return Math.min(p.pedidas, x && x.base === p.hechas ? x.v : p.hechas); };
  const total = C.productos.reduce((n, p) => n + p.pedidas, 0), van = C.productos.reduce((n, p) => n + hechas(p), 0), porHora = c.ui.fgVista === "hora";
  const out: Lista = [{ type: "head", onBack: atras, eye: E2("QUÉ COCINAR", "PREP LIST"), t: diaCabeza(c, dia.fecha), s: total ? E2(`${total} en total: ${van} ${van === 1 ? "hecha" : "hechas"}, ${total - van === 1 ? "falta" : "faltan"} ${total - van}.`, `${total} in total: ${van} made, ${total - van} to go.`) : undefined,
    act: total ? { l: E2("Imprimir", "Print"), v: "secondary", onClick: () => window.print() } : undefined },
    C.dias.length > 1 ? { type: "tabs", items: C.dias.map((d) => ({ l: diaChip(c, d.fecha), n: String(d.n), on: d.id === C.dia, onClick: () => { c.setUi({ fgHE: null }); c.nav(ruta(c, `/${C.venta.id}/cocinar?dia=${d.id}`)); } })) } : null];
  if (!C.productos.length) return limpia([...out, vacio]);
  out.push({ type: "group", k: porHora ? E2("POR HORA", "BY HOUR") : E2("HECHAS", "MADE"), first: true, link: porHora ? E2("Ver por producto", "See by item") : E2("Ver por hora", "See by hour"), onLink: () => c.setUi({ fgVista: porHora ? null : "hora", fgHE: null }) });
  if (porHora) {
    for (const h of [...new Set(C.porHora.map((x) => x.hora))]) out.push({ type: "rows", k: horaPared(h), cols: c.desk ? "repeat(2,minmax(0,1fr))" : undefined,
      items: C.porHora.filter((x) => x.hora === h).map((x, i): Fila => ({ key: `${h}:${i}`, t: `${x.q} ${nombre(c, x.n)}`, compact: true, chev: false })) });
  } else {
    const fila = (p: CocinarF["productos"][number]) => { const n = hechas(p); return <Linea key={p.id} t={nombre(c, p.n)} s={E2(`${n} de ${p.pedidas}`, `${n} of ${p.pedidas}`)} pct={p.pedidas ? Math.round((n / p.pedidas) * 100) : 0}
      onClick={c.d.soloVer ? undefined : () => c.setUi({ fgHE: c.ui.fgHE === p.id ? null : p.id, fgHV: String(n) })}
      der={c.d.soloVer ? null : <QtyStepper value={n} size="sm" lang={c.es ? "ES" : "EN"} onDec={() => sumar(c, C.dia, p.id, p.hechas, -1)} onInc={() => sumar(c, C.dia, p.id, p.hechas, 1)} />} />; };
    const ed = C.productos.findIndex((p) => p.id === c.ui.fgHE), cols = c.desk ? 2 : 1;
    if (ed < 0 || c.d.soloVer) out.push(lineas(cols, C.productos.map(fila)));
    else {
      const p = C.productos[ed]!, val = String(c.ui.fgHV ?? "");
      out.push(lineas(cols, C.productos.slice(0, ed + 1).map(fila)));
      out.push({ type: "field", k: `${E2("HECHAS", "MADE")} · ${nombre(c, p.n).toUpperCase()}`, val, im: "numeric", max: 6, onChange: (v) => { if (!v.trim() || leerEntero(v, { cero: true }).ok) c.setUi({ fgHV: v.trim() }); } });
      out.push({ type: "acts", items: [{ l: E2("Guardar", "Save"), v: "primary", icon: "check", off: !val, onClick: () => { const n = enteroDe(val, 0); if (n > p.pedidas) return c.toast(E2(`Te pidieron ${p.pedidas}: escribe esa cantidad o menos.`, `${p.pedidas} were ordered: enter that or less.`)); sumar(c, C.dia, p.id, p.hechas, n - hechas(p)); c.setUi({ fgHE: null }); } }] });
      if (ed + 1 < C.productos.length) out.push(lineas(cols, C.productos.slice(ed + 1).map(fila)));
    }
  }
  if (C.notas.length) out.push({ type: "rows", k: E2("NOTAS DE LOS CLIENTES", "CUSTOMER NOTES"), cols: c.desk ? "repeat(2,minmax(0,1fr))" : undefined,
    items: C.notas.map((x): Fila => ({ key: x.id, icon: "edit", t: x.nota, s: [x.q ? `${x.q} ${nombre(c, x.n)}` : "", x.quien].filter(Boolean).join(" · "), compact: true, chev: false })) });
  out.push({ type: "pieza", el: <Hoja c={c} C={C} dia={dia.fecha} hechas={hechas} /> });
  return limpia(out);
}
/* La hoja que sale al imprimir: sin menús ni botones. Cuelga de <body> y solo se ve en el papel. */
function Hoja({ c, C, dia, hechas }: { c: Ctx; C: CocinarF; dia: string; hechas: (p: CocinarF["productos"][number]) => number }) {
  const [montada, setMontada] = useState(false);
  useEffect(() => setMontada(true), []); // el papel cuelga de <body>: solo ya en el teléfono o la computadora, nunca al pintar en el servidor
  if (!montada) return null;
  const { E2 } = c, td = { borderBottom: "1px solid rgba(11,14,18,.2)", padding: "6px 12px 6px 0", textAlign: "left" as const };
  return createPortal(<div data-hoja-fogon="" style={{ background: "var(--tl-white)", color: "var(--tl-ink)", padding: 24, font: "500 13px/1.5 Manrope,sans-serif" }}>
    <style>{"[data-hoja-fogon]{display:none}@media print{body>*:not([data-hoja-fogon]){display:none!important}[data-hoja-fogon]{display:block}}"}</style>
    <h1 style={{ font: "800 20px Sora,sans-serif" }}>{nombre(c, C.venta.titulo)} · {diaLargo(dia)[c.es ? "es" : "en"]}</h1>
    <table style={{ width: "100%", borderCollapse: "collapse", marginTop: 12 }}><thead><tr><th style={td}>{E2("Producto", "Item")}</th><th style={td}>{E2("Pedidas", "Ordered")}</th><th style={td}>{E2("Hechas", "Made")}</th></tr></thead>
      <tbody>{C.productos.map((p) => <tr key={p.id}><td style={td}>{nombre(c, p.n)}</td><td style={td}>{p.pedidas}</td><td style={td}>{hechas(p)}</td></tr>)}</tbody></table>
    <table style={{ width: "100%", borderCollapse: "collapse", marginTop: 18 }}><tbody>{C.porHora.map((x, i) => <tr key={i}><td style={td}>{horaPared(x.hora)}</td><td style={td}>{x.q}</td><td style={td}>{nombre(c, x.n)}</td></tr>)}</tbody></table>
    {C.notas.map((x) => <p key={x.id} style={{ marginTop: 8 }}>{x.nota} · {[x.q ? `${x.q} ${nombre(c, x.n)}` : "", x.quien].filter(Boolean).join(" · ")}</p>)}
  </div>, document.body);
}

/* ── Quién recoge ── «Entregado» pide el código de 4 cifras o, desde su hora, la identificación (el cuadro de los Apartados pagados). */
function codigoBloques(c: Ctx, p: RecogeF["horas"][number]["pedidos"][number], hora: string): Bloque[] {
  const { E2 } = c, n = p.numero, key = `fgK:${n}`, val = (c.ui[key] as string | undefined) ?? "", err = c.ui[`fgX:${n}`] as { codigo: "pide" | "agotado"; es: string; en: string } | undefined, agotado = err?.codigo === "agotado" || (!err && p.quedan === 0);
  const cerrar = () => c.setUi({ fgE: null, [key]: "", [`fgI:${n}`]: undefined, [`fgX:${n}`]: undefined });
  const entregar = (a: { codigo?: string; identificacion?: boolean }) => c.run(async () => {
    const r = await pedidoPaso(c.d.id, n, "entregado", false, null, a);
    if (!r.ok && r.codigo) c.setUi({ [`fgX:${n}`]: { codigo: r.codigo, ...r.mensaje }, [key]: "" });
    return r;
  }, E2("Listo: entregado.", "Done: handed over."), cerrar);
  const out: Bloque[] = [];
  if (err) out.push({ type: "note", tone: "warn", icon: "warning", t: c.es ? err.es : err.en });
  if (!agotado) {
    out.push({ type: "field", k: E2("CÓDIGO DE RECOGIDA (4 CIFRAS)", "PICKUP CODE (4 DIGITS)"), val, ph: "0000", im: "numeric", max: 4, onChange: (v) => c.setUi({ [key]: v.replace(/\D/g, "").slice(0, 4) }), help: err ? E2("Pídeselo: lo ve en su pedido.", "Ask for it: they see it in their order.") /* arriba ya dice cuántos quedan */ : E2(`Pídeselo: lo ve en su pedido. Intentos que quedan: ${p.quedan}.`, `Ask for it: they see it in their order. Tries left: ${p.quedan}.`) });
    out.push({ type: "acts", items: [{ l: E2("Entregar", "Hand over"), v: "primary", icon: "check", off: c.pending || val.length !== 4, onClick: () => entregar({ codigo: val }) }] });
  } else out.push({ type: "note", tone: "warn", icon: "warning", t: E2("El código ya no sirve. Entrégalo solo con su identificación.", "The code no longer works. Hand it over only with their ID.") });
  if (!p.puedeId) out.push({ type: "note", tone: "info", icon: "clock", t: E2(`Sin el código, con su identificación desde las ${horaPared(hora)}`, `Without the code, with their ID from ${horaPared(hora)}`) });
  else if (c.ui[`fgI:${n}`]) out.push({ type: "note", tone: "warn", icon: "shield", t: E2(`Queda entregado a nombre de ${p.quien}. ¿La persona está aquí y su identificación dice ese nombre?`, `It is marked handed over to ${p.quien}. Is the person here, and does the ID show that name?`) },
    { type: "acts", items: [{ l: E2("Sí, entregar", "Yes, hand over"), v: "primary", icon: "check", off: c.pending, onClick: () => entregar({ identificacion: true }) }, { l: E2("Todavía no", "Not yet"), v: "secondary", off: c.pending, onClick: () => c.setUi({ [`fgI:${n}`]: undefined }) }] });
  else out.push({ type: "note", tone: "info", icon: "info", t: E2("¿No tiene el código? Mira su identificación con foto y confirma que es quien pidió. Queda anotado y se le avisa.", "No code? Check their photo ID and make sure they are the person who ordered. It is recorded and they are told.") },
    { type: "acts", items: [{ l: E2("Revisé su identificación", "I checked their ID"), v: "secondary", icon: "check", off: c.pending, onClick: () => c.setUi({ [`fgI:${n}`]: "1" }) }] });
  return out;
}
function recogeBloques(c: Ctx, f: FogData): Bloque[] {
  const { E2 } = c, R = f.recoge, atras = () => c.nav(ruta(c, ""));
  const vacio: Bloque = { type: "empty", icon: "bag", t: E2("Nadie recoge ese día", "No pickups that day"), s: E2("Cuando te pidan para recoger, sale aquí por hora.", "Pickup orders show here by hour.") };
  if (!R) return [{ type: "head", onBack: atras, eye: E2("QUIÉN RECOGE", "PICKUPS"), t: E2("Sin pedidos", "No orders") }, vacio];
  const dia = R.dias.find((d) => d.id === R.dia)!, ped = (n: number) => E2(`${n} ${n === 1 ? "pedido" : "pedidos"}`, `${n} ${n === 1 ? "order" : "orders"}`);
  const sub = [R.recogen ? `${ped(R.recogen)}, ${E2(`${R.unidades} en total`, `${R.unidades} in total`)}.` : "",
    R.reparto.pedidos ? E2(`Con tu repartidor: ${R.reparto.pedidos} ${R.reparto.pedidos === 1 ? "pedido" : "pedidos"}, con ${R.reparto.unidades}.`, `With your driver: ${R.reparto.pedidos} ${R.reparto.pedidos === 1 ? "order" : "orders"}, with ${R.reparto.unidades}.`) : ""].filter(Boolean).join(" ");
  const out: Lista = [{ type: "head", onBack: atras, eye: E2("QUIÉN RECOGE", "PICKUPS"), t: mayus(diaLargo(dia.fecha)[c.es ? "es" : "en"]), s: sub || undefined },
    R.dias.length > 1 ? { type: "tabs", items: R.dias.map((d) => ({ l: diaChip(c, d.fecha), n: String(d.n), on: d.id === R.dia, onClick: () => { c.setUi({ fgE: null }); c.nav(ruta(c, `/${R.venta.id}/recoge?dia=${d.id}`)); } })) } : null];
  if (!R.horas.length) out.push(vacio);
  const cols = c.desk ? 2 : 1;
  let abierto: { p: RecogeF["horas"][number]["pedidos"][number]; hora: string } | null = null;
  for (const h of R.horas) {
    const fila = (p: RecogeF["horas"][number]["pedidos"][number]) => <Linea key={p.numero} t={`${p.quien} · #${p.numero}`} s={p.lineas.map((l) => `${l.q} ${nombre(c, l.n)}`).join(", ")} m={E2(`PAGADO ${usd(p.total)}`, `PAID ${usd(p.total)}`)} dim={p.estado !== "por_entregar"}
      der={p.estado === "entregado" ? <Tag tone="signal">{E2("ENTREGADO", "HANDED OVER")}</Tag> : p.estado === "no_recogido" ? <Tag tone="neutral">{E2("NO RECOGIÓ", "NOT PICKED UP")}</Tag>
        : c.d.soloVer ? null : <Button variant="secondary" size="sm" icon={R.pasado ? "clock" : "check"} onClick={() => c.setUi({ fgE: p.numero })}>{R.pasado ? E2("Qué pasó", "What happened") : E2("Entregado", "Handed over")}</Button>} />;
    out.push(grupo(horaPared(h.hora)), lineas(cols, h.pedidos.map(fila)));
    const p = h.pedidos.find((x) => x.numero === c.ui.fgE && x.estado === "por_entregar");
    if (p && !c.d.soloVer) abierto = { p, hora: h.hora };
  }
  if (abierto) {
    const { p, hora } = abierto, cerrar = () => c.setUi({ fgE: null, [`fgK:${p.numero}`]: "", [`fgI:${p.numero}`]: undefined, [`fgX:${p.numero}`]: undefined });
    out.push({ type: "pieza", el: <HojaFogon key={p.numero} c={c} titulo={R.pasado ? E2("Qué pasó", "What happened") : E2("Entregar", "Hand over")} onCerrar={cerrar} bloques={[
      { type: "head", eye: `${R.pasado ? E2("QUÉ PASÓ", "WHAT HAPPENED") : E2("ENTREGAR", "HAND OVER")} · #${p.numero}`, t: p.quien, s: `${p.lineas.map((l) => `${l.q} ${nombre(c, l.n)}`).join(", ")} · ${horaPared(hora)}` }, ...(R.pasado ? despuesBloques(c, p, cerrar) : codigoBloques(c, p, hora))]} /> });
  }
  return limpia(out);
}

export function fogonBloques(c: Ctx): Sec {
  const f = c.fog!;
  const ver = !!c.d.soloVer;
  const blocks = f.vista === "nuevo" && !ver ? prenderBloques(c, f) : f.vista === "cancelar" && !ver ? cancelarBloques(c, f) : f.vista === "avisar" && !ver ? avisarBloques(c, f) : f.vista === "mano" && !ver ? manoBloques(c, f) : f.vista === "cambiar" && !ver ? cambiarBloques(c, f) : f.vista === "cocinar" ? cocinarBloques(c, f) : f.vista === "recoge" ? recogeBloques(c, f) : listaBloques(c, f);
  return { blocks, ed: null };
}
