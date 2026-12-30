"use client";
/* Servicios en la ficha de un taller (Auto) o un servicio del hogar (Hogar). Diseño: neg-auto-book.js y neg-hogar-book.js
   (TLAutoBook / TLHogarBook: Servicios, hoja del servicio con Tu vehículo o Tu casa y su compatibilidad, opciones, ¿esperas o
   lo dejas?, extras, depósito; hojas «Tu vehículo» (vhs) y «Tu casa» (hcs)). La misma pestaña y la misma hoja que Belleza
   (Ficha · servicios / Servicio · opciones), compuestas con el sistema de diseño. El servidor recalcula todo al enviar. */
import { marcasDichas } from "@/lib/marcas-cliente";
import { verAviso } from "@/lib/ver-aviso";
import { depositoDe, faltaZip, REVISA_ZIP, totalSinRecorte } from "@/lib/total-servicio";
import * as UI from "@tolatino/ui";
import { useRouter } from "next/navigation";
import { useEffect, useId, useState, type ComponentType, type MouseEvent } from "react";
import type { Casa, OficioPub, OficiosPublico, Vehiculo } from "@/lib/oficios-publico";
import type { AskServicio } from "@/lib/catalogo-sub";
import { PRE_K, cobroMinimo, desdeDe, detalleL, minimoUnidad, paraDeposito, precioCitaL, precioL, normalizarMedida, puedeNoSaber, puedePre, siNoDe, unidadDe, valeCita, visitaCero } from "@/lib/oficios-texto";
import { conLoQueFalta, precioLista, precioOpcionL } from "@/lib/opciones-svc";
import { admiteLlanta, admitePq, admitePz, conVisitaCot, cotEnPausa } from "@/lib/solicitudes-comun";
import type { DeCot } from "@/lib/solicitudes";
import { visitaDelPresupuesto } from "./visita/acciones";
import { casaElegir, casaGuardar, vehiculoElegir, vehiculoGuardar } from "./acciones-oficio";
import { abrirComoLlegar } from "@/lib/como-llegar";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { ctaEtiqueta } from "@/lib/catalogo-sub-comun";
import { espPublica } from "@/lib/catalogo-auto-comun";
import { loConfirma } from "@/lib/zona-texto";
import { fotoFondo } from "@tolatino/ui";

type N = "Icon" | "Button" | "Chip" | "OptionGroup" | "AddOnRow" | "DepositNote" | "ReservationCard";
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { Icon, Button, Chip, OptionGroup, AddOnRow, DepositNote } = UI as unknown as Record<N, ComponentType<any>>;
import { usd as dinero, enteroDe, leerEntero, malEscrito, tecleo } from "@/lib/dinero-comun";
const fondo = (u: string | null, w: number) => (u ? { backgroundImage: fotoFondo(u, w), backgroundSize: "cover", backgroundPosition: "center" } : {});
const stop = (e?: MouseEvent) => e?.stopPropagation();
const K = "font-mono text-[10px] font-bold tracking-[0.18em] text-ink/60";

export const SZ = (es: unknown): Record<string, string> => { const E2 = (a: string, b: string) => dosIdiomas(es, a, b); return { c: E2("Carro", "Car"), s: E2("SUV o pickup", "SUV or pickup"), v: E2("Van o 3 filas", "Van or 3 rows"), m: E2("Moto", "Motorcycle"), d: E2("Camión o diésel", "Truck or diesel"), r: E2("Casa rodante", "RV"), t: E2("Tráiler", "Trailer") }; };
export const TOPV = ["toyota", "honda", "nissan", "ford", "chevy", "hyundai", "kia", "jeep"];
export const MARCAS: [string, string][] = [["acura", "Acura"], ["alfa", "Alfa Romeo"], ["audi", "Audi"], ["bmw", "BMW"], ["buick", "Buick"], ["cadillac", "Cadillac"], ["chevy", "Chevrolet"], ["chrysler", "Chrysler"], ["dodge", "Dodge"], ["fiat", "Fiat"],
  ["ford", "Ford"], ["freightliner", "Freightliner"], ["genesis", "Genesis"], ["gmc", "GMC"], ["hino", "Hino"], ["honda", "Honda"], ["hyundai", "Hyundai"], ["infiniti", "Infiniti"], ["international", "International"], ["isuzu", "Isuzu"], ["jaguar", "Jaguar"], ["jeep", "Jeep"],
  ["kenworth", "Kenworth"], ["kia", "Kia"], ["landrover", "Land Rover"], ["lexus", "Lexus"], ["lincoln", "Lincoln"], ["mack", "Mack"], ["mazda", "Mazda"], ["mercedes", "Mercedes-Benz"], ["mini", "Mini"], ["mitsubishi", "Mitsubishi"], ["nissan", "Nissan"],
  ["peterbilt", "Peterbilt"], ["porsche", "Porsche"], ["ram", "Ram"], ["subaru", "Subaru"], ["tesla", "Tesla"], ["toyota", "Toyota"], ["vw", "Volkswagen"], ["volvo", "Volvo"], ["otra", "Otra marca"]];
export const mkName = (k: string, es: boolean) => (k === "otra" ? (es ? "Otra marca" : "Other make") : MARCAS.find((m) => m[0] === k)?.[1] ?? k);
/* Modelos con su tamaño y la medida de las gomas (diseño TLAutoBook.MODELS). */
export const MODELOS: Record<string, [string, string, string][]> = { toyota: [["Corolla", "c", "205/55R16"], ["Camry", "c", "215/55R17"], ["RAV4", "s", "225/65R17"], ["Highlander", "s", "245/60R18"], ["Tacoma", "s", "245/75R16"], ["Sienna", "v", "235/60R17"]],
  honda: [["Civic", "c", "215/55R16"], ["Accord", "c", "225/50R17"], ["CR-V", "s", "225/65R17"], ["Pilot", "s", "245/60R18"], ["Odyssey", "v", "235/60R18"]], nissan: [["Sentra", "c", "205/55R16"], ["Altima", "c", "215/60R16"], ["Rogue", "s", "225/65R17"], ["Pathfinder", "s", "235/65R18"], ["Frontier", "s", "265/70R16"]],
  ford: [["Focus", "c", "215/55R16"], ["Fusion", "c", "235/50R17"], ["Escape", "s", "235/55R17"], ["Explorer", "s", "255/65R18"], ["F-150", "s", "265/70R17"]], chevy: [["Malibu", "c", "225/55R17"], ["Equinox", "s", "225/65R17"], ["Traverse", "s", "255/65R18"], ["Silverado", "s", "265/70R17"], ["Express", "v", "245/75R16"]],
  jeep: [["Compass", "s", "215/65R17"], ["Cherokee", "s", "225/60R17"], ["Grand Cherokee", "s", "265/60R18"], ["Wrangler", "s", "245/75R17"]], hyundai: [["Elantra", "c", "205/55R16"], ["Sonata", "c", "215/55R17"], ["Tucson", "s", "225/60R17"], ["Santa Fe", "s", "235/60R18"]],
  kia: [["Forte", "c", "205/55R16"], ["K5", "c", "215/55R17"], ["Sportage", "s", "235/60R17"], ["Sorento", "s", "235/65R17"], ["Telluride", "s", "245/60R18"]], dodge: [["Charger", "c", "245/55R18"], ["Journey", "s", "225/65R17"], ["Durango", "s", "265/60R18"], ["Grand Caravan", "v", "225/65R17"]],
  ram: [["1500", "s", "275/65R18"], ["2500", "s", "275/70R18"], ["ProMaster", "v", "225/75R16"]] };
export const TIPO = (es: unknown): [string, string][] => { const E2 = (a: string, b: string) => dosIdiomas(es, a, b); return [["casa", E2("Casa", "House")], ["apto", E2("Apartamento", "Apartment")], ["duplex", E2("Dúplex o twin", "Duplex or twin")], ["movil", E2("Casa móvil", "Mobile home")]]; };
export const OWN = (es: unknown): [string, string][] => { const E2 = (a: string, b: string) => dosIdiomas(es, a, b); return [["dueno", E2("Soy dueño", "I own")], ["inq", E2("Soy inquilino", "I rent")], ["land", E2("Tengo propiedades de renta", "I have rental properties")]]; };
export const YR = (es: unknown): [string, string][] => { const E2 = (a: string, b: string) => dosIdiomas(es, a, b); return [["pre50", E2("Antes de 1950", "Before 1950")], ["50", E2("1950–1979", "1950–1979")], ["80", E2("1980–1999", "1980–1999")], ["00", E2("2000 o después", "2000 or later")]]; };
export const PETS = (es: unknown): [string, string][] => { const E2 = (a: string, b: string) => dosIdiomas(es, a, b); return [["no", E2("No", "No")], ["perro", E2("Perro", "Dog")], ["gato", E2("Gato", "Cat")], ["otra", E2("Otra", "Other")]]; };
export const HEAT = (es: unknown): [string, string][] => { const E2 = (a: string, b: string) => dosIdiomas(es, a, b); return [["caldera", E2("Caldera (agua o vapor)", "Boiler (water or steam)")], ["horno", E2("Horno de aire", "Furnace")], ["bomba", E2("Bomba de calor", "Heat pump")], ["zocalo", E2("Eléctrica de zócalo", "Electric baseboard")]]; };
export const WH = (es: unknown): [string, string][] => { const E2 = (a: string, b: string) => dosIdiomas(es, a, b); return [["gas", E2("Gas", "Gas")], ["elec", E2("Eléctrico", "Electric")], ["sintanque", E2("Sin tanque", "Tankless")], ["aceite", E2("Aceite", "Oil")]]; };
export const AGE = (es: unknown): [string, string][] => { const E2 = (a: string, b: string) => dosIdiomas(es, a, b); return [["5", E2("Menos de 5 años", "Under 5 years")], ["10", E2("5 a 10", "5 to 10")], ["20", E2("10 a 20", "10 to 20")], ["mas", E2("Más de 20", "Over 20")], ["ns", E2("No sé", "Not sure")]]; };
const lab = (L: [string, string][], k: string | null) => L.find((z) => z[0] === k)?.[1] ?? "";
export const vehName = (v: Vehiculo, es: boolean) => `${v.year} ${mkName(v.make, es)} ${v.model}`;
export const vehMeta = (v: Vehiculo, es: boolean) => `${SZ(es)[v.size] ?? ""}${v.mileage ? ` · ${v.mileage.toLocaleString("en-US")} mi` : ""}${v.tire ? `${es ? " · gomas " : " · tires "}${v.tire}` : ""}${v.placa ? `${es ? " · placa " : " · plate "}${v.placa}` : ""}${v.vin ? ` · VIN …${v.vin.slice(-6)}` : ""}`.toUpperCase();
export const casaMeta = (c: Casa, es: boolean) => [lab(TIPO(es), c.kind), c.beds != null ? `${c.beds}${es ? " cuartos" : " bedrooms"}` : "", c.baths ? `${c.baths}${es ? " baños" : " baths"}` : "", lab(OWN(es), c.tenure)].filter(Boolean).join(" · ").toUpperCase();

