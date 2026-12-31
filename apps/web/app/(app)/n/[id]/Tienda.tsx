"use client";
/* Ficha · Tienda (diseño neg-hogar-book.js / neg-auto-book.js › V.shop y la pestaña «Ficha · tienda» del prototipo): la
   nota de cómo se aparta; en gomas, los filtros «Para tu …», medidas, nuevas y usadas; la cuadrícula con foto, etiqueta
   (RENTA · NUEVA · USADA), precio, cuántos quedan y «Apartar». Lo que se renta va a Rentar (4f-2); lo que se vende abre la
   hoja del artículo (TLTiendaL.sheetVals: ¿cuántos?, «Apartar no cobra nada…») y entra a Tu apartado (el apartado de
   Tiendas, 4f-3). La tarjeta «Tu apartado» y la barra llevan a /n/{id}/apartar. */
import * as UI from "@tolatino/ui";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ComponentType } from "react";
import type { ArticuloVenta } from "@/lib/apartados";
import type { ArticuloRenta } from "@/lib/rentas";
import type { ArticuloLocal, VitrinaTienda } from "@/lib/tienda-vitrina";
import { cuotas, type ReglaPlan } from "@/lib/layaway-comun";
import { PrecioAntes } from "./PrecioAntes";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { CorazonGuardar, useGuardados } from "./Corazon";
import { fotoFondo } from "@tolatino/ui";
import { CamposEncargo, diasAntes, etiquetasEncargo, minimoTexto, unidad } from "./encargo";
import { diaTexto, leerCampos } from "@/lib/encargos-comun";

type N = "Button" | "Tag" | "Chip" | "Icon" | "OptionGroup" | "DepositNote" | "ReservationCard" | "QtyStepper";
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { Button, Tag, Chip, Icon, OptionGroup, DepositNote, ReservationCard, MenuTile, MenuItemRow, OrderBar, QtyStepper } = UI as unknown as Record<N | "MenuTile" | "MenuItemRow" | "OrderBar", ComponentType<any>>;
import { usd as dinero } from "@/lib/dinero-comun";
// P-2 · c: lo personalizado de un artículo por encargo, por campo (el texto, o el id de la foto). Dos personalizaciones distintas son dos líneas.
export type Carrito = { item: string; qty: number; v?: string; c?: Record<string, string> }[];
export const llaveLinea = (l: { item: string; v?: string; c?: Record<string, string> }) => `${l.item}:${l.v ?? ""}${l.c && Object.keys(l.c).length ? `:${JSON.stringify(l.c)}` : ""}`;
/* Un encargo de Tiendas lleva hasta 20 por línea (el servidor decide: lib/apartados-encargo.ts MAX_QTY_ENCARGO). */
const MAX_ENCARGO = 20;
const MAX_LINEAS_CARRITO = 10;
export const claveCarrito = (negocio: string) => `tl-apartado-${negocio}`;
export function leerCarrito(negocio: string): Carrito { try { const x = JSON.parse(localStorage.getItem(claveCarrito(negocio)) ?? "[]"); return Array.isArray(x) ? x.filter((l) => typeof l?.item === "string" && Number.isInteger(l?.qty) && (l.v === undefined || typeof l.v === "string")).slice(0, 10) : []; } catch { return []; } }
export function guardarCarrito(negocio: string, c: Carrito) { try { if (c.length) localStorage.setItem(claveCarrito(negocio), JSON.stringify(c)); else localStorage.removeItem(claveCarrito(negocio)); } catch { /* sin almacenamiento: el carrito vive en la pantalla */ } }
type Mia = { abiertos: { numero: string; st: string; n: number; tot: number; encargo?: string | null }[]; goma: { modelo: string; size: string } | null; pagoLinea?: boolean; encargos?: boolean };

/* Una línea del carrito sigue valiendo si el artículo sigue a la venta y, si tiene tallas, la talla existe. */
/* 24 dic (TIE-0) · Cuántos quedan de una línea del carrito (0 = se agotó después de agregarla). El servidor lo vuelve a mirar al enviar. */
export const quedanDe = (V: ArticuloVenta[], l: { item: string; v?: string }): number => { const a = V.find((x) => x.id === l.item); return Math.max(0, (l.v ? a?.tallas.find((t) => t.id === l.v)?.quedan : a?.quedan) ?? 0); };
export const lineaValida = (V: ArticuloVenta[], l: { item: string; v?: string }) => { const a = V.find((x) => x.id === l.item); return !!a && !a.sinTasa && (a.tallas.length ? a.tallas.some((t) => t.id === l.v) : !l.v); };
/* C-008 · `c`: el menú «C» de la ficha nueva para las Tiendas (canvas «Menú con fotos»): «Lo más pedido» (`pop`, de verdad: lo que el negocio fija y lo
   más apartado en 30 días), cada artículo en su tarjeta con foto y +, y en el teléfono la barra negra «Ver lo que apartas». El + aparta directo lo que
   no tiene talla ni va en plan; lo demás abre la hoja de siempre. «Ver lo que apartas» lleva al apartado de siempre (pagas al recoger). */
/* TIE-1 · El botón de una tienda en su ficha, según su subcategoría (lib/tienda-vitrina.ts › cta): «Llamar» donde se va a preguntar, «Ver la tienda» en las demás.
   En el teléfono, la barra de abajo; en la computadora, la tarjeta de la derecha (las mismas piezas que Servicios: OfBarra y OfRiel). */
