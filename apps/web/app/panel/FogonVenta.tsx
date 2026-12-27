"use client";
/* F-3 · Una venta con pedidos dentro (dibujos panel-fogon-cancelar, -avisar, -mano y -codigo): cancelarla, avisar a quienes pidieron, armar un pedido a mano y la hoja donde se entrega con código.
   Lo que se puede hacer lo decide el servidor (acciones-fogon.ts). Comparado (BU): Hotplate (avisar a los clientes de una venta y enlace de pago) y Square (enlace de cobro que vence). */
import { useEffect, useRef, type ComponentType, type ReactNode } from "react";
import { createPortal } from "react-dom";
import * as UI from "@tolatino/ui";
import { fotoFondo, PanelBloques, type PanelBloqueT as Bloque, type PanelFila as Fila } from "@tolatino/ui";
import { usd } from "@/lib/dinero-comun";
import { horaPared } from "@/lib/encargos-comun";
import type { LineaIn } from "@/lib/fogon";
import type { ManoF } from "@/lib/fogon-panel-lee";
import { compartir as compartirNativo } from "@/lib/nativo/compartir";
import { fogonAvisar, fogonCancelar, fogonMano, fogonQuitarEnlace } from "./acciones-fogon";
import { diaChip, dos, enZona, grupo, momento, puedeCancelar, type FogData, type Lista } from "./Fogon";
import type { Ctx } from "./Panel";

const { Icon, TimeSlots } = UI as unknown as Record<"Icon" | "TimeSlots", ComponentType<any>>; // eslint-disable-line @typescript-eslint/no-explicit-any
const bi = (c: Ctx, b: { es: string; en: string }) => (c.es ? b.es : b.en || b.es);
const alaLista = (c: Ctx) => c.nav(`/panel/${c.d.id}/fogon`);
const noEsta = (c: Ctx, t: string): Bloque[] => [{ type: "head", onBack: () => alaLista(c), eye: "FOGÓN", t }, { type: "empty", icon: "calendar", t: c.E2("Esa venta ya no permite esto", "That sale no longer allows this"), s: c.E2("Vuelve a la lista para ver cómo está.", "Go back to the list to see how it stands.") }];

