import "server-only";
import { usd } from "./dinero-comun";
import type { CadaSemana, Contacto, CotizacionMandao, EstadoMandao, FilaMandao as FilaSrv, SeguimientoMandao } from "./mandao-cliente";
import type { EnvioVisto } from "./reparto-envios";
import type { Bi, Cot, Fase, FilaMandao, Gente, Linea, Semana, Seguimiento } from "@/app/(app)/mandao/tipos";
import { fechaEn, instanteEn, sigla, zonaBuena, type Zonas } from "./zona";

/* 9w-11 · De lo que dice el servidor (lib/mandao-cliente.ts) a lo que enseña la pantalla: solo ARMA palabras y da formato; no decide ningún precio ni ningún
   estado (eso ya viene del servidor). 9w-12c · Ni siquiera el total con propina: lo dice la cotización (totalConPropinaCents) y se manda de vuelta tal cual
   (pedirMandao › totalVistoCents, que el servidor vuelve a calcular). Aquí no se suma ningún precio (guardián mandaoPrecioDelServidor). */
const DIAS = [["domingo", "Sunday"], ["lunes", "Monday"], ["martes", "Tuesday"], ["miércoles", "Wednesday"], ["jueves", "Thursday"], ["viernes", "Friday"], ["sábado", "Saturday"]] as const;
const hh = (t: string) => { const [h = "0", m = "0"] = t.split(":"); const n = Number(h); return `${n % 12 || 12}${m !== "00" ? `:${m}` : ""}`; };
const ampm = (t: string) => (Number(t.split(":")[0]) < 12 ? "AM" : "PM");
export const ventanaTxt = (d: string, h: string) => (ampm(d) === ampm(h) ? `${hh(d)}–${hh(h)} ${ampm(h)}` : `${hh(d)} ${ampm(d)}–${hh(h)} ${ampm(h)}`);
/* La hora es la de la ciudad del viaje; la sigla sale solo si el reloj de quien mira (`yo`) marca otra. */
const EN = (iso: string, o: Intl.DateTimeFormatOptions, loc: string, z: Zonas) => fechaEn(iso, loc === "es-US", z.tz, o);
const conSigla = (iso: string, z: Zonas) => { const s = sigla(iso, z.tz, z.yo); return s ? ` ${s}` : ""; };
export const cuandoVentana = (v: { desde: string; hasta: string }, z: Zonas) => {
  const h = (loc: string) => EN(v.desde, { hour: "numeric", minute: "2-digit", hour12: true }, loc, z).replace(":00", "");
  return { es: `${EN(v.desde, { weekday: "short", day: "numeric", month: "short" }, "es-US", z)} · ${h("es-US")}–${EN(v.hasta, { hour: "numeric", minute: "2-digit", hour12: true }, "es-US", z).replace(":00", "")}${conSigla(v.desde, z)}`,
    en: `${EN(v.desde, { weekday: "short", month: "short", day: "numeric" }, "en-US", z)} · ${h("en-US")}–${EN(v.hasta, { hour: "numeric", minute: "2-digit", hour12: true }, "en-US", z).replace(":00", "")}${conSigla(v.desde, z)}` };
};

export const vistaGente = (c: Contacto): Gente => ({ id: c.id, nombre: c.nombre, apodo: c.comoLeDices || c.primero, comoLeDices: c.comoLeDices ?? "", tel: c.tel, calle: c.direccion ? `${c.direccion.calle}${c.direccion.apto ? `, ${c.direccion.apto}` : ""}` : null, conDireccion: !!c.direccion, lejos: c.lejos,
  dir: c.direccion ? { calle: c.direccion.calle, apto: c.direccion.apto ?? "", zip: c.direccion.zip, notas: c.direccion.notas ?? "" } : null });
const FASE: Record<EstadoMandao, Fase> = { esperando: "esperando", programado: "programado", buscando: "buscando", va_a_recoger: "recogiendo", recogiendo: "recogiendo", en_camino: "en_camino", volviendo: "volviendo", entregado: "entregado", devuelto: "devuelto", sin_repartidor: "sin_repartidor", cancelado: "cancelado" };
export const faseDe = (e: EstadoMandao): Fase => FASE[e];
/* 9w-12k2 · Lo que dice el lado derecho de la fila, decidido aquí (la pantalla solo lo muestra): la cifra si se cobró algo; si no, lo que de verdad pasó.
   totalCents 0 = hubo cobro y todo se devolvió («Reembolsado», nunca «$0.00»); null = nada retenido ni cobrado: «Sin cobro» solo si el Mandao terminó, y si sigue
   en curso (espera a la otra persona, programado…) se dice «En curso». */
