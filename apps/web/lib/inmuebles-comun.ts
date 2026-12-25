/* Bienes Raíces (Fase 4 · 4ib · fase4-iglesias-inmuebles-autos.md §1c, §2 «0092», §3, §4ib y §5). Tipos y textos que también usa el
   navegador (sin consultas ni cuentas de dinero: «Para mudarte» y la cuota estimada los calcula el servidor en lib/inmuebles.ts).
   Tipos de negocio (neg-inm-kind.js; desde CA-3 salen de la base, subcategories.business_type): rent · cuarto ·
   venta · hipo · serv · derechos · comercial · alm. Cada propiedad tiene su tipo (property_listings.kind) y es de renta o de venta. */
import type { Prestamo, RefCuota } from "./cuota-casa";
import { DIA_FE, horaFe } from "./fe-comun";
import { tipoDe } from "./tipo-negocio-comun";
import type { Bi } from "./inscripciones-comun";
import { dosIdiomas } from "@/lib/dos-idiomas";

type EF = (es: string, en: string) => string;

export type { Bi };
export type KindInm = "rent" | "cuarto" | "venta" | "hipo" | "serv" | "derechos" | "comercial" | "alm";
export const KINDS_INM: KindInm[] = ["rent", "cuarto", "venta", "hipo", "serv", "derechos", "comercial", "alm"];
/* kind(b) del prototipo: el tipo forzado gana; si no, el de sus subcategorías (CA-3: subcategories.business_type, lo lee el servidor); si no, rent. */
export const kindInmDe = (tipo: string | null | undefined, override?: string | null): KindInm => tipoDe(KINDS_INM, tipo, override, "rent");
/* Los que no publican propiedades: lo suyo va en Servicios (la gente pide cita o llama). */
export const sinPropiedades = (k: KindInm) => k === "serv" || k === "derechos";

/* El tipo de cada propiedad (property_listings.kind): si se renta, si se vende y por qué se cobra la renta. */
export type KindProp = "apto" | "casa" | "cuarto" | "compartida" | "amueblado" | "opcion" | "s8" | "mayores" | "venta_casa" | "condo" | "obra" | "multi" | "terreno" | "rural" | "movil" | "lote_movil"
  | "local" | "oficina" | "bodega" | "cocina" | "salon" | "almacen" | "parqueo";
