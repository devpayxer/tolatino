"use client";
/* Lo que vendes de Bienes Raíces (4ib · fase4-iglesias-inmuebles-autos.md §1b hueco #1, §4ib y §5). Compuesto solo con los bloques del
   panel (rows, step, chips, field, kv, note, photos, mprev):
   - «Propiedades»: la lista con su estado (Disponible · Apartada · Rentada · Vendida · Oculta) y el editor de cada una (tipo, dirección y
     «mostrar solo la zona», recámaras, baños, pies², renta + depósito + solicitud o precio, lo que incluye, lo que piden, desde cuándo,
     contrato, fotos y horas de visita). «Para mudarte» y la cuota estimada los calcula el servidor al guardar: aquí solo se muestran.
   - «Tu herramienta»: «Propiedades y visitas» (renta), «Casas en venta», «Préstamos y requisitos» y «Cuartos y lo que incluye»
     (dash2-cat.js L508–533), con sus REGLAS que no se apagan. Los montos que toca son los de la propiedad (una sola fuente).
   Cada propiedad que se pinta lleva el pie de igualdad de oportunidad y la nota de los animales de servicio (guardián viviendaJusta). */
import { ctaPro } from "./pro-cta";
import { pasoSrv } from "@tolatino/ui";
import type { PanelBloqueT as Bloque, PanelFila as Fila } from "@tolatino/ui";
import { conRed } from "@/lib/con-red";
import { cajaCantidad, cajaDinero, centavosDe, confirmaPrecio, textoDeCentavos, type EstadoConfirma } from "@/lib/dinero-comun";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { DIA_FE, horaFe } from "@/lib/fe-comun";
import {
  ANIMALES_SERVICIO, LIM_INM, CUOTA_NOTA, DIAS_PRECAL, EHO, ENGANCHES, ENGANCHE_MIN, ESTADO, KINDS_PROP, LAVANDERIA, NO_PAGUES, PROP, SIN_NUMEROS, TOPE_PAGOS, TOPE_PROP_FREE, UTIL, CUARTO_UTIL, PAGOS_SUGERIDOS, esDeposito, esVivienda, sinCobroPorAnimal,
  alMes, conCuota, cortoVis, cuotaTexto, fechaInm, lineaInm, mudarteTexto, porL, reglasInm, resumenInm, sinPropiedades, soloZona, tituloInm, usd, visible,
  type Deal, type EstadoProp, type HerrInm, type KindProp, type Laundry, type PropInm, type Util, type VisitaPat,
} from "@/lib/inmuebles-comun";
import { prestamoDe } from "@/lib/cuota-casa";
import { juntas, subirFoto } from "@/lib/subir-foto";
import { inmEstado, inmGuardar, inmHerramienta } from "./acciones-inm";
import type { Ctx, Sec } from "./Panel";

const lock = (t: string, s: string): Fila => ({ icon: "lock", ibg: "rgba(11,14,18,.06)", ifg: "var(--tl-ink)", t, s, compact: true });
const VIV = esVivienda;
/* D5 · El tope del depósito de una vivienda lo pone su estado o ciudad (Catálogo › Reglas de vivienda). Lo que no es vivienda no tiene ese tope. */
const mesesL = (n: number, es: boolean) => `${n} ${n === 1 ? (es ? "mes" : "month") : es ? "meses" : "months"}`;
function ayudaDeposito(h: HerrInm, k: KindProp, rent: number, es: boolean) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), r = h.reglas;
  if (!VIV(k)) return E2("Lo que acuerden en el contrato.", "What you agree in the lease.");
  const t = r.meses != null ? `${E2("Donde estás, hasta", "Where you are, up to")} ${mesesL(r.meses, es)} ${E2("de renta", "of rent")}${rent ? `: ${usd(Math.floor(r.meses * rent))}` : ""}. ` : r.sabe ? "" : E2("Revisa el tope de tu estado: todavía no lo tenemos. ", "Check your state’s limit: we do not have it yet. ");
  return `${t}${E2("Se devuelve al mudarse, menos daños con foto.", "Returned at move-out, minus photo-documented damage.")}`;
}
/* Rentada, vendida u oculta cancela las visitas vivas: se confirma antes, en el mismo sitio. */
const CIERRA = (s: string) => s === "rented" || s === "sold" || s === "hidden";
function confirmarCierre(c: Ctx, id: string, si: (st: EstadoProp) => void): Bloque[] {
  const { E2 } = c, q = c.ui.inmCierra as { id: string; st: EstadoProp } | null | undefined;
  if (!q || q.id !== id) return [];
  const l = q.st === "rented" ? E2("¿Ya se rentó?", "Is it rented?") : q.st === "sold" ? E2("¿Ya se vendió?", "Is it sold?") : E2("¿La ocultas?", "Hide it?");
  return [{ type: "note", tone: "warn", icon: "calendar", t: `${l} ${E2("Sale de tu página, y las visitas pedidas o confirmadas se cancelan y se le avisa a cada persona. Las visitas no vuelven si la publicas otra vez.", "It leaves your page, and requested or confirmed visits are cancelled and each person is told. The visits do not come back if you post it again.")}` },
    { type: "acts", items: [{ l: q.st === "rented" ? E2("Sí, ya se rentó", "Yes, it is rented") : q.st === "sold" ? E2("Sí, ya se vendió", "Yes, it is sold") : E2("Sí, ocultarla", "Yes, hide it"), onClick: () => { c.setUi({ inmCierra: null }); si(q.st); } },
      { l: E2("No, dejarla", "No, keep it"), v: "secondary", onClick: () => c.setUi({ inmCierra: null }) }] }];
}
const bi = (x: { es: string; en: string } | null | undefined, es: boolean) => (x ? (es ? x.es : x.en || x.es) : "");
const cuartos = (p: PropInm, es: boolean) => [p.beds != null && VIV(p.kind) ? (p.beds === 0 ? (es ? "Estudio" : "Studio") : `${p.beds} ${es ? "rec." : "bd"}`) : "", p.baths != null && p.baths > 0 ? `${String(p.baths)} ${es ? (p.baths === 1 ? "baño" : "baños") : "ba"}` : "", p.sqft ? `${p.sqft.toLocaleString("en-US")} ${es ? "pies²" : "sq ft"}` : ""].filter(Boolean).join(" · ");
const precioL = (p: Pick<PropInm, "rent" | "price" | "kind">, es: boolean) => (p.rent != null ? `${usd(p.rent)}${porL(p.kind, es)}` : p.price != null ? usd(p.price) : "");
const tone = (s: EstadoProp) => (s === "available" ? "signal" : s === "pending" ? "action" : s === "hidden" ? "neutral" : "danger");

/* La fila de «Propiedades» y la de «Tu herramienta» en Lo que vendes. */
export function filaPropiedades(c: Ctx): Fila | null {
  const h = c.svc?.inm, { E2 } = c;
  if (!h || sinPropiedades(h.kind)) return null;
  const vis = h.props.filter((p) => visible(p.status) && !p.adm).length;
  return { icon: "key", t: E2("Propiedades", "Properties"), s: h.props.length ? E2(`${h.props.length} propiedades · ${vis} en tu página`, `${h.props.length} properties · ${vis} on your page`) : E2("Agrega la primera: renta, depósito y horas de visita.", "Add the first one: rent, deposit and viewing times."),
    tag: vis ? E2("EN TU PÁGINA", "LIVE") : null, tone: "signal", chev: true, onClick: () => c.go("mod", "propiedades") };
}
export function filaHerramientaInm(c: Ctx): Fila | null {
  const h = c.svc?.inm, { E2, es } = c;
  if (!h) return null;
  if (sinPropiedades(h.kind)) return { icon: "key", t: E2("Tu herramienta", "Your tool"), s: resumenInm(h, es), tag: E2("TU HERRAMIENTA", "YOUR TOOL"), tone: "action" };
  return { icon: "key", t: tituloInm(h, es), s: resumenInm(h, es), tag: E2("TU HERRAMIENTA", "YOUR TOOL"), tone: "action", chev: true, onClick: () => c.go("mod", "herramienta") };
}