const EN_CURSO = (e: EstadoMandao) => e !== "entregado" && e !== "devuelto" && e !== "cancelado" && e !== "sin_repartidor";
export const cobroFila = (e: EstadoMandao, cents: number | null): FilaMandao["cobro"] =>
  cents != null && cents > 0 ? { k: "monto", es: usd(cents), en: usd(cents) }
  : cents === 0 ? { k: "reembolsado", es: "Reembolsado", en: "Refunded" }
  : EN_CURSO(e) ? { k: "en_curso", es: "En curso", en: "In progress" } : { k: "sin_cobro", es: "Sin cobro", en: "No charge" };
export const vistaFila = (f: FilaSrv): FilaMandao => ({ numero: f.numero, que: f.que, fase: FASE[f.estado], para: f.origen ? `${f.origen.primero} → ${f.persona.primero}` : f.persona.primero, iniciales: (f.origen ?? f.persona).iniciales, cobro: cobroFila(f.estado, f.totalCents) });
export const vistaSemana = (s: CadaSemana): Semana => ({ id: s.id, que: `${s.que} · ${s.persona.primero}`, pausa: s.estado === "paused",
  cuando: { es: `Cada ${DIAS[s.dia]![0]} · ${ventanaTxt(s.desde, s.hasta)}`, en: `Every ${DIAS[s.dia]![1]} · ${ventanaTxt(s.desde, s.hasta)}` } });

/* El desglose (paso 5): lo que dijo la cotización, con sus palabras. Cada cifra es la del servidor. */
export function vistaCot(c: CotizacionMandao): Cot {
  const uno = c.tramos[0], dos = c.tramos[1];
  const L: Linea[] = [];
  if (uno) {
    const base = uno.lineas.find((x) => x.k === "base"), mi = uno.lineas.find((x) => x.k === "miles");
    const sub = base && mi ? { es: `${usd(base.cents)} por entrega + ${mi.millas ?? uno.millas} mi × ${usd(mi.tarifaCents ?? 0)}`, en: `${usd(base.cents)} per delivery + ${mi.millas ?? uno.millas} mi × ${usd(mi.tarifaCents ?? 0)}` } : null;
    L.push({ k: "viaje", es: `Viaje · ${uno.millas} mi`, en: `Trip · ${uno.millas} mi`, cents: uno.viajeCents, sub });
    L.push({ k: "cargo", es: "Cargo de To’Latino", en: "To’Latino fee", cents: uno.cargoCents });
  }
  if (dos) L.push({ k: "vuelta", es: "Vuelta", en: "Return", cents: dos.precioCents, sub: { es: "El mismo viaje de regreso", en: "The same trip back" } });
  if (c.propinaCents) L.push({ k: "propina", es: "Propina", en: "Tip", cents: c.propinaCents });
  const visto = c.totalConPropinaCents;
  // 9w-12h2 (M4) · «La pone la otra persona»: sin precio todavía, pero con lo MÁS que puede costar (del servidor: topeCents y topeConPropinaCents).
  if (c.sinPrecio && c.topeCents != null) L.unshift({ k: "tope", es: "Viaje · como máximo", en: "Trip · at most", cents: c.topeCents,
    sub: { es: "El precio exacto sale cuando ponga su dirección. Nunca más que esto.", en: "The exact price is set once they add their address. Never more than this." } });
  if (!c.sinPrecio) L.push({ k: "total", es: "Total", en: "Total", cents: visto });
  else if (c.topeConPropinaCents != null) L.push({ k: "total", es: "Total · como máximo", en: "Total · at most", cents: c.topeConPropinaCents });
  return { ok: true, maxMillas: c.maxMillas, millas: uno?.millas ?? null, sinPrecio: c.sinPrecio, lineas: L, viajeCents: c.sinPrecio ? null : c.totalCents, totalVistoCents: visto, cotizaciones: c.tramos.map((t) => t.cotizacion), vence: c.vence,
    tope: c.sinPrecio && c.topeCents != null && c.topeConPropinaCents != null ? { cents: c.topeCents, conPropinaCents: c.topeConPropinaCents } : null, sinSms: c.sinSms ?? null };
}