export type Deal = "renta" | "venta";
export const PROP: Record<KindProp, { es: string; en: string; renta: boolean; venta: boolean; per?: "hora" | "fecha" }> = {
  apto: { es: "Apartamento", en: "Apartment", renta: true, venta: false }, casa: { es: "Casa", en: "House", renta: true, venta: false },
  cuarto: { es: "Cuarto", en: "Room", renta: true, venta: false }, compartida: { es: "Vivienda compartida", en: "Shared housing", renta: true, venta: false },
  amueblado: { es: "Amueblado · renta corta", en: "Furnished · short term", renta: true, venta: false }, opcion: { es: "Renta con opción a compra", en: "Rent to own", renta: true, venta: false },
  s8: { es: "Section 8", en: "Section 8", renta: true, venta: false }, mayores: { es: "Vivienda para mayores de 62", en: "Housing for 62 and over", renta: true, venta: false },
  lote_movil: { es: "Lote para casa móvil", en: "Mobile home lot", renta: true, venta: false },
  venta_casa: { es: "Casa", en: "House", renta: false, venta: true }, condo: { es: "Condominio o townhouse", en: "Condo or townhouse", renta: false, venta: true },
  obra: { es: "Obra nueva", en: "New construction", renta: false, venta: true }, multi: { es: "Multifamiliar", en: "Multifamily", renta: false, venta: true },
  terreno: { es: "Terreno", en: "Land", renta: false, venta: true }, rural: { es: "Propiedad rural", en: "Rural property", renta: false, venta: true },
  movil: { es: "Casa móvil", en: "Mobile home", renta: false, venta: true },
  local: { es: "Local comercial", en: "Storefront", renta: true, venta: true }, oficina: { es: "Oficina", en: "Office", renta: true, venta: true }, bodega: { es: "Bodega", en: "Warehouse", renta: true, venta: true },
  cocina: { es: "Cocina comercial", en: "Commercial kitchen", renta: true, venta: false, per: "hora" }, salon: { es: "Salón de eventos", en: "Event hall", renta: true, venta: false, per: "fecha" },
  almacen: { es: "Bodega de almacenaje", en: "Storage unit", renta: true, venta: false }, parqueo: { es: "Estacionamiento", en: "Parking", renta: true, venta: false },
};
export const KINDS_PROP = Object.keys(PROP) as KindProp[];
/* Cuartos y vivienda compartida: la dirección exacta solo llega al confirmar la visita (§6 #15); la ficha muestra la zona. */
export const soloZona = (k: KindProp) => k === "cuarto" || k === "compartida";
/* Lo que NO es vivienda no tiene los topes ni las reglas de vivienda de su estado. */
export const esVivienda = (k: KindProp) => !["local", "oficina", "bodega", "cocina", "salon", "almacen", "parqueo"].includes(k);
/* Hasta 4 pagos obligatorios además del depósito y la solicitud. Los que son un depósito, o el último mes por adelantado, cuentan para el tope del depósito. */
export const TOPE_PAGOS = 4;
const DEPOSITO = /\b(?:depo\w*|fianzas?|garanti\w*|security|adelant\w*|anticip\w*|advance|prepa(?:id|go|gad[oa])|reembols\w*|refund\w*|devolu\w*|reservas?|reservations?|apartado|holding|cauci\w*|key money|bond|(?:ultim|segund|terc|otr)\w* (?:mes|pago)\w*|(?:last|second|third|extra) (?:month|payment)s?|(?:dos|tres|\d+) mes(?:es)?|(?:two|three|\d+) months?)\b/;
export const esDeposito = (l: Bi) => DEPOSITO.test(`${l.es} ${l.en}`.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase());
export const PAGOS_SUGERIDOS: Bi[] = [{ es: "Último mes", en: "Last month" }, { es: "Depósito de mascota", en: "Pet deposit" }, { es: "Depósito de llaves", en: "Key deposit" }];
/* Por un animal de servicio o de apoyo no se cobra, aunque el anuncio tenga un pago por mascota. */
export const sinCobroPorAnimal = (fees: { label: Bi }[]): Bi | null => (fees.some((f) => /mascota|\bpets?\b/i.test(`${f.label.es} ${f.label.en}`)) ? { es: "Por un animal de servicio o de apoyo no se cobra: no es una mascota.", en: "There is no charge for a service or support animal: it is not a pet." } : null);
/* Lo que dicen los cuartos de verdad; sin cuartos, lo que diga la herramienta. */
export const CUARTO_UTIL = ["luz", "agua", "internet"] as const;
export function cuartosDicen(C: { utilities: Util[]; furnished: boolean; disponible: string | null }[], h: { util: boolean; mueble: boolean; libre: string | null }) {
  if (!C.length) return { util: h.util, mueble: h.mueble, libre: h.libre };
  return { util: C.every((p) => CUARTO_UTIL.every((u) => p.utilities.includes(u))), mueble: C.every((p) => p.furnished), libre: C.map((p) => p.disponible).filter((x): x is string => !!x).sort()[0] ?? h.libre };
}
/* Con «Para mudarte» (renta al mes): todo lo de vivienda y lo comercial al mes; la cocina por hora y el salón por fecha no. */
export const alMes = (k: KindProp) => !PROP[k].per;
/* Con cuota estimada (venta de vivienda): no en terrenos ni en lo comercial. */
export const conCuota = (k: KindProp) => ["venta_casa", "condo", "obra", "multi", "rural", "movil"].includes(k);
export const porL = (k: KindProp, es: boolean) => (PROP[k].per === "hora" ? (es ? "/hora" : "/hour") : PROP[k].per === "fecha" ? (es ? "/fecha" : "/date") : es ? "/mes" : "/mo");

export type Util = "luz" | "agua" | "gas" | "internet" | "basura" | "calefaccion";
export const UTIL: [Util, string, string][] = [["luz", "Luz", "Power"], ["agua", "Agua", "Water"], ["gas", "Gas", "Gas"], ["internet", "Internet", "Internet"], ["basura", "Basura", "Trash"], ["calefaccion", "Calefacción", "Heat"]];
export type Laundry = "no" | "edificio" | "unidad";
export const LAVANDERIA: [Laundry, string, string][] = [["no", "Sin lavandería", "No laundry"], ["edificio", "En el edificio", "In the building"], ["unidad", "En la unidad", "In the unit"]];
export const ENGANCHES = [3.5, 5, 10, 15, 20] as const;
export const ENGANCHE_MIN = [3.5, 10, 15, 20] as const;
export const DIAS_PRECAL = [1, 2, 3, 5] as const;
export type EstadoProp = "available" | "pending" | "rented" | "sold" | "hidden";
export const ESTADO = (E2: EF): Record<EstadoProp, string> => ({
  available: E2("Disponible", "Available"), pending: E2("Apartada", "On hold"), rented: E2("Rentada", "Rented"), sold: E2("Vendida", "Sold"),
  hidden: E2("Oculta", "Hidden")
});
export const visible = (s: EstadoProp) => s === "available" || s === "pending";

