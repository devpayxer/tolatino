"use client";
/* Citas en el panel (Panel v2 · reqRow/detBlocks k='cita'): fila con Confirmar / Otra hora / No puedo; el detalle con lo
   que pidió (servicio, opciones, extras, para quién, nota y fotos), el depósito, el historial y lo que sigue (Llegó · en
   atención / No llegó / Terminada · cobrar; aceptar el cambio que pide el cliente); Clientes › Citas con filtros. */
import { abrirTelefono } from "@/lib/nativo/senal";
import { dePedido } from "@/lib/palabra-pedido";
import type { GarantiaDeAntes, NotaGarantia } from "@/lib/garantia-reclamo";
import { cubreTexto, fechaGarantia, textoGarantia } from "@/lib/garantia-texto";
import { direccionDe } from "@/app/_buscar/ir";
import type { AyudaCitaPanel, ayudasCitasNegocio } from "@/lib/ayuda-cita";
import { hayDelMes } from "@/lib/ayuda-plan-txt";
import { motivoAyuda, rubroMotivo, quiereAyuda } from "@/lib/ayuda-motivos";
import type { PanelBloqueT as Bloque, PanelFila as Fila } from "@tolatino/ui";
import type { CitaPanel, FilaCita, FiltroCita, citasLista } from "@/lib/citas-panel";
import { citaAsignar, citaSesion, citaVolver, citaAyudaResponder, citaCambioResponder, citaCancelar, citaHorasNuevas, citaListoAprox, citaCorregirFinal, citaLlamar, citaPagoMarcar, citaParaAsignar, citaParar, citaPasar, citaProponer, citaResponder, citaRetirar, citaRetirarEstimado } from "./acciones-citas";
import { VUELVE } from "@/lib/salud-proxima-comun";
import type { HorasNegocio, SalidasNegocio } from "@/lib/citas-negocio";
import { textoPanelCancelar } from "@/lib/devolucion-cancelar";
import { proPaso, totalMandar } from "./acciones-total";
import { mensajeResponder } from "./acciones-mensajes";
import { MOT_CAMBIO, MOT_CLIENTE, MOT_OFICINA, totalPro, usd, type MotCambio, type MotOficina } from "@/lib/pro-comun";
import type { NoPuedo, PasoPro, TotalVista } from "@/lib/total-escrito";
import { gobDe, type GobComo } from "@/lib/pro-camino";
import type { Ctx, Editor } from "./Panel";
import type { EmFila, SolFila, SolPanel, SolRespondida } from "@/lib/solicitudes";
import type { PlanPanelFila } from "@/lib/planes";
import { lineaCobro } from "@/lib/plan-cobro-texto";
import type { SeguridadCita } from "@/lib/seguridad-cita";
import { NoMeSientoSeguro } from "../(app)/cita/[num]/NoMeSientoSeguro";
import type { RentaFila, RentaVista } from "@/lib/rentas";
import type { ApartadoFila, ApartadoPanelVista } from "@/lib/apartados";
import { dirTexto, solicitudFila } from "./Solicitudes";
import { urgenciaCancelar } from "./Urgencias";
import type { PausaUrg } from "@/lib/urgencia-reclamo";
import { abrirEstimado, estimadoArmar, estimadoVista, loFinal, pagoMostrador } from "./Estimado";
import { uuid } from "@/lib/uuid";
import { antesDe, diasTxt, hastaEl, horasTxt } from "@/lib/plazo-txt";
import { fechaEn } from "@/lib/zona";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { cantidadTexto, precioCitaL, rangoCot, visitaCero } from "@/lib/oficios-texto";
import { cuentaTxt, faltaCon, pagaAlResponder, partePersona } from "@/lib/cita-cuenta";
import { tieneCobros } from "./cobros-permiso";
import { siNadieContesta, siNoContesta } from "@/lib/silencio-texto";
import { depVuelve, MOTIVOS_ENTRAR, type MotivoEntrar } from "@/lib/no-pude-entrar-texto";
import { subirFoto } from "@/lib/subir-foto";
import { COMO_PAGO, comoPagoL, type ComoPago } from "@/lib/pago-local";

export type CitasData = { urg?: PausaUrg; fila?: import("@/lib/salud-fila-comun").FilaConsultorio | null; espera?: { ymd: string; n: number }[]; apartados?: ApartadoFila[]; aptDet?: ApartadoPanelVista | null; aptGuarda?: import("@/lib/sin-recoger").Guarda | null; rentas?: RentaFila[]; rentaDet?: RentaVista | null; planes?: PlanPanelFila[]; em?: EmFila[]; emDet?: EmFila | null; sol?: SolFila[]; solDet?: SolPanel | null; resp?: { filas: SolRespondida[]; sigue: string | null }; vivas?: FilaCita[]; lista?: Awaited<ReturnType<typeof citasLista>>; f?: FiltroCita; q?: string; det?: CitaPanel | null; deAntes?: GarantiaDeAntes | null; seg?: SeguridadCita | null; salidas?: SalidasNegocio | null; ayuda?: AyudaCitaPanel | null; revisa?: boolean /* To'Latino revisa el anuncio de esta visita */; ayudas?: Awaited<ReturnType<typeof ayudasCitasNegocio>> };
type Sec = { blocks: (Bloque | null)[]; ed: Editor | null };
type Paso = "sehizo" | "nosehizo" | "confirmar" | "otra" | "nopuedo" | "llego" | "nollego" | "terminada" | "noseguro" | "recibido" | "camino" | "llegue" | "empezar" | "listo" | "entregado" | "nadie" | "deshacer";
export const hora = (m: number) => { m = ((Math.round(m) % 1440) + 1440) % 1440; const h = Math.floor(m / 60), mm = m % 60; return `${h % 12 || 12}:${String(mm).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`; };
import { centavosDe, leerDinero, leerDolares, leerEntero, malEscrito, noSiMal, numeroDe, tecleo, usd as money, cajaDinero, cajaCantidad } from "@/lib/dinero-comun";
import { cabezaDe, filaDe } from "./con-nombre";
const MDAY = (es: unknown): string[] => { const E2 = (a: string, b: string) => dosIdiomas(es, a, b); return [E2("Dom", "Sun"), E2("Lun", "Mon"), E2("Mar", "Tue"), E2("Mié", "Wed"), E2("Jue", "Thu"), E2("Vie", "Fri"), E2("Sáb", "Sat")]; };
const MES = (es: unknown): string[] => { const E2 = (a: string, b: string) => dosIdiomas(es, a, b); return [E2("ene", "Jan"), E2("feb", "Feb"), E2("mar", "Mar"), E2("abr", "Apr"), E2("may", "May"), E2("jun", "Jun"), E2("jul", "Jul"), E2("ago", "Aug"), E2("sep", "Sep"), E2("oct", "Oct"), E2("nov", "Nov"), E2("dic", "Dec")]; };
export const diaL = (c: Ctx, ymd: string, n: number) => {
  const d = new Date(`${ymd}T12:00:00Z`), w = MDAY(c.es)[d.getUTCDay()]!, m = MES(c.es)[d.getUTCMonth()]!, num = d.getUTCDate(), base = c.es ? `${num} ${m}` : `${m} ${num}`;
  return n === 0 ? `${c.E2("Hoy", "Today")} ${base}` : n === 1 ? `${c.E2("Mañana", "Tomorrow")} ${base}` : `${w} ${base}`;
};
const dias = (ymd: string, hoy: string) => Math.round((Date.parse(ymd) - Date.parse(hoy)) / 864e5);
const TG = (E2: Ctx["E2"]): Record<string, [string, string] | undefined> => ({
  seg: [E2("ELIGE EL PACIENTE", "PATIENT CHOOSING"), "action"], ok: [E2("CONFIRMADA", "CONFIRMED"), "signal"], alt: [E2("OTRA HORA", "NEW TIME"), "action"], in: [E2("EN ATENCIÓN", "IN PROGRESS"), "action"], done: [E2("TERMINADA", "DONE"), "neutral"],
  est: [E2("ESPERA SU OK", "AWAITING OK"), "action"], xtra: [E2("ESPERA SU OK", "AWAITING OK"), "action"],
  road: [E2("EN CAMINO", "ON THE WAY"), "action"], work: [E2("TRABAJANDO", "IN PROGRESS"), "action"], ready: [E2("LISTO", "READY"), "signal"],
  nos: [E2("NO LLEGÓ", "NO-SHOW"), "danger"], no: [E2("NO SE PUDO", "DECLINED"), "danger"], exp: [E2("SIN RESPUESTA", "NO REPLY"), "danger"], sm: [E2("SIN MARCAR", "UNMARKED"), "neutral"], cx: [E2("CANCELADA", "CANCELLED"), "neutral"],
});

/* 24 dic · Lo que se dice del depósito al cobrar el resto sale de lo que pasó con el cobro: pagado, cobrándose todavía, o no se cobró (y entonces se cobra el total). */
const noCobrado = (x: Pick<CitaPanel, "dep" | "pago">) => x.dep > 0 && (x.pago === "failed" || x.pago === "released");
const loQue = (x: CitaPanel) => (noCobrado(x) ? { es: "total", en: "full amount" } : { es: "resto", en: "rest" });
/* Sin Cobros, el monto que se cobra en persona (la cuenta de siempre), sin decir qué pasó con el depósito. */
const cobras = (c: Ctx, x: CitaPanel) => { const q = x.cuenta ? x.cuenta.persona : x.total; return veCobro(c, x) ? { es: `Cobras el ${loQue(x).es}`, en: `Collect the ${loQue(x).en}` } : { es: `Cobras ${money(q)}`, en: `Collect ${money(q)}` }; };
function depDicho(c: Ctx, x: CitaPanel, pagado: boolean): string {
  const m = money(x.dep);
  if (noCobrado(x)) return c.E2(` (el depósito de ${m} no se cobró)`, ` (the ${m} deposit was not charged)`);
  if (x.dep > 0 && x.pago === "held") return c.E2(` (el depósito de ${m} todavía se está cobrando)`, ` (the ${m} deposit is still being charged)`);
  return pagado ? depPagado(c, x, x.dep) : "";
}

/* 24 dic · El cliente avisó que no estaría y dejó cómo entrar: «No pude entrar» pide llamarlo desde aquí, el motivo, qué pasó y la foto del lugar. Lo que falte lo dice el servidor. */
type DesdeMias = { sinTel: boolean; llamar: () => void; marcar: (a: { motivo: MotivoEntrar | null; nota: string; foto: string | null }, cierra: () => void) => void }; // «Mis citas» usa este mismo formulario con sus propias acciones
export function noPudeEntrar(c: Ctx, x: { numero: string; who: string }, nad: { puede: boolean; no: { es: string; en: string } | null; ausente: { llamo: boolean } }, dinero: string, mias?: DesdeMias): Bloque[] {
  const { E2, es } = c, n = x.who.split(" ")[0], F = c.form(`aus:${x.numero}`, { on: false, m: "" as MotivoEntrar | "", t: "", foto: null as string | null, fotoU: null as string | null }), d = F.d;
  const cierra = () => F.set({ on: false }), sinTel = !!mias?.sinTel;
  const llamar = { l: nad.ausente.llamo ? E2("Llamar otra vez", "Call again") : E2("Llamar", "Call"), v: "secondary", icon: "phone", off: c.pending, onClick: mias ? mias.llamar : () => c.run(() => citaLlamar(c.d.id, x.numero), undefined, (r: { tel: string }) => abrirTelefono(r.tel)) };
  const out: Bloque[] = [{ type: "note", tone: "info", icon: "home", t: E2(`${n} avisó que no iba a estar y dejó cómo entrar.${sinTel ? "" : " Si no puedes, llámale desde aquí primero."}`, `${n} said they would be out and left a way in.${sinTel ? "" : " If you cannot get in, call them from here first."}`) }];
  if (!nad.puede && nad.no) out.push({ type: "note", tone: "info", icon: "clock", t: es ? nad.no.es : nad.no.en });
  const marca = { l: E2("Marcar que no pude entrar", "Mark that I could not get in"), v: "primary", icon: "check", off: c.pending || !nad.puede, onClick: () => c.run(() => citaResponder(c.d.id, x.numero, "nadie", null, null, { motivo: d.m || null, nota: d.t, foto: d.foto }), E2(`Anotado: ${n} ya lo sabe y puede contestar.`, `Noted: ${n} knows and can answer.`), cierra) };
  if (!d.on) return [...out, { type: "acts", items: [...(sinTel ? [] : [llamar]), ...(nad.puede ? [{ l: E2("No pude entrar", "I could not get in"), v: "secondary", icon: null, off: c.pending, onClick: () => F.set({ on: true }) }] : [])] }];
  out.push({ type: "chips", k: E2("¿POR QUÉ NO PUDISTE ENTRAR?", "WHY COULD YOU NOT GET IN?"), items: (Object.keys(MOTIVOS_ENTRAR) as MotivoEntrar[]).map((k) => { const t = es ? MOTIVOS_ENTRAR[k].es : MOTIVOS_ENTRAR[k].en; return { l: t.charAt(0).toUpperCase() + t.slice(1), v: d.m === k ? "selected" : "filter", onClick: () => F.set({ m: k }) }; }) },
    { type: "field", area: true, rows: 3, max: 200, k: E2("QUÉ PASÓ · LO LEE EL CLIENTE", "WHAT HAPPENED · THE CUSTOMER READS IT"), val: d.t, count: `${d.t.length}/200`, onChange: (v) => F.set({ t: v.slice(0, 200) }) },
    { type: "photos", k: E2("FOTO DEL LUGAR · EL CLIENTE LA VE", "PHOTO OF THE PLACE · THE CUSTOMER SEES IT"), count: `${d.fotoU ? 1 : 0}/1`, cols: 3, items: d.fotoU ? [{ bg: `url("${d.fotoU}")`, key: d.fotoU, onClick: () => F.set({ foto: null, fotoU: null }) }] : [], addL: E2("Tomar o subir foto", "Take or upload photo"),
      onAdd: d.fotoU ? undefined : () => c.pickFiles(false, async (fs) => { const r = await subirFoto(fs[0]!, "privado"); if (r.ok && r.id && r.url) F.set({ foto: r.id, fotoU: r.url }); else c.toast(r.mensaje ? r.mensaje[es ? "es" : "en"] : E2("No se pudo subir la foto.", "Couldn’t upload the photo.")); }) },
    { type: "note", tone: "info", t: `${E2(`${n} recibe el motivo y la foto, y puede contestar.`, `${n} gets the reason and the photo, and can answer.`)}${dinero}` },
    { type: "acts", items: [...(sinTel ? [] : [llamar]), mias ? { ...marca, onClick: () => mias.marcar({ motivo: d.m || null, nota: d.t, foto: d.foto }, cierra) } : marca,
      { l: E2("Cancelar", "Cancel"), v: "secondary", icon: null, onClick: () => F.set({ on: false }) }] });
  return out;
}
/* 24 dic · Con trabajo aprobado no se cancela solo: se pide que pare y decide el equipo. */
function pararCita(c: Ctx, x: CitaPanel, n: string): Bloque[] {
  const { E2 } = c, F = c.form(`parar:${x.numero}`, { on: false, t: "" });
  if (x.parar) return [{ type: "note", tone: "warn", icon: "clock", t: E2("Pediste parar: lo decide el equipo de To'Latino con los dos. Mientras tanto no se pide ni se retiene nada nuevo. Si al final lo terminas, márcalo y la cita sigue como siempre.", "You asked to stop: the To'Latino team decides with both of you. Meanwhile, nothing new is asked or held. If you do finish it, mark it and the booking goes on as usual.") }];
  if (!F.d.on) return [{ type: "acts", items: [{ l: E2("No puedo terminarlo", "I cannot finish it"), v: "secondary", icon: null, off: c.pending, onClick: () => F.set({ on: true }) }] }];
  return [{ type: "note", tone: "warn", icon: "warning", t: E2(`${n} ya aprobó trabajo: no se cancela solo. El equipo de To'Latino habla con los dos y decide qué se paga y qué vuelve.`, `${n} already approved work: it does not cancel on its own. The To'Latino team talks to both of you and decides what is paid and what goes back.`) },
    { type: "field", area: true, rows: 3, max: 200, k: E2("POR QUÉ · LO LEE EL EQUIPO", "WHY · THE TEAM READS IT"), val: F.d.t, count: `${F.d.t.length}/200`, onChange: (v) => F.set({ t: v.slice(0, 200) }) },
    { type: "acts", items: [{ l: E2("Pedir que lo revise el equipo", "Ask the team to review it"), v: "primary", icon: "check", off: c.pending || F.d.t.trim().length < 10, onClick: () => c.run(() => citaParar(c.d.id, x.numero, F.d.t), E2("Pedido: lo revisa el equipo de To'Latino.", "Asked: the To'Latino team reviews it."), () => F.set({ on: false, t: "" })) },
      { l: E2("No, seguir", "No, keep going"), v: "secondary", icon: null, onClick: () => F.set({ on: false }) }] }];
}
function paso(c: Ctx, x: { numero: string; who: string; segH?: number }, p: Paso, cierre?: { pago?: ComoPago | null; final?: number | null }) {
  const { E2 } = c, n = x.who.split(" ")[0];
  const t = {
    sehizo: E2("Anotado · sí se hizo.", "Noted · it happened."),
    nosehizo: E2("Anotado · lo revisa el equipo de To'Latino.", "Noted · the To'Latino team reviews it."),
    confirmar: E2(`${n} ya ve su cita confirmada.`, `${n} now sees the booking confirmed.`), otra: E2(`${n} ya ve la hora que le propones.`, `${n} now sees the time you suggest.`),
    nopuedo: E2(`${n} ya sabe que no se pudo.`, `${n} now knows you can’t.`), llego: E2("Anotado · en atención.", "Noted · in progress."),
    nollego: E2(`Anotado · no llegó. ${n} puede decir si sí fue.`, `Noted · no-show. ${n} can say if they did come.`), deshacer: E2(`Corregido: la cita sigue. ${n} ya lo sabe.`, `Corrected: the booking stands. ${n} knows.`), terminada: E2("Anotado · terminada.", "Noted · done."),
    recibido: E2(`${n} ya sabe que su carro está en el taller.`, `${n} now knows the car is at the shop.`), camino: E2(`${n} ya sabe que vas en camino.`, `${n} now knows you are on the way.`),
    llegue: E2("Anotado · en la casa.", "Noted · at the home."), empezar: E2("Anotado · trabajando.", "Noted · in progress."), listo: E2(`${n} ya sabe que está listo.`, `${n} now knows it is ready.`),
    entregado: E2("Anotado · terminada.", "Noted · done."), nadie: E2(`Anotado · no había nadie. ${n} puede decir si sí estuvo.`, `Noted · nobody home. ${n} can say if they were there.`),
    // 9n-5 · Las horas que se guarda la hora: Configuración · sp_seguro_guardar_h (llegan con el detalle de la cita).
    noseguro: x.segH != null ? E2(`${n} ya sabe que no aceptan su seguro. Su hora sigue guardada ${horasTxt(x.segH, true)} mientras decide.`, `${n} now knows their insurance is not accepted. The time is held ${horasTxt(x.segH, false)} while they decide.`) : E2(`${n} ya sabe que no aceptan su seguro.`, `${n} now knows their insurance is not accepted.`),
  }[p];
  c.run(() => citaResponder(c.d.id, x.numero, p, null, cierre), t);
}
/* A domicilio: Hogar siempre; Auto y Belleza, si se pidió así (x.dom o x.of.dom). */
const enCasa = (x: CitaPanel) => x.rubro === "hogar" || x.dom || !!x.of?.dom;
/* Lo que queda del depósito, si se cobró: es lo que se detiene al marcar que no llegó o que no había nadie. La visita de un plan no tiene: la paga el mes. */
const depDetenido = (x: CitaPanel) => (x.pago === "captured" || x.pago === "partially_refunded" ? Math.max(0, x.dep - x.devuelto - (x.cuenta?.banco ?? 0)) : 0);
/* S-133 · El precio final no baja del depósito cobrado, sin lo que el banco ya devolvió. */
const pisoFinal = (x: CitaPanel) => (x.pago === "nodicho" ? x.cuenta?.abono ?? 0 : x.pago === "captured" || x.pago === "partially_refunded" ? Math.max(0, x.dep - (x.cuenta?.banco ?? 0)) : 0);
const veCobro = (c: Ctx, x?: Pick<FilaCita, "silla"> | null) => tieneCobros(c) || !!x?.silla?.mia; // S-148 · quien renta su silla ve su propio dinero
const deSuPlan = (E2: Ctx["E2"]) => E2("Es de su plan: la primera del mes se repone sin costo; si ya se repuso una, esta cuenta como hecha.", "It is part of their plan: the first one in the month is made up at no cost; if one was already made up, this one counts as done.");
/* BEL-10 y AUT-90 (24 dic) · «No llegó» y «No había nadie» se confirman antes de marcarse: le llega un aviso a la persona y el depósito queda detenido. El botón abre la pregunta en el mismo sitio. */
const abreNoLlego = (c: Ctx, numero: string) => c.setUi({ nlNum: numero });
/* El carro va al taller: ni a domicilio ni una urgencia (AUT-19). */
const enTaller = (x: CitaPanel) => x.rubro === "auto" && !enCasa(x) && !x.of?.emer;
const noLlegoB = (c: Ctx, x: CitaPanel) => ({ l: c.E2("No llegó", "No-show"), v: "secondary", icon: null, off: c.pending, onClick: () => abreNoLlego(c, x.numero) });
function confirmaNoLlego(c: Ctx, x: CitaPanel, marcar: () => void): Bloque[] | null {
  if (c.ui.nlNum !== x.numero) return null;
  const { E2 } = c, n = x.who.split(" ")[0]!, dep = depDetenido(x), casa = enCasa(x);
  return [{ type: "note", tone: "warn", icon: "warning", t: casa && x.plan ? `${E2("¿Seguro que no había nadie?", "Are you sure nobody was home?")} ${deSuPlan(E2)} ${E2(`Le avisamos a ${n}.`, `We let ${n} know.`)}` : `${casa ? E2(`¿Seguro que no había nadie? Le avisamos a ${n}`, `Are you sure nobody was home? We let ${n} know`) : E2(`¿Seguro que ${n} no llegó? Le avisamos`, `Are you sure ${n} did not come? We let them know`)}${E2(" y puede contestar que sí", " and they can say they were there")}${dep ? E2(`. Mientras tanto, el depósito de ${money(dep)} está en revisión.`, `. Meanwhile, the ${money(dep)} deposit is under review.`) : "."}` },
    { type: "acts", items: [{ l: casa ? E2("Sí, no había nadie", "Yes, nobody was home") : E2("Sí, no llegó", "Yes, they did not come"), v: "primary", icon: "check", off: c.pending, onClick: () => { c.setUi({ nlNum: "" }); marcar(); } },
      { l: E2("Volver", "Back"), v: "secondary", icon: null, onClick: () => c.setUi({ nlNum: "" }) }] }];
}
/* S-104 (24 dic) · Después de «No llegó»: hasta cuándo puede contestar, de quién es el depósito mientras tanto, y «Me equivoqué» los primeros minutos. Lo dice el servidor (x.falto). */
function trasNoLlego(c: Ctx, x: CitaPanel): Bloque[] {
  const { E2, es } = c, f = x.falto, n = x.who.split(" ")[0]!, de = deOtra(x);
  if (!f) return [];
  const queda = depDetenido(x), out: Bloque[] = [];
  const dijo = x.ausencia ? E2("que no fue así", "it was not so") : enCasa(x) ? E2("que sí estuvo", "they were there") : E2("que sí fue", "they came");
  if (f.puede) out.push({ type: "note", tone: "info", icon: "clock", t: `${E2(`${n} puede decir ${dijo} ${antesDe(f.hasta, true)}.${x.ausencia ? " Si lo dice, lo revisa el equipo de To'Latino." : ""}`, `${n} can say ${dijo} ${antesDe(f.hasta, false)}.${x.ausencia ? " If they do, the To'Latino team reviews it." : ""}`)}${queda ? f.vuelve ? E2(` El depósito de ${money(queda)} vuelve al cliente, conteste o no.`, ` The ${money(queda)} deposit goes back to the customer, whether they answer or not.`) : (de ? E2(` Hasta entonces el depósito de ${money(queda)} está en revisión; si no dice nada, se queda con ${de}.`, ` Until then the ${money(queda)} deposit is under review; if they say nothing, it stays with ${de}.`) : E2(` Hasta entonces el depósito de ${money(queda)} está en revisión: si tiene razón, ese dinero sale de tu cuenta. Si no dice nada, es tuyo.`, ` Until then the ${money(queda)} deposit is under review: if they are right, that money comes out of your account. If they say nothing, it is yours.`)) : ""}` });
  else if (f.vuelve) { if (queda) out.push({ type: "note", tone: "info", icon: "clock", t: E2(`${n} avisó y dejó cómo entrar: el depósito de ${money(queda)} vuelve a su tarjeta.`, `${n} said so and left a way in: the ${money(queda)} deposit goes back to their card.`) }); }
  else if (f.detenido && queda) out.push({ type: "note", tone: "warn", icon: "clock", t: E2(`${n} dice ${dijo}: el depósito de ${money(queda)} sigue en revisión. Si tiene razón, ese dinero sale de la cuenta que lo cobró.`, `${n} says ${dijo}: the ${money(queda)} deposit is still under review. If they are right, that money comes out of the account that took it.`) });
  else if (queda) out.push({ type: "note", tone: "info", t: de ? E2(`El depósito de ${money(queda)} se quedó con ${de}, que renta la silla.`, `The ${money(queda)} deposit stayed with ${de}, who rents the chair.`) : E2(`El depósito de ${money(queda)} se quedó contigo.`, `The ${money(queda)} deposit stayed with you.`) });
  if (f.deshace) out.push({ type: "acts", items: [{ l: x.ausencia ? E2("Me equivoqué: sí pude entrar", "My mistake: I did get in") : enCasa(x) ? E2("Me equivoqué: sí había alguien", "My mistake: someone was there") : E2("Me equivoqué: sí llegó", "My mistake: they came"), v: "secondary", icon: null, off: c.pending, onClick: () => paso(c, { numero: x.numero, who: x.who }, "deshacer") }] });
  return out;
}
/* 24 dic (cierre de Belleza) · El precio final se corrige un tiempo después de «Terminada» (x.corrige, lo dice el servidor), con aviso al cliente. */
function corrigeFinal(c: Ctx, x: CitaPanel, n: string): Bloque[] {
  const { E2, es } = c;
  if (!x.corrige) return [];
  const F = c.form(`fix:${x.numero}`, { on: false, v: String(x.total / 100) }), dep = pisoFinal(x), fin = centavosDe(F.d.v), mal = !(fin >= dep && fin <= 2_000_000) || fin === x.total;
  if (!F.d.on) return [{ type: "acts", items: [{ l: E2("Corregir el precio final", "Correct the final price"), v: "secondary", icon: "edit", off: c.pending, onClick: () => F.set({ on: true, v: String(x.total / 100) }) }] }];
  return [cajaDinero(E2, { k: E2("PRECIO FINAL CORRECTO", "CORRECT FINAL PRICE"), val: F.d.v, cero: true, help: E2(`Hoy dice ${money(x.total)}. Lo puedes corregir ${antesDe(x.corrige, true)}; le avisamos a ${n}.`, `It now says ${money(x.total)}. You can correct it ${antesDe(x.corrige, false)}; we let ${n} know.`), onChange: (v) => F.set({ v }) }),
    { type: "acts", items: [{ l: E2("Guardar y avisarle", "Save and let them know"), v: "primary", icon: "check", off: mal || c.pending, onClick: () => c.run(() => citaCorregirFinal(c.d.id, x.numero, fin, x.total), E2(`Corregido. ${n} ya ve ${money(fin)}.`, `Corrected. ${n} now sees ${money(fin)}.`), () => F.set({ on: false })) },
      { l: E2("Cancelar", "Cancel"), v: "secondary", icon: null, onClick: () => F.set({ on: false }) }] },
    { type: "note", tone: "info", t: E2("To'Latino no cobra ni devuelve nada con esto: la diferencia la arreglan ustedes en persona.", "To'Latino does not charge or refund anything with this: you settle the difference in person.") }];
}
/* 22 dic (Citas · dinero, D5) · Cómo le pagaron lo que no pasa por la app: se elige al cerrar o después (si la cerró el cliente, o quedó en «todavía no me pagó»).
   Es un dato: To'Latino no cobra nada con esto. Se puede cerrar sin elegir; la cita terminada lo vuelve a preguntar. */
