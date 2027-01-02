"use client";
/* Panel v2 · Lo que vendes › Menú (To'Latino Panel negocio v2.dc.html menuBlocks, mItemsV, mCatsV, mGrpsV, mInvV, mHrsV,
   menuItemDet, menuCatDet, menuGrpDet): platos, categorías, opciones, inventario y horarios, con sus editores. Los datos
   los calcula el servidor (lib/menu.ts) y los cambios van por acciones-menu.ts. «Traducir con El Compa» llega con El
   Compa (Fase 7); las cifras de los últimos 30 días, con los pedidos. */
import { estadoNombre } from "@/lib/estados";
import type { PanelBloqueT as Bloque, PanelFila as Fila } from "@tolatino/ui";
import { alcoholArticulo, alcoholSugeridos } from "./AlcoholPanel";
import { comoTalla, LB_PASOS, nombreUnidad, porUnidad } from "@/lib/unidad-venta";
import { CLASES_EBT, CLASES_IMPUESTO, CLASE_IMPUESTO_NOMBRE, type ClaseImpuesto } from "@/lib/clases-impuesto";
import type { Grupos } from "@/lib/linea-menu";
import type { MenuPanel, MGrp, MItem, MSec, Av } from "@/lib/menu";
import { POPULAR_MIN } from "@/lib/menu-ventas";
import { panelTraducir } from "./acciones-traducir";
import { fotoDe, subirFoto } from "@/lib/subir-foto";
import { categoriaGuardar, categoriaMover, categoriaQuitar, categoriaVisible, grupoDuplicar, grupoGuardar, grupoOpcion, grupoQuitar, menuAjustes, platoAgotar, platoCuenta, platoDuplicar, platoGuardar, platoMover, platosLote, type PlatoIn, type ShopIn } from "./acciones-menu";
import { pedLine } from "./Pedidos";
import { rsvLine } from "./Reservas";
import { citasModulo } from "./acciones-servicios";
import { vendesCitas } from "./Servicios";
import { vendesOficios } from "./Oficios";
import { filaActividad } from "./Actividad";
import type { Ctx, Sec } from "./Panel";
import { siVendePro } from "./pro-cta";
import { filaHerramientaRetail } from "./Retail";
import { filaPuestos } from "./Puestos";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { contradice, marSinDecir, type Dietary } from "@/lib/dieta";
import { dietaBloques } from "./Dieta";
import { alergiaAjuste } from "./AlergiaPanel";
import { comboDet } from "./ComboEditor";
import { CartaFoto } from "./CartaFoto";
import { CLASES_RESTRINGIDAS, CLASE_NOMBRE } from "@/lib/drive-clases";