/* Líneas fijas (§1c, verbatim; nunca se suavizan). */
export const LINEA_INM: Bi = { es: "Lo que pagas para mudarte está completo aquí: nadie cobra por ver una propiedad.", en: "What you pay to move in is all here: no one charges to see a property." };
export const LINEA_INM_SUB: Bi = { es: "Cada anuncio dice renta, depósito, qué incluye y qué papeles piden. Si te cobran por ver o por la solicitud sin decirlo, repórtalo.", en: "Each listing shows rent, deposit, what is included and which papers are required. If someone charges to view or apply without saying so, report it." };
export const LINEA_HIPO: Bi = { es: "La precalificación es gratis; nadie te garantiza la aprobación antes de revisar tus papeles.", en: "Pre-qualification is free; no one can guarantee approval before reviewing your papers." };
export const LINEA_VENTA: Bi = { es: "Ver una casa es gratis; el precio, la cuota estimada y lo que pagas al cerrar se dicen antes de firmar.", en: "Viewing a home is free; the price, estimated payment and closing costs are stated before you sign." };
export const LINEA_DERECHOS: Bi = { es: "Te orientan sobre tu vivienda; no son abogados. No tienes que decir tu estatus migratorio para preguntar.", en: "They guide you on housing; they are not lawyers. You do not have to share your immigration status to ask." };
export const LINEA_EFECTIVO: Bi = { es: "La oferta es por escrito y sin compromiso; compárala con la de un agente antes de aceptar.", en: "The offer is in writing with no commitment; compare it with an agent’s before accepting." };
export const LINEA_SERV: Bi = { es: "El precio es el total por escrito antes de empezar.", en: "The price is the written total before work starts." };
export const LINEA_COMERCIAL: Bi = { es: "Lo que pagas al mes y el contrato completo se ven antes de firmar.", en: "What you pay per month and the full contract are shown before you sign." };
/* LINE (kind L29–35). */
export function lineaInm(k: KindInm, subs: string[]): Bi {
  return k === "hipo" ? LINEA_HIPO : k === "venta" ? LINEA_VENTA : k === "serv" && subs.includes("Compradores en efectivo") ? LINEA_EFECTIVO : k === "serv" ? LINEA_SERV
    : k === "derechos" ? LINEA_DERECHOS : k === "comercial" || k === "alm" ? LINEA_COMERCIAL : LINEA_INM;
}
/* Vivienda justa (§3): el pie de cada propiedad y la nota fija de los animales de servicio (se usan en toda propiedad que se pinta). */
export const EHO: Bi = { es: "Igualdad de oportunidad en la vivienda", en: "Equal Housing Opportunity" };
export const ANIMALES_SERVICIO: Bi = { es: "Los animales de servicio y de apoyo no son mascotas: se aceptan siempre.", en: "Service and support animals are not pets: they are always accepted." };
/* Estafas de renta (§3): la línea y la hoja lo dicen. */
export const NO_PAGUES: Bi = { es: "Nunca pagues un depósito antes de ver la propiedad y firmar el contrato.", en: "Never pay a deposit before seeing the property and signing the lease." };
/* Lo que piden: solo QUÉ papeles. El aviso del campo (§3). */
export const SIN_NUMEROS: Bi = { es: "No escribas tu seguro social ni números de cuenta aquí.", en: "Do not type your Social Security or account numbers here." };

/* REGLAS · NO SE APAGAN (L512, L520, L533). §6 #5: con cuota de solicitud publicada, la regla dice «nada fuera de lo publicado». */
export function reglasInm(k: KindInm, softPull: boolean, nmls: string | null): [Bi, Bi][] {
  if (k === "hipo") return [[{ es: "Precalificar es gratis", en: "Pre-qualifying is free" }, softPull ? { es: "Y no afecta tu crédito.", en: "And it does not hurt your credit." } : { es: "Y no te compromete.", en: "And it does not commit you." }],
    [{ es: "Nadie garantiza la aprobación", en: "No one guarantees approval" }, { es: "Tu página lo dice siempre.", en: "Your page always says so." }],
    [{ es: "Licencia NMLS a la vista", en: "NMLS license shown" }, nmls ? { es: `NMLS ${nmls}`, en: `NMLS ${nmls}` } : { es: "Agrégala en Tu página › Licencias.", en: "Add it in Your page › Licenses." }]];
  if (k === "venta") return [[{ es: "Ver una casa es gratis", en: "Viewing is free" }, { es: "Nadie cobra por enseñarla.", en: "Nobody charges to show it." }],
    [{ es: "La cuota dice «estimada»", en: "Payment says «estimated»" }, { es: "Con impuestos y seguro; nunca como promesa.", en: "With taxes and insurance; never as a promise." }]];
  return [[{ es: "Ver la propiedad es gratis", en: "Viewing is free" }, { es: "Nadie cobra por enseñarla.", en: "Nobody charges to show it." }],
    [{ es: "Para mudarte: primer mes + depósito", en: "To move in: first month + deposit" }, { es: "Pon aquí todo lo que pides: lo que no está, no se cobra.", en: "List everything you ask for: what is not listed is not charged." }]];
}