/* ¿Trabajan con tu vehículo o llegan a tu casa? (diseño compat; el servidor lo vuelve a revisar al enviar). */
export function compatVeh(op: OficiosPublico, v: Vehiculo | null, es: boolean) {
  if (!v) return null;
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), cls = v.size === "v" ? "s" : v.size;
  if (op.compat.veh && !op.compat.veh.includes(cls)) return { ok: false, t: E2(`Aquí no trabajan con ${(SZ(true)[v.size] ?? "").toLowerCase()}s`, `They do not work on ${(SZ(false)[v.size] ?? "").toLowerCase()}s here`) };
  if (v.make === "otra") return { ok: true, t: E2("Marca no listada: te confirman al aceptar la cita", "Unlisted make: confirmed when they accept") };
  if (op.compat.mk && !op.compat.mk.includes(v.make)) return { ok: false, t: E2(`Este taller no trabaja con ${mkName(v.make, true)}`, `This shop does not work on ${mkName(v.make, false)}`) };
  return { ok: true, t: E2(`Trabajan con tu ${v.model}`, `They work on your ${v.model}`) };
}
export function compatCasa(op: OficiosPublico, c: Casa | null, es: boolean) {
  if (!c) return null;
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), d = c.millas, z = op.tool.zone ?? 20;
  if (c.zona === "fuera") return { ok: false, warn: false, t: E2(`Tu casa queda a ${d ?? "—"} mi: llegan hasta ${z} mi`, `Your home is ${d ?? "—"} mi away: they go up to ${z} mi`) };
  if (c.tenure === "inq" && op.compat.tenure && !op.compat.tenure.includes("inq")) return { ok: false, warn: false, t: E2("Solo trabajan con dueños de casa", "They only work with homeowners") };
  // Falta la ubicación del negocio o la de la casa: no se promete que llega; lo confirma él, y por eso la visita sale como solicitud aunque confirme al instante (lib/visitas.ts).
  if (c.zona !== "dentro") { const t = loConfirma(op.negocio.nombre, c.zona); return { ok: true, warn: true, confirma: true, t: `${es ? t.es : t.en}${c.tenure === "inq" ? E2(". Necesitas el permiso de tu landlord", ". You need your landlord’s permission") : ""}` }; }
  if (c.tenure === "inq") return { ok: true, warn: true, t: E2(`Llega a tu casa${d != null ? ` (${d} mi)` : ""}. Necesitas el permiso de tu landlord`, `They reach you${d != null ? ` (${d} mi)` : ""}. You need your landlord’s permission`) };
  return { ok: true, warn: false, t: E2(`Llega a tu casa${d != null ? ` · ${d} mi` : ""}`, `They reach your home${d != null ? ` · ${d} mi` : ""}`) };
}
/* El depósito que verá el cliente (diseño depOf; el servidor decide el de verdad). */
/* La misma cuenta que retiene el servidor (depositoDe); con la casa elegida, también el tope de su estado. */
export const depositoVer = (op: OficiosPublico, s: OficioPub, precio: number, casa?: Casa | null) => depositoDe(op.pol, s, precio, casa?.topes ?? op.topes);
/* La casa elegida tiene un código postal de ningún estado y este servicio pide depósito: el mismo aviso que da el servidor, donde se elige la casa. */
export const zipMalo = (op: OficiosPublico, s: OficioPub, precio: number, casa: Casa | null, es: boolean) => (casa && casa.zona !== "fuera" && faltaZip(op.pol, s, precio, casa.topes) ? { ok: false, warn: false, t: es ? REVISA_ZIP.es : REVISA_ZIP.en } : null);

type Hoja = { svc: string; opts: Record<string, number>; adds: number[]; sz: number | null; wm: string | null };
/* La acción de un servicio según el botón de SU subcategoría (cta). null = la reserva de siempre: la grúa, «sin cita», el negocio que no toma citas, la emergencia y los planes mandan por encima,
   y sin perfil (Hogar, servicios propios) no hay cta. «pedir» y «llamar» llaman (sin teléfono del negocio, queda la reserva); «piezas» abre la tienda si la hay y, si no, llama; «cotizar» va al pre-estimado con
   fotos solo si el servicio lo admite (la misma regla del servidor, puedePre) y las cotizaciones no están en pausa. */
export type Accion = "reservar" | "cotizar" | "llamar" | "piezas";
export function accionDe(op: OficiosPublico, s: OficioPub, tienda = false): Accion | null {
  if (!op.can || s.k === "grua" || s.k === "emer" || s.k === "plan" || s.a?.walk || !s.cta) return null;
  if (s.cta === "cotizar") return op.cotOff || !puedePre(op.rubro, s.k) ? null : "cotizar";
  if (s.cta === "reservar") return "reservar";
  if (s.cta === "piezas" && tienda) return "piezas";
  return op.negocio.telefono ? (s.cta === "piezas" ? "piezas" : "llamar") : null;
}
/* 24 dic · Un servicio que va donde está el carro, de un negocio que todavía no puso su punto en el mapa: no se ofrece a domicilio; se llama o se va al negocio. */
export const sinDomicilio = (op: OficiosPublico, s: OficioPub) => op.sinPunto && s.a?.w === "dom";
/* Qué hace el botón principal de un servicio: la hoja y la fila de la lista leen ESTA misma función (así no dicen cosas distintas). */
export function modoDe(op: OficiosPublico, s: OficioPub, tienda: boolean, pre = false) {
  const auto = op.rubro === "auto", a = s.a ?? {}, suya = accionDe(op, s, tienda);
  if (sinDomicilio(op, s)) return { acc: null, tiendaGo: false, cotizarSolo: false, emer: false, desp: false, plan: false, llamar: true, pm: false, pmGo: false, nodom: true };
  // 23 dic · Con la cotización o el pre-estimado de este servicio en la mano, ya no se cotiza ni se llama: se reserva con él, sea cual sea el botón de su subcategoría.
  const acc = pre && suya !== "reservar" ? null : suya;
  const tiendaGo = acc === "piezas" && tienda, cotizarSolo = acc === "cotizar";
  // H-1b · La emergencia solo se pide aquí si el despacho puede elegir a ESTE negocio (s.desp, del servidor); si no, se llama.
  const emer = s.k === "emer" && s.desp === true, plan = s.k === "plan" && (!a.fr || a.fr === "mes") && !auto;
  // Auto C1 · Una grúa que el despacho de urgencias puede elegir (s.desp: lo calcula el servidor con la misma condición del motor) se pide ahora en
  // /emergencia?r=auto; el servidor decide quién llega (Pro, zona, 24/7).
  const desp = auto && s.k === "grua" && op.can && s.desp === true;
  // C-2b · Un servicio por llanta con «precio según la medida» (a.pm) no se reserva: se pregunta el precio (la página de pieza). Con un pre-estimado o
  // presupuesto de ese servicio (?pre=) sí se reserva. Sin Preguntar precio disponible (cotizaciones o piezas apagadas), se llama.
  const pm = auto && admiteLlanta(a) && !pre && !a.walk && op.can, pmGo = pm && !op.cotOff && !op.solOff.pz;
  // S-107 (AUT-84) · Con las cotizaciones en pausa, lo que «Se cotiza» se llama (con una cotización ya contestada sí se reserva): el servidor dice lo mismo.
  const llamar = (cotEnPausa(s.k, op.cotOff, pre) && !a.walk) || (s.k === "grua" && !desp) || (s.k === "emer" && !emer) || (s.k === "plan" && !plan) || !op.can || acc === "llamar" || (acc === "piezas" && !tiendaGo) || (pm && !pmGo)
    // 22 dic · Lo que se reserva con día y hora necesita a alguien del equipo que reciba visitas (op.atiende): sin nadie, se llama (antes la reserva moría en un paso sin días).
    || (!op.atiende && !a.walk && !desp && !emer && !plan && !pm && !tiendaGo && !cotizarSolo);
  return { acc, tiendaGo, cotizarSolo, emer, desp, plan, llamar, pm, pmGo, nodom: false };
}
/* La etiqueta de ese botón cuando no depende de lo que la persona vaya eligiendo (null = reserva normal). `corto` quita el precio del plan (la fila ya lo muestra). */
export function etiquetaBase(op: OficiosPublico, s: OficioPub, es: boolean, tienda: boolean, corto = false, pre = false): string | null {
  const E2 = (x: string, y: string) => dosIdiomas(es, x, y), m = modoDe(op, s, tienda, pre);
  if (m.nodom && !op.negocio.telefono && op.negocio.direccion) return E2("Cómo llegar", "Directions");
  if (m.emer) return corto ? E2("Pedir ahora", "Request now") : E2("Pedir ayuda ahora", "Get help now");
  if (m.desp) return E2("Pedir ahora", "Request now");
  if (m.plan && !m.llamar) return corto ? E2("Empezar el plan", "Start the plan") : `${E2("Empezar el plan · ", "Start the plan · ")}${dinero(s.cents)}${E2("/mes", "/mo")}`;
  if (m.pmGo) return E2("Preguntar precio", "Ask for the price");
  if (m.tiendaGo) return ctaEtiqueta("piezas", !es);
  if (m.cotizarSolo) return ctaEtiqueta("cotizar", !es);
  if (m.llamar) return m.acc === "llamar" || m.acc === "piezas" ? ctaEtiqueta("llamar", !es) : E2("Llamar al negocio", "Call the business");
  if (s.a?.walk) return E2("Cómo llegar", "Directions");
  return null;
}
/* Datos de la especialidad que se cuentan como nota (marcas y tipos de vehículo ya alimentan «Trabaja con tu vehículo»). */
const ESP_NOTA = ["espera_sala", "transporte_cortesia", "pago_plazos", "vende_piezas", "instala"];
export function useOficio(op: OficiosPublico | null, es: boolean, sesion: boolean, tienda?: () => void, gomas = false, tope = 4) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const router = useRouter();
  const [hoja, setHoja] = useState<Hoja | null>(null);
  const [vehs, setVehs] = useState<Vehiculo[]>(op?.vehiculos ?? []);
  const [casas, setCasas] = useState<Casa[]>(op?.casas ?? []);
  const [sheet, setSheet] = useState<null | "veh" | "casa">(null);
  // 4e: «Reservar con este pre-estimado» abre la hoja del servicio (?of=servicio&pre=P-…) y el Booking lleva el pre-estimado.
  const [pre, setPre] = useState<{ num: string; svc: string; de?: DeCot | null } | null>(null); // vale para ese servicio, no para los demás de la ficha
  useEffect(() => {
    const q = new URLSearchParams(window.location.search), of = q.get("of"), p = q.get("pre");
    if (p && of && /^[PQ]-\d{1,10}$/.test(p)) { setPre({ num: p, svc: of }); void visitaDelPresupuesto(op?.negocio.id ?? "", of, p).then((de) => setPre((x) => (x?.num === p ? { ...x, de } : x))).catch(() => undefined); }
    if (of && /^\d{1,18}$/.test(of) && op?.servicios.some((s) => s.id === of)) setHoja({ svc: of, opts: {}, adds: [], sz: null, wm: null });
  }, [op]);
  if (!op) return null;
  const auto = op.rubro === "auto", nm = (b: { es: string; en: string }) => (es ? b.es : b.en || b.es);
  const veh = vehs.find((v) => v.def) ?? vehs[0] ?? null, casa = casas.find((c) => c.def) ?? casas[0] ?? null;
  const cp = auto ? compatVeh(op, veh, es) : compatCasa(op, casa, es);
  const abrir = (svc: string, e?: MouseEvent) => { stop(e); setHoja({ svc, opts: {}, adds: [], sz: null, wm: null }); };
  // HGR-40 · A $0 con depósito, la fila también lo dice: la segunda mitad de la misma frase (visitaCero), con el depósito que se cobra (depositoVer).
  const depCero = (s: OficioPub) => { const siNo = siNoDe(s, s.cents), dep = s.cents || s.k === "cotiza" || s.a?.sz ? 0 : depositoVer(op, s, 0, auto ? null : casa), z = visitaCero({ gratis: s.gratis, dep, siNo }, es); return z.largo === z.corto ? "" : z.largo.slice(z.corto.length + 3); };
  const item = (s: OficioPub) => ({ id: s.id, name: nm(s.name), foto: s.foto, meta: sinDomicilio(op, s) ? E2("TODAVÍA NO ATIENDE A DOMICILIO", "NO HOME SERVICE YET") : [detalleL(op.rubro, s, es), depCero(s)].filter(Boolean).join(" · ").toUpperCase(), price: precioLista(s, es), k: s.k, walk: !!s.a?.walk, lbl: auto || s.k === "emer" ? etiquetaBase(op, s, es, !!tienda, true, pre?.svc === s.id) : null, emer: modoDe(op, s, !!tienda, pre?.svc === s.id).emer, desp: modoDe(op, s, !!tienda, pre?.svc === s.id).desp, llama: (!op.atiende || (sinDomicilio(op, s) && !!op.negocio.telefono)) && modoDe(op, s, !!tienda, pre?.svc === s.id).llamar, pm: modoDe(op, s, !!tienda, pre?.svc === s.id).pm });
  const seccionesDe = (L: OficioPub[]) => [...op.secciones.map((sc) => ({ title: nm(sc.name).toUpperCase(), items: L.filter((s) => s.sec === sc.id).map(item) })),
    { title: E2("OTROS", "OTHER"), items: L.filter((s) => !op.secciones.some((sc) => sc.id === s.sec)).map(item) }].filter((x) => x.items.length);
  // Con servicios en 2 o más especialidades, primero por especialidad (en el orden del negocio) y dentro las secciones de siempre; sin especialidad, al final. Con 0 o 1, la lista de hoy.
  const grupos = op.espec.map((e) => ({ e, L: op.servicios.filter((s) => s.sub === e.id) })).filter((g) => g.L.length);
  // Un solo nivel de títulos: la especialidad pone el título (el mismo estilo del título de sección) y dentro van sus servicios en el orden de las secciones del negocio, sin subtítulos.
  let secs: { title: string; items: ReturnType<typeof item>[] }[] = seccionesDe(op.servicios);
  if (grupos.length >= 2) {
    secs = [...grupos.map((g) => ({ title: nm(g.e.name).toUpperCase(), items: seccionesDe(g.L).flatMap((x) => x.items) })),
      ...seccionesDe(op.servicios.filter((s) => !grupos.some((g) => g.e.id === s.sub)))];
  }
  const notes: [string, string][] = [];
  notes.push(auto ? ["shield", E2("Nada se hace ni se cobra sin tu OK. Si hace falta un estimado, te llega antes de tocar el carro.", "Nothing is done or charged without your OK. If an estimate is needed, you get it before they touch the car.")]
    : ["shield", E2("Precio completo antes de empezar. Si algo cambia, te pregunta primero.", "Full price before starting. If something changes, they ask you first.")]);
  for (const k of ESP_NOTA) if (op.esp[k] === true) notes.push(["check", espPublica(k, !es)]);
  for (const x of op.etq ?? []) notes.push(["check", nm(x)]); // ASE, inspector de PA, seguros: el rótulo vigente del Super Admin
  const reserva = op.can && op.atiende; // se puede reservar en línea: el negocio toma citas y hay quien las reciba
  if (!reserva) notes.push(["clock", op.off === "tope" ? E2("Llama para pedir tu cita o pasa por el negocio.", "Call to book or stop by.") : E2("Por ahora no toma citas en línea: llama al negocio.", "Not taking online bookings right now: call the business.")]);
  // «Desde $N»: la misma regla que la tarjeta de la categoría (lib/oficios-texto.ts desdeDe).
  const precios = op.servicios.map(desdeDe).filter((n): n is number => n != null);
  const desde = precios.length ? Math.min(...precios) : 0;
  const dep = op.pol.dep;
  const riel = auto ? [
    { k: E2("GARANTÍA", "WARRANTY"), v: op.tool.warrM ? E2(`${op.tool.warrM} meses`, `${op.tool.warrM} months`) : "—" },
    { k: E2("MISMO DÍA", "SAME DAY"), v: op.tool.cut ? E2(`Antes de las ${op.tool.cut % 12 || 12} ${op.tool.cut < 12 ? "AM" : "PM"}`, `By ${op.tool.cut % 12 || 12} ${op.tool.cut < 12 ? "AM" : "PM"}`) : "—" },
    { k: E2("DEPÓSITO", "DEPOSIT"), v: dep ? dinero(dep) : E2("No pide", "None") },
  ] : [
    { k: E2("LLEGA HASTA", "TRAVELS"), v: op.tool.zone ? `${op.tool.zone} mi` : "—" },
    { k: E2("EMERGENCIAS", "EMERGENCIES"), v: op.tool.h24 ? "24/7" : E2("No", "No") },
    { k: E2("DEPÓSITO", "DEPOSIT"), v: dep ? dinero(dep) : E2("No pide", "None") },
  ];
  const nota = !reserva ? notes.find((n) => n[0] === "clock")?.[1] ?? "" : op.pol.auto && !(cp && "confirma" in cp) ? E2("Confirma al instante: si ves la hora libre, es tuya.", "Confirms instantly: if the time is open, it is yours.")
    : E2("Es una solicitud: el negocio la confirma. Antes de enviar ves hasta cuándo contesta.", "This is a request: the business confirms it. Before sending you see when they reply by.");
  return {
    op, es, E2, auto, nm, reserva, secs, notes, top: op.servicios.slice(0, tope).map(item), total: op.servicios.length, desde, riel, nota, abrir, hoja, setHoja, cerrar: () => setHoja(null),
    veh, casa, vehs, casas, setVehs, setCasas, cp, sheet, setSheet: (x: null | "veh" | "casa") => { if (x && !sesion) { router.push(`/entrar?volver=${encodeURIComponent(location.pathname + location.search)}`); return; } setSheet(x); },
    llamar: () => { if (op.negocio.telefono) location.href = `tel:${op.negocio.telefono}`; }, pre, tienda, gomas: gomas && !!tienda, accion: (s: OficioPub) => accionDe(op, s, !!tienda),
  };
}
export type Of = NonNullable<ReturnType<typeof useOficio>>;

