"use client";
/* Pre-estimados, presupuestos y piezas en el panel (4e, C-2a). El diseño no trae esta pantalla (plan §1 hueco #3: respuesta
   estructurada): se compone con los bloques del panel. Lo que el negocio manda es lo que el cliente ve en su solicitud
   (neg-auto-pre.js / neg-hogar-pre.js › stVals): rango, qué incluye, qué puede cambiarlo y su respuesta. */
import { rangoCot } from "@/lib/oficios-texto";
import type { PanelBloqueT as Bloque, PanelFila as Fila } from "@tolatino/ui";
import { centavosDe, enteroDe, leerDinero, leerEntero, malEscrito, noSiMal, tecleo, textoDeCentavos, usd, cajaDinero, cajaCantidad } from "@/lib/dinero-comun";
import type { EmFila, SolFila, SolRespondida } from "@/lib/solicitudes";
import type { DirVista, LugarVista } from "@/lib/lugar-auto";
import { LL_PREF_ETIQ, type LlPref, PZ_COND, PZ_COND_ETIQ, PZ_DIAS, PZ_GAR_MAX, PZ_LADO_ETIQ, PZ_NOTA_MAX, PZ_PRECIO_MAX, FLOTA_CADA_ETIQ, FLOTA_TIPO_ETIQ, formaPz, type PzCond, type PzLado } from "@/lib/solicitudes-comun";
import { emergenciaAceptar, solicitudResponder, solicitudesRespondidasMas } from "./acciones-solicitudes";
import type { Ctx, Editor } from "./Panel";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { cabezaDe } from "./con-nombre";

type Sec = { blocks: (Bloque | null)[]; ed: Editor | null };
const LIGHTS = (es: unknown): Record<string, string> => { const E2 = (a: string, b: string) => dosIdiomas(es, a, b); return { ce: E2("Check engine", "Check engine"), bat: E2("Batería", "Battery"), temp: E2("Temperatura", "Temperature"), abs: E2("Frenos o ABS", "Brakes or ABS"), oil: E2("Aceite", "Oil"), tpms: E2("Presión de gomas", "Tire pressure") }; };
const AREAS = (es: unknown): Record<string, string> => { const E2 = (a: string, b: string) => dosIdiomas(es, a, b); return { cocina: E2("Cocina", "Kitchen"), bano: E2("Baño", "Bathroom"), sotano: E2("Sótano", "Basement"), cuarto: E2("Cuarto", "Bedroom"), sala: E2("Sala", "Living room"), afuera: E2("Afuera", "Outside"), toda: E2("Toda la casa", "Whole house") }; };
/* Dólares escritos → centavos: vacío = 0 (cada formulario dice si falta); mal escrito = NaN, y no se manda. */
const cents = (s: string) => centavosDe(s, 0);
const money = (c: number) => `$${Math.round(c / 100).toLocaleString("en-US")}`;

const money2 = (c: number) => usd(c);
/* C-2a · Dólares escritos → centavos enteros (la regla única de la pieza pide enteros; el servidor y la base la vuelven a revisar). */
const centsExact = (s: string) => centavosDe(s, 0);
const entero = (s: string) => { const n = enteroDe(s); return n <= 99_999 ? n : null; };

/* La casa de una cita o de una solicitud, como la mandó el servidor (lib/lugar-auto.ts direccionCita): completa, o la zona y las millas. */
export function dirTexto(c: Ctx, d: DirVista): string {
  const { E2 } = c;
  return d.exacto ? `${d.dir}${d.ref ? ` · ${d.ref}` : ""}${d.millas != null ? ` · ${d.millas} mi` : ""}` : d.millas != null ? `${E2("Zona aproximada", "Approximate area")} · ${d.millas} mi` : E2("La dirección se ve al confirmar", "The address shows once you confirm");
}
export function solicitudFila(c: Ctx, x: SolFila): Fila {
  const { E2, es } = c, pz = x.mode === "pz";
  const detalle = pz ? [x.pieza ? (x.n && x.n > 1 ? `${x.n} × ${x.pieza}` : x.pieza) : x.pieza, x.veh].filter(Boolean).join(" · ") : `${es ? x.svc.es : x.svc.en || x.svc.es}${x.veh ? ` · ${x.veh}` : x.hogar && x.millas != null ? ` · ${E2("Zona aproximada", "Approximate area")} · ${x.millas} mi` : ""}`;
  return { key: x.numero, icon: pz ? "bag" : x.mode === "tr" ? "truck" : x.mode === "pq" ? "dollar" : "image", t: `${pz ? E2("Pieza", "Part") : x.mode === "tr" ? E2("Traslado", "Transport") : x.mode === "pq" ? E2("Presupuesto", "Quote") : E2("Pre-estimado", "Pre-estimate")} #${x.numero}`,
    s: `${x.quien} · ${detalle} · ${E2("responde antes del ", "reply by ")}${es ? x.vence.es : x.vence.en}`,
    tag: pz ? E2("ESPERA TU RESPUESTA", "AWAITING YOUR REPLY") : E2("ESPERA TU RANGO", "AWAITING RANGE"), tone: "action", chev: true, onClick: () => c.det(`sol:${x.numero}`) };
}

/* Lo que este negocio respondió, con el precio de la pieza o el rango, para el detalle y para «Respondidas». */
type Reply = NonNullable<SolRespondida["reply"]>;
const partesReply = (c: Ctx, st: string, r: Reply | null): string[] => {
  const { E2 } = c;
  if (st === "ten" || st === "con") {
    const cond = r?.cond ? PZ_COND_ETIQ[r.cond as PzCond] : null;
    return [r?.precio != null ? money2(r.precio) : null, cond ? (c.es ? cond.es : cond.en) : null, r?.gar != null ? (r.gar ? E2(`garantía ${r.gar} días`, `${r.gar}-day warranty`) : E2("sin garantía", "no warranty")) : null,
      st === "con" && r?.dias != null ? E2(`en ${r.dias} días`, `in ${r.dias} days`) : null].filter((z): z is string => !!z);
  }
  return r?.lo ? [rangoCot(r.lo, r.hi ?? r.lo)] : [];
};
const resumenReply = (c: Ctx, st: string, r: Reply | null): string => partesReply(c, st, r).join(" · ");