type Parte = "todo" | "persona" | "tarjeta";
const formPago = (c: Ctx, numero: string) => c.form<{ como: ComoPago | ""; parte: Parte }>(`pago:${numero}`, { como: "", parte: "todo" });
function preguntaPago(c: Ctx, numero: string, falta: number, solo: readonly ComoPago[] = COMO_PAGO): Bloque {
  const { E2, es } = c, F = formPago(c, numero), L = comoPagoL(es);
  return { type: "chips", k: E2("¿CÓMO TE PAGÓ?", "HOW DID THEY PAY?"), help: money(falta), items: solo.map((k) => ({ l: L[k], v: F.d.como === k ? "selected" : "filter", onClick: () => F.set({ como: F.d.como === k ? "" : k }) })) };
}
function pagoCerrada(c: Ctx, x: CitaPanel, n: string): Bloque[] {
  const { E2, es } = c, p = x.enPersona;
  const ya = x.est?.dinero, out: Bloque[] = [];
  // Lo que anotó antes de cerrar (S-108): queda dicho aunque no falte nada.
  if (ya?.mostrador && ya.mostradorComo && (!p?.como || p.como === "unpaid")) out.push({ type: "kv", items: [{ k: E2("COBRADO EN PERSONA", "COLLECTED IN PERSON"), v: money(ya.mostrador) }, { k: E2("CÓMO TE PAGÓ", "HOW THEY PAID"), v: comoPagoL(es)[ya.mostradorComo] }] });
  if (!p || p.falta <= 0) return out;
  if (cuentaTxt(es, x.cuenta)) out.push({ type: "note", tone: "info", icon: "card", t: cuentaTxt(es, x.cuenta) }); // HGR-14 · la misma cuenta que lee el cliente
  // Le pagaron por partes: cada una con su monto y su forma.
  const antes = p.como && p.como !== "unpaid" && ya?.mostradorComo ? Math.min(p.falta, ya.mostrador) : 0;
  if (antes && ya?.mostradorComo) out.push({ type: "kv", items: [{ k: E2("COBRADO EN PERSONA", "COLLECTED IN PERSON"), v: money(antes) }, { k: E2("CÓMO TE PAGÓ", "HOW THEY PAID"), v: comoPagoL(es)[ya.mostradorComo] }] });
  if (p.como) out.push({ type: "kv", items: [{ k: p.como === "unpaid" ? E2("POR COBRAR EN PERSONA", "TO COLLECT IN PERSON") : E2("COBRADO EN PERSONA", "COLLECTED IN PERSON"), v: money(p.falta - antes) }, { k: E2("CÓMO TE PAGÓ", "HOW THEY PAID"), v: `${comoPagoL(es)[p.como]}${p.cuando ? ` · ${es ? p.cuando : p.cuandoEn}` : ""}` }] });
  if (p.como && p.como !== "unpaid") return out;
  const F = formPago(c, x.numero), k = F.d.como;
  // Falta lo de en persona y también lo que la tarjeta no dejó cobrar: puede haberle pagado solo una parte.
  const tarj = Math.min(p.falta, ya?.recibo?.sueltoNo ?? 0), M: Record<Parte, number> = { todo: p.falta, persona: p.falta - tarj, tarjeta: tarj }, dos = M.persona > 0 && M.tarjeta > 0, parte: Parte = dos ? F.d.parte : "todo", monto = M[parte];
  if (dos) out.push({ type: "chips", k: E2("¿QUÉ TE PAGÓ?", "WHAT DID THEY PAY?"), items: ([["todo", E2("Todo", "Everything")], ["persona", E2("Lo de en persona", "The in-person part")], ["tarjeta", E2("Lo de la tarjeta", "The card part")]] as const).map(([v, l]) => ({ l: `${l} · ${money(M[v])}`, v: parte === v ? "selected" : "filter", onClick: () => F.set({ parte: v }) })) });
  out.push(preguntaPago(c, x.numero, monto, p.como ? COMO_PAGO.filter((z) => z !== "unpaid") : COMO_PAGO),
    { type: "acts", items: [{ l: E2("Guardar cómo te pagó", "Save how they paid"), v: "primary", icon: "check", off: !k || c.pending, onClick: () => { if (k) c.run(() => citaPagoMarcar(c.d.id, x.numero, k, k === "unpaid" ? "todo" : parte, k === "unpaid" ? p.falta : monto), E2(`Anotado. ${n} lo ve en su recibo.`, `Noted. ${n} sees it on their receipt.`), () => F.set({ como: "", parte: "todo" })); } }] },
    { type: "note", tone: "info", t: E2("Se guarda una vez. To'Latino no cobra nada con esto.", "It is saved once. To'Latino does not charge anything with this.") });
  return out;
}
const accionNoPuedo = (c: Ctx, x: { numero: string; who: string }) => ({ l: c.E2("No puedo", "Can’t"), v: "secondary", icon: null, off: c.pending, onClick: () => paso(c, x, "nopuedo") });
const accionesPend = (c: Ctx, x: { numero: string; who: string }) => [
  { l: c.E2("Confirmar", "Confirm"), v: "primary", icon: "check", off: c.pending, onClick: () => paso(c, x, "confirmar") },
  { l: c.E2("Otra hora", "Other time"), v: "secondary", icon: "clock", off: c.pending, onClick: () => paso(c, x, "otra") },
  accionNoPuedo(c, x),
];

/* S-105 · Con sillas rentadas, el depósito es de quien renta la silla: el dueño lee de quién es; quien la renta, que es suyo. Quién mira lo dice el servidor (x.silla). */
const deOtra = (x: FilaCita): string | null => (x.silla && !x.silla.mia ? x.silla.nombre : null);
const COBRADO = new Set(["captured", "partially_refunded"]);
function notaSilla(c: Ctx, x: CitaPanel): Bloque[] {
  const { E2 } = c, de = deOtra(x);
  if (!x.silla) return [];
  if (COBRADO.has(x.pago ?? "")) return [{ type: "note", tone: "info", icon: "card", t: de ? E2(`Este depósito lo tiene ${de}, que renta la silla. No entra en la cuenta del negocio.`, `${de}, who rents the chair, has this deposit. It does not go into the business account.`) : E2("Este depósito es tuyo: está en tu cuenta de cobro.", "This deposit is yours: it is in your payout account.") }];
  if (x.pago === "held") return [{ type: "note", tone: "info", icon: "card", t: de ? E2(`Al confirmar, el depósito va a la cuenta de ${de}, que renta la silla.`, `Once confirmed, the deposit goes to the account of ${de}, who rents the chair.`) : E2("Al confirmar, el depósito va a tu cuenta de cobro.", "Once confirmed, the deposit goes to your payout account.") }];
  return [];
}
/* «(el depósito de $10 ya está pagado)» detrás de lo que se paga en el local. */
const depPagado = (c: Ctx, x: CitaPanel, cents: number) => { const de = deOtra(x), m = money(cents); return !cents ? "" : de ? c.E2(` (el depósito de ${m} ya está pagado y es de ${de})`, ` (the ${m} deposit is already paid and belongs to ${de})`) : c.E2(` (el depósito de ${m} ya está pagado)`, ` (the ${m} deposit is already paid)`); };

/* La etiqueta que cambia con el sitio, igual en la fila y en el detalle: el taller, la casa o donde está el carro; y si nadie los recibió, no es que la persona «no llegó». */
const enSuSitio = ({ E2 }: Ctx, x: Pick<FilaCita, "st" | "rubro" | "dom"> & { ausencia?: CitaPanel["ausencia"] }): readonly [string, string] | null =>
  x.st === "in" && x.rubro ? [x.rubro === "auto" && !x.dom ? E2("EN EL TALLER", "AT THE SHOP") : x.rubro === "auto" ? E2("DONDE ESTÁ EL CARRO", "AT THE CAR") : E2("EN LA CASA", "AT THE HOME"), "action"]
    : x.st === "nos" && x.ausencia ? [E2("NO PUDISTE ENTRAR", "COULD NOT GET IN"), "danger"] : x.st === "nos" && (x.rubro === "hogar" || x.dom) ? [E2("NO HABÍA NADIE", "NOBODY HOME"), "danger"] : null;
/* Fila de una cita (reqRow k='cita'). */
export function citaRow(c: Ctx, x: FilaCita, conActs = true): Fila {
  const { E2, es } = c, tg = viva(x) ? [E2("POR ASIGNAR", "TO ASSIGN"), "action"] as const : x.chg ? [E2("PIDE CAMBIO", "CHANGE ASKED"), "action"] as const : x.falta ? [E2("FALTA SU TOTAL", "TOTAL PENDING"), "action"] as const : x.late && x.st === "ok" ? [E2(`LLEGA ${x.late} MIN TARDE`, `${x.late} MIN LATE`), "action"] as const
    : enSuSitio(c, x) ?? TG(E2)[x.st];
  const svc = es ? x.svc.es : x.svc.en || x.svc.es;
  return filaDe(c, x.who, x.numero, {
    icon: "calendar", t: `${E2("Cita", "Booking")} #${x.numero}`, s: `${x.who} · ${svc}${x.dom && !x.rubro ? ` · ${E2("a domicilio", "at the client’s place")}` : ""} · ${diaL(c, x.ymd, x.dia)} · ${hora(x.m)}${x.con ? ` · ${E2("con", "with")} ${x.con.split(" ")[0]}` : ""}${x.silla && ["pend", "ok", "alt", "in", "done", "nos"].includes(x.st) ? ` · ${x.silla.mia ? E2("el depósito es tuyo", "the deposit is yours") : E2(`el depósito es de ${x.silla.nombre.split(" ")[0]}`, `the deposit belongs to ${x.silla.nombre.split(" ")[0]}`)}` : ""}`,
    r: x.dep ? `${E2("Dep. ", "Dep. ")}${money(x.dep)}` : undefined, tag: tg ? tg[0] : null, tone: tg ? tg[1] : "neutral", chev: !conActs || x.chg || x.falta || viva(x), onClick: () => c.det(`cita:${x.numero}`),
    acts: conActs && x.st === "pend" && !x.porAsignar ? accionesPend(c, x) : undefined, bd: x.st === "pend" || x.chg || x.falta || viva(x) ? "1.5px solid var(--tl-ink)" : undefined,
  });
}
/* Para Hoy: las que esperan respuesta, piden cambio o están por asignar (E-4: de cualquier día), y las de hoy. */
export function hoyCitas(c: Ctx): { pend: Fila[]; agenda: Fila[] } {
  const V = c.citas?.vivas ?? [];
  return { pend: [...(c.citas?.sol ?? []).map((x) => solicitudFila(c, x)), ...V.filter((x) => x.st === "pend" || x.chg || x.falta || viva(x)).map((x) => citaRow(c, x))], agenda: V.filter((x) => x.dia === 0 && !viva(x) && ["ok", "in", "alt", "road", "work", "ready", "est", "xtra"].includes(x.st) && !x.chg && !x.falta).map((x) => citaRow(c, x, false)) };
}
/* 28 dic (LU) · Panel nuevo › Citas: las confirmadas de los próximos días (las mismas que ya manda el servidor), después de las de hoy. */
export const citasProximas = (c: Ctx): Fila[] => (c.citas?.vivas ?? []).filter((x) => x.dia > 0 && !viva(x) && x.st === "ok" && !x.chg && !x.falta).sort((a, b) => a.dia - b.dia || a.m - b.m).map((x) => citaRow(c, x, false));

/* HGR-54 · La visita que no se cobra aquí porque ya está pagada o va sin cargo: la de un plan y la de una garantía, mientras no lleve nada extra. */
const yaCubierta = (x: CitaPanel) => (!!x.plan || x.garantiaSinCargo) && !x.total && !x.est?.estimado && !x.est?.extras.length;
/* El total: con estimado, extras o rebaja, el de la cuenta del servidor (lo final y, si bajó, lo aprobado); si no, lo reservado. Sin precio todavía, se dice. */
function totalL(c: Ctx, x: CitaPanel): string {
  const { E2 } = c, d = x.est?.dinero, est = x.est?.estimado, def = E2("Por definir", "To be set"), cero = x.cuenta?.visita ? visitaCero(x.cuenta.visita, c.es) : null;
  if (yaCubierta(x)) return x.plan ? E2("Incluida en su plan", "Included in their plan") : E2("Sin cargo · garantía", "No charge · warranty");
  if (x.st === "done" || ["nos", "no", "exp", "sm", "cx"].includes(x.st)) return x.gratis && !x.total ? E2("Gratis", "Free") : cero ? cero.corto : x.desde ? precioCitaL(x.total, x, c.es) : money(x.total);
  if (x.desde) return precioCitaL(x.total, x, c.es); // S-107 · hasta que el cliente contesta el estimado, el precio sigue abierto (un estimado mandado no lo cierra)
  if (d && (est || x.est!.extras.length || d.rebaja)) return !d.final && est?.st === "sent" ? def : d.final < d.apTotal ? `${money(d.final)} · ${E2("aprobado", "approved")} ${money(d.apTotal)}` : money(d.final);
  const siNo = x.est && !est && !x.est.extras.length ? x.est.siNo : 0; // 24 dic · «gratis si lo arreglan»: el diagnóstico va en $0 y su «si no» se suma
  if (siNo) { const t = money(x.total + (x.rubro === "auto" ? siNo : 0)); return E2(`Gratis con el arreglo · si no, ${t}`, `Free with the repair · otherwise ${t}`); }
  return x.total ? money(x.total) : x.gratis ? E2("Gratis", "Free") : def;
}
/* 23 dic (salidas) · Con la cita confirmada sin empezar: pasarla, proponer otra hora o cancelarla. Qué se puede, a quién, cuánto vuelve y desde cuándo se marca lo dice el
   servidor (citaSalidas); aquí solo se enseña y se manda. */
