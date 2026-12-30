"use client";
/* Ficha de Mercados (4o · prototipo neg-merc-listing.js: listingAdd, sheetVals, resAdd). La pestaña Productos por sección con su
   precio (por libra «/lb · SE COBRA LO QUE PESE»), la hoja con «¿Cuánto? · estimado», sus grupos de opciones y la nota (P-1), el carrito de UN
   mercado a la vez (en el teléfono; el servidor lo vuelve a revisar todo al pedir), «¿Lo pesan delante de ti?», cómo se cobra
   lo que va por peso en 4 pasos, el riel y la barra. Lo de 21+ o solo en la tienda sale con su precio y «Cómo llegar».
   Compuesto con el sistema de diseño (Button, Icon). */
import * as UI from "@tolatino/ui";
import { Lleva } from "./Lleva";
import { useRouter } from "next/navigation";
import { useEffect, useState, type ComponentType, type MouseEvent, type ReactNode } from "react";
import type { MercPublico, ProdMerc } from "@/lib/merc-publico";
import { elegirOpciones, type GrupoMerc, type MercLineaIn } from "@/lib/merc-opciones";
import { notaLinea, NOTA_LINEA_MAX } from "@/lib/nota-linea";
import { verAviso } from "@/lib/ver-aviso";
import { masOpcion } from "@/lib/merc-texto";
import { abrirComoLlegar } from "@/lib/como-llegar";
import { PrecioAntes } from "./PrecioAntes";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { CorazonGuardar, useGuardados } from "./Corazon";
import { MayCatalogo, MayCondiciones, useMay } from "./Mayoreo";
import { fotoFondo } from "@tolatino/ui";

type N = "Icon" | "Button" | "OptionGroup";
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { Icon, Button, OptionGroup, Chip, MenuTile, MenuItemRow, OrderBar } = UI as unknown as Record<N | "Chip" | "MenuTile" | "MenuItemRow" | "OrderBar", ComponentType<any>>;
const fondo = (u: string | null, w: number) => (u ? { backgroundImage: fotoFondo(u, w), backgroundSize: "cover", backgroundPosition: "center" } : {});
const stop = (e?: MouseEvent) => e?.stopPropagation();
import { usd as money } from "@/lib/dinero-comun";
const K = "font-mono text-[10px] font-bold tracking-[0.18em] text-ink/60";
export const QTY: Record<ProdMerc["k"], number[]> = { peso: [1, 2, 3, 5, 10], unid: [1, 2, 3, 6, 12], plato: [1, 2, 3, 4] };

/* El carrito del mercado: uno a la vez en el teléfono. Una línea = producto + lo elegido (ch: posiciones; k y c: etiqueta y centavos que se vieron; el
   servidor los compara) + su nota. Un carrito de antes trae `o` (una sola opción): se manda igual y, si ya no alcanza, se pide elegir otra vez. */
export type LineaMerc = MercLineaIn;
export type CarritoMerc = { biz: string; lines: LineaMerc[] };
const CLAVE = "tl-mercado";
export function leerCarritoMerc(): CarritoMerc | null {
  try { const x = JSON.parse(localStorage.getItem(CLAVE) ?? "null"); return x && typeof x.biz === "string" && Array.isArray(x.lines) ? { biz: x.biz, lines: x.lines.filter((l: LineaMerc) => typeof l?.item === "string" && Number(l?.q) > 0).slice(0, 30) } : null; } catch { return null; }
}
export function guardarCarritoMerc(c: CarritoMerc | null) { try { if (c && c.lines.length) localStorage.setItem(CLAVE, JSON.stringify(c)); else localStorage.removeItem(CLAVE); } catch { /* sin almacenamiento: vive en la pantalla */ } }

// Sin opciones elegidas es lo mismo venga de la hoja (ch: {}) o del «+» del menú (sin ch): una sola línea.
const llave = (l: LineaMerc) => JSON.stringify([l.item, l.o ?? null, l.ch && Object.keys(l.ch).length ? Object.entries(l.ch).sort(([a], [b]) => (a < b ? -1 : 1)) : null, l.nota ?? ""]);
type ConOpciones = { name: { es: string; en: string }; cents: number; grp: GrupoMerc[] };
/* Lo que dice la línea contra los grupos de hoy (la misma función que corre el servidor) y su precio por unidad o libra para mostrar. */
export function lineaMerc(p: ConOpciones, l: LineaMerc) {
  const E = elegirOpciones(p.name, p.grp, l);
  return { E, unit: p.cents + (E.ok ? E.extra : 0) };
}