/* ── Cancelar la venta ── */
const OTRO_MAX = 120, MOTIVOS: [string, string, string][] = [["agotado", "Se acabó un producto", "An item ran out"], ["cierre", "Cierre imprevisto", "Unexpected closure"], ["saturado", "La cocina no da abasto", "The kitchen is overwhelmed"], ["otro", "Otro motivo", "Other reason"]];
export function cancelarBloques(c: Ctx, f: FogData): Bloque[] {
  const { E2 } = c, D = f.cancelar;
  if (!D) return noEsta(c, E2("Cancelar la venta", "Cancel the sale"));
  if (!puedeCancelar(c)) return [{ type: "head", onBack: () => alaLista(c), eye: E2("CANCELAR LA VENTA", "CANCEL THE SALE"), t: bi(c, D.venta.titulo) }, { type: "note", tone: "info", icon: "lock", t: E2("Cancelar una venta devuelve dinero: lo hace el dueño o quien tiene «Cobros».", "Cancelling a sale refunds money: the owner or someone with “Payments” does it.") }];
  const k = `fgC:${D.venta.id}`, v = (c.ui[k] as { m?: string; t?: string } | undefined) ?? {}, texto = v.t ?? "", otro = v.m === "otro", largo = texto.trim().length;
  const poner = (p: { m?: string; t?: string }) => c.setUi((u) => ({ [k]: { ...(u[k] as object | undefined), ...p } }));
  const cancelar = () => void c.run(() => fogonCancelar(c.d.id, D.venta.id, { motivo: v.m!, ...(otro ? { texto: texto.trim() } : texto.trim() ? { mensaje: texto.trim() } : {}) }),
    (r: { pedidos?: number; faltan?: number }) => { const n = (r.pedidos ?? 0) - (r.faltan ?? 0); return [E2(`Cancelada: se devolvió a ${n} ${n === 1 ? "pedido" : "pedidos"}`, `Cancelled: ${n} ${n === 1 ? "order" : "orders"} refunded`), r.faltan ? E2(`${r.faltan} siguen devolviéndose`, `${r.faltan} still being refunded`) : ""].filter(Boolean).join(" · "); },
    () => { c.setUi({ [k]: undefined }); alaLista(c); });
  return dos(c,
    [{ type: "head", onBack: () => alaLista(c), eye: E2("CANCELAR LA VENTA", "CANCEL THE SALE"), t: bi(c, D.venta.titulo) },
      { type: "kv", cols: 2, items: [{ k: E2("PEDIDOS DENTRO", "ORDERS IN"), v: String(D.pedidos) }, { k: E2("SE DEVUELVE COMPLETO", "REFUNDED IN FULL"), v: usd(D.devuelve) }] }],
    [{ type: "chips", k: E2("¿POR QUÉ? · LO VEN TUS CLIENTES", "WHY? · YOUR CUSTOMERS SEE IT"), items: MOTIVOS.map(([m, es, en]) => ({ l: E2(es, en), v: v.m === m ? "selected" : "filter", onClick: () => poner({ m }) })) },
      { type: "field", k: otro ? E2("MENSAJE PARA TUS CLIENTES", "MESSAGE TO YOUR CUSTOMERS") : E2("MENSAJE PARA TUS CLIENTES (OPCIONAL)", "MESSAGE TO YOUR CUSTOMERS (OPTIONAL)"), area: true, rows: 3, val: texto, count: `${texto.length}/${OTRO_MAX}`, max: OTRO_MAX, onChange: (t) => poner({ t }) }],
    [{ type: "note", tone: "warn", icon: "warning", t: E2("No se puede deshacer. Tú no cobras ni pagas nada por estos pedidos.", "This can’t be undone. You don’t collect or pay anything for these orders.") },
      { type: "acts", items: [{ l: E2("Cancelar la venta y devolver", "Cancel the sale and refund"), v: "danger", icon: "close", off: c.pending || !v.m || (otro && largo < 3), onClick: cancelar }, { l: E2("Volver", "Back"), v: "secondary", onClick: () => alaLista(c) }] }]);
}