type HorasOk = Extract<HorasNegocio, { dias: unknown }>;
function salidasCita(c: Ctx, x: CitaPanel): Bloque[] {
  const { E2, es, d } = c, S = c.citas?.salidas, n = x.who.split(" ")[0]!;
  const aDom = x.rubro === "hogar" || (x.rubro === "auto" && !!x.of?.dom), antes: Bloque[] = [];
  // Solo lo que todavía no se puede marcar: pasada esa hora, la nota sobra (el botón ya funciona).
  if (aDom && S?.llegue && !S.llegue.puede && (x.st === "ok" || x.st === "road")) {
    const de = (m: number) => (hora(m).startsWith("1:") ? E2("desde la ", "from ") : E2("desde las ", "from ")) + hora(m);
    const cuando = x.dia > 0 ? diaL(c, x.ymd, x.dia) : "", llegue = `${E2("«Llegué» ", "“I arrived” ")}${de(x.m - S.llegue.min)}`;
    const desde = S.camino && !S.camino.puede && x.st === "ok" ? E2(`«Voy en camino» ${de(x.m - S.camino.min)} y ${llegue}`, `“On my way” ${de(x.m - S.camino.min)} and ${llegue}`) : llegue;
    antes.push({ type: "note", tone: "info", icon: "clock", t: cuando ? E2(`${cuando}: podrás marcar ${desde}.`, `${cuando}: you can mark ${desde}.`) : E2(`Podrás marcar ${desde}.`, `You can mark ${desde}.`) });
  }
  if (!S) return antes;
  const ab = c.ui.salNum === x.numero ? (c.ui.salAb as "pasar" | "hora" | "cx" | undefined) : undefined;
  const abrir = (k: "pasar" | "hora" | "cx") => {
    c.setUi({ salNum: x.numero, salAb: ab === k ? undefined : k, salP: null, salH: null, salM: null, salT: "" });
    if (k === "hora" && ab !== k && S.hora.puede) horas(0);
  };
  const horas = (dia: number) => { c.setUi({ salDia: dia, salM: null }); void c.run(async () => {
    const r = await citaHorasNuevas(d.id, x.numero, dia);
    return r && "dias" in r ? { ok: true as const, horas: r } : { ok: false as const, mensaje: r && "no" in r ? r.no : { es: "Esta cita ya cambió.", en: "This booking already changed." } };
  }, undefined, (r: { horas: HorasOk }) => c.setUi({ salH: { dia, ...r.horas }, salM: null })); };
  const cerrar = () => c.setUi({ salAb: undefined, salP: null, salH: null, salM: null, salT: "" });
  const out: Bloque[] = [...antes];
  if (S.propuesta?.de === "negocio") {
    const p = S.propuesta, cd = `${diaL(c, p.ymd, dias(p.ymd, x.ymd) + x.dia)}`;
    out.push({ type: "note", tone: "info", icon: "clock", t: E2(`Propusiste ${cd.toLowerCase()} a las ${hora(p.m)}. La cita sigue a las ${hora(x.m)} mientras ${n} contesta.${p.hasta ? ` Tiene ${hastaEl(p.hasta, true)}.` : ""}`, `You proposed ${cd} at ${hora(p.m)}. The booking stays at ${hora(x.m)} while ${n} answers.${p.hasta ? ` They have ${hastaEl(p.hasta, false)}.` : ""}`) },
      { type: "acts", items: [{ l: E2("Retirar la propuesta", "Withdraw the proposal"), v: "secondary", icon: null, off: c.pending, onClick: () => c.run(() => citaRetirar(d.id, x.numero), E2(`Retirada: la cita sigue a las ${hora(x.m)}.`, `Withdrawn: the booking stays at ${hora(x.m)}.`), cerrar) }] });
  }
  out.push({ type: "acts", items: [
    ...(x.porAsignar ? [] : [{ l: E2("Pasarla", "Reassign"), v: ab === "pasar" ? "primary" : "secondary", icon: null, off: c.pending, onClick: () => abrir("pasar") },
      { l: E2("Proponer otra hora", "Propose another time"), v: ab === "hora" ? "primary" : "secondary", icon: null, off: c.pending, onClick: () => abrir("hora") }]),
    { l: E2("Cancelar cita", "Cancel booking"), v: ab === "cx" ? "primary" : "secondary", icon: null, off: c.pending, onClick: () => abrir("cx") }] });
  if (ab === "pasar") {
    if (!S.pasar.puede) out.push({ type: "note", tone: "warn", icon: "info", t: S.pasar.no ? (es ? S.pasar.no.es : S.pasar.no.en) : "" });
    else {
      const sel = S.pasar.personas.find((p) => p.id === c.ui.salP);
      out.push({ type: "rows", k: E2("¿A QUIÉN SE LA PASAS?", "WHO TAKES IT?"), items: S.pasar.personas.map((p): Fila => ({ key: p.id, img: p.foto ?? undefined, imgIni: p.nombre.charAt(0), t: p.nombre, chev: false, bd: sel?.id === p.id ? "1.5px solid var(--tl-ink)" : undefined, tag: sel?.id === p.id ? E2("ELEGIDA", "PICKED") : null, tone: "action", onClick: () => c.setUi({ salP: p.id }) })) });
      out.push({ type: "note", tone: "info", t: E2(`La hora no cambia. ${n} ve el nombre nuevo.`, `The time does not change. ${n} sees the new name.`) });
      if (sel) out.push({ type: "acts", items: [{ l: E2(`Pasarla a ${sel.corto}`, `Give it to ${sel.corto}`), v: "primary", icon: "check", off: c.pending, onClick: () => c.run(() => citaPasar(d.id, x.numero, sel.id), E2(`Listo: la cita es de ${sel.corto}. ${n} ya lo ve.`, `Done: the booking is ${sel.corto}’s. ${n} sees it.`), cerrar) }] });
    }
  }
  if (ab === "hora") {
    const H = c.ui.salH as (HorasOk & { dia: number }) | null | undefined, m = c.ui.salM as number | null | undefined;
    if (!S.hora.puede) out.push({ type: "note", tone: "warn", icon: "info", t: S.hora.no ? (es ? S.hora.no.es : S.hora.no.en) : "" });
    else if (H) {
      out.push({ type: "chips", k: E2("DÍA", "DAY"), items: H.dias.filter((z) => !z.off || z.i === H.dia).map((z) => ({ l: diaL(c, z.ymd, z.i), v: z.i === (c.ui.salDia ?? H.dia) ? "selected" : "filter", onClick: () => horas(z.i) })) });
      // Mientras llegan las horas del día tocado no se enseñan las del anterior.
      const listo = H.dia === (c.ui.salDia ?? H.dia), libres = listo ? H.sl.filter((z) => z.free) : [];
      if (libres.length) out.push({ type: "chips", k: E2("HORA", "TIME"), items: libres.map((z) => ({ l: hora(z.m), v: z.m === m ? "selected" : "filter", onClick: () => c.setUi({ salM: z.m }) })) });
      else if (listo) out.push({ type: "note", tone: "info", t: E2("No queda hora libre ese día. Elige otro.", "No open time that day. Pick another.") });
      out.push({ type: "note", tone: "info", t: E2(`La cita sigue a las ${hora(x.m)} mientras ${n} contesta.`, `The booking stays at ${hora(x.m)} while ${n} answers.`) });
      if (m != null) out.push({ type: "acts", items: [{ l: E2(`Proponer las ${hora(m)}`, `Propose ${hora(m)}`), v: "primary", icon: "check", off: c.pending, onClick: () => c.run(() => citaProponer(d.id, x.numero, H.dia, m), E2(`${n} ya ve la hora que le propones.`, `${n} now sees the time you suggest.`), cerrar) }] });
    }
  }
  if (ab === "cx" && x.of?.emer) out.push(...urgenciaCancelar(c, x, S.cancelar, cerrar)); // una urgencia dice que sale a otros
  else if (ab === "cx") {
    const k = S.cancelar, motivo = (c.ui.salT as string | undefined) ?? "";
    if (!k.puede) out.push({ type: "note", tone: "warn", icon: "lock", t: k.no ? (es ? k.no.es : k.no.en) : "" });
    else {
      const plata = [k.vuelve > 0 && k.banco ? E2(`El banco revisa una disputa de este cobro: no se devuelve nada ahora. Si queda algo por devolver cuando la cierre (hasta ${money(k.vuelve)}), sale solo.`, `The bank is reviewing a dispute on this charge: nothing is refunded now. If anything is still due when it closes (up to ${money(k.vuelve)}), it goes out automatically.`) : k.vuelve > 0 ? E2(`Se pide la devolución de ${money(k.vuelve)} al cliente.`, `A ${money(k.vuelve)} refund to the client is requested.`) : "", k.retenido > 0 ? E2(`Se pide soltar la retención de ${money(k.retenido)}.`, `The ${money(k.retenido)} hold is asked to be released.`) : ""].filter(Boolean).join(" ");
      out.push({ type: "note", tone: "warn", icon: "warning", t: `${plata ? `${plata} ` : ""}${E2("Se le avisa al cliente y la hora queda libre.", "The client is told and the time opens up.")}` },
        { type: "field", area: true, rows: 3, max: 200, k: E2("MOTIVO · LO LEE EL CLIENTE", "REASON · THE CLIENT READS IT"), val: motivo, count: `${motivo.length}/200`, onChange: (v) => c.setUi({ salT: v.slice(0, 200) }) },
        { type: "acts", items: [
          { l: E2("Sí, cancelar la cita", "Yes, cancel booking"), v: "danger", icon: "close", off: c.pending || motivo.trim().length < 4, onClick: () => c.run(() => citaCancelar(d.id, x.numero, motivo), (r: { devolucion?: Parameters<typeof textoPanelCancelar>[0] }) => { const t = textoPanelCancelar(r.devolucion); return `${E2("Cita cancelada. ", "Booking cancelled. ")}${es ? t.es : t.en}`; }, cerrar) },
          { l: E2("No, mantenerla", "No, keep it"), v: "secondary", icon: null, onClick: cerrar }] });
    }
  }
  return out;
}