/* C-2b · Las filas de un traslado para el negocio. Sin cita confirmada: la zona aproximada del origen y las millas hasta ella, la zona aproximada del destino y las
   millas del recorrido «en línea recta»; nunca la dirección. Con la cita confirmada (lugar exacto): los dos lugares tal cual. */
function trFilas(c: Ctx, l: LugarVista, t: { fecha: string; enc: boolean; rueda: boolean } | null): { k: string; v: string }[] {
  const { E2, es } = c, mi = (n: number | null) => (n != null ? `${n} mi` : "");
  const si = E2("Sí", "Yes"), no = E2("No", "No"), aprox = E2("Zona aproximada", "Approximate area"), recto = (n: number | null) => (n != null ? E2(`${n} mi en línea recta`, `${n} mi in a straight line`) : "");
  const filas: { k: string; v: string }[] = l.exacto
    ? [{ k: E2("RECOGER", "PICK UP"), v: `${l.texto}${l.ref ? ` · ${l.ref}` : ""}` }, ...(l.dest ? [{ k: E2("ENTREGAR", "DELIVER"), v: l.dest }] : []), ...(l.ruta != null ? [{ k: E2("RECORRIDO", "DISTANCE"), v: recto(l.ruta) }] : [])]
    : [{ k: E2("RECOGER", "PICK UP"), v: l.millas != null ? `${aprox} · ${E2(`${mi(l.millas)} hasta ahí`, `${mi(l.millas)} away`)}` : E2("La dirección se ve al confirmar", "The address shows once you confirm") },
      ...(l.destZona ? [{ k: E2("ENTREGAR", "DELIVER"), v: `${aprox} · ${E2("la dirección se ve al confirmar", "the address shows once you confirm")}` }] : []),
      ...(l.ruta != null ? [{ k: E2("RECORRIDO", "DISTANCE"), v: recto(l.ruta) }] : [])];
  if (t) filas.push({ k: E2("FECHA DESEADA", "WANTED DATE"), v: new Date(`${t.fecha}T12:00:00Z`).toLocaleDateString(es ? "es-US" : "en-US", { timeZone: "UTC", weekday: "short", month: "short", day: "numeric", year: "numeric" }) },
    { k: E2("¿ENCIENDE?", "DOES IT START?"), v: t.enc ? si : no }, { k: E2("¿RUEDA?", "DOES IT ROLL?"), v: t.rueda ? si : no });
  return filas;
}

const SOL_LIMPIA = { solQ: undefined, solLo: undefined, solHi: undefined, solInc: undefined, solChg: undefined, solN: undefined, solV: undefined, solD: undefined, solT: undefined, solI: undefined };