function Fila({ v, it, tarjeta }: { v: Of; it: Of["top"][number]; tarjeta?: boolean }) {
  const cta = it.emer && it.lbl ? it.lbl : !v.op.can || it.llama || (it.k === "grua" && !it.desp) || it.k === "emer" ? v.E2("Llamar", "Call") : it.walk ? v.E2("Ver", "See") : it.lbl ?? v.E2("Reservar", "Book");
  return (
    <div className={tarjeta ? "flex items-center gap-[13px] rounded-[18px] border border-ink/[.08] bg-white p-3.5" : "flex items-center gap-[13px] border-b border-ink/[.07] py-3.5"}>
      <button type="button" onClick={(e) => v.abrir(it.id, e)} className="flex min-w-0 flex-1 cursor-pointer items-center gap-[13px] text-left">
        <span className="h-14 w-14 flex-none rounded-[15px] bg-photo-bg" style={fondo(it.foto, 56)} />
        <div className="min-w-0 flex-1">
          <div className="text-[14.5px] font-bold leading-[1.3]">{it.name}</div>
          <div className="mt-1 font-mono text-[10px] font-semibold leading-[1.4] tracking-[0.04em] text-ink/60">{it.meta}</div>
          <div className="mt-1.5 font-display text-[16px] font-extrabold leading-none tracking-[-0.02em]">{it.pm ? v.E2("Pregunta el precio", "Ask for the price") : it.price}</div>
          {it.pm && <div data-pm className="mt-1.5 text-[11.5px] font-semibold leading-[1.3] text-ink/60">{v.E2("El precio depende de la medida", "The price depends on the tire size")}</div>}
        </div>
      </button>
      <Button variant="soft" size="md" onClick={(e: MouseEvent) => v.abrir(it.id, e)}>{cta}</Button>
    </div>
  );
}

/* El bloque Tu vehículo / Tu casa (diseño V.ax.veh), en la pestaña y en la hoja. */
function Bloque({ v, sz }: { v: Of; sz?: boolean }) {
  const { E2, es } = v, auto = v.auto;
  const t = auto ? (v.veh ? vehName(v.veh, es) : sz ? E2("Agrégalo y te damos el precio exacto", "Add it for the exact price") : E2("Agrégalo: va con tu cita y tu estimado", "Add it: it goes with your booking and estimate"))
    : v.casa ? v.casa.dir : E2("Agrégala: te decimos si llegan hasta ahí", "Add it: we tell you if they reach you");
  const s = auto ? (v.veh ? vehMeta(v.veh, es) : "") : v.casa ? casaMeta(v.casa, es) : "";
  return (
    <button type="button" onClick={() => v.setSheet(auto ? "veh" : "casa")} className="flex w-full items-center gap-3 rounded-[15px] bg-paper px-3.5 py-[13px] text-left">
      <span className="grid h-[42px] w-[42px] flex-none place-items-center rounded-[13px] bg-ink"><Icon name={auto ? "car" : "home"} size={20} color="var(--tl-white)" /></span>
      <span className="min-w-0 flex-1">
        <span className="block font-mono text-[9px] font-bold tracking-[0.14em] text-ink/60">{auto ? (v.veh ? E2("TU VEHÍCULO", "YOUR VEHICLE") : E2("¿QUÉ CARRO ES?", "WHICH CAR?")) : v.casa ? E2("VA A TU CASA", "COMING TO YOUR HOME") : E2("¿DÓNDE ES?", "WHERE IS IT?")}</span>
        <span className="mt-1 block text-[14.5px] font-bold leading-[1.3]">{t}</span>
        {s && <span className="mt-[3px] block font-mono text-[9.5px] font-semibold leading-[1.4] tracking-[0.04em] text-ink/60">{s}</span>}
        {v.cp && <span className="mt-1.5 flex items-center gap-[5px] text-[11.5px] font-bold" style={{ color: v.cp.ok ? ("warn" in v.cp && v.cp.warn ? "var(--tl-pro-ink)" : "var(--tl-open-text)") : "var(--tl-danger)" }}>
          <Icon name={v.cp.ok && !("warn" in v.cp && v.cp.warn) ? "check" : "warning"} size={13} color="currentColor" />{v.cp.t}</span>}
      </span>
      <span className="flex-none text-[12.5px] font-bold text-action">{(auto ? v.veh : v.casa) ? E2("Cambiar", "Change") : E2("Agregar", "Add")}</span>
    </button>
  );
}

