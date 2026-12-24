"use client";
/* P-3 (plan docs/diseno/plan/productos-p3.md) · La ficha del mayorista: cada producto por caja con su precio por unidad, sus escalones y su mínimo, el mínimo del
   pedido, quién compra y «Ordenar». El carrito de cajas vive en el teléfono, aparte del carrito del mercado. Aquí solo se MUESTRA: el precio, el mínimo y el total
   los decide el servidor al enviar. Compuesto con el sistema de diseño (MenuItemRow, Button) y la hoja de producto de Mercados (HojaMerc). */
import * as UI from "@tolatino/ui";
import { useRouter } from "next/navigation";
import { useEffect, useState, type ComponentType } from "react";
import type { CajaVista, CatalogoMayoreo } from "@/lib/mayoreo";
import { precioCaja, proximoEscalon, porUnidad } from "@/lib/mayoreo-comun";
import { cajasTexto, escalonesTexto, porUnaTexto, vieneTexto } from "@/lib/mayoreo-texto";
import { elegirOpciones, type MercLineaIn } from "@/lib/merc-opciones";
import { usd as money } from "@/lib/dinero-comun";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { HojaMerc } from "./Mercado";
import { PrecioAntes } from "./PrecioAntes";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { Button, MenuItemRow, Icon } = UI as unknown as Record<"Button" | "MenuItemRow" | "Icon", ComponentType<any>>;

export type CarritoMay = { biz: string; lines: MercLineaIn[] };
const CLAVE = "tl-mayoreo";
export function leerCarritoMay(biz: string): MercLineaIn[] {
  try { const x = JSON.parse(localStorage.getItem(CLAVE) ?? "null"); return x && x.biz === biz && Array.isArray(x.lines) ? x.lines.filter((l: MercLineaIn) => typeof l?.item === "string" && Number.isInteger(l?.q) && l.q > 0).slice(0, 30) : []; } catch { return []; }
}
export function guardarCarritoMay(biz: string, lines: MercLineaIn[]) { try { if (lines.length) localStorage.setItem(CLAVE, JSON.stringify({ biz, lines })); else localStorage.removeItem(CLAVE); } catch { /* sin almacenamiento: vive en la pantalla */ } }

/* El precio de cada línea como lo calcula el servidor: el escalón mira TODAS las cajas del producto, sumando sus líneas; las opciones se suman encima. */
export function cuentaMay(cat: CatalogoMayoreo, lines: MercLineaIn[]) {
  const son = new Map<string, number>();
  for (const l of lines) son.set(l.item, (son.get(l.item) ?? 0) + l.q);
  const L = lines.flatMap((l) => {
    const p = cat.productos.find((x) => x.id === l.item);
    if (!p) return [];
    const E = elegirOpciones(p.nombre, p.grupos, { ...l, ch: l.ch ?? {} }), pr = precioCaja(p.cents, p.escalones, son.get(p.id)!, p.oferta);
    return [{ l, p, E, unit: pr.cents + (E.ok ? E.extra : 0), cajas: son.get(p.id)! }];
  });
  return { L, son, sub: L.reduce((a, x) => a + x.unit * x.l.q, 0), n: L.reduce((a, x) => a + x.l.q, 0) };
}
/* «Con 2 más pagas $17 cada una». */
export function siguienteTexto(p: CajaVista, cajas: number, es: boolean): string | null {
  const x = cajas > 0 ? proximoEscalon(p.cents, p.escalones, cajas, p.oferta) : null;
  return x ? dosIdiomas(es, `Con ${x.faltan} más pagas ${money(x.cents)} cada una`, `Add ${x.faltan} more and pay ${money(x.cents)} each`) : null;
}

export function useMay(cat: CatalogoMayoreo | null | undefined, es: boolean) {
  const router = useRouter();
  const [lines, setLines] = useState<MercLineaIn[]>([]), [hoja, setHoja] = useState<string | null>(null);
  useEffect(() => { if (cat) setLines(cat.lleno ? [] : leerCarritoMay(cat.negocio.id)); }, [cat]); // con el mes lleno no hay pedido que armar; lo guardado se queda para el mes que viene
  if (!cat) return null;
  const poner = (n: MercLineaIn[]) => { setLines(n); guardarCarritoMay(cat.negocio.id, n); };
  const C = cuentaMay(cat, lines);
  return {
    cat, es, lines, C, hoja, abrir: setHoja, cerrar: () => setHoja(null),
    /* Sin opciones se sube y baja en la lista: de 0 al mínimo de un toque, y de ahí de una en una. */
    cambiar: (p: CajaVista, d: 1 | -1) => {
      const q = C.son.get(p.id) ?? 0, tope = Math.min(99, p.quedan ?? 99), nx = d > 0 ? (q ? Math.min(tope, q + 1) : p.min) : q - 1;
      poner([...lines.filter((l) => l.item !== p.id), ...(nx >= p.min ? [{ item: p.id, q: nx }] : [])]);
    },
    agregar: (l: MercLineaIn) => { poner([...lines.filter((x) => JSON.stringify([x.item, x.ch ?? null, x.nota ?? ""]) !== JSON.stringify([l.item, l.ch ?? null, l.nota ?? ""])), l].slice(0, 30)); setHoja(null); },
    ordenar: () => router.push(`/n/${cat.negocio.id}/mercado?may=1`),
  };
}
export type May = NonNullable<ReturnType<typeof useMay>>;