/* 9w-12c · Tras calificar: cada propina por su nombre (la de al pedir y la de después), para que «la propina que agregaste no pasó» nunca quede encima de
   «recibe $3 de propina completa» sin decir cuál (LAUNCH «Texto tras una propina de después que no pasó»). Solo las cobradas o retenidas. */
function propinasTxt(pedir: number, despues: number, nombre: string | null): Bi | null {
  if (!pedir && !despues) return null;
  const q = { es: nombre ?? "El repartidor", en: nombre ?? "The driver" };
  if (pedir && despues) return { es: `${q.es} recibe completas la propina de ${usd(pedir)} que dejaste al pedir y la de ${usd(despues)} que agregaste al calificar.`,
    en: `${q.en} gets the full ${usd(pedir)} tip you left when ordering and the ${usd(despues)} you added when rating.` };
  return pedir ? { es: `${q.es} recibe completa la propina de ${usd(pedir)} que dejaste al pedir.`, en: `${q.en} gets the full ${usd(pedir)} tip you left when ordering.` }
    : { es: `${q.es} recibe completa la propina de ${usd(despues)} que agregaste al calificar.`, en: `${q.en} gets the full ${usd(despues)} tip you added when rating.` };
}

export function vistaSeg(s: SeguimientoMandao, e: EnvioVisto | null, o: { mandao: Contacto[]; llamar: boolean; soltando?: boolean; zonas?: Zonas }): Seguimiento {
  // Las manda la página. Vacías, fechaEn y zonaBuena caen en la hora de la casa.
  const zonas: Zonas = o.zonas ?? { tz: e?.tz ?? "", yo: e?.tz ?? "" };
  const t = e?.tramos[s.tramo.seq - 1] ?? null;
  // Cada nombre y lugar en los dos idiomas (la pantalla elige): «Tú / You», «tu casa / your place», «casa de Rosa / Rosa's place».
  const nom = (x: SeguimientoMandao["de"]): Bi => (x.quien === "tu" ? { es: "Tú", en: "You" } : { es: x.primero, en: x.primero });
  const cuando = s.ventana ? cuandoVentana(s.ventana, zonas) : s.cuando === "asap" ? { es: "Lo antes posible", en: "As soon as possible" } : s.cuando === "counterpart" ? { es: "La otra persona escoge la hora", en: "The other person picks the time" } : null;
  void o.mandao;
  return { tz: zonaBuena(zonas.tz), numero: s.numero, que: s.que, tipo: s.tipo, fase: FASE[s.estado], vuelta: s.vuelta, tramo: s.tramo.seq, creado: s.creado, nota: s.nota,
    paraQuien: nom(s.para), deQuien: nom(s.de), paraTi: s.para.quien === "tu",
    deDonde: s.de.quien === "tu" ? { es: "tu casa", en: "your place" } : { es: `casa de ${s.de.primero}`, en: `${s.de.primero}’s place` },
    haciaDonde: s.para.quien === "tu" ? { es: "ti", en: "you" } : { es: s.para.primero, en: s.para.primero },
    cuando, pagado: s.pagado.totalCents ? usd(s.pagado.totalCents) : null, propina: s.pagado.propinaCents ? usd(s.pagado.propinaCents) : null,
    propinas: propinasTxt(s.pagado.propinaPedirCents, s.pagado.propinaDespuesCents, s.repartidor?.nombre ?? null),
    codigo: s.codigo ? ("tuyo" in s.codigo ? { texto: s.codigo.tuyo, mio: true } : { texto: s.codigo.teEnsena, mio: false }) : null,
    repartidor: s.repartidor, tramoId: t?.id ?? null, llamar: o.llamar, foto: s.fotoRecogida ? `/api/mandao/foto?numero=${encodeURIComponent(s.numero)}&tramo=${s.tramo.seq}` : null,
    calificado: s.calificar.hecho ? { estrellas: s.calificar.hecho.estrellas } : null, puedeCalificar: s.calificar.se,
    cancelar: s.cancelar.se ? { cargoCents: s.cancelar.cargoCents, cargo: s.cancelar.cargoCents ? usd(s.cancelar.cargoCents) : null } : null,
    semana: s.cadaSemana && s.cadaSemana.estado === "active" ? { id: s.cadaSemana.id } : null, link: s.esperaLink, retenido: s.retenido, soltando: !!o.soltando, puedeSemana: s.estado === "programado" && !s.cadaSemana,
    cancelarPorQue: porQueGratis(s.cancelar, zonas), linkVivo: s.esperaLink && s.link === "vivo", linkNo: s.linkNo, linkSms: s.esperaLink ? s.linkSms : null,
    // 9w-12m2 · La línea buena: el link de quien entrega SÍ le llegó (el proveedor lo confirmó y el link sigue vivo). Solo lo que el servidor confirmó; nunca un «salió» sin confirmar.
    bloqueo: s.bloqueo, cancelo: s.cancelo,
    origenLlego: s.linkOrigen != null && s.linkOrigen.link === "vivo" && s.linkOrigen.linkSms === "entregado",
    otraVez: !s.sinRepartidor ? null : "no" in s.sinRepartidor ? { no: s.sinRepartidor.no }
      : { cents: s.sinRepartidor.precioCents, precio: usd(s.sinRepartidor.precioCents), programar: s.sinRepartidor.programar, ventanaMin: s.sinRepartidor.ventanaMin, hastaDia: new Intl.DateTimeFormat("en-CA", { timeZone: zonaBuena(zonas.tz) }).format(new Date(s.sinRepartidor.hastaDia)) } };
}
/* 9w-12i2 (B5) · Por qué cancelar es gratis ahora y lo que costará después (las cifras y la hora, del servidor). */
function porQueGratis(c: SeguimientoMandao["cancelar"], z: Zonas): Bi | null {
  if (!c.se || c.cargoCents || !c.gratis || !c.cargoLuegoCents) return null;
  const luego = usd(c.cargoLuegoCents);
  if (c.gratis === "minutos" && c.gratisHasta) {
    const h = (loc: string) => EN(c.gratisHasta!, { hour: "numeric", minute: "2-digit", hour12: true }, loc, z) + conSigla(c.gratisHasta!, z);
    return { es: `Un repartidor ya lo aceptó. Cancelar es gratis hasta las ${h("es-US")}; después cuesta ${luego}, entero para el repartidor.`,
      en: `A driver already accepted. Canceling is free until ${h("en-US")}; after that it costs ${luego}, all for the driver.` };
  }
  return { es: `Un repartidor ya lo aceptó, pero todavía no va hacia la recogida: cancelar es gratis. Cuando vaya en camino, cuesta ${luego}, entero para el repartidor.`,
    en: `A driver already accepted, but isn't heading to the pickup yet: canceling is free. Once they're on the way, it costs ${luego}, all for the driver.` };
}

/* La hora de la ciudad del viaje (`tz`, del servidor): «2026-12-06» y 12 → de 12:00 a 14:00 de ese día allí, en UTC. Sirve a la app y al link.
   Sin `tz` (un número que no es suyo, que después no programa nada) vale la de la casa. */
/* Revisión de 9w-12j1 · `minutos`: el largo de la ventana (de fábrica 2 horas). «Programarlo» lo pasa con su tope de Configuración
   (mandao_programar_ventana_max_min): con el tope por debajo de 120 la hoja mandaba siempre 2 horas y la base las rechazaba todas (no se podía programar). */
export function ventanaISO(dia: string, hora: number, minutos = 120, tz: string | undefined = undefined): { desde: string; hasta: string } | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dia) || !Number.isInteger(hora) || hora < 6 || hora > 20 || !Number.isInteger(minutos) || minutos < 15 || minutos > 120) return null;
  const aUtc = (h: number, mi = 0) => instanteEn(dia, h * 60 + mi, zonaBuena(tz)).toISOString();
  return { desde: aUtc(hora), hasta: aUtc(hora + Math.floor(minutos / 60), minutos % 60) };
}