/* PR-1 · El detalle de una consulta de Profesionales. Qué se puede lo dice el servidor (total-escrito › vistaPro); el total sale de la misma cuenta que lo guarda (pro-comun › totalPro). */
function proDetalle(c: Ctx, x: CitaPanel, p: NonNullable<CitaPanel["prof"]>, out: (Bloque | null)[], n: string): Sec {
  const { E2, es } = c, nm = (b: { es: string; en: string }) => (es ? b.es : b.en || b.es), id = c.d.id, t = p.total, cambio = t?.cambio ?? null, conf = x.st === "ok", ab = c.ui.proNum === x.numero ? (c.ui.proAb as "sintotal" | "nopuedo" | "cambio" | undefined) : undefined;
  const abrir = (k?: "sintotal" | "nopuedo" | "cambio") => c.setUi({ proNum: x.numero, proAb: ab === k ? undefined : k, proM: null, proCerca: null, proF: "", proHable: false });
  const paso = (q: PasoPro, listo: string, v?: NoPuedo) => c.run(() => proPaso(id, x.numero, q, v), listo, () => abrir());
  const filas = (z: TotalVista, k: string, fin: string): Bloque => ({ type: "rows", k: `${k} · V${z.version}`, items: [
    { icon: "dollar", t: E2("Honorario", "Fee"), r: usd(z.fee), compact: true, chev: false },
    ...(z.credit ? [{ icon: "check", t: E2("Crédito de la consulta", "Consultation credit"), r: `−${usd(z.credit)}`, compact: true, chev: false } as Fila] : []),
    ...(z.gov ? [{ icon: "law", t: E2("Gobierno (aparte, a la agencia)", "Government (separately, to the agency)"), r: usd(z.gov), compact: true, chev: false } as Fila] : gobDe(z, p.gx).k === "incluida" ? [{ icon: "law", t: E2("Gobierno: va dentro del honorario", "Government: inside the fee"), r: z.gobIn ? usd(z.gobIn) : E2("Incluida", "Included"), compact: true, chev: false } as Fila]
      : gobDe(z, p.gx).k === "no" ? [{ icon: "law", t: E2("Tarifa del gobierno", "Government fee"), r: E2("No lleva", "None"), compact: true, chev: false } as Fila]
      : gobDe(z, p.gx).k === "aparte" ? [{ icon: "law", t: E2("Gobierno: no está en este total", "Government: not in this total"), r: E2("Aparte", "Separate"), compact: true, chev: false } as Fila] : []),
    ...z.extras.map((e, i) => ({ icon: "plus", t: `${nm(e.name)} · ${z.status !== "accepted" && i < z.kept ? E2("ya lo aceptó", "already accepted") : `${E2("opcional", "optional")}${z.status === "accepted" ? (z.extrasOk.includes(i) ? E2(" · lo aceptó", " · accepted") : E2(" · no lo quiso", " · declined")) : ""}`}`, r: usd(e.cents), compact: true, chev: false } as Fila)),
    { icon: "check", t: `Total · ${fin}`, r: usd(z.total + z.extras.reduce((s, e, i) => s + ((z.status === "accepted" ? z.extrasOk.includes(i) : i < z.kept) ? e.cents : 0), 0)), compact: true, chev: false }] });
  if (cambio) out.push(filas(cambio, E2("CAMBIO QUE ESPERA SU OK", "CHANGE AWAITING THEIR OK"), `${E2("vale hasta el", "valid until")} ${nm(cambio.vence)}`),
    { type: "note", tone: "info", icon: "clock", t: E2(`${n} todavía no contesta. Mientras tanto vale el total que ya aceptó.`, `${n} has not answered yet. Meanwhile the total they accepted stands.`) },
    { type: "acts", items: [{ l: E2("Retirar el cambio", "Withdraw the change"), v: "secondary", icon: null, off: c.pending, onClick: () => paso("retirar", E2("Retirado. Sigue el total de antes.", "Withdrawn. The earlier total stands.")) }] });
  if (t) out.push(filas(t, E2("TOTAL POR ESCRITO", "WRITTEN TOTAL"), t.status === "accepted" ? `${E2("aceptado", "accepted")} ${t.aceptado ? nm(t.aceptado) : ""}` : t.status === "declined" ? E2("no contrató", "did not hire") : t.status === "expired" ? `${E2("venció el", "expired on")} ${nm(t.vence)}` : `${E2("vale hasta el", "valid until")} ${nm(t.vence)}`));
  // PR-2a D · De una vez: se marca hecha y ya. Ni total por escrito, ni cerrar sin total.
  if (p.una) {
    if (conf) {
      const noVino = p.pasoHora && !p.paso ? confirmaNoLlego(c, x, () => c.run(() => citaResponder(id, x.numero, "nollego", null), E2(`Anotado. ${n} ya lo sabe y puede decir si sí estuvo.`, `Noted. ${n} knows and can say if they were there.`))) : null;
      if (noVino) out.push(...noVino);
      else if (p.pasoHora) out.push({ type: "acts", items: [{ l: E2("Ya se hizo", "It is done"), v: "primary", icon: "check", off: c.pending, onClick: () => paso("hecha", E2(`Anotado. ${n} ya lo sabe.`, `Noted. ${n} knows.`)) },
        { l: E2("No llegó", "No-show"), v: "secondary", icon: null, off: c.pending || !!p.paso, onClick: () => abreNoLlego(c, x.numero) }] });
      out.push({ type: "note", tone: "info", t: p.pasoHora ? E2("Es una cita de una vez: te pagan en la oficina el precio que vio al reservar; lo del gobierno, si hay, lo paga aparte a la agencia. No lleva total por escrito.", "This is a one-time appointment: they pay you at the office the price they saw when booking; any government fee they pay separately to the agency. It has no written total.") : E2("Cuando llegue la hora marcas aquí si ya se hizo o si no llegó. Te pagan en la oficina el precio que vio al reservar.", "When the time comes, mark here whether it is done or they did not come. They pay you at the office the price they saw when booking.") });
    }
    if (p.siPaso) out.push({ type: "note", tone: "warn", icon: "clock", t: E2("Nadie marcó esta cita y se cerró sola. Si sí se dio, dilo.", "Nobody marked this appointment and it closed on its own. If it did take place, say so.") },
      { type: "acts", items: [{ l: E2("Sí se hizo", "It did happen"), v: "primary", icon: "check", off: c.pending, onClick: () => paso("sipaso", E2(`Listo. ${n} ya lo sabe.`, `Done. ${n} knows.`)) }] });
    if (p.disputa && x.st === "done") out.push({ type: "note", tone: "info", icon: "info", t: E2(`Marcaste que no llegó y ${n} dice que sí estuvo. Quedó escrito lo que dijo cada uno.`, `You marked a no-show and ${n} says they were there. What each of you said is on record.`) });
    out.push(...escribirle(c, x, p, n), ...salidasCita(c, x), ...ayudaCita(c, x.numero, n));
    return { blocks: out, ed: null };
  }
  if (conf && !p.paso) {
    const noVino = p.pasoHora ? confirmaNoLlego(c, x, () => c.run(() => citaResponder(id, x.numero, "nollego", null), E2(`Anotado. ${n} ya lo sabe y puede decir si sí estuvo.`, `Noted. ${n} knows and can say if they were there.`))) : null;
    if (noVino) out.push(...noVino);
    else if (p.pasoHora && !x.pregunta?.abierta) out.push({ type: "acts", items: [{ l: E2("Pasó la consulta", "Consultation done"), v: "primary", icon: "check", off: c.pending, onClick: () => paso("consulta", E2("Anotado. Ahora manda el total por escrito.", "Noted. Now send the written total.")) },
      { l: x.dom ? E2("No había nadie", "Nobody home") : E2("No llegó", "No-show"), v: "secondary", icon: null, off: c.pending, onClick: () => abreNoLlego(c, x.numero) }] });
    out.push({ type: "note", tone: "info", t: p.pasoHora ? E2("Después de la consulta le mandas el total por escrito: el honorario y lo del gobierno, por separado. Nada se cobra en la app.", "After the consultation you send the written total: the fee and the government fee, separately. Nothing is charged in the app.") : E2("Cuando llegue la hora marcas aquí si la consulta pasó o si no llegó.", "When the time comes, mark here whether it took place or they did not come.") });
  }
  if (p.siPaso) out.push({ type: "note", tone: "warn", icon: "clock", t: E2("Nadie marcó esta consulta y se cerró sola. Si sí se dio, dilo y manda el total.", "Nobody marked this consultation and it closed on its own. If it did take place, say so and send the total.") },
    { type: "acts", items: [{ l: E2("Sí pasó", "It did happen"), v: "primary", icon: "check", off: c.pending, onClick: () => paso("sipaso", E2(`Listo. ${n} ya lo sabe: manda el total.`, `Done. ${n} knows: send the total.`)) }] });
  const F = c.form<ProF>(`tot:${x.numero}`, { fee: aDolares(t?.fee ?? p.honorario), gov: aDolares(t ? t.gov || t.gobIn : p.gov), como: t?.como ?? (t?.gov || p.gx ? "aparte" : ""), hrs: t?.hours ?? p.hrs ?? "", xn: "", xp: "", mot: "" }), z = F.d;
  const espera = conf && (p.paso === "consulted" || p.paso === "quote"), contratado = conf && p.paso === "hired";
  if (p.disputa && espera) out.push({ type: "note", tone: "warn", icon: "info", t: E2(`Marcaste que no llegó y ${n} dice que sí estuvo. Mándale el total o cierra la consulta sin total.`, `You marked a no-show and ${n} says they were there. Send the total or close the consultation with no total.`) });
  if (contratado) out.push({ type: "acts", items: [
    { l: E2("Terminó el trámite", "Case finished"), v: ab ? "secondary" : "primary", icon: "check", off: c.pending || !!cambio, onClick: () => paso("terminado", E2(`${n} ya sabe que su trámite terminó.`, `${n} now knows the case is finished.`)) },
    { l: cambio ? E2("Mandar otro cambio", "Send another change") : E2("Cambiar el precio", "Change the price"), v: ab === "cambio" ? "primary" : "secondary", icon: null, off: c.pending, onClick: () => abrir("cambio") },
    { l: E2("No puedo seguir", "I cannot continue"), v: ab === "nopuedo" ? "primary" : "secondary", icon: null, off: c.pending, onClick: () => abrir("nopuedo") }] });
  if (contratado && ab === "nopuedo") {
    const m = c.ui.proM as MotOficina | null, cerca = c.ui.proCerca as boolean | null, f = (c.ui.proF as string) ?? "", hable = !!c.ui.proHable;
    out.push({ type: "chips", k: E2("¿POR QUÉ?", "WHY?"), help: E2("De esta lista; no escribas nada del caso.", "From this list; do not write anything about the case."), items: (Object.keys(MOT_OFICINA) as MotOficina[]).map((k) => ({ l: nm(MOT_OFICINA[k]), v: m === k ? "selected" : "filter", onClick: () => c.setUi({ proM: k }) })) },
      { type: "chips", k: E2("¿TIENE UNA FECHA EN LOS PRÓXIMOS 7 DÍAS?", "A DATE WITHIN THE NEXT 7 DAYS?"), items: [[true, E2("Sí", "Yes")], [false, "No"]].map(([v, l]) => ({ l: l as string, v: cerca === v ? "selected" : "filter", onClick: () => c.setUi({ proCerca: v }) })) });
    if (cerca) out.push({ type: "chips", k: E2("¿QUÉ DÍA?", "WHICH DAY?"), items: [0, 1, 2, 3, 4, 5, 6, 7].map((d) => { const ymd = sumaDias(x.ymd, d - x.dia); return { l: diaL(c, ymd, d), v: f === ymd ? "selected" : "filter", onClick: () => c.setUi({ proF: ymd }) }; }) },
      { type: "chips", k: E2("HABLA PRIMERO CON EL CLIENTE", "TALK TO THE CLIENT FIRST"), items: [{ l: E2("Ya hablé con el cliente", "I already talked to the client"), v: hable ? "selected" : "filter", onClick: () => c.setUi({ proHable: !hable }) }] });
    out.push({ type: "note", tone: "warn", icon: "warning", t: E2(`Se cierra el trámite y ${n} lo sabe en el momento, con su total aceptado, la fecha y otros profesionales. Entrégale sus papeles y su expediente. «No puedo tomarlo» no se le enseña.`, `The case closes and ${n} knows right away, with the accepted total, the date and other professionals. Give them their papers and file. “I cannot take it” is not shown to them.`) },
      ...((() => { const L = [!m && E2("el motivo", "the reason"), cerca === null && E2("si tiene una fecha cerca", "whether a date is coming up"), cerca && !f && E2("qué día", "which day"), cerca && !hable && E2("hablar con el cliente", "talking to the client")].filter(Boolean); return L.length ? [{ type: "note", tone: "warn", t: `${E2("Falta: ", "Still needed: ")}${L.join(" · ")}.` } as Bloque] : []; })()),
      { type: "acts", items: [{ l: E2("Sí, dejar el trámite", "Yes, drop the case"), v: "danger", icon: "close", off: c.pending || !m || cerca === null || (cerca && (!f || !hable)), onClick: () => { if (m) paso("nopuedo", E2(`Cerrado. ${n} ya lo sabe.`, `Closed. ${n} knows.`), { m, cerca: !!cerca, fecha: cerca ? f : null, hable }); } },
        { l: E2("No, seguir", "No, continue"), v: "secondary", icon: null, onClick: () => abrir() }] });
  }
  if (espera || p.renueva || (contratado && ab === "cambio")) {
    const fee = numeroDe(z.fee, LIM_TOTAL.fee, 0) || 0, { gov, como, gobIn } = gobF(z), cambia = contratado, T = totalPro(p.det, fee, gov), van = cambia && t ? t.extras.filter((_, i) => t.extrasOk.includes(i)).reduce((s, e) => s + e.cents, 0) : 0;
    const partes = [`${E2("honorario", "fee")} ${usd(fee)}`, ...(T.credit ? [`− ${E2("crédito", "credit")} ${usd(T.credit)}`] : []), ...(gov ? [`+ ${E2("gobierno", "government")} ${usd(gov)}`] : []), ...(como === "incluida" ? [`${E2("con la tarifa del gobierno dentro", "with the government fee inside")}${gobIn ? ` ${usd(gobIn)}` : ""}`] : []), ...(van ? [`+ ${E2("extras que ya aceptó", "extras already accepted")} ${usd(van)}`] : [])].join(" ");
    if (p.renueva) out.push({ type: "note", tone: "info", icon: "clock", t: E2(`${n} no contestó a tiempo. Puedes mandarle otro total sin repetir la consulta.`, `${n} did not answer in time. You can send another total without repeating the consultation.`) });
    out.push({ type: "group", k: cambia ? E2("EL TOTAL NUEVO, POR ESCRITO", "THE NEW TOTAL, IN WRITING") : p.paso === "quote" || p.renueva ? E2("MANDAR UNA VERSIÓN NUEVA", "SEND A NEW VERSION") : E2("EL TOTAL, POR ESCRITO", "THE TOTAL, IN WRITING") });
    if (cambia) out.push({ type: "chips", k: E2("¿POR QUÉ CAMBIA?", "WHY DOES IT CHANGE?"), items: (Object.keys(MOT_CAMBIO) as MotCambio[]).map((k) => ({ l: nm(MOT_CAMBIO[k]), v: z.mot === k ? "selected" : "filter", onClick: () => F.set({ mot: k }) })) });
    out.push(cajaDinero(E2, { k: E2("TU HONORARIO", "YOUR FEE"), val: z.fee, enteros: true, cero: false, max: 100_000, ph: "350", onChange: (v) => F.set({ fee: v }) }),
      { type: "chips", k: E2("¿Y LA TARIFA DEL GOBIERNO?", "AND THE GOVERNMENT FEE?"), items: ([["aparte", E2("Aparte", "Separate")], ["incluida", E2("Ya incluida", "Already included")], ["no", E2("No lleva", "None")]] as const).map(([k, l]) => ({ l, v: como === k ? "selected" : "filter", onClick: () => F.set({ como: k }) })) },
      ...(como === "no" ? [] : [cajaDinero(E2, { k: como === "incluida" ? E2("CUÁNTO DE TU HONORARIO ES LA TARIFA · OPCIONAL", "HOW MUCH OF YOUR FEE IS THE GOVERNMENT FEE · OPTIONAL") : E2("TARIFA DEL GOBIERNO · APARTE · OPCIONAL", "GOVERNMENT FEE · SEPARATE · OPTIONAL"), val: z.gov, enteros: true, cero: true, max: 50_000, ph: "0", onChange: (v) => F.set({ gov: v }), help: como === "incluida" ? E2("No se suma: el cliente lee que tu total ya la incluye y que la pagas tú a la agencia.", "It is not added: the client reads that your total already includes it and that you pay the agency.") : como === "aparte" && !gov ? E2("Si no pones cuánto es, el cliente lee que no está en el total.", "If you leave the amount out, the client reads that it is not in the total.") : E2("La paga el cliente a la agencia. To’Latino nunca la cobra.", "The client pays it to the agency. To’Latino never charges it.") })]),
      { type: "field", k: E2("HORAS ESTIMADAS · OPCIONAL", "ESTIMATED HOURS · OPTIONAL"), val: z.hrs, ph: "8–15", max: 9, onChange: (v) => F.set({ hrs: v.replace(/[^0-9–-]/g, "") }), help: E2("Si pasa, le pides su OK antes.", "If it goes over, ask for their OK first.") },
      { type: "field", k: E2("EXTRA OPCIONAL · OPCIONAL", "OPTIONAL EXTRA · OPTIONAL"), val: z.xn, ph: E2("Ej. Traducción certificada", "e.g. Certified translation"), max: 60, onChange: (v) => F.set({ xn: v }) },
      ...(z.xn.trim() ? [cajaDinero(E2, { k: E2("PRECIO DEL EXTRA", "EXTRA PRICE"), val: z.xp, enteros: true, cero: false, max: 10_000, ph: "60", onChange: (v) => F.set({ xp: v }), help: E2("El cliente lo acepta aparte; puede traerlo él.", "The client accepts it separately; they can bring it themselves.") })] : []),
      { type: "note", tone: "ink", icon: "law", t: `${cambia ? E2("Total nuevo", "New total") : E2("Total por escrito", "Written total")}: ${usd(T.total + van)} (${partes}). ${E2("Vale", "Valid")} ${diasTxt(p.totalDias, es)}. ${cambia ? E2(`Hasta que ${n} lo acepte, vale el de antes.`, `Until ${n} accepts it, the earlier one stands.`) : E2("Nadie garantiza un resultado: es lo que cobras por el trabajo.", "No one guarantees a result: it is what you charge for the work.")}` });
    if (espera) out.push(...(ab === "sintotal" ? [{ type: "note", tone: "warn", icon: "warning", t: E2(`Se cierra la consulta de ${n} sin contratar${p.paso === "quote" ? " y el total que mandaste deja de valer" : ""}. ${n} lo sabe.`, `${n}’s consultation closes without hiring${p.paso === "quote" ? " and the total you sent is no longer valid" : ""}. ${n} is told.`) } as Bloque,
      { type: "acts", items: [{ l: E2("Sí, cerrar sin total", "Yes, close with no total"), v: "danger", icon: "close", off: c.pending, onClick: () => paso("sintotal", E2(`Cerrada. ${n} ya lo sabe.`, `Closed. ${n} knows.`)) }, { l: E2("No, seguir", "No, continue"), v: "secondary", icon: null, onClick: () => abrir() }] } as Bloque]
      : [{ type: "acts", items: [{ l: E2("Cerrar sin total", "Close with no total"), v: "secondary", icon: null, off: c.pending, onClick: () => abrir("sintotal") }] } as Bloque]));
    out.push(...escribirle(c, x, p, n), ...ayudaCita(c, x.numero, n));
    const sinEso = [!(fee > 0) && E2("tu honorario", "your fee"), cambia && !z.mot && E2("por qué cambia", "why it changes"), !!z.xn.trim() && !(numeroDe(z.xp, LIM_TOTAL.xp, 0) > 0) && E2("el precio del extra", "the extra’s price")].filter(Boolean);
    if (sinEso.length) out.push({ type: "note", falta: true, tone: "warn", t: `${E2("Para mandarlo falta: ", "To send it, add: ")}${sinEso.join(" · ")}.` });
    return { blocks: out, ed: { F, l: cambia ? E2("Mandar el total nuevo", "Send the new total") : E2("Mandar el total por escrito", "Send the written total"), valid: fee > 0 && (como === "no" || !malEscrito(E2, z.gov, LIM_TOTAL.gov)) && (!cambia || !!z.mot) && (!z.xn.trim() || numeroDe(z.xp, LIM_TOTAL.xp, 0) > 0), always: true,
      apply: (q: ProF) => totalMandar(id, x.numero, { fee: numeroDe(q.fee, LIM_TOTAL.fee, 0), ...gobF(q), hours: q.hrs || null, extras: q.xn.trim() ? [{ es: q.xn.trim(), cents: numeroDe(q.xp, LIM_TOTAL.xp, 0) }] : [], motivo: cambia ? q.mot : null }),
      toast: cambia ? E2(`${n} ya ve el total nuevo. Falta su OK.`, `${n} now sees the new total. Their OK is pending.`) : E2(`${n} ya tiene el total por escrito.`, `${n} now has the written total.`) } };
  }
  if (x.st === "done" && p.cierre && ["sinterminar", "sintotal", "nohire"].includes(p.paso ?? "")) {
    const Q = { cliente: E2("El cliente", "The client"), oficina: E2("Tu oficina", "Your office"), vencio: E2("Venció el total", "The total expired"), sistema: E2("Se cerró sola", "Closed on its own") }, mot = p.motivo ? { ...MOT_OFICINA, ...MOT_CLIENTE }[p.motivo as MotOficina] : null;
    out.push({ type: "kv", items: [{ k: E2("LA CERRÓ", "CLOSED BY"), v: Q[p.cierre.por] }, ...(mot ? [{ k: E2("MOTIVO", "REASON"), v: nm(p.cierre.por === "cliente" ? MOT_CLIENTE[p.motivo as keyof typeof MOT_CLIENTE] ?? mot : mot) }] : [])] });
    if (p.cierre.copia) out.push({ type: "note", tone: "warn", icon: "warning", t: E2(`${n} pidió copia de su expediente. Entrégasela.`, `${n} asked for a copy of their file. Give it to them.`) });
  }
  out.push(...escribirle(c, x, p, n), ...salidasCita(c, x), ...ayudaCita(c, x.numero, n));
  return { blocks: out, ed: null };
}
/* Lo que se manda de la tarifa del gobierno: la cantidad se suma solo si va aparte; incluida, solo se dice cuánto del honorario es. */
const gobF = (q: ProF): { gov: number; como: GobComo | null; gobIn: number } => { const n = numeroDe(q.gov, LIM_TOTAL.gov, 0) || 0, como = q.como || (n ? "aparte" : null); return { gov: como === "aparte" ? n : 0, como, gobIn: como === "incluida" ? n : 0 }; };
/* El total por escrito va en dólares enteros, con los topes de lib/total-escrito.ts. */
const LIM_TOTAL = { fee: (t: unknown) => leerDolares(t, { cero: false, max: 100_000 }), gov: (t: unknown) => leerDolares(t, { max: 50_000 }), xp: (t: unknown) => leerDolares(t, { cero: false, max: 10_000 }) };
type ProF = { fee: string; gov: string; /* "" = no lo ha dicho */ como: GobComo | ""; hrs: string; xn: string; xp: string; mot: string };
const aDolares = (cents: number) => (cents ? String(Math.round(cents / 100)) : "");
const sumaDias = (ymd: string, n: number) => new Date(Date.parse(`${ymd}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
/* La oficina escribe primero, sobre esta consulta (mensajes › ESCRIBE_SQL). Va a la conversación de siempre. */
function escribirle(c: Ctx, x: CitaPanel, p: NonNullable<CitaPanel["prof"]>, n: string): Bloque[] {
  if (!p.escribir || !(c.d.kind === "owner" || c.d.partes.includes("all") || c.d.partes.includes("msg"))) return [];
  const { E2 } = c, F = c.form<{ t: string }>(`escribe:${x.numero}`, { t: "" });
  return [{ type: "field", area: true, rows: 2, max: 1000, k: E2(`ESCRIBIRLE A ${n.toUpperCase()}`, `MESSAGE ${n.toUpperCase()}`), val: F.d.t, onChange: (v) => F.set({ t: v }), help: E2("Le llega a Mensajes. Sin teléfonos ni datos del caso.", "It goes to Messages. No phone numbers or case details.") },
    { type: "acts", items: [{ l: E2("Mandar mensaje", "Send message"), v: "secondary", icon: "chat", off: c.pending || !F.d.t.trim(), onClick: () => c.run(() => mensajeResponder(c.d.id, x.numero, F.d.t), E2("Mandado. Sigue en Mensajes.", "Sent. Continue in Messages."), () => F.set({ t: "" })) }] }];
}

/* E-4 · Quien la llevaba ya no está: primero se le pone a alguien (la hora no cambia); hasta entonces no se confirma ni se mueve. */
const viva = (x: { porAsignar: boolean; st: string }) => x.porAsignar && ["pend", "ok", "alt", "seg", "in", "road", "work", "ready", "est", "xtra"].includes(x.st);
function asignarCita(c: Ctx, x: CitaPanel): Bloque[] {
  if (!viva(x)) return [];
  const { E2, es, d } = c, n = x.who.split(" ")[0]!, A = c.ui.asgNum === x.numero ? (c.ui.asg as { no: { es: string; en: string } | null; L: { id: string; nombre: string; foto: string | null }[] } | undefined) : undefined;
  const out: Bloque[] = [{ type: "note", tone: "warn", icon: "users", t: ["in", "est", "work", "xtra", "ready"].includes(x.st) ? E2("Quien la llevaba ya no está en tu equipo y el trabajo ya empezó. Asígnala a quien lo termina; desde ahí se cobra como siempre.", "Whoever had it is no longer on your team and the work already started. Assign it to whoever finishes it; from there it is charged as usual.")
    : E2("Está por asignar: quien la llevaba ya no está en tu equipo. La hora sigue guardada.", "It needs someone: whoever had it is no longer on your team. The time is still held.") }];
  if (!A) out.push({ type: "acts", items: [{ l: E2("Asignar a alguien", "Assign someone"), v: "primary", icon: "users", off: c.pending, onClick: () => { void c.run(() => citaParaAsignar(d.id, x.numero), undefined, (r: { no: { es: string; en: string } | null; L: { id: string; nombre: string; foto: string | null }[] }) => c.setUi({ asgNum: x.numero, asg: { no: r.no, L: r.L } })); } }] });
  else if (A.no || !A.L.length) out.push({ type: "note", tone: "info", t: A.no ? (es ? A.no.es : A.no.en) : E2("Nadie está libre a esa hora. Proponle otra hora por mensaje o cancélala.", "Nobody is free at that time. Suggest another time by message or cancel it.") });
  else out.push({ type: "rows", k: E2("¿QUIÉN LA ATIENDE?", "WHO TAKES IT?"), items: A.L.map((p): Fila => ({ key: p.id, img: p.foto ?? undefined, imgIni: p.nombre.charAt(0), t: p.nombre, chev: !c.pending, dim: c.pending, // mientras la pantalla se pone al día, apagada a la vista: un toque ahí se perdía sin decir nada
    onClick: c.pending ? undefined : () => { void c.run(() => citaAsignar(d.id, x.numero, p.id), E2(`Listo: la cita es de ${p.nombre.split(" ")[0]}. Le avisamos a ${n}.`, `Done: the booking is ${p.nombre.split(" ")[0]}’s. We tell ${n}.`), () => c.setUi({ asgNum: null, asg: undefined })); } })) });
  return out;
}

/* Detalle de una cita (detBlocks k='cita'). */
/* 2 ene (OC) · Un trabajo terminado antes de que este negocio cambiara de dueño, con su garantía vigente: qué se hizo, cuándo y hasta cuándo cubre. */
function garantiaDeAntesDet(c: Ctx, g: GarantiaDeAntes): Sec {
  const { E2, es } = c;
  return { ed: null, blocks: [{ type: "head", eye: E2("GARANTÍA VIGENTE", "WARRANTY IN FORCE"), t: `${E2("Cita", "Booking")} #${g.numero}`, s: es ? g.svc.es : g.svc.en || g.svc.es, onBack: c.closeDet },
    { type: "kv", items: [{ k: E2("SE TERMINÓ", "FINISHED"), v: fechaGarantia(g.hecho, es) }, { k: E2("CUBRE HASTA", "COVERED UNTIL"), v: fechaGarantia(g.hasta, es) }] },
    { type: "note", tone: "info", icon: "shield", t: `${E2("Garantía: ", "Warranty: ")}${cubreTexto(es, { ...g, millas: null })}` },
    { type: "note", tone: "info", icon: "info", t: E2("Este trabajo se terminó con el dueño anterior. Ves lo que hace falta para cumplir la garantía.", "This job was finished under the previous owner. You see what you need to honor the warranty.") }] };
}
export function citaDetalle(c: Ctx): Sec {
  const { E2, es } = c, x = c.citas?.det;
  if (!x && c.citas?.deAntes) return garantiaDeAntesDet(c, c.citas.deAntes);
  if (!x) return { blocks: [{ type: "head", t: E2("Cita no encontrada", "Booking not found"), onBack: c.closeDet }, { type: "empty", icon: "calendar", t: E2("Esa cita no existe", "That booking does not exist"), s: E2("Puede ser de otro negocio.", "It may belong to another business.") }], ed: null };
  const nm = (b: { es: string; en: string }) => (es ? b.es : b.en || b.es), who = { numero: x.numero, who: x.who }, n = x.who.split(" ")[0];
  // La cita que nació de una urgencia dice una sola ventana: la de llegada (of.win), la misma de «FRANJA»; las demás, su duración.
  const cuando = `${diaL(c, x.ymd, x.dia)} · ${hora(x.m)} – ${hora(x.of?.emer && x.of.win != null ? x.of.win : x.m + x.dur)}`, tg = enSuSitio(c, x) ?? TG(E2)[x.st];
  const cero = x.cuenta?.visita ? visitaCero(x.cuenta.visita, es) : null;
  const out: (Bloque | null)[] = [
    cabezaDe(c, x.who, x.numero, { type: "head", eye: `${E2("CITA", "BOOKING")} · ${x.who.toUpperCase()}`, t: `${E2("Cita", "Booking")} #${x.numero}`, s: `${nm(x.svc)}${x.cant.u ? ` · ${cantidadTexto(x.cant, es)}` : ""} · ${cuando}${tg ? ` · ${tg[0]}` : x.st === "pend" ? E2(" · POR CONFIRMAR", " · TO CONFIRM") : ""}`, onBack: c.closeDet }),
    { type: "kv", items: [
      { k: E2("CLIENTE", "CLIENT"), v: x.para === "me" || !x.nombre ? x.who : `${x.nombre}${x.edad ? ` · ${x.edad}${E2(" años", " yrs")}` : ""} (${E2("la pidió", "booked by")} ${x.who})` },
      { k: E2("CUÁNDO", "WHEN"), v: cuando }, ...(x.con ? [{ k: E2("CON", "WITH"), v: x.con }] : []),
      ...((x.tapada || ((x.salud || (x.prof && !x.prof.una)) && !x.total && !x.gratis)) ? [] : [{ k: x.prof?.una ? E2("TE PAGAN A TI", "PAID TO YOU") : E2("TOTAL", "TOTAL"), v: totalL(c, x) }]), ...(cero && !cero.gratis && !x.est?.estimado && !x.est?.extras.length && !x.est?.siNo ? [{ k: E2("LA VISITA · ASÍ LO LEE EL CLIENTE", "THE VISIT · WHAT THE CLIENT READS"), v: cero.largo }] : []), // HGR-40 · DO-1 · en Salud sin número, «En la consulta» lo dice; en un trámite, «Precio» y el total por escrito
      ...(x.dep ? [{ k: E2("DEPÓSITO", "DEPOSIT"), v: !veCobro(c, x) ? money(x.dep) : `${money(x.dep)} · ${x.cuenta?.banco ? E2(`${money(x.cuenta.banco)} los devolvió el banco`, `the bank returned ${money(x.cuenta.banco)}`) : x.pago === "captured" ? E2("cobrado", "charged") : x.pago === "held" ? (["pend", "seg", "alt"].includes(x.st) ? E2("retenido hasta que confirmes", "held until you confirm") : E2("todavía no se cobró: se sigue intentando", "not charged yet: we keep trying")) : x.pago === "failed" ? E2("no se cobró: la cita quedó sin depósito", "not charged: this booking has no deposit") : x.pago === "refunded" ? E2("devuelto", "refunded") : x.pago === "partially_refunded" ? `${money(x.devuelto)} ${E2("devueltos", "refunded")}` : x.pago === "released" ? E2("liberado", "released") : "—"}` }] : []),
      ...(x.tel ? [{ k: E2("TELÉFONO", "PHONE"), v: x.tel.replace(/^\+1(\d{3})(\d{3})(\d{4})$/, "($1) $2-$3") }] : x.telYa ? [{ k: E2("TELÉFONO", "PHONE"), v: E2("Ya no se ve: escríbele por Mensajes", "No longer shown: write through Messages") }] : []),
    ] },
    ...notaSilla(c, x),
  ];
  out.push(...asignarCita(c, x));
  const det: Fila[] = [
    ...x.opts.map((o) => ({ icon: "check", t: `${nm(o.g)}: ${nm(o.o)}`, r: o.p ? `${o.p > 0 ? "+" : "−"}${money(Math.abs(o.p))}` : undefined, compact: true, chev: false } as Fila)),
    ...x.adds.map((a) => ({ icon: "plus", t: nm(a.name), r: `+${money(a.cents)}`, compact: true, chev: false } as Fila)),
  ];
  if (det.length) out.push({ type: "rows", k: E2("LO QUE PIDIÓ", "WHAT THEY ASKED FOR"), items: det });
  // Profesionales (4l): cómo, la situación y la nota privada.
  if (x.prof) {
    const p = x.prof, SIT: Record<string, [string, string]> = { primera: ["Primera vez", "First time"], caso: ["Ya tiene un caso", "Has a case"], carta: ["Le llegó una carta", "Got a letter"], fecha: ["Tiene fecha límite", "Has a deadline"] };
    const MO: Record<string, [string, string]> = { oficina: ["En la oficina", "At the office"], video: ["Por video", "By video"], telefono: ["Por teléfono", "By phone"] };
    out.push({ type: "kv", items: [{ k: E2("CÓMO", "HOW"), v: (MO[p.modo] ?? MO.oficina!)[es ? 0 : 1] }, { k: E2("PRECIO", "PRICE"), v: nm(p.precio) }, ...(p.sit ? [{ k: E2("SITUACIÓN", "SITUATION"), v: (SIT[p.sit] ?? [p.sit, p.sit])[es ? 0 : 1] }] : [])] });
    if (p.nota) out.push({ type: "note", tone: "warn", icon: "lock", t: `${E2("Nota del cliente (privada): ", "Client note (private): ")}${p.nota}` });
    if (p.resp.length) out.push({ type: "rows", k: E2("SUS RESPUESTAS · PRIVADAS", "THEIR ANSWERS · PRIVATE"), items: p.resp.map((z, i) => ({ key: `r${i}`, icon: "lock", t: z.a, s: nm(z.q), compact: true, chev: false }) as Fila) });
  }
  // Doctores (4j): el seguro, para quién, el motivo y la nota (cifrada; se borra a los sp_notas_purga_dias de la cita).
  if (x.sal) {
    const s = x.sal, MOT: Record<string, [string, string]> = { nuevo: ["Algo nuevo", "Something new"], seguimiento: ["Seguimiento", "Follow-up"], receta: ["Receta o resultados", "Prescription or results"], papeles: ["Papeles (trabajo, escuela)", "Forms (work, school)"], chequeo: ["Chequeo", "Checkup"] };
    const PA: Record<string, [string, string]> = { yo: ["El paciente", "The patient"], hijo: ["Su hijo o hija", "Their child"], otro: ["Otra persona", "Someone else"], mascota: ["Su mascota", "Their pet"] };
    out.push({ type: "kv", items: [
      // Seguridad · S-36 · Cerrada la cita (o en la vista del equipo) no llegan: la fila no sale.
      ...(s.para !== "mascota" && (s.ninguno || s.seguro) ? [{ k: E2("SEGURO", "INSURANCE"), v: s.ninguno || !s.seguro ? E2("Sin seguro", "No insurance") : `${nm(s.seguro)}${s.last4 ? ` · ••• ${s.last4}` : ""}${s.acepta ? "" : E2(" · no está en tu lista: paga sin seguro", " · not on your list: pays uninsured")}` }] : []),
      ...(s.para ? [{ k: E2("PARA", "FOR"), v: (PA[s.para] ?? PA.yo!)[es ? 0 : 1] }] : []), ...(nm(s.precio) ? [{ k: E2("EN LA CONSULTA", "AT THE VISIT"), v: nm(s.precio) }] : []),
      ...(s.ses ? [{ k: E2("SESIÓN DEL PAQUETE", "PACKAGE SESSION"), v: E2(`${s.ses.n} de ${s.ses.de}`, `${s.ses.n} of ${s.ses.de}`) }] : []),
      ...(s.motivo ? [{ k: E2("MOTIVO", "REASON"), v: (MOT[s.motivo] ?? [s.motivo, s.motivo])[es ? 0 : 1] }] : []),
      ...(s.tele ? [{ k: E2("CÓMO", "HOW"), v: E2("Por video", "By video") }] : []),
      ...(s.interp ? [{ k: E2("INTÉRPRETE", "INTERPRETER"), v: E2("Lo pidió · si no tienes, avísale antes de la cita", "Requested · if you have none, tell them before the visit") }] : []),
    ] });
    if (s.nota) out.push({ type: "note", tone: "warn", icon: "lock", t: `${E2("Nota del paciente (privada): ", "Patient note (private): ")}${s.nota}` });
    if (x.st === "seg") out.push({ type: "note", tone: "info", icon: "clock", t: E2(`Le dijiste que no aceptan su seguro. ${n} tiene ${horasTxt(s.segH, true)} para seguir sin seguro o buscar otro consultorio; si no elige, la hora se libera sola.`, `You said their insurance is not accepted. ${n} has ${horasTxt(s.segH, false)} to continue uninsured or look elsewhere; if not, the time frees up automatically.`) });
  }
  else if (x.tapada && !x.salud) out.push({ type: "note", tone: "info", icon: "lock", t: E2("Lo que se pidió en esta cita es privado: aquí solo lo ve el negocio.", "What was requested in this booking is private: only the business sees it here.") });
  else if (x.salud) out.push({ type: "note", tone: "info", icon: "lock", t: E2("El servicio, el seguro y lo que escribió el paciente son datos de salud: aquí solo los ve el consultorio.", "The service, the insurance and what the patient wrote are health data: only the clinic sees them here.") });
  if (x.late && x.st === "ok") out.push({ type: "note", tone: "warn", icon: "clock", t: E2(`Avisó que llega ${x.late} min tarde.`, `They said they will be ${x.late} min late.`) });
  if (x.cant.u) out.push({ type: "kv", items: [{ k: E2("CANTIDAD", "QUANTITY"), v: cantidadTexto(x.cant, es) }] });
  // BEL-4 · Belleza a domicilio: las millas mientras espera, la dirección al confirmar; terminada o cancelada, solo que fue a domicilio.
  if (x.dom && !x.rubro) out.push({ type: "kv", items: [{ k: E2("DÓNDE", "WHERE"), v: `${E2("A domicilio", "At the client’s place")}${x.casaDom ? ` · ${dirTexto(c, x.casaDom)}` : ""}` }] });
  if (x.of) {
    const L: Record<string, [string, string]> = { ce: ["Check engine", "Check engine"], bat: ["Batería", "Battery"], temp: ["Temperatura", "Temperature"], abs: ["Frenos o ABS", "Brakes or ABS"], oil: ["Aceite", "Oil"], tpms: ["Presión de gomas", "Tire pressure"] };
    const A: Record<string, [string, string]> = { cocina: ["Cocina", "Kitchen"], bano: ["Baño", "Bathroom"], sotano: ["Sótano", "Basement"], cuarto: ["Cuarto", "Bedroom"], sala: ["Sala", "Living room"], afuera: ["Afuera", "Outside"], toda: ["Toda la casa", "Whole house"] };
    const o = x.of, it = (k: string, v: string) => ({ k, v });
    out.push({ type: "kv", items: [
      ...(o.veh ? [it(E2("VEHÍCULO", "VEHICLE"), `${o.veh}${o.mi ? ` · ${o.mi.toLocaleString("en-US")} mi` : ""}`), it(E2("EL CLIENTE", "THE CLIENT"), o.w === "deja" ? E2("Lo deja y le avisas", "Drops it off; you text them") : o.w === "dom" ? E2("Vas donde está el carro", "You go to the car") : E2("Espera en el taller", "Waits at the shop"))] : []),
      // B3 · placa y VIN del vehículo de la cita, «va por seguro» y las respuestas a las preguntas del servicio (lo que el cliente puso al reservar).
      ...(o.placa ? [it(E2("PLACA", "PLATE"), o.placa)] : []), ...(o.vin ? [it("VIN", o.vin)] : []),
      ...(o.seguro != null ? [it(E2("VA POR SEGURO", "INSURANCE CLAIM"), o.seguro ? E2("Sí", "Yes") : E2("No", "No"))] : []),
      ...(o.mayor ? [it(E2("EDAD", "AGE"), E2(`Confirmó ${o.mayor} años o más`, `Confirmed ${o.mayor} or older`))] : []),
      ...o.respuestas.map((x) => it(es ? x.q.es : x.q.en || x.q.es, x.a)),
      ...(o.luces.length ? [it(E2("LUCES ENCENDIDAS", "LIGHTS ON"), o.luces.map((k) => (L[k] ?? [k, k])[es ? 0 : 1]).join(" · "))] : []),
      ...(o.casa ? [it(E2("CASA", "HOME"), `${dirTexto(c, o.casa)}${o.inq ? E2(" · inquilino con permiso del landlord", " · renter with landlord’s permission") : ""}`)] : []), ...(o.hogar ? [it(E2("FRANJA", "WINDOW"), `${hora(x.m)} – ${hora(o.win ?? x.m + 120)}`)] : []),
      // Auto C1 · A domicilio: dónde está el carro (exacto con la cita confirmada; antes, la zona y las millas) y la franja de 2 h.
      ...(o.dom ? [it(o.lugar?.exacto && o.lugar.ruta != null ? E2("RECOGER", "PICK UP") : E2("DÓNDE ESTÁ EL CARRO", "WHERE THE CAR IS"), o.lugar?.exacto ? `${o.lugar.texto}${o.lugar.ref ? ` · ${o.lugar.ref}` : ""}` : o.lugar?.millas != null ? `${E2("Zona aproximada", "Approximate area")} · ${o.lugar.millas} mi` : E2("La dirección se ve al confirmar", "The address shows once you confirm")), ...(o.lugar?.exacto && o.lugar.dest ? [it(o.lugar.ruta != null ? E2("ENTREGAR", "DELIVER") : E2("A DÓNDE LO LLEVA", "TOW TO"), o.lugar.dest)] : []), ...(o.lugar?.exacto && o.lugar.ruta != null ? [it(E2("RECORRIDO", "DISTANCE"), E2(`${o.lugar.ruta} mi en línea recta`, `${o.lugar.ruta} mi in a straight line`))] : []), it(E2("FRANJA", "WINDOW"), `${hora(x.m)} – ${hora(o.win ?? x.m + 120)}`)] : []),
      ...(o.area ? [it(E2("DÓNDE", "WHERE"), (A[o.area] ?? [o.area, o.area])[es ? 0 : 1])] : []),
      ...(o.casa?.exacto ? [it(E2("CÓMO ENTRAR", "ACCESS"), o.casa.llave ? (o.casa.entrada ? `${E2("No estará: ", "Not home: ")}${o.casa.entrada}` : E2("No estará", "Not home")) : E2("Estará en casa", "Will be home"))] : []),
      ...(o.piezas ? [it(E2("PIEZAS VIEJAS", "OLD PARTS"), E2("Las quiere de vuelta", "Wants them back"))] : []),
    ] });
  }
  if (x.plan) out.push({ type: "note", tone: "info", icon: "calendar", t: E2(`Visita del plan ${x.plan}: la paga el plan cada mes. Si hace falta algo más, pregúntale con «Encontré algo más».`, `Plan visit ${x.plan}: the plan pays for it monthly. If something else is needed, ask with “Found something else”.`) });
  if (x.plan && (x.st === "ok" || x.st === "road")) out.push({ type: "note", tone: "info", icon: "calendar", t: E2("Si llegas y no hay nadie, la primera del mes se repone sin costo y queda puesta sola en tu agenda; la siguiente cuenta como hecha.", "If you arrive and nobody is home, the first one in the month is made up at no cost and is added to your schedule; the next one counts as done.") });
  if (x.pre) out.push({ type: "note", tone: "info", icon: "dollar", t: E2(`Reservó con el ${x.pre.num.startsWith("Q") ? "presupuesto" : "pre-estimado"} ${x.pre.num}: ${rangoCot(x.pre.lo, x.pre.hi)}. ${x.desde || x.est?.conEst ? "Si el estimado se pasa, explica por qué en cada línea." : "Ese es el precio de la cita. Si hace falta algo más, pídelo con «Algo más»."}`, `Booked with ${x.pre.num.startsWith("Q") ? "quote" : "pre-estimate"} ${x.pre.num}: ${rangoCot(x.pre.lo, x.pre.hi)}. ${x.desde || x.est?.conEst ? "If the estimate goes over, explain why on each line." : "That is the price of the booking. If anything else is needed, ask with “Something else”."}`) });
  if (x.nota) out.push({ type: "note", tone: "warn", icon: "edit", t: `${E2("Nota del cliente: ", "Client note: ")}${x.nota}` });
  if (x.fotos.length) out.push({ type: "photos", k: E2("FOTOS DE REFERENCIA", "REFERENCE PHOTOS"), cols: 3, items: x.fotos.map((u) => ({ bg: `url(${u})`, key: u, onClick: () => window.open(u, "_blank", "noopener") })) });
  if (x.st === "alt" && x.alt) out.push({ type: "note", tone: "info", icon: "clock", t: E2(`Propusiste ${diaL(c, x.alt.ymd, dias(x.alt.ymd, x.ymd) + x.dia).toLowerCase()} a las ${hora(x.alt.m)}. ${x.alt.hasta ? `${n} tiene ${hastaEl(x.alt.hasta, true)} para responder. ` : ""}Si no contesta, no hay cita.`, `You proposed ${diaL(c, x.alt.ymd, dias(x.alt.ymd, x.ymd) + x.dia)} at ${hora(x.alt.m)}. ${x.alt.hasta ? `${n} has ${hastaEl(x.alt.hasta, false)} to reply. ` : ""}With no answer, there is no booking.`) });
  if (x.st === "alt") out.push({ type: "acts", pt: "4px", items: [accionNoPuedo(c, x)] }); // te equivocaste o ya no puedes: se suelta el depósito y la hora queda libre
  if (x.cambio && x.st === "ok") {
    // El cliente pidió cambiar su cita confirmada: su hora actual sigue en pie hasta que respondas.
    const nuevo = `${diaL(c, x.cambio.ymd, dias(x.cambio.ymd, x.ymd) + x.dia)} · ${hora(x.cambio.m)}${x.of?.casa || x.of?.dom ? ` – ${hora(x.cambio.m + 120)}` : ""}`; // a domicilio, la franja de llegada
    const otra = x.cambio.con, conEs = otra ? ` y que atienda ${otra}${x.con ? ` en vez de ${x.con}` : ""}` : "", conEn = otra ? ` with ${otra}${x.con ? ` instead of ${x.con}` : ""}` : "";
    out.push({ type: "note", tone: "warn", icon: "calendar", t: E2(`${n} pide cambiarla a ${nuevo}${conEs}. Si no puedes, su cita de ${cuando} sigue en pie.${x.cambio.hasta ? ` Responde ${antesDe(x.cambio.hasta, true)}.` : ""}`, `${n} asks to move it to ${nuevo}${conEn}. If you can't, the ${cuando} booking stands.${x.cambio.hasta ? ` Reply ${antesDe(x.cambio.hasta, false)}.` : ""}`) });
    if (x.cambio.cambiaNota) out.push({ type: "note", tone: "warn", icon: "edit", t: x.cambio.nota ? `${E2("Su nota, si aceptas: ", "Their note, if you accept: ")}${x.cambio.nota}` : x.cambio.nota === "" ? E2("Si aceptas, la cita queda sin nota.", "If you accept, the booking has no note.") : E2("También cambia su nota.", "They also change their note.") });
    out.push({ type: "acts", pt: "4px", items: [
      { l: E2("Aceptar el cambio", "Accept the change"), v: "primary", icon: "check", off: c.pending, onClick: () => c.run(() => citaCambioResponder(c.d.id, x.numero, "aceptar"), E2(`${n} ya ve su nueva hora.`, `${n} now sees the new time.`)) },
      { l: E2("No se puede", "Can't"), v: "secondary", icon: null, off: c.pending, onClick: () => c.run(() => citaCambioResponder(c.d.id, x.numero, "rechazar"), E2(`${n} ya sabe que su cita sigue como estaba.`, `${n} now knows the booking stays as it was.`)) }] });
  }
  // KC (24 dic) · Ya pasó y nadie la marcó: la pregunta, con lo que pasa y cuándo si nadie contesta. Se contesta aquí mismo; abajo quedan los pasos de siempre.
  const Q = x.pregunta, abre = !!Q?.abierta && (x.st === "ok" || x.st === "road"), S1 = (l: string, p: Paso, v: string) => ({ l, v, icon: v === "primary" ? "check" : null, off: c.pending, onClick: () => paso(c, who, p) });
  if (Q?.equipo) out.push({ type: "note", tone: "warn", icon: "clock", t: Q.no ? E2(`Dijiste que no se hizo${Q.si ? ` y ${n} dice que sí` : ""}: la revisa el equipo de To'Latino. Mientras tanto, el dinero no se mueve. Si sí se hizo, márcala.`, `You said it did not happen${Q.si ? ` and ${n} says it did` : ""}: the To'Latino team is reviewing it. Meanwhile, the money does not move. If it did happen, mark it.`) : E2("Nadie ha dicho cómo terminó: la revisa el equipo de To'Latino. Mientras tanto, el dinero no se mueve. Si ya terminó, márcala.", "Nobody has said how it ended: the To'Latino team is reviewing it. Meanwhile, the money does not move. If it is finished, mark it.") });
  if (Q && abre) {
    const s = siNadieContesta({ ...Q, pago: x.pago, queda: Math.max(0, x.dep - x.devuelto - (x.cuenta?.banco ?? 0)) }, "negocio");
    if (!Q.equipo) out.push({ type: "note", tone: "warn", icon: "clock", t: `${Q.si ? E2(`${n} dice que sí se hizo.`, `${n} says it happened.`) : E2("¿Se hizo la cita? Ya pasó y nadie la marcó.", "Did the booking happen? It has passed and nobody marked it.")} ${es ? s.es : s.en}` });
    // «No», con el paso de siempre. Si no le queda ninguno (el cliente dijo que sí; o a domicilio, donde «No había nadie» pide haber marcado «Llegué»), «No se hizo»: lo revisa el equipo.
    // AUT-19 · El taller tiene los dos: no trajo el carro («No llegó») o lo trajo y no se hizo.
    const alEquipo = Q.si || !!x.rubro, niega = Q.equipo ? null : alEquipo ? S1(E2("No se hizo", "It did not happen"), "nosehizo", "secondary") : { l: E2("No llegó", "No-show"), v: "secondary", icon: null, off: c.pending, onClick: () => abreNoLlego(c, x.numero) };
    const noTrajo = enTaller(x) && !Q.si && !Q.no && !Q.equipo, confirma = x.prof || Q.equipo || (alEquipo && !noTrajo) ? null : confirmaNoLlego(c, x, () => paso(c, who, "nollego"));
    out.push(...(confirma ?? [{ type: "acts", pt: "4px", items: [S1(E2("Sí, se hizo", "Yes, it happened"), "sehizo", "primary"), ...(noTrajo ? [noLlegoB(c, x)] : []), ...(niega ? [niega] : [])] } as Bloque]));
    if (niega && alEquipo && !confirma) out.push({ type: "note", tone: "info", t: x.dep ? E2("Si dices que no se hizo, el depósito no vuelve solo: lo revisa el equipo de To'Latino.", "If you say it did not happen, the deposit does not go back on its own: the To'Latino team reviews it.") : E2("Si dices que no se hizo, lo revisa el equipo de To'Latino.", "If you say it did not happen, the To'Latino team reviews it.") });
  }
  if (x.tl.length) out.push({ type: "timeline", k: E2("HISTORIAL", "HISTORY"), items: x.tl.map((t, i) => ({ t: (es ? t.t.es : t.t.en).replace(/(· )1 (línea|line)s\b/, "$11 $2"), s: es ? t.at.es : t.at.en, now: i === x.tl.length - 1 && x.st !== "pend" }))
    .concat(x.st === "pend" ? [{ t: E2("Tu respuesta", "Your reply"), s: E2("AHORA", "NOW"), now: false, future: true } as never] : []) });
  if (x.st === "pend") {
    out.push({ type: "acts", pt: "4px", items: x.porAsignar ? [accionNoPuedo(c, who)] : accionesPend(c, who) });
    if (x.sal && !x.sal.ninguno && x.sal.acepta) out.push({ type: "acts", items: [{ l: E2("No aceptamos su seguro", "We do not take their insurance"), v: "secondary", icon: "insurance", off: c.pending, onClick: () => paso(c, { ...who, segH: x.sal!.segH }, "noseguro") }] });
    out.push({ type: "note", tone: "info", t: E2(`Hasta que respondas, el cliente ve «Solicitud enviada». Nunca se confirma sola. «Otra hora» le propone tu siguiente hora libre.${x.responde ? ` Si no respondes ${antesDe(x.responde, true)}, vence${x.dep && x.pago === "held" ? " y pedimos que se suelte la retención del depósito de su tarjeta" : ""}.` : ""}`, `Until you reply, the client sees “Request sent”. It never confirms itself. “Other time” suggests your next open time.${x.responde ? ` If you don't reply ${antesDe(x.responde, false)}, it expires${x.dep && x.pago === "held" ? " and we ask for the deposit hold to come off their card" : ""}.` : ""}`) });
  }
  // E-4 · Por asignar: hasta que alguien la tome, solo se asigna, se cancela o se le escribe al cliente.
  if (viva(x) && x.st !== "pend" && x.st !== "seg") {
    out.push(...salidasCita(c, x), ...ayudaCita(c, x.numero, n ?? x.who), { type: "acts", items: [{ l: E2("Escribirle", "Message"), icon: "chat", v: "secondary", onClick: () => c.nav(`/panel/${c.d.id}/mensajes`) }] });
    return { blocks: out, ed: null };
  }
  // HGR-14 · Lo que se cobra en persona sale de la cuenta del servidor, la misma que lee el cliente; si algo volvió, se explica igual (porQue).
  const porQue = cuentaTxt(es, x.cuenta), abierta = ["ok", "road", "in", "est", "work", "xtra", "ready"].includes(x.st), pagado = x.dep > 0 && !porQue && !x.cuenta?.banco && (x.cuenta?.deposito ?? 0) > 0;
  // Auto y Hogar (4c): recibido · en camino / llegué · empezar · listo · entregado · no había nadie.
  if (x.rubro) {
    const b = (l: string, p: Paso, v = "primary", icon: string | null = "check") => ({ l, v, icon, off: c.pending, onClick: () => paso(c, who, p) });
    const auto = x.rubro === "auto", dom = !!x.of?.dom, urg = auto && !!x.of?.emer, A = (L: ReturnType<typeof b>[]) => out.push({ type: "acts", items: L });
    // 24 dic · «No había nadie» sale ya en la casa y después de esperar al cliente (citas-salidas › llegadaPuede). Se pregunta antes (AUT-90): con la pregunta abierta, solo ella.
    const nad = x.st === "in" ? c.citas?.salidas?.nadie : null, noHubo = nad?.puede && !nad.ausente ? confirmaNoLlego(c, x, () => paso(c, who, "nadie")) : null;
    // AUT-19 · En el taller, si no trajo el carro: el mismo «No llegó» de siempre, con su pregunta. Desde cuándo vale lo dice el servidor.
    const trajo = x.st === "ok" && x.dia <= 0 && !abre && !Q?.equipo && enTaller(x), noTrajo = trajo ? confirmaNoLlego(c, x, () => paso(c, who, "nollego")) : null;
    // 31 dic · «No ha llegado nadie» sin resolver: va arriba y sin los pasos que el servidor no acepta (ayuda-etapa › frenoPorReclamo); quedan contestar, escribirle, la seguridad y las salidas.
    const ay = c.citas?.ayuda;
    if (x.st === "in" && enCasa(x) && ay?.reason === "noatendio" && (ay.status === "open" || ay.status === "escalated")) return { blocks: [...out, ...ayudaCita(c, x.numero, n ?? x.who),
      { type: "acts", items: [{ l: E2("Escribirle", "Message"), icon: "chat", v: "secondary", onClick: () => c.nav(`/panel/${c.d.id}/mensajes`) }] },
      ...(x.rubro === "hogar" && c.citas?.seg ? [{ type: "pieza", el: <NoMeSientoSeguro numero={x.numero} s={c.citas.seg} es={es} /> } as Bloque] : []), ...salidasCita(c, x)], ed: null };
    if (noTrajo) return { blocks: [...out, ...noTrajo], ed: null };
    if (noHubo) return { blocks: [...out, ...noHubo, ...(x.rubro === "hogar" && c.citas?.seg ? [{ type: "pieza", el: <NoMeSientoSeguro numero={x.numero} s={c.citas.seg} es={es} /> } as Bloque] : [])], ed: null };
    // 21 dic (Auto D-3, cambio 5) · «Recibí el carro» pide el millaje de entrada (opcional): alimenta el historial del cliente sin que el taller vea nada de su vehículo.
    const FR = c.form(`rec:${x.numero}`, { mi: "" });
    if (x.st === "ok" && x.dia <= 0 && auto && !dom && !abre) out.push(cajaCantidad(E2, { k: E2("MILLAJE DE ENTRADA · OPCIONAL", "MILEAGE IN · OPTIONAL"), val: FR.d.mi, decimales: 0, suf: "mi", ph: x.of?.mi != null ? String(x.of.mi) : E2("Ej.: 84000", "E.g.: 84000"), help: E2("Lo que marca el tablero al recibirlo. Queda en la cita.", "What the dashboard reads on arrival. It stays on the booking."), onChange: (v) => FR.set({ mi: v }) }));
    if (x.st === "ok" && x.dia <= 0 && !(abre && auto && !dom)) A(auto && !dom ? [{ ...b(E2("Recibí el carro", "Car received"), "recibido"), onClick: () => c.run(() => noSiMal([FR.d.mi, leerEntero]) ?? citaResponder(c.d.id, x.numero, "recibido", FR.d.mi), E2(`${n} ya sabe que su carro está en el taller.`, `${n} now knows the car is at the shop.`), () => FR.set({ mi: "" })) }, ...(trajo ? [noLlegoB(c, x)] : [])] : [b(E2("Voy en camino", "On my way"), "camino", abre ? "secondary" : "primary", "truck"), b(E2("Llegué", "I arrived"), "llegue", "secondary", null)]);
    if (x.st === "road") A([b(E2("Llegué", "I arrived"), "llegue", abre ? "secondary" : "primary")]);
    // 4d: el estimado (o el precio completo) y «algo más».
    const conEst = !urg && !!x.est?.conEst, armando = !!c.ui.estOpen && ["in", "est"].includes(x.st), xt = !!c.ui.xtOpen && x.st === "work" && !x.parar;
    const estB = { l: x.st === "est" ? E2("Mandar una versión nueva", "Send a new version") : auto ? E2("Armar el estimado", "Build the estimate") : E2("Armar el precio completo", "Build the full price"), v: x.st === "est" ? "secondary" : "primary", icon: "edit", off: c.pending, onClick: () => abrirEstimado(c, x) };
    const retira = (l: string) => ({ l, v: "secondary", icon: null, off: c.pending, onClick: () => c.run(() => citaRetirarEstimado(c.d.id, x.numero), E2(`Retirado: ${n} ya no tiene que contestar.`, `Withdrawn: ${n} no longer has to answer.`)) });
    out.push(...estimadoVista(c, x));
    if (armando) out.push(...estimadoArmar(c, x));
    else if (xt) out.push(...estimadoArmar(c, x, true));
    else {
      if (x.st === "in") A(conEst ? [estB, b(auto && !dom ? E2("Listo para recoger", "Ready for pickup") : E2("Terminé", "Done"), "listo", "secondary", null)] : [b(E2("Empezar", "Start"), "empezar", "primary", "wrench"), b(auto && !dom ? E2("Listo para recoger", "Ready for pickup") : E2("Terminé", "Done"), "listo", "secondary", null)]);
      if (nad?.ausente) out.push(...noPudeEntrar(c, x, nad as typeof nad & { ausente: { llamo: boolean } },
        x.plan ? ` ${deSuPlan(E2)}` : depDetenido(x) ? depVuelve(x.rubro, true) ? E2(` ${n} avisó y dejó cómo entrar: su depósito de ${money(depDetenido(x))} vuelve a su tarjeta.`, ` ${n} said so and left a way in: their ${money(depDetenido(x))} deposit goes back to their card.`) : E2(` Mientras tanto, el depósito de ${money(depDetenido(x))} está en revisión.`, ` Meanwhile, the ${money(depDetenido(x))} deposit is under review.`) : ""));
      else if (nad?.puede) out.push({ type: "acts", items: [{ l: E2("No había nadie", "Nobody home"), v: "secondary", icon: null, off: c.pending, onClick: () => abreNoLlego(c, x.numero) }] });
      else if (nad?.no) out.push({ type: "note", tone: "info", icon: "clock", t: E2(`¿No hay nadie? ${nad.no.es}`, `Nobody home? ${nad.no.en}`) });
      if (x.st === "est") { out.push({ type: "note", tone: "warn", icon: "clock", t: E2(`${n} está revisando ${auto ? "el estimado" : "el precio completo"}. Nada se hace hasta que apruebe.`, `${n} is reviewing the ${auto ? "estimate" : "full price"}. Nothing is done until they approve.`) }); if (x.esperaEst) out.push({ type: "note", tone: "info", icon: "clock", t: siNoContesta(x.esperaEst, "negocio")[es ? "es" : "en"] }); A([estB, retira(E2("Retirar", "Withdraw"))]); }
      if (x.st === "work") { A([b(auto && !dom ? E2("Listo para recoger", "Ready for pickup") : E2("Terminé", "Done"), "listo"), ...(urg || x.parar ? [] : [{ l: E2("Encontré algo más", "Found something else"), v: "secondary", icon: "warning", off: c.pending, onClick: () => abrirEstimado(c, x, true) }])]); out.push(...loFinal(c, x)); }
      if (x.st === "xtra" && !x.parar) out.push({ type: "note", tone: "warn", icon: "clock", t: E2(`Paraste hasta que ${n} decida lo que encontraste. Si dice que no, no se hace ni se cobra.`, `You stopped until ${n} decides. If they say no, it is not done or charged.`) });
      if (x.st === "xtra") { if (x.esperaEst) out.push({ type: "note", tone: "info", icon: "clock", t: siNoContesta(x.esperaEst, "negocio")[es ? "es" : "en"] }); A([x.parar ? b(auto && !dom ? E2("Listo para recoger", "Ready for pickup") : E2("Terminé", "Done"), "listo", "secondary", null) : retira(E2("Retirar y seguir con lo aprobado", "Withdraw and go on with what was approved"))]); }
      if (x.st === "work" || x.st === "xtra") out.push(...pararCita(c, x, n ?? x.who));
      if (x.st === "ready") {
        // 22 dic (D5) · Lo retenido se cobra solo al cerrar (el botón lo dice); lo demás se lo pagan al negocio, y aquí dice cómo.
        const z = x.est?.dinero.cierre ?? { tarjeta: 0, local: 0 }, como = formPago(c, x.numero).d.como;
        // 31 dic · Dijo que no había llegado nadie y contestaste que sí estuviste: se cierra con aviso previo, no a mano.
        const av = x.cierreAvisado, nom = n ?? x.who, enRev = c.citas?.ayuda?.status === "escalated";
        if (av) out.push({ type: "note", tone: "info", icon: "clock", t: enRev ? E2(`${nom} pidió que To'Latino revise la visita. Se cierra cuando el equipo decida.`, `${nom} asked To'Latino to review the visit. It closes once the team decides.`)
          : av.k === "fecha" ? E2(`${nom} dijo que no había llegado nadie, así que le avisamos antes de cerrar. Si no dice nada ${antesDe(av.el, true)}, la visita se cierra sola.`, `${nom} said nobody had come, so we let them know before closing. If they say nothing ${antesDe(av.el, false)}, the visit closes on its own.`)
          : E2(`${nom} dijo que no había llegado nadie. Antes de cerrar la visita le avisamos: si no dice nada en su plazo, se cierra sola.`, `${nom} said nobody had come. We let them know before the visit closes: if they say nothing in time, it closes on its own.`) });
        else if (z.local > 0) out.push(preguntaPago(c, x.numero, z.local));
        if (!av) A([{ ...b(`${auto && !dom ? E2("Lo entregué", "Handed back") : E2("Cerrar la visita", "Close the visit")}${z.tarjeta ? ` · ${E2("se cobran", "charge")} ${money(z.tarjeta)}` : ""}`, "entregado"), onClick: () => paso(c, who, "entregado", { pago: z.local > 0 && como ? como : null }) }]);
        const vuelve = x.est?.dinero.vuelve ?? 0; // 23 dic (DS) · lo que sobra del depósito
        if (vuelve) out.push({ type: "note", tone: "info", icon: "card", t: E2(`Al cerrar vuelven ${money(vuelve)} a la tarjeta de ${n}: es lo que sobró del depósito.`, `Closing sends ${money(vuelve)} back to ${n}'s card: it is what was left of the deposit.`) });
        if (z.tarjeta) out.push({ type: "note", tone: "info", icon: "card", t: E2(`Al cerrar se cobran ${money(z.tarjeta)} a la tarjeta de ${n} y se suelta el resto.`, `Closing charges ${money(z.tarjeta)} to ${n}'s card and releases the rest.`) });
        out.push(...loFinal(c, x));
      }
    }
    if (x.ausencia) { const u = x.ausencia; out.push({ type: "note", tone: "info", icon: "clock", t: E2(`Dijiste que no pudiste entrar: ${u.motivo.es}. «${u.nota}»`, `You said you could not get in: ${u.motivo.en}. “${u.nota}”`) }, ...(u.foto ? [{ type: "photos", k: E2("TU FOTO DEL LUGAR", "YOUR PHOTO OF THE PLACE"), cols: 3, items: [{ bg: `url(${u.foto})`, key: u.foto, onClick: () => window.open(u.foto!, "_blank", "noopener") }] } as Bloque] : [])); }
    if (!armando && !xt) out.push(...pagoMostrador(c, x));
    if (x.st === "done") out.push(...pagoCerrada(c, x, n ?? x.who));
    else if (abierta && porQue) out.push({ type: "note", tone: "info", icon: "card", t: porQue });
    if (x.st === "nos") out.push(...trasNoLlego(c, x));
    if (!x.est?.estimado && !x.est?.extras.length && ["ok", "road", "in", "work", "ready"].includes(x.st)) out.push({ type: "note", tone: "info", t: yaCubierta(x)
      ? (x.plan ? E2("La incluye su plan: no cobras nada al terminar. Si hace falta algo más, le preguntas primero.", "Their plan includes it: you collect nothing when done. If something more is needed, ask first.") : E2("Es por garantía, sin cargo: no cobras nada al terminar. Si hace falta algo más, le preguntas primero.", "It is under warranty, at no charge: you collect nothing when done. If something more is needed, ask first."))
      : !porQue && x.rubro === "hogar" && pagaAlResponder(x.rubro, x.est, x.st)
      ? E2(`Precio completo antes de empezar; si algo cambia, le preguntas primero. Al responderlo, lo que falte se retiene en su tarjeta y se cobra al terminar${depDicho(c, x, pagado)}.${partePersona(es, x.est, true)} Si no llega a responder uno, lo cobras al terminar.`, `Full price before starting; if something changes, ask first. When they answer it, what is left is held on their card and charged when you finish${depDicho(c, x, pagado)}.${partePersona(es, x.est, true)} If they do not get to answer one, collect it when done.`)
      : !porQue && pagaAlResponder(x.rubro, x.est, x.st)
      ? E2(`Nada se hace ni se cobra sin su OK. Al responder tu estimado, el ${loQue(x).es} se retiene en su tarjeta y se cobra al ${dom ? "terminar" : "entregar el carro"}${depDicho(c, x, pagado)}. Si no llega a responder uno, lo cobras ${dom ? "al terminar" : "en el taller"}.`, `Nothing is done or charged without their OK. When they answer your estimate, the ${loQue(x).en} is held on their card and charged ${dom ? "when you finish" : "when you hand back the car"}${depDicho(c, x, pagado)}. If they do not get to answer one, collect it ${dom ? "when done" : "at the shop"}.`)
      : auto && !dom
      ? E2(`Nada se hace ni se cobra sin su OK. ${cobras(c, x).es} en el taller${depDicho(c, x, pagado)}.`, `Nothing is done or charged without their OK. ${cobras(c, x).en} at the shop${depDicho(c, x, pagado)}.`)
      : E2(`Precio completo antes de empezar; si algo cambia, le preguntas primero. ${cobras(c, x).es} al terminar${depDicho(c, x, pagado)}.`, `Full price before starting; if something changes, ask first. ${cobras(c, x).en} when done${depDicho(c, x, pagado)}.`) });
    // 21 dic (Auto D-3, cambio 24c) · «Listo aprox.»: solo con el carro en el taller (in, est, work, xtra); avisa al cliente cuando cambia.
    if (auto && ["in", "est", "work", "xtra"].includes(x.st) && !armando && !xt) {
      const hoyYmd = new Date(Date.parse(`${x.ymd}T12:00:00Z`) - x.dia * 864e5).toISOString().slice(0, 10);
      const FE = c.form(`eta:${x.numero}`, { on: false, d: 0, m: 0, mas: false }), ymdDe = (d: number) => new Date(Date.parse(`${hoyYmd}T12:00:00Z`) + d * 864e5).toISOString().slice(0, 10);
      const cuando = x.eta ? `${diaL(c, x.eta.ymd, dias(x.eta.ymd, hoyYmd))} · ${hora(x.eta.m)}` : null;
      out.push({ type: "group", k: E2("LISTO APROX.", "READY ABOUT") });
      if (cuando) out.push({ type: "note", tone: "info", icon: "clock", t: E2(`${n} ve «Listo aprox. ${cuando}». Si cambia, le avisamos.`, `${n} sees “Ready about ${cuando}”. If it changes, we let them know.`) });
      if (!FE.d.on) out.push({ type: "acts", items: [{ l: x.eta ? E2("Cambiar la hora", "Change the time") : E2("Poner «Listo aprox.»", "Set “Ready about”"), v: "secondary", icon: "clock", off: c.pending, onClick: () => FE.set({ on: true, d: x.eta ? dias(x.eta.ymd, hoyYmd) : 0, m: x.eta ? x.eta.m : 17 * 60 }) }] });
      else {
        out.push({ type: "chips", k: E2("DÍA", "DAY"), items: [...Array.from({ length: FE.d.mas || FE.d.d > 3 ? 15 : 4 }, (_, d) => ({ l: diaL(c, ymdDe(d), d), v: FE.d.d === d ? "selected" : "filter", onClick: () => FE.set({ d }) })), ...(FE.d.mas || FE.d.d > 3 ? [] : [{ l: E2("Más días", "More days"), v: "filter", onClick: () => FE.set({ mas: true }) }])] }); // AUT-72 · hasta 14 días, los que acepta el servidor
        out.push({ type: "step", t: E2("Hora", "Time"), s: E2("De 30 en 30 minutos, hora del negocio", "In 30-minute steps, business time"), v: hora(FE.d.m), onM: () => FE.set({ m: Math.max(0, FE.d.m - 30) }), onP: () => FE.set({ m: Math.min(1410, FE.d.m + 30) }) });
        out.push({ type: "acts", items: [
          { l: E2("Guardar", "Save"), v: "primary", icon: "check", off: c.pending, onClick: () => c.run(() => citaListoAprox(c.d.id, x.numero, { ymd: ymdDe(FE.d.d), m: FE.d.m }), E2(`${n} ya ve «Listo aprox.».`, `${n} now sees “Ready about”.`), () => FE.set({ on: false })) },
          ...(x.eta ? [{ l: E2("Quitar", "Remove"), v: "secondary", icon: null, off: c.pending, onClick: () => c.run(() => citaListoAprox(c.d.id, x.numero, null), E2("Quitaste «Listo aprox.».", "You removed “Ready about”."), () => FE.set({ on: false })) }] : []),
          { l: E2("Cancelar", "Cancel"), v: "secondary", icon: null, onClick: () => FE.set({ on: false }) }] });
      }
    }
    out.push({ type: "acts", items: [{ l: E2("Escribirle", "Message"), icon: "chat", v: "secondary", onClick: () => c.nav(`/panel/${c.d.id}/mensajes`) }] });
    // H-3 · Quien va a la casa también lo tiene (o el dueño); a la otra persona no se le dice.
    if (x.rubro === "hogar" && c.citas?.seg) out.push({ type: "pieza", el: <NoMeSientoSeguro numero={x.numero} s={c.citas.seg} es={es} /> });
    out.push(...salidasCita(c, x), ...ayudaCita(c, x.numero, n ?? x.who));
    return { blocks: out, ed: null };
  }
  // Profesionales (4l-2 y PR-1): pasó la consulta → el total por escrito → contrató → terminó, con sus salidas.
  if (x.prof) return proDetalle(c, x, x.prof, out, n ?? x.who);
  if (x.st === "ok" && x.dia <= 0 && !abre) out.push(...(confirmaNoLlego(c, x, () => paso(c, who, "nollego")) ?? [{ type: "acts", items: [
    { l: x.dom ? E2("Llegué · en atención", "I arrived · in progress") : E2("Llegó · en atención", "Arrived · in progress"), v: "primary", icon: "check", off: c.pending, onClick: () => paso(c, who, "llego") },
    { l: x.dom ? E2("No había nadie", "Nobody home") : E2("No llegó", "No-show"), v: "secondary", icon: null, off: c.pending, onClick: () => abreNoLlego(c, x.numero) }] } as Bloque]));
  if (x.st === "ok" && x.dia <= 0 && x.dep > 0 && veCobro(c, x) && !noCobrado(x) && !x.cuenta?.banco && !(abre && Q?.si) && !Q?.equipo && c.ui.nlNum !== x.numero) out.push({ type: "note", tone: "info", t: deOtra(x) ? E2(`Si no llega, el depósito de ${money(x.dep)} se queda con ${deOtra(x)}, que renta la silla.`, `If they don't show, the ${money(x.dep)} deposit stays with ${deOtra(x)}, who rents the chair.`) : E2(`Si no llega, el depósito de ${money(x.dep)} se queda contigo.`, `If they don't show, the ${money(x.dep)} deposit stays with you.`) });
  let puesto: { falta: number; dep: number } | null = null; // el precio final ya escrito: el aviso de abajo dice lo mismo que la pregunta
  if (x.st === "in") {
    // 22 dic (D4 y D5) · Reservó con «desde»: al cerrar pones el precio final. Lo que falta del depósito te lo paga a ti; aquí dices cómo.
    const FF = c.form(`fin:${x.numero}`, { v: String(x.total / 100) }), dep = pisoFinal(x), pide = x.desde && !x.sal;
    const fin = pide ? centavosDe(FF.d.v) : x.total, mal = pide && !(fin >= dep && fin <= 2_000_000), como = formPago(c, x.numero).d.como, falta = mal ? 0 : faltaCon(x.cuenta, fin);
    if (pide) out.push(cajaDinero(E2, { k: E2("PRECIO FINAL", "FINAL PRICE"), val: FF.d.v, cero: true, help: E2(`Reservó desde ${money(x.total)}. Este es el total que verá.`, `Booked from ${money(x.total)}. This is the total they will see.`), onChange: (v) => FF.set({ v: v }) }));
    if (pide && !mal && fin !== x.total) puesto = { falta, dep: x.cuenta?.deposito ?? dep };
    if (falta > 0 && !x.sal) out.push(preguntaPago(c, x.numero, falta));
    out.push({ type: "acts", items: [{ l: E2("Terminada · cobrar", "Done · charge"), v: "primary", icon: "check", off: c.pending || mal, onClick: () => paso(c, who, "terminada", { pago: falta > 0 && como ? como : null, final: pide ? fin : null }) }] });
  }
  // Si algo del depósito ya volvió, se dice cuánto queda en la app (HGR-14).
  const depPuesto = (d: number) => (!veCobro(c, x) ? "" : d && porQue ? E2(` (del depósito quedan ${money(d)} en la app)`, ` (${money(d)} of the deposit remains in the app)`) : !d && x.cuenta?.banco ? E2(" (el depósito lo devolvió el banco)", " (the bank returned the deposit)") : depPagado(c, x, d));
  if (x.st === "done") out.push(...corrigeFinal(c, x, n ?? x.who), ...pagoCerrada(c, x, n ?? x.who));
  // DO-7 · Doctores: la sesión del paquete, si alguna se hizo sin la app.
  if (x.sal?.ses && (x.st === "ok" || x.st === "done")) {
    const S = x.sal.ses;
    out.push({ type: "chips", k: E2("SESIÓN DEL PAQUETE · CORRÍGELA SI HIZO ALGUNA SIN LA APP", "PACKAGE SESSION · FIX IT IF THEY HAD ANY WITHOUT THE APP"), items: [S.n - 1, S.n + 1].filter((n) => n >= 1 && n <= S.de).map((n) => ({ l: E2(`Es la ${n} de ${S.de}`, `It is ${n} of ${S.de}`), v: "filter", off: c.pending, onClick: () => c.run(() => citaSesion(c.d.id, x.numero, n), E2("Corregido. Las que siguen cuentan desde aquí.", "Fixed. The next ones count from here.")) })) });
  }
  // DO-3 · Doctores: cuándo volver. La persona lo ve en su cita y le avisamos cuando ya puede pedirla.
  if (x.st === "done" && x.sal && (x.sal.volver.puede || x.sal.volver.fecha)) {
    const V = x.sal.volver, dia = V.fecha ? new Date(`${V.fecha}T12:00:00Z`).toLocaleDateString(c.es ? "es-US" : "en-US", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }) : null;
    if (V.puede) out.push({ type: "chips", k: E2("CUÁNDO VOLVER · OPCIONAL", "WHEN TO COME BACK · OPTIONAL"), items: [...VUELVE.map(([k, a, b]) => ({ l: E2(a, b), v: "filter", off: c.pending, onClick: () => c.run(() => citaVolver(c.d.id, x.numero, k), E2("Listo. Lo ve en su cita.", "Done. They see it in their visit.")) })),
      ...(V.fecha ? [{ l: E2("Quitar", "Remove"), v: "filter", off: c.pending, onClick: () => c.run(() => citaVolver(c.d.id, x.numero, null), E2("Quitado.", "Removed.")) }] : [])] });
    out.push({ type: "note", tone: "info", icon: "calendar", t: dia ? E2(`${n ?? x.who} ve que vuelva alrededor del ${dia}.${V.puede ? " Le avisamos cuando ya pueda pedir la cita." : ""}`, `${n ?? x.who} sees to come back around ${dia}.${V.puede ? " We let them know when they can request the visit." : ""}`)
      : E2("Le recordamos pedir su próxima cita cuando ya se pueda. Lo puede quitar.", "We remind them to request their next visit when it opens. They can remove it.") });
  }
  if (x.st === "nos") out.push(...trasNoLlego(c, x));
  if (porQue && abierta && !puesto) out.push({ type: "note", tone: "info", icon: "card", t: porQue });
  if (puesto) out.push({ type: "note", tone: "info", t: puesto.falta <= 0 ? veCobro(c, x) ? E2("El depósito cubre el precio final: no hay nada más que cobrar.", "The deposit covers the final price: there is nothing else to collect.") : E2("No hay nada más que cobrar en persona.", "There is nothing else to collect in person.")
    : deOtra(x) ? E2(`En el local se pagan ${money(puesto.falta)}${depPuesto(puesto.dep)}.`, `${money(puesto.falta)} is paid at the shop${depPuesto(puesto.dep)}.`)
    : E2(`Cobras en el local ${money(puesto.falta)}${depPuesto(puesto.dep)}.`, `Collect ${money(puesto.falta)} at the shop${depPuesto(puesto.dep)}.`) });
  else if (!x.tapada && (x.st === "in" || x.st === "ok")) out.push({ type: "note", tone: "info", t: x.gratis && !x.total ? E2("Es gratis: no hay nada que cobrar.", "It is free: there is nothing to collect.") : x.salud && !x.total ? E2("Cobras en tu local el copago o el precio que le digas. La app no cobra nada.", "Collect the copay or the price you give them at your office. The app charges nothing.") : E2(`${deOtra(x) ? "En el local se pagan" : "Cobras en el local"} ${x.desde ? "desde " : ""}${money(x.cuenta?.persona ?? x.total)}${depDicho(c, x, pagado)}.${x.desde ? " El cliente reservó con precio «desde»: dile el precio final antes de empezar." : ""}`, `${deOtra(x) ? "To be paid at the shop:" : "Collect"} ${x.desde ? "from " : ""}${money(x.cuenta?.persona ?? x.total)}${deOtra(x) ? "" : " at the shop"}${depDicho(c, x, pagado)}.${x.desde ? " The client booked a “from” price: tell them the final price before you start." : ""}`) });
  out.push(...salidasCita(c, x), ...ayudaCita(c, x.numero, n ?? x.who));
  out.push({ type: "acts", items: [{ l: E2("Escribirle", "Message"), icon: "chat", v: "secondary", onClick: () => c.nav(`/panel/${c.d.id}/mensajes`) }] });
  return { blocks: out, ed: null };
}

/* Ayuda con la cita en el detalle (diseño TLCitaHelp: el negocio responde en ayuda_negocio_h; acepta, propone otra cosa o no puede).
   Lo que vuelve a la tarjeta sale del depósito pagado en la app; lo pagado en el local se arregla en el local. */
export function ayudaCita(c: Ctx, numero: string, n: string): (Bloque | null)[] {
  const { es, d } = c, a = c.citas?.ayuda, E2: Ctx["E2"] = numero.startsWith("M-") ? (x, y) => dePedido(c.E2(x, y)) : c.E2, vis = numero.startsWith("D-");
  // HN · La misma frase en todas las visitas del anuncio que se revisa: ni el motivo, ni que alguien lo pidió.
  const rev: Bloque[] = c.citas?.revisa ? [{ type: "note", tone: "info", icon: "shield", t: vis ? E2("To’Latino revisa esta visita. En la app no se cobró nada por ella: no hay dinero en pausa ni nada que devolver aquí. Si hace falta algo, te escribimos.", "To’Latino is reviewing this visit. Nothing was charged for it in the app: no money is on hold and there is nothing to refund here. If we need anything, we will write.")
    : E2("To’Latino revisa esta fecha. En la app no se cobró nada por ella: no hay dinero en pausa ni nada que devolver aquí. Si hace falta algo, te escribimos.", "To’Latino is reviewing this date. Nothing was charged for it in the app: no money is on hold and there is nothing to refund here. If we need anything, we will write.") }] : [];
  if (!a) return rev;
  const rub = c.citas?.det?.prof ? "pro" : c.citas?.det?.sal ? "salud" : numero.startsWith("M-") ? "merc" : numero.startsWith("A-") ? "tienda" : numero.startsWith("F-") ? "fiesta" : numero.startsWith("V-") ? "trans" : numero.startsWith("N-") ? "noche" : numero.startsWith("I-") ? (d.cat === "NEG-EDU" ? "edu" : d.cat === "NEG-NINOS" ? "ninos" : d.cat === "NEG-FE" ? "fe" : "dep") : numero.startsWith("D-") ? (d.cat === "NEG-DEALER" ? "dealer" : "inm") : numero.startsWith("B-") ? "evt" : numero.startsWith("EP-") ? "evp" : null;
  const sobre = numero.startsWith("M-") ? E2("AYUDA CON EL PEDIDO · ", "ORDER HELP · ") : numero.startsWith("A-") ? E2("AYUDA CON LA COMPRA · ", "PURCHASE HELP · ") : numero.startsWith("N-") ? E2("AYUDA CON LA NOCHE · ", "NIGHT HELP · ") : numero.startsWith("I-") ? (d.cat === "NEG-FE" ? E2("AYUDA CON LA IGLESIA · ", "CHURCH HELP · ") : E2("AYUDA CON LA INSCRIPCIÓN · ", "ENROLLMENT HELP · ")) : numero.startsWith("D-") ? (d.cat === "NEG-DEALER" ? E2("AYUDA CON EL DEALER · ", "DEALER HELP · ") : E2("AYUDA CON LA VISITA · ", "VISIT HELP · ")) : numero.startsWith("F-") ? E2("AYUDA CON LA FIESTA · ", "PARTY HELP · ") : numero.startsWith("EP-") ? E2("AYUDA CON EL EVENTO PRIVADO · ", "PRIVATE EVENT HELP · ") : numero.startsWith("V-") ? E2("AYUDA CON EL VIAJE · ", "TRIP HELP · ") : E2("AYUDA CON LA CITA · ", "BOOKING HELP · ");
  // 31 dic · nadie: «No ha llegado nadie», el mismo reclamo que «No me atendieron» en una visita a domicilio.
  const nadie = a.reason === "noatendio" && !!c.citas?.det && enCasa(c.citas.det);
  const rubM = a.plan ? "hogar" : rubroMotivo(a.reason, nadie, rub); // el motivo, con las palabras de su rubro («Sí estaba en casa»)
  const m = motivoAyuda(E2, a.reason, rubM), q = quiereAyuda(E2, a.wants), txt = (c.ui.acT as string | undefined) ?? "", dec = c.ui.acV === a.visto ? (c.ui.acD as string | undefined) ?? "" : "" /* si la solicitud cambió, se vuelve a escoger; lo escrito queda */, monto = (c.ui.acM as string | undefined) ?? "";
  // 22 dic (S4) · media: la cita está en marcha y el dinero no vuelve ahora (se rebaja al cerrar). noAt: llegó y no lo atendieron (aceptar la cancela).
  const media = a.etapa === "media", noAt = a.reason === "noatendio" && a.etapa === "sin", siF = a.reason === "sifui", casa = siF && !!c.citas?.det && enCasa(c.citas.det), abierta = a.etapa === "sin" || a.etapa === "otra", ac = a.acuerdo, rebaja = !!ac || media;
  const fecha = (iso: string | null) => (iso ? fechaEn(iso, es, c.d.hoy.tz, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).replace(/a\.\s?m\./i, "AM").replace(/p\.\s?m\./i, "PM") : "");
  const fotos = (L: string[], k: string): Bloque => ({ type: "photos", k, cols: 3, items: L.map((u) => ({ bg: `url(${u})`, key: u, onClick: () => window.open(u, "_blank", "noopener") })) });
  const datos = (x: { reason: string; wants: string; amount: number | null; body: string | null }): Bloque => ({ type: "kv", items: [{ k: E2("QUÉ PASÓ", "WHAT HAPPENED"), v: motivoAyuda(E2, x.reason, rubM) }, ...(x.reason === "noatendio" || x.reason === "sifui" ? [] : [{ k: E2("QUÉ QUIERE", "WANTS"), v: rebaja && x.wants === "rev" ? E2("Que le rebajen", "A lower price") : quiereAyuda(E2, x.wants) }]), ...(x.amount ? [{ k: E2("CUÁNTO", "HOW MUCH"), v: money(x.amount) }] : []), ...(x.body ? [{ k: E2("LO QUE CUENTA", "WHAT THEY SAY"), v: x.body }] : [])] });
  const out: (Bloque | null)[] = [...rev, { type: "group", k: `${sobre}${a.number}` }];
  const pg = (a as typeof a & { porGarantia?: NotaGarantia | null }).porGarantia;
  if (a.antes) out.push({ type: "note", tone: "info", icon: "clock", t: pg?.otraVez ? E2(`Reclamó la garantía otra vez el ${fecha(a.ampliada)}. Abajo, lo de ahora y lo de antes.`, `Claimed the warranty again on ${fecha(a.ampliada)}. Below: the request now and the earlier one.`) : E2(`La amplió el ${fecha(a.ampliada)}. Abajo, lo de ahora y lo que mandó antes.`, `Added to on ${fecha(a.ampliada)}. Below: the request now and the earlier one.`) }, { type: "group", k: `${E2("AHORA · ", "NOW · ")}${fecha(a.ampliada)}`.toUpperCase() });
  // HGR-4 · El caso es por la garantía del trabajo: con lo que cubre.
  if (pg) out.push({ type: "note", tone: "warn", icon: "shield", t: textoGarantia(E2, es, pg) });
  out.push(datos(a));
  if (a.fotos.length) out.push(fotos(a.fotos, E2("SUS FOTOS", "THEIR PHOTOS")));
  if (a.antes) {
    const x = a.antes, dijo = x.resolution ?? x.reply;
    out.push({ type: "group", k: `${E2("ANTES · ", "BEFORE · ")}${fecha(x.at)}`.toUpperCase() }, datos(x));
    if (x.fotos.length) out.push(fotos(x.fotos, E2("SUS FOTOS DE ANTES", "THEIR EARLIER PHOTOS")));
    if (dijo) out.push({ type: "note", tone: "info", icon: "chat", t: `${x.resolution ? E2("Se resolvió", "Resolved") : E2("Respondiste", "You replied")}${x.replyAt ? ` · ${fecha(x.replyAt)}` : ""}: “${dijo}”` });
  }
  if (ac) out.push({ type: "note", tone: ac.estado === "cancelled" ? "warn" : "ok", icon: ac.estado === "cancelled" ? "close" : "dollar", t: ac.estado === "agreed" ? E2(`Acordado: se rebajan ${money(ac.monto)} al cerrar la cita.`, `Agreed: ${money(ac.monto)} comes off when the booking closes.`)
    : ac.estado === "applied" ? `${E2(`Se aplicó la rebaja de ${money(ac.monto)} al cerrar.`, `The ${money(ac.monto)} reduction was applied at closing.`)}${ac.devuelve > 0 ? E2(` Vuelven ${money(ac.devuelve)} a su tarjeta.`, ` ${money(ac.devuelve)} goes back to their card.`) : ""}` : E2("La rebaja acordada se canceló: la cita no se dio.", "The agreed reduction was cancelled: the booking did not happen.") });
  // 4if · Iglesias, Bienes Raíces y Autos: nada se cobró en la app; si acepta devolver, lo devuelve fuera de la app y la persona lo confirma.
  const sd = rub === "fe" || rub === "inm" || rub === "dealer";
  if (a.status === "open") {
    const ve = veCobro(c, c.citas?.det?.numero === numero ? c.citas.det : null), pideC = !tieneCobros(c) ? a.pideCobros : { ok: false, alt: false }; // S-148 · qué puede contestar lo dice el servidor, y lo repite al ejecutar
    // S-88 y HGR-3 · Lo que pasa al aceptar «que vuelva sin cargo» en una visita de plan (se dio o no).
    const OTRA = E2(" Al aceptar se pone otra visita sin cargo, la semana siguiente a la misma hora (si ese día no se puede, la siguiente), y te avisamos la fecha.", " Accepting adds another visit at no charge, the following week at the same time (if that day does not work, the week after), and we send you the date.");
    const tarjeta = !ve ? (dec === "ok" && a.wants === "corr" && (a.dada || (a.plan && !a.plan.repuesta)) ? OTRA.trim() : "") : noAt && nadie ? (dec === "ok" ? "" : E2("Podrás seguir con la visita. La persona puede pedir que To’Latino lo revise.", "You can go on with the visit. They can ask To’Latino to review it.")) : noAt ? (dec === "ok" ? "" : E2("La cita sigue como está. La persona puede pedir que To’Latino lo revise.", "The booking stays as it is. They can ask To’Latino to review it."))
      : siF ? (a.devolvible > 0 ? (dec === "ok" ? E2(`Se le devuelven ${money(a.devolvible)} a su tarjeta.`, `${money(a.devolvible)} goes back to their card.`) : E2(`Lo decide To'Latino con lo que muestren los dos. Cuenta qué pasó: si nadie muestra nada, el depósito de ${money(a.devolvible)} vuelve a ${n}.`, `To'Latino decides with what you both show. Say what happened: if neither shows anything, the ${money(a.devolvible)} deposit goes back to ${n}.`)) : "")
      : media ? E2(`La cita sigue en marcha: hoy no se devuelve nada. Lo que rebajes se descuenta del total al cerrar (hasta ${money(a.tope)}).`, `The booking is still going: nothing is refunded today. What you take off comes out of the total at closing (up to ${money(a.tope)}).`)
      : abierta ? E2("La cita sigue abierta: el dinero se ve cuando termine. Por ahora, contéstale con un mensaje.", "The booking is still open: money is handled when it ends. For now, reply with a message.")
      : sd ? E2("Nada se cobró en To'Latino. Si aceptas devolver, lo devuelves tú directamente (efectivo, Zelle o como cobraste) y la persona confirma «Me lo devolvieron». Si no, To'Latino decide.", "Nothing was charged on To'Latino. If you agree to refund, you refund directly (cash, Zelle or however you charged) and they confirm «They refunded me». Otherwise, To'Latino decides.") : a.mes && dec === "ok" && a.wants === "corr" ? OTRA.trim() : a.mes ? hayDelMes(a.mes, "negocio")[es ? "es" : "en"] + (a.devolvible > (a.mes.que === "cobrado" && !a.mes.no ? a.mes.queda : 0) ? E2(` Con lo que pagó aparte en esa visita, puedes devolver hasta ${money(a.devolvible)}.`, ` With what they paid separately on that visit, you can refund up to ${money(a.devolvible)}.`) : "") : a.banco ? (a.banco === "disputa" ? E2("El banco tiene una disputa de este cobro: no se devuelve nada hasta que la cierre. Contéstale con un mensaje.", "The bank has a dispute on this charge: nothing is refunded until it closes. Reply with a message.") : E2("El banco ya le devolvió este cobro a quien pagó: no queda nada por devolver.", "The bank already returned this charge to the payer: there is nothing left to refund.")) : a.devolvible > 0 ? E2(`A su tarjeta puedes devolver hasta ${money(a.devolvible)} (lo pagado en la app${a.tarjeta ? ` · ${a.tarjeta}` : ""}). Lo pagado en el local se arregla en el local.`, `You can refund up to ${money(a.devolvible)} to their card (paid in the app${a.tarjeta ? ` · ${a.tarjeta}` : ""}). What was paid at the shop is settled at the shop.`) : a.retenido > 0 ? E2(`El pago está retenido (${money(a.retenido)}) y todavía no se cobra: no hay nada que devolver. Si no llegó, ciérralo con «No se pudo entregar»: no se le cobra nada.`, `The payment is on hold (${money(a.retenido)}) and not charged yet: there is nothing to refund. If it did not arrive, close it with “Could not deliver”: nothing is charged.`) : a.plan ? E2("Esta visita la paga la mensualidad de su plan, así que aquí no hay nada que devolver.", "Their plan's monthly payment covers this visit, so there is nothing to refund here.") + (dec === "ok" && a.wants === "corr" && !a.plan.repuesta ? OTRA : "")
      : rub ? E2("Nada se cobró en la app: lo que acuerden (devolver, corregir la factura, terminar) lo haces tú directamente.", "Nothing was charged in the app: whatever you agree (refund, corrected bill, finishing) you handle directly.") : E2("No pagó nada en la app: lo que acuerden se arregla en el local.", "Nothing was paid in the app: whatever you agree is settled at the shop.");
    const ph: Record<string, [string, string]> = siF ? { ok: ["Ej.: Tienes razón, disculpa. Te devolvemos el depósito.", "e.g. You are right, sorry. We refund your deposit."], no: ["Ej.: Te esperamos 20 minutos y te escribimos por Mensajes.", "e.g. We waited 20 minutes and wrote to you in Messages."] } : noAt && nadie ? { ok: ["Ej.: Tienes razón, disculpa. Marcamos la llegada antes de tiempo.", "e.g. You are right, sorry. We marked the arrival too early."], no: ["Ej.: Estoy en la puerta de atrás, junto al garaje. ¿Me abres?", "e.g. I am at the back door, by the garage. Can you let me in?"] } : { ok: ["Ej.: Tienes razón, disculpa. Ven el jueves y te lo arreglamos sin cargo.", "e.g. You are right, sorry. Come Thursday and we fix it at no charge."], alt: ["Ej.: Tienes razón en parte. Te devolvemos $10.", "e.g. You are partly right. We refund $10."], no: ["Ej.: Hicimos el servicio que reservaste. Si quieres, ven y lo vemos juntos.", "e.g. We did the service you booked. Come by and we can look at it together."] };
    const pideMonto = !noAt && !siF && !abierta && (dec === "alt" || (dec === "ok" && a.wants === "rev" && (media || a.devolvible > 0)));
    const sugerido = a.amount ? (a.amount / 100).toFixed(2) : null;
    out.push({ type: "note", tone: "warn", icon: "clock", t: casa ? E2(`Marcaste que no había nadie y ${n} dice que sí estuvo. Contéstale antes del ${fecha(a.vence)}. Si no, vale lo que dijo${a.devolvible > 0 ? ` y se le devuelven ${money(a.devolvible)}` : ""}.`, `You marked that nobody was home and ${n} says they were there. Reply by ${fecha(a.vence)}. Otherwise their word stands${a.devolvible > 0 ? ` and ${money(a.devolvible)} is refunded` : ""}.`)
      : siF ? E2(`Marcaste que ${n} no llegó y dice que sí fue. Contéstale antes del ${fecha(a.vence)}. Si no, vale lo que dijo${a.devolvible > 0 ? ` y se le devuelven ${money(a.devolvible)}` : ""}.`, `You marked ${n} as a no-show and they say they came. Reply by ${fecha(a.vence)}. Otherwise their word stands${a.devolvible > 0 ? ` and ${money(a.devolvible)} is refunded` : ""}.`)
        : noAt && nadie ? E2(`${n} dice que no ha llegado nadie. Llama o escribe por si estás en otra puerta, y contesta en ${horasTxt(a.plazoH, true)} (hasta ${fecha(a.vence)}). Si no, la visita se cancela${a.devolvible > 0 ? ` y se devuelven ${money(a.devolvible)}` : ""}.`, `${n} says nobody has come. Call or message in case you are at another door, and reply within ${horasTxt(a.plazoH, false)} (until ${fecha(a.vence)}). Otherwise the visit is cancelled${a.devolvible > 0 ? ` and ${money(a.devolvible)} is refunded` : ""}.`)
        : noAt ? E2(`Respóndele a ${n} en ${horasTxt(a.plazoH, true)} (hasta ${fecha(a.vence)}). Si no, la cita se cancela${a.devolvible > 0 ? ` y se devuelven ${money(a.devolvible)}` : ""}.`, `Reply to ${n} within ${horasTxt(a.plazoH, false)} (until ${fecha(a.vence)}). Otherwise the booking is cancelled${a.devolvible > 0 ? ` and ${money(a.devolvible)} is refunded` : ""}.`)
        : E2(`Respóndele a ${n} antes del ${fecha(a.vence)}. Si no, o si no está de acuerdo, To’Latino revisa el caso en 48 h.`, `Reply to ${n} by ${fecha(a.vence)}. Otherwise, or if they disagree, To’Latino reviews the case within 48 h.`) },
      ...(noAt && nadie ? [{ type: "note", tone: "info", icon: "warning", t: `${E2("Mientras no contestes, la visita no avanza. Con «Tiene razón», se cancela", "Until you reply, the visit does not move. With “They are right”, it is cancelled")}${!ve ? "." : a.banco ? E2(". El dinero ya lo ve el banco.", ". The bank is already handling the money.") : c.citas?.det?.plan ? E2(" y se pone otra sin costo.", " and another one is set at no cost.") : a.devolvible > 0 ? E2(` y se devuelven ${money(a.devolvible)} a su tarjeta.`, ` and ${money(a.devolvible)} goes back to their card.`) : E2(". No pagó nada en la app.", ". They paid nothing in the app.")}` } as Bloque] : noAt ? [{ type: "note", tone: "info", icon: "warning", t: !ve ? E2("Con «Tiene razón», la cita se cancela.", "With “They are right”, the booking is cancelled.") : a.banco ? E2("Con «Tiene razón», la cita se cancela. El dinero ya lo ve el banco.", "With “They are right”, the booking is cancelled. The bank is already handling the money.") : a.devolvible > 0 ? E2(`Con «Tiene razón», la cita se cancela y se devuelven ${money(a.devolvible)} a su tarjeta.`, `With “They are right”, the booking is cancelled and ${money(a.devolvible)} goes back to their card.`) : E2("Con «Tiene razón», la cita se cancela. No pagó nada en la app.", "With “They are right”, the booking is cancelled. They paid nothing in the app.") } as Bloque] : []),
      { type: "chips", items: ([["ok", casa ? E2("Sí, sí estuvo", "Yes, they were there") : siF ? E2("Sí, sí llegó", "Yes, they came") : E2("Tiene razón", "They are right")], ["alt", E2("Proponer otra cosa", "Propose something else")], ["no", noAt && nadie ? E2("Sí estuve", "I was there") : casa ? E2("No, no había nadie", "No, nobody was home") : siF ? E2("No, no llegó", "No, they did not") : E2("No puedo", "I can’t")]] as const).filter(([k]) => !((noAt || siF || (a.mes && a.devolvible <= 0)) && k === "alt") && !(k !== "no" && pideC[k])).map(([k, l]) => ({ l, v: dec === k ? "selected" : "filter", onClick: () => c.setUi({ acD: k, acV: a.visto }) })) });
    if (pideC.ok || pideC.alt) out.push({ type: "note", tone: "info", icon: "info", t: E2("Lo que mueve dinero lo contesta el dueño o quien lleva «Cobros»: avísale antes de esa hora.", "Anything that moves money is answered by the owner or whoever handles “Payouts”: let them know before then.") });
    if (dec) {
      // A-1 · El servidor dijo que esto se arregla cerrando el pedido: el botón queda debajo.
      if (c.ui[`cerrar:${numero}`]) out.push({ type: "note", tone: "warn", icon: "info", t: E2("Ciérralo con «No se pudo entregar», aquí abajo, y después vuelve a responder.", "Close it with “Could not deliver”, just below, and then reply here.") });
      if (tarjeta) out.push({ type: "note", tone: "info", icon: "card", t: tarjeta });
      const dx = c.citas?.det, de = dx?.numero === numero ? deOtra(dx) : null;
      if (de && a.devolvible > 0) out.push({ type: "note", tone: "info", icon: "card", t: E2(`Una devolución sale del depósito de ${de}, que renta la silla.`, `A refund comes out of the deposit of ${de}, who rents the chair.`) });
      if (pideMonto) out.push(cajaDinero(E2, { k: media ? (dec === "alt" ? E2("CUÁNTO LE PROPONES REBAJAR · DÓLARES", "HOW MUCH OFF YOU PROPOSE · DOLLARS") : E2("CUÁNTO LE REBAJAS · DÓLARES", "HOW MUCH YOU TAKE OFF · DOLLARS")) : dec === "alt" ? E2("CUÁNTO LE PROPONES DEVOLVER · DÓLARES", "HOW MUCH YOU PROPOSE TO REFUND · DOLLARS") : E2("CUÁNTO LE DEVUELVES A SU TARJETA · DÓLARES", "HOW MUCH YOU REFUND TO THEIR CARD · DOLLARS"), val: monto, cero: false, ph: sugerido ?? (!media && a.devolvible ? (a.devolvible / 100).toFixed(2) : "10"), help: (media ? E2("Se aplica al cerrar la cita; hoy no vuelve dinero.", "Applied when the booking closes; no money goes back today.") : a.mes && dec === "ok" ? E2(`Todo o una parte. Si no escribes nada, vuelven ${money(Math.min(a.amount ?? a.devolvible, a.devolvible))}.`, `All or part of it. If you write nothing, ${money(Math.min(a.amount ?? a.devolvible, a.devolvible))} goes back.`) : undefined), onChange: (v) => c.setUi({ acM: v }) }));
      out.push({ type: "field", area: true, rows: 3, max: 500, k: (numero.startsWith("D-") ? E2("TU RESPUESTA · LA VE EN SU VISITA", "YOUR REPLY · SHOWN ON THEIR VISIT") : numero.startsWith("M-") ? E2("TU RESPUESTA · LA VE EN SU PEDIDO", "YOUR REPLY · SHOWN ON THEIR ORDER") : numero.startsWith("A-") ? E2("TU RESPUESTA · LA VE EN SU APARTADO", "YOUR REPLY · SHOWN ON THEIR HOLD") : E2("TU RESPUESTA · LA VE EN SU CITA", "YOUR REPLY · SHOWN ON THEIR BOOKING")), val: txt, count: `${txt.length}/500`, ph: es ? ph[dec]![0] : ph[dec]![1], onChange: (v) => c.setUi({ acT: v.slice(0, 500) }) },
        { type: "acts", items: [{ l: noAt && nadie && dec === "ok" ? (a.devolvible > 0 ? E2(`Cancelar la visita y devolver ${money(a.devolvible)}`, `Cancel visit and refund ${money(a.devolvible)}`) : E2("Cancelar la visita", "Cancel visit")) : noAt && dec === "ok" ? (a.devolvible > 0 ? E2(`Cancelar la cita y devolver ${money(a.devolvible)}`, `Cancel booking and refund ${money(a.devolvible)}`) : E2("Cancelar la cita", "Cancel booking")) : media && pideMonto ? (dec === "alt" ? E2("Proponer rebaja al cerrar", "Propose a reduction at closing") : E2("Rebajar al cerrar", "Take off at closing")) : E2("Enviar respuesta", "Send reply"), v: "primary", icon: "check", off: txt.trim().length < 5 || c.pending || (pideMonto && !monto && (dec === "alt" || (media && !sugerido))), onClick: () => c.run(async () => { const r = await noSiMal([pideMonto ? monto : "", leerDinero]) ?? await citaAyudaResponder(d.id, numero, dec as "ok" | "alt" | "no", txt, pideMonto ? monto || sugerido : null, uuid(), a.visto); if (!r.ok && "cerrar" in r && r.cerrar) c.setUi({ [`cerrar:${numero}`]: true }); return r; }, (r) => r.aviso ? r.aviso[es ? "es" : "en"] : E2(`Respuesta enviada. ${n} la ve en To'Latino.`, `Reply sent. ${n} sees it on To'Latino.`), () => c.setUi({ acT: "", acD: "", acM: "" })) }] });
    }
  } else {
    // S-111 · En una visita de plan, el «sí» dice qué volvió de verdad.
    const okMes = a.mes && a.wants === "rev" ? (a.offer ? E2(`Aceptaste devolver ${money(a.offer)} a su tarjeta`, `You agreed to refund ${money(a.offer)} to their card`) : E2("Aceptaste; no se devolvió dinero", "You accepted; no money was refunded")) : null;
    const D: Record<string, string> = casa ? { ok: E2("Dijiste que sí estuvo", "You said they were there"), no: E2("Dijiste que no había nadie", "You said nobody was home") } : siF ? { ok: E2("Dijiste que sí llegó", "You said they came"), no: E2("Dijiste que no llegó", "You said they did not come") } : { ok: okMes ?? (nadie ? E2("Aceptaste y la visita quedó cancelada", "You accepted and the visit was cancelled") : a.reason === "noatendio" ? E2("Aceptaste y la cita quedó cancelada", "You accepted and the booking was cancelled") : E2("Aceptaste", "You accepted")), alt: a.offer == null ? E2("Propusiste otra cosa", "You proposed something else") : rebaja ? E2(`Propusiste rebajar ${money(a.offer ?? 0)}`, `You proposed ${money(a.offer ?? 0)} off`) : E2(`Propusiste devolver ${money(a.offer ?? 0)}`, `You proposed a ${money(a.offer ?? 0)} refund`), no: nadie ? E2("Dijiste que sí estuviste", "You said you were there") : E2("Dijiste que no puedes", "You said you can’t") };
    out.push({ type: "note", tone: a.status === "resolved" ? "ok" : a.status === "escalated" ? "warn" : "info", icon: a.status === "escalated" ? "shield" : a.status === "resolved" ? "check" : "chat",
      t: a.status === "answered" ? `${D[a.decision ?? "ok"]}${a.reply ? `: “${a.reply}”` : ""}${a.fuera === "pending" ? E2(` · Devuélveselo directamente; ${n} confirma cuando lo tenga.`, ` · Refund them directly; ${n} confirms once they have it.`) : a.decision === "alt" ? E2(` · ${n} decide si lo acepta.`, ` · ${n} decides whether to accept.`) : ""}`
        : a.status === "escalated" ? (a.directa ? E2("To’Latino revisa esta solicitud. Si hace falta algo, te escribimos.", "To’Latino is reviewing this request. If we need anything, we will write.") : a.fuera === "denied" ? E2(`${n} dice que no se lo devolviste. To’Latino lo revisa en 48 h.`, `${n} says you did not refund them. To’Latino reviews it within 48 h.`) : a.mes && a.decision === "ok" && !a.porUsuario ? `${E2("Aceptaste. ", "You accepted. ")}${hayDelMes(a.mes, "negocio")[es ? "es" : "en"]}` : a.porUsuario ? E2(`${n} pidió que To’Latino lo revise. Revisamos en 48 h.`, `${n} asked To’Latino to review it. We review within 48 h.`) : a.decision ? `${D[a.decision]}${a.reply ? `: “${a.reply}”` : ""}${E2(" · To’Latino lo revisa en 48 h.", " · To’Latino reviews it within 48 h.")}` : E2(`No respondiste en ${horasTxt(a.plazoH, true)}: To’Latino está revisando el caso.`, `You did not reply within ${horasTxt(a.plazoH, false)}: To’Latino is reviewing the case.`))
          : a.fuera === "confirmed" ? E2(`Terminada: ${n} confirmó que se lo devolviste.`, `Finished: ${n} confirmed you refunded them.`)
          : a.closedBy === "system" && (a.reason === "noatendio" || siF) ? (a.resolution ? `${E2("Terminada: ", "Finished: ")}${a.resolution}` : E2("Terminada", "Finished"))
          : a.closedBy === "user" && nadie ? E2(`Terminada: ${n} dijo que ya llegaste. Puedes seguir con la visita.`, `Finished: ${n} said you are there. You can go on with the visit.`)
          : a.closedBy === "user" ? `${E2("Terminada: ", "Finished: ")}${D[a.decision ?? "ok"]}${a.refunded ? E2(` · devuelto ${money(a.refunded)} a su tarjeta`, ` · ${money(a.refunded)} refunded to their card`) : ""}.` : `${a.resolution ? `${E2("To’Latino lo resolvió: ", "To’Latino resolved it: ")}${a.resolution}` : E2("To’Latino lo resolvió", "To’Latino resolved it")}${a.refunded ? E2(` · devuelto ${money(a.refunded)}`, ` · ${money(a.refunded)} refunded`) : ""}` });
  }
  return out;
}

/* Hoy · «Ayuda con citas»: las solicitudes que esperan tu respuesta (en ayuda_negocio_h horas). */
/* Los planes del negocio (4f, hueco #5 del plan: lista compuesta con filas del panel). Cada visita ya entra a Hoy como cita.
   29 nov (LAUNCH 9q) · El cobro del mes que espera al banco del cliente lo dice la etiqueta de la fila (como la renta: «ESPERA SU BANCO»).
   29 nov (LAUNCH 9q, 0249) · El plan que espera TU cuenta de cobro (planes › esperaCuenta) lo dice la fila con qué hacer: la etiqueta «SIN CUENTA DE
   COBRO» y, en la línea, que la conectes en Cobros y plan (sin ella no hay visitas ni cobros de ese plan). Espejo del plan del cliente y del Super Admin. */
export function hoyPlanes(c: Ctx): Bloque[] {
  const { E2, es } = c, L = c.citas?.planes ?? [];
  if (!L.length) return [];
  const fL = (f: string | null) => { if (!f) return "—"; const d = new Date(`${f}T12:00:00Z`); return `${MDAY(es)[d.getUTCDay()]!} ${es ? `${d.getUTCDate()} ${MES(es)[d.getUTCMonth()]!}` : `${MES(es)[d.getUTCMonth()]!} ${d.getUTCDate()}`}`; };
  // KG + JP, pieza 6 · Con visita cada mes, la fila dice también cuándo se cobra y el próximo cobro (el dato), o por qué hoy no hay.
  const cobro = (x: PlanPanelFila) => { if (x.cobro.fijos || !tieneCobros(c)) return ""; const t = lineaCobro(x.cobro, true); return ` · ${es ? t.es : t.en}`; };
  return [{ type: "rows", k: (() => { const n = L.filter((x) => x.st === "active").length; return `${E2("TUS PLANES", "YOUR PLANS")} · ${n} ${n === 1 ? E2("ACTIVO", "ACTIVE") : E2("ACTIVOS", "ACTIVE")}`; })(), items: L.map((x): Fila => ({ key: x.numero, icon: "calendar", t: `${x.quien} · ${es ? x.svc.es : x.svc.en || x.svc.es}`,
    s: x.espera ? `${E2("Conecta tu cuenta de cobro en Cobros y plan: sin ella no hay visitas ni cobros de este plan", "Connect your payout account in Payouts and plan: without it there are no visits or charges for this plan")} · ${money(x.precio)}${E2("/mes", "/mo")}${cobro(x)}`
      : x.parado ? `${(tieneCobros(c) ? E2("Sin cobros ni visitas nuevas por ahora", "No new charges or visits for now") : E2("Sin visitas nuevas por ahora", "No new visits for now"))} · ${money(x.precio)}${E2("/mes", "/mo")}${cobro(x)}`
      : x.st === "paused" && x.fallos >= 3 ? `${x.cobro.fijos ? E2("En pausa por la tarjeta del cliente: sin visitas nuevas ni cobros hasta que la cambie", "Paused because of the customer’s card: no new visits or charges until they change it") : E2("Sin visitas nuevas por ahora", "No new visits for now")}${x.next ? `${E2(" · Queda la visita del ", " · Still booked: ")}${fL(x.next)}` : ""} · ${money(x.precio)}${E2("/mes", "/mo")}${cobro(x)}`
      : `${E2("Próxima visita: ", "Next visit: ")}${fL(x.next)} · ${money(x.precio)}${E2("/mes", "/mo")}${tieneCobros(c) ? ` · ${x.cobros} ${x.cobros === 1 ? E2("cobro", "charge") : E2("cobros", "charges")}${cobro(x)}` : ""}`,
    tag: x.st === "paused" ? (x.espera ? E2("SIN CUENTA DE COBRO", "NO PAYOUT ACCOUNT") : !x.parado && x.fallos >= 3 ? E2("TARJETA RECHAZADA", "CARD DECLINED") : E2("EN PAUSA", "PAUSED")) : x.banco ? E2("COBRO · ESPERA SU BANCO", "CHARGE · AWAITING THEIR BANK") : x.fallos ? E2("COBRO PENDIENTE", "CHARGE PENDING") : E2("ACTIVO", "ACTIVE"),
    tone: x.st === "paused" ? "danger" : x.banco ? "action" : x.fallos ? "danger" : "signal", chev: false })) }];
}

export function hoyAyudasCitas(c: Ctx): Bloque[] {
  const { E2, es, d } = c, L = c.citas?.ayudas ?? [];
  if (!L.length) return [];
  const fecha = (iso: string | null) => (iso ? fechaEn(iso, es, c.d.hoy.tz, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).replace(/a\.\s?m\./i, "AM").replace(/p\.\s?m\./i, "PM") : "");
  const tipo = (n: string) => (n.startsWith("B-") ? ["evt", E2("Boletos", "Tickets")] : n.startsWith("EP-") ? ["evp", E2("Evento privado", "Private event")] : n.startsWith("D-") ? ["vis", d.cat === "NEG-DEALER" ? E2("Prueba o cita", "Test drive or booking") : E2("Visita", "Visit")] : n.startsWith("M-") ? ["merc", E2("Pedido", "Order")] : n.startsWith("A-") ? ["apt", E2("Apartado", "Hold")] : n.startsWith("F-") ? ["fiesta", E2("Fiesta", "Party")] : n.startsWith("V-") ? ["viaje", E2("Viaje", "Trip")] : n.startsWith("N-") ? ["noche", E2("Noche", "Night")] : n.startsWith("I-") ? ["insc", d.cat === "NEG-FE" ? E2("Fecha", "Date") : E2("Inscripción", "Enrollment")] : ["cita", E2("Cita", "Booking")]);
  return [{ type: "rows", k: E2("AYUDA QUE ESPERA TU RESPUESTA", "HELP AWAITING YOUR REPLY"), items: L.map((a) => ({ icon: "help", t: `${a.quien} · ${tipo(a.num)[1]} #${a.num}`,
    s: `${motivoAyuda(E2, a.reason, a.rub)} · ${E2("hasta el", "until")} ${fecha(a.vence)}`, tag: E2("POR RESPONDER", "TO ANSWER"), tone: "action", onClick: () => c.nav(`/panel/${d.id}/hoy?det=${tipo(a.num)[0]}:${a.num}`) })) }];
}

/* DO-3 (Doctores) · Hoy › la lista de espera: cuántas personas esperan cada día lleno. Nunca quiénes son. */
export function hoyEspera(c: Ctx): Bloque[] {
  const { E2, es } = c, L = c.citas?.espera ?? [];
  if (!L.length) return [];
  return [{ type: "rows", k: E2("LISTA DE ESPERA · DÍAS LLENOS", "WAITLIST · FULL DAYS"), items: L.map((x): Fila => { const d = new Date(`${x.ymd}T12:00:00Z`), dia = d.getUTCDay();
    return { key: `espera-${x.ymd}`, icon: "clock", t: `${MDAY(es)[dia]!} ${es ? `${d.getUTCDate()} ${MES(es)[d.getUTCMonth()]!}` : `${MES(es)[d.getUTCMonth()]!} ${d.getUTCDate()}`}`, s: x.n === 1 ? E2("1 persona espera una hora", "1 person is waiting for a time") : E2(`${x.n} personas esperan una hora`, `${x.n} people are waiting for a time`), chev: false }; }) },
    { type: "note", tone: "info", icon: "lock", t: E2("Si se libera una hora o abres más horario ese día, les avisamos por orden. Por privacidad, aquí solo ves cuántas son.", "If a time opens up or you add hours that day, we notify them in order. For privacy, you only see how many there are.") }];
}

/* Clientes › Citas (Belleza): todas con filtros, buscar y ver más. */
export function clientesCitas(c: Ctx): (Bloque | null)[] {
  const { E2 } = c, L = c.citas?.lista, f = c.citas?.f ?? "all", q = c.ui.cliQ ?? c.citas?.q ?? "";
  const cols2 = c.desk && c.w >= 1100 && !c.ruta.det ? "repeat(2,minmax(0,1fr))" : "minmax(0,1fr)";
  const out: (Bloque | null)[] = [{ type: "head", t: E2("Clientes", "Clients"), s: E2("Todas las citas que te piden, en un solo lugar. Cada una abre su detalle.", "Every booking request, in one place. Each opens its detail.") }];
  const ir = async (p: Record<string, string | null>) => {
    const s = new URLSearchParams(), v = { f, q: q.trim(), ...p };
    if (v.f && v.f !== "all") s.set("f", v.f);
    if (v.q) s.set("q", v.q);
    if (p.antes) s.set("antes", p.antes);
    const h = await direccionDe(`/panel/${c.d.id}/clientes`, s, "q", (m) => c.toast(E2(m.es, m.en))); if (h) c.nav(h);
  };
  if (!L || (!L.filas.length && !q && f === "all")) {
    out.push({ type: "empty", icon: "calendar", t: E2("Aún no hay citas", "No bookings yet"), s: E2("Cuando alguien pida una cita desde tu página, aparece aquí.", "When someone books from your page, it shows up here.") });
    return out;
  }
  out.push({ type: "search", val: q, ph: E2("Buscar por nombre o número", "Search by name or number"),
    onChange: (v) => { c.setUi({ cliQ: v.slice(0, 40) }); clearTimeout((window as unknown as { _cliT?: number })._cliT); (window as unknown as { _cliT?: number })._cliT = window.setTimeout(() => ir({ q: v.slice(0, 40), antes: null }), 400); },
    onClear: () => { c.setUi({ cliQ: "" }); ir({ q: "", antes: null }); } });
  const FS: [FiltroCita, string][] = [["all", E2("Todas", "All")], ["pend", `${E2("Esperan tu respuesta", "Awaiting you")}${L.pend ? ` · ${L.pend}` : ""}`], ["cur", E2("Confirmadas", "Confirmed")], ["done", E2("Terminadas", "Done")], ["no", E2("No se dieron", "Didn't happen")]];
  out.push({ type: "chips", items: FS.map(([k, l]) => ({ l, v: f === k ? "selected" : "filter", onClick: () => ir({ f: k, antes: null }) })) });
  out.push(L.filas.length ? { type: "rows", cols: cols2, items: L.filas.map((x) => citaRow(c, x)) }
    : { type: "empty", icon: "calendar", t: q ? E2("Nadie con ese nombre", "Nobody by that name") : E2("Nada aquí", "Nothing here"), s: E2("Cambia el filtro para ver más.", "Change the filter to see more.") });
  if (L.mas) out.push({ type: "acts", items: [{ l: E2("Ver más", "See more"), v: "secondary", icon: null, onClick: () => ir({ antes: L.mas }) }] });
  return out;
}