export const usd = (c: number) => `$${Math.round(c / 100).toLocaleString("en-US")}`;
const pctL = (p: number) => `${String(p).replace(/\.0$/, "")} %`;
/* La cuota de venta SIEMPRE dice «estimada» (guardián cuotaEstimada): toda pantalla la pinta con esta función. */
export function cuotaTexto(cents: number, pct: number | null, es: boolean) {
  return es ? `Cuota estimada ${usd(cents)} al mes${pct ? ` con ${pctL(pct)} de enganche` : ""}` : `Estimated payment ${usd(cents)} a month${pct ? ` with ${pctL(pct)} down` : ""}`;
}
export const CUOTA_NOTA: Bi = { es: "Estimada con la tasa de referencia, el impuesto y el seguro de tu estado; la real depende del préstamo.", en: "Estimated with the reference rate and your state’s tax and insurance; the real one depends on the loan." };
export function mudarteTexto(p: Pick<PropInm, "rent" | "dep" | "appFee" | "fees" | "moveIn">, es: boolean) {
  if (p.moveIn == null || p.rent == null) return "";
  const partes = [usd(p.rent), `${es ? "depósito" : "deposit"} ${usd(p.dep)}`, ...(p.appFee ? [`${es ? "solicitud" : "application"} ${usd(p.appFee)}`] : []), ...p.fees.map((f) => `${es ? f.label.es : f.label.en || f.label.es} ${usd(f.cents)}`)];
  return `${es ? "Para mudarte" : "To move in"}: ${partes.join(" + ")} = ${usd(p.moveIn)}`;
}

/* Fecha corta de una fecha ISO (sin zona: la fecha ya es de la ciudad): «1 dic» / «Dec 1»; «Hoy» si es hoy. */
const MES = (es: unknown): string[] => { const E2 = (a: string, b: string) => dosIdiomas(es, a, b); return [E2("ene", "Jan"), E2("feb", "Feb"), E2("mar", "Mar"), E2("abr", "Apr"), E2("may", "May"), E2("jun", "Jun"), E2("jul", "Jul"), E2("ago", "Aug"), E2("sep", "Sep"), E2("oct", "Oct"), E2("nov", "Nov"), E2("dic", "Dec")]; };
export function fechaInm(iso: string | null, hoy: string, es: boolean) {
  if (!iso) return "";
  if (iso <= hoy) return es ? "Hoy" : "Today";
  const [, m, d] = iso.split("-").map(Number) as [number, number, number];
  return es ? `${d} ${MES(es)[m - 1]!}` : `${MES(es)[m - 1]!} ${d}`;
}
export const cortoVis = (dow: number, min: number, es: boolean) => `${DIA_FE(es)[dow]![0]} ${horaFe(min)}`;

/* Lo que ve el panel (lo arma lib/inmuebles.ts; los montos ya vienen calculados del servidor). addr solo llega al panel del negocio. */
export type VisitaPat = { dow: number; min: number; on: boolean };
export type PropInm = {
  rev: string; // la versión que se vio: confirmar «mayores» vale solo para ella
  id: string; kind: KindProp; deal: Deal; name: Bi; desc: Bi; fotos: string[];
  beds: number | null; baths: number | null; sqft: number | null;
  rent: number | null; price: number | null; dep: number; appFee: number; fees: { label: Bi; cents: number }[];
  moveIn: number | null; cuota: number | null; downPct: number | null; hoa: number | null;
  disponible: string | null; furnished: boolean; pets: boolean; s8: boolean; ssnReq: boolean; utilities: Util[]; parking: boolean; laundry: Laundry;
  papers: Bi | null; lease: Bi | null; senior: boolean; seniorSt: "none" | "review" | "ok" | "rejected";
  addr: string | null; zip: string | null; ubicada: boolean; addrPublic: boolean;
  status: EstadoProp; adm: string | null; visitas: VisitaPat[]; cupo: number; horas: number;
};
export type HerrInm = {
  kind: KindInm; forzado: boolean; subs: string[]; props: PropInm[]; pro: boolean; hoy: string; fechas: string[];
  itin: boolean; s8: boolean; pets: boolean; minDown: number; prequal: number; softPull: boolean; sinCom: boolean; libre: string | null; util: boolean; mueble: boolean;
  nmls: string | null; gratis: number;
  refs: Partial<Record<Prestamo, RefCuota>>; // la referencia vigente de la cuota, por tipo de préstamo
  reglas: { meses: number | null; sabe: boolean; solicitud: boolean; solTope: number | null; solCosto: boolean; voucher: boolean }; // lo que pide su estado a una vivienda
};
export const TOPE_PROP_FREE = 5;