export function solicitudDetalle(c: Ctx): Sec {
  if (c.ruta.det?.startsWith("sol:E-")) return emergenciaDetalle(c);
  const { E2, es } = c, x = c.citas?.solDet;
  if (!x) return { blocks: [{ type: "head", t: E2("Solicitud no encontrada", "Request not found"), onBack: c.closeDet }, { type: "empty", icon: "image", t: E2("Esa solicitud no existe", "That request does not exist"), s: E2("Puede ser de otro negocio.", "It may belong to another business.") }], ed: null };
  const nm = (b: { es: string; en: string }) => (es ? b.es : b.en || b.es), f = x.form, tr = x.mode === "tr", pq = x.mode === "pq" || tr, pz = x.mode === "pz", auto = c.d.cat === "NEG-AUTO";
  const tipo = pz ? E2("PIEZA", "PART") : tr ? E2("TRASLADO", "TRANSPORT") : f.flota ? E2("FLOTA", "FLEET") : pq ? E2("PRESUPUESTO", "QUOTE") : E2("PRE-ESTIMADO CON FOTOS", "PRE-ESTIMATE FROM PHOTOS");
  const r = x.reply ?? null;
  // Lo que el negocio respondió (su propia respuesta), igual con el destino vivo o cerrado.
  const mia: Bloque | null = x.st === "sent" ? null : { type: "note", tone: x.st === "no" || x.st === "closed" || x.st === "lost" || x.st === "cancelled" || x.st === "expired" ? "info" : "ok", icon: "check",
    t: x.st === "no" ? (pz ? E2("Respondiste que no la tienes.", "You replied you don’t have it.") : E2("Respondiste que no lo haces.", "You replied you don’t do it."))
      : x.st === "expired" ? E2("Pasó el plazo sin respuesta.", "The time passed without a reply.")
        : x.st === "closed" || x.st === "lost" || x.st === "cancelled" ? E2("Esta solicitud ya se cerró.", "This request is already closed.")
          : `${x.st === "see" ? E2("Respondiste: hay que verlo", "You replied: needs an inspection") : x.st === "ten" ? E2("Respondiste: la tienes", "You replied: you have it") : x.st === "con" ? E2("Respondiste: la consigues", "You replied: you can get it") : x.st === "used" ? E2("Tu respuesta", "Your reply") : E2("Mandaste el rango", "You sent the range")} ${resumenReply(c, x.st, r)}${x.st === "used" ? (pz ? E2(" · la apartó con él", " · they held it with you") : E2(" · reservó con él", " · they booked with it")) : ""}.${x.st === "see" && auto ? E2(" Se cierra con el diagnóstico en tu taller.", " It is settled with the diagnosis at your shop.") : ""}` };
  // Un destino que ya no está vivo (cerrado, vencido o cancelado): solo el estado, el número, la fecha y su propia respuesta; nada de la persona.
  if (!x.vivo) {
    // «Vencida»: el plazo o el precio de su respuesta ya pasó (la solicitud no se cerró por otra causa); «Cerrada»: la cerró la persona, el equipo o se eligió otro negocio.
    const venc = ["sent", "rng", "see", "ten", "con", "expired"].includes(x.st);
    const st = venc ? E2("Vencida", "Expired") : x.st === "no" ? E2("Dijiste que no", "You said no") : E2("Cerrada", "Closed");
    // Cerrada por otra causa: lo que él contestó va en la ficha (su precio y su mensaje).
    const dije = x.st === "closed" || x.st === "lost" || x.st === "cancelled" ? [...partesReply(c, pz && r?.precio != null ? (r.dias != null ? "con" : "ten") : x.st, r), r?.nota].filter(Boolean).join(" · ") : "";
    return { blocks: [
      { type: "head", eye: tipo, t: `#${x.numero}`, s: nm(x.svc), onBack: c.closeDet },
      { type: "kv", items: [{ k: E2("ESTADO", "STATUS"), v: st }, { k: E2("NÚMERO", "NUMBER"), v: x.numero }, { k: E2("PLAZO", "DEADLINE"), v: es ? x.vence.es : x.vence.en }, ...(dije ? [{ k: E2("TU RESPUESTA", "YOUR REPLY"), v: dije }] : [])] },
      { type: "note", tone: "info", icon: "info", t: venc ? (x.st === "sent" || x.st === "expired" ? E2("Esta solicitud ya venció.", "This request has expired.") : E2("Tu respuesta ya venció.", "Your reply has expired.")) : E2("Esta solicitud ya se cerró.", "This request is already closed.") },
      x.st === "closed" || x.st === "lost" || x.st === "cancelled" ? null : mia,
    ], ed: null };
  }
  const lado = f.lado ? PZ_LADO_ETIQ[f.lado as PzLado] : null;
  const out: (Bloque | null)[] = [
    cabezaDe(c, x.quien, x.numero, { type: "head", eye: `${tipo} · ${x.quien.toUpperCase()}`, t: `#${x.numero}`, s: `${nm(x.svc)}${(pq || pz) && x.otros > 0 ? E2(` · lo pidió a ${x.otros + 1} negocios`, ` · sent to ${x.otros + 1} businesses`) : ""}`, onBack: c.closeDet }),
    { type: "kv", items: [
      { k: E2("CLIENTE", "CLIENT"), v: x.quien },
      ...(f.veh ? [{ k: E2("VEHÍCULO", "VEHICLE"), v: `${f.veh.t}${f.veh.mi ? ` · ${f.veh.mi.toLocaleString("en-US")} mi` : ""}` }] : []),
      // C-2b · Llantas por medida: «4 llantas · 225/65R17 · Nueva» (la medida y la cantidad las validó el servidor al guardar la solicitud).
      ...(pz && f.llanta ? [{ k: E2("LLANTAS", "TIRES"), v: `${E2(`${f.llanta.n} ${f.llanta.n === 1 ? "llanta" : "llantas"}`, `${f.llanta.n} ${f.llanta.n === 1 ? "tire" : "tires"}`)} · ${f.llanta.medida} · ${nm(LL_PREF_ETIQ[f.llanta.pref as LlPref] ?? LL_PREF_ETIQ.cualquiera)}` }] : []),
      ...(pz && f.pieza && !f.llanta ? [{ k: E2("PIEZA", "PART"), v: f.pieza }] : []), ...(pz && f.parte ? [{ k: E2("NÚMERO DE PARTE", "PART NUMBER"), v: f.parte }] : []),
      ...(pz && lado ? [{ k: E2("LADO", "SIDE"), v: nm(lado) }] : []),
      // B3 · placa y VIN del vehículo ligado (solo si el perfil los pide y el destino sigue vivo), «va por seguro» y las respuestas a las preguntas del servicio.
      ...(f.placa ? [{ k: E2("PLACA", "PLATE"), v: f.placa }] : []), ...(f.vin ? [{ k: "VIN", v: f.vin }] : []),
      ...(f.seguro != null ? [{ k: E2("VA POR SEGURO", "INSURANCE CLAIM"), v: f.seguro ? E2("Sí", "Yes") : E2("No", "No") }] : []),
      ...(f.resp ?? []).map((r) => ({ k: nm(r.q), v: r.a })),
      ...(x.casa ? [{ k: E2("CASA", "HOME"), v: dirTexto(c, x.casa) }] : []),
      // Auto C1 · A domicilio: dónde está el carro, como en la cita (exacto con la cita confirmada; antes, la zona y las millas).
      // C-2b · Traslado: recoger y entregar (zona aproximada y millas antes de la cita confirmada; los dos lugares exactos con ella), el recorrido en línea recta,
      // la fecha deseada, si enciende y si rueda. Una flota: cuántos vehículos, de qué tipos y cada cuánto.
      ...(tr && x.lugar ? trFilas(c, x.lugar, f.tr ?? null) : []),
      ...(f.flota ? [{ k: E2("VEHÍCULOS", "VEHICLES"), v: String(f.flota.n) }, { k: E2("TIPOS", "TYPES"), v: f.flota.tipos.map((t) => nm(FLOTA_TIPO_ETIQ[t])).join(", ") }, { k: E2("CADA CUÁNTO", "HOW OFTEN"), v: nm(FLOTA_CADA_ETIQ[f.flota.cada]) }] : []),
      ...(x.lugar && !tr ? [{ k: E2("DÓNDE ESTÁ EL CARRO", "WHERE THE CAR IS"), v: x.lugar.exacto ? `${x.lugar.texto}${x.lugar.ref ? ` · ${x.lugar.ref}` : ""}` : x.lugar.millas != null ? `${E2("Zona aproximada", "Approximate area")} · ${x.lugar.millas} mi` : E2("La dirección se ve al confirmar", "The address shows once you confirm") }] : []),
      ...(f.area ? [{ k: E2("DÓNDE", "WHERE"), v: (AREAS(es)[f.area] ?? f.area) }] : []),
      ...(f.areas?.length ? [{ k: E2("DÓNDE", "WHERE"), v: f.areas.map((k) => (k === "techo" ? E2("Techo", "Roof") : AREAS(es)[k] ?? k)).join(" · ") }] : []),
      ...(f.medidas ? [{ k: E2("MEDIDAS", "MEASUREMENTS"), v: f.medidas }] : []),
      ...(f.luces.length ? [{ k: E2("LUCES", "LIGHTS"), v: f.luces.map((k) => (LIGHTS(es)[k] ?? k)).join(" · ") }] : []),
      ...(f.code ? [{ k: E2("CÓDIGO", "CODE"), v: f.code }] : []),
      ...(f.marca || f.edad ? [{ k: E2("EQUIPO", "EQUIPMENT"), v: [f.marca, f.edad].filter(Boolean).join(" · ") }] : []),
      ...(pz || tr ? [] : [{ k: E2("PARA", "NEEDED"), v: f.cuando === "hoy" ? E2("Hoy", "Today") : f.cuando === "nada" ? E2("Sin prisa", "No rush") : E2("Esta semana", "This week") }]),
      { k: E2("RESPONDE ANTES DE", "REPLY BY"), v: es ? x.vence.es : x.vence.en },
    ] },
    f.nota ? { type: "note", tone: "ink", icon: "bubble", t: `«${f.nota}»` } : null,
    x.fotos.length ? { type: "photos", k: pz ? E2("FOTOS DE LA PIEZA", "PART PHOTOS") : E2("FOTOS DEL CLIENTE", "CLIENT PHOTOS"), cols: 3, items: x.fotos.map((u) => ({ bg: `url(${u})`, key: u, onClick: () => window.open(u, "_blank", "noopener") })) } : null,
  ];
  if (x.st !== "sent") { out.push(mia); return { blocks: out, ed: null }; }
  if (pz) return { blocks: [...out, ...respuestaPieza(c, x.numero, x.quien, !!f.llanta)], ed: null };
  // Lo escrito es de ESTA solicitud: al abrir otra, o al terminar, sus campos salen como vienen (la visita, con la que vio ese cliente).
  const ui: Record<string, unknown> = c.ui.solDe === x.numero ? c.ui : {}, pon = (p: Record<string, unknown>) => c.setUi((z) => ({ ...(z.solDe === x.numero ? {} : SOL_LIMPIA), solDe: x.numero, ...p }));
  const que = (ui.solQ as string | undefined) ?? "rng", lo = (ui.solLo as string | undefined) ?? "", hi = (ui.solHi as string | undefined) ?? "";
  const inc = (ui.solInc as string | undefined) ?? "", chg = (ui.solChg as string | undefined) ?? "", nota = (ui.solN as string | undefined) ?? "", vis = (ui.solV as string | undefined) ?? (x.vista != null ? textoDeCentavos(x.vista) : ""), dias = (ui.solD as string | undefined) ?? "";
  // La visita para medir es de Hogar: un negocio de Auto no la ve ni la manda (su cotización va al taller).
  const conVisita = pq && !auto;
  // H-2 · Sale con la visita que el cliente vio al pedirlo: se puede bajar, no subir (lo decide el servidor).
  const visTope = conVisita ? x.vista ?? null : null, visAlta = que !== "no" && visTope != null && cents(vis) > visTope;
  out.push({ type: "group", k: E2("TU RESPUESTA · LA VE EN SU SOLICITUD", "YOUR REPLY · SHOWN ON THEIR REQUEST") });
  out.push({ type: "chips", items: ([["rng", E2("Mandar un rango", "Send a range")], ["see", E2("Hay que verlo", "Needs an inspection")], ["no", E2("No lo hacemos", "We don’t do it")]] as const).map(([k, l]) => ({ l, v: que === k ? "selected" : "filter", onClick: () => pon({ solQ: k }) })) });
  if (que !== "no") {
    out.push(cajaDinero(E2, { k: E2("DESDE · DÓLARES", "FROM · DOLLARS"), val: lo, cero: false, ph: "180", onChange: (v) => pon({ solLo: v, solT: true }) }));
    out.push(cajaDinero(E2, { k: E2("HASTA · DÓLARES", "TO · DOLLARS"), val: hi, cero: false, ph: "260", onChange: (v) => pon({ solHi: v, solT: true }) }));
    if (que === "rng") out.push({ type: "field", area: true, rows: 3, max: 600, k: E2("LO QUE INCLUYE · UNA COSA POR LÍNEA", "WHAT IT COVERS · ONE PER LINE"), val: inc, ph: tr ? E2("Grúa de plataforma\nSeguro durante el traslado", "Flatbed truck\nInsurance during transport") : f.flota ? E2("Cambio de aceite y filtro\nRevisión de 21 puntos", "Oil and filter change\n21-point inspection") : x.hogar ? E2("Mano de obra\nMateriales", "Labor\nMaterials") : auto ? E2("Pastillas delanteras\nMano de obra", "Front pads\nLabor") : E2("Parcho y masilla\nMano de obra", "Patch and joint compound\nLabor"), onChange: (v) => pon({ solInc: v.slice(0, 600) }) });
    out.push({ type: "field", area: true, rows: 3, max: 600, k: E2("LO QUE PUEDE CAMBIARLO · UNA POR LÍNEA", "WHAT CAN CHANGE IT · ONE PER LINE"), val: chg, ph: tr ? E2("Si el carro no rueda al recogerlo", "If the car does not roll at pickup") : f.flota ? E2("Si algún vehículo necesita más que el servicio básico", "If a vehicle needs more than the basic service") : x.hogar ? E2("Si hay daño que no se ve en las fotos", "If there is damage the photos do not show") : auto ? E2("Si los discos están bajo la medida mínima", "If the rotors are under minimum thickness") : E2("Si hay humedad detrás de la pared", "If there is moisture behind the wall"), onChange: (v) => pon({ solChg: v.slice(0, 600) }) });
    if (conVisita) out.push(cajaDinero(E2, { k: E2("VISITA PARA MEDIR · DÓLARES (0 = SIN CARGO)", "MEASURING VISIT · DOLLARS (0 = NO CHARGE)"), val: vis, cero: true, ph: visTope != null ? textoDeCentavos(visTope) : "0", onChange: (v) => pon({ solV: v }) }));
    if (visTope != null) out.push({ type: "note", tone: visAlta ? "warn" : "info", icon: "info", t: visTope === 0 ? E2("El cliente vio «Sin cargo de visita» al pedírtelo: no puedes cobrarla.", "The customer saw “No visit charge” when they asked: you cannot charge for it.")
      : E2(`El cliente vio ${usd(visTope)} al pedírtelo. Puedes bajarla, no subirla.`, `The customer saw ${usd(visTope)} when they asked. You can lower it, not raise it.`) });
    // HGR-40 · El depósito de una visita cotizada nunca pasa de lo que cuesta (depositoDe con conVisitaCot): sin cargo, no se cobra ninguno. Con precio, se cobra al reservar y se descuenta.
    if (conVisita && x.pideDep && vis !== "" && !visAlta) out.push({ type: "note", tone: "info", icon: "card", t: cents(vis) ? E2(`Tu depósito se cobra igual al reservar, hasta ${usd(cents(vis))}: se descuenta de lo que pague.`, `Your deposit is still charged at booking, up to ${usd(cents(vis))}: it comes off what they pay.`)
      : E2("Sin cargo de visita, esta reserva no lleva depósito: nunca pasa de lo que cuesta la visita.", "With no visit charge, this booking has no deposit: it is never more than what the visit costs.") });
    out.push({ type: "field", k: E2("CUÁNTO TARDA · OPCIONAL", "HOW LONG IT TAKES · OPTIONAL"), val: dias, ph: tr ? E2("Ej.: 1–2 días", "E.g. 1–2 days") : E2("Ej.: 2–3 horas o 3–5 días", "E.g. 2–3 hours or 3–5 days"), max: 20, onChange: (v) => pon({ solD: v.slice(0, 20) }) });
  }
  out.push({ type: "field", area: true, rows: 3, max: 300, k: E2("TU MENSAJE · OPCIONAL", "YOUR MESSAGE · OPTIONAL"), val: nota, count: `${nota.length}/300`, ph: que === "see" ? auto ? E2("Con las fotos no puedo decirte bien. Hay que ponerlo en el elevador.", "I cannot tell from the photos. It needs to go on the lift.") : E2("Con las fotos no puedo decirte bien. Hay que verlo en la casa.", "I cannot tell from the photos. I need to see it at the home.") : que === "no" ? E2("No hacemos ese trabajo.", "We don’t do that job.") : tr ? E2("Lo recojo en la fecha que pediste. Si pones el mismo número arriba y abajo, es precio cerrado.", "I pick it up on the date you asked. Same amount in both fields means a fixed price.") : f.flota ? E2("Ese rango es para lo que pediste. Te confirmo el precio al ver los vehículos.", "That range covers what you asked for. I confirm the price once I see the vehicles.") : E2("Por las fotos, sale en ese rango. Te lo confirmo antes de tocar nada.", "From the photos it falls in that range. I confirm before touching anything."), onChange: (v) => pon({ solN: v.slice(0, 300) }) });
  const L = (t: string) => t.split("\n").map((z) => z.trim()).filter(Boolean);
  const malo = que !== "no" && (!cents(lo) || cents(hi) < cents(lo));
  // El aviso sale al intentar mandar o cuando ya se tocó el desde o el hasta; el formulario vacío no empieza con un aviso.
  const avisa = malo && (!!ui.solI || !!ui.solT);
  out.push({ type: "note", tone: avisa ? "warn" : "info", t: avisa ? E2("Pon desde y hasta (el «hasta» no puede ser menor).", "Enter from and to (“to” cannot be lower).")
    : que === "rng" && tr ? E2("Pon un rango, o el mismo número arriba y abajo para un precio cerrado. La dirección exacta la ves cuando el cliente confirme.", "Enter a range, or the same amount in both for a fixed price. You see the exact address when the client confirms.")
    : que === "rng" ? E2("Es un rango, no un precio final. El precio real va en el estimado, después de verlo; nada se hace ni se cobra sin su OK.", "It is a range, not a final price. The real price goes in the estimate after you see it; nothing is done or charged without their OK.")
      : que === "see" ? (auto ? E2("El cliente ve el rango amplio y puede reservar el diagnóstico en tu taller.", "The client sees the wide range and can book the diagnosis at your shop.") : E2("El cliente ve el rango amplio y puede reservar el diagnóstico o la visita.", "The client sees the wide range and can book the diagnosis or visit.")) : E2("Le decimos al cliente que no haces este trabajo. Si otros negocios de la ciudad lo hacen, se los enseñamos.", "We tell the client you do not do this job. If other businesses in the city do it, we show them.") });
  out.push({ type: "acts", items: [{ l: E2("Mandar respuesta", "Send reply"), v: "primary", icon: "check", off: c.pending || visAlta,
    onClick: () => malo ? pon({ solI: true }) : c.run(() => (que === "no" ? null : noSiMal([lo, leerDinero], [hi, leerDinero], [conVisita ? vis : "", leerDinero])) ?? solicitudResponder(c.d.id, x.numero, { que, lo: cents(lo) || 0, hi: cents(hi) || 0, inc: L(inc), chg: L(chg), nota, visita: que !== "no" && conVisita && vis.trim() !== "" ? cents(vis) : null, dias: dias || null }),
      E2(`${x.quien.split(" ")[0]} ya tiene tu respuesta.`, `${x.quien.split(" ")[0]} has your reply.`), () => pon(SOL_LIMPIA)) }] });
  return { blocks: out, ed: null };
}