/* El pie de toda propiedad que se pinta (vivienda justa y estafas de renta, §3). */
function pie(c: Ctx, p: { deal: Deal; kind: KindProp }): Bloque[] {
  const es = c.es;
  return [{ type: "note", tone: "ink", icon: "home", t: `${bi(EHO, es)}. ${bi(ANIMALES_SERVICIO, es)}` },
    ...(p.deal === "renta" && VIV(p.kind) ? [{ type: "note", tone: "info", icon: "shield", t: bi(NO_PAGUES, es) } as Bloque] : [])];
}

/* ── Propiedades: la lista ── */
export function propiedadesBloques(c: Ctx): Sec {
  const h = c.svc!.inm!, { E2, es, ui } = c, f = (ui.inmF as string) || "all";
  const out: (Bloque | null)[] = [{ type: "head", eye: E2("LO QUE VENDES", "WHAT YOU SELL"), t: E2("Propiedades", "Properties"), onBack: () => c.go("mod"),
    s: E2("Lo que necesitan para mudarse o comprar, qué piden y cuándo pueden verla. Ver es gratis.", "What it takes to move in or buy, what is required and when they can see it. Viewing is free."),
    act: { l: E2("Agregar", "Add"), icon: "plus", onClick: () => c.det("inm:new") } }];
  out.push({ type: "note", tone: "ink", icon: "lock", t: bi(lineaInm(h.kind, h.subs), es) });
  const vis = h.props.filter((p) => visible(p.status) && !p.adm);
  out.push({ type: "kpis", cols: "repeat(3,minmax(0,1fr))", items: [{ k: E2("EN TU PÁGINA", "ON YOUR PAGE"), v: String(vis.length), s: !h.pro ? E2(`Free: hasta ${TOPE_PROP_FREE}`, `Free: up to ${TOPE_PROP_FREE}`) : undefined },
    { k: E2("RENTADAS", "RENTED"), v: String(h.props.filter((p) => p.status === "rented").length) }, { k: E2("VENDIDAS", "SOLD"), v: String(h.props.filter((p) => p.status === "sold").length) }] });
  const F: [string, string, (p: PropInm) => boolean][] = [["all", E2("Todas", "All"), () => true], ["available", E2("Disponibles", "Available"), (p) => visible(p.status)],
    ["rented", E2("Rentadas", "Rented"), (p) => p.status === "rented"], ["sold", E2("Vendidas", "Sold"), (p) => p.status === "sold"], ["hidden", E2("Ocultas", "Hidden"), (p) => p.status === "hidden" || !!p.adm]];
  out.push({ type: "chips", items: F.map(([k, l, fn]) => ({ l: `${l} · ${h.props.filter(fn).length}`, v: f === k ? "selected" : "filter", onClick: () => c.setUi({ inmF: k }) })) });
  const L = h.props.filter((F.find((x) => x[0] === f) ?? F[0]!)[2]);
  if (!L.length) out.push({ type: "empty", icon: "key", t: h.props.length ? E2("Nada aquí", "Nothing here") : E2("Aún no tienes propiedades", "No properties yet"),
    s: E2("Con la renta, el depósito, la dirección y una hora de visita ya sale en tu página.", "With rent, deposit, address and one viewing time it shows on your page."), cta: E2("Agregar", "Add"), onCta: () => c.det("inm:new") });
  else out.push({ type: "rows", cols: c.desk && c.w >= 1100 && !c.ruta.det ? "repeat(2,minmax(0,1fr))" : undefined, items: L.map((p): Fila => ({
    key: p.id, img: p.fotos[0] ? `url("${p.fotos[0]}")` : undefined, imgIni: p.fotos[0] ? undefined : (bi(p.name, es) || "P").slice(0, 1), imgW: "52px", t: bi(p.name, es),
    s: [es ? PROP[p.kind].es : PROP[p.kind].en, cuartos(p, es)].filter(Boolean).join(" · "),
    m: p.adm != null ? E2("OCULTA POR TO’LATINO", "HIDDEN BY TO’LATINO") : p.moveIn != null ? `${E2("PARA MUDARTE", "TO MOVE IN")} ${usd(p.moveIn)}` : p.cuota != null ? cuotaTexto(p.cuota, p.downPct, es).toUpperCase() : undefined,
    mFg: p.adm != null ? "var(--tl-danger)" : undefined, r: precioL(p, es), tag: ESTADO(E2)[p.status].toUpperCase(), tone: tone(p.status), chev: true, onClick: () => c.det(`inm:${p.id}`) })) });
  if (!h.pro) out.push({ type: "note", tone: "warn", t: E2(`Con Free se ven ${TOPE_PROP_FREE} propiedades en tu página. Las rentadas, vendidas u ocultas no cuentan.`, `On Free, ${TOPE_PROP_FREE} properties show on your page. Rented, sold or hidden ones do not count.`), ...ctaPro(c, "Pro") });
  out.push({ type: "note", tone: "ink", icon: "home", t: `${bi(EHO, es)}. ${bi(ANIMALES_SERVICIO, es)}` });
  return { blocks: out, ed: null };
}

/* ── Propiedad: el editor (inm:new · inm:{id}) ── */
type FP = {
  deal: Deal; kind: KindProp; name: string; en: string; desc: string; descEn: string; fotos: string[]; beds: number | null; baths: number | null; sqft: string;
  rent: string; price: string; dep: string; fee: string; otros: { l: string; en: string; c: string }[]; hoa: string; pct: number; disp: string | null; furnished: boolean; pets: boolean; s8: boolean; ssnReq: boolean;
  utilities: Util[]; parking: boolean; laundry: Laundry; papers: string; papersEn: string; lease: string; leaseEn: string; mayores: boolean; addr: string; zip: string; zona: boolean;
  visitas: VisitaPat[]; cupo: number; vDow: number; vMin: number;
};
/* Para la cuenta de la pantalla: lo escrito en centavos, y 0 si está vacío o mal escrito (lo mal escrito lo dice su caja y lo rechaza el servidor). */
const dol = (s: string) => centavosDe(s, 0) || 0;