export function tituloInm(h: Pick<HerrInm, "kind">, es: boolean) {
  return h.kind === "hipo" ? (es ? "Préstamos y requisitos" : "Loans and requirements") : h.kind === "venta" ? (es ? "Casas en venta" : "Homes for sale")
    : h.kind === "cuarto" ? (es ? "Cuartos y lo que incluye" : "Rooms and inclusions") : es ? "Propiedades y visitas" : "Properties and viewings";
}
const vivas = (h: HerrInm) => h.props.filter((p) => visible(p.status) && !p.adm);
/* summary L310–318 (la fila de Tu herramienta). */
export function resumenInm(h: HerrInm, es: boolean) {
  if (sinPropiedades(h.kind)) return es ? "Lo tuyo va en Servicios: la gente pide cita o llama" : "Yours goes in Services: people book or call";
  if (h.kind === "hipo") return `${es ? "Enganche desde" : "Down from"} ${pctL(h.minDown)}${h.itin ? (es ? " · con ITIN" : " · ITIN") : ""} · ${es ? "precalifica en" : "pre-qualifies in"} ${h.prequal} ${h.prequal === 1 ? (es ? "día" : "day") : es ? "días" : "days"}`;
  const V = vivas(h);
  if (h.kind === "venta") { const v = V.filter((p) => p.deal === "venta"); return `${v.length} ${es ? "en venta" : "for sale"}${v.length ? ` · ${es ? "desde" : "from"} ${usd(Math.min(...v.map((p) => p.price ?? 0)))}` : ""}${h.sinCom ? (es ? " · comprador sin comisión" : " · no buyer commission") : ""}${h.itin ? " · ITIN" : ""}`; }
  const R = V.filter((p) => p.deal === "renta"), sinSsn = R.length > 0 && R.every((p) => !p.ssnReq), cu = cuartosDicen(R, h);
  if (h.kind === "cuarto") return `${R.length} ${R.length === 1 ? (es ? "libre" : "free") : es ? "libres" : "free"}${cu.libre ? ` ${es ? "desde el" : "from"} ${fechaInm(cu.libre, h.hoy, es)}` : ""}${cu.util ? (es ? " · utilidades incluidas" : " · utilities included") : ""}${sinSsn ? (es ? " · sin seguro social" : " · no SSN") : ""}`;
  const mv = R.map((p) => p.moveIn).filter((x): x is number => x != null);
  return `${R.length} ${h.kind === "rent" ? (es ? "disponibles" : "available") : es ? "en la app" : "in the app"}${mv.length ? ` · ${es ? "para mudarte desde" : "move in from"} ${usd(Math.min(...mv))}` : ""}${sinSsn ? (es ? " · sin seguro social" : " · no SSN") : ""}`;
}
/* summary L319 (Super Admin): «6 disponibles · sin seguro social». */
export function resumenAdminInm(h: HerrInm) {
  if (sinPropiedades(h.kind) || h.kind === "hipo" || h.kind === "venta") return resumenInm(h, true);
  const R = vivas(h).filter((p) => p.deal === "renta");
  // Cada propiedad dice lo suyo (Br-1, D11): con unas sí y otras no, se cuentan.
  const sin = R.filter((p) => !p.ssnReq).length;
  return `${R.length} disponibles · ${!sin ? "piden seguro social" : sin === R.length ? "sin seguro social" : `${sin} sin seguro social`}`;
}

/* Los límites de cada campo de una propiedad, en lo que se escribe (dólares enteros; pies²). Los mismos en el panel (cajaDinero) y en el servidor (guardarPropiedad). */
export const LIM_INM = { renta: { cero: false, min: 5, max: 100000 }, precio: { cero: false, min: 1000, max: 20000000 }, deposito: { cero: true, max: 1200000 }, solicitud: { cero: true, max: 500 },
  pago: { cero: false, max: 100000 }, asociacion: { cero: true, max: 5000 }, pies: { min: 20, max: 2000000 } } as const;