/* ── Avisar a quienes pidieron ── Los números son personas distintas de cada grupo. */
const AVISO_MAX = 160;
export function avisarBloques(c: Ctx, f: FogData): Bloque[] {
  const { E2 } = c, D = f.avisar;
  if (!D) return noEsta(c, E2("Avisar a quienes pidieron", "Message everyone who ordered"));
  const k = `fgA:${D.venta.id}`, v = (c.ui[k] as { dia?: string | null; hora?: string | null; dom?: boolean; t?: string } | undefined) ?? {}, texto = v.t ?? "";
  const poner = (p: object) => c.setUi((u) => ({ [k]: { ...(u[k] as object | undefined), ...p } }));
  const personas = (L: typeof D.quienes) => new Set(L.map((q) => q.p)).size;
  const dias = [...new Map(D.quienes.map((q) => [q.dia, q.fecha])).entries()].sort((a, b) => a[1].localeCompare(b[1]));
  const dia = dias.some(([id]) => id === v.dia) ? v.dia! : null, fecha = dias.find(([id]) => id === dia)?.[1];
  const delDia = D.quienes.filter((q) => !dia || q.dia === dia), horas = dia ? [...new Map(delDia.map((q) => [q.horaId, q.hora])).entries()] : [];
  const hora = !v.dom && horas.some(([id]) => id === v.hora) ? v.hora! : null, dom = !!v.dom && delDia.some((q) => q.dom);
  const n = personas(delDia.filter((q) => (!hora || q.horaId === hora) && (!dom || q.dom)));
  const chip = (l: string, on: boolean, onClick: () => void) => ({ l, v: on ? "selected" : "filter", onClick });
  const enviar = () => void c.run(() => fogonAvisar(c.d.id, { venta: D.venta.id, dia, hora, domicilio: dom, texto }),
    (r: { personas?: number }) => E2(`Aviso enviado a ${r.personas} ${r.personas === 1 ? "persona" : "personas"}.`, `Message sent to ${r.personas} ${r.personas === 1 ? "person" : "people"}.`), () => { c.setUi({ [k]: undefined }); alaLista(c); });
  const semana = fecha ? new Intl.DateTimeFormat(c.es ? "es-US" : "en-US", { timeZone: "UTC", weekday: "long" }).format(new Date(`${fecha}T12:00:00Z`)) : "";
  return dos(c,
    [{ type: "head", onBack: () => alaLista(c), eye: bi(c, D.venta.titulo).toUpperCase(), t: E2("Avisar a quienes pidieron", "Message everyone who ordered") }],
    [dias.length > 1 ? { type: "chips", k: E2("DE QUÉ DÍA", "WHICH DAY"), items: [chip(`${dias.length === 2 ? E2("Los dos días", "Both days") : E2("Todos los días", "Every day")} · ${personas(D.quienes)}`, !dia, () => poner({ dia: null, hora: null })),
      ...dias.map(([id, f2]) => chip(`${diaChip(c, f2)} · ${personas(D.quienes.filter((q) => q.dia === id))}`, dia === id, () => poner({ dia: id, hora: null })))] } : null,
      { type: "chips", k: E2("A QUIÉNES", "TO WHOM"), items: [chip(`${dia ? E2(`Todo el ${semana}`, `All ${semana}`) : E2("Todos", "Everyone")} · ${personas(delDia)}`, !hora && !dom, () => poner({ hora: null, dom: false })),
        ...horas.map(([id, h]) => chip(`${horaPared(h)} · ${personas(delDia.filter((q) => q.horaId === id))}`, hora === id, () => poner({ hora: id, dom: false }))),
        ...(delDia.some((q) => q.dom) ? [chip(`${E2("A domicilio", "Delivery")} · ${personas(delDia.filter((q) => q.dom))}`, dom, () => poner({ dom: true, hora: null }))] : [])] },
      { type: "field", k: E2("TU AVISO", "YOUR MESSAGE"), area: true, rows: 4, val: texto, count: `${texto.length}/${AVISO_MAX}`, max: AVISO_MAX, onChange: (t) => poner({ t }) }],
    [grupo(E2("ASÍ LO VEN", "HOW THEY SEE IT")),
      { type: "rows", items: [{ key: "n", icon: "bell", t: D.negocio, s: texto || undefined, chev: false }] },
      D.quedan ? null : { type: "note", tone: "warn", icon: "warning", t: E2("Ya mandaste todos los avisos de esta venta", "You already sent every message for this sale") },
      { type: "acts", items: [{ l: E2(`Enviar a ${n} ${n === 1 ? "persona" : "personas"}`, `Send to ${n} ${n === 1 ? "person" : "people"}`), v: "primary", icon: "check", off: c.pending || !D.quedan || !n || texto.trim().length < 5, onClick: enviar }] }]);
}

/* ── Pedido a mano ── */
type Mano = { q?: Record<string, number>; ch?: Record<string, Record<string, number[]>>; s?: Record<string, Record<string, number>>; dia?: string; hora?: string; para?: string; horas?: number;
  creado?: { token: string; vence: string; total: number | null; para: string; cuando: { d: string; h: string }; modo: string } };