export function propiedadDetalle(c: Ctx, id: string): Sec {
  const { E2, es } = c, h = c.svc?.inm, isNew = id === "new", p0 = h?.props.find((x) => x.id === id) ?? null;
  if (!h || (!isNew && !p0)) return { blocks: [{ type: "head", t: E2("Ya no está", "No longer here"), onBack: c.closeDet }], ed: null };
  const deal0: Deal = p0?.deal ?? (h.kind === "venta" ? "venta" : "renta");
  const base: FP = p0 ? {
    deal: p0.deal, kind: p0.kind, name: p0.name.es, en: p0.name.en === p0.name.es ? "" : p0.name.en, desc: p0.desc.es, descEn: p0.desc.en === p0.desc.es ? "" : p0.desc.en, fotos: p0.fotos,
    beds: p0.beds, baths: p0.baths, sqft: p0.sqft ? String(p0.sqft) : "", rent: textoDeCentavos(p0.rent), price: textoDeCentavos(p0.price), dep: textoDeCentavos(p0.dep), fee: textoDeCentavos(p0.appFee),
    otros: p0.fees.map((f) => ({ l: f.label.es, en: f.label.en === f.label.es ? "" : f.label.en, c: textoDeCentavos(f.cents) })), hoa: textoDeCentavos(p0.hoa), pct: p0.downPct ?? 10, disp: p0.disponible, furnished: p0.furnished, pets: p0.pets, s8: p0.s8, ssnReq: p0.ssnReq,
    utilities: p0.utilities, parking: p0.parking, laundry: p0.laundry, papers: p0.papers?.es ?? "", papersEn: p0.papers && p0.papers.en !== p0.papers.es ? p0.papers.en : "", lease: p0.lease?.es ?? "",
    leaseEn: p0.lease && p0.lease.en !== p0.lease.es ? p0.lease.en : "", mayores: p0.senior, addr: p0.addr ?? "", zip: p0.zip ?? "", zona: !p0.addrPublic, visitas: p0.visitas, cupo: p0.cupo, vDow: 6, vMin: 600,
  } : {
    deal: deal0, kind: deal0 === "venta" ? "venta_casa" : h.kind === "cuarto" ? "cuarto" : "apto", name: "", en: "", desc: "", descEn: "", fotos: [], beds: 2, baths: 1, sqft: "", rent: "", price: "", dep: "", fee: "0", otros: [], hoa: "",
    pct: 10, disp: (h.kind === "cuarto" && h.libre && h.fechas.includes(h.libre) ? h.libre : h.fechas[0]) ?? null, furnished: h.kind === "cuarto" && h.mueble, pets: h.pets, s8: h.s8, ssnReq: !h.itin, utilities: h.kind === "cuarto" && h.util ? [...CUARTO_UTIL] : [], parking: false, laundry: "no",
    papers: "", papersEn: "", lease: "", leaseEn: "", mayores: false, addr: "", zip: "", zona: h.kind === "cuarto", visitas: [], cupo: 1, vDow: 6, vMin: 600,
  };
  const F = c.form<FP>(`det:inm:${id}`, base), d = F.d, set = F.set, P = PROP[d.kind], zonaFija = soloZona(d.kind);
  const out: (Bloque | null)[] = [{ type: "head", eye: isNew ? E2("PROPIEDAD NUEVA", "NEW PROPERTY") : `${E2("PROPIEDAD", "PROPERTY")} · ${d.deal === "renta" ? E2("EN RENTA", "FOR RENT") : E2("EN VENTA", "FOR SALE")}`,
    t: isNew ? E2("Nueva propiedad", "New property") : bi(p0!.name, es), s: isNew ? E2("Con el nombre, lo que pagan, la dirección y una hora de visita ya sale en tu página.", "With the name, what they pay, the address and one viewing time it shows on your page.") : [es ? P.es : P.en, cuartos(p0!, es)].filter(Boolean).join(" · "), onBack: c.closeDet }];
  if (p0?.adm != null) out.push({ type: "note", tone: "danger", icon: "ban", t: E2(`To’Latino ocultó esta propiedad: no sale en tu página. Motivo: ${p0.adm}`, `To’Latino hid this property: it is not on your page. Reason: ${p0.adm}`) });
  if (p0?.senior && p0.seniorSt === "review") out.push({ type: "note", tone: "info", icon: "clock", t: E2("To’Latino revisa la declaración de vivienda para mayores. Sale en tu página cuando la confirme.", "To’Latino is reviewing the senior housing declaration. It shows on your page once confirmed.") });
  // Fotos (las que ya están en tu galería o nuevas).
  out.push({ type: "photos", k: E2("FOTOS · LA PRIMERA SALE EN LA LISTA", "PHOTOS · THE FIRST ONE SHOWS IN THE LIST"), count: `${d.fotos.length}/8`, cols: 4, items: d.fotos.map((u) => ({ key: u, bg: `url("${u}")`, onClick: () => set({ fotos: d.fotos.filter((x) => x !== u) }) })),
    addL: E2("Subir foto", "Upload photo"), onAdd: d.fotos.length >= 8 ? undefined : () => c.pickFiles(true, async (fs) => { const L = [...d.fotos]; for (const f of juntas("item", fs.slice(0, 8 - L.length))) { const r = await subirFoto(f); if (r.ok && r.url) L.push(r.url); else { c.toast(r.mensaje ? r.mensaje[es ? "es" : "en"] : E2("No se pudo subir la foto.", "Couldn’t upload the photo.")); break; } } set({ fotos: L }); }) });
  if (d.fotos.length) out.push({ type: "note", tone: "info", icon: "image", t: E2("Toca una foto para quitarla. Nada de personas ni papeles en las fotos.", "Tap a photo to remove it. No people or documents in photos.") });
  if (isNew) out.push({ type: "chips", k: E2("¿SE RENTA O SE VENDE?", "FOR RENT OR FOR SALE?"), items: (["renta", "venta"] as Deal[]).map((x) => ({ l: x === "renta" ? E2("En renta", "For rent") : E2("En venta", "For sale"), v: d.deal === x ? "selected" : "filter",
    onClick: () => set({ deal: x, kind: x === "venta" ? "venta_casa" : "apto", zona: false }) })) });
  out.push({ type: "chips", k: E2("QUÉ ES", "WHAT IT IS"), items: KINDS_PROP.filter((k) => PROP[k][d.deal]).map((k) => ({ l: es ? PROP[k].es : PROP[k].en, v: d.kind === k ? "selected" : "filter", onClick: () => set({ kind: k, zona: soloZona(k) ? true : d.zona, mayores: k === "mayores" ? d.mayores : false }) })) });
  if (d.kind === "mayores") out.push({ type: "rows", items: [{ icon: "law", t: E2("Es vivienda para mayores de 62 bajo la excepción de la ley", "It is 62-and-over housing under the legal exemption"), s: E2("Solo si la propiedad está declarada así. To’Latino lo revisa antes de que salga.", "Only if the property is declared as such. To’Latino reviews it before it shows."), tgOn: d.mayores, onTg: () => set({ mayores: !d.mayores }) }] });
  out.push({ type: "field", k: E2("NOMBRE · LO VE LA GENTE", "NAME · PEOPLE SEE IT"), val: d.name, max: 60, count: `${d.name.length}/60`, ph: zonaFija || d.zona ? E2("Ej. Cuarto amueblado · North End", "e.g. Furnished room · North End") : E2("Ej. 2 recámaras · Alter St", "e.g. 2 bedrooms · Alter St"), onChange: (v) => set({ name: v.slice(0, 60) }) },
    { type: "field", k: E2("NOMBRE EN INGLÉS · OPCIONAL", "NAME IN ENGLISH · OPTIONAL"), val: d.en, max: 60, ph: E2("Si lo dejas vacío, sale en español.", "Leave empty to show the Spanish one."), onChange: (v) => set({ en: v.slice(0, 60) }) },
    { type: "field", k: E2("DESCRIPCIÓN · OPCIONAL", "DESCRIPTION · OPTIONAL"), val: d.desc, area: true, rows: 3, max: 300, count: `${d.desc.length}/300`, ph: E2("Patio, sótano, cerca de la escuela…", "Yard, basement, near the school…"), onChange: (v) => set({ desc: v.slice(0, 300) }) },
    { type: "field", k: E2("DESCRIPCIÓN EN INGLÉS · OPCIONAL", "DESCRIPTION IN ENGLISH · OPTIONAL"), val: d.descEn, area: true, rows: 2, max: 300, onChange: (v) => set({ descEn: v.slice(0, 300) }) });
  out.push({ type: "group", k: E2("LA PROPIEDAD", "THE PROPERTY") });
  if (VIV(d.kind) && d.kind !== "terreno") out.push({ type: "step", t: E2("Recámaras", "Bedrooms"), v: d.beds == null ? "—" : d.beds === 0 ? E2("Estudio", "Studio") : String(d.beds), onM: () => set({ beds: Math.max(0, (d.beds ?? 1) - 1) }), onP: () => set({ beds: Math.min(12, (d.beds ?? -1) + 1) }) },
    { type: "step", t: E2("Baños", "Baths"), v: d.baths == null ? "—" : String(d.baths), onM: () => set({ baths: Math.max(0, (d.baths ?? 1) - 0.5) }), onP: () => set({ baths: Math.min(12, (d.baths ?? 0) + 0.5) }) });
  out.push(cajaCantidad(E2, { k: E2("PIES² · OPCIONAL", "SQ FT · OPTIONAL"), val: d.sqft, decimales: 0, ...LIM_INM.pies, suf: E2("pies²", "sq ft"), onChange: (v) => set({ sqft: v }) }));
  // Lo que pagan: «Para mudarte» y la cuota estimada salen del servidor (se recalculan al guardar).
  if (d.deal === "renta") {
    out.push({ type: "group", k: E2("LO QUE PAGAN", "WHAT THEY PAY") },
      cajaDinero(E2, { k: P.per === "hora" ? E2("PRECIO POR HORA", "PRICE PER HOUR") : P.per === "fecha" ? E2("PRECIO POR FECHA", "PRICE PER DATE") : E2("RENTA AL MES", "MONTHLY RENT"), val: d.rent, enteros: true, ...LIM_INM.renta, ph: "0", onChange: (v) => set({ rent: v }) }));
    if (alMes(d.kind)) {
      const r = dol(d.rent);
      out.push(cajaDinero(E2, { k: E2("DEPÓSITO", "DEPOSIT"), val: d.dep, enteros: true, ...LIM_INM.deposito, ph: "0", help: ayudaDeposito(h, d.kind, r, es), onChange: (v) => set({ dep: v }) }),
        ...(VIV(d.kind) && !h.reglas.solicitud ? [{ type: "rows", items: [{ ...lock(E2("Sin cuota de solicitud", "No application fee"), h.reglas.sabe ? E2("Donde estás no se puede cobrar.", "Charging one is not allowed where you are.") : E2("Todavía no tenemos la regla de tu estado.", "We do not have your state’s rule yet.")),
          ...(dol(d.fee) ? { acts: [{ l: E2("Ponerla en 0", "Set to 0"), v: "soft", onClick: () => set({ fee: "0" }) }] } : {}) }] } as Bloque]
          : [cajaDinero(E2, { k: E2("CUOTA DE SOLICITUD", "APPLICATION FEE"), val: d.fee, enteros: true, ...LIM_INM.solicitud, ph: "0", help: `${E2("0 si no cobras. Si cobras, entra en «Para mudarte».", "0 if you don’t charge. If you do, it goes into “To move in”.")}${VIV(d.kind) && h.reglas.solTope != null ? E2(` Donde estás, hasta ${usd(h.reglas.solTope)}.`, ` Where you are, up to ${usd(h.reglas.solTope)}.`)
            : VIV(d.kind) && h.reglas.solCosto ? E2(" Donde estás, solo lo que te cuesta revisarla.", " Where you are, only what it costs you to check it.") : ""}`, onChange: (v: string) => set({ fee: v }) })]));
      // D6 · Todo lo demás que piden para mudarse, uno por línea.
      const otro = (i: number, v: Partial<FP["otros"][number]>) => set({ otros: d.otros.map((x, j) => (j === i ? { ...x, ...v } : x)) });
      d.otros.forEach((o, i) => out.push({ type: "field", k: `${E2("OTRO PAGO", "OTHER PAYMENT")} ${i + 1} · ${E2("QUÉ ES", "WHAT IT IS")}`, val: o.l, max: 40, ph: E2("Ej. Último mes", "e.g. Last month"), onChange: (v) => otro(i, { l: v.slice(0, 40), en: "" }) },
        cajaDinero(E2, { k: `${E2("OTRO PAGO", "OTHER PAYMENT")} ${i + 1} · ${E2("CUÁNTO", "HOW MUCH")}`, val: o.c, enteros: true, ...LIM_INM.pago, ph: "0", help: VIV(d.kind) && h.reglas.meses != null && esDeposito({ es: o.l, en: o.en }) ? E2("Cuenta para el tope del depósito.", "Counts toward the deposit limit.") : undefined, onChange: (v) => otro(i, { c: v }) }),
        { type: "acts", pt: "0", items: [{ l: E2(`Quitar «${o.l.trim() || `pago ${i + 1}`}»`, `Remove “${(es ? o.l : o.en || o.l).trim() || `payment ${i + 1}`}”`), v: "secondary", onClick: () => set({ otros: d.otros.filter((_, j) => j !== i) }) }] }));
      if (d.otros.length < TOPE_PAGOS) out.push({ type: "chips", k: E2("AGREGAR OTRO PAGO OBLIGATORIO", "ADD ANOTHER REQUIRED PAYMENT"), items: [...PAGOS_SUGERIDOS.filter((x) => !d.otros.some((o) => o.l.trim().toLowerCase() === x.es.toLowerCase())).map((x) => ({ l: es ? x.es : x.en, v: "filter", onClick: () => set({ otros: [...d.otros, { l: x.es, en: x.en, c: "" }] }) })),
        { l: E2("Otro", "Other"), v: "filter", onClick: () => set({ otros: [...d.otros, { l: "", en: "", c: "" }] }) }] });
      const an = sinCobroPorAnimal(d.otros.map((o) => ({ label: { es: o.l, en: o.en } }))); if (an) out.push({ type: "note", tone: "info", icon: "heart", t: bi(an, es) });
      out.push({ type: "kv", items: [{ k: E2("PARA MUDARTE · LO CALCULA TO’LATINO", "TO MOVE IN · CALCULATED BY TO’LATINO"), v: p0?.moveIn != null && !F.dirty ? mudarteTexto(p0, es) : E2("Se calcula al guardar", "Calculated when you save") }] });
    }
  } else {
    out.push({ type: "group", k: E2("PRECIO", "PRICE") }, cajaDinero(E2, { k: E2("PRECIO DE VENTA", "SALE PRICE"), val: d.price, enteros: true, ...LIM_INM.precio, ph: "0", onChange: (v) => set({ price: v }) }));
    if (conCuota(d.kind)) {
      out.push({ type: "chips", k: E2("ENGANCHE PARA LA CUOTA ESTIMADA", "DOWN PAYMENT FOR THE ESTIMATED PAYMENT"), items: ENGANCHES.map((n) => ({ l: `${n} %`, v: d.pct === n ? "selected" : "filter", onClick: () => set({ pct: n }) })) });
      out.push({ type: "kv", items: [{ k: E2("CUOTA ESTIMADA · LA CALCULA TO’LATINO", "ESTIMATED PAYMENT · CALCULATED BY TO’LATINO"), v: p0 && !F.dirty ? (p0.cuota != null ? cuotaTexto(p0.cuota, p0.downPct, es) : E2("Sin cuota por ahora", "No payment for now")) : E2("Cuota estimada: se calcula al guardar", "Estimated payment: calculated when you save") }] });
      out.push(cajaDinero(E2, { k: E2("ASOCIACIÓN DE VECINOS AL MES · OPCIONAL", "HOA DUES A MONTH · OPTIONAL"), val: d.hoa, enteros: true, ...LIM_INM.asociacion, ph: "0", help: E2("0 si no hay. Vacío, tu página dice que no se sabe y que se pregunte.", "0 if there is none. If empty, your page says it is unknown and to ask."), onChange: (v) => set({ hoa: v }) }));
      const pr = prestamoDe(d.kind), rf = pr ? h.refs[pr] : undefined;
      out.push({ type: "note", tone: "info", icon: "info", t: rf ? `${bi(CUOTA_NOTA, es)} ${E2(`Hoy: ${(rf.tasaBp / 100).toFixed(2)} % a ${rf.meses / 12} años.`, `Today: ${(rf.tasaBp / 100).toFixed(2)}% over ${rf.meses / 12} years.`)}`
        : E2("Hoy no tenemos la tasa o los costos de tu estado para esta propiedad: sale sin cuota estimada.", "Today we do not have the rate or your state’s costs for this property: it shows without an estimated payment.") });
    }
  }
  if (d.deal === "renta") out.push({ type: "chips", k: E2("DESDE CUÁNDO", "AVAILABLE FROM"), items: [...h.fechas.map((f) => ({ l: fechaInm(f, h.hoy, es), v: d.disp === f ? "selected" : "filter", onClick: () => set({ disp: f }) })),
    ...(d.disp && !h.fechas.includes(d.disp) ? [{ l: fechaInm(d.disp, h.hoy, es), v: "selected", onClick: () => undefined }] : [])] });
  if (VIV(d.kind)) {
    out.push({ type: "chips", k: E2("LO QUE INCLUYE · UTILIDADES", "WHAT IS INCLUDED · UTILITIES"), help: E2("toca para prender o apagar", "tap to turn on or off"), items: UTIL.map(([k, le, ln]) => ({ l: es ? le : ln, v: d.utilities.includes(k) ? "selected" : "filter",
      onClick: () => set({ utilities: d.utilities.includes(k) ? d.utilities.filter((x) => x !== k) : [...d.utilities, k] }) })) });
    out.push({ type: "rows", cols: c.desk ? "repeat(2,minmax(0,1fr))" : undefined, items: [{ icon: "home", t: E2("Amueblado", "Furnished"), tgOn: d.furnished, onTg: () => set({ furnished: !d.furnished }), compact: true },
      { icon: "car", t: E2("Parqueo", "Parking"), tgOn: d.parking, onTg: () => set({ parking: !d.parking }), compact: true }] });
    out.push({ type: "chips", k: E2("LAVANDERÍA", "LAUNDRY"), items: LAVANDERIA.map(([k, le, ln]) => ({ l: es ? le : ln, v: d.laundry === k ? "selected" : "filter", onClick: () => set({ laundry: k }) })) });
  }
  if (d.deal === "renta" && VIV(d.kind)) {
    out.push({ type: "rows", k: E2("REQUISITOS · LO QUE ACEPTAS", "REQUIREMENTS · WHAT YOU ACCEPT"), cols: c.desk ? "repeat(2,minmax(0,1fr))" : undefined, items: [
      { icon: "card", t: E2("Sin seguro social · aceptas ITIN", "No SSN · you take ITIN"), s: d.ssnReq ? E2("Piden seguro social.", "SSN required.") : E2("Tu página dice «No piden seguro social». Escribe abajo qué papeles pides.", "Your page says “They do not ask for a Social Security number”. Write below which papers you ask for."), tgOn: !d.ssnReq, onTg: () => set({ ssnReq: !d.ssnReq }), compact: true },
      h.reglas.voucher ? lock(E2("Aceptas Section 8", "You take Section 8"), E2("Donde estás, rechazarlo está prohibido.", "Refusing it is not allowed where you are."))
        : { icon: "home", t: E2("Aceptas Section 8", "You take Section 8"), tgOn: d.s8, onTg: () => set({ s8: !d.s8 }), compact: true },
      { icon: "heart", t: E2("Aceptas mascotas", "Pets allowed"), tgOn: d.pets, onTg: () => set({ pets: !d.pets }), compact: true },
      lock(E2("Animales de servicio y de apoyo", "Service and support animals"), bi(ANIMALES_SERVICIO, es))] });
  }
  out.push({ type: "field", k: d.deal === "renta" ? E2("LO QUE PIDEN · SOLO QUÉ PAPELES", "WHAT THEY ASK FOR · ONLY WHICH PAPERS") : E2("LO QUE PIDEN · OPCIONAL", "WHAT IS REQUIRED · OPTIONAL"), val: d.papers, area: true, rows: 2, max: 200, count: `${d.papers.length}/200`,
    ph: E2("Ej. 2 recibos de pago o carta del trabajo y una ID de cualquier país.", "e.g. 2 pay stubs or a work letter and an ID from any country."), help: bi(SIN_NUMEROS, es), onChange: (v) => set({ papers: v.slice(0, 200) }) },
    { type: "field", k: E2("LO QUE PIDEN EN INGLÉS · OPCIONAL", "WHAT IS REQUIRED IN ENGLISH · OPTIONAL"), val: d.papersEn, area: true, rows: 2, max: 200, onChange: (v) => set({ papersEn: v.slice(0, 200) }) });
  if (d.deal === "renta") out.push({ type: "field", k: E2("CONTRATO · OPCIONAL", "LEASE · OPTIONAL"), val: d.lease, max: 80, ph: E2("Ej. 12 meses", "e.g. 12 months"), onChange: (v) => set({ lease: v.slice(0, 80) }) },
    { type: "field", k: E2("CONTRATO EN INGLÉS · OPCIONAL", "LEASE IN ENGLISH · OPTIONAL"), val: d.leaseEn, max: 80, onChange: (v) => set({ leaseEn: v.slice(0, 80) }) });
  // Dirección: el servidor la ubica; con «solo la zona» la exacta llega al confirmar la visita (cuartos, siempre).
  out.push({ type: "group", k: E2("DIRECCIÓN", "ADDRESS") },
    { type: "field", k: E2("CALLE Y NÚMERO", "STREET AND NUMBER"), val: d.addr, max: 120, ph: E2("Ej. 312 Alter St", "e.g. 312 Alter St"), onChange: (v) => set({ addr: v.slice(0, 120) }) },
    { type: "field", k: E2("CÓDIGO POSTAL", "ZIP CODE"), val: d.zip, im: "numeric", max: 5, ph: "18201", onChange: (v) => set({ zip: v.replace(/\D/g, "").slice(0, 5) }) },
    { type: "rows", items: [zonaFija ? lock(E2("Mostrar solo la zona", "Show the zone only"), E2("En cuartos la dirección exacta llega cuando confirmas la visita.", "For rooms the exact address arrives when you confirm the visit."))
      : { icon: "pin", t: E2("Mostrar solo la zona", "Show the zone only"), s: d.zona ? E2("Tu página dice la zona; la dirección llega cuando confirmas la visita.", "Your page shows the zone; the address arrives when you confirm the visit.") : E2("Tu página dice la ciudad y el código postal, y puedes nombrar la calle en tus textos. La dirección completa llega cuando confirmas la visita.", "Your page shows the city and ZIP code, and you can name the street in your texts. The full address arrives when you confirm the visit."), tgOn: d.zona, onTg: () => set({ zona: !d.zona }) }] });
  if (p0 && !p0.ubicada) out.push({ type: "note", tone: "warn", icon: "pin", t: E2("No encontramos esta dirección en el mapa. Revisa la calle y el número; mientras, sale la zona de tu negocio.", "We couldn’t find this address on the map. Check the street and number; meanwhile your business area shows.") });
  // Horas de visita (patrón semanal): ver es gratis; se abren 14 días adelante.
  out.push({ type: "group", k: E2("HORAS DE VISITA · CADA SEMANA", "VIEWING TIMES · EVERY WEEK") });
  if (d.visitas.length) out.push({ type: "rows", cols: c.desk ? "repeat(2,minmax(0,1fr))" : undefined, items: d.visitas.map((v, i) => ({ key: `${v.dow}:${v.min}`, icon: "calendar", t: cortoVis(v.dow, v.min, es), compact: true,
    tgOn: v.on, onTg: () => set({ visitas: d.visitas.map((x, j) => (j === i ? { ...x, on: !x.on } : x)) }), acts: [{ l: E2("Quitar", "Remove"), v: "soft", onClick: () => set({ visitas: d.visitas.filter((_, j) => j !== i) }) }] })) });
  else out.push({ type: "note", tone: d.deal === "renta" && VIV(d.kind) ? "warn" : "info", icon: "calendar", t: E2("Deja al menos una hora de visita: así te piden verla por la app.", "Keep at least one viewing time: that is how people ask to see it in the app.") });
  out.push({ type: "chips", k: E2("AGREGAR UNA HORA · DÍA", "ADD A TIME · DAY"), items: DIA_FE(es).map((x, i) => ({ l: x[0], v: d.vDow === i ? "selected" : "filter", onClick: () => set({ vDow: i }) })) },
    { type: "step", t: E2("Hora de visita", "Viewing time"), v: horaFe(d.vMin), onM: () => set({ vMin: Math.max(360, d.vMin - 30) }), onP: () => set({ vMin: Math.min(1320, d.vMin + 30) }) },
    { type: "acts", pt: "0", items: [{ l: E2("Agregar hora", "Add time"), v: "secondary", icon: "plus", off: d.visitas.some((x) => x.dow === d.vDow && x.min === d.vMin) || d.visitas.length >= 14,
      onClick: () => set({ visitas: [...d.visitas, { dow: d.vDow, min: d.vMin, on: true }].sort((a, b) => a.dow - b.dow || a.min - b.min) }) }] },
    { type: "step", t: E2("Personas por hora", "People per time"), s: E2("Cuántas visitas caben a la misma hora.", "How many visits fit at the same time."), v: String(d.cupo), onM: () => set({ cupo: Math.max(1, d.cupo - 1) }), onP: () => set({ cupo: Math.min(10, d.cupo + 1) }) });
  // Así se ve (con los montos del servidor).
  const prev = p0 && !F.dirty ? p0 : null;
  out.push({ type: "mprev", k: E2("ASÍ SE VE EN TU PÁGINA", "HOW IT LOOKS ON YOUR PAGE"), name: (es ? d.name : d.en || d.name) || E2("Nombre de la propiedad", "Property name"), desc: (es ? d.desc : d.descEn || d.desc) || "",
    price: prev ? precioL(prev, es) : d.deal === "renta" ? `${usd(dol(d.rent))}${porL(d.kind, es)}` : usd(dol(d.price)),
    tags: [...(prev?.moveIn != null ? [{ label: `${E2("PARA MUDARTE", "TO MOVE IN")} ${usd(prev.moveIn)}`, tone: "ink" }] : []), ...(prev?.cuota != null ? [{ label: cuotaTexto(prev.cuota, prev.downPct, es).toUpperCase(), tone: "ink" }] : []),
      { label: E2("VER ES GRATIS", "VIEWING IS FREE"), tone: "signal" }, ...(d.deal === "renta" && !d.ssnReq ? [{ label: E2("SIN SEGURO SOCIAL", "NO SSN"), tone: "neutral" }] : [])], image: d.fotos[0] ?? "" });
  out.push(...pie(c, d));
  const guardaEstado = (s: EstadoProp) => c.run(() => inmEstado(c.d.id, id, s), E2("Guardado · tu página ya lo dice.", "Saved · your page says so now."));
  if (!isNew) out.push({ type: "chips", k: E2("ESTADO · SE GUARDA AL TOCAR", "STATUS · SAVED WHEN TAPPED"), items: (["available", "pending", d.deal === "renta" ? "rented" : "sold", "hidden"] as EstadoProp[]).map((s) => ({ l: ESTADO(E2)[s], v: p0!.status === s ? "selected" : "filter",
    onClick: () => (CIERRA(s) && visible(p0!.status) ? c.setUi({ inmCierra: { id, st: s } }) : guardaEstado(s)) })) }, ...confirmarCierre(c, id, guardaEstado));
  const precio = d.deal === "venta" ? dol(d.price) : 0;
  const miss = [d.name.trim().length < 3 ? E2("nombre", "name") : null, d.deal === "renta" ? (dol(d.rent) ? null : E2("renta", "rent")) : precio ? null : E2("precio", "price"),
    d.addr.trim().length < 4 ? E2("dirección", "address") : null, d.zip.length !== 5 ? E2("código postal", "ZIP") : null,
    d.deal === "renta" && VIV(d.kind) && !d.visitas.some((v) => v.on) ? E2("una hora de visita", "a viewing time") : null, d.kind === "mayores" && !d.mayores ? E2("la declaración de mayores", "the senior declaration") : null].filter(Boolean);
  // Un precio que cambia diez veces o más se confirma viendo el antes y el después (la misma regla de toda la app).
  const conf = confirmaPrecio(E2, { estado: c.ui.inmPrecio as EstadoConfirma, poner: (e) => c.setUi({ inmPrecio: e }), huella: `${id}|${JSON.stringify(d)}` });
  out.push(...conf.bloques((f) => c.run(f, E2("Guardado · ya se ve en tu página", "Saved · it shows on your page now"), () => c.closeDet())) as Bloque[]);
  if (miss.length && F.dirty) out.push({ type: "note", falta: true, tone: "warn", t: E2(`Para guardar falta: ${miss.join(" · ")}.`, `To save, add: ${miss.join(" · ")}.`) });
  return { blocks: out, ed: { F, l: isNew ? E2("Agregar", "Add") : E2("Guardar", "Save"), valid: !miss.length, always: isNew,
    toast: E2("Guardado · ya se ve en tu página", "Saved · it shows on your page now"), onDone: () => c.closeDet(),
    apply: (x: FP) => conf.con((si) => conRed(() => inmGuardar(c.d.id, isNew ? "new" : id, {
      deal: x.deal, kind: x.kind, name: { es: x.name, en: x.en }, desc: { es: x.desc, en: x.descEn }, fotos: x.fotos, beds: VIV(x.kind) && x.kind !== "terreno" ? x.beds : null, baths: VIV(x.kind) && x.kind !== "terreno" ? x.baths : null,
      sqft: x.sqft.trim() || null, rent: x.deal === "renta" ? x.rent : null, price: x.deal === "venta" ? x.price : null,
      dep: x.dep.trim() || "0", appFee: x.fee.trim() || "0", fees: x.otros.filter((o) => o.l.trim() || o.c.trim()).map((o) => ({ label: { es: o.l.trim(), en: o.en.trim() || o.l.trim() }, cents: o.c })), hoa: x.deal === "venta" && x.hoa.trim() ? x.hoa : null, downPct: x.deal === "venta" && conCuota(x.kind) ? x.pct : null,
      disponible: x.deal === "renta" ? x.disp : null, furnished: x.furnished, pets: x.pets, s8: x.s8, ssnReq: x.ssnReq, utilities: x.utilities, parking: x.parking, laundry: x.laundry,
      papers: { es: x.papers, en: x.papersEn }, lease: { es: x.lease, en: x.leaseEn }, mayores: x.mayores, addr: x.addr, zip: x.zip, soloZona: x.zona, visitas: x.visitas, cupo: x.cupo,
    }, si))) } };
}