/* C-2a · Responder una pieza: «la tengo», «la consigo en N días» o «no la tengo». Precio exacto, condición, garantía en días y nota, con los mismos
   topes de la regla única (lib/solicitudes-comun.ts); el servidor y la base los revisan otra vez y su mensaje sale en pantalla. */
function respuestaPieza(c: Ctx, numero: string, quien: string, llanta = false): Bloque[] {
  const { E2, es } = c, ui = c.ui;
  const que = (ui.pzQ as string | undefined) ?? "ten", precioT = (ui.pzP as string | undefined) ?? "", cond = ((ui.pzC as string | undefined) ?? "nueva") as PzCond;
  const garT = (ui.pzG as string | undefined) ?? "", diasT = (ui.pzD as string | undefined) ?? "", nota = (ui.pzN as string | undefined) ?? "";
  const precio = centsExact(precioT), gar = entero(garT), dias = entero(diasT), con = que === "con", sin = que === "no";
  const resp = sin ? (nota ? { nota } : null) : { precio, cond, gar: gar ?? -1, ...(con ? { dias: dias ?? -1 } : {}), ...(nota ? { nota } : {}) };
  // Cada aviso lleva su campo: sale al intentar mandar (pzI) o cuando ese campo ya se tocó (pzT); el formulario vacío no empieza con un aviso.
  const tocados = (ui.pzT as string | undefined) ?? "", intento = !!ui.pzI;
  const faltaDe = sin ? null
    : !(precio >= 1 && precio <= PZ_PRECIO_MAX) ? ["P", E2(`Pon el precio exacto: más de cero y hasta ${usd(PZ_PRECIO_MAX)}.`, `Enter the exact price: above zero and up to ${usd(PZ_PRECIO_MAX)}.`)] as const
      : gar == null || gar > PZ_GAR_MAX ? ["G", E2(`La garantía va de 0 a ${PZ_GAR_MAX.toLocaleString("en-US")} días (0 = sin garantía).`, `The warranty goes from 0 to ${PZ_GAR_MAX.toLocaleString("en-US")} days (0 = none).`)] as const
        : con && (dias == null || dias < PZ_DIAS.min || dias > PZ_DIAS.max) ? ["D", E2(`Los días para conseguirla van de ${PZ_DIAS.min} a ${PZ_DIAS.max}.`, `Days to get it go from ${PZ_DIAS.min} to ${PZ_DIAS.max}.`)] as const : null;
  const falta = faltaDe && (intento || tocados.includes(faltaDe[0])) ? faltaDe[1] : null;
  const malo = !!faltaDe || !formaPz(que, resp);
  const out: Bloque[] = [
    { type: "group", k: E2("TU RESPUESTA · LA VE EN SU SOLICITUD", "YOUR REPLY · SHOWN ON THEIR REQUEST") },
    { type: "chips", items: ([["ten", E2("La tengo", "I have it")], ["con", E2("La consigo", "I can get it")], ["no", E2("No la tengo", "I don’t have it")]] as const).map(([k, l]) => ({ l, v: que === k ? "selected" : "filter", onClick: () => c.setUi({ pzQ: k }) })) },
  ];
  if (!sin) {
    out.push(cajaDinero(E2, { k: llanta ? E2("PRECIO POR LLANTA INSTALADA · DÓLARES", "PRICE PER INSTALLED TIRE · DOLLARS") : E2("PRECIO EXACTO · DÓLARES", "EXACT PRICE · DOLLARS"), val: precioT, cero: false, ph: "85.00", onChange: (v) => c.setUi({ pzP: v, pzT: tocados.includes("P") ? tocados : `${tocados}P` }) }));
    out.push({ type: "chips", k: E2("CONDICIÓN", "CONDITION"), items: PZ_COND.map((k) => ({ l: es ? PZ_COND_ETIQ[k].es : PZ_COND_ETIQ[k].en, v: cond === k ? "selected" : "filter", onClick: () => c.setUi({ pzC: k }) })) });
    out.push(cajaCantidad(E2, { k: E2("GARANTÍA · DÍAS", "WARRANTY · DAYS"), val: garT, decimales: 0, cero: false, ph: "30", onChange: (v) => c.setUi({ pzG: v, pzT: tocados.includes("G") ? tocados : `${tocados}G` }) }));
    if (con) out.push(cajaCantidad(E2, { k: E2("DÍAS PARA CONSEGUIRLA", "DAYS TO GET IT"), val: diasT, decimales: 0, cero: false, ph: "3", onChange: (v) => c.setUi({ pzD: v, pzT: tocados.includes("D") ? tocados : `${tocados}D` }) }));
  }
  out.push({ type: "field", area: true, rows: 3, max: PZ_NOTA_MAX, k: E2("TU MENSAJE · OPCIONAL", "YOUR MESSAGE · OPTIONAL"), val: nota, count: `${nota.length}/${PZ_NOTA_MAX}`, ph: sin ? E2("Esa no la manejamos.", "We don’t carry that one.") : E2("Es la original; te la aparto con gusto.", "It is the original; happy to hold it for you."), onChange: (v) => c.setUi({ pzN: v.slice(0, PZ_NOTA_MAX) }) });
  out.push({ type: "note", tone: falta ? "warn" : "info", icon: falta ? "warning" : "info", t: falta ?? (sin ? E2("El cliente ve que no la tienes y sigue con los otros negocios.", "The client sees you don’t have it and goes on with the other businesses.")
    : E2("El precio vale unas horas desde que respondes; con él, el cliente puede apartarla y recogerla en tu negocio. Se paga en caja.", "The price is good for a few hours after you reply; with it, the client can hold the part and pick it up at your business. It is paid at the register.")) });
  out.push({ type: "acts", items: [{ l: E2("Mandar respuesta", "Send reply"), v: "primary", icon: "check", off: c.pending,
    onClick: () => malo ? c.setUi({ pzI: true }) : c.run(() => solicitudResponder(c.d.id, numero, { que, pz: resp }),
      E2(`${quien.split(" ")[0]} ya tiene tu respuesta.`, `${quien.split(" ")[0]} has your reply.`), () => c.setUi({ pzQ: null, pzP: "", pzC: null, pzG: "", pzD: "", pzN: "", pzT: null, pzI: null })) }] });
  return out;
}