export function useMerc(mp: MercPublico | null, es: boolean, sesion = false, tope = 4) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const router = useRouter();
  // 9t · Productos guardados (./Corazon): sin sesión, a entrar y de vuelta a la hoja de ese producto (?tab=svc&producto=).
  const gd = useGuardados(mp?.guardados, sesion, (id) => `/n/${mp?.negocio.id ?? ""}?tab=svc&producto=${id}`, es), [avisoG, setAvisoG] = useState<string | null>(null);
  const [hoja, setHoja] = useState<string | null>(null);
  const [cart, setCart] = useState<CarritoMerc | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  useEffect(() => { setCart(leerCarritoMerc()); }, []);
  const may = useMay(mp?.may, es); // P-3 · lo que se vende por caja, con su carrito aparte
  if (!mp) return null;
  const nm = (b: { es: string; en: string }) => (es ? b.es : b.en || b.es), h = mp.h, ord = mp.ord;
  const mio = cart && cart.biz === mp.negocio.id ? cart : null;
  const pod = (p: ProdMerc) => ord && !p.tienda && (!p.edad || p.alcohol) && !p.ago; // 9al-8 · el alcohol que la base deja vender se pide (con la edad al pagar); tabaco, vape y el resto de 21+ siguen en la tienda
  const tot = (mio?.lines ?? []).reduce((a, l) => { const p = mp.prods.find((x) => x.id === l.item); if (!p) return a; const v = lineaMerc(p, l).unit * l.q; return { est: a.est + v, lb: a.lb + (p.k === "peso" ? v : 0), n: a.n + 1 }; }, { est: 0, lb: 0, n: 0 });
  const enPedido = (id: string) => (mio?.lines ?? []).filter((l) => l.item === id).reduce((a, l) => a + l.q, 0);
  // 9n · Con una oferta en vivo de Novedades, `cents` ya es el de la oferta (el que se cobra) y `was` el de siempre: sale tachado (por libra, si va por libra).
  const antes = (p: ProdMerc) => (p.was != null ? `${money(p.was)}${p.k === "peso" ? "/lb" : ""}` : "");
  const precio = (p: ProdMerc) => ({ l: `${money(p.cents)}${p.k === "peso" ? "/lb" : ""}`, s: p.k === "peso" ? E2("SE COBRA LO QUE PESE", "YOU PAY WHAT IT WEIGHS") : p.k === "plato" ? E2("LISTO PARA LLEVAR", "READY TO GO") : "" });
  const meta = (p: ProdMerc) => { const n = enPedido(p.id); return [precio(p).s, p.ago ? E2("SE ACABÓ HOY", "SOLD OUT TODAY") : "", p.edad ? (p.alcohol ? "21+" : E2("21+ · SOLO EN LA TIENDA", "21+ · IN STORE ONLY")) : p.tienda ? E2("SOLO EN LA TIENDA", "IN STORE ONLY") : "", n ? `${E2("EN TU PEDIDO: ", "IN YOUR ORDER: ")}${n}${p.k === "peso" ? " LB" : ""}` : ""].filter(Boolean).join(" · "); };
  const secs = [...mp.secciones.map((sc) => ({ title: nm(sc.name).toUpperCase(), items: mp.prods.filter((p) => p.sec === sc.id) })), { title: E2("OTROS", "OTHER"), items: mp.prods.filter((p) => !mp.secciones.some((sc) => sc.id === p.sec)) }].filter((x) => x.items.length);
  const linea = h.pesa ? E2("En la tienda, lo que va por peso se pesa delante de ti y se cobra el peso real.", "In store, what goes by weight is weighed in front of you and you pay the real weight.") : E2("Lo que va por peso se cobra por su peso real.", "What goes by weight is charged at its real weight.");
  const notes: [string, string][] = mp.prods.some((p) => p.k === "peso") ? [["scale", linea]] : [];
  if (ord) notes.push(["dollar", E2("En pedidos por libra se retiene el estimado + 10 % y se cobra lo que pesó, con la foto de la balanza. Lo que sobra se libera.", "For by-the-pound orders the estimate + 10% is held and you pay what it weighed, with the scale photo. The rest is released.")]);
  if (ord) notes.push(["phone", E2("Si algo no hay, te preguntan antes de cambiarlo. Sin tu OK no se sustituye.", "If something is out, they ask before swapping. Nothing is swapped without your OK.")]);
  if (h.ebt) notes.push(["card", ord ? E2("Acepta EBT / SNAP en la tienda. Los pedidos de la app no se pagan con EBT.", "Takes EBT / SNAP in store. App orders are not paid with EBT.") : E2("Acepta EBT / SNAP en la tienda.", "Takes EBT / SNAP in store.")]);
  if (mp.edad21) notes.push(["shield", mp.prods.some((p) => p.alcohol) ? E2("El alcohol es 21+: confirmas tu edad al pagar, se paga con tarjeta y se entrega en la mano a quien muestre su identificación. El tabaco y el vape son 21+ en la tienda.", "Alcohol is 21+: you confirm your age when you pay, it is paid by card and handed to whoever shows ID. Tobacco and vape are 21+ in store.") : E2("21+ con ID; no hay envío de alcohol ni tabaco.", "21+ with ID; no delivery of alcohol or tobacco.")]);
  // Con el mes lleno (Gratis) no se ofrece envío ni su precio: se compra en la tienda.
  const riel: { k: string; v: string }[] = may && !mp.lleno ? [{ k: E2("RECOGER", "PICKUP"), v: may.cat.recoger ? E2("Elige día y hora", "Pick day and time") : "No" }, { k: E2("ENVÍO", "DELIVERY"), v: may.cat.entrega.on ? (may.cat.entrega.fee ? money(may.cat.entrega.fee) : E2("Gratis", "Free")) : "No" },
    { k: E2("MÍNIMO", "MINIMUM"), v: may.cat.minimo ? money(may.cat.minimo) : E2("Sin mínimo", "None") }] : [{ k: E2("RECOGER", "PICKUP"), v: mp.lleno ? E2("En la tienda", "In store") : h.pk ? E2("En 30–45 min", "In 30–45 min") : "No" }, { k: E2("ENVÍO", "DELIVERY"), v: h.env && !mp.lleno ? `${h.fee ? money(h.fee) : E2("Gratis", "Free")}${h.min ? E2(` · mín. ${money(h.min)}`, ` · min ${money(h.min)}`) : ""}` : "No" },
    { k: E2("PAGO", "PAYMENT"), v: [h.ebt ? (ord ? E2("EBT en la tienda", "EBT in store") : "EBT") : "", mp.tarjeta ? E2("tarjeta", "card") : "", h.cash ? E2("efectivo", "cash") : ""].filter(Boolean).join(" · ") || E2("En el mercado", "At the market") }];
  const agregar = (p: ProdMerc, x: Omit<LineaMerc, "item">) => {
    const otro = !!cart && cart.biz !== mp.negocio.id && cart.lines.length > 0;
    // Lo mismo (opciones y nota) cambia su cantidad; con otro corte u otra nota es otra línea.
    const nueva: LineaMerc = { item: p.id, ...x }, base = mio?.lines ?? [], lines = [...base.filter((l) => llave(l) !== llave(nueva)), nueva];
    const nuevo = { biz: mp.negocio.id, lines }; guardarCarritoMerc(nuevo); setCart(nuevo); setHoja(null);
    setAviso(otro ? E2("Se reemplazó tu pedido del otro mercado.", "Your order at the other market was replaced.") : E2("Agregado a tu pedido.", "Added to your order."));
    setTimeout(() => setAviso(null), 2600);
  };
  const quitar = (item: string) => { if (!mio) return; const nuevo = { ...mio, lines: mio.lines.filter((l) => l.item !== item) }; guardarCarritoMerc(nuevo); setCart(nuevo.lines.length ? nuevo : null); };
  const verPedido = () => router.push(`/n/${mp.negocio.id}/mercado`);
  const llegar = () => abrirComoLlegar({ dir: mp.negocio.direccion ?? mp.negocio.nombre });
  const llamar = () => { if (mp.negocio.telefono) location.href = `tel:${mp.negocio.telefono}`; };
  const guardar = (id: string) => { void gd.cambiar(id).then((x) => { if (x) { setAvisoG(x); setTimeout(() => setAvisoG(null), 2600); } }); };
  return { may, mp, es, E2, nm, h, ord, secs, guardado: gd.guardado, guardar, avisoG, notes, riel, precio, antes, meta, pod, tot, mio, hoja, aviso, abrir: (id: string, e?: MouseEvent) => { stop(e); setHoja(id); }, cerrar: () => setHoja(null), agregar, quitar, verPedido, llegar, llamar, linea,
    otroMercado: !!cart && cart.biz !== mp.negocio.id && cart.lines.length > 0, top: mp.prods.filter((p) => !p.ago).slice(0, tope), total: mp.prods.filter((p) => !p.ago).length,
    // C-008 · «Lo más pedido» de verdad: lo que el mercado fija y lo más pedido en 30 días (lib/merc-publico).
    pop: mp.pop.map((id) => mp.prods.find((p) => p.id === id)).filter((p): p is ProdMerc => !!p) };
}
export type Me = NonNullable<ReturnType<typeof useMerc>>;