type Bi = [string, string];
const MTAGS = (es: unknown): [string, string][] => { const E2 = (a: string, b: string) => dosIdiomas(es, a, b); return [["pica", E2("Picante", "Spicy")], ["veg", E2("Vegetariano", "Vegetarian")], ["sg", E2("Sin gluten", "Gluten-free")], ["mar", E2("Pescado o mariscos", "Fish or shellfish")], ["lac", E2("Lácteos", "Dairy")], ["hue", E2("Huevo", "Egg")], ["nuez", E2("Maní o nueces", "Peanuts or nuts")]]; };
const MAGO: Record<string, Bi> = { hoy: ["Vuelve mañana", "Back tomorrow"], vie: ["Hasta el viernes", "Until Friday"], manual: ["Hasta que lo actives", "Until you turn it on"] };
const MDAY = (es: unknown): string[] => { const E2 = (a: string, b: string) => dosIdiomas(es, a, b); return [E2("Dom", "Sun"), E2("Lun", "Mon"), E2("Mar", "Tue"), E2("Mié", "Wed"), E2("Jue", "Thu"), E2("Vie", "Fri"), E2("Sáb", "Sat")]; };
import { centavosDe, leerDinero, malEscrito, noSiMal, tecleo, usd as __usd_fp, cajaDinero, LIM_NUM, textoDeCentavos } from "@/lib/dinero-comun";
export const fp = __usd_fp;
const enTallas = (v: string) => v.split(",").map((x) => comoTalla(x.trim().slice(0, 16))).filter(Boolean).slice(0, 20); // lo escrito en «Tallas», separado por coma
const norm = (t: string) => String(t || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
const tl = (m: number) => { m = ((m % 1440) + 1440) % 1440; const h = Math.floor(m / 60), mm = m % 60; return (h % 12 || 12) + (mm ? ":" + String(mm).padStart(2, "0") : "") + (h < 12 ? " AM" : " PM"); };
const fmtH = (x: number) => tl(Math.round(x * 60));

export function avL(c: Ctx, k: string, short: boolean, av: Av | null) {
  const es = c.es;
  if (k === "own" && av) {
    const S = av.d.slice().sort().join(), dl = S === "0,1,2,3,4,5,6" ? "" : S === "1,2,3,4,5" ? (es ? "Lun–Vie" : "Mon–Fri") : S === "0,6" ? (es ? "Sáb y dom" : "Sat and Sun") : [1, 2, 3, 4, 5, 6, 0].filter((z) => av.d.includes(z)).map((z) => MDAY(es)[z]!).join(" · ");
    const r = [dl, `${tl(av.f)}–${tl(av.t)}`].filter(Boolean).join(" · ");
    return short ? r.toUpperCase() : r;
  }
  return short ? "" : es ? "Todo el horario" : "All hours";
}
const agoL = (c: Ctx, k: string) => c.E2(...(MAGO[k] ?? MAGO.hoy!));
const grpRule = (c: Ctx, g: { required: boolean; max: number }) => (g.required ? (g.max > 1 ? c.E2(`Obligatorio · hasta ${g.max}`, `Required · up to ${g.max}`) : c.E2("Obligatorio · elige 1", "Required · pick 1")) : c.E2(`Opcional · hasta ${g.max}`, `Optional · up to ${g.max}`));
const nm = (c: Ctx, x: { es: string; en: string }) => (c.es ? x.es : x.en || x.es);
const fix = (i: MItem) => !i.photos.length || !i.name.en || !i.desc.es;
const img = (i: MItem): Partial<Fila> => (i.photos[0] ? { img: `url("${i.photos[0]}")` } : { imgIni: i.name.es.slice(0, 1) || "·" });
/* Horario por defecto de un horario propio: lo que abre el negocio (mAvDef). */
const avDef = (c: Ctx): Av => { const h = c.d.horas.find((z) => z.on), f = h ? Math.round(h.a * 60) : 660, t = h ? Math.round((h.two ? h.b2 : h.b) * 60) : 1260; return { f, t: t > f ? t : f + 60, d: [0, 1, 2, 3, 4, 5, 6] }; };
const usos = (M: MenuPanel, gid: string) => M.items.filter((i) => i.grp.includes(gid));
import { ponPrecioNota, ponPrecioTag, sugeridosCatBloques } from "./SugeridosCat";
import { faltaPermiso } from "./Licencias";
import { enRevision, esMano, etiquetaOculto, notaMano } from "@/lib/escrito-comun";
import dynamic from "next/dynamic";
import { estacionPlatos } from "./acciones-comida";

const Estaciones = dynamic(() => import("./limpio/Estaciones"));
const N = (c: Ctx) => c.menu!;
/* La pestaña Menú de la ficha (con carrito) está desde el bloque 2b: el módulo dice «EN TU PÁGINA». */
const MENU_EN_FICHA = true;

/* ── Lo que vendes (secBlocks mod): por ahora el módulo Menú; los demás llegan con sus fases. ── */
export function vendesBloques(c: Ctx): (Bloque | null)[] {
  const { E2, d } = c, M = c.menu;
  const items = M?.items ?? [], nOn = items.filter((i) => i.sell).length, nAgo = items.filter((i) => i.ago).length, nAll = items.length;
  const tiene = nAll > 0, permitido = d.cat === "NEG-FOOD";
  // Jobs (Pro, cualquier categoría): vacantes con pago real por hora.
  const J = c.jobs?.lista, nV = J ? J.filas.filter((j) => j.st === "live").length : 0, nP = J ? J.filas.reduce((n, j) => n + j.pend, 0) : 0;
  const jobs: Fila = { icon: "brief", t: "Jobs", s: !d.pro ? siVendePro(c, E2("Vacantes con pago real por hora · con Pro", "Openings with real hourly pay · with Pro"), E2("No está en tu plan", "Not in your plan")) : nV ? E2(`${nV} ${nV === 1 ? "vacante abierta" : "vacantes abiertas"}${nP ? ` · ${nP} por responder` : ""}`, `${nV} ${nV === 1 ? "opening" : "openings"} live${nP ? ` · ${nP} to answer` : ""}`) : E2("Sin vacantes abiertas", "No openings live"),
    ...(J?.pausa ? { m: E2("PAUSADO POR TO’LATINO · NO SALE EN TU PÁGINA", "PAUSED BY TO’LATINO · NOT ON YOUR PAGE"), mFg: "var(--tl-danger)" } : {}),
    lock: !d.pro, tag: !d.pro ? "PRO" : nP ? E2("POR RESPONDER", "TO ANSWER") : nV && J?.on && !J.pausa ? E2("EN TU PÁGINA", "LIVE") : null, tone: !d.pro ? "pro" : nP ? "action" : "signal", chev: true, onClick: () => c.go("mod", "jobs") };
  // 6b · Eventos (donde el módulo aplica): encendido o apagado; se maneja en Eventos.
  const evtOn = d.mods.includes("eventos"), puedeEvt = d.evtAplica && (d.kind === "owner" || d.partes.includes("all") || d.partes.includes("evt"));
  const evt: Fila[] = puedeEvt ? [{ icon: "ticket", t: E2("Eventos", "Events"), s: evtOn ? E2("Encendido · tus eventos publicados salen en Eventos y en tu página", "On · your live events show in Events and on your page") : E2("Apagado · tus eventos no salen", "Off · your events do not show"),
    tag: evtOn ? E2("ENCENDIDO", "ON") : E2("APAGADO", "OFF"), tone: evtOn ? "signal" : "neutral", chev: true, onClick: () => c.go("evt") }] : [];
  if (!permitido && !c.ret && (c.svc || c.ofi)) return [
    { type: "head", t: E2("Lo que vendes", "What you sell"), s: E2("Cada módulo sale en tu página solo cuando tiene algo.", "Each module shows on your page only when it has something.") },
    { type: "rows", k: E2("MÓDULOS", "MODULES"), items: [...(c.ofi ? [...vendesOficios(c), ...(c.ofi.rubro === "auto" ? [filaActividad(c)] : [])] : vendesCitas(c)), jobs, ...evt] },
  ];
  // Mercados y Tiendas (4n): Productos y Tu herramienta.
  if (!permitido && c.ret) return [
    { type: "head", t: E2("Lo que vendes", "What you sell"), s: E2("Cada módulo sale en tu página solo cuando tiene algo.", "Each module shows on your page only when it has something.") },
    { type: "rows", k: E2("MÓDULOS", "MODULES"), items: [
      { icon: "bag", t: E2("Productos", "Products"), s: tiene ? E2(`${nAll} productos · ${nOn} se piden o apartan${nAgo ? ` · ${nAgo} agotados` : ""}`, `${nAll} products · ${nOn} ordered or held${nAgo ? ` · ${nAgo} sold out` : ""}`) : E2("Activado · no sale hasta que agregues algo", "On · hidden until you add something"),
        ...(M?.off.menu ? { m: E2("PAUSADO POR TO’LATINO · NO SALE EN TU PÁGINA", "PAUSED BY TO’LATINO · NOT ON YOUR PAGE"), mFg: "var(--tl-danger)" } : {}),
        tag: tiene && !M?.off.menu ? E2("EN TU PÁGINA", "LIVE") : null, tone: "signal", chev: true, onClick: () => c.go("mod", "productos") },
      filaHerramientaRetail(c)!,
      // TIE-1b · La tienda que atiende con hora: Servicios y Citas, como en Belleza; sin encenderlos, una fila que lo explica y los enciende.
      ...(d.cat === "NEG-TIENDA" && c.svc ? vendesCitas(c) : d.citaTienda ? [{ icon: "calendar", t: E2("Servicios con cita", "Services by appointment"), s: E2("Tus clientes reservan día y hora. Tócalo para encenderlo y poner tus servicios.", "Your customers book a day and time. Tap to turn it on and add your services."), tag: E2("APAGADO", "OFF"), tone: "neutral", chev: true,
        onClick: () => c.run(() => citasModulo(d.id, true), E2("Encendido. Pon tus servicios.", "On. Add your services."), () => c.go("mod", "servicios")) } as Fila] : []),
      ...[filaPuestos(c)].filter((x) => !!x), jobs, ...evt] },
  ];
  if (!permitido) return [
    { type: "head", t: E2("Lo que vendes", "What you sell"), s: E2("Cada módulo sale en tu página solo cuando tiene algo.", "Each module shows on your page only when it has something.") },
    { type: "rows", k: E2("MÓDULOS", "MODULES"), items: [jobs, ...evt] },
    { type: "note", tone: "info", t: E2("Los demás módulos de tu categoría llegan en sus fases. Mientras, tu página muestra lo que pusiste al publicar.", "Your category’s other modules arrive in their phases. Meanwhile your page shows what you added when you published.") },
  ];
  return [
    { type: "head", t: E2("Lo que vendes", "What you sell"), s: E2("Cada módulo sale en tu página solo cuando tiene algo. Tú decides qué se pide en línea y qué es solo catálogo.", "Each module shows on your page only when it has something. You decide what is ordered online and what is catalog only.") },
    { type: "kpis", cols: c.desk ? "repeat(4,minmax(0,1fr))" : "repeat(2,minmax(0,1fr))", items: [
      { k: E2("EN TU PÁGINA", "ON YOUR PAGE"), v: String(d.pro ? nAll : Math.min(nAll, d.itemsFree)), s: !d.pro && nAll > d.itemsFree ? E2(`de ${nAll} · Free muestra ${d.itemsFree}`, `of ${nAll} · Free shows ${d.itemsFree}`) : E2("platos", "items"), onClick: () => c.go("mod", "menu") },
      { k: E2("SE PIDEN EN LÍNEA", "ORDERED ONLINE"), v: String(nOn) }, { k: E2("SOLO CATÁLOGO", "CATALOG ONLY"), v: String(nAll - nOn) },
      { k: E2("AGOTADOS HOY", "SOLD OUT TODAY"), v: String(nAgo), fg: nAgo ? "var(--tl-danger)" : undefined },
    ] },
    { type: "rows", k: tiene ? (MENU_EN_FICHA ? E2("CON CONTENIDO · SALEN EN TU PÁGINA", "WITH CONTENT · SHOWING") : E2("CON CONTENIDO", "WITH CONTENT")) : E2("ACTIVADOS, SIN CONTENIDO", "ON, NO CONTENT YET"), items: [{
      icon: "restaurant", t: E2("Menú", "Menu"), s: tiene ? E2(`${nAll} platos · ${nOn} en línea`, `${nAll} items · ${nOn} online`) : E2("Activado · no sale hasta que agregues algo", "On · hidden until you add something"),
      ...(M?.off.menu ? { m: E2("PAUSADO POR TO’LATINO · NO SALE EN TU PÁGINA", "PAUSED BY TO’LATINO · NOT ON YOUR PAGE"), mFg: "var(--tl-danger)" } : {}),
      tag: MENU_EN_FICHA && tiene && d.mods.includes("menu") && !M?.off.menu ? E2("EN TU PÁGINA", "LIVE") : null, tone: "signal", chev: true, onClick: () => c.go("mod", "menu") },
      // Pedidos en línea (pedLine): cómo te piden por la app.
      { icon: "bag", t: E2("Pedidos en línea", "Online orders"), s: pedLine(c), tag: c.ped?.aj?.on && !c.ped.aj.admOff && c.ped.aj.cashP ? E2("ENCENDIDO", "ON") : null, tone: "signal", chev: true, onClick: () => c.go("mod", "pedidos") },
      // Reservaciones (Pro): mesas, turnos y reglas.
      ...(c.rsv?.aj ? [{ icon: "calendar", t: E2("Reservaciones", "Reservations"), s: rsvLine(c), lock: !c.rsv.aj.pro, tag: c.rsv.aj.pro && c.rsv.aj.on && !c.rsv.aj.admOff ? E2("ENCENDIDO", "ON") : !c.rsv.aj.pro ? "PRO" : null, tone: c.rsv.aj.pro ? "signal" : "pro", chev: true, onClick: () => c.go("mod", "reservaciones") }] : []),
      jobs, ...evt] },
  ];
}

/* ── Menú: las cinco vistas ── */
export function menuBloques(c: Ctx): Sec {
  const { E2, ui } = c, M = N(c), v = ui.mv || "items";
  const nAgo = M.items.filter((i) => i.ago).length, nOff = M.groups.reduce((a, g) => a + g.options.filter((o) => !o.on).length, 0);
  const shop = M.mod === "shop";
  const act = { items: { l: shop ? E2("Agregar producto", "Add product") : E2("Agregar plato", "Add item"), icon: "plus", onClick: () => { c.setUi({ mNewCat: null, mMore: false }); c.det("item:new"); } },
    cats: { l: shop ? E2("Nueva sección", "New section") : E2("Nueva categoría", "New category"), icon: "plus", onClick: () => c.det("mcat:new") }, grps: { l: E2("Nuevo grupo", "New group"), icon: "plus", onClick: () => { c.setUi({ mGrpSug: null }); c.det("mgrp:new"); } } }[v as "items"] ?? undefined;
  const out: (Bloque | null)[] = [{ type: "head", eye: E2("LO QUE VENDES", "WHAT YOU SELL"), t: shop ? E2("Productos", "Products") : E2("Menú", "Menu"), onBack: () => c.go("mod"), act,
    s: shop ? E2("Lo que pones aquí sale en la pestaña Productos de tu página: precio, cómo se vende, tallas y lo que solo se vende en la tienda.", "What you add here shows in the Products tab of your page: price, how it is sold, sizes and in-store-only items.") : undefined }];
  const nMano = M.items.filter((i) => i.hidden && esMano(i.hiddenReason)).length, nH = M.items.filter((i) => i.hidden).length - nMano;
  if (M.off.menu || M.off.pedidos) out.push({ type: "note", tone: "danger", icon: "warning", t: M.off.menu ? E2(`To’Latino pausó tu Menú: la pestaña no sale en tu página. Motivo: ${M.off.menu}`, `To’Latino paused your Menu: the tab does not show on your page. Reason: ${M.off.menu}`) : E2(`To’Latino pausó tus pedidos en línea: tu menú se ve, pero no se puede pedir. Motivo: ${M.off.pedidos}`, `To’Latino paused your online orders: your menu shows but cannot be ordered. Reason: ${M.off.pedidos}`) });
  if (nMano) out.push({ type: "note", tone: "warn", icon: "clock", t: E2(...enRevision(nMano)) });
  if (nH) out.push({ type: "note", tone: "danger", icon: "ban", t: nH === 1 ? E2("1 plato lo ocultó To’Latino: no sale en tu menú.", "1 item was hidden by To’Latino: it is not on your menu.") : E2(`${nH} platos los ocultó To’Latino: no salen en tu menú.`, `${nH} items were hidden by To’Latino: they are not on your menu.`) });
  // 0782 · Un negocio en otro estado que su ciudad cobra el impuesto del suyo; sin esa tasa no vende, y aquí se le dice por qué.
  if (M.estadoFuera && M.items.some((i) => i.sell && !i.hidden && i.sinTasa)) out.push({ type: "note", tone: "warn", icon: "info", t: E2(`Tu dirección está en ${estadoNombre(M.estadoFuera).es}. Todavía no tenemos el impuesto de ese estado para lo marcado «Sin impuesto»: sale en tu página y no se vende en la app hasta que lo pongamos.`, `Your address is in ${estadoNombre(M.estadoFuera).en}. We don’t have that state’s tax yet for what is marked “No tax set”: it shows on your page and isn’t sold in the app until we set it.`) });
  if (M.cfg.pause) out.push({ type: "note", tone: "ink", icon: "clock", t: E2(`Pedidos en línea en pausa hasta ${horaLocal(c, M.cfg.pause)}. Tu menú se sigue viendo.`, `Online orders paused until ${horaLocal(c, M.cfg.pause)}. Your menu still shows.`), cta: E2("Reanudar", "Resume"), onCta: () => c.run(() => menuAjustes(c.d.id, { pause: null }), E2("Recibes pedidos otra vez.", "Taking orders again.")) });
  const V: [string, string, number, string][] = [["items", shop ? E2("Productos", "Products") : E2("Platos", "Items"), M.items.length, shop ? "bag" : "restaurant"], ["cats", shop ? E2("Secciones", "Sections") : E2("Categorías", "Categories"), M.sections.length, "grid"], ["grps", E2("Opciones", "Options"), M.groups.length, "filter"], ["inv", E2("Inventario", "Stock"), nAgo + nOff, "bag"], ["hrs", E2("Horarios", "Hours"), 0, "clock"]];
  out.push({ type: "utabs", wrap: c.desk, items: V.map(([k, l, n, icon]) => ({ l, icon, n: k === "hrs" ? undefined : String(n), warn: k === "inv" && n > 0, on: v === k, onClick: () => c.setUi({ mv: k, msel: null, mAsk: null, mBulk: null, mq: "", mInvAdd: false, mOrd: false, mOrdC: null }) })) });
  // Comida, panel nuevo · «Platos | Cocina»: las estaciones y el tope cada 15 minutos (limpio/Estaciones.tsx, que se baja solo aquí).
  const coc = c.comida?.menu;
  if (coc && (coc.on || !!coc.tope?.on)) {
    const tabs: Bloque = { type: "chips", items: ([["platos", E2("Platos", "Items")], ["cocina", E2("Cocina", "Kitchen")]] as const).map(([k, l]) => ({ l, v: (ui.mTab ?? "platos") === k ? "selected" : "filter", onClick: () => c.setUi({ mTab: k }) })) };
    const h = out[0] as Extract<Bloque, { type: "head" }>;
    if (ui.mTab === "cocina") return { blocks: [{ ...h, act: undefined, eye: undefined, s: undefined }, tabs, { type: "pieza", el: <Estaciones c={c} /> }], ed: null };
    out.splice(1, 0, tabs);
  }
  const body = v === "cats" ? catsV(c, M) : v === "grps" ? grpsV(c, M) : v === "inv" ? invV(c, M) : v === "hrs" ? hrsV(c, M) : itemsV(c, M);
  return { blocks: [...out, ...body], ed: null };
}

export function horaLocal(c: Ctx, iso: string) {
  const d = new Date(iso), h = Number(new Intl.DateTimeFormat("en-US", { timeZone: c.d.hoy.tz, hour: "numeric", hour12: false }).format(d)) % 24, m = Number(new Intl.DateTimeFormat("en-US", { timeZone: c.d.hoy.tz, minute: "numeric" }).format(d));
  const hoy = new Intl.DateTimeFormat("en-CA", { timeZone: c.d.hoy.tz }).format(new Date()), dia = new Intl.DateTimeFormat("en-CA", { timeZone: c.d.hoy.tz }).format(d);
  return dia !== hoy && h === 6 && m === 0 ? c.E2("mañana", "tomorrow") : tl(h * 60 + m);
}

function mRow(c: Ctx, M: MenuPanel, i: MItem): Fila {
  const { E2, ui } = c, sel: string[] | null = ui.msel ?? null, on = !!sel && sel.includes(i.id), low = M.cfg.low;
  const offO = i.grp.reduce((a, k) => a + (M.groups.find((g) => g.id === k)?.options.filter((x) => !x.on).length ?? 0), 0);
  const isLow = i.stk !== "none" && !i.ago && low > 0 && i.left <= low;
  // La etiqueta va corta: en el teléfono, una larga deja el nombre del plato sin ancho. Lo que significa va en su línea de abajo.
  const meta = [i.ago ? agoL(c, i.agoU).toUpperCase() : null, i.sell && !i.hidden && !i.ago && i.sinTasa ? E2("NO SE VENDE", "NOT SOLD") : null, offO ? (offO > 1 ? E2(`${offO} OPCIONES AGOTADAS`, `${offO} OPTIONS OUT`) : E2("1 OPCIÓN AGOTADA", "1 OPTION OUT")) : null,
    i.stk === "day" && !i.ago && !isLow ? E2(`QUEDAN ${i.left} DE ${i.par}`, `${i.left} OF ${i.par} LEFT`) : null, i.stk === "qty" && !i.ago && !isLow ? E2(`${i.left} EN STOCK`, `${i.left} IN STOCK`) : null,
    i.avail === "own" ? avL(c, "own", true, i.av) || null : null, i.sell && i.ch.length === 1 ? (i.ch[0] === "pick" ? E2("SOLO RECOGER", "PICKUP ONLY") : E2("SOLO DELIVERY", "DELIVERY ONLY")) : null,
    i.maxQ ? E2(`MÁX. ${i.maxQ} POR PEDIDO`, `MAX ${i.maxQ} PER ORDER`) : null,
    i.shop ? skL(c, i.shop.k).toUpperCase() : null, i.shop?.tallas.length ? i.shop.tallas.map((t) => `${t.label} ${t.stock}`).join(" ") : null,
    i.edad ? E2("21+ · SOLO EN LA TIENDA", "21+ · IN STORE ONLY") : i.tienda ? E2("SOLO EN LA TIENDA", "IN STORE ONLY") : null, i.shop?.ebt ? "EBT" : null,
    i.rest && c.d.cat !== "NEG-TIENDA" ? E2("NO VA CON DOORDASH", "NOT BY DOORDASH") : null].filter(Boolean).join(" · ");
  const tag = i.hidden ? E2(...etiquetaOculto(i.hiddenReason)) : i.ago ? E2("AGOTADO", "SOLD OUT") : !i.sell ? E2("SOLO CATÁLOGO", "CATALOG ONLY") : i.sinTasa ? E2("SIN IMPUESTO", "NO TAX SET") : isLow ? E2(`QUEDAN ${i.left}`, `${i.left} LEFT`) : null;
  const pp = i.hidden ? null : ponPrecioTag(c, M.sug, i.id); // CA-5 · de una plantilla y sin precio: no sale hasta tenerlo
  const o: Fila = { key: i.id, ...img(i), imgW: "56px", t: i.name.es, s: i.desc.es || E2("Sin descripción", "No description"), m: meta || undefined, mFg: i.ago ? "var(--tl-danger)" : undefined, r: `${fp(i.cents)}${porUnidad(E2, i.unit)}`, tag, tone: i.hidden || i.ago || (i.sell && i.sinTasa) ? "danger" : isLow ? "ink" : "neutral", dim: (i.ago || i.hidden) && !sel };
  const fp0 = i.hidden || sel ? null : faltaPermiso(c, i.id); // CA-7a · sin su permiso no sale: lo dice y lleva a Tus licencias
  if (fp0) return { ...o, ...fp0, ...(pp ? { r: undefined } : {}), onClick: () => c.det(`item:${i.id}`) };
  if (pp) Object.assign(o, pp, { r: undefined }); // sin precio no se enseña «$0» ni el interruptor de agotado: no hay nada que agotar todavía
  if (sel) { const tgl = () => c.setUi({ msel: on ? sel.filter((x) => x !== i.id) : [...sel, i.id] }); return { ...o, sel: { on, onClick: tgl }, onClick: tgl, chev: false, ...(on ? { bd: "1.5px solid var(--tl-ink)" } : {}) }; }
  if (pp) return { ...o, onClick: () => c.det(`item:${i.id}`) };
  const ask = ui.mAsk === i.id;
  return { ...o, tgOn: !i.ago, onTg: () => (i.ago ? c.run(() => platoAgotar(c.d.id, i.id, false, "hoy"), E2(`«${i.name.es}» se puede pedir otra vez.`, `“${i.name.es}” can be ordered again.`)) : c.setUi({ mAsk: ask ? null : i.id })),
    onClick: () => c.det(`item:${i.id}`),
    acts: ask ? [{ l: E2("Agotado hoy · vuelve mañana", "Sold out today · back tomorrow"), v: "primary", icon: "ban", onClick: () => { c.setUi({ mAsk: null }); c.run(() => platoAgotar(c.d.id, i.id, true, "hoy"), E2(`«${i.name.es}» agotado · vuelve mañana.`, `“${i.name.es}” sold out · back tomorrow.`)); } },
      { l: E2("Hasta que lo active", "Until I turn it on"), onClick: () => { c.setUi({ mAsk: null }); c.run(() => platoAgotar(c.d.id, i.id, true, "manual"), E2(`«${i.name.es}» agotado · hasta que lo actives.`, `“${i.name.es}” sold out · until you turn it on.`)); } },
      { l: E2("Cancelar", "Cancel"), v: "soft", onClick: () => c.setUi({ mAsk: null }) }] : undefined };
}

function itemsV(c: Ctx, M: MenuPanel): (Bloque | null)[] {
  const { E2, ui, d } = c, q = norm(ui.mq || ""), f = ui.mf || "all", sel: string[] | null = ui.msel ?? null, out: (Bloque | null)[] = [];
  const nFix = M.items.filter(fix).length;
  out.push(ponPrecioNota(c, M.sug, M.mod));
  if (nFix && f !== "fix" && !sel) { const np = M.items.filter((i) => !i.photos.length).length, ne = M.items.filter((i) => !i.name.en).length, nd = M.items.filter((i) => !i.desc.es).length;
    out.push({ type: "note", tone: "info", icon: "image", t: [np ? E2(`${np} sin foto`, `${np} without photo`) : null, ne ? E2(`${ne} sin nombre en inglés`, `${ne} without English name`) : null, nd ? E2(`${nd} sin descripción`, `${nd} without description`) : null].filter(Boolean).join(" · ") + E2(". Con foto y descripción se piden más.", ". With a photo and description they sell more."), cta: E2("Ver", "See"), onCta: () => c.setUi({ mf: "fix" }) }); }
  out.push({ type: "search", val: ui.mq || "", ph: E2("Buscar en tu menú", "Search your menu"), onChange: (x) => c.setUi({ mq: x }), onClear: () => c.setUi({ mq: "" }), link: sel ? E2("Listo", "Done") : E2("Seleccionar", "Select"), linkOn: !!sel, onLink: () => c.setUi({ msel: sel ? null : [], mAsk: null, mBulk: null, mOrdC: null }) });
  const FL: [string, string, number][] = ([["all", E2("Todos", "All"), M.items.length], ["ago", E2("Agotados", "Sold out"), M.items.filter((i) => i.ago).length], ["cat", E2("Solo catálogo", "Catalog only"), M.items.filter((i) => !i.sell).length], ["fix", E2("Para completar", "To complete"), nFix]] as [string, string, number][]).filter((x) => x[0] === "all" || x[2] > 0 || f === x[0]);
  if (FL.length > 1) out.push({ type: "chips", items: FL.map(([k, l, n]) => ({ l: `${l} · ${n}`, v: f === k ? "selected" : "filter", onClick: () => c.setUi({ mf: k }) })) });
  const match = (i: MItem) => (!q || norm(`${i.name.es} ${i.name.en} ${i.desc.es}`).includes(q)) && (f === "all" || (f === "ago" ? i.ago : f === "cat" ? !i.sell : fix(i)));
  const vis = M.items.filter(match);
  if (sel) out.push(bulkB(c, M, vis));
  let first = true, any = false;
  for (const s of M.sections) {
    const L = M.items.filter((i) => i.sec === s.id && match(i));
    if (!L.length && (q || f !== "all")) continue;
    any = true;
    const k = [s.name.es.toUpperCase(), String(L.length), s.avail === "own" ? avL(c, "own", true, s.av) : null, s.visible ? null : E2("OCULTA", "HIDDEN")].filter(Boolean).join(" · ");
    const plain = !sel && !q && f === "all", ord = plain && ui.mOrdC === s.id;
    out.push({ type: "group", k, first, link: sel ? undefined : ord ? E2("Listo", "Done") : E2("Editar", "Edit"), onLink: () => (ord ? c.setUi({ mOrdC: null }) : c.det(`mcat:${s.id}`)), link2: plain && !ord && L.length > 1 ? E2("Ordenar", "Reorder") : undefined, onLink2: () => c.setUi({ mOrdC: s.id, mAsk: null }) });
    first = false;
    out.push(L.length ? { type: "rows", items: L.map((i, j) => (ord ? { key: i.id, ...img(i), imgW: "44px", compact: true, t: i.name.es, s: fp(i.cents), bd: "1.5px solid rgba(11,14,18,.14)", chev: false,
      acts: [j > 0 ? { l: E2("Subir", "Move up"), v: "soft", onClick: () => c.run(() => platoMover(c.d.id, i.id, -1)) } : null, j < L.length - 1 ? { l: E2("Bajar", "Move down"), v: "soft", onClick: () => c.run(() => platoMover(c.d.id, i.id, 1)) } : null].filter(Boolean) as Fila["acts"] } : mRow(c, M, i))) }
      : { type: "rows", items: [{ icon: "plus", t: E2("Sin platos todavía", "No items yet"), s: E2(`Agrega el primero de ${s.name.es}.`, `Add the first one to ${s.name.es}.`), onClick: () => { c.setUi({ mNewCat: s.id, mMore: false }); c.det("item:new"); } }] });
  }
  if (!M.sections.length) out.push({ type: "empty", icon: "restaurant", t: E2("Tu menú está vacío", "Your menu is empty"), s: E2("Crea una categoría (ej. Almuerzo) y agrega tu primer plato.", "Create a category (e.g. Lunch) and add your first item."), cta: E2("Nueva categoría", "New category"), onCta: () => c.det("mcat:new") });
  else if (!any) out.push({ type: "empty", icon: "search", t: E2("Nada con esa búsqueda", "Nothing matches"), s: "", cta: E2("Ver todo", "Show all"), onCta: () => c.setUi({ mq: "", mf: "all" }) });
  if (M.carta && !sel && !q && f === "all") out.push({ type: "rows", items: [{ icon: "image", t: E2("Leer tu menú de una foto", "Read your menu from a photo"), s: E2("Manda fotos de tu carta y te lo dejamos escrito para que lo revises. Nada sale hasta que tú lo publiques.", "Send photos of your menu and we write it out for you to check. Nothing shows until you publish it."), onClick: () => c.det("carta") }] });
  if (!sel && !q && f === "all") out.push(...sugeridosCatBloques(c, M.sug, M.mod), ...alcoholSugeridos(c, M.sug));
  if (!d.pro) out.push({ type: "note", tone: "warn", t: E2(`Con Free se ven ${d.itemsFree} platos en tu página y hasta ${d.tope} pedidos en línea al mes.`, `On Free, ${d.itemsFree} items show on your page and up to ${d.tope} online orders a month.`) });
  return out;
}

function bulkB(c: Ctx, M: MenuPanel, vis: MItem[]): Bloque {
  const { E2, ui } = c, sel: string[] = ui.msel ?? [], n = sel.length, mb: string | null = ui.mBulk ?? null;
  const done = (t: string) => () => c.setUi({ msel: [], mBulk: null });
  const lote = (op: string, val: string | undefined, t: string) => c.run(() => platosLote(c.d.id, sel, op, val),
    // Lo que quedó sin tocar por no tener precio, o por un aviso de derechos de autor, lo dice el servidor (r.fuera, r.aviso): nunca «Listo en todos» si no fue así.
    (r) => (r.fuera ? `${E2(`Listo en ${n - r.fuera}.`, `Done on ${n - r.fuera}.`)} ${E2(r.aviso.es, r.aviso.en)}` : t), done(t));
  const A = (k: string, l: string, icon: string, fn: () => void) => ({ l, icon, on: mb === k, off: !n, onClick: () => { if (n) fn(); } });
  const tog = (k: string) => () => c.setUi({ mBulk: mb === k ? null : k });
  let sub: { l: string; danger?: boolean; onClick: () => void }[] = [], subK = "";
  if (mb === "move") { subK = E2("MOVER A", "MOVE TO"); sub = M.sections.map((s) => ({ l: s.name.es, onClick: () => lote("move", s.id, E2(`${n} movidos a ${s.name.es}.`, `${n} moved to ${s.name.es}.`)) })); }
  if (mb === "price") { subK = E2(`CAMBIAR PRECIO · REDONDEA A ${fp(25)}`, `CHANGE PRICE · ROUNDS TO ${fp(25)}`); sub = [["p5", "+5 %"], ["p10", "+10 %"], ["a50", `+${fp(50)}`], ["a100", "+$1"], ["m100", "−$1"]].map(([k, l]) => ({ l: l!, onClick: () => lote("price", k, E2(`Precio nuevo en ${n} platos. Los pedidos ya hechos no cambian.`, `New price on ${n} items. Orders already placed do not change.`)) })); }
  if (mb === "ch") { subK = E2("SE PIDEN", "ORDERED"); sub = [["ambos", E2("Delivery y recoger", "Delivery and pickup")], ["pick", E2("Solo recoger", "Pickup only")], ["cat", E2("Solo catálogo", "Catalog only")]].map(([k, l]) => ({ l: l!, onClick: () => lote("ch", k, E2(`Listo: ${l!.toLowerCase()} · ${n} platos.`, `Done: ${l!.toLowerCase()} · ${n} items.`)) })); }
  if (mb === "del") { subK = E2(`¿QUITAR ${n} DEL MENÚ? LOS PEDIDOS YA HECHOS LOS CONSERVAN.`, `REMOVE ${n} FROM THE MENU? PAST ORDERS KEEP THEM.`); sub = [{ l: E2(`Sí, quitar ${n}`, `Yes, remove ${n}`), danger: true, onClick: () => lote("del", undefined, E2(`${n} quitados del menú.`, `${n} removed from the menu.`)) }, { l: E2("Cancelar", "Cancel"), onClick: tog("del") }]; }
  const allOn = vis.length > 0 && vis.every((i) => sel.includes(i.id));
  void done;
  return { type: "bulk", t: n ? (n === 1 ? E2("1 seleccionado", "1 selected") : E2(`${n} seleccionados`, `${n} selected`)) : E2("Toca los platos que quieres cambiar", "Tap the items to change"),
    allL: allOn ? E2("Ninguno", "None") : E2("Todos", "All"), onAll: () => c.setUi({ msel: allOn ? [] : vis.map((i) => i.id) }), onClose: () => c.setUi({ msel: null, mBulk: null }), top: c.desk ? "12px" : "66px",
    acts: [A("ago", E2("Agotar hoy", "Sold out today"), "ban", () => lote("ago", undefined, E2(`${n} agotados hasta mañana.`, `${n} sold out until tomorrow.`))), A("on", E2("Activar", "Turn on"), "check", () => lote("on", undefined, E2(`${n} se pueden pedir otra vez.`, `${n} can be ordered again.`))),
      A("move", E2("Mover a…", "Move to…"), "grid", tog("move")), A("price", E2("Precio", "Price"), "dollar", tog("price")), A("ch", E2("Dónde se pide", "Where ordered"), "bag", tog("ch")), A("del", E2("Quitar", "Remove"), "trash", tog("del"))],
    sub, subK };
}

function catsV(c: Ctx, M: MenuPanel): (Bloque | null)[] {
  const { E2, ui } = c, many = M.sections.length > 1, ord = !!ui.mOrd && many;
  if (!M.sections.length) return [{ type: "empty", icon: "grid", t: E2("Sin categorías", "No categories"), s: E2("Ej. Desayunos, Almuerzo, Bebidas.", "e.g. Breakfast, Lunch, Drinks."), cta: E2("Nueva categoría", "New category"), onCta: () => c.det("mcat:new") }];
  return [{ type: "rows", k: E2("EN TU MENÚ, EN ESTE ORDEN", "ON YOUR MENU, IN THIS ORDER"), link: many ? (ord ? E2("Listo", "Done") : E2("Ordenar", "Reorder")) : undefined, onLink: () => c.setUi({ mOrd: !ord }), items: M.sections.map((s, i) => {
    const its = M.items.filter((x) => x.sec === s.id), n = its.length, ph = its.find((z) => z.photos.length);
    const o: Fila = { key: s.id, ...(ph ? { ...img(ph), imgW: "44px" } : { icon: n ? "grid" : "plus", ibg: "rgba(11,14,18,.05)", ifg: "rgba(11,14,18,.6)" }), t: s.name.es, s: n ? (n === 1 ? E2("1 plato", "1 item") : E2(`${n} platos`, `${n} items`)) : E2("Sin platos", "No items"),
      m: [n ? null : E2("VACÍA · NO SALE EN TU MENÚ", "EMPTY · NOT ON YOUR MENU"), s.visible ? null : E2("OCULTA", "HIDDEN"), s.avail === "own" ? avL(c, "own", true, s.av) : null].filter(Boolean).join(" · ") || undefined, dim: !s.visible };
    if (ord) return { ...o, chev: false, bd: "1.5px solid rgba(11,14,18,.14)", acts: [i > 0 ? { l: E2("Subir", "Move up"), v: "soft", onClick: () => c.run(() => categoriaMover(c.d.id, s.id, -1)) } : null, i < M.sections.length - 1 ? { l: E2("Bajar", "Move down"), v: "soft", onClick: () => c.run(() => categoriaMover(c.d.id, s.id, 1)) } : null].filter(Boolean) as Fila["acts"] };
    return { ...o, tgOn: s.visible, onTg: () => c.run(() => categoriaVisible(c.d.id, s.id, !s.visible), s.visible ? E2(`${s.name.es} oculta. Sus platos no se borran.`, `${s.name.es} hidden. Its items are kept.`) : E2(`${s.name.es} se ve otra vez.`, `${s.name.es} shows again.`)), onClick: () => c.det(`mcat:${s.id}`) };
  }) }];
}

function grpsV(c: Ctx, M: MenuPanel): (Bloque | null)[] {
  const { E2 } = c;
  if (!M.groups.length) return [{ type: "empty", icon: "filter", t: E2("Sin grupos de opciones", "No option groups"), s: E2("Un grupo se arma una vez y se usa en varios platos. Ej. Elige la carne, Tamaño, Agrégale.", "Build a group once and use it on many items. e.g. Choose the meat, Size, Add-ons."), cta: E2("Crear grupo", "Create group"), onCta: () => c.det("mgrp:new") }];
  return [{ type: "rows", items: M.groups.map((g) => { const u = usos(M, g.id).length, off = g.options.filter((o) => !o.on).length, all = off && off === g.options.length;
    return { key: g.id, icon: "filter", t: g.name.es, s: g.options.slice(0, 3).map((o) => o.es + (o.cents ? ` +${fp(o.cents)}` : "")).join(", ") + (g.options.length > 3 ? E2(` y ${g.options.length - 3} más`, ` and ${g.options.length - 3} more`) : ""),
      m: [grpRule(c, g).toUpperCase(), u ? (u === 1 ? E2("EN 1 PLATO", "ON 1 ITEM") : E2(`EN ${u} PLATOS`, `ON ${u} ITEMS`)) : null].filter(Boolean).join(" · "),
      tag: all ? E2("TODAS AGOTADAS", "ALL SOLD OUT") : off ? (off > 1 ? E2(`${off} AGOTADAS`, `${off} OUT`) : E2("1 AGOTADA", "1 OUT")) : !u ? E2("SIN USAR", "UNUSED") : null, tone: off ? "danger" : "neutral", onClick: () => c.det(`mgrp:${g.id}`) }; }) }];
}

function invV(c: Ctx, M: MenuPanel): (Bloque | null)[] {
  const { E2, ui } = c, q = norm(ui.mq || ""), low = M.cfg.low, out: (Bloque | null)[] = [], secN = (i: MItem) => M.sections.find((s) => s.id === i.sec)?.name.es ?? "";
  const qch = (i: MItem, dd: number) => c.run(() => platoCuenta(c.d.id, i.id, dd), (i.left + dd) <= 0 ? E2(`Se acabó «${i.name.es}»: agotado hasta mañana.`, `“${i.name.es}” ran out: sold out until tomorrow.`) : undefined);
  const offRow = (i: MItem): Fila => ({ key: i.id, ...img(i), imgW: "44px", compact: true, t: i.name.es, s: `${agoL(c, i.agoU)} · ${secN(i)}`, tag: E2("AGOTADO", "SOLD OUT"), tone: "danger", acts: [{ l: E2("Ya hay · activar", "Back · turn on"), icon: "check", onClick: () => c.run(() => platoAgotar(c.d.id, i.id, false, "hoy"), E2(`«${i.name.es}» se puede pedir otra vez.`, `“${i.name.es}” can be ordered again.`)) }] });
  const onRow = (i: MItem): Fila => ({ key: i.id, ...img(i), imgW: "44px", compact: true, t: i.name.es, s: secN(i), acts: [{ l: E2("Agotado hoy", "Sold out today"), icon: "ban", onClick: () => c.run(() => platoAgotar(c.d.id, i.id, true, "hoy"), E2(`«${i.name.es}» agotado · vuelve mañana.`, `“${i.name.es}” sold out · back tomorrow.`)) }, { l: E2("Hasta que lo active", "Until I turn it on"), onClick: () => c.run(() => platoAgotar(c.d.id, i.id, true, "manual"), E2(`«${i.name.es}» agotado · hasta que lo actives.`, `“${i.name.es}” sold out · until you turn it on.`)) }] });
  const optRows = (flt: (o: MGrp["options"][number]) => boolean): Fila[] => M.groups.flatMap((g) => { const u = usos(M, g.id).length; return g.options.map((o, j) => ({ o, j })).filter(({ o }) => flt(o)).map(({ o, j }) => ({
    key: `${g.id}:${j}`, icon: "filter", ...(o.on ? {} : { ibg: "rgba(192,57,43,.08)", ifg: "var(--tl-danger)" }), compact: true, t: o.es, s: E2(`Opción de «${g.name.es}» · en ${u} ${u === 1 ? "plato" : "platos"}`, `Option in “${g.name.es}” · on ${u} ${u === 1 ? "item" : "items"}`),
    tag: o.on ? null : E2("AGOTADA", "SOLD OUT"), tone: "danger",
    acts: [o.on ? { l: E2("Agotar", "Sold out"), icon: "ban", onClick: () => c.run(() => grupoOpcion(c.d.id, g.id, j, false), E2(`«${o.es}» agotada en ${u} platos.`, `“${o.es}” sold out on ${u} items.`)) } : { l: E2("Ya hay · activar", "Back · turn on"), icon: "check", onClick: () => c.run(() => grupoOpcion(c.d.id, g.id, j, true), E2(`«${o.es}» se puede elegir otra vez.`, `“${o.es}” can be picked again.`)) }] })); });
  out.push({ type: "search", val: ui.mq || "", ph: E2("¿Qué se acabó? Busca plato u opción", "What ran out? Search item or option"), onChange: (x) => c.setUi({ mq: x }), onClear: () => c.setUi({ mq: "" }) });
  if (q) {
    const its = M.items.filter((i) => norm(`${i.name.es} ${i.name.en}`).includes(q)), ops = optRows((o) => norm(`${o.es} ${o.en}`).includes(q));
    if (!its.length && !ops.length) out.push({ type: "empty", icon: "search", t: E2("Nada con ese nombre", "Nothing with that name"), s: "" });
    if (its.length) out.push({ type: "rows", k: E2("PLATOS", "ITEMS"), items: its.map((i) => (i.ago ? offRow(i) : onRow(i))) });
    if (ops.length) out.push({ type: "rows", k: E2("OPCIONES", "OPTIONS"), items: ops });
    return out;
  }
  const offI = M.items.filter((i) => i.ago), offO = optRows((o) => !o.on);
  out.push({ type: "group", k: E2(`AGOTADO AHORA · ${offI.length + offO.length}`, `SOLD OUT NOW · ${offI.length + offO.length}`), first: true });
  if (!offI.length && !offO.length) out.push({ type: "note", tone: "ok", t: E2("Todo tu menú se puede pedir.", "Your whole menu can be ordered.") });
  if (offI.length) out.push({ type: "rows", items: offI.map(offRow) });
  if (offO.length) out.push({ type: "rows", k: offI.length ? E2("OPCIONES", "OPTIONS") : undefined, items: offO });
  const cnt = M.items.filter((i) => i.stk !== "none"), add = !!ui.mInvAdd;
  out.push({ type: "group", k: E2("LO QUE CUENTAS", "WHAT YOU COUNT"), link: add ? E2("Listo", "Done") : E2("Contar otro plato", "Count another item"), onLink: () => c.setUi({ mInvAdd: !add }) });
  out.push(cnt.length ? { type: "rows", items: cnt.map((i) => { const isLow = !i.ago && low > 0 && i.left <= low; return { key: i.id, ...img(i), imgW: "44px", compact: true, t: i.name.es,
    s: i.stk === "day" ? E2(`De ${i.par} · vuelve a ${i.par} a las 6 AM`, `Of ${i.par} · back to ${i.par} at 6 AM`) : E2("En stock · vuelve cuando repongas", "In stock · back when you restock"),
    tag: i.ago ? E2("AGOTADO", "SOLD OUT") : isLow ? E2("QUEDAN POCOS", "RUNNING LOW") : null, tone: i.ago ? "danger" : "ink", qv: i.left, onQm: () => qch(i, -1), onQp: () => qch(i, 1), onClick: () => c.det(`item:${i.id}`), chev: false }; }) }
    : { type: "note", tone: "info", t: E2("Cuenta lo que preparas por tanda (ej. 30 sancochos). Al llegar a 0 se agota solo.", "Count what you make in batches (e.g. 30 sancochos). At 0 it sells out on its own.") });
  if (add) out.push({ type: "rows", items: M.items.filter((i) => i.stk === "none").map((i) => ({ key: i.id, ...img(i), imgW: "40px", compact: true, t: i.name.es, s: secN(i),
    acts: [{ l: E2("Por día", "Per day"), icon: "plus", onClick: () => c.run(() => platoCuenta(c.d.id, i.id, 0, "day"), E2(`«${i.name.es}»: 20 por día. Cámbialo con − y +.`, `“${i.name.es}”: 20 per day. Change it with − and +.`)) },
      { l: E2("En stock", "In stock"), icon: "plus", onClick: () => c.run(() => platoCuenta(c.d.id, i.id, 0, "qty"), E2(`«${i.name.es}»: 10 en stock. Cámbialo con − y +.`, `“${i.name.es}”: 10 in stock. Change it with − and +.`)) }] })) });
  out.push({ type: "chips", k: E2("AVÍSAME POR SMS CUANDO QUEDEN", "TEXT ME WHEN THERE ARE"), items: ([[2, "2"], [3, "3"], [5, "5"], [0, E2("No avisar", "Do not alert")]] as [number, string][]).map(([v2, l]) => ({ l, v: M.cfg.low === v2 ? "selected" : "filter", onClick: () => c.run(() => menuAjustes(c.d.id, { low: v2 })) })) });
  return out;
}

function hrsV(c: Ctx, M: MenuPanel): (Bloque | null)[] {
  const { E2, d } = c, cf = M.cfg, ti = (d.hoy.dow + 6) % 7, x = d.horas[ti], cl = x && x.on ? (x.two ? x.b2 : x.b) : null, prep = cf.prep;
  const ch = (k: string, prop: "busy" | "last", opts: [number, string][], help: string): Bloque => ({ type: "chips", k, help, items: opts.map(([v2, l]) => ({ l, v: cf[prop] === v2 ? "selected" : "filter", onClick: () => c.run(() => menuAjustes(c.d.id, { [prop]: v2 })) })) });
  const out: (Bloque | null)[] = [{ type: "group", k: E2("HOY", "TODAY"), first: true },
    { type: "chips", k: E2("PAUSAR PEDIDOS EN LÍNEA", "PAUSE ONLINE ORDERS"), help: cf.pause ? E2(`HASTA ${horaLocal(c, cf.pause).toUpperCase()}`, `UNTIL ${horaLocal(c, cf.pause).toUpperCase()}`) : "",
      items: [...(cf.pause ? [{ l: E2("Reanudar ahora", "Resume now"), v: "filter", onClick: () => c.run(() => menuAjustes(c.d.id, { pause: null }), E2("Recibes pedidos otra vez.", "Taking orders again.")) }] : []),
        ...([["15", "15 min"], ["30", "30 min"], ["60", E2("1 hora", "1 hour")], ["dia", E2("Resto del día", "Rest of the day")]] as [string, string][]).map(([k, l]) => ({ l, v: cf.pause && cf.pauseKind === k ? "selected" : "filter",
          onClick: () => (cf.pause && cf.pauseKind === k ? c.run(() => menuAjustes(c.d.id, { pause: null })) : c.run(() => menuAjustes(c.d.id, { pause: k }), E2("En pausa. Los pedidos que ya tienes siguen igual.", "Paused. Orders you already have stay the same."))) }))] },
    ch(E2("MUCHO TRABAJO · TIEMPO EXTRA", "BUSY · EXTRA TIME"), "busy", [[0, E2("Normal", "Normal")], [10, "+10 min"], [20, "+20 min"], [30, "+30 min"]], E2(`LISTO EN ${prep + cf.busy} MIN`, `READY IN ${prep + cf.busy} MIN`)),
    { type: "group", k: E2("CUÁNDO SE PIDE", "WHEN PEOPLE CAN ORDER") },
    { type: "rows", items: [{ icon: "clock", t: E2("Tu horario", "Your hours"), s: x && x.on ? E2(`Hoy ${fmtH(x.a)}–${fmtH(x.b)}${x.two ? ` · ${fmtH(x.a2)}–${fmtH(x.b2)}` : ""}`, `Today ${fmtH(x.a)}–${fmtH(x.b)}${x.two ? ` · ${fmtH(x.a2)}–${fmtH(x.b2)}` : ""}`) : E2("Hoy cerrado", "Closed today"), onClick: () => c.go("pag", "hor") }] },
    ch(E2("ÚLTIMO PEDIDO EN LÍNEA", "LAST ONLINE ORDER"), "last", [[0, E2("Hasta que cierras", "Until closing")], [15, E2("15 min antes", "15 min before")], [30, E2("30 min antes", "30 min before")], [45, E2("45 min antes", "45 min before")]], cl != null ? E2(`HOY HASTA ${fmtH(cl - cf.last / 60)}`, `TODAY UNTIL ${fmtH(cl - cf.last / 60)}`) : "")];
  if (cf.alergias !== null) out.push({ type: "group", k: E2("ALERGIAS", "ALLERGIES") }, ...alergiaAjuste(c, cf.alergias, (v) => c.run(() => menuAjustes(c.d.id, { alergias: v }), v ? E2("Las atiendes: te llegan con el pedido.", "You take them: they arrive with the order.") : E2("No las atiendes: al pagar se le dice al cliente.", "You don’t take them: the client is told at checkout."))));
  const cs = M.sections.filter((s) => s.avail === "own"), is = M.items.filter((i) => i.avail === "own");
  if (cs.length || is.length) out.push({ type: "group", k: E2("CON HORARIO PROPIO", "WITH THEIR OWN HOURS") }, { type: "rows", items: [
    ...cs.map((s): Fila => { const n = M.items.filter((i) => i.sec === s.id).length; return { key: `s${s.id}`, icon: "grid", t: s.name.es, s: `${avL(c, "own", false, s.av)} · ${n === 1 ? E2("1 plato", "1 item") : E2(`${n} platos`, `${n} items`)}`, onClick: () => c.det(`mcat:${s.id}`) }; }),
    ...is.map((i): Fila => ({ key: `i${i.id}`, ...img(i), imgW: "44px", t: i.name.es, s: avL(c, "own", false, i.av), onClick: () => c.det(`item:${i.id}`) }))] });
  return out;
}

/* Bloques de «Cuándo se ofrece» (mAvB). */
function avB(c: Ctx, F: { d: { avail: string; av: Av | null }; set: (p: Partial<{ avail: string; av: Av | null }>) => void }, sec: MSec | null): (Bloque | null)[] {
  const { E2 } = c, d = F.d, out: (Bloque | null)[] = [];
  const opts: [string, string][] = [...(sec ? [["cat", E2("Como su categoría", "Same as its category")] as [string, string]] : []), ["siempre", E2("Todo el horario", "All hours")], ["own", E2("Horario propio", "Own hours")]];
  out.push({ type: "chips", k: sec ? E2("CUÁNDO SE OFRECE", "WHEN IT IS OFFERED") : E2("CUÁNDO SE PIDE", "WHEN IT CAN BE ORDERED"), help: sec && d.avail === "cat" ? (avL(c, sec.avail, true, sec.av) || E2("TODO EL HORARIO", "ALL HOURS")) : "",
    items: opts.map(([v, l]) => ({ l, v: d.avail === v ? "selected" : "filter", onClick: () => F.set(v === "own" && !d.av ? { avail: v, av: avDef(c) } : { avail: v }) })) });
  if (d.avail === "own" && d.av) { const a = d.av, set = (p: Partial<Av>) => F.set({ av: { ...a, ...p } });
    out.push({ type: "step", t: E2("Desde", "From"), v: tl(a.f), onM: () => set({ f: Math.max(0, a.f - 30) }), onP: () => set({ f: Math.min(a.t - 30, a.f + 30) }) }, { type: "step", t: E2("Hasta", "Until"), v: tl(a.t), onM: () => set({ t: Math.max(a.f + 30, a.t - 30) }), onP: () => set({ t: Math.min(1440, a.t + 30) }) });
    out.push({ type: "chips", k: E2("DÍAS", "DAYS"), items: [1, 2, 3, 4, 5, 6, 0].map((z) => ({ l: MDAY(c.es)[z]!, v: a.d.includes(z) ? "selected" : "filter", onClick: () => set({ d: a.d.includes(z) ? a.d.filter((y) => y !== z) : [...a.d, z] }) })) });
    out.push(a.d.length ? { type: "note", tone: "info", icon: "clock", t: E2("Fuera de ese horario se ve en tu menú, pero no se puede pedir.", "Outside those hours it shows on your menu but cannot be ordered.") } : { type: "note", tone: "warn", t: E2("Elige al menos un día.", "Pick at least one day.") }); }
  return out;
}

/* ── Detalle: plato, categoría, grupo ── */
/* Los grupos del menú como los cuenta lib/linea-menu.ts. */
const gruposDe = (M: MenuPanel): Grupos => Object.fromEntries(M.groups.map((g) => [g.id, { req: g.required, max: g.max, o: g.options.map((o) => ({ k: o.es, cents: o.cents, off: !o.on, max: o.max, ...(o.sub ? { abre: [o.sub] } : {}) })) }]));
export function menuDetalle(c: Ctx, id: string): Sec | null {
  if (!c.menu) return null;
  if (id.startsWith("item:")) return platoDet(c, id.slice(5));
  if (id === "carta") return { blocks: [{ type: "pieza", el: <CartaFoto negocio={c.d.id} es={c.es} onVolver={() => c.closeDet()} onAMano={() => { c.setUi({ mNewCat: null, mMore: false }); c.det("item:new"); }} onListo={() => c.closeDet()} /> }], ed: null };
  if (id.startsWith("combo:")) return comboDet(c, c.menu.combo?.item === id.slice(6) ? c.menu.combo : null, gruposDe(c.menu), () => c.det(`item:${id.slice(6)}`));
  if (id.startsWith("mcat:")) return catDet(c, id.slice(5));
  if (id.startsWith("mgrp:")) return grpDet(c, id.slice(5));
  return null;
}

/* Comida, panel nuevo · de qué estación sale este plato (se guarda al tocar). Un combo se reparte por sus partes. */
function estacionDelPlato(c: Ctx, iid: string): Bloque | null {
  const { E2 } = c, k = c.comida?.menu;
  if (!k?.on || !k.pro || !k.estaciones.length || iid === "new" || k.combos.includes(iid)) return null;
  return { type: "chips", k: E2("De qué estación sale", "Which station makes it"), items: [...k.estaciones, { id: "", nombre: "General" }].map((e) => ({ l: e.nombre, v: (k.mapa[iid] ?? "") === e.id ? "selected" : "filter", onClick: () => { if ((k.mapa[iid] ?? "") !== e.id) void c.run(() => estacionPlatos(c.d.id, [iid], e.id || null)); } })) };
}

type FPlato = Omit<PlatoIn, "av" | "shop" | "tags" | "dietary"> & { av: Av | null; shop: ShopIn | null; dietary: NonNullable<PlatoIn["dietary"]> };
/* Cómo se vende un producto de mercado (peso · unid · plato) o de tienda (unid · talla · plan · serv). */
const SK = (es: unknown): Record<string, [string, string]> => { const E2 = (a: string, b: string) => dosIdiomas(es, a, b); return { peso: [E2("Por libra · se cobra lo que pesa", "Per pound · charged by real weight"), "scale"], unid: [E2("Por unidad", "Each"), "bag"], plato: [E2("Listo para llevar", "Ready to go"), "restaurant"], talla: [E2("Con tallas", "With sizes"), "tag"], plan: [E2("Con plan de pagos", "With payment plan"), "calendar"], serv: [E2("Servicio en la tienda", "In-store service"), "store"] }; };
const skL = (c: Ctx, k: string) => SK(c.es)[k]?.[0] ?? k;
function platoDet(c: Ctx, iid: string): Sec {
  const { E2, ui, es } = c, M = N(c), isNew = iid === "new", it0 = M.items.find((y) => y.id === iid);
  const back = () => c.closeDet(), head = (o: Partial<Extract<Bloque, { type: "head" }>>): Bloque => ({ type: "head", t: "", onBack: back, ...o });
  if (!it0 && !isNew) return { blocks: [head({ t: E2("Ya no está en tu menú", "No longer on your menu") })], ed: null };
  const sec0 = ui.mNewCat || M.sections[0]?.id || "";
  const shop = M.mod === "shop", merc = c.d.cat === "NEG-MERC";
  // TIE-0 · S3 · En Tiendas se aparta, no se cocina ni se reparte: lo que el apartado no lee (lib/apartados.ts) no se ofrece. Lo que ya venía puesto de antes sí sale, para poder quitarlo.
  const tnd = shop && c.d.cat === "NEG-TIENDA";
  const sh0: ShopIn | null = !shop ? null : it0?.shop ? { k: it0.shop.k, ebt: it0.shop.ebt, edad: it0.shop.edad, tienda: it0.shop.tienda, label: it0.shop.label?.es ?? "Talla", tallas: it0.shop.tallas.map((t) => t.label) }
    : { k: merc ? "unid" : "unid", ebt: merc, edad: 0, tienda: false, label: "Talla", tallas: [] };
  const base: FPlato = it0 ? { name: it0.name.es, en: it0.name.en, desc: it0.desc.es, descEn: it0.desc.en, price: textoDeCentavos(it0.cents), sec: it0.sec ?? sec0, tax: it0.tax, photos: it0.photos, sell: it0.sell, ch: it0.ch, ago: it0.ago, agoU: it0.agoU, stk: it0.stk, left: it0.left, par: it0.par, maxQ: it0.maxQ, dietary: it0.dietary, extra: it0.extra, feat: it0.feat, avail: it0.avail, av: it0.av, grp: it0.grp, shop: sh0, rest: it0.rest ?? null, clase: it0.clase, lbStep: it0.lbStep }
    : { name: "", en: "", desc: "", descEn: "", price: "", sec: sec0, tax: shop ? 0 : 6, photos: [], sell: true, ch: ["dlv", "pick"], ago: false, agoU: "hoy", stk: "none", left: 10, par: 10, maxQ: 0, dietary: {}, extra: 0, feat: false, avail: "cat", av: null, grp: [], shop: sh0, rest: null, clase: null };
  const F = c.form<FPlato>(`det:mi:${iid}`, base), d = F.d, setF = F.set, pr = (centavosDe(d.price, 0) || 0) / 100, sec = M.sections.find((s) => s.id === d.sec) ?? null;
  const more = !isNew || ui.mMore === true, out: (Bloque | null)[] = [];
  const mano = notaMano(it0?.hiddenReason); // 1146 · en revisión por lo que dice su nombre: con cómo seguir
  if (mano) out.push({ type: "note", tone: "warn", icon: "clock", t: E2(mano.es, mano.en) });
  else if (it0?.hidden) out.push({ type: "note", tone: "danger", icon: "ban", t: E2(`To’Latino ocultó este plato: no sale en tu menú. Motivo: ${it0.hiddenReason ?? ""}`, `To’Latino hid this item: it is not on your menu. Reason: ${it0.hiddenReason ?? ""}`) });
  out.push(head({ eye: (shop ? E2("PRODUCTOS", "PRODUCTS") : E2("MENÚ", "MENU")) + (sec ? ` · ${sec.name.es.toUpperCase()}` : ""), t: isNew ? (shop ? E2("Nuevo producto", "New product") : E2("Nuevo plato", "New item")) : it0!.name.es, s: isNew ? tnd ? E2("Con nombre, precio y categoría ya sale en tu tienda. Lo demás, cuando puedas.", "With a name, price and category it already shows in your store. The rest, whenever you can.") : E2("Con nombre, precio y categoría ya se puede pedir. Lo demás, cuando puedas.", "Name, price and category are enough to sell. The rest whenever you can.") : undefined }));
  const ptags = [...(d.ago ? [{ label: E2("AGOTADO HOY", "SOLD OUT TODAY"), tone: "danger" }] : []), ...(d.feat ? [{ label: "POPULAR", tone: "action" }] : [])];
  out.push({ type: "mprev", k: tnd ? E2("ASÍ SE VE EN TU TIENDA", "HOW IT LOOKS IN YOUR STORE") : E2("ASÍ SE VE EN TU MENÚ", "HOW IT LOOKS ON YOUR MENU"), name: (es ? d.name : d.en || d.name) || (tnd ? E2("Nombre del producto", "Product name") : E2("Nombre del plato", "Item name")), desc: (es ? d.desc : d.descEn || d.desc) || "", price: `${fp(Math.round(pr * 100))}${d.shop ? (d.shop.k === "peso" ? "/lb" : "") : porUnidad(E2, it0?.unit)}`, tags: ptags, image: d.photos[0] ?? "", off: d.ago });
  const sp: number | null = ui.mph && ui.mph.id === iid ? ui.mph.i : null;
  out.push({ type: "photos", k: E2("FOTOS · LA PRIMERA ES LA PRINCIPAL", "PHOTOS · THE FIRST IS THE MAIN ONE"), count: `${d.photos.length}/5`, cols: 3, items: d.photos.map((p, i) => ({ key: p, bg: `url("${p}")`, tag: i === 0 ? E2("PRINCIPAL", "MAIN") : undefined, on: sp === i, onClick: () => c.setUi({ mph: sp === i ? null : { id: iid, i } }) })),
    addL: E2("Subir foto", "Upload photo"), onAdd: d.photos.length < 5 ? () => c.pickFiles(false, async (fs) => { const r = await subirFoto(fotoDe("item", fs[0]!)); if (r.ok && r.url) setF({ photos: [...F.d.photos, r.url].slice(0, 5) }); else c.toast(r.mensaje ? r.mensaje[es ? "es" : "en"] : E2("No se pudo subir la foto.", "Couldn’t upload the photo.")); }) : undefined,
    selActs: sp != null && d.photos[sp] ? [...(sp > 0 ? [{ l: E2("Hacer principal", "Make main"), icon: "star", onClick: () => { const a = d.photos.slice(), t = a.splice(sp, 1)[0]!; a.unshift(t); setF({ photos: a }); c.setUi({ mph: { id: iid, i: 0 } }); } }] : []), { l: E2("Quitar foto", "Remove photo"), icon: "trash", onClick: () => { setF({ photos: d.photos.filter((_, j) => j !== sp) }); c.setUi({ mph: null }); } }] : [] });
  const gal = c.d.fotos.map((x) => x.url);
  if (gal.length) { out.push({ type: "acts", items: [{ l: ui.mGal ? E2("Cerrar tu galería", "Close your gallery") : E2("Elegir de tu galería", "Pick from your gallery"), icon: "image", onClick: () => c.setUi({ mGal: !ui.mGal }) }] });
    if (ui.mGal) out.push({ type: "photos", cols: 4, items: gal.slice(0, 16).map((ph) => { const on = d.photos.includes(ph); return { key: ph, bg: `url("${ph}")`, on, tag: on ? E2("ELEGIDA", "PICKED") : undefined, onClick: () => { if (on) setF({ photos: d.photos.filter((z) => z !== ph) }); else if (d.photos.length < 5) setF({ photos: [...d.photos, ph] }); else c.toast(E2("Ya tienes 5. Quita una primero.", "You have 5. Remove one first.")); } }; }) }); }
  const fld = (k: string, prop: "name" | "en" | "desc" | "descEn", o: { max: number; area?: boolean; ph?: string; help?: string }): Bloque => ({ type: "field", k, val: String(d[prop] ?? ""), area: o.area, rows: 2, max: o.max, ph: o.ph, help: o.help, im: "text",
    count: `${String(d[prop] ?? "").length}/${o.max}`, onChange: (v) => setF({ [prop]: v } as Partial<FPlato>) });
  out.push({ type: "group", k: E2("NOMBRE Y DESCRIPCIÓN", "NAME AND DESCRIPTION") }, fld(E2("NOMBRE", "NAME"), "name", { max: 60, ph: E2("Ej. La bandera", "e.g. La bandera") }), fld(E2("DESCRIPCIÓN", "DESCRIPTION"), "desc", { max: 140, area: true, ph: E2("Qué lleva. Ej. Cuarto de pollo frito con tostones.", "What it comes with. e.g. Quarter fried chicken with tostones.") }));
  // 9n-2 · «Traducir con El Compa» (L319): el nombre y la descripción en inglés con el traductor propio; se revisa antes de guardar.
  const traducir = () => {
    if (!d.name.trim()) { c.toast(E2("Escribe primero el nombre en español.", "Write the Spanish name first.")); return; }
    c.run(() => panelTraducir(c.d.id, [d.name, d.desc]), E2("Traducido. Revísalo antes de guardar.", "Translated. Check it before saving."), (r) => {
      const en = (r.en ?? []) as string[]; if (!en.length) return;
      setF({ en: (en[0] ?? "").slice(0, 60), descEn: (en[1] ?? "").slice(0, 140) });
    });
  };
  if (more) out.push({ type: "group", k: E2("EN INGLÉS", "IN ENGLISH"), link: E2("Traducir con El Compa", "Translate with El Compa"), onLink: traducir }, fld(E2("NOMBRE", "NAME"), "en", { max: 60, help: E2("Si lo dejas vacío, en inglés se ve el nombre en español.", "If empty, the Spanish name shows in English.") }), fld(E2("DESCRIPCIÓN", "DESCRIPTION"), "descEn", { max: 140, area: true }));
  const req = d.grp.map((k) => M.groups.find((g) => g.id === k)).filter((g): g is MGrp => !!g && g.required && g.options.length > 0);
  const lo = pr + req.reduce((a, g) => a + Math.min(...g.options.map((o) => o.cents)) / 100, 0), hi = pr + req.reduce((a, g) => a + Math.max(...g.options.map((o) => o.cents)) / 100, 0);
  out.push({ type: "group", k: E2("CATEGORÍA Y PRECIO", "CATEGORY AND PRICE"), link: E2("Nueva categoría", "New category"), onLink: () => c.det("mcat:new") },
    { type: "chips", items: M.sections.map((s) => ({ l: s.name.es, v: d.sec === s.id ? "selected" : "filter", onClick: () => setF({ sec: s.id }) })) },
    cajaDinero(E2, { k: E2("PRECIO", "PRICE"), val: d.price, onChange: (price) => setF({ price }), ph: "0.00", ...LIM_NUM.plato, help: pr && hi > lo ? E2(`Con sus opciones obligatorias va de ${fp(Math.round(lo * 100))} a ${fp(Math.round(hi * 100))}.`, `With its required options it goes from ${fp(Math.round(lo * 100))} to ${fp(Math.round(hi * 100))}.`) : undefined }));
  // C-6, pieza 6 · Un plato por libra: de a cuánto se vende. Solo con menu_completo.
  const deA = M.completo && !shop && it0?.unit === "lb";
  if (deA) out.push({ type: "chips", k: E2("SE VENDE DE A", "SOLD BY"), items: LB_PASOS.map((v) => ({ l: v === 1 ? E2("1 libra", "1 pound") : v === 0.5 ? E2("Media", "Half") : E2("Un cuarto", "A quarter"), v: d.lbStep === v ? "selected" : "filter", onClick: () => setF({ lbStep: v }) })) });
  // CA-7a, porción C (reglas 7, 11 y 14) · Por qué se cobra (lo conserva al guardar) y qué es para el impuesto: solo con el catálogo encendido o en algo que salió de un sugerido.
  const T = it0?.tpl ?? null;
  if (!shop && it0 && nombreUnidad(E2, it0.unit)) out.push({ type: "note", tone: "info", icon: "info", t: deA ? E2("El precio es por libra y se cobra lo que el cliente pide. No se pesa.", "The price is per pound and the customer pays for what they order. It is not weighed.") : it0.unit === "lb" ? E2("El precio es por libra y se pide en libras enteras. No se pesa.", "The price is per pound and it is ordered in whole pounds. It is not weighed.") : E2(`El precio es ${nombreUnidad(E2, it0.unit)}: el cliente elige cuántas.`, `The price is ${nombreUnidad(E2, it0.unit)}: the customer picks how many.`) });
  // Un solo selector de impuesto, nunca los dos: con el catálogo encendido o en lo que salió de un sugerido, qué es (con la tasa de su ciudad); en lo demás, el de siempre.
  const pct = (n: number | null) => (n === null ? E2("sin tasa todavía", "no rate yet") : es ? `${n} %` : `${n}%`), deSiempre = d.tax === 0 ? E2("Exento", "Exempt") : E2(`Con impuesto · ${pct(M.tasaCiudad)}`, `Taxed · ${pct(M.tasaCiudad)}`);
  // Con la categoría apagada, lo que ya dice qué es se sigue cobrando por eso: se dice, sin un selector que no cambiaría nada.
  if (d.clase && !M.cat && !T) { const N = CLASE_IMPUESTO_NOMBRE[d.clase as ClaseImpuesto], n = E2(N.es, N.en), t = M.tasas[d.clase] ?? null;
    out.push({ type: "note", tone: "info", icon: "info", t: d.clase === "exento" ? E2(`Para el impuesto es «${n}»: no se cobra impuesto.`, `For tax it is “${n}”: no tax is charged.`) : t === null ? E2(`Para el impuesto es «${n}». Todavía no hay tasa para eso en tu ciudad: no se vende en la app.`, `For tax it is “${n}”. There is no rate for that in your city yet: it is not sold in the app.`) : E2(`Para el impuesto es «${n}»: se cobra ${pct(t)}.`, `For tax it is “${n}”: ${pct(t)} is charged.`) });
  } else if (M.cat || T) {
    const vale = d.clase ?? T?.clase ?? null, laDe = (k: string) => M.tasas[k] ?? null;
    out.push({ type: "chips", k: E2("QUÉ ES, PARA EL IMPUESTO", "WHAT IT IS, FOR TAX"), help: d.clase ? E2("LO ELEGISTE TÚ", "YOU CHOSE IT") : T?.clase ? E2("LO DICE EL SUGERIDO", "FROM THE SUGGESTION") : E2("SIN ELEGIR", "NOT CHOSEN"),
      items: CLASES_IMPUESTO.filter((k) => shop || k !== "ropa").map((k) => { const n = E2(CLASE_IMPUESTO_NOMBRE[k].es, CLASE_IMPUESTO_NOMBRE[k].en), t = laDe(k);
        return { l: k === "exento" ? n : `${n} · ${t === null ? E2("sin tasa todavía", "no rate yet") : pct(t)}`, v: vale === k ? "selected" : "filter", onClick: () => setF({ clase: d.clase === k ? null : k }) }; }) });
    if (!vale) out.push({ type: "note", tone: "warn", icon: "info", t: T || isNew ? E2("Elige qué es: con eso se sabe qué impuesto le toca, y sin eso no se vende en la app. Si no estás seguro, pregúntale a tu contador.", "Choose what it is: that tells which tax applies, and without it the item is not sold in the app. If you are not sure, ask your accountant.")
      : E2(`Sigue como estaba: ${deSiempre}. Cuando elijas qué es, se cobra la tasa de tu ciudad para eso. Si no estás seguro, pregúntale a tu contador.`, `It stays as it was: ${deSiempre}. Once you choose what it is, your city’s rate for that applies. If you are not sure, ask your accountant.`) });
    else if (laDe(vale) === null) out.push({ type: "note", tone: "warn", icon: "info", t: E2("Todavía no hay tasa para esto en tu ciudad: sale con su precio y no se vende en la app hasta que la pongamos.", "There is no rate for this in your city yet: it shows with its price and is not sold in the app until we set it.") });
  } else out.push({ type: "chips", k: E2("IMPUESTO", "TAX"), items: [[6, E2(`Con impuesto · ${pct(M.tasaCiudad)}`, `Taxed · ${pct(M.tasaCiudad)}`)], [0, E2("Exento", "Exempt")]].map(([v, l]) => ({ l: l as string, v: (d.tax === 0) === (v === 0) ? "selected" : "filter", onClick: () => setF({ tax: v as number }) })) });
  // Mercados y Tiendas: cómo se vende, tallas, EBT, 21+ y solo en la tienda (lo revisa el servidor).
  if (shop && d.shop) {
    const S0 = d.shop, setS = (p: Partial<ShopIn>) => setF({ shop: { ...S0, ...p } });
    out.push({ type: "group", k: E2("CÓMO SE VENDE", "HOW IT IS SOLD") },
      { type: "chips", items: (merc ? ["peso", "unid", "plato"] : ["unid", "talla", "plan", "serv"]).map((k) => ({ l: skL(c, k), v: S0.k === k ? "selected" : "filter", onClick: () => setS({ k, ...(k === "plato" ? { ebt: false } : {}), ...(k === "talla" && !S0.tallas.length ? { tallas: sh0?.tallas ?? [] } : {}) }) })) });
    if (S0.k === "peso") out.push({ type: "note", tone: "info", icon: "scale", t: E2("El precio es por libra. Se pesa con foto de la balanza y se cobra el peso real.", "The price is per pound. It is weighed with a photo of the scale and the real weight is charged.") });
    if (S0.k === "talla" || (S0.k === sh0?.k && sh0.tallas.length > 0)) out.push(
      { type: "chips", k: E2("SE DICE", "CALLED"), items: [["Talla", E2("Talla", "Size")], ["Número", E2("Número (calzado)", "Number (shoes)")]].map(([v, l]) => ({ l: l!, v: S0.label === v ? "selected" : "filter", onClick: () => setS({ label: v! }) })) },
      { type: "field", k: E2("TALLAS · SEPARADAS POR COMA", "SIZES · COMMA SEPARATED"), val: ui.mTal?.id === iid && enTallas(ui.mTal.v).join() === S0.tallas.join() ? ui.mTal.v : S0.tallas.join(", "), max: 400, ph: "S, M, L, XL, 2X", help: E2("Las nuevas entran en 0: cuántas quedan lo pones en Tu herramienta. Una talla en 0 no se aparta.", "New sizes start at 0: set how many are left in Your tool. A size at 0 cannot be held."),
        onChange: (v) => { c.setUi({ mTal: { id: iid, v } }); setS({ tallas: enTallas(v) }); } }); // lo escrito se queda tal cual: una talla puede llevar espacios
    const filas: Fila[] = [];
    // Lo que fija su sugerido no tiene interruptor: se dice (la base no lo deja bajar).
    const fija = T && (T.edad > 0 || T.tienda), tab = d.rest === "tabaco";
    if (fija) out.push({ type: "note", tone: "info", icon: "shield", t: T.edad ? E2("Es de 21+ y solo se compra en la tienda, con identificación. Viene así en el sugerido y no se puede quitar.", "It is 21+ and only bought in store, with ID. It comes that way in the suggestion and cannot be removed.") : E2("Se compra solo en la tienda. Viene así en el sugerido y no se puede quitar.", "It is only bought in store. It comes that way in the suggestion and cannot be removed.") });
    if (merc && (S0.k === "peso" || S0.k === "unid") && (!T || T.ebt) && (!d.clase || CLASES_EBT.has(d.clase))) filas.push({ icon: "card", t: "EBT / SNAP", s: E2("Solo comida que no está caliente. No alcohol, tabaco, limpieza, desechables ni mascotas.", "Only food that is not hot. No alcohol, tobacco, cleaning items, disposables or pet food."), tgOn: S0.ebt && !S0.edad, onTg: () => setS({ ebt: !S0.ebt }) });
    if (!T?.edad && !tab) filas.push({ icon: "shield", t: E2("Es de 21+ (licor, tabaco, vape)", "21+ (liquor, tobacco, vape)"), s: E2("Sale con su precio, pero solo se compra en la tienda con ID. No se pide ni se aparta en la app.", "Shows with its price, but is only bought in store with ID. Not ordered or held in the app."), tgOn: S0.edad === 21, onTg: () => setS({ edad: S0.edad ? 0 : 21, ...(S0.edad ? {} : { ebt: false, tienda: true }) }) });
    if (!S0.edad && S0.k !== "serv" && !T?.tienda) filas.push({ icon: "store", t: E2("Solo en la tienda", "In store only"), s: E2("Sale en tu página con su precio, pero no se pide ni se aparta.", "Shows on your page with its price, but is not ordered or held."), tgOn: S0.tienda, onTg: () => setS({ tienda: !S0.tienda }) });
    if (filas.length) out.push({ type: "rows", items: filas });
  }
  if (!shop && it0?.edad && !c.alc?.articulos[iid]) out.push({ type: "note", tone: "info", icon: "shield", t: E2("Es de 21+: sale con su precio, pero solo se compra en tu local con identificación. No se pide en la app.", "It is 21+: it shows with its price, but is only bought at your place with ID. It is not ordered in the app.") });
  // 9al-7 · Alcohol: clase, contenido y grado de un artículo ya guardado (AlcoholPanel.tsx; se guarda aparte, con licencia vigente).
  if (d.rest !== "tabaco") out.push(...alcoholArticulo(c, iid)); // el tabaco no se clasifica como alcohol (la base tampoco lo deja)
  // Regla 6 · Lo que su sugerido suele llevar: se le dice al dueño y no sale en la ficha hasta que él lo marca. Con algo ya marcado, no se insiste.
  const suele = Object.keys(d.dietary).length || it0?.tags.length ? [] : MTAGS(es).filter(([k]) => T?.marcas.includes(k)).map(([, l]) => l);
  if (suele.length) out.push({ type: "note", tone: "warn", icon: "shield", t: E2(`Nuestra lista dice que suele llevar o ser: ${suele.join(", ")}. Tu página no dice nada de esto hasta que tú lo marques en «Alergias y dieta», en Más ajustes. Revisa tu receta.`, `Our list says it usually contains or is: ${suele.join(", ")}. Your page says nothing about this until you mark it under “Allergies and diet”, in More settings. Check your recipe.`) });
  if (!more) out.push({ type: "rows", items: [{ icon: "more", t: E2("Más ajustes", "More settings"), s: tnd ? E2("En inglés, disponible o agotado, inventario, si se aparta en la app y Populares. Puedes hacerlo después.", "English, available or sold out, stock, whether it can be held in the app, and Popular. You can do it later.") : E2("En inglés, opciones, inventario, delivery o para recoger, alergias y lo que DoorDash no lleva. Puedes hacerlo después.", "English, options, stock, delivery or pickup, allergens and what DoorDash does not carry. You can do it later."), onClick: () => c.setUi({ mMore: true }) }] });
  if (more) {
    // C-6, pieza 5 · Combo: partes que el cliente elige, a un precio. Solo con menu_completo y en un plato ya guardado.
    if (M.completo && !shop && !isNew && M.combo?.item === iid) { const h = M.combo.combo?.huecos ?? [];
      out.push({ type: "group", k: E2("COMBO", "COMBO") }, { type: "rows", items: [{ icon: "restaurant", t: h.length ? E2(`Es un combo · ${h.length} ${h.length === 1 ? "parte" : "partes"}`, `It is a combo · ${h.length} ${h.length === 1 ? "part" : "parts"}`) : E2("Volverlo un combo", "Turn it into a combo"),
        s: h.length ? h.map((x) => (es ? x.name.es : x.name.en || x.name.es)).join(" · ") : E2("Un precio, y el cliente elige cada parte: plato, acompañante, bebida.", "One price, and the client picks each part: main, side, drink."),
        onClick: () => { if (F.dirty) { c.toast(E2("Guarda primero los cambios de este artículo.", "Save this item’s changes first.")); return; } c.det(`combo:${iid}`); } }] }); }
    const free = M.groups.filter((g) => !d.grp.includes(g.id));
    if (!tnd || d.grp.length) {
    const est = estacionDelPlato(c, iid);
    if (est) out.push(est);
    out.push({ type: "group", k: E2("OPCIONES DEL CLIENTE", "CUSTOMER OPTIONS"), link: E2("Crear grupo", "Create group"), onLink: () => { c.setUi({ mGrpSug: null }); c.det("mgrp:new"); } });
    out.push(d.grp.length ? { type: "rows", items: d.grp.map((k, j) => { const g = M.groups.find((x) => x.id === k); if (!g) return null; const off = g.options.filter((o) => !o.on).length;
      return { key: k, icon: g.required ? "check" : "plus", compact: true, t: g.name.es, s: `${grpRule(c, g)} · ${g.options.length} ${E2("opciones", "options")}`, tag: off ? (off > 1 ? E2(`${off} AGOTADAS`, `${off} OUT`) : E2("1 AGOTADA", "1 OUT")) : null, tone: "danger",
        acts: [...(j > 0 ? [{ l: E2("Subir", "Move up"), v: "soft", onClick: () => { const a = d.grp.slice(); a[j] = a[j - 1]!; a[j - 1] = k; setF({ grp: a }); } }] : []), { l: E2("Quitar de este plato", "Remove from this item"), v: "soft", icon: "trash", onClick: () => setF({ grp: d.grp.filter((x) => x !== k) }) }] }; }).filter(Boolean) as Fila[] }
      : { type: "note", tone: "info", t: E2("Sin opciones: el cliente lo agrega directo con el +.", "No options: the client adds it straight with +.") });
    if (free.length && !tnd) out.push({ type: "chips", k: E2("AGREGAR UN GRUPO QUE YA TIENES", "ADD A GROUP YOU ALREADY HAVE"), items: free.map((g) => ({ l: `+ ${g.name.es}`, v: "filter", onClick: () => setF({ grp: [...d.grp, g.id] }) })) });
    // Regla 8 · Las opciones de su sugerido: con un toque se abre el grupo ya escrito y el dueño pone el precio de cada una. En Tiendas no: al apartar no se eligen opciones.
    const ya = d.grp.map((k) => M.groups.find((g) => g.id === k)?.name.es), sugO = c.d.cat === "NEG-TIENDA" ? [] : (T?.opts ?? []).filter((o) => !ya.includes(o.t.es));
    if (sugO.length) out.push({ type: "rows", k: E2("OPCIONES SUGERIDAS · TÚ PONES EL PRECIO DE CADA UNA", "SUGGESTED OPTIONS · YOU SET EACH PRICE"), items: sugO.map((o): Fila => ({ key: `sgo${o.g}`, icon: "plus", compact: true, t: es ? o.t.es : o.t.en || o.t.es,
      s: `${o.ob ? E2("Obligatorio", "Required") : E2("Opcional", "Optional")} · ${o.o.map((x) => (es ? x.es : x.en || x.es)).join(", ")}`, tag: E2("AGREGAR", "ADD"), tone: "action", chev: false,
      onClick: () => { if (F.dirty) { c.toast(E2("Guarda primero los cambios de este artículo.", "Save this item’s changes first.")); return; } c.setUi({ mGrpSug: { item: iid, g: o.g }, mopt: null }); c.det("mgrp:new"); } })) });
    }
    out.push({ type: "group", k: E2("DISPONIBILIDAD", "AVAILABILITY") }, { type: "rows", items: [{ icon: "check", t: E2("Disponible", "Available"), s: d.ago ? tnd ? E2("Agotado: se ve en tu tienda y no se puede apartar.", "Sold out: shows in your store and cannot be held.") : E2("Agotado: se ve atenuado y no se puede pedir.", "Sold out: shows dimmed and cannot be ordered.") : tnd ? E2("Se puede apartar ahora.", "Can be held now.") : E2("Se puede pedir ahora.", "Can be ordered now."), tgOn: !d.ago, onTg: () => setF({ ago: !d.ago, agoU: "hoy" }) }] });
    if (d.ago) out.push({ type: "chips", k: E2("¿HASTA CUÁNDO?", "UNTIL WHEN?"), items: Object.keys(MAGO).map((k) => ({ l: agoL(c, k), v: d.agoU === k ? "selected" : "filter", onClick: () => setF({ agoU: k }) })) });
    if (!tnd || d.avail === "own") out.push(...avB(c, { d: { avail: d.avail, av: d.av }, set: (p) => setF(p as Partial<FPlato>) }, sec ?? { id: "", name: { es: "", en: "" }, visible: true, avail: "siempre", av: null, sort: 0 }));
    out.push({ type: "group", k: E2("INVENTARIO", "STOCK") }, { type: "chips", k: E2("CÓMO LO CUENTAS", "HOW YOU COUNT IT"), items: ([["none", E2("Sin límite", "No limit")], ["day", E2("Cuenta del día", "Daily count")], ["qty", E2("Cantidad en stock", "Stock quantity")]] as [string, string][]).filter(([v]) => !tnd || v !== "day" || d.stk === "day").map(([v, l]) => ({ l, v: d.stk === v ? "selected" : "filter", onClick: () => setF({ stk: v }) })) });
    if (d.stk === "day") out.push({ type: "step", t: E2("Preparas cada día", "You make each day"), s: E2("Cada mañana vuelve a esta cuenta.", "Resets to this every morning."), v: E2(`${d.par} porciones`, `${d.par} portions`), onM: () => setF({ par: Math.max(1, d.par - 1) }), onP: () => setF({ par: Math.min(300, d.par + 1) }) },
      { type: "step", t: E2("Quedan hoy", "Left today"), s: E2("Baja con cada pedido. En 0 se agota solo.", "Goes down with each order. At 0 it sells out."), v: String(d.left), onM: () => setF({ left: Math.max(0, d.left - 1) }), onP: () => setF({ left: Math.min(300, d.left + 1) }) });
    if (d.stk === "qty") out.push({ type: "step", t: E2("En stock", "In stock"), s: tnd ? E2("Baja con cada apartado. En 0 se agota hasta que repongas.", "Goes down with each hold. At 0 it sells out until you restock.") : E2("Baja con cada pedido. En 0 se agota hasta que repongas.", "Goes down with each order. At 0 it sells out until you restock."), v: String(d.left), onM: () => setF({ left: Math.max(0, d.left - 1) }), onP: () => setF({ left: Math.min(999, d.left + 1) }) });
    const lim = d.maxQ > 0;
    if (!tnd || lim) out.push({ type: "chips", k: E2("MÁXIMO POR PEDIDO", "MAX PER ORDER"), items: [{ l: E2("Sin tope", "No limit"), v: lim ? "filter" : "selected", onClick: () => setF({ maxQ: 0 }) }, { l: E2("Con tope", "Set a limit"), v: lim ? "selected" : "filter", onClick: () => { if (!lim) setF({ maxQ: 3 }); } }] });
    if (lim) out.push({ type: "step", t: E2("Hasta", "Up to"), s: E2("Un cliente no puede pedir más de esta cantidad en un mismo pedido.", "A client cannot order more than this in one order."), v: E2(`${d.maxQ} por pedido`, `${d.maxQ} per order`), onM: () => setF({ maxQ: Math.max(1, d.maxQ - 1) }), onP: () => setF({ maxQ: Math.min(99, d.maxQ + 1) }) });
    out.push({ type: "group", k: tnd ? E2("CÓMO SE COMPRA", "HOW IT IS BOUGHT") : E2("DÓNDE SE PIDE", "WHERE IT IS ORDERED") });
    if (d.rest !== "tabaco") out.push({ type: "rows", items: [{ icon: "bag", t: tnd ? E2("Se aparta en la app", "Can be held in the app") : E2("Se pide en línea", "Ordered online"), s: tnd ? E2("Apagado = sale con su precio y dice «Se compra en la tienda».", "Off = shows with its price and says it is bought in store.") : E2("Apagado = solo catálogo: se ve con su precio, no se pide.", "Off = catalog only: shows with its price, cannot be ordered."), tgOn: d.sell, onTg: () => setF({ sell: !d.sell }) }] });
    if (d.sell && d.rest !== "tabaco" && (!tnd || d.ch.length < 2)) { const tgc = (k: string) => setF({ ch: d.ch.includes(k) ? d.ch.filter((x) => x !== k) : [...d.ch, k] });
      out.push({ type: "rows", items: [{ icon: "truck", t: "Delivery", s: d.ch.includes("dlv") ? E2("Se lo llevan a casa.", "Brought to their home.") : E2("En tu menú sale «Solo recoger».", "Your menu says “Pickup only”."), tgOn: d.ch.includes("dlv"), onTg: () => tgc("dlv") },
        { icon: "store", t: E2("Recoger", "Pickup"), s: d.ch.includes("pick") ? E2("Lo recogen en tu local.", "Picked up at your place.") : E2("En tu menú sale «Solo delivery».", "Your menu says “Delivery only”."), tgOn: d.ch.includes("pick"), onTg: () => tgc("pick") }] }); }
    if (d.sell && d.rest !== "tabaco" && !d.ch.length) out.push({ type: "note", tone: "warn", t: E2("Con los dos apagados no se puede pedir. Enciende al menos uno o apaga «Se pide en línea».", "With both off it cannot be ordered. Turn one on or turn off “Ordered online”.") });
    // 9dd-4 (plan doordash-drive.md §5) · Lo que DoorDash no lleva: la clase la revisa el servidor (acciones-menu.ts) y la base (0424); un pedido con este
    // artículo nunca va con DoorDash (driveSePuede). La marca de 21+ de los productos ya cuenta sola.
    // En Tiendas no hay DoorDash, pero qué es tabaco sí se tiene que poder decir: se pregunta solo eso, en lo de 21+.
    const tabacoIn = (si: boolean) => setF({ rest: si ? "tabaco" : null, ...(si && d.shop ? { shop: { ...d.shop, edad: 21, tienda: true, ebt: false } } : {}) });
    if (tnd && T?.restr !== "tabaco" && (d.shop?.edad === 21 || d.rest === "tabaco")) out.push({ type: "chips", k: E2("¿ES TABACO O VAPE?", "IS IT TOBACCO OR VAPE?"), items: [{ l: E2("No", "No"), v: d.rest === "tabaco" ? "filter" : "selected", onClick: () => tabacoIn(false) }, { l: E2("Sí", "Yes"), v: d.rest === "tabaco" ? "selected" : "filter", onClick: () => tabacoIn(true) }] });
    if (T?.restr !== "tabaco" && (!tnd || (d.rest && d.rest !== "tabaco"))) out.push({ type: "chips", k: E2("¿DOORDASH LO PUEDE LLEVAR?", "CAN DOORDASH CARRY IT?"), help: d.rest ? E2("NO VA CON DOORDASH", "NOT BY DOORDASH") : E2("SÍ, NO ES NADA DE ESTO", "YES, IT IS NONE OF THESE"),
      items: [{ l: E2("Sí, no es nada de esto", "Yes, none of these"), v: d.rest ? "filter" : "selected", onClick: () => setF({ rest: null }) },
        ...CLASES_RESTRINGIDAS.map((k) => { const n = CLASE_NOMBRE[k]; const l = E2(n.es, n.en); return { l: l.charAt(0).toUpperCase() + l.slice(1), v: d.rest === k ? "selected" : "filter", onClick: () => setF({ rest: k, ...(k === "tabaco" && d.shop ? { shop: { ...d.shop, edad: 21, tienda: true, ebt: false } } : {}) }) }; })] });
    // Regla 3 · Tabaco: siempre 21+ y solo en la tienda (el servidor y la base lo hacen cumplir).
    if (d.rest === "tabaco") out.push({ type: "note", tone: "info", icon: "shield", t: E2("El tabaco y el vape son de 21+ y se compran solo en la tienda, con identificación: no se piden, no se apartan ni se encargan en la app.", "Tobacco and vape are 21+ and only bought in store, with ID: not ordered, held or special-ordered in the app.") });
    if (d.rest && !tnd) out.push({ type: "note", tone: "info", icon: "truck", t: E2("Un pedido con este artículo nunca va con DoorDash. Si no tienes repartidor propio, el cliente solo puede recogerlo.", "An order with this item never goes with DoorDash. If you have no driver of your own, the customer can only pick it up.") });
    out.push({ type: "group", k: E2("ALERGIAS Y DIETA", "ALLERGIES AND DIET") }, ...dietaBloques(E2, { d: d.dietary, tags: it0?.tags ?? [], set: (x) => setF({ dietary: x }) }));
    out.push({ type: "group", k: E2("PARA EL CLIENTE", "FOR THE CLIENT") },
      ...(tnd && !d.extra ? [] : [{ type: "step", t: E2("Tiempo extra de cocina", "Extra kitchen time"), s: E2("Se suma a tu tiempo de preparación cuando lo piden.", "Added to your prep time when ordered."), v: d.extra ? `+${d.extra} min` : E2("Ninguno", "None"), onM: () => setF({ extra: Math.max(0, d.extra - 5) }), onP: () => setF({ extra: Math.min(60, d.extra + 5) }) } as Bloque]),
      { type: "rows", items: [{ icon: "star", t: E2("Fijar en Populares", "Pin to Popular"), s: tnd ? E2("Sale arriba en tu tienda. Si no, Populares se arma con lo más apartado.", "Shows at the top of your store. Otherwise Popular uses what is held most.") : E2("Sale arriba en tu menú. Si no, Populares se arma con lo más pedido.", "Shows at the top of your menu. Otherwise Popular uses your best sellers."), tgOn: d.feat, onTg: () => setF({ feat: !d.feat }) }] });
  }
  // 9n-2 · «Últimos 30 días» del plato (L234): pedidos, vendido y su puesto en Populares (lo fijado va primero; después, lo más pedido, con 3 pedidos como mínimo).
  if (!isNew && !shop && it0) {
    const v = M.v30[iid] ?? { pedidos: 0, uds: 0, cents: 0 }, rk = M.pop.indexOf(iid), falta = Math.max(0, POPULAR_MIN - v.pedidos);
    out.push({ type: "group", k: E2("ÚLTIMOS 30 DÍAS", "LAST 30 DAYS") },
      { type: "kv", items: [{ k: E2("PEDIDOS", "ORDERS"), v: String(v.pedidos) }, { k: E2("VENDIDO", "SOLD"), v: fp(v.cents) }, { k: E2("UNIDADES", "UNITS"), v: String(v.uds) },
        { k: E2("PUESTO", "RANK"), v: rk >= 0 ? (it0.feat ? E2("Fijado en Populares", "Pinned to Popular") : E2(`${rk + 1}.º en Populares`, `No. ${rk + 1} in Popular`)) : v.pedidos ? E2(`Faltan ${falta} pedidos para Populares`, `${falta} more orders for Popular`) : E2("Sin pedidos todavía", "No orders yet") }] });
  }
  const miss = [d.shop?.k === "talla" && !d.shop.tallas.length ? E2("tallas", "sizes") : null, contradice(d.dietary) || marSinDecir(d.dietary, it0?.tags ?? []) ? E2("corregir «Alergias y dieta»", "fix “Allergies and diet”") : null, d.name.trim().length < 2 ? E2("nombre", "name") : null, pr > 0 ? null : E2("precio", "price"), d.sec ? null : E2("categoría", "category"), d.sell && !d.ch.length ? E2("delivery o para recoger", "delivery or pickup") : null, d.avail === "own" && d.av && !d.av.d.length ? E2("días de su horario", "days for its hours") : null].filter(Boolean), valid = !miss.length;
  if (miss.length && F.dirty) out.push({ type: "note", falta: true, tone: "warn", t: E2(`Para guardar falta: ${miss.join(" · ")}.`, `To save, add: ${miss.join(" · ")}.`) });
  const askDel = !isNew && ui.mDel === iid;
  if (askDel) out.push({ type: "note", tone: "danger", icon: "trash", t: E2(`¿Quitar «${it0!.name.es}» del menú? Los pedidos ya hechos lo conservan. Si solo se acabó, mejor márcalo agotado.`, `Remove “${it0!.name.es}” from the menu? Past orders keep it. If it just ran out, mark it sold out instead.`) });
  const extra = isNew ? [] : askDel ? [{ l: E2("Sí, quitar", "Yes, remove"), v: "danger", icon: "trash", onClick: () => { c.setUi({ mDel: null }); c.run(() => platosLote(c.d.id, [iid], "del"), E2("Quitado del menú. Los pedidos ya hechos lo conservan.", "Removed from the menu. Past orders keep it."), back); } }, { l: E2("Cancelar", "Cancel"), v: "soft", onClick: () => c.setUi({ mDel: null }) }]
    : [{ l: E2("Duplicar", "Duplicate"), onClick: () => c.run(() => platoDuplicar(c.d.id, iid), (r) => `${E2("Copia creada. Cámbiale el nombre y lo que haga falta.", "Copy created. Rename it and change what you need.")}${r.aviso ? ` ${E2(r.aviso.es, r.aviso.en)}` : ""}`, (r) => r.id && c.det(`item:${r.id}`)) }, { l: E2("Quitar", "Remove"), icon: "trash", onClick: () => c.setUi({ mDel: iid }) }];
  return { blocks: out, tail: extra.length ? [{ type: "acts", items: extra }] : [],
    ed: { F, l: isNew ? (shop ? E2("Agregar producto", "Add product") : E2("Agregar al menú", "Add to menu")) : E2("Guardar", "Save"), valid, always: isNew, apply: (x: FPlato, ok) => noSiMal([x.price, (t) => leerDinero(t, LIM_NUM.plato)]) ?? platoGuardar(c.d.id, iid, { ...x, av: x.av }, ok),

      toast: (r) => (r.aviso ? `${E2("Guardado.", "Saved.")} ${E2(r.aviso.es, r.aviso.en)}` : E2("Guardado · ya se ve en tu página", "Saved · it shows on your page now")), onDone: back } };
}

function catDet(c: Ctx, key: string): Sec {
  const { E2, ui } = c, M = N(c), isNew = key === "new", s0 = M.sections.find((s) => s.id === key);
  const back = () => c.closeDet();
  if (!s0 && !isNew) return { blocks: [{ type: "head", t: E2("Esa categoría ya no existe", "That category no longer exists"), onBack: back }], ed: null };
  const F = c.form<{ name: string; en: string; avail: string; av: Av | null; visible: boolean }>(`det:mc:${key}`, s0 ? { name: s0.name.es, en: s0.name.en, avail: s0.avail, av: s0.av, visible: s0.visible } : { name: "", en: "", avail: "siempre", av: null, visible: true }), d = F.d;
  const its = s0 ? M.items.filter((i) => i.sec === s0.id) : [], out: (Bloque | null)[] = [];
  out.push({ type: "head", eye: E2("MENÚ · CATEGORÍA", "MENU · CATEGORY"), t: isNew ? E2("Nueva categoría", "New category") : s0!.name.es, onBack: back });
  out.push({ type: "field", k: E2("NOMBRE", "NAME"), val: d.name, max: 40, count: `${d.name.length}/40`, ph: E2("Ej. Desayunos, Mariscos, Para compartir", "e.g. Breakfast, Seafood, To share"), onChange: (v) => F.set({ name: v }) });
  out.push({ type: "group", k: E2("EN INGLÉS", "IN ENGLISH") }, { type: "field", k: E2("NOMBRE", "NAME"), val: d.en, max: 40, count: `${d.en.length}/40`, help: E2("Si lo dejas vacío, en inglés se ve el nombre en español.", "If empty, the Spanish name shows in English."), onChange: (v) => F.set({ en: v }) });
  out.push({ type: "group", k: E2("EN TU MENÚ", "ON YOUR MENU") }, ...avB(c, { d: { avail: d.avail, av: d.av }, set: (p) => F.set(p) }, null),
    { type: "rows", items: [{ icon: "store", t: E2("Se ve en tu página", "Shows on your page"), s: E2("Apagada, sus platos no se ven ni se piden. No se borran.", "Off, its items are hidden and cannot be ordered. Nothing is deleted."), tgOn: d.visible, onTg: () => F.set({ visible: !d.visible }) }] });
  if (s0) out.push({ type: "rows", k: E2(`SUS PLATOS · ${its.length}`, `ITS ITEMS · ${its.length}`), link: its.length ? E2("Agregar plato", "Add item") : undefined, onLink: () => { c.setUi({ mNewCat: s0.id, mMore: false }); c.det("item:new"); },
    items: its.length ? its.map((i) => ({ key: i.id, ...img(i), imgW: "40px", compact: true, t: i.name.es, s: fp(i.cents) + (i.ago ? E2(" · agotado", " · sold out") : ""), onClick: () => c.det(`item:${i.id}`) }))
      : [{ icon: "plus", t: E2("Agregar el primer plato", "Add the first item"), s: E2("Sin platos no sale en tu menú.", "Without items it does not show on your menu."), onClick: () => { c.setUi({ mNewCat: s0.id, mMore: false }); c.det("item:new"); } }] });
  const nm2 = d.name.trim(), dupe = M.sections.some((s) => s.name.es.toLowerCase() === nm2.toLowerCase() && s.id !== key), noDay = d.avail === "own" && !!d.av && !d.av.d.length, valid = nm2.length >= 2 && !dupe && !noDay;
  if (dupe) out.push({ type: "note", falta: true, tone: "warn", t: E2("Ya tienes una categoría con ese nombre.", "You already have a category with that name.") });
  const others = M.sections.filter((s) => s.id !== key), nI = its.length, askDel = !isNew && ui.mCDel === key, to: string = ui.mCTo && others.some((s) => s.id === ui.mCTo) ? ui.mCTo : others[0]?.id ?? "", stuck = nI > 0 && !others.length;
  if (askDel) { if (stuck) out.push({ type: "note", tone: "danger", icon: "trash", t: E2("Es tu única categoría y tiene platos. Crea otra primero para pasarlos ahí.", "It is your only category and it has items. Create another one first to move them there.") });
    else { out.push({ type: "note", tone: "danger", icon: "trash", t: nI ? E2(`¿Quitar «${s0!.name.es}»? Sus ${nI} ${nI === 1 ? "plato pasa a:" : "platos pasan a:"}`, `Remove “${s0!.name.es}”? Its ${nI} ${nI === 1 ? "item moves to:" : "items move to:"}`) : E2(`¿Quitar «${s0!.name.es}»? No tiene platos.`, `Remove “${s0!.name.es}”? It has no items.`) });
      if (nI) out.push({ type: "chips", items: others.map((s) => ({ l: s.name.es, v: to === s.id ? "selected" : "filter", onClick: () => c.setUi({ mCTo: s.id }) })) }); } }
  const toN = others.find((s) => s.id === to)?.name.es ?? "";
  const extra = isNew ? [] : askDel ? [...(stuck ? [] : [{ l: nI ? E2("Sí, quitar y pasar", "Yes, remove and move") : E2("Sí, quitar", "Yes, remove"), v: "danger", icon: "trash", onClick: () => c.run(() => categoriaQuitar(c.d.id, key, nI ? to : null), nI ? E2(`Categoría quitada. Sus ${nI} ${nI === 1 ? "plato pasó" : "platos pasaron"} a ${toN}.`, `Category removed. Its ${nI} ${nI === 1 ? "item moved" : "items moved"} to ${toN}.`) : E2("Categoría quitada.", "Category removed."), () => { c.setUi({ mCDel: null, mCTo: null }); back(); }) }]), { l: E2("Cancelar", "Cancel"), v: "soft", onClick: () => c.setUi({ mCDel: null }) }]
    : [{ l: E2("Quitar categoría", "Remove category"), icon: "trash", onClick: () => c.setUi({ mCDel: key, mCTo: null }) }];
  return { blocks: out, tail: extra.length ? [{ type: "acts", items: extra }] : [],
    ed: { F, l: isNew ? E2("Crear categoría", "Create category") : E2("Guardar", "Save"), valid, always: isNew, apply: (x) => categoriaGuardar(c.d.id, key, x), onDone: back } };
}

function grpDet(c: Ctx, key: string): Sec {
  const { E2, ui, es } = c, M = N(c), isNew = key === "new", g0 = M.groups.find((g) => g.id === key);
  const back = () => c.closeDet();
  if (!g0 && !isNew) return { blocks: [{ type: "head", t: E2("Ese grupo ya no existe", "That group no longer exists"), onBack: back }], ed: null };
  type O = { es: string; en: string; p: string; on: boolean; dietary?: Dietary; max?: number; sub?: string | null };
  // Porción C, regla 8 · Un grupo que viene de las opciones de un sugerido: escrito ya, con el precio de cada opción EN BLANCO (el servidor no lo guarda así).
  const sg = isNew ? (ui.mGrpSug as { item: string; g: number } | null | undefined) ?? null : null, op = sg ? M.items.find((i) => i.id === sg.item)?.tpl?.opts.find((o) => o.g === sg.g) ?? null : null;
  const F = c.form<{ es: string; en: string; req: boolean; max: number; o: O[]; use: string[] }>(`det:mg:${key}${op ? `:${sg!.item}:${sg!.g}` : ""}`, op ? { es: op.t.es.slice(0, 40), en: op.t.en.slice(0, 40), req: op.ob, max: 1, o: op.o.map((o) => ({ es: o.es.slice(0, 40), en: (o.en ?? "").slice(0, 40), p: "", on: true })), use: [sg!.item] } : g0 ? { es: g0.name.es, en: g0.name.en, req: g0.required, max: g0.max, o: g0.options.map((o) => ({ es: o.es, en: o.en, p: textoDeCentavos(o.cents), on: o.on, dietary: o.dietary ?? {}, ...(M.completo ? { max: o.max ?? 1, sub: o.sub ?? null } : {}) })), use: usos(M, key).map((i) => i.id) }
    : { es: "", en: "", req: true, max: 1, o: [{ es: "", en: "", p: "0", on: true }], use: [] }), d = F.d, setF = F.set;
  const sel: number | null = ui.mopt && ui.mopt.k === key ? ui.mopt.i : isNew && !ui.mopt ? 0 : null, setO = (i: number, p: Partial<O>) => setF({ o: d.o.map((o, j) => (j === i ? { ...o, ...p } : o)) });
  const nO = d.o.filter((o) => o.es.trim()).length, nU2 = d.o.reduce((n, o) => n + (o.es.trim() ? (o.sub ? 1 : o.max ?? 1) : 0), 0), mx = d.max || 1, out: (Bloque | null)[] = [];
  const addO = () => { setF({ o: [...d.o, { es: "", en: "", p: op ? "" : "0", on: true }] }); c.setUi({ mopt: { k: key, i: d.o.length } }); };
  const swap = (i: number, j: number) => { const a = d.o.slice(); [a[i], a[j]] = [a[j]!, a[i]!]; setF({ o: a }); c.setUi({ mopt: { k: key, i: j } }); };
  out.push({ type: "head", eye: E2("MENÚ · OPCIONES", "MENU · OPTIONS"), t: isNew ? E2("Nuevo grupo de opciones", "New option group") : g0!.name.es, onBack: back });
  out.push({ type: "gprev", k: E2("ASÍ LO VE EL CLIENTE", "HOW THE CLIENT SEES IT"), title: (es ? d.es : d.en || d.es) || E2("Nombre del grupo", "Group name"), meta: d.req ? (mx > 1 ? E2(`Elige hasta ${mx}`, `Pick up to ${mx}`) : E2("Elige 1", "Pick 1")) : E2(`Opcional · hasta ${mx}`, `Optional · up to ${mx}`),
    req: d.req, reqL: E2("OBLIGATORIO", "REQUIRED"), multi: mx > 1, options: d.o.filter((o) => o.es).map((o) => ({ label: (es ? o.es : o.en || o.es) + (o.on ? "" : E2(" · agotada", " · sold out")), price: centavosDe(o.p) > 0 ? `+${fp(centavosDe(o.p))}` : "", disabled: !o.on })) });
  out.push({ type: "field", k: E2("NOMBRE DEL GRUPO", "GROUP NAME"), val: d.es, max: 40, count: `${d.es.length}/40`, ph: E2("Ej. Elige la carne, Tamaño, Agrégale", "e.g. Choose the meat, Size, Add-ons"), onChange: (v) => setF({ es: v }) });
  out.push({ type: "group", k: E2("REGLAS", "RULES") }, { type: "rows", items: [{ icon: "check", t: E2("Obligatorio", "Required"), s: d.req ? E2("Tiene que elegir antes de agregar el plato.", "They must choose before adding the item.") : E2("Puede agregar el plato sin elegir.", "They can add the item without choosing."), tgOn: d.req, onTg: () => setF({ req: !d.req }) }] },
    { type: "step", t: E2("Puede elegir hasta", "Can pick up to"), s: mx > 1 ? E2("Casillas: marca varias.", "Checkboxes: pick several.") : E2("Círculos: elige una sola.", "Circles: pick only one."), v: E2(`${mx} de ${Math.max(1, nU2)}`, `${mx} of ${Math.max(1, nU2)}`), onM: () => setF({ max: Math.max(1, mx - 1) }), onP: () => setF({ max: Math.min(20, Math.max(1, nU2), mx + 1) }) });
  out.push({ type: "group", k: E2(`OPCIONES · ${nO}`, `OPTIONS · ${nO}`), link: E2("Agregar opción", "Add option"), onLink: addO });
  d.o.forEach((o, i) => { const open = sel === i;
    out.push({ type: "rows", items: [{ key: `o${i}`, compact: true, t: o.es || E2("Opción sin nombre", "Unnamed option"), tFg: o.es ? undefined : "rgba(11,14,18,.6)", r: centavosDe(o.p) > 0 ? `+${fp(centavosDe(o.p))}` : undefined, ...(op && o.es.trim() && !/\d/.test(o.p) ? { tag: E2("PON EL PRECIO", "SET THE PRICE"), tone: "action" } : {}), tgOn: o.on, onTg: () => setO(i, { on: !o.on }), onClick: () => c.setUi({ mopt: open ? { k: key, i: -1 } : { k: key, i } }), chev: false,
      ...(o.on ? {} : { m: E2("AGOTADA · NO SE PUEDE ELEGIR", "SOLD OUT · CANNOT BE PICKED"), mFg: "var(--tl-danger)" }), ...(open ? { bd: "1.5px solid var(--tl-ink)" } : {}) }] });
    if (open) {
      out.push({ type: "field", k: E2("OPCIÓN", "OPTION"), val: o.es, max: 40, ph: E2("Ej. Res guisada", "e.g. Stewed beef"), onChange: (v) => setO(i, { es: v.slice(0, 40) }) },
        cajaDinero(E2, { k: E2("CUÁNTO SUMA AL PRECIO", "ADDS TO THE PRICE"), val: o.p, ph: "0", cero: true, ...LIM_NUM.opcion, onChange: (p) => setO(i, { p }) }),
        { type: "field", k: E2("EN INGLÉS", "IN ENGLISH"), val: o.en, max: 40, ph: o.es, onChange: (v) => setO(i, { en: v.slice(0, 40) }) });
      // C-6, piezas 1 y 4 · Lo que esta opción lleva, y (con menu_completo) cuántas veces se elige o qué grupo abre. DoorDash: máximo por opción y opciones dentro de una opción.
      const dic = ui.mOptD === `${key}:${i}`, dd = o.dietary ?? {}, nd = Object.keys(dd).length;
      out.push({ type: "rows", items: [{ icon: "shield", t: E2("Alergias y dieta de esta opción", "Allergies and diet of this option"), s: nd ? E2(`${nd} ${nd === 1 ? "dicha" : "dichas"}`, `${nd} said`) : E2("Sin decir. Si el plato dice que no lleva algo, avisamos al cliente.", "Not said. If the item says it is free of something, we warn the customer."), onClick: () => c.setUi({ mOptD: dic ? null : `${key}:${i}` }) }] });
      if (dic) out.push(...dietaBloques(E2, { d: dd, tags: [], opcion: true, set: (x) => setO(i, { dietary: x }) }));
      if (M.completo) {
        if (!o.sub) out.push({ type: "step", t: E2("Cuántas veces la puede elegir", "How many times they can pick it"), s: E2("Ej. queso doble. Cada vez suma su precio.", "e.g. double cheese. Each one adds its price."), v: String(o.max ?? 1), onM: () => setO(i, { max: Math.max(1, (o.max ?? 1) - 1) }), onP: () => setO(i, { max: Math.min(20, (o.max ?? 1) + 1) }) });
        const abre = M.groups.some((g) => g.options.some((x) => x.sub === key)) ? [] : M.groups.filter((g) => g.id !== key && !g.options.some((x) => x.sub));
        if (abre.length) out.push({ type: "chips", k: E2("AL ELEGIRLA, PREGUNTA TAMBIÉN", "WHEN PICKED, ALSO ASK"), help: E2("UN PASO MÁS", "ONE MORE STEP"), items: abre.map((g) => ({ l: E2(g.name.es, g.name.en || g.name.es), v: o.sub === g.id ? "selected" : "filter", onClick: () => setO(i, o.sub === g.id ? { sub: null } : { sub: g.id, max: 1 }) })) });
      }
      out.push({ type: "acts", items: [{ l: E2("Listo", "Done"), v: "soft", icon: "check", onClick: () => c.setUi({ mopt: { k: key, i: -1 } }) }, ...(i === d.o.length - 1 && o.es.trim() ? [{ l: E2("Agregar otra", "Add another"), icon: "plus", onClick: addO }] : []),
        ...(i > 0 ? [{ l: E2("Subir", "Move up"), onClick: () => swap(i, i - 1) }] : []), ...(i < d.o.length - 1 ? [{ l: E2("Bajar", "Move down"), onClick: () => swap(i, i + 1) }] : []),
        ...(d.o.length > 1 ? [{ l: E2("Quitar", "Remove"), icon: "trash", onClick: () => { setF({ o: d.o.filter((_, j) => j !== i) }); c.setUi({ mopt: { k: key, i: -1 } }); } }] : [])] });
    } });
  out.push({ type: "group", k: E2("EN INGLÉS", "IN ENGLISH") }, { type: "field", k: E2("NOMBRE DEL GRUPO", "GROUP NAME"), val: d.en, max: 40, count: `${d.en.length}/40`, help: E2("Cada opción tiene su nombre en inglés al abrirla. Si lo dejas vacío, se ve en español.", "Each option has its English name when you open it. If empty, it shows in Spanish."), onChange: (v) => setF({ en: v }) });
  out.push({ type: "group", k: E2(`SE USA EN · ${d.use.length} ${d.use.length === 1 ? "PLATO" : "PLATOS"}`, `USED ON · ${d.use.length} ${d.use.length === 1 ? "ITEM" : "ITEMS"}`) });
  for (const s of M.sections) { const its = M.items.filter((i) => i.sec === s.id); if (!its.length) continue;
    out.push({ type: "chips", k: s.name.es.toUpperCase(), items: its.map((i) => { const on = d.use.includes(i.id); return { l: i.name.es, v: on ? "selected" : "filter", onClick: () => setF({ use: on ? d.use.filter((x) => x !== i.id) : [...d.use, i.id] }) }; }) }); }
  if (!d.use.length) out.push({ type: "note", tone: "info", t: E2("En ningún plato todavía: el cliente no lo ve.", "Not on any item yet: clients do not see it.") });
  if (op) out.push({ type: "note", tone: "info", icon: "info", t: E2("Abre cada opción y escribe cuánto suma al precio. Si no cuesta más, escribe 0.", "Open each option and type how much it adds to the price. If it costs nothing extra, type 0.") });
  const offN = d.o.filter((o) => o.es.trim() && !o.on).length;
  if (d.req && nO && offN === nO) out.push({ type: "note", tone: "danger", t: E2("Todas agotadas y es obligatorio: los platos que lo usan no se pueden pedir.", "All sold out and it is required: items using it cannot be ordered.") });
  else if (offN && d.use.length) out.push({ type: "note", tone: "warn", t: E2(`${offN} ${offN > 1 ? "agotadas: no se pueden elegir" : "agotada: no se puede elegir"} en los ${d.use.length} platos que usan este grupo.`, `${offN} sold out: cannot be picked on the ${d.use.length} items using this group.`) });
  const miss = [d.o.some((o) => contradice(o.dietary ?? {})) ? E2("corregir las alergias de una opción", "fix an option’s allergies") : null, d.es.trim().length < 2 ? E2("nombre del grupo", "group name") : null, nO ? null : E2("al menos una opción con nombre", "at least one named option"), op && d.o.some((o) => o.es.trim() && !/\d/.test(o.p)) ? E2("el precio de cada opción", "the price of each option") : null].filter(Boolean), valid = !miss.length;
  if (miss.length && F.dirty) out.push({ type: "note", falta: true, tone: "warn", t: E2(`Para guardar falta: ${miss.join(" · ")}.`, `To save, add: ${miss.join(" · ")}.`) });
  const askG = !isNew && ui.mGDel === key, nU = isNew ? 0 : usos(M, key).length;
  if (askG) out.push({ type: "note", tone: "danger", icon: "trash", t: nU ? E2(`¿Quitar «${g0!.name.es}»? Se quita de ${nU} ${nU === 1 ? "plato" : "platos"} y el cliente ya no lo elige. Los pedidos ya hechos no cambian.`, `Remove “${g0!.name.es}”? It comes off ${nU} ${nU === 1 ? "item" : "items"} and clients can no longer pick it. Past orders do not change.`) : E2(`¿Quitar «${g0!.name.es}»? No se usa en ningún plato.`, `Remove “${g0!.name.es}”? It is not used on any item.`) });
  const extra = isNew ? [] : askG ? [{ l: E2("Sí, quitar", "Yes, remove"), v: "danger", icon: "trash", onClick: () => { c.setUi({ mGDel: null }); c.run(() => grupoQuitar(c.d.id, key), E2("Grupo quitado de tu menú.", "Group removed from your menu."), back); } }, { l: E2("Cancelar", "Cancel"), v: "soft", onClick: () => c.setUi({ mGDel: null }) }]
    : [{ l: E2("Duplicar", "Duplicate"), onClick: () => c.run(() => grupoDuplicar(c.d.id, key), E2("Copia creada, sin platos. Cámbiale el nombre y elige dónde se usa.", "Copy created, on no items. Rename it and pick where it is used."), (r) => r.id && c.det(`mgrp:${r.id}`)) }, { l: E2("Quitar grupo", "Remove group"), icon: "trash", onClick: () => c.setUi({ mGDel: key }) }];
  return { blocks: out, tail: extra.length ? [{ type: "acts", items: extra }] : [],
    ed: { F, l: isNew ? E2("Crear grupo", "Create group") : E2("Guardar", "Save"), valid, always: isNew, apply: (x, ok) => noSiMal(...x.o.filter((o: O) => o.es.trim()).map((o: O) => [o.p, (t: unknown) => leerDinero(t, LIM_NUM.opcion)] as const)) ?? grupoGuardar(c.d.id, key, { ...x, ...(op ? { sug: sg } : {}) }, ok), onDone: () => { c.setUi({ mopt: null, mGrpSug: null }); if (op) c.det(`item:${sg!.item}`); else back(); } } };
}