/* C-2a · Hoy › «Respondidas»: lo que este negocio ya contestó, lo más nuevo primero, con su estado; «Ver más» pide la página siguiente por cursor al servidor. */
export function hoyRespondidas(c: Ctx): Bloque[] {
  const { E2, es } = c, R = c.citas?.resp;
  if (!R) return [];
  const vistas = new Map<string, SolRespondida>();
  for (const x of [...R.filas, ...(((c.ui.respMas as SolRespondida[] | undefined) ?? []))]) if (!vistas.has(x.numero)) vistas.set(x.numero, x);
  const filas = [...vistas.values()], sigue = c.ui.respSig !== undefined ? (c.ui.respSig as string | null) : R.sigue;
  if (!filas.length) return [];
  const EST = { vista: E2("VISTA", "SEEN"), elegida: E2("ELEGIDA", "CHOSEN"), vencida: E2("VENCIDA", "EXPIRED"), cerrada: E2("CERRADA", "CLOSED"), no: E2("NO", "NO") };
  // Lo que el negocio respondió «no» tiene su propio rótulo (el servidor puede mandarlo como estado propio o como «cerrada» con el estado «no» del destino).
  const etiqueta = (x: SolRespondida) => ((x.estado as string) === "no" || x.st === "no" ? (x.mode === "pz" ? E2("NO LA TIENES", "YOU DON’T HAVE IT") : E2("NO LO HACES", "YOU DON’T DO IT")) : EST[x.estado]);
  const out: Bloque[] = [{ type: "group", k: E2("RESPONDIDAS", "ANSWERED") }, { type: "rows", items: filas.map((x): Fila => ({ key: `r${x.numero}`, icon: x.mode === "pz" ? "bag" : x.mode === "tr" ? "truck" : x.mode === "pq" ? "dollar" : "image",
    t: `${x.mode === "pz" ? E2("Pieza", "Part") : x.mode === "tr" ? E2("Traslado", "Transport") : x.mode === "pq" ? E2("Presupuesto", "Quote") : E2("Pre-estimado", "Pre-estimate")} #${x.numero}`,
    // Precio o rango a la derecha (corto); condición, garantía y días en el renglón de abajo, que sí baja de línea.
    s: [x.quien, es ? x.svc.es : x.svc.en || x.svc.es, es ? x.at.es : x.at.en, ...partesReply(c, x.st, x.reply).slice(1)].filter(Boolean).join(" · "), r: partesReply(c, x.st, x.reply)[0],
    chev: true,
    // 23 dic · En teléfono, el precio y la etiqueta van en su renglón, debajo: a la derecha le quitaban el ancho al título y lo partían a media palabra.
    ...(c.desk ? { tag: etiqueta(x), tone: x.estado === "elegida" ? "signal" : "neutral" } : { r: undefined, m: [partesReply(c, x.st, x.reply)[0], etiqueta(x)].filter(Boolean).join(" · "), mFg: x.estado === "elegida" ? "var(--tl-open-text)" : undefined }), onClick: () => c.det(`sol:${x.numero}`) })) }];
  if (sigue) out.push({ type: "acts", items: [{ l: E2("Ver más", "Show more"), v: "secondary", icon: "plus", off: c.pending,
    onClick: () => c.run(() => solicitudesRespondidasMas(c.d.id, sigue), undefined, (r: { filas?: SolRespondida[]; sigue?: string | null }) => c.setUi({ respMas: [...filas.filter((z) => !R.filas.some((q) => q.numero === z.numero)), ...(r?.filas ?? [])], respSig: r?.sigue ?? null })) }] });
  return out;
}