function Fila({ v, p, tarjeta }: { v: Me; p: ProdMerc; tarjeta?: boolean }) {
  const P = v.precio(p), puede = v.pod(p);
  return (
    <div className={`${tarjeta ? "flex items-center gap-[13px] rounded-[18px] border border-ink/[.08] bg-white p-3.5" : "flex items-center gap-[13px] border-b border-ink/[.07] py-3.5"}${p.ago ? " opacity-60" : ""}`}>
      <button type="button" onClick={(e) => v.abrir(p.id, e)} className="flex min-w-0 flex-1 cursor-pointer items-center gap-[13px] text-left">
        <span className="h-14 w-14 flex-none rounded-[15px] bg-photo-bg" style={fondo(p.foto, 56)} />
        <div className="min-w-0 flex-1">
          <div className="text-[14.5px] font-bold leading-[1.3]">{v.nm(p.name)}</div>
          {v.meta(p) && <div className="mt-1 font-mono text-[10px] font-semibold leading-[1.4] tracking-[0.04em] text-ink/60">{v.meta(p)}</div>}
          <div className="mt-1.5 flex flex-wrap items-baseline gap-2"><span className="font-display text-[16px] font-extrabold leading-none tracking-[-0.02em]">{P.l}</span>{p.was != null && <PrecioAntes t={v.antes(p)} es={v.es} tachado />}</div>
        </div>
      </button>
      {puede ? <Button variant="soft" size="md" onClick={(e: MouseEvent) => v.abrir(p.id, e)}>{v.E2("Agregar", "Add")}</Button>
        : !p.ago && <Button variant="soft" size="md" icon="pin" onClick={(e: MouseEvent) => { stop(e); v.llegar(); }}>{v.E2("Cómo llegar", "Directions")}</Button>}
    </div>
  );
}
const Nota = ({ ic, t }: { ic: string; t: string }) => (
  <div className="flex items-start gap-[11px] rounded-2xl bg-action/[.07] px-3.5 py-[13px]"><span className="grid flex-none pt-px"><Icon name={ic} size={17} color="var(--tl-action)" /></span><span className="flex-1 text-pretty text-[12.5px] font-medium leading-[1.55] text-ink/75">{t}</span></div>
);

/* MER-0b · Un Gratis que llegó a su tope del mes: se dice aquí, con el mismo texto que al pedir; los productos se siguen viendo. */
const MeLleno = ({ v }: { v: Me }) => (v.mp.lleno ? <div data-merc-lleno><Nota ic="info" t={v.E2(`Este mercado no toma más pedidos en línea este mes. Ve directo${v.mp.negocio.telefono ? " o llámalo" : ""}.`, `This market takes no more online orders this month. Walk in${v.mp.negocio.telefono ? " or call" : ""}.`)} /></div> : null);

/* «Tu pedido»: lo que lleva el carrito de este mercado y el estimado. */
export function MeTuPedido({ v }: { v: Me }) {
  const { E2 } = v;
  if (!v.mio || !v.tot.n) return null;
  return (
    <button type="button" data-screen-label="Ficha · tu pedido del mercado" onClick={v.verPedido} className="flex w-full items-center gap-3.5 rounded-[18px] border-[1.5px] border-ink bg-white px-4 py-3.5 text-left">
      <span className="grid h-11 w-11 flex-none place-items-center rounded-[14px] bg-ink"><Icon name="bag" size={20} color="var(--tl-white)" /></span>
      <span className="min-w-0 flex-1">
        <span className="block font-mono text-[9.5px] font-bold tracking-[0.14em] text-action">{`${E2("TU PEDIDO", "YOUR ORDER")} · ${v.tot.n} ${v.tot.n === 1 ? E2("ARTÍCULO", "ITEM") : E2("ARTÍCULOS", "ITEMS")}`}</span>
        <span className="mt-1 block font-display text-[17px] font-extrabold leading-none tracking-[-0.02em]">{`${E2("Estimado ", "Estimate ")}${money(v.tot.est)}`}</span>
        {v.tot.lb > 0 && <span className="mt-1 block text-[12px] font-medium text-ink/60">{E2("Lo que va por peso se cobra al pesar", "By-weight items are charged when weighed")}</span>}
      </span>
      <span className="flex-none text-[13px] font-bold text-action">{E2("Ver", "View")}</span>
    </button>
  );
}