type P = ManoF["productos"][number];
export function manoBloques(c: Ctx, f: FogData): Bloque[] {
  const { E2 } = c, D = f.mano;
  if (!D) return noEsta(c, E2("Pedido a mano", "Manual order"));
  const k = `fgM:${D.venta.id}`, v = (c.ui[k] as Mano | undefined) ?? {};
  const poner = (p: (x: Mano) => Partial<Mano>) => c.setUi((u) => { const x = (u[k] as Mano | undefined) ?? {}; return { [k]: { ...x, ...p(x) } }; });
  const q = (id: string) => v.q?.[id] ?? 0, dias = [...new Set(D.horas.map((h) => h.fecha))], dia = dias.includes(v.dia ?? "") ? v.dia! : dias[0];
  const delDia = D.horas.filter((h) => h.fecha === dia), hora = delDia.find((h) => h.id === v.hora && !h.llena), dura = v.horas ?? 2;
  const vende = D.productos.filter((p) => p.suelto);
  const fila = (p: P): Fila => ({ key: p.id, ...(p.foto ? { img: fotoFondo(p.foto, 360), imgW: "64px" } : { icon: "restaurant" }), t: bi(c, p.nombre), chev: false,
    ...(p.quedan > 0 ? { s: E2(`${usd(p.precio)} · quedan ${p.quedan}`, `${usd(p.precio)} · ${p.quedan} left`), qv: q(p.id), onQm: () => poner((x) => ({ q: { ...x.q, [p.id]: Math.max(0, (x.q?.[p.id] ?? 0) - 1) } })),
      onQp: () => poner((x) => ({ q: { ...x.q, [p.id]: Math.min(p.quedan, 99, (x.q?.[p.id] ?? 0) + 1) } })) } : { s: E2("Agotado", "Sold out") }) });
  /* Debajo de un producto con cantidad: sus opciones y, si es una caja, sus sabores. */
  const opciones = (p: P): Lista => {
    const out: Lista = p.opciones.map((g): Bloque => ({ type: "chips", k: `${bi(c, g.name).toUpperCase()}${g.req ? "" : E2(" (OPCIONAL)", " (OPTIONAL)")}`, items: g.o.map((o, i) => { const sel = v.ch?.[p.id]?.[g.id] ?? [], on = sel.includes(i);
      return { l: `${c.es ? o.es : o.en || o.es}${o.cents ? ` +${usd(o.cents)}` : ""}`, v: on ? "selected" : "filter", onClick: () => poner((x) => { const s = x.ch?.[p.id]?.[g.id] ?? [], nuevo = s.includes(i) ? s.filter((z) => z !== i) : g.max === 1 ? [i] : s.length < g.max ? [...s, i] : s; return { ch: { ...x.ch, [p.id]: { ...x.ch?.[p.id], [g.id]: nuevo } } }; }) }; }) }));
    if (p.piezas) {
      const van = Object.values(v.s?.[p.id] ?? {}).reduce((a, n) => a + n, 0), suyos = p.sabores.map((id) => D.productos.find((x) => x.id === id)).filter((x): x is P => !!x);
      const mas = (id: string, d: number) => poner((x) => { const s = x.s?.[p.id] ?? {}, total = Object.values(s).reduce((a, n) => a + n, 0); return { s: { ...x.s, [p.id]: { ...s, [id]: Math.max(0, (s[id] ?? 0) + (d > 0 && total >= p.piezas! ? 0 : d)) } } }; });
      out.push({ type: "rows", k: E2(`ELIGE ${p.piezas} PIEZAS · VAN ${van}`, `CHOOSE ${p.piezas} PIECES · ${van} SO FAR`), items: suyos.map((s): Fila => ({ key: s.id, t: bi(c, s.nombre), compact: true, chev: false, qv: v.s?.[p.id]?.[s.id] ?? 0, onQm: () => mas(s.id, -1), onQp: () => mas(s.id, 1) })) });
    }
    return out;
  };
  const items: Lista = [];
  let tramo: Fila[] = [];
  const cierra = () => { if (tramo.length) items.push({ type: "rows", items: tramo }); tramo = []; };
  for (const p of vende) { tramo.push(fila(p)); if (q(p.id) && (p.opciones.length || p.piezas)) { cierra(); items.push(...opciones(p)); } }
  cierra();
  const lineas: LineaIn[] = vende.filter((p) => q(p.id) > 0).map((p) => ({ p: p.id, q: q(p.id), ...(p.opciones.length ? { ch: v.ch?.[p.id] ?? {} } : {}), ...(p.piezas ? { s: Object.entries(v.s?.[p.id] ?? {}).filter(([, n]) => n > 0).map(([id, n]) => ({ p: id, q: n })) } : {}) }));
  const crear = () => {
    if (!lineas.length) { c.toast(E2("Elige qué lleva.", "Choose what’s in it.")); return; }
    if (!hora) { c.toast(E2("Elige la hora.", "Pick the time.")); return; }
    const para = (v.para ?? "").trim();
    let listo: { enlace?: string; vence?: string; total?: number | null } = {};
    void c.run(async () => { const r = await fogonMano(c.d.id, { venta: D.venta.id, hora: hora.id, modo: D.modo, lineas, horas: dura, para: para || undefined }); if (r.ok) listo = r; return r; }, undefined,
      () => poner(() => ({ q: {}, ch: {}, s: {}, hora: undefined, para: "", creado: { token: listo.enlace!, vence: listo.vence!, total: listo.total ?? null, para, cuando: { d: hora.fecha, h: hora.hora }, modo: D.modo } })));
  };
  const recoge = D.modo === "pickup";
  const izq: Lista = [grupo(E2("QUÉ LLEVA", "ITEMS")), ...items,
    dias.length ? { type: "chips", k: recoge ? E2("RECOGE", "PICKUP") : E2("ENTREGA", "DELIVERY"), items: dias.map((d) => ({ l: diaChip(c, d), v: d === dia ? "selected" : "filter", onClick: () => poner(() => ({ dia: d, hora: undefined })) })) } : null,
    grupo(E2("HORA", "TIME")),
    delDia.length ? { type: "pieza", el: <TimeSlots slots={delDia.map((h) => (h.llena ? { t: `${horaPared(h.hora).replace(/ (AM|PM)$/, "")} · ${E2("Lleno", "Full")}`, taken: true } : { t: horaPared(h.hora), taken: false }))} selected={hora ? horaPared(hora.hora) : ""}
      onSelect={(t: string) => { const h = delDia.find((x) => !x.llena && horaPared(x.hora) === t); if (h) poner(() => ({ hora: h.id })); }} /> } : { type: "note", tone: "info", icon: "clock", t: E2("No queda ninguna hora por pedir.", "No time left to order.") },
    { type: "field", k: E2("NOMBRE PARA RECONOCERLO", "NAME TO RECOGNIZE IT"), val: v.para ?? "", max: 60, onChange: (t) => poner(() => ({ para: t })) },
    { type: "chips", k: E2("EL ENLACE DURA", "THE LINK LASTS"), items: [2, 12, 24].map((h) => ({ l: E2(`${h} horas`, `${h} hours`), v: dura === h ? "selected" : "filter", onClick: () => poner(() => ({ horas: h })) })) },
    { type: "acts", items: [{ l: E2("Crear enlace", "Create link"), v: "primary", icon: "plus", off: c.pending, onClick: crear }] }];
  const der: Lista = [], x = v.creado;
  if (x) {
    const url = `${location.origin}/venta/p/${x.token}`, vence = enZona(x.vence, D.venta.tz), hoy = vence.d === c.d.hoy.fecha;
    const copiar = () => void navigator.clipboard.writeText(url).then(() => c.toast(E2("Enlace copiado.", "Link copied.")), () => c.toast(E2("Este navegador no dejó copiar el enlace.", "This browser did not allow copying the link.")));
    der.push({ type: "group", k: x.para ? E2(`ENLACE LISTO · PARA ${x.para.toUpperCase()}`, `LINK READY · FOR ${x.para.toUpperCase()}`) : E2("ENLACE LISTO", "LINK READY"), first: true },
      { type: "rows", items: [{ key: "l", icon: "globe", t: `${location.host}/venta/p/${x.token.slice(0, 6)}…`, s: hoy ? E2(`Con este enlace paga. Vence hoy a las ${horaPared(vence.h)}.`, `They pay with this link. Expires today at ${horaPared(vence.h)}.`) : E2(`Con este enlace paga. Vence el ${momento(c, vence)}.`, `They pay with this link. Expires ${momento(c, vence)}.`), chev: false }] },
      { type: "kv", cols: 2, items: [{ k: x.modo === "pickup" ? E2("RECOGE", "PICKUP") : E2("ENTREGA", "DELIVERY"), v: `${diaChip(c, x.cuando.d)}, ${horaPared(x.cuando.h)}` }, { k: E2("PAGA", "PAYS"), v: x.total == null ? E2("Según la dirección", "Depends on the address") : usd(x.total) }] },
      { type: "acts", items: [{ l: E2("Copiar enlace", "Copy link"), v: "primary", icon: "check", onClick: copiar }, { l: E2("Compartir", "Share"), v: "secondary", icon: "share", onClick: () => void compartirNativo({ titulo: bi(c, D.venta.titulo), url }).then((r) => { if (r === "copiado") c.toast(E2("Enlace copiado.", "Link copied.")); }) }] });
  }
  if (D.enlaces.length) der.push(grupo(E2("ENLACES POR PAGAR", "UNPAID LINKS")), { type: "rows", items: D.enlaces.map((e): Fila => { const z = enZona(e.vence, D.venta.tz);
    return { key: e.apartado, icon: "clock", t: e.para || E2("Sin nombre", "No name"), s: E2(`Lleva ${e.unidades} · vence ${z.d === c.d.hoy.fecha ? `hoy, ${horaPared(z.h)}` : momento(c, z, true)}`, `${e.unidades} in it · expires ${z.d === c.d.hoy.fecha ? `today, ${horaPared(z.h)}` : momento(c, z, true)}`), chev: false,
      acts: [{ l: E2("Quitar", "Remove"), v: "secondary", icon: "trash", off: c.pending, onClick: () => void c.run(() => fogonQuitarEnlace(c.d.id, e.apartado), E2("Enlace quitado.", "Link removed.")) }] }; }) });
  return dos(c, [{ type: "head", onBack: () => alaLista(c), eye: bi(c, D.venta.titulo).toUpperCase(), t: E2("Pedido a mano", "Manual order") }], izq, der);
}