/* Emergencias 24/7 (plan §1 hueco #4: el diseño no trae esta pantalla del panel). Arriba en Hoy, en rojo, con lo que se
   necesita para decidir rápido; «Aceptar · salgo ahora» la toma si nadie la tomó antes (gana el primero). */
const EK = (es: unknown): Record<string, string> => { const E2 = (a: string, b: string) => dosIdiomas(es, a, b); return { "e:fuga": E2("Fuga que no para", "Leak that won’t stop"), "e:calef": E2("Sin calefacción", "No heat"), "e:luz": E2("Chispas o sin luz", "Sparks or no power"), "e:tapado": E2("Inodoro o drenaje desbordado", "Toilet or drain overflowing"), "e:cerrado": E2("Te quedaste afuera", "Locked out"), "e:tormenta": E2("Daño por tormenta", "Storm damage") }; };
/* El tipo de una urgencia: las de Auto («u:…») traen su nombre bilingüe del servidor (x.que); las de Hogar, el mapa EK. */
const tipoEm = (es: unknown, x: EmFila) => (x.ek.startsWith("u:") ? (es ? x.que.es : x.que.en || x.que.es) : (EK(es)[x.ek] ?? x.ek));
export function hoyEmergencias(c: Ctx): Bloque[] {
  const { E2, es } = c, L = c.citas?.em ?? [];
  return L.map((x: EmFila): Bloque => ({ type: "note", tone: "danger", icon: "warning", t: `${E2("EMERGENCIA", "EMERGENCY")} #${x.numero} · ${tipoEm(es, x)}${x.millas != null ? ` · ${x.millas} mi` : ""} · ${E2(`quedan ${x.min} min`, `${x.min} min left`)}. ${E2("El primero que acepta la toma.", "First to accept takes it.")}`,
    cta: E2("Ver y aceptar", "View and accept"), onCta: () => c.det(`sol:${x.numero}`) }));
}
export function emergenciaDetalle(c: Ctx): Sec {
  const { E2, es } = c, x = c.citas?.emDet;
  if (!x) return { blocks: [{ type: "head", t: E2("Emergencia no encontrada", "Emergency not found"), onBack: c.closeDet }, { type: "empty", icon: "warning", t: E2("Esa emergencia no es para ti", "That emergency is not for you"), s: E2("Solo la ven los negocios a los que se mandó.", "Only the businesses it was sent to see it.") }], ed: null };
  const auto = x.rubro === "auto";
  const cierre: Bloque = { type: "note", tone: x.st === "taken" ? "ok" : "info", t: x.dejo === "cancelled" || x.dejo === "address" ? E2("Cancelaste esta urgencia. Ya no te vuelve a salir.", "You cancelled this emergency. It will not come to you again.") : x.dejo === "not_there" ? E2("El cliente dijo que no había llegado nadie y buscó a otro. No vayas.", "The customer said nobody had arrived and found someone else. Do not go.") : x.dejo ? E2("No llegaste a la hora y el cliente buscó a otro. No vayas.", "You did not make the time and the client found someone else. Do not go.") : x.cx ? E2("El cliente ya no la necesita. No vayas.", "The customer no longer needs it. Do not go.") : x.st === "cancelled" ? E2("El cliente ya no la necesita: la canceló.", "The customer no longer needs it: they cancelled it.") : x.st === "taken" ? E2("La tomaste tú.", "You took it.") : x.st === "lost" ? E2("Ya la tomó otro negocio.", "Another business took it.") : E2("Se cerró sin que nadie la tomara.", "It closed without anyone taking it.") };
  const verVisita: Bloque | null = x.cita ? { type: "acts", items: [{ l: E2("Ver la visita", "See the visit"), v: "secondary", icon: "calendar", onClick: () => c.det(`cita:${x.cita}`) }] } : null; // solo si la visita es de este negocio (lo dice el servidor)
  // S-103 · Ya no puede tomarla ni la tiene: su historial (qué pidieron, número, cuándo y en qué quedó); nada de la persona.
  if (!x.vivo) return { blocks: [
    { type: "head", eye: E2("EMERGENCIA", "EMERGENCY"), t: `#${x.numero}`, s: tipoEm(es, x), onBack: c.closeDet },
    { type: "kv", items: [{ k: E2("ESTADO", "STATUS"), v: E2("Cerrada", "Closed") }, { k: E2("QUÉ PIDIERON", "WHAT THEY ASKED FOR"), v: tipoEm(es, x) }, { k: E2("NÚMERO", "NUMBER"), v: x.numero }, { k: E2("TE LA MANDAMOS", "SENT TO YOU"), v: es ? x.fecha.es : x.fecha.en }] },
    cierre, verVisita,
  ], ed: null };
  const out: (Bloque | null)[] = [
    cabezaDe(c, x.quien, x.numero, { type: "head", eye: `${E2("EMERGENCIA", "EMERGENCY")} · ${x.quien.toUpperCase()}`, t: `#${x.numero}`, s: tipoEm(es, x), onBack: c.closeDet }),
    { type: "kv", items: [
      { k: E2("QUÉ PASA", "WHAT HAPPENED"), v: tipoEm(es, x) },
      ...(auto ? [
        { k: E2("DÓNDE ESTÁ EL CARRO", "WHERE THE CAR IS"), v: x.lugar?.exacto ? `${x.lugar.texto}${x.lugar.ref ? ` · ${x.lugar.ref}` : ""}` : x.lugar?.millas != null ? `${E2("Zona aproximada", "Approximate area")} · ${x.lugar.millas} mi` : E2("Zona aproximada", "Approximate area") },
        ...(x.veh ? [{ k: E2("VEHÍCULO", "VEHICLE"), v: x.veh }] : []),
        ...((x.dest ?? (x.lugar?.exacto ? x.lugar.dest : null)) ? [{ k: E2("A DÓNDE LO LLEVA", "TOW TO"), v: (x.dest ?? (x.lugar?.exacto ? x.lugar.dest : null)) as string }] : []),
      ] : [{ k: E2("CASA", "HOME"), v: x.casa ? `${x.casa}${x.millas != null ? ` · ${x.millas} mi` : ""}` : x.millas != null ? `${E2("Zona aproximada", "Approximate area")} · ${x.millas} mi` : E2("Zona aproximada", "Approximate area") }]),
      { k: E2("TU SALIDA", "YOUR CALL-OUT"), v: money2(x.salida) }, ...(x.acceso ? [{ k: E2("CÓMO ENTRAR", "ACCESS"), v: x.acceso }] : []), ...(x.resp ?? []).map((r) => ({ k: (es ? r.q.es : r.q.en || r.q.es).toUpperCase(), v: r.a })),
    ] },
    x.nota ? { type: "note", tone: "ink", icon: "bubble", t: `«${x.nota}»` } : null,
    x.fotos.length ? { type: "photos", k: E2("FOTOS", "PHOTOS"), cols: 3, items: x.fotos.map((u) => ({ bg: `url(${u})`, key: u, onClick: () => window.open(u, "_blank", "noopener") })) } : null,
  ];
  if (x.st === "sent" && x.vio) out.push({ type: "note", tone: "ink", icon: "dollar", t: E2(`Esa salida es la que vio el cliente al pedir: la visita se crea con ${money2(x.salida)}. Tu precio nuevo vale para las siguientes.`, `That call-out is the one the client saw when asking: the visit is created at ${money2(x.salida)}. Your new price applies to the next ones.`) });
  if (x.st === "sent") {
    out.push({ type: "note", tone: "danger", icon: "clock", t: E2(`Quedan ${x.min} min. Se mandó a varios negocios 24/7: el primero que acepta la toma. Al aceptar, el cliente ve tu nombre, tu salida y que vas en camino.`, `${x.min} min left. It went to several 24/7 businesses: the first to accept takes it. When you accept, the client sees your name, your call-out and that you are on the way.`) });
    out.push({ type: "acts", items: [{ l: E2("Aceptar · salgo ahora", "Accept · leaving now"), v: "primary", icon: "truck", off: c.pending, onClick: () => c.run(() => emergenciaAceptar(c.d.id, x.numero), E2("Es tuya. El cliente ya sabe que vas en camino.", "It is yours. The client knows you are on the way."), (r: { cita?: string }) => { if (r?.cita) c.det(`cita:${r.cita}`); }) }] });
  } else out.push(cierre);
  out.push(verVisita);
  return { blocks: out, ed: null };
}