export function MeTab({ v, desk }: { v: Me; desk: boolean }) {
  return (
    <div data-screen-label={desk ? "Ficha · productos · desktop" : "Ficha · productos"} className={desk ? "flex max-w-[760px] flex-col gap-4 pt-6" : "flex flex-col gap-4 px-5 pt-[18px]"}>
      <MeLleno v={v} />
      {v.may && <MayCatalogo v={v.may} desk={desk} />}
      <MeTuPedido v={v} />
      {v.mp.prods.length > 0 && v.notes.slice(0, 4).map(([ic, t]) => <Nota key={t} ic={ic} t={t} />)}
      <div className="flex flex-col gap-[22px]">
        {v.secs.map((sc) => (
          <div key={sc.title}>
            <div className="font-mono text-[11px] font-extrabold tracking-[0.14em] text-ink/60">{sc.title}</div>
            <div className={desk ? "mt-3 grid grid-cols-[repeat(auto-fill,minmax(320px,1fr))] gap-2.5" : "mt-1"}>{sc.items.map((p) => <Fila key={p.id} v={v} p={p} tarjeta={desk} />)}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

/* C-008 · el menú «C» del mercado en la ficha nueva (canvas «Menú con fotos»): chips de sección, «Lo más pedido» con foto, cada producto en su
   tarjeta con foto y +, y en el teléfono la barra negra «Ver pedido». La lógica es la de siempre: el + agrega directo solo lo que va por unidad, sin
   corte ni punto y sin otro mercado en el carrito; lo demás abre la hoja del producto (cuánto, corte, lo que se retiene). «Ver pedido» lleva a
   «Tu pedido» del mercado (pickup o envío, retener el estimado + 10 %, enviar). Sin foto sale el espacio gris del sistema de diseño. */
export function MeMenu({ v, desk }: { v: Me; desk: boolean }) {
  const { E2 } = v;
  const lang = v.es ? "ES" : "EN";
  const enPedido = (id: string) => (v.mio?.lines ?? []).filter((l) => l.item === id).reduce((a, l) => a + l.q, 0);
  const directo = (p: ProdMerc) => v.pod(p) && p.k !== "peso" && !p.grp.length && !v.otroMercado;
  const mas = (p: ProdMerc) => { if (!v.pod(p)) return; const q = enPedido(p.id); if (directo(p)) v.agregar(p, { q: q + 1 }); else v.abrir(p.id); };
  // Con dos líneas del mismo producto (dos cortes) no se adivina cuál: se abre «Tu pedido», donde se quita o se edita cada una.
  const menos = (p: ProdMerc) => { const q = enPedido(p.id); if ((v.mio?.lines ?? []).filter((l) => l.item === p.id).length > 1) v.verPedido(); else if (q > 1 && directo(p)) v.agregar(p, { q: q - 1 }); else v.quitar(p.id); };
  const tags = (p: ProdMerc) => [p.ago ? { label: E2("SE ACABÓ HOY", "SOLD OUT TODAY"), tone: "neutral" } : null,
    p.edad ? { label: p.alcohol ? "21+" : E2("21+ · SOLO EN LA TIENDA", "21+ · IN STORE ONLY"), tone: p.alcohol ? "ink" : "neutral" } : p.tienda ? { label: E2("SOLO EN LA TIENDA", "IN STORE ONLY"), tone: "neutral" } : null,
    !p.ago && v.precio(p).s ? { label: v.precio(p).s, tone: p.k === "peso" ? "signal" : "neutral" } : null, p.ebt && !p.edad ? { label: "EBT", tone: "neutral" } : null].filter(Boolean);
  const [sec, setSec] = useState("all");
  const secs = v.secs.filter((x) => sec === "all" || x.title === sec);
  return (
    <div data-screen-label={desk ? "Ficha · productos · desktop" : "Ficha · productos"} data-menu="c" className={desk ? "flex flex-col gap-5 pt-2" : "flex flex-col gap-4 pt-[18px]"}>
      {v.mp.lleno ? <div className={desk ? "" : "px-5"}><MeLleno v={v} /></div> : null}
      {v.may && <MayCatalogo v={v.may} desk={desk} />}
      <div className={desk ? "" : "px-5"}><MeTuPedido v={v} /></div>
      {v.secs.length > 1 ? (
        <div className={`hs flex gap-2 overflow-x-auto ${desk ? "" : "px-5"}`}>
          {[{ k: "all", l: E2("Todo", "All") }, ...v.secs.map((x) => ({ k: x.title, l: x.title.charAt(0) + x.title.slice(1).toLowerCase() }))].map((c) => (
            <Chip key={c.k} variant={sec === c.k ? "selected" : "filter"} onClick={() => setSec(c.k)}>{c.l}</Chip>))}
        </div>) : null}
      {sec === "all" && v.pop.length ? (
        <div data-screen-label="Ficha · productos · lo más pedido">
          <div className={`font-display text-[18px] font-extrabold leading-none tracking-[-0.03em] ${desk ? "" : "px-5"}`}>{E2("Lo más pedido", "Most ordered")}</div>
          <div className={`hs mt-3 flex gap-2.5 overflow-x-auto pb-1.5 ${desk ? "" : "px-5"}`}>
            {v.pop.map((p) => <MenuTile key={p.id} lang={lang} name={v.nm(p.name)} price={v.precio(p).l} was={p.was != null ? <PrecioAntes t={v.antes(p)} es={v.es} /> : null} image={p.foto ?? undefined} qty={enPedido(p.id)} off={!v.pod(p)} width={156} height={124}
              onOpen={() => v.abrir(p.id)} onPlus={() => mas(p)} onMinus={() => menos(p)} onExpand={() => v.abrir(p.id)} />)}
          </div>
        </div>) : null}
      {secs.map((sc) => (
        <div key={sc.title} className={desk ? "" : "px-5"}>
          <div className="font-display text-[18px] font-extrabold leading-none tracking-[-0.03em]">{sc.title.charAt(0) + sc.title.slice(1).toLowerCase()}</div>
          <div className={desk ? "mt-3 grid grid-cols-[repeat(auto-fill,minmax(320px,1fr))] gap-2.5" : "mt-1 flex flex-col"}>
            {sc.items.map((p) => (
              <div key={p.id} className={desk ? "grid min-w-0" : "mt-2.5 grid min-w-0"}>
                <MenuItemRow lang={lang} card name={v.nm(p.name)} desc={v.nm(p.desc) || undefined} price={v.precio(p).l} was={p.was != null ? <PrecioAntes t={v.antes(p)} es={v.es} /> : null} tags={tags(p)} image={p.foto ?? undefined} qty={enPedido(p.id)} off={!v.pod(p)}
                  onOpen={() => v.abrir(p.id)} onPlus={() => mas(p)} onMinus={() => menos(p)} onExpand={() => v.abrir(p.id)} />
              </div>))}
          </div>
        </div>))}
      {!desk && v.mp.prods.length > 0 ? <div className="flex flex-col gap-3 px-5">{v.notes.slice(0, 4).map(([ic, t]) => <Nota key={t} ic={ic} t={t} />)}</div> : null}
      {!desk ? <MeOrderBar v={v} /> : null}
    </div>
  );
}
/* C-008 · en el teléfono, con algo en el pedido, la barra de abajo pasa a la barra negra «Ver pedido · N productos». */
export function MeOrderBar({ v }: { v: Me }) {
  const { E2 } = v;
  if (v.hoja || v.may?.hoja) return null;
  if (v.may?.C.n) return (
    <div data-screen-label="Ficha · ordenar al por mayor" className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-paper/95 px-4 pb-[calc(16px+env(safe-area-inset-bottom))] pt-3 backdrop-blur-[14px] lg:hidden">
      <OrderBar label={E2("Ordenar", "Order")} sub={E2("AL POR MAYOR", "WHOLESALE")} total={money(v.may.C.sub)} onClick={v.may.ordenar} />
    </div>
  );
  if (!v.mio || !v.tot.n) return null;
  return (
    <div data-screen-label="Ficha · ver pedido del mercado" className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-paper/95 px-4 pb-[calc(16px+env(safe-area-inset-bottom))] pt-3 backdrop-blur-[14px] lg:hidden">
      {v.aviso && <div role="status" className="absolute inset-x-5 -top-12 rounded-[14px] bg-ink px-3.5 py-2.5 text-center text-[12.5px] font-bold text-white">{v.aviso}</div>}
      <OrderBar label={`${E2("Ver pedido", "View order")} · ${v.tot.n} ${v.tot.n === 1 ? E2("producto", "item") : E2("productos", "items")}`}
        sub={v.tot.lb > 0 ? E2("SE COBRA LO QUE PESE", "YOU PAY WHAT IT WEIGHS") : `${v.riel[0]!.k} · ${v.riel[0]!.v}`.toUpperCase()} total={`${E2("Est. ", "Est. ")}${money(v.tot.est)}`} onClick={v.verPedido} />
    </div>
  );
}

/* Lo elegido al abrir la hoja. Producto nuevo: en cada grupo obligatorio de una sola opción va marcada la primera si no cuesta más (como siempre). Al
   editar una línea: solo lo que sigue igual (misma etiqueta y precio); lo demás se vuelve a elegir, nunca se marca otra cosa sola. */
function inicial(p: ConOpciones, l: LineaMerc | null): Record<string, number[]> {
  if (!l) return Object.fromEntries(p.grp.flatMap((g) => { const ix = g.o.findIndex((o) => !o.off); return g.req && g.max === 1 && ix >= 0 && !g.o[ix]!.cents ? [[g.id, [ix]]] : []; }));
  if (l.ch == null) { const E = elegirOpciones(p.name, p.grp, l); return E.ok ? Object.fromEntries(E.ops.map((o) => [o.gid, [o.ix]])) : {}; }
  return Object.fromEntries(p.grp.map((g) => [g.id, (l.ch?.[g.id] ?? []).filter((ix, i) => { const o = g.o[ix]; return !!o && !o.off && l.k?.[g.id]?.[i] === o.es && l.c?.[g.id]?.[i] === o.cents; }).slice(0, g.max)]));
}

type ProdHoja = ConOpciones & { k: string; nota: boolean; foto: string | null };
/* La hoja del producto (la ficha la abre para agregar; «Tu pedido», para editar una línea): ¿cuánto? (estimado por libra) o ¿cuántos?, sus grupos,
   la nota para el mostrador, lo que se retiene y la CTA. */
/* Lo que vale una unidad con lo elegido: la misma cuenta en la hoja de hoy y en la del diseño nuevo. */
export const unidadMerc = (p: { grp: GrupoMerc[] }, sel: Record<string, number[]>, base: number) => base + p.grp.reduce((a, g) => a + (sel[g.id] ?? []).reduce((x, i) => x + (g.o[i]?.cents ?? 0), 0), 0);
export function HojaMerc({ es, p, linea, puede, foto, precio, descr, tags, noPuede, pieIzq, pieNo, aviso, avisoCaja, otro, cta, onOk, onClose, cantidades, unidadDe }: {
  es: boolean; p: ProdHoja; linea: LineaMerc | null; puede: boolean; foto: string | null; precio: ReactNode; descr?: string; tags?: string[]; noPuede?: ReactNode; pieIzq?: ReactNode; pieNo?: ReactNode;
  aviso?: string | null; avisoCaja?: string | null; otro?: boolean; cta: string; onOk: (x: Omit<LineaMerc, "item">) => void; onClose: () => void;
  cantidades?: number[]; unidadDe?: (q: number) => number; // P-3 · por caja: desde el mínimo y con el precio del escalón
}) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), nm = (b: { es: string; en: string }) => (es ? b.es : b.en || b.es);
  const peso = p.k === "peso", base = cantidades ?? QTY[p.k as ProdMerc["k"]] ?? QTY.unid, QS = linea && !base.includes(linea.q) ? [...base, linea.q].sort((a, b) => a - b) : base;
  const [q, setQ] = useState(linea?.q ?? QS[0]!), [sel, setSel] = useState(() => inicial(p, linea)), [nota, setNota] = useState(linea?.nota ?? "");
  const grupos = p.grp.filter((g) => g.o.some((o) => !o.off));
  const unit = unidadMerc(p, sel, unidadDe ? unidadDe(q) : p.cents), total = unit * q;
  const titulo = (g: GrupoMerc) => (/^corte$/i.test(g.name.es) ? E2("¿Cómo lo quieres?", "How do you want it?") : /^punto$/i.test(g.name.es) ? E2("¿De qué punto?", "How ripe?") : nm(g.name));
  const faltan = grupos.filter((g) => g.req && !(sel[g.id] ?? []).length);
  const n = p.nota ? notaLinea(nota) : null;
  const elegir = (g: GrupoMerc, ix: number) => setSel((s) => { const c = s[g.id] ?? []; const nx = c.includes(ix) ? (g.req && g.max === 1 ? c : c.filter((x) => x !== ix)) : g.max === 1 ? [ix] : c.length < g.max ? [...c, ix] : c; return { ...s, [g.id]: nx }; });
  const ok = () => {
    const ch = Object.fromEntries(p.grp.flatMap((g) => (sel[g.id]?.length ? [[g.id, [...sel[g.id]!].sort((a, b) => a - b)]] : [])));
    const de = <T,>(f: (o: GrupoMerc["o"][number]) => T) => Object.fromEntries(p.grp.flatMap((g) => (ch[g.id] ? [[g.id, ch[g.id]!.map((i) => f(g.o[i]!))]] : [])));
    onOk({ q, ch, k: de((o) => o.es), c: de((o) => o.cents), ...(n?.ok && n.nota ? { nota: n.nota } : {}) });
  };
  const pay = peso ? E2(`Es un estimado: pesa distinto cada pieza. Se retiene ${money(Math.round(total * 1.1))} y se cobra lo que pese, con la foto de la balanza.`, `This is an estimate: each piece weighs differently. ${money(Math.round(total * 1.1))} is held and you pay what it weighs, with the scale photo.`)
    : E2("Precio del estante. Si no hay, te preguntan antes de cambiarlo.", "Shelf price. If it is out, they ask before swapping.");
  const tCuanto = peso ? E2("¿Cuánto? · estimado", "How much? · estimate") : E2("¿Cuántos?", "How many?");
  return (
    <div data-screen-label="Producto · Mercados" className="fixed inset-0 z-[60]">
      <div onClick={onClose} className="absolute inset-0 bg-ink/50" />
      <div role="dialog" aria-modal="true" aria-label={nm(p.name)} className="absolute inset-x-0 bottom-0 top-[60px] flex flex-col overflow-hidden rounded-t-[26px] bg-white lg:inset-auto lg:left-1/2 lg:top-1/2 lg:max-h-[86vh] lg:w-[560px] lg:-translate-x-1/2 lg:-translate-y-1/2 lg:rounded-[26px]">
        <div className="flex-1 overflow-y-auto">
          {/* Sin foto no se deja un bloque gris: solo el botón de cerrar. */}
          <div className={foto ? "relative h-[190px] flex-none bg-photo-bg" : "relative h-[50px] flex-none"} style={foto ? fondo(foto, 540) : undefined}>
            <button type="button" aria-label={E2("Cerrar", "Close")} onClick={onClose} className={`absolute right-3.5 top-3.5 grid h-9 w-9 place-items-center rounded-xl ${foto ? "bg-white/[.94]" : "bg-ink/[.06]"}`}><Icon name="close" size={15} strokeWidth={2.4} /></button>
          </div>
          <div className="flex flex-col gap-4 px-5 pb-6 pt-[18px]">
            <div>
              <div className="font-display text-[22px] font-extrabold leading-[1.15] tracking-[-0.035em]">{nm(p.name)}</div>
              <div className="mt-[9px] flex flex-wrap items-center gap-2.5">{precio}</div>
              {descr && <p className="mt-2.5 text-pretty text-[13px] leading-[1.6] text-ink/65">{descr}</p>}
              {tags && <Lleva tags={tags} contiene es={es} />}
            </div>
            {avisoCaja && <div role="alert" className="rounded-[14px] bg-danger/[.08] px-3.5 py-3 text-[12.5px] font-semibold text-danger">{avisoCaja}</div>}
            {puede ? <>
              <div>
                <div className="flex items-baseline justify-between"><div className="text-[14.5px] font-extrabold">{tCuanto}</div><div className={K}>{E2("ELIGE 1", "CHOOSE 1")}</div></div>
                <div role="radiogroup" aria-label={tCuanto} className="mt-2 flex flex-col gap-2">
                  {QS.map((x) => (
                    <button key={x} type="button" role="radio" aria-checked={q === x} onClick={() => setQ(x)} className={`flex items-center gap-3 rounded-[14px] px-3.5 py-3 text-left ${q === x ? "border-[1.5px] border-ink" : "border border-ink/10"}`}>
                      <span className={`box-border h-5 w-5 flex-none rounded-full ${q === x ? "border-[6px] border-ink" : "border-[1.5px] border-ink/25"}`} />
                      <span className="min-w-0 flex-1 text-[13.5px] font-bold">{peso ? `${x} lb` : String(x)}</span><span className="text-[12.5px] font-semibold text-ink/60">{`${money((unidadDe ? unidadDe(x) + unit - unidadDe(q) : unit) * x)}${peso ? E2(" aprox.", " approx.") : ""}`}</span>
                    </button>))}
                </div>
              </div>
              {grupos.map((g) => {
                const cur = sel[g.id] ?? [], vivas = g.o.map((o, i) => [o, i] as const).filter(([o]) => !o.off), multi = g.max > 1 || !g.req;
                return (
                  <div key={g.id} role="group" aria-label={titulo(g)} className="grid">
                    <OptionGroup title={titulo(g)} multi={multi} required={g.req} done={g.req && cur.length > 0} reqLabel={E2("OBLIGATORIO", "REQUIRED")} doneLabel={E2("LISTO", "DONE")}
                      meta={g.req ? (g.max > 1 ? E2(`ELIGE HASTA ${g.max}`, `CHOOSE UP TO ${g.max}`) : E2("ELIGE 1", "CHOOSE 1")) : E2(`OPCIONAL · HASTA ${g.max}`, `OPTIONAL · UP TO ${g.max}`)}
                      options={vivas.map(([o, i]) => ({ label: nm(o), price: masOpcion(o.cents, peso), selected: cur.includes(i), disabled: g.max > 1 && !cur.includes(i) && cur.length >= g.max }))}
                      onToggle={(j: number) => elegir(g, vivas[j]![1])} />
                  </div>);
              })}
              {p.nota && (
                <div className="border-t border-ink/[.08] pt-[18px]">
                  <div className="text-[15px] font-bold">{E2("Nota para el mostrador", "Note for the counter")}</div>
                  <textarea value={nota} onChange={(e) => setNota(e.target.value)} rows={2} maxLength={NOTA_LINEA_MAX} aria-label={E2("Nota para el mostrador", "Note for the counter")} placeholder={E2("Ej.: sin hueso, en trozos chicos", "E.g. boneless, in small pieces")}
                    className="mt-2.5 box-border w-full resize-none rounded-[14px] border border-ink/[.12] bg-white px-3.5 py-3 text-[13px] font-medium leading-[1.5] text-ink outline-none" />
                  <div className="mt-1 flex items-start justify-between gap-3">
                    {/* La nota que no vale apaga «Agregar»: su porqué se trae a la vista aunque se esté escribiendo (lib/ver-aviso.ts). */}
                    {n && !n.ok ? <span key="mal" role="status" data-bajo-campo="" ref={verAviso} className="text-[12px] font-semibold text-danger">{nm(n.msg)}</span> : <span role="status" />}
                    <span className="flex-none font-mono text-[9.5px] font-semibold text-ink/60">{nota.length} / {NOTA_LINEA_MAX}</span>
                  </div>
                </div>)}
              <div className="rounded-2xl bg-paper px-3.5 py-3 text-pretty text-[12.5px] font-medium leading-[1.55] text-ink/75">{pay}{otro ? E2(" Tienes un pedido en otro mercado; si agregas aquí, se reemplaza.", " You have an order at another market; adding here replaces it.") : ""}</div>
            </> : noPuede}
          </div>
        </div>
        {aviso && <div role="status" className="mx-4 mb-2 rounded-[13px] bg-ink px-3.5 py-[11px] text-[12.5px] font-bold text-white">{aviso}</div>}
        {/* 9t · Con el corazón, la cifra va sin «aprox.» (ya dice ESTIMADO arriba): así «Agregar al pedido» cabe a 390. */}
        <div className="flex flex-none items-center gap-3 border-t border-ink/[.08] bg-white px-4 pb-[22px] pt-3 lg:pb-4">
          {pieIzq}
          {puede && <div className="flex-none pl-1"><div className="font-mono text-[9px] font-semibold tracking-[0.12em] text-ink/60">{peso ? E2("ESTIMADO", "ESTIMATE") : "TOTAL"}</div><div data-total-linea className="mt-1 font-display text-[19px] font-extrabold leading-none tracking-[-0.02em]">{money(total)}</div></div>}
          <div className="flex min-w-0 flex-1">{puede ? <Button block icon="bag" disabled={faltan.length > 0 || (!!n && !n.ok)} onClick={ok}>{faltan.length === 1 ? `${E2("Elige: ", "Choose: ")}${nm(faltan[0]!.name).toLowerCase()}` : faltan.length ? E2(`Elige ${faltan.length} opciones`, `Choose ${faltan.length} options`) : cta}</Button> : pieNo}</div>
        </div>
      </div>
    </div>
  );
}

export function MeHoja({ v }: { v: Me }) {
  const { mp, E2, nm } = v;
  const p = v.hoja ? mp.prods.find((x) => x.id === v.hoja) : undefined;
  if (!p) return null;
  const P = v.precio(p), puede = v.pod(p);
  const corazon = (
          <CorazonGuardar etiqueta={E2("Guardar producto", "Save product")} guardado={v.guardado(p.id)} onClick={() => v.guardar(p.id)} />
  );
  return (
    <HojaMerc key={p.id} es={v.es} p={p} linea={null} puede={puede} foto={p.foto ?? mp.negocio.foto} descr={nm(p.desc)} tags={p.tags} onClose={v.cerrar} onOk={(x) => v.agregar(p, x)} cta={E2("Agregar al pedido", "Add to order")}
      precio={<><span className="font-display text-[17px] font-extrabold leading-none tracking-[-0.02em]">{P.l}</span>{p.was != null && <PrecioAntes t={v.antes(p)} es={v.es} tachado />}{P.s && <span className="font-mono text-[10px] font-semibold tracking-[0.06em] text-ink/60">{P.s}</span>}</>}
      noPuede={<Nota ic={p.edad ? "shield" : "store"} t={p.ago ? E2("Se acabó hoy. Vuelve mañana.", "Sold out today. Back tomorrow.") : p.edad && !p.alcohol ? E2("21+ con ID: se compra en la tienda. No se pide por la app.", "21+ with ID: bought in store. Not ordered in the app.") : !v.ord ? E2("Este mercado no toma pedidos en To’Latino: ve directo.", "This market does not take To’Latino orders: walk in.") : E2("Solo en la tienda: no se pide por la app.", "In store only: not ordered in the app.")} />}
      otro={v.otroMercado} aviso={v.avisoG} pieIzq={corazon}
      pieNo={<Button block icon="pin" onClick={v.llegar}>{E2("Cómo llegar", "Directions")}</Button>} />
  );
}

export function MeResumen({ v, desk, onAll }: { v: Me; desk: boolean; onAll?: () => void }) {
  const { E2, h, mp } = v;
  const [fq, setFq] = useState<number | null>(null);
  const FQ: [string, string][] = [[E2("¿Cómo se cobra lo que va por peso?", "How are by-weight items charged?"), E2("Se retiene el estimado + 10 %. Lo pesan, te mandan la foto de la balanza y se cobra el peso real. El resto se libera en 3–5 días.", "The estimate + 10% is held. They weigh it, send the scale photo and charge the real weight. The rest is released in 3–5 days.")],
    [E2("¿Y si algo no hay?", "What if something is out?"), E2("Te preguntan antes de cambiarlo por otro. Si no contestas en 10 minutos, lo quitan y no se cobra.", "They ask before swapping. If you do not answer in 10 minutes, it is removed and not charged.")],
    [E2("¿Aceptan EBT?", "Do they take EBT?"), h.ebt ? E2("Sí, en la tienda. Los pedidos de la app no se pagan con EBT. El EBT no cubre comida caliente, alcohol, tabaco, limpieza ni comida de mascotas.", "Yes, in store. App orders are not paid with EBT. EBT does not cover hot food, alcohol, tobacco, cleaning items or pet food.") : E2("No.", "No.")],
    ...(mp.edad21 ? [[E2("¿Piden identificación?", "Do they ask for ID?"), mp.prods.some((p) => p.alcohol) ? E2("Sí: el alcohol, el tabaco y el vape son 21+. Para el alcohol confirmas tu edad al pagar y muestras tu identificación al recibirlo; el tabaco y el vape se compran en la tienda.", "Yes: alcohol, tobacco and vape are 21+. For alcohol you confirm your age when you pay and show ID when you receive it; tobacco and vape are bought in store.") : E2("Sí: licor, cerveza, tabaco y vape son 21+ con ID y se compran en la tienda.", "Yes: liquor, beer, tobacco and vape are 21+ with ID and bought in store.")] as [string, string]] : [])];
  const pasos = [E2("Agregas lo que quieres; por libra es un estimado.", "Add what you want; by the pound is an estimate."), E2("Se retiene el estimado + 10 %. No se cobra todavía.", "The estimate + 10% is held. Nothing is charged yet."),
    E2("Lo pesan y te mandan la foto de la balanza. Si algo no hay, te preguntan.", "They weigh it and send the scale photo. If something is out, they ask."), E2("Se cobra lo que pesó y se libera el resto.", "You pay what it weighed and the rest is released.")];
  // P-3 · Un mayorista que solo vende por caja no enseña la balanza ni cómo se cobra por peso.
  if (v.may && !mp.prods.length) return (
    <div className="flex flex-col gap-3" data-screen-label="Resumen · al por mayor">
      <div className="flex items-baseline justify-between gap-3">
        <div className="font-display text-[18px] font-extrabold leading-[1.1] tracking-[-0.03em] lg:text-[24px] lg:tracking-[-0.035em]">{E2("Al por mayor", "Wholesale")}</div>
        {onAll && <button type="button" onClick={onAll} className="inline-flex min-h-11 items-center text-[12.5px] font-bold text-action">{E2("Ver productos", "See products")}</button>}
      </div>
      <MayCondiciones cat={v.may.cat} es={v.es} />
      {mp.lleno ? <MeLleno v={v} /> : <div className="flex max-w-[420px]"><Button block icon="bag" onClick={v.may.C.n ? v.may.ordenar : onAll}>{E2("Ordenar", "Order")}</Button></div>}
    </div>
  );
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <div className="font-display text-[18px] font-extrabold leading-[1.1] tracking-[-0.03em] lg:text-[24px] lg:tracking-[-0.035em]">{E2("Productos", "Products")}</div>
        {onAll && <button type="button" onClick={onAll} className="inline-flex min-h-11 items-center text-[12.5px] font-bold text-action">{E2("Ver productos", "See products")}</button>}
      </div>
      <div className="mt-3 flex flex-col gap-3"><MeLleno v={v} /><MeTuPedido v={v} /></div>
      <div data-screen-label={desk ? "Resumen desktop · productos" : "Resumen · productos"} className={desk ? "mt-4 grid grid-cols-[repeat(auto-fill,minmax(320px,1fr))] gap-2.5" : "mt-1.5"}>
        {v.top.map((p) => <Fila key={p.id} v={v} p={p} tarjeta={desk} />)}
      </div>
      <div className="mt-6 flex flex-col gap-4">
        <div data-screen-label="Resumen · ¿lo pesan delante de ti?" className="rounded-[18px] border border-ink/[.08] bg-white p-4">
          <div className="flex items-start gap-3">
            <span className="grid h-11 w-11 flex-none place-items-center rounded-[14px] bg-signal/[.16]"><Icon name="scale" size={20} color="var(--tl-open-text)" /></span>
            <div className="min-w-0 flex-1">
              <div className={K}>{E2("¿LO PESAN DELANTE DE TI?", "IS IT WEIGHED IN FRONT OF YOU?")}</div>
              <div className="mt-1.5 text-[15px] font-extrabold leading-[1.3]">{h.pesa ? E2("Sí: la balanza está de frente al cliente", "Yes: the scale faces the customer") : E2("Pregunta en el mostrador", "Ask at the counter")}</div>
              {v.ord && <div className="mt-1 text-[12.5px] font-medium text-ink/60">{E2("En pedidos: foto de la balanza en cada artículo por peso.", "On orders: a scale photo for every by-weight item.")}</div>}
            </div>
          </div>
        </div>
        {v.ord && (
          <div data-screen-label="Resumen · cómo se cobra lo que va por peso">
            <div className="font-display text-[16px] font-extrabold tracking-[-0.02em]">{E2("Cómo se cobra lo que va por peso", "How by-weight items are charged")}</div>
            <div className="mt-2.5 flex flex-col gap-2.5">{pasos.map((p, i) => (
              <div key={p} className="flex items-start gap-3"><span className="grid h-6 w-6 flex-none place-items-center rounded-full bg-ink font-mono text-[11px] font-bold text-white">{i + 1}</span><span className="flex-1 text-pretty pt-0.5 text-[13px] font-medium leading-[1.5] text-ink/75">{p}</span></div>))}</div>
          </div>)}
        {(mp.pro || mp.ord) && (
          <div data-screen-label="Resumen · preguntas del mercado" className="rounded-[18px] border border-ink/[.08] bg-white px-4">
            {FQ.map(([q, a], i) => (
              <div key={q} className={i ? "border-t border-ink/[.06]" : ""}>
                <button type="button" aria-expanded={fq === i} onClick={() => setFq(fq === i ? null : i)} className="flex w-full items-center justify-between gap-3 py-3.5 text-left text-[13.5px] font-bold">{q}<span style={{ transform: `rotate(${fq === i ? 180 : 0}deg)` }}><Icon name="chevronDown" size={15} /></span></button>
                {fq === i && <div className="pb-3.5 text-pretty text-[13px] font-medium leading-[1.55] text-ink/70">{a}</div>}
              </div>))}
          </div>)}
      </div>
    </div>
  );
}
export function MeRiel({ v, onCta }: { v: Me; onCta: () => void }) {
  const { E2 } = v, may = v.mp.lleno ? null : v.may;
  if (may) return (
    <div data-screen-label="Ficha · pedido al por mayor · columna" className="flex flex-col gap-4 rounded-[22px] border border-ink/10 bg-white p-[22px] shadow-[0_24px_48px_-34px_rgba(11,14,18,.45)]">
      <div className="font-display text-[26px] font-extrabold leading-none tracking-[-0.04em]">{may.C.n ? money(may.C.sub) : E2("Pide por caja", "Order by the case")}</div>
      <div className="grid grid-cols-3 gap-2">{v.riel.map((m) => <div key={m.k} className="min-w-0 rounded-[14px] bg-paper px-2.5 py-[11px]"><div className="font-mono text-[8.5px] font-bold tracking-[0.1em] text-ink/60">{m.k}</div><div className="mt-1.5 text-[12.5px] font-bold leading-[1.3]">{m.v}</div></div>)}</div>
      <div className="flex"><Button icon="bag" block onClick={may.C.n ? may.ordenar : onCta}>{E2("Ordenar", "Order")}</Button></div>
    </div>
  );
  return (
    <div data-screen-label="Ficha · pedido del mercado · columna" className="flex flex-col gap-4 rounded-[22px] border border-ink/10 bg-white p-[22px] shadow-[0_24px_48px_-34px_rgba(11,14,18,.45)]">
      <div className="font-display text-[26px] font-extrabold leading-none tracking-[-0.04em]">{v.mio && v.tot.n ? `${E2("Estimado ", "Estimate ")}${money(v.tot.est)}` : v.ord ? E2("Pide para recoger", "Order for pickup") : E2("Ve directo", "Walk in")}</div>
      <MeLleno v={v} />
      <div className="grid grid-cols-3 gap-2">
        {v.riel.map((m) => <div key={m.k} className="min-w-0 rounded-[14px] bg-paper px-2.5 py-[11px]"><div className="font-mono text-[8.5px] font-bold tracking-[0.1em] text-ink/60">{m.k}</div><div className="mt-1.5 text-[12.5px] font-bold leading-[1.3]">{m.v}</div></div>)}
      </div>
      <div className="text-pretty text-[12.5px] font-medium leading-[1.55] text-ink/60">{`${v.linea}${v.ord ? E2(" Pides aquí; se cobra lo que pesó.", " Order here; you pay what it weighed.") : ""}`}</div>
      <div className="flex">{v.ord ? (v.mio && v.tot.n ? <Button icon="bag" block onClick={v.verPedido}>{E2("Ver pedido", "View order")}</Button> : <Button icon="bag" block onClick={onCta}>{E2("Ordenar", "Order")}</Button>) : <Button icon="pin" block onClick={v.llegar}>{E2("Cómo llegar", "Directions")}</Button>}</div>
    </div>
  );
}
export function MeBarra({ v, onCta }: { v: Me; onCta: () => void }) {
  const { E2 } = v;
  if (v.hoja || v.may?.hoja) return null;
  const may = v.mp.lleno ? null : v.may;
  if (may) return (
    <div data-screen-label="Ficha · barra del mayorista" className="fixed inset-x-0 bottom-0 z-30 flex items-center gap-3 border-t border-line bg-paper/95 px-5 pb-[22px] pt-[13px] backdrop-blur-[14px] lg:hidden">
      <div className="min-w-0 flex-1"><div className="font-display text-[18px] font-extrabold leading-none tracking-[-0.02em]">{may.C.n ? money(may.C.sub) : E2("Al por mayor", "Wholesale")}</div>
        <div className="mt-1.5 truncate font-mono text-[9.5px] font-semibold tracking-[0.08em] text-ink/60">{(may.cat.minimo ? E2(`Mínimo ${money(may.cat.minimo)}`, `Minimum ${money(may.cat.minimo)}`) : E2("Por caja", "By the case")).toUpperCase()}</div></div>
      <Button icon="bag" onClick={may.C.n ? may.ordenar : onCta}>{E2("Ordenar", "Order")}</Button>
    </div>
  );
  const hay = !!v.mio && v.tot.n > 0;
  return (
    <div data-screen-label="Ficha · barra del mercado" className="fixed inset-x-0 bottom-0 z-30 flex items-center gap-3 border-t border-line bg-paper/95 px-5 pb-[22px] pt-[13px] backdrop-blur-[14px] lg:hidden">
      {v.aviso && <div role="status" className="absolute inset-x-5 -top-12 rounded-[14px] bg-ink px-3.5 py-2.5 text-center text-[12.5px] font-bold text-white">{v.aviso}</div>}
      <div className="min-w-0 flex-1">
        <div className="font-display text-[18px] font-extrabold leading-none tracking-[-0.02em]">{hay ? `${E2("Estimado ", "Estimate ")}${money(v.tot.est)}` : v.ord ? E2("Pide para recoger", "Order for pickup") : E2("Ve directo", "Walk in")}</div>
        <div className="mt-1.5 truncate font-mono text-[9.5px] font-semibold tracking-[0.08em] text-ink/60">{`${v.riel[0]!.k} · ${v.riel[0]!.v}`.toUpperCase()}</div>
      </div>
      {v.ord ? <Button icon="bag" onClick={hay ? v.verPedido : onCta}>{hay ? E2("Ver pedido", "View order") : E2("Ordenar", "Order")}</Button> : <Button icon="pin" onClick={v.llegar}>{E2("Cómo llegar", "Directions")}</Button>}
    </div>
  );
}