/* La hoja del panel: sube de abajo en el teléfono y es un diálogo en computadora. Cierra con Escape y con la X; el foco entra y, al cerrar, vuelve. */
export function HojaFogon({ c, titulo, onCerrar, bloques }: { c: Ctx; titulo: string; onCerrar: () => void; bloques: Bloque[] }): ReactNode {
  const caja = useRef<HTMLDivElement>(null), cerrar = useRef(onCerrar);
  cerrar.current = onCerrar;
  useEffect(() => {
    const antes = document.activeElement as HTMLElement | null;
    caja.current?.focus();
    const tecla = (e: KeyboardEvent) => {
      if (e.key === "Escape") { cerrar.current(); return; }
      if (e.key !== "Tab" || !caja.current) return;
      const L = [...caja.current.querySelectorAll<HTMLElement>("button:not([disabled]), input, [tabindex='0']")], i = L.indexOf(document.activeElement as HTMLElement);
      if (L.length && (e.shiftKey ? i <= 0 : i === L.length - 1)) { e.preventDefault(); L[e.shiftKey ? L.length - 1 : 0]!.focus(); }
    };
    document.addEventListener("keydown", tecla);
    return () => { document.removeEventListener("keydown", tecla); antes?.focus?.(); };
  }, []);
  if (typeof document === "undefined") return null;
  const { E2, desk } = c;
  return createPortal(
    <div onClick={onCerrar} style={{ position: "fixed", inset: 0, zIndex: 80, background: "rgba(11,14,18,.45)", display: "flex", alignItems: desk ? "flex-start" : "flex-end", justifyContent: "center", paddingTop: desk ? 70 : 0, boxSizing: "border-box" }}>
      <div ref={caja} tabIndex={-1} role="dialog" aria-modal="true" aria-label={titulo} onClick={(e) => e.stopPropagation()} style={{ width: "100%", maxWidth: desk ? 560 : "100%", maxHeight: "88%", overflowY: "auto", background: "var(--tl-white)", borderRadius: desk ? 22 : "26px 26px 0 0", padding: "16px 20px 24px", boxSizing: "border-box", display: "flex", flexDirection: "column", gap: 14, outline: "none" }}>
        <div style={{ display: "flex", justifyContent: "flex-end" }}><button type="button" aria-label={E2("Cerrar", "Close")} onClick={onCerrar} style={{ width: 44, height: 44, border: 0, borderRadius: 12, background: "rgba(11,14,18,.05)", display: "grid", placeItems: "center", cursor: "pointer" }}><Icon name="close" size={15} strokeWidth={2} /></button></div>
        <PanelBloques bloques={bloques} h1={20} />
      </div>
    </div>, document.body);
}