export function OfTab({ v, desk }: { v: Of; desk: boolean }) {
  return (
    <div data-screen-label={desk ? "Ficha · servicios · desktop" : "Ficha · servicios"} className={desk ? "flex max-w-[760px] flex-col gap-4 pt-6" : "flex flex-col gap-4 px-5 pt-[18px]"}>
      <Bloque v={v} />
      {v.notes.map(([ic, t]) => (
        <div key={t} className="flex items-start gap-[11px] rounded-2xl bg-action/[.07] px-3.5 py-[13px]">
          <span className="grid flex-none pt-px"><Icon name={ic} size={17} color="var(--tl-action)" /></span>
          <span className="flex-1 text-pretty text-[12.5px] font-medium leading-[1.55] text-ink/75">{t}</span>
        </div>
      ))}
      <div className="flex flex-col gap-[22px]">
        {v.secs.map((sc, i) => (
          <div key={`${i}|${sc.title}`}>
            <div className="font-mono text-[11px] font-extrabold tracking-[0.14em] text-ink/60">{sc.title}</div>
            <div className={desk ? "mt-3 grid grid-cols-[repeat(auto-fill,minmax(320px,1fr))] gap-2.5" : "mt-1"}>{sc.items.map((it) => <Fila key={it.id} v={v} it={it} tarjeta={desk} />)}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

/* La cuenta de la hoja del servicio (total, lo que vale con cotización, depósito y lo que se lee): UNA sola para la hoja de hoy y la del estilo Limpio (limpio/ServOficios.tsx). */
export function cuentaHoja(v: Of, q: Hoja, s: ReturnType<typeof conVisitaCot<OficioPub>>, s0: OficioPub, szIdx: number | null) {
  const { op, E2, es, auto } = v, a = s.a ?? {};
  const extras = a.x ?? [];
  const base = a.sz ? a.sz[szIdx ?? 0]! : s.cents, F = conLoQueFalta(s.opts, q.opts); // lo que falta por elegir cuenta con lo más barato, como en la lista
  let dur = s.dur ?? 0;
  const cambios: number[] = [];
  s.opts.forEach((g, gi) => { const o = g.o[F.opts[String(gi)] ?? -1]; if (o) { cambios.push(o.p); if (q.opts[String(gi)] != null) dur += o.m; } });
  // La misma regla que el servidor (lib/total-servicio.ts): un total que las opciones dejan en $0 o menos no vale; nunca se dice «Gratis».
  const conOp = totalSinRecorte(base, cambios), sinTotal = conOp === null;
  let total = conOp ?? 0;
  // H-1a · Por medida o por hora, aquí se dice desde cuánto (el mínimo del servicio): cuánto mide o cuántas horas se elige al reservar.
  const libre = puedeNoSaber(unidadDe(s));
  if (libre) total = Math.max(total * minimoUnidad(s), cobroMinimo(s));
  q.adds.forEach((i) => { const x = extras[i]; if (x) { total += x.p; dur += x.m; } });
  const precioOk = !a.sz || szIdx != null;
  // S-107 · Con su cotización, lo que vale es lo cotizado y los extras (valeCita, la misma cuenta del Booking y del servidor).
  const vale = valeCita(s, total, q.adds.reduce((m, i) => m + (extras[i]?.p ?? 0), 0), v.pre?.svc === s0.id ? v.pre.de?.cot : null, cambios), sDep = paraDeposito(s, vale);
  total = vale.total;
  // HGR-60 · Con una cotización la casa es la que se cotizó, no la principal: aquí no se ofrece otra ni se juzga la principal (la enseña y la revisa el paso siguiente).
  const casaCot = !auto && v.pre?.svc === s0.id, casaU = casaCot ? v.casas.find((x) => x.id === v.pre?.de?.casa) ?? null : v.casa;
  const dep = depositoVer(op, sDep, total, auto ? null : casaU), zipM = auto || casaCot ? null : zipMalo(op, sDep, total, casaU, es);
  // HGR-40 · Una visita a $0: «Gratis» solo si el negocio la marcó (s0: conVisitaCot da por gratis toda visita cotizada en $0); si no, sin cargo y con su depósito.
  const cero = visitaCero({ gratis: s0.gratis, dep, siNo: siNoDe(s, total) }, es);
  const totalL = sinTotal ? E2("No disponible", "Not available") : vale.cot ? precioCitaL(total, { desde: vale.abierto, hasta: vale.hasta }, es) : s.k === "cotiza" ? E2("Se cotiza", "Quoted") : precioOk ? `${((["desde", "pres"].includes(s.k) && s.visita == null) || libre || F.desde) && total > 0 ? E2("Desde ", "From ") : ""}${s.k === "plan" ? precioL({ ...s, cents: total }, es) : total ? dinero(total) : cero.corto}` : `${E2("Desde ", "From ")}${dinero(total)}`;
  return { extras, dur, total, sinTotal, casaCot, dep, zipM, cero, totalL };
}

/* La hoja del servicio (Servicio · opciones). */
export function OfHoja({ v }: { v: Of }) {
  const router = useRouter();
  const { op, E2, es, hoja: q, auto } = v;
  if (!q) return null;
  const s0 = op.servicios.find((x) => x.id === q.svc);
  if (!s0) return null;
  const s = conVisitaCot(s0, v.pre?.svc === s0.id ? v.pre.de?.visita : null); // H-2 · con su presupuesto, la visita a lo que se comparó
  const up = (o: Partial<Hoja>) => v.setHoja({ ...q, ...o });
  const a = s.a ?? {};
  // El tamaño del carro (lavado): del vehículo si lo hay; si no, se elige.
  // Con el perfil del servicio: el vehículo es obligatorio (como siempre), opcional (se puede seguir sin él) o no se pide (ni bloquea ni se muestra, y el precio por tamaño no lo toma de él).
  const vehM = auto ? s.ask?.veh ?? "req" : "req", vehU = auto && vehM === "no" ? null : v.veh, cpU = auto && vehM === "no" ? null : v.cp;
  const szIdx = a.sz ? (vehU ? (vehU.size === "c" ? 0 : vehU.size === "v" ? 2 : 1) : q.sz) : null;
  const groups: { title: string; meta: string; done: boolean; opts: { label: string; price: string; selected: boolean }[]; onToggle: (k: number) => void }[] = [];
  if (a.sz && !vehU) groups.push({ title: E2("Tamaño de tu carro", "Your car size"), meta: E2("ELIGE 1 · CAMBIA EL PRECIO", "CHOOSE 1 · CHANGES THE PRICE"), done: q.sz != null,
    opts: (["c", "s", "v"] as const).map((k, i) => ({ label: SZ(es)[k]!, price: dinero(a.sz![i]!), selected: q.sz === i })), onToggle: (i) => up({ sz: i }) });
  s.opts.forEach((g, gi) => { const sel = q.opts[String(gi)]; groups.push({ title: v.nm(g.t), meta: E2("ELIGE 1", "CHOOSE 1"), done: sel != null,
    opts: g.o.map((o, k) => ({ label: `${v.nm(o.n)}${o.m ? ` · ${o.m > 0 ? "+" : "−"}${Math.abs(o.m)} min` : ""}`, price: precioOpcionL(s, o.p, es), selected: sel === k })), onToggle: (k) => up({ opts: { ...q.opts, [String(gi)]: k } }) }); });
  if (auto && a.w === "ambos") groups.push({ title: E2("¿Esperas o lo dejas?", "Wait or drop off?"), meta: (a.days ? E2(`TE LO DEVUELVEN EN ${a.days[0]}–${a.days[1]} DÍAS`, `BACK IN ${a.days[0]}–${a.days[1]} DAYS`) : op.tool.cut ? E2(`HOY, SI LO DEJAS ANTES DE LAS ${op.tool.cut % 12 || 12} ${op.tool.cut < 12 ? "AM" : "PM"}`, `TODAY, IF DROPPED OFF BY ${op.tool.cut % 12 || 12} ${op.tool.cut < 12 ? "AM" : "PM"}`) : E2("CUÁNDO TE LO DEVUELVEN", "WHEN YOU GET IT BACK")),
    done: q.wm != null, opts: [...((s.dur ?? 0) <= 120 ? [{ k: "espera", label: E2("Espero en el taller", "I wait at the shop") }] : []), { k: "deja", label: E2("Lo dejo y me avisan", "I drop it off and they text me") }].map((o) => ({ label: o.label, price: "", selected: q.wm === o.k })),
    onToggle: (i) => up({ wm: ((s.dur ?? 0) <= 120 ? ["espera", "deja"] : ["deja"])[i] ?? null }) });
  const { extras, dur, total, sinTotal, casaCot, dep, zipM, cero, totalL } = cuentaHoja(v, q, s, s0, szIdx);
  const pend = groups.find((g) => !g.done), bad = !casaCot && ((!!cpU && !cpU.ok) || !!zipM), sinDato = auto ? vehM === "req" && !v.veh : !casaCot && !v.casa;
  // Lo que no tiene Booking en este bloque: la grúa y «solo sin cita» se llaman o se visitan; emergencia, presupuesto a
  // varios y planes llegan con sus bloques (4e y 4f): por ahora se llama al negocio.
  // 4e: la emergencia se pide a los Pro 24/7 que llegan a tu casa (/emergencia); la grúa y los planes, todavía llamando.
  const conPre = v.pre?.svc === s.id, marcas = marcasDichas(s.marcas, es);
  const { acc, tiendaGo, cotizarSolo, emer, desp, plan, llamar, pm, pmGo, nodom } = modoDe(op, s, !!v.tienda, conPre);
  const cta = etiquetaBase(op, s, es, !!v.tienda, false, conPre) ?? (sinDato ? (auto ? E2("Agrega tu vehículo", "Add your vehicle") : E2("Agrega tu casa", "Add your home"))
    : bad ? E2("No se puede con este", "Not possible with this one") : pend ? `${E2("Elige: ", "Choose: ")}${pend.title.toLowerCase()}` : sinTotal ? E2("Elige otra opción", "Choose another option") : acc === "reservar" ? ctaEtiqueta("reservar", !es) : auto ? E2("Elegir día y hora", "Choose day and time") : E2("Elegir franja", "Choose a time window"));
  const go = () => {
    if (desp) return router.push(`/emergencia?r=auto&b=${op.negocio.id}${a.sym?.find((k) => k.startsWith("u:")) ? `&ek=${encodeURIComponent(a.sym.find((k) => k.startsWith("u:"))!)}` : ""}`);
    if (emer) return router.push(`/emergencia?b=${op.negocio.id}${a.sym?.[0] ? `&ek=${encodeURIComponent(a.sym[0])}` : ""}`);
    if (plan && !llamar) return router.push(`/n/${op.negocio.id}/plan?s=${s.id}`);
    if (pmGo) return router.push(`/n/${op.negocio.id}/pieza?s=${s.id}`);
    if (tiendaGo) { v.cerrar(); return v.tienda?.(); }
    if (cotizarSolo) return router.push(`/n/${op.negocio.id}/preestimado?s=${s.id}`);
    if (nodom && !op.negocio.telefono) return op.negocio.direccion ? void abrirComoLlegar({ dir: op.negocio.direccion }) : undefined;
    if (llamar) return v.llamar();
    if (a.walk) return void abrirComoLlegar({ dir: op.negocio.direccion ?? op.negocio.nombre });
    if (sinDato) return v.setSheet(auto ? "veh" : "casa");
    if (bad || pend || sinTotal) return;
    const p = new URLSearchParams({ s: s.id });
    const o = Object.entries(q.opts).map(([g, k]) => `${g}-${k}`).join(","); if (o) p.set("o", o);
    if (q.adds.length) p.set("a", q.adds.join(","));
    if (q.wm) p.set("w", q.wm);
    if (a.sz && !vehU && q.sz != null) p.set("z", String(q.sz));
    if (v.pre && conPre) p.set("pre", v.pre.num);
    router.push(`/n/${op.negocio.id}/visita?${p.toString()}`);
  };
  const lbl = { req: E2("OBLIGATORIO", "REQUIRED"), ready: E2("LISTO", "DONE") };
  const depT = dep && !total && !siNoDe(s, total) && cero.largo !== cero.corto ? `${cero.largo}. ${E2(`Se retiene al enviar y se cobra cuando confirman. Si ${op.negocio.nombre} no confirma, se libera completo.`, `Held when you send and charged once confirmed. If ${op.negocio.nombre} does not confirm, it is fully released.`)}` : dep ? E2(`Depósito de ${dinero(dep)}: se retiene al enviar, se cobra cuando confirman y se descuenta del total. Si ${op.negocio.nombre} no confirma, se libera completo.`, `${dinero(dep)} deposit: held when you send, charged once confirmed and taken off the total. If ${op.negocio.nombre} does not confirm, it is fully released.`) : "";
  const cuerpo = (
    <>
      <div className="relative h-[200px] flex-none bg-photo-bg" style={fondo(s.foto ?? op.negocio.foto, 540)}>
        <div className="absolute left-1/2 top-2.5 -ml-[19px] h-1 w-[38px] rounded-[9px] bg-white/85 lg:hidden" />
        <button type="button" aria-label={E2("Cerrar", "Close")} onClick={v.cerrar} className="absolute right-3.5 top-3.5 grid h-9 w-9 place-items-center rounded-xl bg-white/[.94]"><Icon name="close" size={15} strokeWidth={2.4} /></button>
      </div>
      <div className="px-5 pb-6 pt-[18px]">
        <div className="font-display text-[22px] font-extrabold leading-[1.15] tracking-[-0.035em]">{v.nm(s.name)}</div>
        <div className="mt-[9px] flex flex-wrap items-center gap-2.5"><span className="font-display text-[17px] font-extrabold leading-none tracking-[-0.02em]">{pm ? E2("Pregunta el precio", "Ask for the price") : totalL}</span>{pm ? <span data-por-llanta className="font-mono text-[10px] font-semibold tracking-[0.06em] text-ink/60">{E2("POR LLANTA", "PER TIRE")}</span> : null}<span className="font-mono text-[10px] font-semibold tracking-[0.06em] text-ink/60">{detalleL(op.rubro, { ...s, dur: dur || s.dur }, es).toUpperCase()}</span></div>
        {v.nm(s.desc) && <p className="mt-2.5 text-pretty text-[13px] leading-[1.6] text-ink/65">{v.nm(s.desc)}</p>}
        {marcas.length > 0 && <div data-pieza="marcas" className="mt-3"><div className={K}>{E2("SOBRE ESTE TRABAJO", "ABOUT THIS JOB")}</div>
          <div className="mt-2 flex flex-wrap gap-1.5">{marcas.map((m) => <span key={m} className="rounded-[9px] bg-ink/[.05] px-2.5 py-1.5 text-[11.5px] font-semibold leading-[1.35] text-ink/70">{m}</span>)}</div></div>}
        {(a.inc?.length || a.no?.length) ? (
          <div className="mt-3 flex flex-col gap-1.5">
            {(a.inc ?? []).map((z) => <div key={z.es} className="flex items-start gap-2 text-[12.5px] font-medium leading-[1.45] text-ink/75"><span className="grid flex-none pt-0.5"><Icon name="check" size={13} color="var(--tl-open)" strokeWidth={2.2} /></span>{v.nm(z)}</div>)}
            {(a.no ?? []).map((z) => <div key={z.es} className="flex items-start gap-2 text-[12.5px] font-medium leading-[1.45] text-ink/60"><span className="grid flex-none pt-0.5"><Icon name="info" size={13} color="rgba(11,14,18,.6)" /></span>{v.nm(z)}</div>)}
          </div>) : null}
        {nodom && (
          <div data-pieza="sin-domicilio" className="mt-5 rounded-2xl bg-paper p-3.5">
            <div className="flex items-start gap-[11px]">
              <span className="grid h-9 w-9 flex-none place-items-center rounded-[11px] bg-action/[.12]"><Icon name="info" size={18} color="var(--tl-action)" /></span>
              <div className="min-w-0 flex-1"><div className="text-[14px] font-extrabold leading-[1.3]">{E2(`${op.negocio.nombre} todavía no puede atender a domicilio`, `${op.negocio.nombre} can’t do home service yet`)}</div>
                <div className="mt-[3px] text-pretty text-[12px] font-medium leading-[1.5] text-ink/65">{op.negocio.direccion ? (op.negocio.telefono ? E2("Llama para preguntar o ve al negocio.", "Call to ask or go to the business.") : E2("Puedes ir al negocio.", "You can go to the business.")) : op.negocio.telefono ? E2("Llama para preguntar.", "Call to ask.") : E2("Vuelve a mirar más adelante.", "Check back later.")}</div></div>
            </div>
            {op.negocio.direccion && op.negocio.telefono && <div className="mt-3 flex"><Button variant="secondary" size="md" icon="pin" block onClick={() => void abrirComoLlegar({ dir: op.negocio.direccion! })}>{E2("Cómo llegar", "Directions")}</Button></div>}
          </div>
        )}
        {/* AUT-16 · con una cotización el carro ya es el cotizado, y se ve en el paso siguiente: aquí no se ofrece otro */}
        {!llamar && !desp && !pm && !a.walk && !conPre && !(auto && vehM === "no") && <div className="mt-5"><Bloque v={zipM ? { ...v, cp: zipM } : v} sz={!!a.sz} /></div>}
        {pm && (
          <div data-screen-label="Servicio · el precio depende de la medida" className="mt-5 rounded-2xl bg-paper p-3.5">
            <div className="flex items-start gap-[11px]">
              <span className="grid h-9 w-9 flex-none place-items-center rounded-[11px] bg-action/[.12]"><Icon name="info" size={18} color="var(--tl-action)" /></span>
              <div className="min-w-0 flex-1"><div data-pm className="text-[14px] font-extrabold leading-[1.3]">{E2("El precio depende de la medida", "The price depends on the tire size")}</div>
                <div className="mt-[3px] text-pretty text-[12px] font-medium leading-[1.5] text-ink/65">{E2("Dinos la medida y cuántas llantas. El negocio te responde el precio por llanta ya instalada.", "Tell us the size and how many tires. The business replies with the price per installed tire.")}</div></div>
            </div>
            {v.gomas && v.tienda && <div className="mt-3 flex"><Button variant="secondary" size="md" block onClick={() => { v.cerrar(); v.tienda?.(); }}>{E2("Ver las de tu medida", "See the ones in your size")}</Button></div>}
          </div>
        )}
        {groups.map((g, gi) => <div key={gi} className="mt-5 grid"><OptionGroup title={g.title} meta={g.meta} required done={g.done} reqLabel={lbl.req} doneLabel={lbl.ready} options={g.opts} onToggle={g.onToggle} /></div>)}
        {extras.length > 0 && !llamar && !desp && (
          <div className="mt-5 border-t border-ink/[.08] pt-[18px]">
            <div className="text-[15px] font-bold">Extras</div>
            <div className="mt-1 font-mono text-[10px] font-semibold tracking-[0.06em] text-ink/60">{E2("OPCIONAL", "OPTIONAL")}</div>
            <div className="mt-[11px] flex flex-col gap-2">{extras.map((x, i) => <div key={i} className="grid"><AddOnRow label={`${v.nm(x.n)}${x.m ? ` · +${x.m} min` : ""}`} price={`+${dinero(x.p)}`} checked={q.adds.includes(i)} onToggle={() => up({ adds: q.adds.includes(i) ? q.adds.filter((z) => z !== i) : [...q.adds, i] })} /></div>)}</div>
          </div>
        )}
        {!conPre && admitePq(op.rubro, s.k, { cta: s.cta }) && op.can && !op.cotOff && !op.solOff.pq && (
          <div data-screen-label="Servicio · presupuesto a hasta 3" className="mt-[18px] rounded-2xl border-[1.5px] border-dashed border-action/35 bg-action/[.04] p-3.5">
            <div className="flex items-start gap-[11px]">
              <span className="grid h-9 w-9 flex-none place-items-center rounded-[11px] bg-action/[.12]"><Icon name="image" size={18} color="var(--tl-action)" /></span>
              <div className="min-w-0 flex-1"><div className="text-[14px] font-extrabold leading-[1.3]">{E2("¿Quieres comparar?", "Want to compare?")}</div>
                <div className="mt-[3px] text-pretty text-[12px] font-medium leading-[1.5] text-ink/65">{auto ? E2("Manda lo mismo a hasta 3 talleres y compara precio, qué incluye y cuánto tardan, en la app.", "Send the same request to up to 3 shops and compare price, what is included and how long it takes, in the app.") : E2("Manda la misma solicitud a hasta 3 negocios y compara los presupuestos en la app.", "Send the same request to up to 3 businesses and compare estimates in the app.")}</div></div>
            </div>
            <div className="mt-3 flex"><Button variant="secondary" size="md" icon="image" block onClick={() => router.push(`/n/${op.negocio.id}/presupuestos?s=${s.id}`)}>{E2("Pedir a hasta 3", "Ask up to 3")}</Button></div>
          </div>
        )}
        {auto && admitePz({ cta: s.cta }) && op.can && !op.cotOff && !op.solOff.pz && (
          <div data-screen-label="Servicio · preguntar por una pieza" className="mt-[18px] rounded-2xl border-[1.5px] border-dashed border-action/35 bg-action/[.04] p-3.5">
            <div className="flex items-start gap-[11px]">
              <span className="grid h-9 w-9 flex-none place-items-center rounded-[11px] bg-action/[.12]"><Icon name="search" size={18} color="var(--tl-action)" /></span>
              <div className="min-w-0 flex-1"><div className="text-[14px] font-extrabold leading-[1.3]">{E2("¿Buscas una pieza?", "Looking for a part?")}</div>
                <div className="mt-[3px] text-pretty text-[12px] font-medium leading-[1.5] text-ink/65">{E2("Pregunta por tu vehículo a hasta 3 negocios de piezas. Te dicen si la tienen, el precio y la garantía, y la apartas.", "Ask up to 3 parts businesses about your vehicle. They tell you if they have it, the price and the warranty, and you hold it.")}</div></div>
            </div>
            <div className="mt-3 flex"><Button variant="secondary" size="md" icon="search" block onClick={() => router.push(`/n/${op.negocio.id}/pieza?s=${s.id}`)}>{E2("Preguntar por una pieza", "Ask about a part")}</Button></div>
          </div>
        )}
        {(PRE_K[op.rubro] ?? []).includes(s.k) && op.can && !op.cotOff && !cotizarSolo && !conPre && !nodom && ( // la misma lista de la regla común del servidor (puedePre)
          <div data-screen-label="Servicio · pre-estimado" className="mt-[18px] rounded-2xl border-[1.5px] border-dashed border-action/35 bg-action/[.04] p-3.5">
            <div className="flex items-start gap-[11px]">
              <span className="grid h-9 w-9 flex-none place-items-center rounded-[11px] bg-action/[.12]"><Icon name="image" size={18} color="var(--tl-action)" /></span>
              <div className="min-w-0 flex-1"><div className="text-[14px] font-extrabold leading-[1.3]">{E2("¿No sabes cuánto va a salir?", "Not sure what it will cost?")}</div>
                <div className="mt-[3px] text-pretty text-[12px] font-medium leading-[1.5] text-ink/65">{auto ? E2(`Manda fotos y ${op.negocio.nombre} te da un rango antes de reservar. No te compromete.`, `Send photos and ${op.negocio.nombre} gives you a range before you book. No commitment.`) : E2(`Manda fotos y ${op.negocio.nombre} te da un rango antes de reservar. No te compromete.`, `Send photos and ${op.negocio.nombre} gives you a range before you book. No commitment.`)}</div></div>
            </div>
            <div className="mt-3 flex"><Button variant="secondary" size="md" icon="image" block onClick={() => router.push(`/n/${op.negocio.id}/preestimado?s=${s.id}`)}>{E2("Pedir pre-estimado", "Ask for a pre-estimate")}</Button></div>
          </div>
        )}
        {depT && !llamar && <div className="mt-[18px] grid"><DepositNote>{depT}</DepositNote></div>}
      </div>
    </>
  );
  const pie = (
    <div className="flex flex-none items-center gap-3.5 border-t border-ink/[.08] bg-white px-4 pb-[22px] pt-3 lg:pb-4">
      <div className="flex-none pl-1"><div className="font-mono text-[9px] font-semibold tracking-[0.12em] text-ink/60">{E2("TOTAL", "TOTAL")}</div><div className="mt-1 font-display text-[19px] font-extrabold leading-none tracking-[-0.02em]">{pm ? E2("Pregunta el precio", "Ask for the price") : totalL}</div></div>
      <div className="flex min-w-0 flex-1"><Button block icon={emer || desp ? "warning" : nodom && !op.negocio.telefono ? "pin" : llamar ? "phone" : cotizarSolo ? "image" : pmGo ? "search" : undefined} variant={emer || desp ? "danger" : undefined} disabled={(nodom && !op.negocio.telefono && !op.negocio.direccion) || !emer && !desp && !plan && !llamar && !a.walk && !tiendaGo && !cotizarSolo && !pmGo && !sinDato && (bad || !!pend)} onClick={go}>{cta}</Button></div>
    </div>
  );
  return (
    <div data-screen-label="Servicio · opciones" className="fixed inset-0 z-[60]">
      <div onClick={v.cerrar} className="absolute inset-0 bg-ink/50" />
      <div role="dialog" aria-modal="true" aria-label={v.nm(s.name)} className="absolute inset-x-0 bottom-0 top-[60px] flex flex-col overflow-hidden rounded-t-[26px] bg-white lg:inset-auto lg:left-1/2 lg:top-1/2 lg:max-h-[86vh] lg:w-[560px] lg:-translate-x-1/2 lg:-translate-y-1/2 lg:rounded-[26px]">
        <div className="flex-1 overflow-y-auto">{cuerpo}</div>
        {pie}
      </div>
    </div>
  );
}

/* Hojas «Tu vehículo» y «Tu casa» (diseño vehVals / casaVals). */
function Marco({ v, titulo, sub, children, pie }: { v: Of; titulo: string; sub: string; children: React.ReactNode; pie: React.ReactNode }) {
  return <HojaVeh etiqueta={v.auto ? "Mi vehículo" : "Mi casa"} titulo={titulo} sub={sub} cerrar={() => v.setSheet(null)} cerrarL={v.E2("Cerrar", "Close")} pie={pie}>{children}</HojaVeh>;
}
/* La hoja de abajo (teléfono) o centrada (escritorio) de «Tu vehículo» y «Tu casa». D-2: la usa también Mi cuenta › Mis vehículos (agregar, editar,
   millaje y «Lo hice yo»), para que sea la MISMA hoja en los dos lados. */
export function HojaVeh({ etiqueta, titulo, sub, cerrar, cerrarL, children, pie }: { etiqueta: string; titulo: string; sub: string; cerrar: () => void; cerrarL: string; children: React.ReactNode; pie: React.ReactNode }) {
  return (
    <div data-screen-label={etiqueta} className="fixed inset-0 z-[70]">
      <div onClick={cerrar} className="absolute inset-0 bg-ink/50" />
      <div role="dialog" aria-modal="true" aria-label={titulo} className="absolute inset-x-0 bottom-0 top-[60px] flex flex-col overflow-hidden rounded-t-[26px] bg-white lg:inset-auto lg:left-1/2 lg:top-1/2 lg:max-h-[86vh] lg:w-[560px] lg:-translate-x-1/2 lg:-translate-y-1/2 lg:rounded-[26px]">
        <div className="flex items-start gap-3 border-b border-ink/[.07] px-5 pb-3.5 pt-5">
          <div className="min-w-0 flex-1"><div className="font-display text-[20px] font-extrabold tracking-[-0.03em]">{titulo}</div><div className="mt-1 text-pretty text-[12.5px] font-medium leading-[1.5] text-ink/60">{sub}</div></div>
          <button type="button" aria-label={cerrarL} onClick={cerrar} className="grid h-9 w-9 flex-none place-items-center rounded-xl bg-ink/5"><Icon name="close" size={15} strokeWidth={2.4} /></button>
        </div>
        <div className="flex flex-1 flex-col gap-4 overflow-y-auto px-5 py-4">{children}</div>
        <div className="flex-none border-t border-ink/[.08] px-4 pb-[22px] pt-3 lg:pb-4">{pie}</div>
      </div>
    </div>
  );
}
const Radio = ({ on, t, s, tag, onClick }: { on: boolean; t: string; s: string; tag: string; onClick: () => void }) => (
  <button type="button" role="radio" aria-checked={on} onClick={onClick} className={`flex items-center gap-3 rounded-[14px] px-3.5 py-3 text-left ${on ? "border-[1.5px] border-ink" : "border border-ink/10"}`}>
    <span className={`box-border h-5 w-5 flex-none rounded-full ${on ? "border-[6px] border-ink" : "border-[1.5px] border-ink/25"}`} />
    <span className="min-w-0 flex-1"><span className="block text-[13.5px] font-bold">{t}</span><span className="mt-0.5 block font-mono text-[9.5px] font-semibold tracking-[0.04em] text-ink/60">{s}</span></span>
    <span className="flex-none font-mono text-[8.5px] font-bold tracking-[0.1em] text-open-text">{tag}</span>
  </button>
);
const Chips = ({ k, items, help }: { k: string; items: { l: string; on: boolean; onClick: () => void }[]; help?: string }) => (
  <div><div className={K}>{k}</div><div className="mt-2 flex flex-wrap gap-2">{items.map((x) => <Chip key={x.l} variant={x.on ? "selected" : "filter"} onClick={x.onClick}>{x.l}</Chip>)}</div>{help && <div className="mt-2 rounded-[12px] bg-pro/[.14] px-3 py-2.5 text-[12px] font-semibold leading-[1.5] text-pro-ink">{help}</div>}</div>
);

/* B3 · Lo que el perfil del servicio le pide al cliente en la reserva y en el pre-estimado, aparte del vehículo y las fotos: «¿va por seguro?» (sin prometer
   cobertura) y las preguntas propias del servicio (hasta 3, texto corto, opcionales). Lo comparten Booking y Pre-estimado; el servidor vuelve a validar todo.
   H-2 · Y el aviso fijo del servicio (plantilla): solo se lee. Booking de Belleza lo pinta él, así que no lo pasa aquí. */
export function AvisoServicio({ es, aviso }: { es: boolean; aviso: { es: string; en: string } }) {
  return <div data-pieza="aviso-servicio" className="flex items-start gap-2.5 rounded-[14px] bg-ink/[.04] px-3.5 py-3 text-pretty text-[12.5px] font-medium leading-[1.45] text-ink/60"><Icon name="info" size={16} color="rgba(11,14,18,.6)" />{es ? aviso.es : aviso.en}</div>;
}
export function PreguntasServicio({ es, pide, resp, setResp, seguro, setSeguro }: { es: boolean; pide: AskServicio; resp: string[]; setResp: (r: string[]) => void; seguro: boolean | null; setSeguro: (x: boolean | null) => void }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), nm = (b: { es: string; en: string }) => (es ? b.es : b.en || b.es), uid = useId();
  return (
    <>
      {pide.ask.seguro && (
        <div role="group" aria-labelledby={`${uid}s`}><div id={`${uid}s`} className={K}>{E2("¿VA POR SEGURO? · OPCIONAL", "IS INSURANCE INVOLVED? · OPTIONAL")}</div>
          <div className="mt-2 flex flex-wrap gap-2">{([[true, E2("Sí, va por seguro", "Yes, insurance")], [false, E2("No", "No")]] as const).map(([k, l]) => <Chip key={String(k)} variant={seguro === k ? "selected" : "filter"} onClick={() => setSeguro(seguro === k ? null : k)}>{l}</Chip>)}</div>
          <div className="mt-2 text-pretty text-[12px] font-medium leading-[1.5] text-ink/60">{E2("El negocio confirma con tu aseguradora; aquí no se promete cobertura.", "The business confirms with your insurer; no coverage is promised here.")}</div></div>
      )}
      {pide.preguntas.slice(0, 3).map((q, i) => (
        <div key={i}><label htmlFor={`${uid}q${i}`} className={K}>{`${nm(q).toUpperCase()} · ${E2("OPCIONAL", "OPTIONAL")}`}</label>
          <input id={`${uid}q${i}`} value={resp[i] ?? ""} maxLength={200} onChange={(e) => setResp(pide.preguntas.slice(0, 3).map((_, j) => (j === i ? e.target.value.slice(0, 200) : resp[j] ?? "")))} 
            className="mt-2 box-border h-11 w-full rounded-[13px] border border-ink/[.12] px-3.5 text-[13.5px] font-semibold outline-none" /></div>
      ))}
      {pide.aviso && <AvisoServicio es={es} aviso={pide.aviso} />}
    </>
  );
}

/* El formulario del vehículo (marca, modelo, año, millaje, tipo, y placa y VIN si se piden). D-2: lo comparten la hoja de la ficha y Mi cuenta ›
   Mis vehículos (agregar y editar): la MISMA forma en los dos lados; el servidor valida con una sola función (validarVehiculo). */
export type FormVeh = { mk: string; model: string; other: string; y: number | null; mi: string; sz: string; tire: string; mkOpen: boolean; placa: string; vin: string };
export const formVacio = (): FormVeh => ({ mk: "", model: "", other: "", y: null, mi: "", sz: "", tire: "", mkOpen: false, placa: "", vin: "" });
export const formDe = (v: Vehiculo): FormVeh => ({ mk: v.make, model: MODELOS[v.make] ? v.model : "", other: MODELOS[v.make] ? "" : v.model, y: v.year, mi: v.mileage != null ? String(v.mileage) : "", sz: v.size, tire: v.tire ?? "", mkOpen: false, placa: v.placa ?? "", vin: v.vin ?? "" });
export const modeloDe = (f: FormVeh) => (MODELOS[f.mk] ? f.model : f.other.trim());
/* El millaje («85,000» vale; «85,000.5» se dice, nunca se vuelve 850,005) y la medida de las gomas: opcionales, pero si se escriben tienen que leerse. */
const MILLAS = (t: unknown) => leerEntero(t, { min: 0, max: 2_000_000 });
export const millasDe = (t: string): number | null => (t.trim() ? enteroDe(t) : null);
export const millasMal = (t: string, es: boolean) => malEscrito((a, b) => dosIdiomas(es, a, b), t, MILLAS);
export const formListo = (f: FormVeh) => !!(f.mk && f.y && f.sz && modeloDe(f).length >= 1) && !millasMal(f.mi, true) && normalizarMedida(f.tire) !== false;
/* Lo que dice el pie de la hoja mientras «Guardar vehículo» está apagado (la ficha y Mis vehículos). */
export const faltaVeh = (es: boolean, f: FormVeh) => { const E2 = (a: string, b: string) => dosIdiomas(es, a, b), L = [!f.mk && E2("la marca", "the make"), modeloDe(f).length < 1 && E2("el modelo", "the model"), !f.y && E2("el año", "the year"), !f.sz && E2("el tipo", "the type")].filter(Boolean); return L.length ? `${E2("Falta: ", "Still needed: ")}${L.join(" · ")}` : millasMal(f.mi, es) || (normalizarMedida(f.tire) === false ? E2("Revisa la medida de las gomas.", "Check the tire size.") : ""); };
/* Igual para la casa: dirección, tipo y si es dueño. */
export const faltaDeCasa = (es: boolean, address: string | undefined, kind: string | undefined, tenure: string | undefined) => { const E2 = (a: string, b: string) => dosIdiomas(es, a, b), L = [!address && E2("la dirección", "the address"), !kind && E2("el tipo", "the type"), !tenure && E2("si eres dueño", "whether you own it")].filter(Boolean); return L.length ? `${E2("Falta: ", "Still needed: ")}${L.join(" · ")}` : ""; };
export const datosDe = (f: FormVeh, vin: boolean) => ({ year: f.y!, make: f.mk, model: modeloDe(f), mileage: millasDe(f.mi), size: f.sz, tire: normalizarMedida(f.tire) || null, ...(vin ? { placa: f.placa || null, vin: f.vin || null } : {}) });
/* El error de la placa o del VIN, debajo de su campo; se quita al corregirlo. */
export type ErrVeh = { placa?: string; vin?: string };
export type PropsFormVeh = { es: boolean; f: FormVeh; setF: (f: FormVeh) => void; vin: boolean; errC: ErrVeh; setErrC: (e: ErrVeh) => void };
export function useFormVehiculo(es: boolean, f: FormVeh) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const M = MODELOS[f.mk];
  // Desde el modelo del año que viene hasta el 2000, a un toque; los de antes (el servidor acepta desde 1950), en la lista de «Más antiguo».
  const hoyA = new Date().getFullYear(), anios = Array.from({ length: hoyA - 1998 }, (_, i) => hoyA + 1 - i), viejos = Array.from({ length: 50 }, (_, i) => 1999 - i);
  const [antes, setAntes] = useState(false), viejo = f.y != null && f.y < 2000;
  // La medida de fábrica más común del modelo es una sugerencia: se enseña y se elige; nunca se guarda sola como si la hubiera dado la persona.
  const sugerida = M?.find((m) => m[0] === f.model)?.[2] ?? null, miMal = millasMal(f.mi, es), gomaMal = normalizarMedida(f.tire) === false, [escribe, setEscribe] = useState(false), gomaDice = gomaMal && !escribe;
  const gomaT = gomaDice ? E2("Escríbela como sale en el costado de la goma: 225/65R17. Si es de otra forma, déjala vacía y díselo al negocio.", "Write it as it reads on the tire sidewall: 225/65R17. If it is in another format, leave it blank and tell the business.") : sugerida && !f.tire ? E2(`${sugerida} es común en este modelo, pero cambia con el año y la versión: mírala en el costado de la goma.`, `${sugerida} is common on this model, but it varies by year and trim: check the tire sidewall.`) : E2("Está en el costado de la goma.", "It is on the tire sidewall.");
  return { E2, M, anios, viejos, antes, setAntes, viejo, sugerida, miMal, gomaDice, setEscribe, gomaT };
}
export function FormVehiculo({ es, f, setF, vin, errC, setErrC }: PropsFormVeh) {
  const { E2, M, anios, viejos, antes, setAntes, viejo, sugerida, miMal, gomaDice, setEscribe, gomaT } = useFormVehiculo(es, f);
  return (<>
    <Chips k={E2("MARCA", "MAKE")} items={[...TOPV.map((k) => ({ l: mkName(k, es), on: f.mk === k, onClick: () => setF({ ...f, mk: k, model: "", other: "", tire: "", mkOpen: false }) })),
      { l: f.mk && !TOPV.includes(f.mk) ? `${mkName(f.mk, es)} ▾` : E2("Otra marca ▾", "Other make ▾"), on: !!f.mk && !TOPV.includes(f.mk), onClick: () => setF({ ...f, mkOpen: !f.mkOpen }) }]} />
    {f.mkOpen && <select aria-label={E2("Marca", "Make")} value={f.mk} onChange={(e) => setF({ ...f, mk: e.target.value, model: "", other: "", tire: "", mkOpen: false })} className="h-11 rounded-[13px] border border-ink/[.12] bg-white px-3 text-[13.5px] font-semibold">
      <option value="">{E2("Elige la marca", "Pick the make")}</option>{MARCAS.filter((m) => !TOPV.includes(m[0])).map(([k, l]) => <option key={k} value={k}>{k === "otra" ? E2("Otra marca", "Other make") : l}</option>)}</select>}
    {M ? <Chips k={E2("MODELO", "MODEL")} items={[...M.map(([n, sz]) => ({ l: n, on: f.model === n, onClick: () => setF({ ...f, model: n, sz, tire: f.model === n ? f.tire : "" }) })), ...(f.model && !M.some((m) => m[0] === f.model) ? [{ l: f.model, on: true, onClick: () => setF({ ...f, model: f.model }) }] : [])]} />
      : f.mk ? <div><div className={K}>{f.mk === "otra" ? E2("MARCA Y MODELO", "MAKE AND MODEL") : E2("MODELO", "MODEL")}</div><input aria-label={E2("Modelo", "Model")} value={f.other} onChange={(e) => setF({ ...f, other: e.target.value.slice(0, 40) })} placeholder={f.mk === "otra" ? E2("Ej.: Suzuki Grand Vitara", "E.g. Suzuki Grand Vitara") : E2("Escríbelo", "Type it")} className="mt-2 box-border h-11 w-full rounded-[13px] border border-ink/[.12] px-3.5 text-[13.5px] font-semibold outline-none" /></div> : null}
    <Chips k={E2("AÑO", "YEAR")} items={[...anios.map((y) => ({ l: String(y), on: f.y === y, onClick: () => { setAntes(false); setF({ ...f, y }); } })),
      { l: viejo ? `${f.y} ▾` : E2("Más antiguo ▾", "Older ▾"), on: viejo, onClick: () => setAntes(!antes) }]} />
    {antes && <select aria-label={E2("Año, antes de 2000", "Year, before 2000")} value={viejo ? String(f.y) : ""} onChange={(e) => { setAntes(false); setF({ ...f, y: e.target.value ? Number(e.target.value) : f.y }); }} className="h-11 rounded-[13px] border border-ink/[.12] bg-white px-3 text-[13.5px] font-semibold">
      <option value="">{E2("Elige el año", "Pick the year")}</option>{viejos.map((y) => <option key={y} value={y}>{y}</option>)}</select>}
    <div><div className={K}>{E2("MILLAJE · OPCIONAL", "MILEAGE · OPTIONAL")}</div><input aria-label={E2("Millaje", "Mileage")} inputMode="numeric" value={f.mi} aria-invalid={!!miMal} aria-describedby={miMal ? "veh-mil-e" : undefined} onChange={(e) => setF({ ...f, mi: tecleo(e.target.value).slice(0, 12) })} placeholder={E2("Ej.: 84200", "E.g. 84200")} className="mt-2 box-border h-11 w-full rounded-[13px] border border-ink/[.12] px-3.5 font-mono text-[13.5px] font-bold outline-none" />
      {miMal && <div id="veh-mil-e" role="alert" className="mt-1.5 text-[12px] font-semibold text-danger">{miMal}</div>}</div>
    <Chips k={E2("TIPO", "TYPE")} items={(["c", "s", "v", "m", "d", "r", "t"] as const).map((k) => ({ l: SZ(es)[k]!, on: f.sz === k, onClick: () => setF({ ...f, sz: k }) }))} />
    <div><label htmlFor="veh-goma" className={K}>{E2("MEDIDA DE LAS GOMAS · OPCIONAL", "TIRE SIZE · OPTIONAL")}</label><input id="veh-goma" value={f.tire} aria-invalid={gomaDice} aria-describedby="veh-goma-a" onFocus={() => setEscribe(true)} onBlur={() => setEscribe(false)} onChange={(e) => setF({ ...f, tire: e.target.value.toUpperCase().slice(0, 20) })} placeholder={E2("Ej.: 225/65R17", "E.g. 225/65R17")} className="mt-2 box-border h-11 w-full rounded-[13px] border border-ink/[.12] px-3.5 font-mono text-[13.5px] font-bold outline-none" />
      {sugerida && !f.tire && <div className="mt-2 flex"><Chip variant="filter" onClick={() => setF({ ...f, tire: sugerida })}>{E2(`Usar ${sugerida}`, `Use ${sugerida}`)}</Chip></div>}
      <div id="veh-goma-a" className={`mt-1.5 text-pretty text-[12px] font-medium leading-[1.5] ${gomaDice ? "font-semibold text-danger" : "text-ink/60"}`}>{gomaT}</div></div>
    {vin && <>
      <div><label htmlFor="veh-placa" className={K}>{E2("PLACA · OPCIONAL", "PLATE · OPTIONAL")}</label><input id="veh-placa" value={f.placa} aria-invalid={!!errC.placa} aria-describedby={errC.placa ? "veh-placa-e" : undefined} onChange={(e) => { setErrC({ ...errC, placa: undefined }); setF({ ...f, placa: e.target.value.toUpperCase().replace(/[^A-Z0-9 -]/g, "").slice(0, 12) }); }} placeholder={E2("Ej.: ABC1234", "E.g. ABC1234")} className="mt-2 box-border h-11 w-full rounded-[13px] border border-ink/[.12] px-3.5 font-mono text-[13.5px] font-bold outline-none" />
        {errC.placa && <div id="veh-placa-e" role="alert" ref={verAviso} className="mt-1.5 text-[12px] font-semibold text-danger">{errC.placa}</div>}</div>
      <div><label htmlFor="veh-vin" className={K}>{E2("VIN (17 CARACTERES) · OPCIONAL", "VIN (17 CHARACTERS) · OPTIONAL")}</label><input id="veh-vin" value={f.vin} aria-invalid={!!errC.vin} aria-describedby={errC.vin ? "veh-vin-e" : undefined} onChange={(e) => { setErrC({ ...errC, vin: undefined }); setF({ ...f, vin: e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 17) }); }} placeholder="1HGCM82633A004352" className="mt-2 box-border h-11 w-full rounded-[13px] border border-ink/[.12] px-3.5 font-mono text-[13.5px] font-bold outline-none" />
        {errC.vin && <div id="veh-vin-e" role="alert" ref={verAviso} className="mt-1.5 text-[12px] font-semibold text-danger">{errC.vin}</div>}
        <div className="mt-1.5 text-pretty text-[12px] font-medium leading-[1.5] text-ink/60">{E2("Con la placa o el VIN, el taller da con la pieza exacta.", "With the plate or VIN, the shop finds the exact part.")}</div></div>
    </>}
  </>);
}
/* Qué campo nombra el error del servidor (para ponerlo debajo de ese campo). */
export const campoDelError = (msgEs: string, vin: boolean): "placa" | "vin" | null => (vin && /VIN/.test(msgEs) ? "vin" : vin && /placa/i.test(msgEs) ? "placa" : null);

export function HojaVehiculo({ v, vin = false }: { v: Of; vin?: boolean }) {
  const { E2, es } = v;
  const [modo, setModo] = useState<"list" | "form">(v.vehs.length ? "list" : "form");
  const [f, setF] = useState<FormVeh>(formVacio());
  const [err, setErr] = useState(""), [errC, setErrC] = useState<ErrVeh>({}), [busy, setBusy] = useState(false);
  if (v.sheet !== "veh") return null;
  const can = formListo(f);
  const guardar = async () => { if (!can || busy) return; setBusy(true); setErr(""); setErrC({});
    const r = await vehiculoGuardar(datosDe(f, vin)).catch(() => null); setBusy(false);
    if (r?.ok) { v.setVehs(r.lista); v.setSheet(null); } else if (r && !r.ok) {
      const m = es ? r.msg.es : r.msg.en;
      const campo = campoDelError(r.msg.es, vin);
      if (campo) setErrC({ [campo]: m }); else setErr(m);
    } else setErr(E2("No se pudo guardar.", "Could not save.")); };
  const elegir = async (id: string) => { setErr(""); const r = await vehiculoElegir(id).catch(() => null); if (r?.ok) v.setVehs(r.lista); else setErr(r ? (es ? r.msg.es : r.msg.en) : E2("No se pudo. Revisa tu conexión.", "Could not do it. Check your connection.")); };
  const lista = modo === "list" && v.vehs.length > 0;
  return (
    <Marco v={v} titulo={E2("Tu vehículo", "Your vehicle")} sub={E2("Los talleres lo usan para el precio, el estimado y la garantía.", "Shops use it for the price, the estimate and the warranty.")}
      pie={<>{!lista && !can && <div data-te-falta="" className="mb-2 text-center text-[12px] font-bold text-pro-ink">{faltaVeh(es, f)}</div>}<div className="flex">{lista ? <Button block onClick={() => v.setSheet(null)}>{E2("Listo", "Done")}</Button> : <Button block disabled={!can || busy} onClick={() => void guardar()}>{busy ? E2("Guardando…", "Saving…") : E2("Guardar vehículo", "Save vehicle")}</Button>}</div></>}>
      {err && <div role="alert" ref={verAviso} className="rounded-[12px] bg-danger/[.08] px-3 py-2.5 text-[12.5px] font-semibold text-danger">{err}</div>}
      {lista ? (<>
        <div role="radiogroup" aria-label={E2("Tus vehículos", "Your vehicles")} className="flex flex-col gap-2">{v.vehs.map((x) => <Radio key={x.id} on={v.veh?.id === x.id} t={vehName(x, es)} s={vehMeta(x, es)} tag={E2("EN TU CUENTA", "IN YOUR ACCOUNT")} onClick={() => void elegir(x.id)} />)}</div>
        <div className="flex"><Button variant="secondary" icon="plus" onClick={() => setModo("form")}>{E2("Agregar otro vehículo", "Add another vehicle")}</Button></div>
      </>) : (<>
        {v.vehs.length > 0 && <button type="button" onClick={() => setModo("list")} className="inline-flex min-h-11 items-center gap-1.5 self-start text-[12.5px] font-bold text-action"><Icon name="chevronLeft" size={14} />{E2("Tus vehículos", "Your vehicles")}</button>}
        <FormVehiculo es={es} f={f} setF={setF} vin={vin} errC={errC} setErrC={setErrC} />
        <div className="text-pretty text-[12px] font-medium leading-[1.5] text-ink/60">{E2("Se guarda en tu cuenta. El precio, el estimado y la garantía van con tu vehículo.", "Saved to your account. The price, estimate and warranty go with your vehicle.")}</div>
      </>)}
    </Marco>
  );
}

export function HojaCasa({ v }: { v: Of }) {
  const { E2, es } = v;
  const [modo, setModo] = useState<"list" | "form">(v.casas.length ? "list" : "form");
  const [f, setF] = useState<Record<string, string>>({ address: v.op.dirs[0]?.id ?? "" });
  const [err, setErr] = useState(""), [busy, setBusy] = useState(false);
  if (v.sheet !== "casa") return null;
  const ch = (key: string, L: [string, string][]) => L.map(([k, l]) => ({ l, on: f[key] === k, onClick: () => setF({ ...f, [key]: f[key] === k ? "" : k }) }));
  const can = !!(f.address && f.kind && f.tenure);
  const guardar = async () => { if (!can || busy) return; setBusy(true); setErr("");
    const r = await casaGuardar(v.op.negocio.id, { address: f.address!, kind: f.kind!, tenure: f.tenure!, beds: f.beds ? Number(f.beds.replace("+", "")) : null, baths: f.baths ? Number(f.baths.replace("+", "")) : null, sqft: f.sqft?.trim() ? enteroDe(f.sqft) : null,
      year: f.year || null, pets: f.pets || null, heat: f.heat || null, heatAge: f.heatAge || null, wh: f.wh || null, whAge: f.whAge || null, access: f.access || null }).catch(() => null); setBusy(false);
    if (r?.ok) { v.setCasas(r.lista); v.setSheet(null); } else setErr(r && !r.ok ? (es ? r.msg.es : r.msg.en) : E2("No se pudo guardar.", "Could not save.")); };
  const elegir = async (id: string) => { setErr(""); const r = await casaElegir(v.op.negocio.id, id).catch(() => null); if (r?.ok) v.setCasas(r.lista); else setErr(r ? (es ? r.msg.es : r.msg.en) : E2("No se pudo. Revisa tu conexión.", "Could not do it. Check your connection.")); };
  const lista = modo === "list" && v.casas.length > 0, volver = encodeURIComponent(typeof location !== "undefined" ? location.pathname + location.search : "/");
  return (
    <Marco v={v} titulo={E2("Tu casa", "Your home")} sub={E2("Con esto te decimos quién llega hasta ahí y el negocio llega preparado.", "With this we tell you who reaches you and the business comes prepared.")}
      pie={<>{!lista && !can && <div data-te-falta="" className="mb-2 text-center text-[12px] font-bold text-pro-ink">{faltaDeCasa(es, f.address, f.kind, f.tenure)}</div>}<div className="flex">{lista ? <Button block onClick={() => v.setSheet(null)}>{E2("Listo", "Done")}</Button> : <Button block disabled={!can || busy} onClick={() => void guardar()}>{busy ? E2("Guardando…", "Saving…") : E2("Guardar casa", "Save home")}</Button>}</div></>}>
      {err && <div role="alert" ref={verAviso} className="rounded-[12px] bg-danger/[.08] px-3 py-2.5 text-[12.5px] font-semibold text-danger">{err}</div>}
      {lista ? (<>
        <div role="radiogroup" aria-label={E2("Tus casas", "Your homes")} className="flex flex-col gap-2">{v.casas.map((x) => <Radio key={x.id} on={v.casa?.id === x.id} t={x.dir} s={casaMeta(x, es)} tag={E2("EN TU CUENTA", "IN YOUR ACCOUNT")} onClick={() => void elegir(x.id)} />)}</div>
        <div className="flex"><Button variant="secondary" icon="plus" onClick={() => setModo("form")}>{E2("Agregar otra casa", "Add another home")}</Button></div>
      </>) : (<>
        {v.casas.length > 0 && <button type="button" onClick={() => setModo("list")} className="inline-flex min-h-11 items-center gap-1.5 self-start text-[12.5px] font-bold text-action"><Icon name="chevronLeft" size={14} />{E2("Tus casas", "Your homes")}</button>}
        <div><div className={K}>{E2("DIRECCIÓN", "ADDRESS")}</div>
          {v.op.dirs.length ? <select aria-label={E2("Dirección", "Address")} value={f.address} onChange={(e) => setF({ ...f, address: e.target.value })} className="mt-2 h-11 w-full rounded-[13px] border border-ink/[.12] bg-white px-3 text-[13.5px] font-semibold">{v.op.dirs.map((d) => <option key={d.id} value={d.id}>{d.t}</option>)}</select> : null}
          <a href={`/cuenta/direcciones/nueva?volver=${volver}`} className="mt-2 inline-flex items-center gap-1.5 text-[12.5px] font-bold text-action"><Icon name="plus" size={14} />{v.op.dirs.length ? E2("Otra dirección", "Another address") : E2("Agrega tu dirección", "Add your address")}</a></div>
        <Chips k={E2("TIPO", "TYPE")} items={ch("kind", TIPO(es))} />
        <Chips k={E2("¿ERES DUEÑO?", "DO YOU OWN IT?")} items={ch("tenure", OWN(es))} help={f.tenure === "inq" ? E2("Para arreglos necesitas el permiso de tu landlord. Te lo pedimos en el Booking; algunos negocios solo trabajan con dueños.", "For repairs you need your landlord’s permission. We ask for it when you book; some businesses only work with owners.") : undefined} />
        <Chips k={E2("CUARTOS", "BEDROOMS")} items={["1", "2", "3", "4", "5+"].map((x) => ({ l: x, on: f.beds === x, onClick: () => setF({ ...f, beds: f.beds === x ? "" : x }) }))} />
        <Chips k={E2("BAÑOS", "BATHROOMS")} items={["1", "1.5", "2", "3+"].map((x) => ({ l: x, on: f.baths === x, onClick: () => setF({ ...f, baths: f.baths === x ? "" : x }) }))} />
        <div><div className={K}>{E2("PIES² · OPCIONAL", "SQ FT · OPTIONAL")}</div><input aria-label={E2("Pies cuadrados", "Square feet")} inputMode="numeric" value={f.sqft ?? ""} onChange={(e) => setF({ ...f, sqft: tecleo(e.target.value) })} placeholder={E2("Ej.: 1400", "E.g. 1400")} className="mt-2 box-border h-11 w-full rounded-[13px] border border-ink/[.12] px-3.5 font-mono text-[13.5px] font-bold outline-none" />{malEscrito(E2, f.sqft, leerEntero) ? <div role="alert" className="mt-1.5 text-[12px] font-semibold text-danger">{malEscrito(E2, f.sqft, leerEntero)}</div> : null}</div>
        <Chips k={E2("AÑO DE LA CASA", "YEAR BUILT")} items={ch("year", YR(es))} help={f.year === "pre50" || f.year === "50" ? E2("Casas de antes de 1978 pueden tener pintura con plomo: el negocio lo tiene en cuenta al lijar o romper paredes.", "Homes built before 1978 may have lead paint: the business accounts for it when sanding or opening walls.") : undefined} />
        <Chips k={E2("MASCOTAS", "PETS")} items={ch("pets", PETS(es))} />
        <Chips k={E2("CALEFACCIÓN", "HEATING")} items={ch("heat", HEAT(es))} />
        <Chips k={E2("EDAD DE LA CALEFACCIÓN", "HEATING AGE")} items={ch("heatAge", AGE(es))} />
        <Chips k={E2("CALENTADOR DE AGUA", "WATER HEATER")} items={ch("wh", WH(es))} />
        <Chips k={E2("EDAD DEL CALENTADOR", "WATER HEATER AGE")} items={ch("whAge", AGE(es))} />
        <div><div className={K}>{E2("DÓNDE ESTACIONAR Y CÓMO ENTRAR · OPCIONAL", "PARKING AND ACCESS · OPTIONAL")}</div><input aria-label={E2("Cómo entrar", "Access")} value={f.access ?? ""} onChange={(e) => setF({ ...f, access: e.target.value.slice(0, 120) })} placeholder={E2("Ej.: entrada al lado, timbre no sirve", "E.g. side driveway, doorbell broken")} className="mt-2 box-border h-11 w-full rounded-[13px] border border-ink/[.12] px-3.5 text-[13.5px] font-semibold outline-none" /></div>
        <div className="text-pretty text-[12px] font-medium leading-[1.5] text-ink/60">{E2("Se guarda en tu cuenta. La dirección exacta solo la ve el negocio que confirma tu visita.", "Saved to your account. Only the business that confirms your visit sees the exact address.")}</div>
      </>)}
    </Marco>
  );
}

export function OfResumen({ v, desk, onAll }: { v: Of; desk: boolean; onAll?: () => void }) {
  const { E2 } = v;
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <div className="font-display text-[18px] font-extrabold leading-[1.1] tracking-[-0.03em] lg:text-[24px] lg:tracking-[-0.035em]">{E2("Servicios", "Services")}</div>
        {onAll && <button type="button" onClick={onAll} className="inline-flex min-h-11 items-center text-[12.5px] font-bold text-action">{E2("Ver todos", "See all")}</button>}
      </div>
      <div data-screen-label={desk ? "Resumen desktop · servicios" : "Resumen · servicios"} className={desk ? "mt-4 grid grid-cols-[repeat(auto-fill,minmax(320px,1fr))] gap-2.5" : "mt-1.5"}>
        {v.top.map((it) => <Fila key={it.id} v={v} it={it} tarjeta={desk} />)}
      </div>
    </div>
  );
}
export function OfRiel({ v, onCta }: { v: Of; onCta: () => void }) {
  const { E2 } = v;
  return (
    <div data-screen-label="Ficha · Booking · columna" className="flex flex-col gap-4 rounded-[22px] border border-ink/10 bg-white p-[22px] shadow-[0_24px_48px_-34px_rgba(11,14,18,.45)]">
      <div className="font-display text-[30px] font-extrabold leading-none tracking-[-0.04em]">{v.desde ? `${E2("Desde ", "From ")}${dinero(v.desde)}` : E2("Servicios", "Services")}</div>
      <div className="grid grid-cols-3 gap-2">
        {v.riel.map((m) => <div key={m.k} className="min-w-0 rounded-[14px] bg-paper px-2.5 py-[11px]"><div className="font-mono text-[8.5px] font-bold tracking-[0.1em] text-ink/60">{m.k}</div><div className="mt-1.5 text-[13px] font-bold leading-[1.3]">{m.v}</div></div>)}
      </div>
      <div className="text-pretty text-[12.5px] font-medium leading-[1.55] text-ink/60">{v.nota}</div>
      {v.reserva && <div className="flex"><Button icon="calendar" block onClick={onCta}>Booking</Button></div>}
    </div>
  );
}
export function OfBarra({ v, onCta }: { v: Of; onCta: () => void }) {
  const { E2 } = v;
  if (v.hoja || v.sheet || !v.reserva) return null;
  return (
    <div data-screen-label="Ficha · barra de citas" className="fixed inset-x-0 bottom-0 z-30 flex items-center gap-3 border-t border-line bg-paper/95 px-5 pb-[22px] pt-[13px] backdrop-blur-[14px] lg:hidden">
      <div className="min-w-0 flex-1">
        <div className="font-display text-[18px] font-extrabold leading-none tracking-[-0.02em]">{v.desde ? `${E2("Desde ", "From ")}${dinero(v.desde)}` : E2("Servicios", "Services")}</div>
        <div className="mt-1.5 truncate font-mono text-[9.5px] font-semibold tracking-[0.08em] text-ink/60">{`${v.riel[2]!.k} ${v.riel[2]!.v}`.toUpperCase()}</div>
      </div>
      <Button icon="calendar" onClick={onCta}>Booking</Button>
    </div>
  );
}