export const desdeTienda = (t: { V: ArticuloVenta[]; local?: VitrinaTienda | null }): number | null => { const p = [...t.V.map((x) => x.precio), ...(t.local?.arts ?? []).map((x) => x.precio)].filter((x) => x > 0); return p.length ? Math.min(...p) : null; };
export function BarraTienda({ cta, es, tel, desde, desk = false, onVer, onLlamar }: { cta: "llamar" | "ver"; es: boolean; tel: string | null; desde: number | null; desk?: boolean; onVer: () => void; onLlamar: () => void }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), m = /^\+?1?(\d{3})(\d{3})(\d{4})$/.exec((tel ?? "").replace(/[\s().-]/g, ""));
  const titulo = desde ? `${E2("Desde ", "From ")}${dinero(desde)}` : E2("La tienda", "The store");
  const sub = cta === "llamar" ? (m ? `(${m[1]}) ${m[2]}-${m[3]}` : tel ?? "") : E2("PRECIOS A LA VISTA", "PRICES LISTED");
  const boton = <Button icon={cta === "llamar" ? "phone" : "bag"} block={desk} onClick={cta === "llamar" ? onLlamar : onVer}>{cta === "llamar" ? E2("Llamar", "Call") : E2("Ver la tienda", "See the store")}</Button>;
  if (desk) return (
    <div data-screen-label="Ficha · Tienda · columna" className="flex flex-col gap-4 rounded-[22px] border border-ink/10 bg-white p-[22px] shadow-[0_24px_48px_-34px_rgba(11,14,18,.45)]">
      <div><div className="font-display text-[30px] font-extrabold leading-none tracking-[-0.04em]">{titulo}</div><div className="mt-2 font-mono text-[9.5px] font-semibold tracking-[0.08em] text-ink/60">{sub}</div></div>
      <div className="flex">{boton}</div>
      {cta === "llamar" ? <div className="grid"><Button variant="secondary" block onClick={onVer}>{E2("Ver precios", "See prices")}</Button></div> : null}
    </div>
  );
  return (
    <div data-screen-label="Ficha · barra de la tienda" className="fixed inset-x-0 bottom-0 z-30 flex items-center gap-3 border-t border-line bg-paper/95 px-5 pb-[calc(22px+env(safe-area-inset-bottom))] pt-[13px] backdrop-blur-[14px] lg:hidden">
      <div className="min-w-0 flex-1"><div className="font-display text-[18px] font-extrabold leading-none tracking-[-0.02em]">{titulo}</div><div className="mt-1.5 truncate font-mono text-[9.5px] font-semibold tracking-[0.08em] text-ink/60">{sub}</div></div>
      {boton}
    </div>
  );
}
export type PropsTienda = { L: ArticuloRenta[]; V: ArticuloVenta[]; negocio: string; es: boolean; mia: Mia; auto: boolean; tienda?: boolean; horas: number; plan?: ReglaPlan | null; c?: boolean; pop?: string[]; guardados?: string[]; sesion?: boolean; abrirInicial?: string; local?: VitrinaTienda | null };
/* 30 dic (MG) · La vitrina sin dibujo: el carrito, los filtros, la hoja abierta y lo que se dice. La pintan TiendaTab (la de siempre) y limpio/PestTienda.tsx (interruptor cliente.limpio). */
export function useTienda({ L, V, negocio, es, mia, auto, tienda = false, horas, plan = null, guardados, sesion = false, abrirInicial, local = null }: PropsTienda) {

  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), router = useRouter(), nm = (b: { es: string; en: string }) => (es ? b.es : b.en || b.es);
  const [carro, setCarro] = useState<Carrito>([]), [hoja, setHoja] = useState<ArticuloVenta | null>(null), [qi, setQi] = useState(0), [ti, setTi] = useState<number | null>(null);
  const gomas = V.some((x) => x.size), [fSize, setFSize] = useState<"mine" | "all">(mia.goma && gomas ? "mine" : "all"), [fCond, setFCond] = useState<"all" | "n" | "u">("all");
  useEffect(() => { setCarro(leerCarrito(negocio).filter((l) => lineaValida(V, l))); }, [negocio, V]);
  // P-2 · Lo que se personaliza en la hoja de un artículo por encargo (CamposEncargo): valores, error bajo su campo y la foto subiendo.
  const [campos, setCampos] = useState<Record<string, string>>({}), [campoErr, setCampoErr] = useState<{ campo: string; msg: string } | null>(null), [subiendo, setSubiendo] = useState(false);
  const tomaEnc = !!mia.encargos, esEnc = (id: string) => !!V.find((x) => x.id === id)?.encargo;
  const hayEnc = carro.some((l) => esEnc(l.item));
  // 9t · Productos guardados (./Corazon): sin sesión, a entrar y de vuelta a la hoja de ese artículo (?tab=shop&producto=); el aviso, abajo de la hoja.
  const gd = useGuardados(guardados, sesion, (id) => `/n/${negocio}?tab=shop&producto=${id}`, es), [avisoG, setAvisoG] = useState<string | null>(null);
  const guardar = (id: string) => { void gd.cambiar(id).then((x) => { if (x) { setAvisoG(x); setTimeout(() => setAvisoG(null), 2600); } }); };
  const mine = fSize === "mine" && mia.goma;
  const ventas = V.filter((x) => !x.size || ((!mine || x.size === mia.goma!.size) && (fCond === "all" || x.cond === fCond)));
  const sinGoma = gomas && !ventas.some((x) => x.size);
  // Lo que se agotó después de agregarlo no cuenta en la barra; «Tu apartado» dice cuál es.
  const carroHay = carro.filter((l) => quedanDe(V, l) > 0), nC = carroHay.reduce((s, l) => s + l.qty, 0), totC = carroHay.reduce((s, l) => s + (V.find((x) => x.id === l.item)?.precio ?? 0) * l.qty, 0);
  // Lo que va en plan se aparta solo (con su acuerdo): al agregarlo se quita lo demás, y al revés.
  const esPlan = (id: string) => V.find((x) => x.id === id)?.k === "plan";
  const agregar = (a: ArticuloVenta, q: number, v?: string, cp?: Record<string, string>) => { const n = { item: a.id, qty: q, ...(v ? { v } : {}), ...(cp && Object.keys(cp).length ? { c: cp } : {}) }; const c = [...carro.filter((l) => llaveLinea(l) !== llaveLinea(n) && esPlan(l.item) === (a.k === "plan") && a.k !== "plan"), n];
    // TIE-0 · Un apartado lleva hasta 10 artículos distintos (MAX_LINEAS, lib/apartados.ts): el 11 no entra y se dice; antes borraba el primero callado.
    if (c.length > MAX_LINEAS_CARRITO) { setAvisoG(E2("Un apartado lleva hasta 10 artículos distintos. Quita uno o manda este primero.", "A hold takes up to 10 different items. Remove one or send this one first.")); setTimeout(() => setAvisoG(null), 3600); return; }
    setCarro(c); guardarCarrito(negocio, c); setHoja(null); };
  const H = `${horas}`, enCarro = (a: ArticuloVenta) => carro.filter((l) => l.item === a.id).reduce((s, l) => s + l.qty, 0);
  const ab = mia.abiertos[0];
  const abrir = (x: ArticuloVenta) => { const l = carro.find((z) => z.item === x.id);
    // P-2 · Lo que se personaliza empieza en blanco (es otro); sin campos, se corrige la cantidad que ya llevaba.
    setCampos({}); setCampoErr(null); setSubiendo(false);
    const min = x.encargo?.min ?? 1;
    setQi(x.encargo ? Math.min(MAX_ENCARGO, l && !x.encargo.campos.length ? l.qty : Math.max(1, min - enCarro(x))) - 1 : Math.max(0, (l?.qty ?? 1) - 1)); const k = x.tallas.findIndex((t) => t.id === l?.v); setTi(k >= 0 ? k : x.tallas.length === 1 && x.tallas[0]!.quedan > 0 ? 0 : null); setHoja(x); };
  // 9t · ?producto=<id> (de vuelta de entrar, o «Apartar» en Mi cuenta › Guardados): la hoja de ese artículo se abre una vez, si la tienda lo vende.
  const abiertoIni = useRef(false);
  useEffect(() => { if (abiertoIni.current || !abrirInicial) return; abiertoIni.current = true; const x = V.find((z) => z.id === abrirInicial); if (x && !(x.k === "plan" && !plan)) abrir(x); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const directo = (x: ArticuloVenta) => !x.sinTasa && !x.tallas.length && x.k !== "plan" && x.quedan > 0 && !x.encargo;
  // P-2 · La etiqueta de una tarjeta por encargo; y si la tienda no los toma ahora, se dice.
  const tagsEnc = (x: ArticuloVenta) => (x.encargo ? [...etiquetasEncargo(E2, x.encargo), ...(tomaEnc ? [] : [{ label: E2("SIN ENCARGOS AHORA", "NO SPECIAL ORDERS NOW"), tone: "neutral" }])] : []);
  const mas = (x: ArticuloVenta) => { const q = enCarro(x); if (directo(x) && q < Math.min(3, x.quedan)) agregar(x, q + 1); else abrir(x); };
  const menos = (x: ArticuloVenta) => { const q = enCarro(x); if (directo(x) && q > 1) agregar(x, q - 1); else { const c2 = carro.filter((l) => l.item !== x.id); setCarro(c2); guardarCarrito(negocio, c2); } };
  // P-1 · La tienda también cobra en línea lo que se recoge: se dice que se puede elegir (cuándo pagas se elige en Tu apartado).
  const enLinea = !!tienda && !!mia.pagoLinea;
  const nota = enLinea ? E2(`Puedes pagar al recoger, en la tienda, o ahora con tarjeta, sin cargo extra. El impuesto se suma si el artículo lo lleva. Te lo guardan ${H} horas; si no pasas, no se cobra nada.`, `Pay at pickup, in store, or now by card, with no extra fee. Tax is added if the item is taxable. They keep it ${H} hours; if you do not come, nothing is charged.`) : tienda ? E2(`Pagas en la caja. La tienda suma el impuesto si el artículo lo lleva. Apartar no cobra nada: te lo guardan ${H} horas.`, `Pay at the register. The store adds tax if the item is taxable. Holding costs nothing: they keep it ${H} hours.`)
    : L.length ? E2(`Apartas en la app y pagas al recoger en el local; te lo guardan ${H} horas. Herramienta: pagas el día y dejas un depósito que se devuelve al traerla.`, `Hold it in the app and pay at pickup; kept for ${H} hours. Tools: pay the day and leave a deposit, returned when you bring it back.`)
    : gomas ? E2(`Precio por goma instalada: montaje, balanceo, válvula y desecho de la vieja. Apartas en la app y pagas al recogerla; te la guardan ${H} horas.`, `Price per installed tire: mounting, balancing, valve and old tire disposal. Hold it in the app and pay at pickup; kept for ${H} hours.`)
      : auto ? E2(`Apartas en la app y pagas al recogerlo en el taller. Te lo guardan ${H} horas.`, `Hold it in the app and pay at pickup. Kept for ${H} hours.`)
        : E2(`Apartas en la app y pagas al recoger en el local. Te lo guardan ${H} horas. Lo que dice "instalado" incluye la visita.`, `Hold it in the app and pay at pickup. Kept for ${H} hours. "Installed" includes the visit.`);
  // TIE-0 · S5 · Los días de cambio que puso la tienda, dichos antes de apartar (ella los promete en su panel: «Sale en tu página»).
  const cambios = local?.cambios == null ? null : local.cambios > 0 ? E2(`Cambios con el recibo: hasta ${local.cambios} ${local.cambios === 1 ? "día" : "días"}.`, `Exchanges with receipt: up to ${local.cambios} ${local.cambios === 1 ? "day" : "days"}.`) : E2("Pregunta en la tienda si acepta cambios.", "Ask the store if it takes exchanges.");
  return { E2, router, nm, carro, setCarro, hoja, setHoja, qi, setQi, ti, setTi, gomas, fSize, setFSize, fCond, setFCond, campos, setCampos, campoErr, setCampoErr, subiendo, setSubiendo, tomaEnc, hayEnc, gd, avisoG, guardar, mine, ventas, sinGoma, nC, totC, esPlan, agregar, H, enCarro, ab, abrir, directo, tagsEnc, mas, menos, enLinea, nota, cambios };
}
export function TiendaTab(p: PropsTienda) {
  const { L, V, negocio, es, mia, plan = null, c = false, pop = [], sesion = false, local = null } = p;
  const { E2, router, nm, carro, setCarro, hoja, setHoja, qi, setQi, ti, setTi, gomas, fSize, setFSize, fCond, setFCond, campos, setCampos, campoErr, setCampoErr, subiendo, setSubiendo, tomaEnc, hayEnc, gd, avisoG, guardar, mine, ventas, sinGoma, nC, totC, esPlan, agregar, H, enCarro, ab, abrir, directo, tagsEnc, mas, menos, enLinea, nota, cambios } = useTienda(p);
  // 9n · `antes`: el precio de siempre cuando una oferta en vivo de Novedades lo baja (x.was, del servidor); sale tachado al lado del de la oferta.
  const tarjeta = (x: { id: string; n: { es: string; en: string }; d: { es: string; en: string }; foto: string | null; quedan: number; sinTasa?: boolean; encargo?: ArticuloVenta["encargo"] }, precio: string, tag: { t: string; tone: string } | null, onClick: () => void, renta: boolean, ya = 0, antes: number | null = null) => {
    const enc = x.encargo ?? null;
    const pocos = x.quedan <= 3, agotado = x.quedan < 1;
    return (
      <div key={x.id} className="flex min-w-0 flex-col gap-2">
        <div className="aspect-square rounded-[14px] bg-photo-bg" style={x.foto ? { backgroundImage: fotoFondo(x.foto, 240), backgroundSize: "cover", backgroundPosition: "center" } : undefined} role="img" aria-label={nm(x.n)} />
        <div className="min-w-0">
          {tag && <div className="mb-[5px] flex"><Tag tone={tag.tone}>{tag.t}</Tag></div>}
          <div className="text-[13.5px] font-bold leading-[1.3]">{nm(x.n)}</div>
          {nm(x.d) && <div className="mt-0.5 text-[11.5px] font-medium leading-[1.4] text-ink/60">{nm(x.d)}</div>}
        </div>
        <div className="flex items-baseline justify-between gap-2">
          <span className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-1"><span className="font-display text-[15px] font-extrabold leading-none tracking-[-0.02em]">{precio}</span>{antes != null && <PrecioAntes t={dinero(antes)} es={es} tachado />}</span>
          <span className="text-right font-mono text-[9.5px] font-bold leading-[1.2] tracking-[0.08em]" style={{ color: pocos ? "var(--tl-pro-ink)" : "var(--tl-open-text)" }}>{x.sinTasa ? E2("SOLO EN LA TIENDA", "IN STORE ONLY") : enc && !agotado ? E2("POR ENCARGO", "MADE TO ORDER") : agotado ? (renta ? E2("RENTADAS HOY", "ALL OUT") : E2("AGOTADO", "SOLD OUT")) : pocos ? `${E2("QUEDAN ", "ONLY ")}${x.quedan}${renta ? E2(" PARA RENTAR", " TO RENT") : ""}` : E2("EN EXISTENCIA", "IN STOCK")}</span>
        </div>
        {enc && <div className="font-mono text-[9.5px] font-semibold leading-[1.4] tracking-[0.06em] text-ink/60">{[diasAntes(E2, enc.lead), minimoTexto(E2, enc)].filter(Boolean).join(" · ").toUpperCase()}</div>}
        {ya > 0 && <div className="font-mono text-[9.5px] font-bold tracking-[0.08em] text-action">{`${enc ? E2("EN TU ENCARGO: ", "IN YOUR ORDER: ") : E2("APARTADO: ", "ON HOLD: ")}${ya}`}</div>}
        {/* porción C (regla 12) · sin tasa se ve, sin botón de compra */}
        {!x.sinTasa && <div className="grid"><Button variant="secondary" size="sm" block disabled={agotado} aria-label={`${enc ? E2("Encargar", "Order") : E2("Apartar", "Hold")} ${nm(x.n)}`} onClick={onClick}>{enc ? E2("Encargar", "Order") : E2("Apartar", "Hold")}</Button></div>}
      </div>
    );
  };
  return (
    <div data-screen-label="Ficha · tienda" className={`flex flex-col gap-4 px-5 pt-5 lg:px-0 lg:pt-8 ${nC ? "pb-[120px] lg:pb-6" : "pb-6"}`}>
      {ab && <div className="grid lg:max-w-[460px]"><ReservationCard label={ab.encargo ? E2("TU ENCARGO", "YOUR SPECIAL ORDER") : E2("TU APARTADO", "YOUR HOLD")} tag={ab.st === "confirmed" ? (ab.encargo ? E2("CONFIRMADO", "CONFIRMED") : E2("GUARDADO", "HELD")) : ab.st === "change_proposed" ? E2("FALTA ALGO", "ITEM MISSING") : E2("ENVIADO", "SENT")} tone={ab.st === "confirmed" ? "signal" : "action"}
        title={`${ab.n} ${ab.n === 1 ? E2("artículo", "item") : E2("artículos", "items")} · ${dinero(ab.tot)}`} sub={ab.encargo ? `${E2("Para el ", "For ")}${es ? diaTexto(ab.encargo).es : diaTexto(ab.encargo).en}` : ""} onClick={() => router.push(`/apartado/${ab.numero}`)} /></div>}
      {/* P-2 · Lo que va por encargo no se paga en la caja: se dice junto a la nota de siempre. */}
      <div className="text-pretty text-[12.5px] font-medium leading-[1.5] text-ink/60">{L.length || V.some((x) => x.k !== "plan" || plan) ? nota : ""}{V.some((x) => x.encargo) ? ` ${E2("Lo que va por encargo se paga en línea y se cobra cuando la tienda confirma.", "Made-to-order items are paid online and charged when the store confirms.")}` : ""}{cambios ? ` ${cambios}` : ""}</div>
      {gomas && (
        <div className="hs flex gap-2 overflow-x-auto">
          {mia.goma ? <Chip variant={mine ? "selected" : "filter"} onClick={() => setFSize("mine")}>{`${E2("Para tu ", "For your ")}${mia.goma.modelo} · ${mia.goma.size}`}</Chip> : <Chip variant="feature" onClick={() => router.push(`/n/${negocio}?tab=svc`)}>{E2("Agrega tu vehículo", "Add your vehicle")}</Chip>}
          <Chip variant={!mine ? "selected" : "filter"} onClick={() => setFSize("all")}>{E2("Todas las medidas", "All sizes")}</Chip>
          <Chip variant={fCond === "n" ? "selected" : "filter"} onClick={() => setFCond(fCond === "n" ? "all" : "n")}>{E2("Nuevas", "New")}</Chip>
          <Chip variant={fCond === "u" ? "selected" : "filter"} onClick={() => setFCond(fCond === "u" ? "all" : "u")}>{E2("Usadas", "Used")}</Chip>
        </div>
      )}
      {sinGoma && (
        <div className="flex flex-col items-start gap-1.5 rounded-[17px] border border-ink/[.08] bg-white px-4 py-[18px]">
          <div className="font-display text-[15px] font-extrabold leading-[1.25] tracking-[-0.02em]">{mine ? E2(`Hoy no hay gomas ${mia.goma!.size}`, `No ${mia.goma!.size} tires today`) : E2("No hay gomas con ese filtro", "No tires with that filter")}</div>
          <div className="text-[12.5px] font-medium leading-[1.5] text-ink/60">{E2("Pregunta al taller: las consiguen en uno o dos días.", "Ask the shop: they can get them in a day or two.")}</div>
          <div className="mt-1.5 flex"><Button variant="secondary" size="sm" onClick={() => { setFSize("all"); setFCond("all"); }}>{E2("Ver todas", "See all")}</Button></div>
        </div>
      )}
      {c ? (
        <>
          {L.length ? <div className="grid grid-cols-2 gap-x-3 gap-y-4 lg:grid-cols-4 lg:gap-x-5">{L.map((x) => tarjeta({ ...x }, `${dinero(x.precio)}${E2("/día", "/day")}`, { t: E2("RENTA", "RENTAL"), tone: "signal" }, () => router.push(`/n/${negocio}/rentar?a=${x.id}`), true))}</div> : null}
          {pop.length ? (
            <div data-screen-label="Ficha · tienda · lo más pedido">
              <div className="font-display text-[18px] font-extrabold leading-none tracking-[-0.03em]">{E2("Lo más pedido", "Most ordered")}</div>
              <div className="hs -mx-5 mt-3 flex gap-2.5 overflow-x-auto px-5 pb-1.5 lg:mx-0 lg:px-0">
                {pop.map((id) => V.find((x) => x.id === id)).filter((x): x is ArticuloVenta => !!x).map((x) => (
                  <MenuTile key={x.id} lang={es ? "ES" : "EN"} name={nm(x.n)} price={dinero(x.precio)} was={x.was != null ? <PrecioAntes t={dinero(x.was)} es={es} /> : null} image={x.foto ?? undefined} qty={enCarro(x)} off={x.quedan < 1 || x.sinTasa} width={156} height={124}
                    onOpen={() => abrir(x)} onPlus={() => mas(x)} onMinus={() => menos(x)} onExpand={() => abrir(x)} />))}
              </div>
            </div>) : null}
          <div data-menu="c" className="flex flex-col gap-2.5 lg:grid lg:grid-cols-[repeat(auto-fill,minmax(320px,1fr))]">
            {ventas.map((x) => x.k === "plan" && !plan ? null : (
              <div key={x.id} className="grid min-w-0">
                <MenuItemRow lang={es ? "ES" : "EN"} card name={nm(x.n)} desc={nm(x.d) || undefined} price={dinero(x.precio)} was={x.was != null ? <PrecioAntes t={dinero(x.was)} es={es} /> : null} image={x.foto ?? undefined} qty={enCarro(x)} off={x.quedan < 1 || x.sinTasa}
                  tags={[...tagsEnc(x), x.sinTasa ? { label: E2("SOLO EN LA TIENDA", "IN STORE ONLY"), tone: "neutral" } : x.quedan < 1 ? { label: E2("AGOTADO", "SOLD OUT"), tone: "neutral" } : x.quedan <= 3 ? { label: `${E2("QUEDAN ", "ONLY ")}${x.quedan}`, tone: "pro" } : null,
                    x.k === "plan" && plan ? { label: `${E2("ABONO", "DOWN")} ${plan.pct} % · ${plan.n} ${E2("PAGOS", "PAYMENTS")}`, tone: "signal" } : null,
                    x.cond ? { label: x.cond === "u" ? E2("USADA", "USED") : E2("NUEVA", "NEW"), tone: x.cond === "u" ? "neutral" : "signal" } : null,
                    x.tallas.length ? { label: nm(x.label ?? { es: "Tallas", en: "Sizes" }).toUpperCase(), tone: "neutral" } : null].filter(Boolean)}
                  onOpen={() => abrir(x)} onPlus={() => mas(x)} onMinus={() => menos(x)} onExpand={() => abrir(x)} />
              </div>))}
          </div>
        </>
      ) : (
      <div className="grid grid-cols-2 gap-x-3 gap-y-4 lg:grid-cols-4 lg:gap-x-5">
        {L.map((x) => tarjeta({ ...x }, `${dinero(x.precio)}${E2("/día", "/day")}`, { t: E2("RENTA", "RENTAL"), tone: "signal" }, () => router.push(`/n/${negocio}/rentar?a=${x.id}`), true))}
        {ventas.map((x) => x.k === "plan" && !plan ? null : tarjeta(x, x.encargo && x.encargo.pack > 1 ? `${dinero(x.precio)} / ${unidad(E2, x.encargo.pack)}` : dinero(x.precio), x.k === "plan" && plan ? { t: `${E2("ABONO", "DOWN")} ${plan.pct} % · ${plan.n} ${E2("PAGOS", "PAYMENTS")}`, tone: "signal" } : x.cond ? { t: x.cond === "u" ? E2("USADA", "USED") : E2("NUEVA", "NEW"), tone: x.cond === "u" ? "neutral" : "signal" } : null, () => abrir(x), false, enCarro(x), x.was))}
      </div>
      )}
      {/* TIE-0 · S2 y S6 · Lo que se compra en la tienda: con su precio y sin botón de apartar (lib/tienda-vitrina.ts). */}
      {local ? ([[E2("Se compra en la tienda", "Bought in store"), local.arts.filter((x) => !x.serv), false], [E2("Servicios en la tienda", "In-store services"), local.arts.filter((x) => x.serv), true]] as [string, ArticuloLocal[], boolean][]).map(([titulo, arts, serv]) => arts.length ? (
        <div key={titulo} data-screen-label={serv ? "Tienda · servicios" : "Tienda · se compra en la tienda"} className="pt-3">
          <h3 className="font-display text-[18px] font-extrabold leading-none tracking-[-0.03em]">{titulo}</h3>
          <div className="mt-2 text-pretty text-[12.5px] font-medium leading-[1.5] text-ink/60">{serv ? E2("Se hacen en la tienda y se pagan ahí: llama o pasa. No se apartan en la app.", "Done and paid at the store: call or stop by. They are not held in the app.") : E2("Esto no se aparta ni se envía: pasa por la tienda.", "These are not held or shipped: stop by the store.")}{arts.some((x) => x.edad) ? ` ${E2("Lo de 21+ pide identificación.", "21+ items need ID.")}` : ""}</div>
          <div className="mt-3 flex flex-col gap-2.5 lg:grid lg:grid-cols-[repeat(auto-fill,minmax(320px,1fr))]">
            {arts.map((x) => (
              <div key={x.id} data-local={x.id} className="grid min-w-0">
                <MenuItemRow lang={es ? "ES" : "EN"} card off name={nm(x.n)} desc={nm(x.d) || undefined} price={dinero(x.precio)} image={x.foto ?? undefined}
                  tags={[{ label: x.edad ? E2("21+ · SOLO EN LA TIENDA", "21+ · IN STORE ONLY") : serv ? E2("EN LA TIENDA", "IN STORE") : E2("SOLO EN LA TIENDA", "IN STORE ONLY"), tone: "neutral" }]} />
              </div>))}
          </div>
        </div>) : null) : null}
      {c && nC > 0 ? (
        <div data-screen-label="Tienda · ver lo que apartas" className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-paper/95 px-4 pb-[calc(16px+env(safe-area-inset-bottom))] pt-3 backdrop-blur-[14px] lg:hidden">
          <OrderBar label={`${hayEnc ? E2("Ver tu encargo", "View your special order") : E2("Ver lo que apartas", "View your hold")} · ${nC} ${nC === 1 ? E2("artículo", "item") : E2("artículos", "items")}`} sub={hayEnc ? E2("POR ENCARGO · SE PAGA EN LÍNEA", "MADE TO ORDER · PAID ONLINE") : `${E2("TE LO GUARDAN ", "KEPT FOR ")}${H} H · ${enLinea ? E2("TÚ ELIGES CUÁNDO PAGAS", "YOU CHOOSE WHEN TO PAY") : E2("PAGAS AL RECOGER", "PAY AT PICKUP")}`}
            total={dinero(totC)} onClick={() => router.push(`/n/${negocio}/apartar`)} />
        </div>) : null}
      {nC > 0 && (
        <div data-screen-label="Tienda · tu apartado" className={`${c ? "hidden lg:flex" : "flex"} fixed inset-x-0 bottom-0 z-30 items-center gap-3 border-t border-line bg-paper/95 px-5 pb-[22px] pt-[13px] backdrop-blur-[14px] lg:static lg:mt-2 lg:max-w-[460px] lg:rounded-[18px] lg:border lg:bg-white lg:p-4`}>
          <div className="min-w-0 flex-1">
            <div className="font-display text-[18px] font-extrabold leading-none tracking-[-0.02em]">{enLinea || hayEnc ? dinero(totC) : `${dinero(totC)}${E2(" en la caja", " at the register")}`}</div>
            <div className="mt-1.5 truncate font-mono text-[9.5px] font-semibold tracking-[0.08em] text-ink/60">{`${E2("TU APARTADO · ", "YOUR HOLD · ")}${nC} ${nC === 1 ? E2("ARTÍCULO", "ITEM") : E2("ARTÍCULOS", "ITEMS")} · ${hayEnc ? E2("SE COBRA AL CONFIRMAR", "CHARGED ON CONFIRMATION") : enLinea ? E2("TÚ ELIGES CUÁNDO PAGAS", "YOU CHOOSE WHEN TO PAY") : E2("HOY NO SE COBRA NADA", "NOTHING TODAY")}`}</div>
          </div>
          <Button icon="bag" onClick={() => router.push(`/n/${negocio}/apartar`)}>{hayEnc ? E2("Ver encargo", "View order") : E2("Ver apartado", "View hold")}</Button>
        </div>
      )}
      {avisoG && !hoja && <div role="status" className="fixed inset-x-4 top-[58px] z-[70] rounded-[13px] bg-ink px-3.5 py-[11px] text-[12.5px] font-bold text-white lg:left-auto lg:right-[30px] lg:top-[90px]">{avisoG}</div>}
      {hoja && (() => {
        const tl = ti != null ? hoja.tallas[ti] ?? null : null, tq = hoja.tallas.length ? (tl?.quedan ?? 3) : hoja.quedan;
        // P-2 · Por encargo: la cantidad va del mínimo a 20 y no mira lo que queda hoy; lo que pide el producto se llena aquí.
        const agotada = hoja.quedan < 1, enc = hoja.encargo, enPlan = hoja.k === "plan" && !!plan, q = [1, 2, 3].filter((n) => n <= Math.max(1, tq) && (!enPlan || n === 1)), qv = enc ? qi + 1 : q[Math.min(qi, q.length - 1)]!, falta = hoja.tallas.length > 0 && !tl;
        const minQ = enc ? Math.max(1, enc.min - carro.filter((l) => l.item === hoja.id && llaveLinea(l) !== llaveLinea({ item: hoja.id, v: tl?.id })).reduce((s, l) => s + l.qty, 0)) : 1;
        const encargar = () => {
          if (!enc || subiendo) return;
          const v = leerCampos(enc.campos, campos);
          if (!v.ok) {
            setCampoErr({ campo: v.campo, msg: es ? v.msg.es : v.msg.en });
            setTimeout(() => document.querySelector(`[data-campo="${CSS.escape(v.campo)}"]`)?.scrollIntoView({ block: "center", behavior: "smooth" }), 0);
            return;
          }
          agregar(hoja, Math.max(minQ, qv), tl?.id, Object.fromEntries(v.campos.map((x) => [x.k, x.texto ?? x.foto ?? ""])));
        };
        const cerrarB = (clase: string) => <button type="button" aria-label={E2("Cerrar", "Close")} onClick={() => setHoja(null)} className={`grid h-9 w-9 place-items-center rounded-xl ${clase}`}><Icon name="close" size={15} strokeWidth={2.4} /></button>;
        const cu = enPlan ? cuotas(hoja.precio, plan!) : null, otros = carro.some((l) => esPlan(l.item) !== enPlan || (enPlan && l.item !== hoja.id));
        const tit = hoja.label ? nm(hoja.label) : E2("Talla", "Size");
        return (
          <div data-screen-label="Tienda · artículo" className="fixed inset-0 z-[60]">
            <div onClick={() => setHoja(null)} className="absolute inset-0 bg-ink/50" />
            <div role="dialog" aria-modal="true" aria-label={nm(hoja.n)} className="absolute inset-x-0 bottom-0 top-[60px] flex flex-col overflow-hidden rounded-t-[26px] bg-white lg:inset-auto lg:left-1/2 lg:top-1/2 lg:max-h-[86vh] lg:w-[560px] lg:-translate-x-1/2 lg:-translate-y-1/2 lg:rounded-[26px]">
              <div className="flex-1 overflow-y-auto">
                {hoja.foto ? (
                  <div className="relative h-[220px] flex-none">
                    <div className="absolute right-3.5 top-3.5 z-10">{cerrarB("bg-white/[.94]")}</div>
                    {/* TIE-0 · S3 · todas las fotos del producto (el editor deja subir 5): se pasan con el dedo; en la computadora, con la barra */}
                    <div data-fotos={hoja.fotos.length} tabIndex={hoja.fotos.length > 1 ? 0 : undefined} role={hoja.fotos.length > 1 ? "group" : undefined} aria-label={hoja.fotos.length > 1 ? E2(`${hoja.fotos.length} fotos`, `${hoja.fotos.length} photos`) : undefined} className="flex h-full snap-x snap-mandatory overflow-x-auto">
                      {hoja.fotos.map((ft, i) => <div key={ft} role="img" aria-label={hoja.fotos.length > 1 ? `${nm(hoja.n)} · ${i + 1}/${hoja.fotos.length}` : nm(hoja.n)} className="h-full w-full flex-none snap-center bg-photo-bg" style={{ backgroundImage: fotoFondo(ft, 540), backgroundSize: "cover", backgroundPosition: "center" }} />)}
                    </div>
                    {hoja.fotos.length > 1 && <div className="pointer-events-none absolute bottom-3 right-3.5 flex"><Tag tone="ink">{E2(`${hoja.fotos.length} FOTOS`, `${hoja.fotos.length} PHOTOS`)}</Tag></div>}
                    <div className="absolute left-1/2 top-2.5 -ml-[19px] h-1 w-[38px] rounded-[9px] bg-white/85 lg:hidden" />
                  </div>
                ) : <div className="flex justify-end px-3.5 pt-3.5">{cerrarB("bg-ink/5")}</div>}
                <div className="px-5 pb-6 pt-[18px]">
                  <div className="font-display text-[22px] font-extrabold leading-[1.15] tracking-[-0.035em]">{nm(hoja.n)}</div>
                  <div className="mt-[9px] flex flex-wrap items-center gap-2.5"><span className="font-display text-[17px] font-extrabold leading-none tracking-[-0.02em]">{dinero(hoja.precio)}</span>{hoja.was != null && <PrecioAntes t={dinero(hoja.was)} es={es} tachado />}
                    <span className="font-mono text-[10px] font-semibold tracking-[0.06em] text-ink/60">{enc && !agotada ? [enc.pack > 1 ? `${E2("POR ", "PER ")}${unidad(E2, enc.pack).toUpperCase()}` : "", `${E2("POR ENCARGO", "MADE TO ORDER")} · ${diasAntes(E2, enc.lead).toUpperCase()}`].filter(Boolean).join(" · ") : agotada ? E2("AGOTADO", "SOLD OUT") : hoja.quedan <= 3 ? `${E2("QUEDAN ", "ONLY ")}${hoja.quedan}` : E2("EN EXISTENCIA", "IN STOCK")}</span></div>
                  {nm(hoja.d) && <p className="mt-2.5 text-pretty text-[13px] leading-[1.6] text-ink/65">{nm(hoja.d)}</p>}
                  {hoja.tallas.length > 0 && <div className="mt-5 grid"><OptionGroup title={tit} meta={E2("ELIGE 1", "CHOOSE 1")} required done={!falta} reqLabel={E2("Elige: ", "Choose: ")} doneLabel={E2("Listo", "Done")}
                    options={hoja.tallas.map((t, i) => ({ label: t.label, price: t.quedan < 1 ? E2("Agotada", "Sold out") : t.quedan <= 2 ? `${E2("quedan ", "")}${t.quedan}${E2("", " left")}` : "", selected: i === ti, disabled: t.quedan < 1 }))} onToggle={(i: number) => { if (hoja.tallas[i]!.quedan > 0) { setTi(i); setQi(0); } }} /></div>}
                  {hoja.sinTasa || agotada ? null : enc ? (
                    <>
                      {enc.min > 1 && <div className="mt-4 text-[12.5px] font-semibold text-ink/70">{minimoTexto(E2, enc).replace(/^./, (x) => x.toUpperCase())}.</div>}
                      <CamposEncargo campos={enc.campos} valores={campos} error={campoErr} es={es} sesion={sesion} volver={`/n/${negocio}?tab=shop&producto=${hoja.id}`} onSubiendo={setSubiendo}
                        onValor={(k, v) => { setCampos((s) => ({ ...s, [k]: v })); setCampoErr((x) => (x?.campo === k ? null : x)); }} />
                      <div className="mt-5 flex items-center justify-between gap-3 border-t border-line pt-[18px]"><span className="text-[15px] font-bold">{E2("¿Cuántos?", "How many?")}</span>
                        <QtyStepper decLabel={E2("Uno menos", "One less")} incLabel={E2("Uno más", "One more")} value={Math.max(minQ, qv)} onDec={() => setQi(Math.max(minQ, qv - 1) - 1)} onInc={() => setQi(Math.min(MAX_ENCARGO, qv + 1) - 1)} /></div>
                    </>
                  ) : <div className="mt-5 grid"><OptionGroup title={E2("¿Cuántos?", "How many?")} meta={E2("ELIGE 1", "CHOOSE 1")} required done reqLabel={E2("Elige: ", "Choose: ")} doneLabel={E2("Listo", "Done")}
                    options={q.map((n, i) => ({ label: String(n), price: dinero(hoja.precio * n), selected: i === Math.min(qi, q.length - 1) }))} onToggle={(i: number) => setQi(i)} /></div>}
                  <div className="mt-[18px] grid"><DepositNote>{agotada ? E2("Está agotado: ahora no se aparta ni se encarga. Vuelve a salir cuando la tienda lo tenga.", "Sold out: it cannot be held or ordered right now. It comes back when the store has it.") : hoja.sinTasa ? E2("Por ahora se compra solo en la tienda.", "For now it is sold in store only.") : enc ? (tomaEnc ? E2(`Se hace por encargo: pídelo ${diasAntes(E2, enc.lead)}. Eliges el día antes de enviar y lo recoges en la tienda. Se paga en línea: se retiene al enviar y se cobra todo cuando la tienda confirma.`, `Made to order: order ${diasAntes(E2, enc.lead)}. You pick the day before sending and pick it up in store. Paid online: held when you send it and charged in full when the store confirms.`)
                    : E2("Se hace por encargo y la tienda no está tomando encargos ahora.", "This is made to order and the store is not taking special orders right now.")) : cu ? E2(`Plan: hoy se retiene el abono de ${dinero(cu.abono)} (${plan!.pct} %) y el resto en ${plan!.n} pagos de ${dinero(cu.pagos[0]!)}, uno cada ${plan!.cada} días, sin intereses. Te lo entregan al terminar de pagar.`, `Layaway: the ${dinero(cu.abono)} down payment (${plan!.pct}%) is held today and the rest in ${plan!.n} payments of ${dinero(cu.pagos[0]!)}, one every ${plan!.cada} days, no interest. You get it when fully paid.`)
                    : enLinea ? E2(`Te lo guardan ${H} horas. Pagas ${dinero(hoja.precio * qv)} al recoger, o ahora con tarjeta. El impuesto se suma si el artículo lo lleva; en línea lo ves antes de pagar.`, `They keep it ${H} hours. Pay ${dinero(hoja.precio * qv)} at pickup, or now by card. Tax is added if the item is taxable; online you see it before paying.`) : `${E2(`Apartar no cobra nada. Te lo guardan ${H} horas. Precio: ${dinero(hoja.precio * qv)}.`, `Holding costs nothing. They keep it ${H} hours. Price: ${dinero(hoja.precio * qv)}.`)} ${E2("Pagas en la caja. La tienda suma el impuesto si el artículo lo lleva.", "Pay at the register. The store adds tax if the item is taxable.")}`}</DepositNote></div>
                  {cambios && <div data-cambios className="mt-2.5 text-pretty text-[12.5px] font-semibold leading-[1.5] text-ink/70">{cambios}</div>}
                  {otros && <div className="mt-2.5 text-pretty text-[12px] font-semibold leading-[1.45] text-pro-ink">{E2("Lo que va en plan se aparta solo: se quita lo demás de tu apartado.", "Layaway items are held on their own: the rest leaves your hold.")}</div>}
                </div>
              </div>
              {avisoG && <div role="status" className="mx-4 mb-2 rounded-[13px] bg-ink px-3.5 py-[11px] text-[12.5px] font-bold text-white">{avisoG}</div>}
              <div className="flex flex-none items-center gap-3.5 border-t border-ink/[.08] bg-white px-4 pb-[22px] pt-3 lg:pb-4">
                <CorazonGuardar etiqueta={E2("Guardar producto", "Save product")} guardado={gd.guardado(hoja.id)} onClick={() => guardar(hoja.id)} />
                <div className="flex-none pl-1"><div className="font-mono text-[9px] font-semibold tracking-[0.12em] text-ink/60">{enc ? E2("MÁS IMPUESTO", "PLUS TAX") : cu ? E2("ABONO HOY", "DOWN TODAY") : E2("EN LA CAJA", "AT THE REGISTER")}</div><div className="mt-1 font-display text-[19px] font-extrabold leading-none tracking-[-0.02em]">{dinero(cu ? cu.abono : hoja.precio * Math.max(minQ, qv))}</div></div>
                {!hoja.sinTasa && <div className="flex min-w-0 flex-1 flex-col gap-1.5"><div className="flex">{enc ? <Button block disabled={agotada || falta || !tomaEnc || subiendo} onClick={encargar}>{E2("Encargar", "Order")}</Button> : <Button block disabled={agotada || falta} onClick={() => agregar(hoja, qv, tl?.id)}>{E2("Apartar", "Hold")}</Button>}</div>
                  {falta && !agotada && <div className="text-center font-mono text-[9.5px] font-semibold tracking-[0.1em] text-pro-ink">{`${E2("ELIGE LA ", "CHOOSE THE ")}${tit.toUpperCase()}`}</div>}</div>}
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