/* Lo que el mayorista pide: su mínimo y a quién le vende. */
export function MayCondiciones({ cat, es }: { cat: CatalogoMayoreo; es: boolean }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const min = cat.minimo ? `${E2("Pedido mínimo", "Minimum order")} ${money(cat.minimo)}` : E2("Sin pedido mínimo", "No minimum order");
  return (
    <div data-may-condiciones className="flex items-start gap-[11px] rounded-2xl bg-action/[.07] px-3.5 py-[13px]"><span className="grid flex-none pt-px"><Icon name="store" size={17} color="var(--tl-action)" /></span>
      <span className="flex-1 text-pretty text-[12.5px] font-medium leading-[1.55] text-ink/75">{`${min}${cat.entrega.on && !cat.lleno && cat.minimoEntrega > cat.minimo ? E2(` · con entrega ${money(cat.minimoEntrega)}`, ` · ${money(cat.minimoEntrega)} with delivery`) : ""}. ${cat.soloNegocios ? E2("Vende solo a negocios.", "Sells to businesses only.") : E2("Vende a negocios y a cualquier persona.", "Sells to businesses and to anyone.")}`}</span></div>
  );
}

export function MayCatalogo({ v, desk }: { v: May; desk: boolean }) {
  const { cat, es, C } = v, E2 = (a: string, b: string) => dosIdiomas(es, a, b), nm = (b: { es: string; en: string }) => (es ? b.es : b.en || b.es), lang = es ? "ES" : "EN";
  const p = v.hoja ? cat.productos.find((x) => x.id === v.hoja) : undefined;
  const [abierto, setAbierto] = useState<string | null>(null); // el contador abierto de una tarjeta
  return (
    <div data-screen-label="Ficha · al por mayor" className={`flex flex-col gap-3 ${desk ? "" : "px-5"}`}>
      <div className="font-display text-[18px] font-extrabold leading-none tracking-[-0.03em]">{E2("Al por mayor", "Wholesale")}</div>
      <MayCondiciones cat={cat} es={es} />
      <div className={desk ? "grid grid-cols-[repeat(auto-fill,minmax(320px,1fr))] items-start gap-2.5" : "flex flex-col gap-2.5"}>
        {cat.productos.map((x) => {
          const q = C.son.get(x.id) ?? 0, hoy = precioCaja(x.cents, x.escalones, q || x.min, x.oferta).cents, sig = siguienteTexto(x, q, es);
          const abrir = () => (x.puede && x.grupos.length ? v.abrir(x.id) : undefined), mas = () => (!x.puede ? undefined : x.grupos.length ? v.abrir(x.id) : v.cambiar(x, 1));
          return (
            <div key={x.id} data-caja={x.id} className="grid min-w-0 gap-1.5">
              <MenuItemRow lang={lang} card name={nm(x.nombre)} desc={`${vieneTexto(x, es)} · ${money(hoy)} · ${porUnaTexto(porUnidad(hoy, x.trae), x, es)}`} price={money(hoy)} was={x.was != null ? <PrecioAntes t={money(x.was)} es={es} /> : null}
                tags={[x.min > 1 ? { label: E2(`MÍNIMO ${cajasTexto(x.empaque, x.min, es).toUpperCase()}`, `MINIMUM ${cajasTexto(x.empaque, x.min, es).toUpperCase()}`), tone: "ink" } : null, !x.puede && !cat.lleno ? { label: E2("NO SE PUEDE PEDIR AHORA", "NOT AVAILABLE NOW"), tone: "neutral" } : !cat.lleno && x.quedan != null && x.quedan <= 10 ? { label: E2(`QUEDAN ${x.quedan}`, `${x.quedan} LEFT`), tone: "neutral" } : null].filter(Boolean)}
                image={x.foto ?? undefined} qty={q} off={!x.puede} open={abierto === x.id} onOpen={abrir} onExpand={() => (x.grupos.length ? v.abrir(x.id) : setAbierto(x.id))} onPlus={mas} onMinus={() => (x.grupos.length ? v.ordenar() : v.cambiar(x, -1))} />
              {x.escalones.length > 0 && <div data-escalones className="px-1 text-[12px] font-semibold leading-[1.5] text-ink/60">{escalonesTexto(x.escalones, x.empaque, es)}</div>}
              {sig && <div data-siguiente className="px-1 text-[12px] font-bold leading-[1.5] text-action">{sig}</div>}
            </div>
          );
        })}
      </div>
      {!cat.lleno && !C.n && <div data-te-falta="" className="text-center text-[12px] font-bold text-pro-ink">{cat.productos.some((x) => x.puede) ? E2("Falta: elige al menos una caja", "Still needed: pick at least one case") : E2("Ahora no hay cajas para pedir", "No cases to order right now")}</div>}
      {cat.lleno ? null : <div className="flex"><Button block icon="bag" disabled={!C.n} onClick={v.ordenar}>{C.n ? `${E2("Ordenar", "Order")} · ${money(C.sub)}` : E2("Ordenar", "Order")}</Button></div>}
      {p && <HojaMerc key={p.id} es={es} p={{ name: p.nombre, cents: p.cents, grp: p.grupos, k: "unid", nota: true, foto: p.foto }} linea={null} puede foto={p.foto} onClose={v.cerrar} cta={E2("Agregar al pedido", "Add to order")}
        cantidades={Array.from({ length: 6 }, (_, i) => p.min + i).filter((n) => n <= Math.min(99, p.quedan ?? 99))} unidadDe={(q) => precioCaja(p.cents, p.escalones, q + (C.son.get(p.id) ?? 0), p.oferta).cents}
        precio={<span className="text-[13px] font-semibold text-ink/70">{`${vieneTexto(p, es)} · ${money(precioCaja(p.cents, p.escalones, p.min, p.oferta).cents)}`}</span>} onOk={(x) => v.agregar({ item: p.id, ...x })} />}
    </div>
  );
}