/* ── Tu herramienta: «Propiedades y visitas» y sus variantes (dash2-cat.js L508–533) ── */
export function herramientaInmBloques(c: Ctx): Sec {
  const h = c.svc!.inm!, { E2, es } = c, cols2 = c.desk ? "repeat(2,minmax(0,1fr))" : undefined;
  const ok = E2("Guardado · tu página ya lo dice.", "Saved · your page says so now.");
  const save = (p: Parameters<typeof inmHerramienta>[1], m = ok) => c.run(() => inmHerramienta(c.d.id, p), m);
  const HEAD = h.kind === "hipo" ? E2("Si aceptas ITIN, el enganche mínimo y cuántos días tardas en precalificar. Precalificar es gratis.", "Whether you take ITIN, the minimum down payment and how many days pre-qualifying takes. Pre-qualifying is free.")
    : h.kind === "venta" ? E2("Lo que está en venta, su precio y la cuota estimada. Ver una casa es gratis.", "What is for sale, its price and the estimated payment. Viewing a home is free.")
    : h.kind === "cuarto" ? E2("Desde cuándo están libres, lo que incluyen y lo que piden. Ver es gratis.", "When they are free, what is included and what is required. Viewing is free.")
    : E2("Lo que está disponible, cuánto necesitan para mudarse y cuándo pueden verlo. Ver es gratis.", "What is available, what it takes to move in and when they can see it. Viewing is free.");
  const out: (Bloque | null)[] = [{ type: "head", eye: E2("LO QUE VENDES · TU HERRAMIENTA", "WHAT YOU SELL · YOUR TOOL"), onBack: () => c.go("mod"), t: tituloInm(h, es), s: HEAD }];
  out.push({ type: "note", tone: "ink", icon: "lock", t: bi(lineaInm(h.kind, h.subs), es) });
  const reglas = () => out.push({ type: "rows", k: E2("REGLAS · NO SE APAGAN", "RULES · ALWAYS ON"), cols: cols2, items: reglasInm(h.kind, h.softPull, h.nmls).map(([t, s]) => lock(bi(t, es), bi(s, es))) });
  const V = h.props.filter((p) => !p.adm), cambia = (p: PropInm, status: EstadoProp) => save({ estado: { item: p.id, status } });
  // D11 · Lo que dice cada propiedad se cambia en ella; lo de «las nuevas» nunca toca las que ya están.
  const cuantas = (L: PropInm[], n: number) => (L.length ? E2(`${n} de ${L.length} ${L.length === 1 ? "ya puesta" : "ya puestas"} lo tiene${n === 1 ? "" : "n"}. Esas se cambian una por una.`, `${n} of ${L.length} already posted ${n === 1 ? "has" : "have"} it. Those are changed one by one.`) : E2("Con esto empieza cada una que agregues.", "Each one you add starts with this."));

  if (h.kind === "hipo") {
    out.push({ type: "rows", k: E2("REQUISITOS", "REQUIREMENTS"), items: [{ icon: "card", t: E2("Aceptas ITIN", "You take ITIN"), s: h.itin ? E2("Tu página dice «Con ITIN».", "Your page says «With ITIN».") : E2("Solo con seguro social.", "SSN only."), tgOn: h.itin, onTg: () => save({ itin: !h.itin }) },
      { icon: "shield", t: E2("Precalificas sin afectar el crédito", "You pre-qualify without hurting credit"), s: h.softPull ? E2("Tu página dice «No afecta tu crédito».", "Your page says «Does not hurt your credit».") : E2("Apagado: tu página dice «Precalificar es gratis y no te compromete».", "Off: your page says «Pre-qualifying is free and does not commit you»."), tgOn: h.softPull, onTg: () => save({ soft: !h.softPull }) }] });
    out.push({ type: "chips", k: E2("ENGANCHE MÍNIMO", "MINIMUM DOWN PAYMENT"), items: ENGANCHE_MIN.map((n) => ({ l: `${n} %`, v: h.minDown === n ? "selected" : "filter", onClick: () => save({ minDown: n }) })) });
    out.push({ type: "chips", k: E2("DÍAS PARA PRECALIFICAR", "DAYS TO PRE-QUALIFY"), items: DIAS_PRECAL.map((n) => ({ l: `${n} ${n === 1 ? E2("día", "day") : E2("días", "days")}`, v: h.prequal === n ? "selected" : "filter", onClick: () => save({ prequal: n }) })) });
    reglas();
    return { blocks: out, ed: null };
  }

  if (h.kind === "venta") {
    const S = V.filter((p) => p.deal === "venta");
    out.push({ type: "kpis", cols: "repeat(3,minmax(0,1fr))", items: [{ k: E2("EN VENTA", "FOR SALE"), v: String(S.filter((p) => visible(p.status)).length) }, { k: E2("VENDIDAS", "SOLD"), v: String(S.filter((p) => p.status === "sold").length) }, { k: E2("CONSULTAS GRATIS", "FREE CONSULTS"), v: String(h.gratis) }] });
    if (!S.length) out.push({ type: "note", tone: "info", icon: "home", t: E2("Agrega tus casas en Propiedades: precio, enganche y horas de visita.", "Add your homes in Properties: price, down payment and viewing times."), cta: E2("Propiedades", "Properties"), onCta: () => c.go("mod", "propiedades") });
    for (const p of S) {
      const vend = p.status === "sold";
      out.push({ type: "group", k: bi(p.name, es).toUpperCase() });
      out.push({ type: "rows", items: [{ icon: "key", t: vend ? E2("Vendida", "Sold") : E2("En venta", "For sale"), s: vend ? E2("Ya no sale en la app.", "No longer in the app.") : E2("Sale en tu página con el precio y la cuota estimada.", "Shows on your page with the price and estimated payment."), tgOn: !vend,
        onTg: () => (vend ? cambia(p, "available") : c.setUi({ inmCierra: { id: p.id, st: "sold" } })), compact: true }] }, ...confirmarCierre(c, p.id, (s) => cambia(p, s)));
      if (!vend && p.price != null) {
        out.push(pasoSrv({ t: E2("Precio", "Price"), s: E2("El precio de venta.", "The sale price."), n: p.price, fmt: usd, sig: (n, d) => d < 0 ? Math.max(100000, n - 100000) : n + 100000, save: (n) => save({ precio: { item: p.id, cents: n } }) }));
        if (p.cuota != null) out.push({ type: "rows", items: [{ icon: "dollar", t: E2("Cuota estimada al mes", "Estimated monthly payment"), s: `${cuotaTexto(p.cuota, p.downPct, es)}. ${bi(CUOTA_NOTA, es)}`, r: usd(p.cuota), compact: true }] });
      }
    }
    out.push({ type: "rows", k: E2("LO QUE DICE TU PÁGINA", "WHAT YOUR PAGE SAYS"), cols: cols2, items: [{ icon: "dollar", t: E2("Comprador sin comisión", "No buyer commission"), tgOn: h.sinCom, onTg: () => save({ sinCom: !h.sinCom }), compact: true },
      { icon: "card", t: E2("Compran con ITIN", "Buy with ITIN"), tgOn: h.itin, onTg: () => save({ itin: !h.itin }), compact: true }] });
    reglas();
    return { blocks: out, ed: null };
  }

  if (h.kind === "cuarto") {
    const C = V.filter((p) => p.deal === "renta" && VIV(p.kind)), n = (fn: (p: PropInm) => boolean) => cuantas(C, C.filter(fn).length);
    out.push({ type: "chips", k: E2("LOS CUARTOS NUEVOS · LIBRES DESDE", "NEW ROOMS · FREE FROM"), items: h.fechas.map((f) => ({ l: fechaInm(f, h.hoy, es), v: h.libre === f ? "selected" : "filter", onClick: () => save({ libre: f }) })) });
    out.push({ type: "rows", k: E2("LOS CUARTOS NUEVOS EMPIEZAN CON", "NEW ROOMS START WITH"), cols: cols2, items: [{ icon: "bolt", t: E2("Luz, agua e internet", "Power, water and internet"), s: n((p) => CUARTO_UTIL.every((u) => p.utilities.includes(u))), tgOn: h.util, onTg: () => save({ util: !h.util }), compact: true },
      { icon: "home", t: E2("Amueblado", "Furnished"), s: n((p) => p.furnished), tgOn: h.mueble, onTg: () => save({ mueble: !h.mueble }), compact: true }, { icon: "card", t: E2("Sin seguro social", "No SSN"), s: n((p) => !p.ssnReq), tgOn: h.itin, onTg: () => save({ sinSsn: !h.itin }), compact: true }] });
  }

  // Renta (también cuartos, locales y bodegas): por propiedad, Disponible / Rentada, la renta, el depósito y las horas de visita.
  const R = V.filter((p) => p.deal === "renta");
  if (h.kind === "rent") out.push({ type: "kpis", cols: "repeat(3,minmax(0,1fr))", items: [{ k: E2("DISPONIBLES", "AVAILABLE"), v: String(R.filter((p) => p.status === "available").length) },
    { k: E2("EN LA APP", "IN THE APP"), v: String(R.filter((p) => visible(p.status)).length) }, { k: E2("RENTADAS", "RENTED"), v: String(R.filter((p) => p.status === "rented").length) }] });
  if (!R.length) out.push({ type: "note", tone: "info", icon: "key", t: E2("Agrega tus propiedades: renta, depósito y horas de visita.", "Add your properties: rent, deposit and viewing times."), cta: E2("Propiedades", "Properties"), onCta: () => c.go("mod", "propiedades") });
  const tope = (p: PropInm) => (VIV(p.kind) ? (h.reglas.meses == null ? 6 : h.reglas.meses) * (p.rent ?? 0) - (h.reglas.meses == null ? 0 : p.fees.filter((f) => esDeposito(f.label)).reduce((s, f) => s + f.cents, 0)) : 12 * (p.rent ?? 0));
  for (const p of R) {
    const off = p.status === "rented" || p.status === "hidden";
    out.push({ type: "group", k: bi(p.name, es).toUpperCase(), link: E2("Editar", "Edit"), onLink: () => c.det(`inm:${p.id}`) });
    out.push({ type: "rows", items: [{ icon: "key", t: off ? (p.status === "rented" ? E2("Rentada", "Rented") : E2("Oculta", "Hidden")) : E2("Disponible", "Available"),
      s: off ? E2("Ya no sale en la app.", "No longer in the app.") : p.moveIn != null ? mudarteTexto(p, es) : E2("Sale en tu página.", "Shows on your page."), tag: off ? ESTADO(E2)[p.status].toUpperCase() : null, tone: "neutral",
      tgOn: !off, onTg: () => (off ? cambia(p, "available") : c.setUi({ inmCierra: { id: p.id, st: "rented" } })), compact: true }] }, ...confirmarCierre(c, p.id, (s) => cambia(p, s)));
    if (off || p.rent == null) continue;
    out.push(pasoSrv({ t: alMes(p.kind) ? E2("Renta al mes", "Monthly rent") : E2("Precio", "Price"), s: alMes(p.kind) ? E2("Lo que pagan cada mes.", "What they pay each month.") : E2("El total que sale en tu página.", "The total shown on your page."),
      n: p.rent, fmt: usd, sig: (n, d) => d < 0 ? Math.max(500, n - (alMes(p.kind) ? 2500 : 500)) : n + (alMes(p.kind) ? 2500 : 500), save: (n) => save({ renta: { item: p.id, cents: n } }) }));
    if (alMes(p.kind)) out.push(pasoSrv({ t: E2("Depósito", "Deposit"), s: ayudaDeposito(h, p.kind, p.rent, es),
      n: p.dep, fmt: usd, sig: (n, d) => d < 0 ? Math.max(0, n - 2500) : n + 2500 > tope(p) ? undefined : n + 2500,
      tope: () => c.toast(E2("Con lo que ya pides, ese es el tope del depósito.", "With what you already ask for, that is the deposit limit.")), save: (n) => save({ deposito: { item: p.id, cents: n } }) }));
    if (VIV(p.kind) && (h.kind === "rent" || h.kind === "cuarto")) {
      const u = CUARTO_UTIL.every((x) => p.utilities.includes(x));
      out.push({ type: "chips", k: E2("ESTA PROPIEDAD", "THIS PROPERTY"), help: E2("toca para prender o apagar", "tap to turn on or off"), items: [{ l: E2("Sin seguro social", "No SSN"), v: p.ssnReq ? "filter" : "selected", onClick: () => save({ req: { item: p.id, sinSsn: p.ssnReq } }) },
        ...(h.kind === "rent" ? [{ l: E2("Mascotas", "Pets"), v: p.pets ? "selected" : "filter", onClick: () => save({ req: { item: p.id, pets: !p.pets } }) }]
          : [{ l: E2("Luz, agua e internet", "Power, water and internet"), v: u ? "selected" : "filter", onClick: () => save({ req: { item: p.id, util: !u } }) }, { l: E2("Amueblado", "Furnished"), v: p.furnished ? "selected" : "filter", onClick: () => save({ req: { item: p.id, mueble: !p.furnished } }) }])] });
      if (h.kind === "cuarto") out.push({ type: "chips", k: E2("LIBRE DESDE", "FREE FROM"), items: [...h.fechas.map((f) => ({ l: fechaInm(f, h.hoy, es), v: p.disponible === f || (f === h.fechas[0] && p.disponible != null && p.disponible < f) ? "selected" : "filter", onClick: () => save({ req: { item: p.id, libre: f } }) })),
        ...(p.disponible && p.disponible > h.hoy && !h.fechas.includes(p.disponible) ? [{ l: fechaInm(p.disponible, h.hoy, es), v: "selected", onClick: () => undefined }] : [])] });
    }
    if (p.visitas.length) out.push({ type: "chips", k: E2("HORAS DE VISITA", "VIEWING TIMES"), help: E2("toca para prender o apagar", "tap to turn on or off"), items: p.visitas.map((v, i) => ({ l: cortoVis(v.dow, v.min, es), v: v.on ? "selected" : "filter", onClick: () => {
      if (v.on && VIV(p.kind) && p.visitas.filter((x) => x.on).length <= 1) { c.toast(E2("Deja al menos una hora de visita.", "Keep at least one viewing time.")); return; }
      save({ visita: { item: p.id, i, on: !v.on } }); } })) });
    else out.push({ type: "note", tone: "warn", icon: "calendar", t: E2("Sin horas de visita: agrégalas en la propiedad.", "No viewing times: add them in the property."), cta: E2("Editar", "Edit"), onCta: () => c.det(`inm:${p.id}`) });
  }
  if (h.kind === "rent" && R.length) {
    const Rv = R.filter((p) => VIV(p.kind));
    out.push({ type: "rows", k: E2("LAS PROPIEDADES NUEVAS EMPIEZAN CON", "NEW PROPERTIES START WITH"), cols: cols2, items: [{ icon: "card", t: E2("Sin seguro social · aceptas ITIN", "No SSN · you take ITIN"), s: cuantas(Rv, Rv.filter((p) => !p.ssnReq).length), tgOn: h.itin, onTg: () => save({ sinSsn: !h.itin }) },
      { icon: "heart", t: E2("Aceptas mascotas", "Pets allowed"), s: cuantas(Rv, Rv.filter((p) => p.pets).length), tgOn: h.pets, onTg: () => save({ pets: !h.pets }) }] });
  }
  reglas();
  out.push({ type: "note", tone: "ink", icon: "home", t: `${bi(EHO, es)}. ${bi(ANIMALES_SERVICIO, es)}` });
  return { blocks: out, ed: null };
}

export type { HerrInm };
