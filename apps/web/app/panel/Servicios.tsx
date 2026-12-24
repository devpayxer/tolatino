"use client";
/* Lo que vendes › Servicios, Citas y Sillas y agenda (Panel v2 · svcBlocks / svcDet / citas / dash2-cat «Sillas y
   agenda»). Servicios: categorías, duración, tiempo entre citas, precio fijo o desde, quién lo hace (o el precio de
   cada silla), opciones que cambian precio y tiempo, extras. Citas: aprobar al instante, cuánto tardas en contestar,
   depósito, cancelar gratis hasta, el cliente elige con quién. Con sillas rentadas, cada silla decide lo suyo. */
import { puedeGratis } from "@/lib/oficios-texto";
import { ctaPro } from "./pro-cta";
import type { PanelBloqueT as Bloque, PanelFila as Fila } from "@tolatino/ui";
import { sillaInvitarCobro } from "./acciones-servicios";
import { fotoDe, subirFoto } from "@/lib/subir-foto";
import { ESTADOS, estadoNombre } from "@/lib/estados";
import type { Persona, Servicio, SvcPanel } from "@/lib/servicios";
import { cambiosDePrecio, firmaCambios } from "@/lib/modelo-precios";
import { citasGuardar, citasModulo, modeloGuardar, servicioGuardar, servicioConCita, servicioMover, servicioQuitar, servicioVisible, sillaGuardar, type ServicioIn } from "./acciones-servicios";
import type { Ctx, Sec } from "./Panel";
import { enEspera, esperaCobro } from "./cobro-espera";
import { ponPrecioNota, ponPrecioTag, sugeridosCatBloques } from "./SugeridosCat";
import { plazoChips } from "./plazo-chips";
import { faltaPermiso } from "./Licencias";
import { filaHerramientaSP } from "./SaludPro";
import { filaHerramientaFiesta } from "./Fiestas";
import { diasVenta, horasL } from "@/lib/fiestas-comun";
import { admiteEscala, COMO_VENIR, TRAE, admiteFases, fasesCuadran, MAX_FASES } from "@/lib/salud-compat";
/* El nombre de un paquete que dice un día de la semana sin tenerlo marcado. */
const NOMBRA_DIA = /\b(lunes|martes|mi[eé]rcoles|jueves|viernes|s[aá]bados?|domingos?|(mon|tues|wednes|thurs|fri|satur|sun)days?)\b/i;
import { filaHerramientaTrans } from "./Transporte";
import { filaHerramientaNoche } from "./Noche";
import { filaHerramientaEdu } from "./Edu";
import { filaInscripciones } from "./Inscripciones";
import { filaVisitas } from "./Visitas";
import { filaHerramientaNinos } from "./Ninos";
import { filaHerramientaDeporte } from "./Deporte";
import { filaHerramientaFe } from "./Fe";
import { filaHerramientaInm, filaPropiedades } from "./Inmuebles";
import { filaHerramientaAutos, filaInventario } from "./Autos";
import { DONATIVO, FE_DE_ITEM, LINEA_FE, LINEA_FUN, PAGO_ALLA, nombreSacro } from "@/lib/fe-comun";
import { hNoche } from "@/lib/noche-comun";

import { textoDeCentavos, centavosDe, enteroDe, leerDinero, leerDolares, leerEntero, leerPorcentaje, malEscrito, noSiMal, numeroDe, tecleo, usd as fp, cajaDinero, cajaCantidad, LIM_NUM, type CambioPrecio } from "@/lib/dinero-comun";
import { enRevision, esMano, etiquetaOculto, notaMano } from "@/lib/escrito-comun";
const durL = (m: number) => (m >= 60 ? `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ""}` : `${m} min`);
const minPositivo = (L: number[]) => { const P = L.filter((v) => v > 0); return P.length ? Math.min(...P) : 0; };
const first = (n: string) => n.split(" ")[0] ?? n;
const S = (c: Ctx): SvcPanel => c.svc ?? { porPasar: [], rubro: null, sp: null, fiesta: null, trans: null, noche: null, edu: null, ninos: null, dep: null, fe: null, feEdu: null, inm: null, autos: null, model: "emp", rent: null, comm: null, secciones: [], servicios: [], gente: [], pol: { auto: false, resp: 30, dep: 0, cxh: 2, tol: 15, pick: true, exp: 2, corte: 0 }, plazoMin: 4, on: false, off: { svc: null, citas: null } };
const MODEL = (c: Ctx): Record<SvcPanel["model"], [string, string]> => ({
  chair: [c.E2("Rentan silla", "Rent chairs"), c.E2("Precio, depósito y confirmación propios de cada persona. La renta la arreglan entre ustedes.", "Each person has their own price, deposit and approval. You settle the rent between you.")],
  comm: [c.E2("A comisión", "On commission"), c.E2("Un precio para todos. El porcentaje queda anotado; el pago lo haces tú.", "One price for everyone. The percentage is on record; you make the payment.")],
  emp: [c.E2("Empleados", "Employees"), c.E2("Un precio para todos; tú manejas la agenda.", "One price for everyone; you run the schedule.")],
});
const resL = (c: Ctx, m: number) => (m >= 60 ? c.E2(`${m / 60} h`, `${m / 60} h`) : `${m} min`);

/* Las filas de Lo que vendes para un negocio de citas. */
export function vendesCitas(c: Ctx): Fila[] {
  const { E2 } = c, X = S(c), svc = X.servicios.filter((s) => !s.extra), ex = X.servicios.filter((s) => s.extra), vis = svc.filter((s) => !s.oculto && !s.adm && !c.d.sinPermiso.includes(s.id)).length;
  const herr = filaHerramientaSP(c) ?? filaHerramientaFiesta(c) ?? filaHerramientaTrans(c) ?? filaHerramientaNoche(c) ?? filaHerramientaEdu(c) ?? filaHerramientaNinos(c) ?? filaHerramientaDeporte(c) ?? filaHerramientaFe(c) ?? filaHerramientaInm(c) ?? filaHerramientaAutos(c);
  // Noche (4na): la lista y las mesas llegan en 4nc (no son «citas»): aquí solo Servicios y «Esta noche».
  const noche = X.rubro === "noche";
  // Iglesias (4ia): no hay citas con depósito; «Pedir fecha» y el catecismo van por Inscripciones (4ie, $0).
  // Bienes Raíces (4ib) y Venta de Autos (4ic): sin citas con depósito; la visita y la prueba de manejo van por Visitas (4ie, $0).
  const sinCitas = noche || X.rubro === "fe" || !!X.inm || !!X.autos;
  const prop = filaPropiedades(c) ?? filaInventario(c);
  return [
    ...(prop ? [prop] : []),
    { icon: "scissors", t: E2("Servicios", "Services"), s: svc.length ? E2(`${svc.length} servicios · ${vis} en tu página${ex.length ? ` · ${ex.length} extras` : ""}`, `${svc.length} services · ${vis} on your page${ex.length ? ` · ${ex.length} extras` : ""}`) : E2("Activado · no sale hasta que agregues algo", "On · hidden until you add something"),
      ...(X.off.svc != null ? { m: E2("PAUSADO POR TO’LATINO · NO SALE EN TU PÁGINA", "PAUSED BY TO’LATINO · NOT ON YOUR PAGE"), mFg: "var(--tl-danger)" } : {}), tag: vis && X.off.svc == null ? E2("EN TU PÁGINA", "LIVE") : null, tone: "signal", chev: true, onClick: () => c.go("mod", "servicios") },
    ...(herr ? [herr] : []),
    ...((() => { const f = filaInscripciones(c); return f ? [f] : []; })()),
    // 4ie · Visitas (Bienes Raíces) y Pruebas de manejo (Autos): las solicitudes de $0 con su respuesta.
    ...((() => { const f = filaVisitas(c); return f ? [f] : []; })()),
    ...(sinCitas ? [] : [{ icon: "calendar", t: E2("Citas", "Bookings"), s: citasLine(c), ...(X.off.citas != null ? { m: E2("PAUSADAS POR TO’LATINO", "PAUSED BY TO’LATINO"), mFg: "var(--tl-danger)" } : {}),
      tag: X.on && X.off.citas == null ? E2("ENCENDIDO", "ON") : null, tone: "signal", chev: true, onClick: () => c.go("mod", "citas") } as Fila]),
    ...(X.model === "chair" && !noche ? [{ icon: "users", t: E2("Sillas y agenda", "Chairs and schedule"), s: E2(`${X.gente.length} sillas · cada una decide si confirma al instante y su depósito`, `${X.gente.length} chairs · each decides instant approval and deposit`), chev: true, onClick: () => c.go("mod", "sillas") } as Fila] : []),
  ];
}
function citasLine(c: Ctx) {
  const { E2 } = c, X = S(c), p = X.pol;
  if (!X.on) return E2("Apagado · tu página no recibe solicitudes en línea", "Off · your page takes no online requests");
  if (X.model === "chair") return E2(`Cada silla decide · cancelar gratis hasta ${p.cxh} h antes`, `Each chair decides · free cancellation up to ${p.cxh} h before`);
  return `${p.auto ? E2("Al instante", "Instant") : E2(`Tú confirmas · ~${resL(c, p.resp)}`, `You confirm · ~${resL(c, p.resp)}`)} · ${p.dep ? `${E2(`depósito ${fp(p.dep)}`, `${fp(p.dep)} deposit`)}${enEspera(c, p.dep)}` : E2("sin depósito", "no deposit")}`;
}

/* ── Servicios: la lista ── */
export function serviciosBloques(c: Ctx): Sec {
  const { E2, ui } = c, X = S(c), chair = X.model === "chair", v = ui.svT || "svc";
  const W = X.gente.length === 1 ? null : E2("Equipo", "Team");
  const out: (Bloque | null)[] = [{ type: "head", eye: E2("LO QUE VENDES", "WHAT YOU SELL"), t: E2("Servicios", "Services"), onBack: () => c.go("mod"),
    act: { l: E2("Agregar", "Add"), icon: "plus", onClick: () => c.det(v === "ext" ? "svc:new:extra" : "svc:new") } }];
  if (X.off.svc != null) out.push({ type: "note", tone: "danger", icon: "warning", t: E2(`To’Latino pausó tus Servicios: no salen en tu página. Motivo: ${X.off.svc}`, `To’Latino paused your Services: they do not show on your page. Reason: ${X.off.svc}`) });
  if (c.d.pausas.cot != null && ["NEG-AUTO", "NEG-HOGAR", "NEG-TRANS", "NEG-FIESTA"].includes(c.d.cat)) out.push({ type: "note", tone: "danger", icon: "warning", t: E2(`To’Latino pausó tus Cotizaciones: tu página no recibe pedidos de precio nuevos (pre-estimado, presupuesto o precio por escrito); lo ya pedido sigue. Motivo: ${c.d.pausas.cot}`, `To’Latino paused your Quotes: your page takes no new price requests (pre-estimate, quote or written price); existing ones continue. Reason: ${c.d.pausas.cot}`) });
  const nMano = X.servicios.filter((s) => esMano(s.adm)).length, nAdm = X.servicios.filter((s) => s.adm != null).length - nMano;
  if (nMano) out.push({ type: "note", tone: "warn", icon: "clock", t: E2(...enRevision(nMano)) });
  if (nAdm) out.push({ type: "note", tone: "danger", icon: "ban", t: E2(`${nAdm === 1 ? "1 servicio lo ocultó" : `${nAdm} servicios los ocultó`} To’Latino: no ${nAdm === 1 ? "sale" : "salen"} en tu página.`, `${nAdm} service${nAdm === 1 ? " was" : "s were"} hidden by To’Latino.`) });
  const tnd = c.d.cat === "NEG-TIENDA";
  if (X.rubro !== "noche" && !tnd) out.push({ type: "rows", k: E2("CÓMO TRABAJA TU NEGOCIO", "HOW YOUR BUSINESS WORKS"), items: [{ icon: "users", t: MODEL(c)[X.model][0], s: MODEL(c)[X.model][1], r: X.model === "chair" && X.rent ? E2(`${fp(X.rent)}/semana`, `${fp(X.rent)}/week`) : X.model === "comm" && X.comm != null ? `${X.comm} %` : undefined, chev: true, onClick: () => c.det("svm") }] });
  if (X.dijoSilla && !tnd) out.push({ type: "note", tone: "info", icon: "info", t: E2("Dijiste que rentan su silla. Por ahora quedaste como «Empleados»: tú pones los precios y los depósitos llegan a tu cuenta. Todavía no se puede invitar a cada persona con su propia cuenta. Si pagas por porcentaje, elige «A comisión» arriba.",
    "You said they rent their chairs. For now you are set up as “Employees”: you set the prices and deposits go to your account. You can’t yet invite each person with their own account. If you pay a percentage, choose “On commission” above."),
    cta: E2("Entendido", "Got it"), onCta: () => c.run(() => modeloGuardar(c.d.id, "emp", null, null), E2("Listo: sigues como «Empleados».", "Done: you stay as “Employees”.")) });
  const svc = X.servicios.filter((s) => !s.extra), ex = X.servicios.filter((s) => s.extra);
  out.push({ type: "tabs", items: [{ l: E2("Servicios", "Services"), n: String(svc.length), on: v === "svc", onClick: () => c.setUi({ svT: "svc" }) }, ...(X.rubro === "salud" && !ex.length ? [] : [{ l: E2("Extras", "Extras"), n: String(ex.length), on: v === "ext", onClick: () => c.setUi({ svT: "ext" }) }]),
    ...(W ? [{ l: W, n: String(X.gente.length), on: v === "ppl", onClick: () => c.setUi({ svT: "ppl" }) }] : [])] });
  if (v === "ppl") {
    out.push({ type: "rows", items: X.gente.map((p) => { const L = X.servicios.filter((s) => !s.extra && s.hacen.some((h) => h.id === p.id)), cs = L.map((s) => s.hacen.find((h) => h.id === p.id)?.cents ?? s.cents);
      return { key: p.id, img: p.foto ? `url("${p.foto}")` : undefined, imgIni: p.foto ? undefined : p.nombre.slice(0, 1), t: `${p.nombre}${p.kind === "owner" ? E2(" · tú", " · you") : ""}`, s: `${chair && p.silla ? E2(`Silla ${p.silla} · `, `Chair ${p.silla} · `) : ""}${E2(`Hace ${L.length} de ${svc.length}`, `Does ${L.length} of ${svc.length}`)}`,
        r: cs.length ? (Math.min(...cs) === Math.max(...cs) ? fp(cs[0]!) : `${fp(Math.min(...cs))}–${fp(Math.max(...cs))}`) : "—", tag: !p.recibe ? E2("NO RECIBE CITAS", "NO BOOKINGS") : null, tone: "neutral", chev: chair, onClick: chair ? () => c.go("mod", "sillas") : undefined }; }) });
    out.push({ type: "note", tone: "info", icon: "info", t: chair ? E2("Quién hace qué y a qué precio se pone en cada servicio. Si confirma al instante y su depósito, en Sillas y agenda.", "Who does what and at what price is set on each service. Instant approval and deposit, in Chairs and schedule.") : E2("Quién hace cada servicio se pone en el servicio. Para invitar a alguien, Tu página › Equipo.", "Who does each service is set on the service. To invite someone, Your page › Team."), cta: chair ? undefined : E2("Equipo", "Team"), onCta: chair ? undefined : () => c.go("pag", "equipo") });
    return { blocks: out, ed: null };
  }
  const L = v === "ext" ? ex : svc;
  out.push(ponPrecioNota(c, X.sug, "svc"));
  if (!L.length) { out.push({ type: "empty", icon: "scissors", t: v === "ext" ? E2("Sin extras", "No extras") : E2("Aún no tienes servicios", "No services yet"), s: v === "ext" ? tnd ? E2("Lo que se suma a un servicio: corte de uñas, entrega el mismo día…", "What adds to a service: nail trim, same-day service…") : E2("Lo que se suma a un servicio: diseño, cejas, toalla caliente…", "What adds to a service: design, brows, hot towel…") : E2("Con nombre, precio y duración ya se puede reservar.", "Name, price and length are enough to book."), cta: E2("Agregar", "Add"), onCta: () => c.det(v === "ext" ? "svc:new:extra" : "svc:new") }); if (v === "svc") out.push(...pasarACita(c, X), ...sugeridosCatBloques(c, X.sug, "svc")); return { blocks: out, ed: null }; }
  const grupos = v === "ext" ? [{ id: "x", name: { es: E2("EXTRAS · SE SUMAN AL TIEMPO", "EXTRAS · ADD TO THE TIME"), en: "" } }] : X.secciones.filter((s) => L.some((x) => x.sec === s.id));
  for (const g of grupos) {
    const G = v === "ext" ? L : L.filter((x) => x.sec === g.id);
    out.push({ type: "rows", k: v === "ext" ? g.name.es : g.name.es.toUpperCase(), cols: c.desk && c.w >= 1100 && !c.ruta.det ? "repeat(2,minmax(0,1fr))" : undefined, items: G.map((s, j) => fila(c, X, s, j, G.length)) });
  }
  if (v === "svc") out.push(...pasarACita(c, X));
  if (v === "svc") out.push(...sugeridosCatBloques(c, X.sug, "svc")); // CA-5 · categoría con el catálogo encendido
  if (!c.d.pro) out.push({ type: "note", tone: "warn", t: c.d.citasSinTope ? E2(`Con Free se ven ${c.d.itemsFree} en la página. Tus citas en línea no tienen límite.`, `On Free, ${c.d.itemsFree} show on the page. Your online visits have no limit.`) : E2(`Con Free se ven ${c.d.itemsFree} en la página y hasta ${c.d.tope} pedidos o citas al mes.`, `On Free, ${c.d.itemsFree} show on the page and up to ${c.d.tope} online orders or bookings a month.`), ...ctaPro(c, "Pro") });
  return { blocks: out, ed: null };
}
/* TIE-1b · Los servicios que la tienda tiene en sus productos, para que se reserven con cita: un toque y se abre el editor para poner cuánto duran. */
function pasarACita(c: Ctx, X: SvcPanel): Bloque[] {
  const { E2, es } = c;
  if (!X.porPasar.length) return [];
  return [{ type: "rows", k: E2("YA ESTÁN EN TUS PRODUCTOS · PÁSALOS A CITA", "ALREADY IN YOUR PRODUCTS · MOVE THEM TO BOOKINGS"), items: X.porPasar.map((s) => ({ key: `pc${s.id}`, imgIni: s.name.es.slice(0, 1), imgW: "44px", t: es ? s.name.es : s.name.en || s.name.es,
      s: E2("Sale de Productos y se reserva con día y hora", "Leaves Products and gets booked by day and time"), r: s.cents ? fp(s.cents) : undefined, tag: E2("PASAR A CITA", "MOVE TO BOOKINGS"), tone: "action",
      onClick: () => c.run(() => servicioConCita(c.d.id, s.id), E2(`«${s.name.es}» se reserva con cita: pon cuánto dura.`, `“${s.name.en || s.name.es}” is now booked by appointment: set how long it takes.`), () => c.det(`svc:${s.id}`)) })) }];
}
function fila(c: Ctx, X: SvcPanel, s: Servicio, j: number, n: number): Fila {
  const { E2 } = c, chair = X.model === "chair", cs = s.hacen.map((h) => h.cents ?? s.cents), lo = cs.length ? Math.min(...cs) : s.cents, hi = cs.length ? Math.max(...cs) : s.cents;
  if (X.rubro === "noche" && s.k && !s.extra) return { ...filaNoche(c, s, j, n), ...(s.adm == null ? faltaPermiso(c, s.id) ?? {} : {}) };
  if (X.rubro === "fe" && s.k && !s.extra) return { ...filaFe(c, s, j, n), ...(s.adm == null ? faltaPermiso(c, s.id) ?? {} : {}) };
  const precio = s.gratis ? E2("Gratis", "Free") : s.k === "pct" ? `${s.cents / 100} %` : s.k === "free" ? (s.a?.seg?.length ? E2("Gratis con seguro", "Free with insurance") : E2("Marca los seguros", "Pick the insurance")) : s.k === "cotiza" ? (X.rubro === "pro" && s.cents ? E2(`desde ${fp(s.cents)}`, `from ${fp(s.cents)}`) : E2("Se cotiza", "Quoted")) : X.rubro === "salud" && !s.cents ? E2("Pregunta el precio", "Ask the price") : X.rubro && s.k === "cons" && !s.cents ? E2("Gratis", "Free")
    : s.k === "fijo" && s.a?.gov ? `${fp(s.cents + s.a.gov)}${E2(" total", " total")}` : s.k === "hora" ? `${fp(s.cents)}/h` : s.extra ? `+${fp(s.cents)}` : chair && cs.length && lo !== hi ? `${fp(lo)}–${fp(hi)}` : `${s.desde ? E2("desde ", "from ") : ""}${fp(chair && cs.length ? lo : s.cents)}`;
  return {
    key: s.id, img: s.foto ? `url("${s.foto}")` : undefined, imgIni: s.foto ? undefined : s.name.es.slice(0, 1), imgW: "52px", t: s.name.es, s: s.desc.es || undefined,
    m: `${durL(s.dur)}${X.rubro === "pro" && !s.a?.gov && (s.k === "fijo" || s.k === "cotiza" || s.k === "hora") && (s.gx || s.a?.gx) ? E2(" · LA TARIFA DEL GOBIERNO, APARTE", " · GOVERNMENT FEE SEPARATE") : ""}${s.buf ? E2(` + ${s.buf} de limpieza`, ` + ${s.buf} cleanup`) : ""}${s.extra ? "" : chair ? E2(" · PRECIO SEGÚN LA PERSONA", " · PRICE BY PERSON") : X.gente.length > 1 ? E2(` · LO HACEN ${s.hacen.length} DE ${X.gente.length}`, ` · ${s.hacen.length} OF ${X.gente.length} DO IT`) : ""}${s.opts.length && X.rubro !== "salud" ? E2(` · ${s.opts.length} ${s.opts.length === 1 ? "OPCIÓN" : "OPCIONES"}`, ` · ${s.opts.length} OPTION${s.opts.length === 1 ? "" : "S"}`) : ""}`,
    r: precio, tag: s.adm != null ? E2(...etiquetaOculto(s.adm)) : s.oculto ? E2("OCULTO", "HIDDEN") : null, tone: s.adm != null ? "danger" : "neutral", dim: s.oculto || s.adm != null,
    ...(s.adm == null && !s.oculto && !!s.permiso && s.permiso !== "ok" ? { tag: E2("SE RESERVA LLAMANDO", "BOOKED BY PHONE"), tone: "warn" } : {}), // S-37
    ...(s.adm == null ? ponPrecioTag(c, X.sug, s.id) ?? {} : {}),
    onClick: () => c.det(`svc:${s.id}`),
    acts: [...(j > 0 ? [{ l: E2("Subir", "Up"), v: "soft", onClick: () => c.run(() => servicioMover(c.d.id, s.id, -1)) }] : []), ...(j < n - 1 ? [{ l: E2("Bajar", "Down"), v: "soft", onClick: () => c.run(() => servicioMover(c.d.id, s.id, 1)) }] : [])],
    ...(s.adm == null ? faltaPermiso(c, s.id) ?? {} : {}), // CA-7a · sin su permiso no sale: lo dice y lleva a Tus licencias
  };
}

/* Noche (4na): la fila de un servicio de Noche dice qué es (entrada, lista hasta…, mesa para N con mínimo y depósito, VIP…). */
function filaNoche(c: Ctx, s: Servicio, j: number, n: number): Fila {
  const { E2 } = c, a = s.a ?? {}, DOW = c.es ? ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"] : ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const r = s.k === "cover" ? (s.cents ? fp(s.cents) : E2("Gratis", "Free")) : s.k === "lista" ? (s.cents ? E2(`${fp(s.cents)} por persona`, `${fp(s.cents)} per person`) : E2("Gratis", "Free"))
    : s.gratis ? E2("Gratis", "Free") : s.k === "mesa" && a.hr ? `${fp(s.cents)}/h` : s.k === "mesa" || s.k === "vip" ? (s.cents ? E2(`mínimo ${fp(s.cents)}`, `${fp(s.cents)} minimum`) : E2("Sin mínimo", "No minimum"))
    : s.k === "fecha" ? (s.cents ? E2(`desde ${fp(s.cents)}`, `from ${fp(s.cents)}`) : E2("Se cotiza", "Quoted")) : fp(s.cents);
  const m = s.k === "cover" ? E2("ENTRADA · SIGUE A TU COVER DE «ESTA NOCHE» · SE PAGA EN LA PUERTA", "ENTRY · FOLLOWS YOUR “TONIGHT” COVER · PAID AT THE DOOR")
    : s.k === "lista" ? E2(`LISTA · HASTA LAS ${hNoche(a.until ?? 660)} · ANOTARSE ES GRATIS`, `LIST · UNTIL ${hNoche(a.until ?? 660)} · SIGNING UP IS FREE`)
    : s.k === "mesa" || s.k === "vip" ? `${s.k === "vip" ? "VIP · " : ""}${E2(`HASTA ${a.pax ?? 1} PERSONAS · TIENES ${a.tables ?? 1} ${(a.tables ?? 1) === 1 ? "ASÍ" : "ASÍ"}`, `UP TO ${a.pax ?? 1} PEOPLE · YOU HAVE ${a.tables ?? 1}`)}${a.dep ? `${E2(` · DEPÓSITO ${fp(a.dep)}`, ` · ${fp(a.dep)} DEPOSIT`)}${enEspera(c, a.dep, true).toUpperCase()}` : E2(" · SIN DEPÓSITO", " · NO DEPOSIT")}`
    : s.k === "evento" ? (c.svc?.eventos?.find((x) => x.id === s.a?.event_id)?.vivo ? E2("NOCHE ESPECIAL · ABRE SU EVENTO", "SPECIAL NIGHT · OPENS ITS EVENT") : E2("NOCHE ESPECIAL · SALE CUANDO SU EVENTO ESTÉ PUBLICADO", "SPECIAL NIGHT · SHOWS ONCE ITS EVENT IS LIVE")) : E2("POR FECHA · TE PIDEN LA FECHA POR MENSAJE", "BY DATE · THEY ASK FOR THE DATE BY MESSAGE");
  const dias = a.dows?.length ? ` · ${a.dows.map((d) => DOW[d]).join(", ").toUpperCase()}` : "";
  return { key: s.id, img: s.foto ? `url("${s.foto}")` : undefined, imgIni: s.foto ? undefined : s.name.es.slice(0, 1), imgW: "52px", t: s.name.es, s: s.desc.es || undefined, m: m + dias, r,
    tag: s.adm != null ? E2(...etiquetaOculto(s.adm)) : s.oculto ? E2("OCULTO", "HIDDEN") : s.k === "evento" && !c.svc?.eventos?.find((x) => x.id === s.a?.event_id)?.vivo ? E2("SIN EVENTO PUBLICADO", "NO LIVE EVENT") : null,
    tone: s.adm != null ? "danger" : "neutral", dim: s.oculto || s.adm != null || (s.k === "evento" && !c.svc?.eventos?.find((x) => x.id === s.a?.event_id)?.vivo), onClick: () => c.det(`svc:${s.id}`),
    acts: [...(j > 0 ? [{ l: E2("Subir", "Up"), v: "soft", onClick: () => c.run(() => servicioMover(c.d.id, s.id, -1)) }] : []), ...(j < n - 1 ? [{ l: E2("Bajar", "Down"), v: "soft", onClick: () => c.run(() => servicioMover(c.d.id, s.id, 1)) }] : [])] };
}

/* Iglesias (4ia): la fila dice la forma (gratis · donativo sugerido · total por escrito · curso) y cuándo; nunca un cobro en la app. */
function filaFe(c: Ctx, s: Servicio, j: number, n: number): Fila {
  const { E2 } = c, f = FE_DE_ITEM(s.k, s.a?.fe), a = s.a ?? {};
  const conP = f === "pcaja" || f === "pieza", r = conP ? (s.cents ? fp(s.cents) : E2("Sin precio", "No price")) : f === "tot" ? E2(`Total ${fp(s.cents)}`, `Total ${fp(s.cents)}`) : s.cents ? E2(`Donativo ${fp(s.cents)}`, `Donation ${fp(s.cents)}`) : E2("Gratis", "Free");
  const m = [f === "curso" ? E2(`CURSO · ${a.sem ?? 0} SEMANAS`, `COURSE · ${a.sem ?? 0} WEEKS`) : f === "tot" ? E2("PRECIO TOTAL POR ESCRITO", "WRITTEN TOTAL PRICE") : f === "pcaja" ? E2("PRECIO DE CAJA · SE PAGA ALLÁ", "REGISTER PRICE · PAID THERE") : f === "pieza" ? E2("PIEZA SUELTA · SE PAGA ALLÁ", "SINGLE ITEM · PAID THERE") : f === "don" ? E2("DONATIVO SUGERIDO · SI NO PUEDEN, NO SE COBRA", "SUGGESTED DONATION · IF THEY CANNOT, NO CHARGE") : E2("GRATIS · LLEGAN A LA HORA", "FREE · THEY COME AT THE TIME"),
    a.dur ? (c.es ? a.dur.es : a.dur.en || a.dur.es).toUpperCase() : ""].filter(Boolean).join(" · ");
  return { key: s.id, img: s.foto ? `url("${s.foto}")` : undefined, imgIni: s.foto ? undefined : s.name.es.slice(0, 1), imgW: "52px", t: s.name.es, s: s.desc.es || undefined, m, r,
    tag: s.adm != null ? E2(...etiquetaOculto(s.adm)) : s.oculto ? E2("OCULTO", "HIDDEN") : null, tone: s.adm != null ? "danger" : "neutral", dim: s.oculto || s.adm != null, onClick: () => c.det(`svc:${s.id}`),
    acts: [...(j > 0 ? [{ l: E2("Subir", "Up"), v: "soft", onClick: () => c.run(() => servicioMover(c.d.id, s.id, -1)) }] : []), ...(j < n - 1 ? [{ l: E2("Bajar", "Down"), v: "soft", onClick: () => c.run(() => servicioMover(c.d.id, s.id, 1)) }] : [])] };
}

/* ── Servicio: el editor (svcDet) ── */
type FSvc = { /* Salud · sesiones del paquete; seguros con los que no cuesta */ ses: string; seg: string[]; trae: string[]; fases: { es: string; en: string; p: string }[]; /* 0536 · el dueño lo marcó «Gratis» */ gratis: boolean; k: string; esc: boolean; gov: string; gx: boolean; cred: boolean; rem: boolean; hrs: string; mes: boolean; unit: string; no: string; noEn: string;
  // Fiestas (4t): horas del paquete, invitados, montaje, lo que incluye (una por línea), unidad, invitados por unidad, mínimo.
  fh: number; fcap: string; fmont: boolean; finc: string; fdias: number[]; fu: string; fper: string; fmin: number;
  // Transporte (4w): salidas, de dónde sale, a dónde va, cuánto dura, asientos o personas, precio de niño, espera.
  tst: string; tsub: string; /* S-37 · a dónde va (sigla o 'XX') y cuál de sus servicios es */ tsal: number[]; tfrom: string; tto: string; tdmin: number; tpax: number; tchild: string; twait: number;
  // Noche (4na): lista hasta, personas, cuántas mesas, por hora, depósito y noches en que vale.
  nuntil: number; npax: number; ntables: number; nhr: boolean; ncov: boolean | null; ndep: string; ndows: number[]; nev: string;
  // Educación (4ea): semanas y horas del curso, matrícula, plan, certificado (oficial o constancia), primera clase gratis y lo que va aparte.
  esem: number; ehrs: string; edep: string; eplan: number; ecert: string; ecertBy: string; eof: boolean; eg1: boolean; eno: string; elvl: boolean; eteam: boolean;
  // Iglesias (4ia): cuándo y cuánto dura («Con cita · 1 hora»); la forma (gratis · donativo · total · curso) va en k.
  fdur: string;
  name: string; en: string; desc: string; descEn: string; sec: string; newSec: string; price: string; desde: boolean; dur: number; buf: number; foto: string | null; visible: boolean; hacen: Record<string, string | null>; opts: { t: string; tEn: string; o: { n: string; nEn: string; p: number; m: number }[] }[] };
export function servicioDetalle(c: Ctx, id: string): Sec {
  const { E2, ui } = c, X = S(c), chair = X.model === "chair", isNew = id === "new" || id === "new:extra", s0 = X.servicios.find((x) => x.id === id);
  const back = () => c.closeDet();
  if (!isNew && !s0) return { blocks: [{ type: "head", t: E2("Ya no está", "No longer here"), onBack: back }], ed: null };
  const ex = s0 ? s0.extra : id === "new:extra";
  const secEx = X.secciones.find((s) => /^extras$/i.test(s.name.es));
  const sec0 = s0?.sec ?? (ex ? secEx?.id ?? "" : X.secciones.find((s) => !/^extras$/i.test(s.name.es))?.id ?? "");
  const rub = X.rubro, sp0 = { gratis: !!s0?.gratis, ses: s0?.a?.ses ? String(s0.a.ses) : "", seg: s0?.a?.seg ?? [], trae: s0?.a?.trae ?? [], fases: (s0?.a?.fases ?? []).map((f) => ({ es: f.es, en: f.en === f.es ? "" : f.en, p: f.cents ? String(f.cents / 100) : "" })), k: s0?.k ?? (rub === "salud" ? "cons" : rub === "pro" ? "cons" : rub === "fiesta" ? "pack" : rub === "trans" ? "asiento" : rub === "noche" ? "mesa" : rub === "edu" ? "curso" : rub === "ninos" ? "semana" : rub === "dep" ? "mes" : ""),
    esem: s0?.a?.sem ?? 8, ehrs: s0?.a?.horas ? String(s0.a.horas) : "", edep: s0?.a?.dep ? String(s0.a.dep / 100) : "", eplan: s0?.a?.plan_n ?? 0, ecert: s0?.a?.cert?.es ?? "", ecertBy: s0?.a?.certBy?.es ?? "", eof: !!s0?.a?.oficial,
    eg1: !!s0?.a?.g1, eteam: s0?.a?.team ?? true, fdur: s0?.a?.dur?.es ?? "", eno: (s0?.a?.no ?? []).map((z) => z.es).join("\n"), elvl: !!s0?.a?.lvl,
    nuntil: s0?.a?.until ?? 660, npax: s0?.a?.pax ?? 6, ntables: s0?.a?.tables ?? 1, nhr: !!s0?.a?.hr, ncov: s0?.a?.cov ?? null, ndep: s0?.a?.dep ? String(s0.a.dep / 100) : "", ndows: s0?.a?.dows ?? [], nev: s0?.a?.event_id ?? "",
    tst: s0?.a?.st ?? "", tsub: s0?.sub ?? "", tsal: s0?.a?.sal ?? [], tfrom: s0?.a?.from?.es ?? "", tto: s0?.a?.to?.es ?? "", tdmin: s0?.a?.dmin ?? 120, tpax: s0?.a?.pax ?? (s0?.k === "priv" ? 4 : 14), tchild: s0?.a?.child ? String(s0.a.child / 100) : "", twait: s0?.a?.wait ?? 0,
    fh: s0?.a?.h ?? 4, fcap: s0?.a?.cap ? String(s0.a.cap) : "", fmont: !!s0?.a?.mont, finc: (s0?.a?.inc ?? []).map((z) => z.es).join("\n"), fdias: s0?.a?.dias ?? [], fu: s0?.a?.u?.es ?? "", fper: s0?.a?.per ? String(s0.a.per) : "", fmin: s0?.a?.min ?? 1, esc: !!s0?.a?.esc, gov: s0?.a?.gov ? String(s0.a.gov / 100) : "", gx: !!s0?.a?.gx || !!s0?.gx, cred: !!s0?.a?.cred, rem: !!s0?.a?.rem, hrs: s0?.a?.hrs ?? "", mes: !!s0?.a?.mes,
    unit: s0?.a?.unit ?? "caso", no: s0?.a?.no?.[0]?.es ?? "", noEn: s0?.a?.no?.[0]?.en ?? "" };
  if (rub === "fe") sp0.k = s0 ? FE_DE_ITEM(s0.k, s0.a?.fe) : X.fe?.kind === "tienda" ? "pcaja" : "gratis";
  const base: FSvc = s0 ? { ...sp0, price: s0.k === "pct" ? String(s0.cents / 100) : textoDeCentavos(s0.cents), name: s0.name.es, en: s0.name.en, desc: s0.desc.es ?? "", descEn: s0.desc.en ?? "", sec: s0.sec ?? "", newSec: "", desde: s0.desde, dur: s0.dur, buf: s0.buf, foto: s0.foto, visible: !s0.oculto || (!s0.gratis && !!X.sug?.sinPrecio.includes(s0.id)), // sin precio nace oculto: al ponérselo sale (como en Auto y Hogar)
      hacen: Object.fromEntries(X.gente.map((p) => { const h = s0.hacen.find((z) => z.id === p.id); return [p.id, h ? (h.cents == null ? (X.model === "chair" && s0.cents > 0 ? String(s0.cents / 100) : "") : textoDeCentavos(h.cents)) : null]; })),
      opts: s0.opts.map((g) => ({ t: g.t.es, tEn: g.t.en, o: g.o.map((o) => ({ n: o.n.es, nEn: o.n.en, p: o.p / 100, m: o.m })) })) }
    : { ...sp0, name: "", en: "", desc: "", descEn: "", sec: sec0, newSec: ex && !secEx ? "Extras" : "", price: ex ? "5" : "", desde: !ex, dur: ex ? 10 : 30, buf: 0, foto: null, visible: true, hacen: Object.fromEntries(X.gente.map((p) => [p.id, ""])), opts: [] };
  const F = c.form<FSvc>(`det:svc:${id}`, base), d = F.d, setF = F.set, out: (Bloque | null)[] = [];
  const mano = notaMano(s0?.adm); // 1146 · en revisión por lo que dice su nombre: con cómo seguir
  if (mano) out.push({ type: "note", tone: "warn", icon: "clock", t: E2(mano.es, mano.en) });
  else if (s0?.adm != null) out.push({ type: "note", tone: "danger", icon: "ban", t: E2(`To’Latino ocultó este servicio: no sale en tu página. Motivo: ${s0.adm}`, `To’Latino hid this service: it is not on your page. Reason: ${s0.adm}`) });
  const secName = X.secciones.find((s) => s.id === d.sec)?.name.es ?? d.newSec;
  // CZ (0536) · «Gratis» lo marca el dueño, como en Oficios.tsx: las formas de GRATIS_K. Las que ya se llaman gratis (visita al salón, lo gratis de una iglesia) no llevan interruptor.
  // Al marcarlo se quita lo que cobra: un servicio gratis no lleva precio, «desde», opciones con precio ni depósito (el servidor lo vuelve a mirar).
  const conG = !ex && rub !== "fe" && d.k !== "visita" && puedeGratis(rub ?? "gen", rub ? d.k : ""), gratis = conG && d.gratis;
  const filaG = () => { if (conG) out.push({ type: "rows", items: [{ icon: "check", t: E2("Gratis", "Free"), s: d.gratis ? E2("Tu página dice «Gratis» y se reserva sin depósito.", "Your page says “Free” and it is booked with no deposit.") : E2("Apagado: pon tu precio para que salga en tu página.", "Off: set your price so it shows on your page."), tgOn: d.gratis, onTg: () => setF(d.gratis ? { gratis: false } : { gratis: true, price: "", desde: false, tchild: "", gov: "", ndep: "", nhr: false, edep: "", eplan: 0, eg1: false, esc: false, cred: false,
    opts: d.opts.map((g) => ({ ...g, o: g.o.map((o) => ({ ...o, p: 0 })) })), hacen: Object.fromEntries(Object.entries(d.hacen).map(([k, v]) => [k, v == null ? null : ""])) }) }] }); };
  out.push({ type: "head", eye: `${ex ? "EXTRA" : E2("SERVICIO", "SERVICE")}${secName && !ex ? ` · ${secName.toUpperCase()}` : ""}`, t: isNew ? (ex ? E2("Nuevo extra", "New extra") : E2("Nuevo servicio", "New service")) : s0!.name.es, s: isNew ? (rub === "fe" ? E2("Con nombre y cómo se da ya sale en tu página.", "A name and how it is offered are enough to show on your page.") : rub === "noche" ? E2("Con nombre y qué es ya sale en tu página.", "A name and what it is are enough to show on your page.") : E2("Con nombre, precio y duración ya se puede reservar.", "Name, price and length are enough to book.")) : undefined, onBack: back });
  out.push({ type: "photos", k: E2("FOTO · LA VE EL CLIENTE EN SERVICIOS Y AL RESERVAR", "PHOTO · CLIENTS SEE IT IN SERVICES AND WHEN BOOKING"), count: `${d.foto ? 1 : 0}/1`, cols: 3, items: d.foto ? [{ key: d.foto, bg: `url("${d.foto}")`, onClick: () => setF({ foto: null }) }] : [],
    addL: E2("Subir foto", "Upload photo"), onAdd: d.foto ? undefined : () => c.pickFiles(false, async (fs) => { const r = await subirFoto(fotoDe("item", fs[0]!)); if (r.ok && r.url) setF({ foto: r.url }); else c.toast(r.mensaje ? r.mensaje[c.es ? "es" : "en"] : E2("No se pudo subir la foto.", "Couldn’t upload the photo.")); }) });
  const gal = c.d.fotos.map((x) => x.url);
  if (gal.length && !d.foto) { out.push({ type: "acts", items: [{ l: ui.svGal ? E2("Cerrar tu galería", "Close your gallery") : E2("Elegir de tu galería", "Pick from your gallery"), icon: "image", onClick: () => c.setUi({ svGal: !ui.svGal }) }] });
    if (ui.svGal) out.push({ type: "photos", cols: 4, items: gal.slice(0, 12).map((ph) => ({ key: ph, bg: `url("${ph}")`, onClick: () => { setF({ foto: ph }); c.setUi({ svGal: false }); } })) }); }
  if (d.foto) out.push({ type: "note", tone: "info", icon: "image", t: E2("Toca la foto para quitarla.", "Tap the photo to remove it.") });
  const fld = (k: string, prop: "name" | "en" | "desc" | "descEn", max: number, ph?: string, area?: boolean, help?: string): Bloque => ({ type: "field", k, val: d[prop], area, rows: 2, max, ph, help, count: `${d[prop].length}/${max}`, onChange: (v) => setF({ [prop]: v.slice(0, max) } as Partial<FSvc>) });
  out.push({ type: "group", k: E2("NOMBRE Y DESCRIPCIÓN", "NAME AND DESCRIPTION") }, fld(E2("NOMBRE", "NAME"), "name", 50, ex ? E2("Ej. Diseño", "e.g. Design") : rub === "noche" ? E2("Ej. Mesa en la terraza", "e.g. Terrace table") : rub === "trans" ? E2("Ej. Hazleton → Washington Heights", "e.g. Hazleton → Washington Heights") : rub === "fiesta" ? E2("Ej. Sábado · 6 horas", "e.g. Saturday · 6 hours") : rub === "salud" ? E2("Ej. Consulta general", "e.g. General visit") : rub === "pro" ? E2("Ej. Renovar green card", "e.g. Green card renewal") : E2("Ej. Fade", "e.g. Fade")),
    fld(E2("DESCRIPCIÓN · OPCIONAL", "DESCRIPTION · OPTIONAL"), "desc", 120, ex ? E2("Ej. Líneas o diseño en la nuca", "e.g. Lines or a design at the nape") : rub === "noche" ? E2("Ej. Hasta 6 personas, frente a la pista.", "e.g. Up to 6 people, by the dance floor.") : rub === "trans" ? E2("Ej. Salidas 5 AM, 1 PM y 7 PM desde 15 N Wyoming St.", "e.g. Departures 5 AM, 1 PM and 7 PM from 15 N Wyoming St.") : rub === "fiesta" ? E2("Ej. Salón para 250, mesas, sillas, manteles y pista.", "e.g. Hall for 250, tables, chairs, linens and dance floor.") : rub === "salud" ? E2("Ej. Fiebre, gripe, presión. Te ve un médico o una enfermera practicante.", "e.g. Fever, flu, blood pressure. A doctor or nurse practitioner sees you.") : rub === "pro" ? E2("Ej. Formulario I-90, revisión y envío a USCIS.", "e.g. Form I-90, review and filing with USCIS.") : c.d.cat === "NEG-TIENDA" ? E2("Ej. Qué incluye y qué debe traer el cliente", "e.g. What it includes and what the customer should bring") : E2("Ej. Low, mid o high, con navaja", "e.g. Low, mid or high, with razor"), true),
    { type: "group", k: E2("EN INGLÉS · OPCIONAL", "IN ENGLISH · OPTIONAL") }, fld(E2("NOMBRE EN INGLÉS", "NAME IN ENGLISH"), "en", 50, E2("Si lo dejas vacío, sale en español.", "Leave empty to show the Spanish one.")));
  if (d.desc.trim()) out.push(fld(E2("DESCRIPCIÓN EN INGLÉS", "DESCRIPTION IN ENGLISH"), "descEn", 120, "", true));
  if (!ex) {
    const nueva = !X.secciones.some((s) => s.id === d.sec);
    out.push({ type: "group", k: E2("CATEGORÍA", "CATEGORY") }, { type: "chips", items: [...X.secciones.filter((s) => !/^extras$/i.test(s.name.es)).map((s) => ({ l: s.name.es, v: d.sec === s.id ? "selected" : "filter", onClick: () => setF({ sec: s.id, newSec: "" }) })),
      { l: `+ ${E2("Nueva", "New")}`, v: nueva ? "selected" : "filter", onClick: () => setF({ sec: "", newSec: d.newSec || "" }) }] });
    if (nueva) out.push({ type: "field", k: E2("NUEVA CATEGORÍA", "NEW CATEGORY"), val: d.newSec, max: 30, ph: E2("Ej. Tintes, Para niños", "e.g. Color, For kids"), onChange: (v) => setF({ newSec: v.slice(0, 30) }) });
  }
  const DUR = ex ? [5, 10, 15, 20] : [15, 20, 30, 40, 45, 60, 90];
  if (rub !== "trans" && rub !== "noche" && rub !== "edu" && rub !== "ninos" && rub !== "dep" && rub !== "fe") out.push({ type: "group", k: E2("TIEMPO", "TIME") }, { type: "chips", k: E2("DURA", "TAKES"), items: [...DUR.map((n) => ({ l: `${n} min`, v: d.dur === n ? "selected" : "filter", onClick: () => setF({ dur: n }) })), { l: E2("Otro", "Other"), v: DUR.includes(d.dur) ? "filter" : "selected", onClick: () => setF({ dur: DUR.includes(d.dur) ? Math.min(480, d.dur + 5) : d.dur }) }] });
  if (rub !== "trans" && rub !== "noche" && rub !== "edu" && rub !== "ninos" && rub !== "dep" && rub !== "fe" && !DUR.includes(d.dur)) out.push({ type: "step", t: E2("Minutos", "Minutes"), s: durL(d.dur), v: `${d.dur} min`, onM: () => setF({ dur: Math.max(5, d.dur - 5) }), onP: () => setF({ dur: Math.min(480, d.dur + 5) }) });
  if (!ex && rub !== "trans" && rub !== "noche" && rub !== "edu" && rub !== "ninos" && rub !== "dep" && rub !== "fe") out.push({ type: "chips", k: E2("TIEMPO ENTRE CITAS", "TIME BETWEEN BOOKINGS"), help: d.buf ? E2(`LA AGENDA DEJA ${d.buf} MIN LIBRES DESPUÉS DE CADA CITA`, `THE SCHEDULE KEEPS ${d.buf} MIN FREE AFTER EACH BOOKING`) : rub === "fiesta" ? E2("PARA MONTAR Y RECOGER · EL CLIENTE NO LO VE", "TO SET UP AND CLEAN UP · CLIENTS DO NOT SEE IT") : rub === "salud" ? E2("PARA PREPARAR EL CONSULTORIO · EL PACIENTE NO LO VE", "TO PREPARE THE ROOM · PATIENTS DO NOT SEE IT") : rub === "pro" ? E2("ENTRE UNA CONSULTA Y OTRA · EL CLIENTE NO LO VE", "BETWEEN CONSULTATIONS · CLIENTS DO NOT SEE IT") : E2("PARA LIMPIAR LA SILLA · EL CLIENTE NO LO VE", "TO CLEAN THE CHAIR · CLIENTS DO NOT SEE IT"),
    items: ([[0, E2("Nada", "None")], [5, "5 min"], [10, "10 min"], [15, "15 min"]] as [number, string][]).map(([n, l]) => ({ l, v: d.buf === n ? "selected" : "filter", onClick: () => setF({ buf: n }) })) });
  out.push({ type: "group", k: E2("PRECIO", "PRICE") });
  // Lo que se lee en la caja del precio: un porcentaje, dólares enteros (iglesia, curso, noche) o dólares con centavos (también lo que la iglesia vende en su tienda). Mal escrito = NaN: la caja lo dice y no se guarda.
  const esPct = rub === "pro" && !ex && d.k === "pct", leeP = esPct ? leerPorcentaje : !ex && !(rub === "fe" && (d.k === "pcaja" || d.k === "pieza")) && ["fe", "edu", "ninos", "dep", "noche"].includes(rub ?? "") ? leerDolares : leerDinero;
  const enD = (t: string | null | undefined) => numeroDe(t, leerDinero, 0) / 100, precioDe = (t: string) => (esPct ? numeroDe(t, leeP, 0) : numeroDe(t, leeP, 0) / 100), prV = precioDe(d.price) || 0;
  // La caja del precio, con el mismo lector que el guardado (k y help los pone cada forma de cobrar).
  const baseP = { k: "", val: d.price, ph: "0", onChange: (price: string) => setF({ price }) }, cajaP = esPct ? cajaCantidad(E2, { ...baseP, min: 0, max: 100, suf: "%" }) : cajaDinero(E2, { ...baseP, cero: true, enteros: leeP === leerDolares, max: rub === "fe" ? LIM_NUM.servicioFe.max : LIM_NUM.servicio.max });
  // Doctores y Profesionales (4h): cómo lo cobras y lo propio de cada forma (neg-salud-listing / neg-pro-listing).
  if (rub === "fiesta" && !ex) {
    // Fiestas (neg-fiesta-listing.js k): paquete con horas e incluye, por hora con mínimo, por unidad, fijo, visita gratis, se cotiza.
    const KF: Record<string, [string, string]> = { pack: [E2("Paquete", "Package"), E2("SALE «PAQUETE · 6 HORAS · HASTA 250 INVITADOS»", "SHOWS “PACKAGE · 6 HOURS · UP TO 250 GUESTS”")], hora: [E2("Por hora", "Hourly"), E2("SALE «$200/HORA · MÍNIMO 1 H»", "SHOWS “$200/HOUR · 1 H MINIMUM”")],
      unid: [E2("Por unidad", "Per unit"), E2("SALE «$14 POR JUEGO» Y CUÁNTOS NECESITAS SEGÚN TUS INVITADOS", "SHOWS “$14 PER SET” AND HOW MANY YOU NEED FOR YOUR GUESTS")], fijo: [E2("Precio fijo", "Fixed price"), ""],
      visita: [E2("Visita gratis", "Free visit"), E2("SALE «GRATIS · VISITA · 30 MIN»", "SHOWS “FREE · VISIT · 30 MIN”")], cotiza: [E2("Se cotiza", "Quoted"), E2("SALE «DESDE $X · TOTAL POR ESCRITO»", "SHOWS “FROM $X · TOTAL IN WRITING”")] };
    out.push({ type: "chips", k: E2("CÓMO LO COBRAS", "HOW YOU CHARGE"), help: KF[d.k]?.[1] || undefined, items: Object.entries(KF).map(([k, l]) => ({ l: l[0], v: d.k === k ? "selected" : "filter", onClick: () => setF({ k }) })) });
    if (d.k === "pack") out.push({ type: "step", t: E2("Horas del paquete", "Package hours"), s: d.fh ? Number.isInteger(d.fh) ? (d.fh === 1 ? E2("1 hora", "1 hour") : E2(`${d.fh} horas`, `${d.fh} hours`)) : horasL(d.fh) : E2("Sin horas (todo el evento)", "No hours (whole event)"), v: d.fh ? horasL(d.fh) : "—", onM: () => setF({ fh: Math.max(0, d.fh - 1) }), onP: () => setF({ fh: Math.min(24, d.fh + 1) }) });
    if (d.k === "hora") out.push({ type: "step", t: E2("Mínimo de horas", "Minimum hours"), s: E2("Lo menos que se puede pedir.", "The least that can be booked."), v: `${d.fmin} h`, onM: () => setF({ fmin: Math.max(1, d.fmin - 1) }), onP: () => setF({ fmin: Math.min(12, d.fmin + 1) }) });
    if (d.k === "unid") out.push(
      { type: "field", k: E2("LA UNIDAD", "THE UNIT"), val: d.fu, max: 20, ph: E2("Ej. juego, mantel, porción, mesero", "e.g. set, linen, slice, server"), onChange: (v) => setF({ fu: v.slice(0, 20) }) },
      cajaCantidad(E2, { k: E2("INVITADOS POR UNIDAD · OPCIONAL", "GUESTS PER UNIT · OPTIONAL"), val: d.fper, decimales: 0, ph: "8", help: E2("Con esto la página dice cuántas necesitas: 120 invitados = 15 juegos.", "With this the page says how many you need: 120 guests = 15 sets."), onChange: (v) => setF({ fper: v }) }),
      { type: "step", t: E2("Mínimo de unidades", "Minimum units"), s: E2("1 = sin mínimo.", "1 = no minimum."), v: String(d.fmin), onM: () => setF({ fmin: Math.max(1, d.fmin - 1) }), onP: () => setF({ fmin: Math.min(1000, d.fmin + (d.fmin >= 10 ? 5 : 1)) }) });
    if (d.k === "pack" || d.k === "fijo" || d.k === "cotiza") out.push(cajaCantidad(E2, { k: E2("INVITADOS · OPCIONAL", "GUESTS · OPTIONAL"), val: d.fcap, decimales: 0, ph: "250", help: E2("Sale «HASTA 250 INVITADOS».", "Shows “UP TO 250 GUESTS”."), onChange: (v) => setF({ fcap: v }) }));
    // S-59 · Los días en que se vende: el calendario del cliente ofrece solo esos y el servidor no acepta otro.
    if (d.k !== "visita") out.push({ type: "chips", k: E2("DÍAS EN QUE SE VENDE", "DAYS IT IS SOLD"), help: d.fdias.length ? E2(`SE PIDE SOLO PARA ${diasVenta(d.fdias, true, true).toUpperCase()}`, `CAN ONLY BE REQUESTED ON ${diasVenta(d.fdias, false, true).toUpperCase()}`)
      : NOMBRA_DIA.test(d.name) ? E2("EL NOMBRE DICE UN DÍA Y SE PUEDE PEDIR CUALQUIERA: MÁRCALOS AQUÍ", "THE NAME SAYS A DAY AND ANY CAN BE REQUESTED: MARK THEM HERE") : E2("SIN MARCAR, TODOS LOS DÍAS", "NONE MARKED MEANS EVERY DAY"),
      items: [1, 2, 3, 4, 5, 6, 0].map((n) => ({ l: E2(diasVenta([n], true), diasVenta([n], false)).replace(/^./, (z) => z.toUpperCase()), v: d.fdias.includes(n) ? "selected" : "filter", onClick: () => setF({ fdias: d.fdias.includes(n) ? d.fdias.filter((z) => z !== n) : [...d.fdias, n] }) })) });
    if (d.k !== "visita") out.push({ type: "chips", items: [[false, E2("Sin montaje", "No setup")], [true, E2("Montaje incluido", "Setup included")]].map(([v, l]) => ({ l: l as string, v: d.fmont === v ? "selected" : "filter", onClick: () => setF({ fmont: v as boolean }) })) });
    if (d.k === "pack" || d.k === "cotiza" || d.k === "fijo") out.push({ type: "field", k: E2("LO QUE INCLUYE · UNO POR LÍNEA · OPCIONAL", "WHAT IS INCLUDED · ONE PER LINE · OPTIONAL"), val: d.finc, area: true, rows: 3, max: 360, ph: E2("Mesas, sillas y manteles\nPista y sonido básico", "Tables, chairs and linens\nDance floor and basic sound"),
      help: E2("Lo que no está escrito, no está incluido.", "What is not written is not included."), onChange: (v) => setF({ finc: v.slice(0, 360) }) });
  }
  if (rub === "trans" && !ex) {
    // Transporte (neg-trans-listing.js k): por asiento con salidas fijas, vehículo completo, caja o envío, precio cerrado con fotos.
    const KT: Record<string, [string, string]> = { asiento: [E2("Por asiento", "Per seat"), E2("SALE «$45 POR PERSONA · SALIDAS 5 AM · 1 PM · 7 PM»", "SHOWS “$45 PER PERSON · DEPARTS 5 AM · 1 PM · 7 PM”")],
      priv: [E2("Vehículo completo", "Whole vehicle"), E2("SALE «$220 · HASTA 4 PERSONAS»", "SHOWS “$220 · UP TO 4 PEOPLE”")], caja: [E2("Caja o envío", "Box or delivery"), E2("SALE «$85 POR CAJA»", "SHOWS “$85 PER BOX”")],
      cotiza: [E2("Precio cerrado con fotos", "Fixed price from photos"), E2("SALE «DESDE $X · CERRADO CON FOTOS»", "SHOWS “FROM $X · FIXED FROM PHOTOS”")],
      // TR-2 · Estas se enseñan y se piden llamando. Solo las de las subcategorías del negocio (y la que ya tiene el servicio).
      fijo: [E2("Precio fijo", "Fixed price"), E2("SALE «$20» · SE PIDE LLAMANDO", "SHOWS “$20” · REQUESTED BY PHONE")], unid: [E2("Por unidad", "Per unit"), E2("SALE «$5 POR PARADA» · SE PIDE LLAMANDO", "SHOWS “$5 PER STOP” · REQUESTED BY PHONE")],
      semana: [E2("Por semana", "Per week"), E2("SALE «$60 POR SEMANA» · SE PIDE LLAMANDO", "SHOWS “$60 PER WEEK” · REQUESTED BY PHONE")], mes: [E2("Por mes", "Per month"), E2("SALE «$200 POR MES» · SE PIDE LLAMANDO", "SHOWS “$200 PER MONTH” · REQUESTED BY PHONE")],
      visita: [E2("Visita", "Visit"), E2("SALE «$40 LA VISITA» · SE PIDE LLAMANDO", "SHOWS “$40 THE VISIT” · REQUESTED BY PHONE")], grua: [E2("Grúa", "Tow"), E2("SALE «$90» · SE PIDE LLAMANDO", "SHOWS “$90” · REQUESTED BY PHONE")] };
    const formaT = (k: string) => k === d.k || k === "asiento" || k === "priv" || k === "caja" || k === "cotiza" || !!X.viaje?.formas.includes(k);
    out.push({ type: "chips", k: E2("CÓMO LO VENDES", "HOW YOU SELL IT"), help: KT[d.k]?.[1] || undefined, items: Object.entries(KT).filter(([k]) => formaT(k)).map(([k, l]) => ({ l: l[0], v: d.k === k ? "selected" : "filter", onClick: () => setF({ k }) })) });
    if (d.k === "asiento") {
      const hL = (h: number) => `${h % 12 || 12} ${h < 12 ? "AM" : "PM"}`;
      out.push({ type: "chips", k: E2("SALIDAS DE CADA DÍA · TOCA LAS HORAS", "DAILY DEPARTURES · TAP THE TIMES"), help: d.tsal.length ? d.tsal.map(hL).join(" · ") : E2("MARCA AL MENOS UNA", "PICK AT LEAST ONE"),
        items: Array.from({ length: 20 }, (_, i) => i + 4).map((h) => ({ l: hL(h), v: d.tsal.includes(h) ? "selected" : "filter", onClick: () => setF({ tsal: d.tsal.includes(h) ? d.tsal.filter((z) => z !== h) : [...d.tsal, h].sort((a, b) => a - b) }) })) });
      out.push({ type: "step", t: E2("Asientos", "Seats"), s: E2("Los que vendes en cada salida.", "Seats you sell on each departure."), v: String(d.tpax), onM: () => setF({ tpax: Math.max(1, d.tpax - 1) }), onP: () => setF({ tpax: Math.min(56, d.tpax + 1) }) });
      out.push({ type: "step", t: E2("Dura el viaje", "Trip length"), s: E2("Lo que dice la página.", "What your page says."), v: `${Math.floor(d.tdmin / 60)} h ${d.tdmin % 60 ? `${d.tdmin % 60} min` : ""}`.trim(), onM: () => setF({ tdmin: Math.max(15, d.tdmin - 15) }), onP: () => setF({ tdmin: Math.min(1440, d.tdmin + 15) }) });
      if (!gratis) out.push(cajaDinero(E2, { k: E2("PRECIO DE NIÑO · OPCIONAL", "CHILD PRICE · OPTIONAL"), val: d.tchild, cero: true, ph: "30", onChange: (v) => setF({ tchild: v }) }));
    }
    if (d.k === "priv") {
      out.push({ type: "step", t: E2("Hasta cuántas personas", "Up to how many people"), s: E2("Caben en el vehículo.", "Fit in the vehicle."), v: String(d.tpax), onM: () => setF({ tpax: Math.max(1, d.tpax - 1) }), onP: () => setF({ tpax: Math.min(56, d.tpax + 1) }) });
      out.push({ type: "chips", k: E2("ESPERA INCLUIDA", "WAIT INCLUDED"), items: [0, 30, 60, 120].map((w) => ({ l: w ? (w < 60 ? `${w} min` : `${w / 60} h`) : E2("Sin espera", "No wait"), v: d.twait === w ? "selected" : "filter", onClick: () => setF({ twait: w }) })) });
    }
    if (d.k === "unid") out.push({ type: "field", k: E2("LA UNIDAD", "THE UNIT"), val: d.fu, max: 20, ph: E2("Ej. parada", "e.g. stop"), onChange: (v) => setF({ fu: v.slice(0, 20) }) });
    if (d.k === "asiento" || d.k === "priv") out.push({ type: "field", k: E2("SALE DE · OPCIONAL", "DEPARTS FROM · OPTIONAL"), val: d.tfrom, max: 40, ph: E2("Ej. 15 N Wyoming St o tu casa", "e.g. 15 N Wyoming St or your home"), onChange: (v) => setF({ tfrom: v.slice(0, 40) }) });
    if (d.k !== "cotiza") out.push({ type: "field", k: d.k === "asiento" ? E2("VA A", "GOES TO") : E2("DESTINO · OPCIONAL", "DESTINATION · OPTIONAL"), val: d.tto, max: 40, ph: E2("Ej. Washington Heights, NY", "e.g. Washington Heights, NY"), onChange: (v) => setF({ tto: v.slice(0, 40) }) });
    // S-37 · A dónde va decide el permiso que pide: en su estado, a otro (se busca por nombre) o a otro país (cajas).
    const casa = X.viaje?.st ?? "", nmE = (k: string) => (c.es ? estadoNombre(k).es : estadoNombre(k).en), otro = !!d.tst && d.tst !== casa && d.tst !== "XX", busca = String(ui.trSt ?? "").trim().toLowerCase();
    const abre = otro || ui.trOtro === true;
    out.push({ type: "chips", k: E2("¿A QUÉ ESTADO VA?", "WHICH STATE DOES IT GO TO?"), help: d.tst ? undefined : E2("DE AQUÍ SALE EL PERMISO QUE NECESITAS", "THIS DECIDES THE PERMIT YOU NEED"), items: [
      { l: E2(`Dentro de ${nmE(casa)}`, `Within ${nmE(casa)}`), v: d.tst === casa ? "selected" : "filter", onClick: () => { c.setUi({ trOtro: false }); setF({ tst: casa }); } },
      { l: otro ? nmE(d.tst) : E2("A otro estado", "To another state"), v: abre && d.tst !== casa && d.tst !== "XX" ? "selected" : "filter", onClick: () => { c.setUi({ trOtro: true, trSt: "" }); setF({ tst: "" }); } },
      ...(d.k === "caja" || d.k === "unid" || d.k === "fijo" ? [{ l: E2("A otro país", "To another country"), v: d.tst === "XX" ? "selected" : "filter", onClick: () => { c.setUi({ trOtro: false }); setF({ tst: "XX" }); } }] : [])] });
    if (ui.trOtro === true && !otro) {
      out.push({ type: "field", k: E2("ESTADO", "STATE"), val: String(ui.trSt ?? ""), max: 20, ph: E2("Ej. Nueva York", "e.g. New York"), onChange: (v) => c.setUi({ trSt: v.slice(0, 20) }) });
      const L = busca ? Object.keys(ESTADOS).filter((k) => k !== casa && (k.toLowerCase() === busca || ESTADOS[k]!.es.toLowerCase().includes(busca) || ESTADOS[k]!.en.toLowerCase().includes(busca))).slice(0, 6) : [];
      if (L.length) out.push({ type: "chips", items: L.map((k) => ({ l: nmE(k), v: "filter", onClick: () => { c.setUi({ trOtro: false, trSt: "" }); setF({ tst: k }); } })) });
    }
    if ((X.viaje?.subs.length ?? 0) > 1 && !s0?.sub) out.push({ type: "chips", k: E2("¿CUÁL DE TUS SERVICIOS ES?", "WHICH OF YOUR SERVICES IS IT?"), help: E2("SIN MARCAR, PIDE LOS PERMISOS DE TODOS. DESPUÉS DE GUARDAR NO CAMBIA", "UNMARKED, IT NEEDS THE PERMITS OF ALL. IT CAN’T CHANGE AFTER SAVING"),
      items: X.viaje!.subs.map((z) => ({ l: c.es ? z.name.es : z.name.en || z.name.es, v: d.tsub === z.id ? "selected" : "filter", onClick: () => setF({ tsub: d.tsub === z.id ? "" : z.id }) })) });
    if (s0?.permiso === "no") out.push({ type: "note", tone: "warn", icon: "shield", t: E2("Le falta el permiso que pide su ruta: en tu página dice que se reserva llamando. Súbelo en Tus licencias.", "It is missing the permit its route needs: your page says it is booked by phone. Add it in Your licenses.") });
    else if (s0?.permiso === "review") out.push({ type: "note", tone: "info", icon: "shield", t: E2("Tu permiso está en revisión: por ahora se reserva llamando.", "Your permit is under review: for now it is booked by phone.") });
    out.push({ type: "field", k: E2("LO QUE INCLUYE EL PRECIO · UNO POR LÍNEA", "WHAT THE PRICE INCLUDES · ONE PER LINE"), val: d.finc, area: true, rows: 3, max: 360, ph: E2("Peajes\n2 maletas", "Tolls\n2 bags"),
      help: E2("El precio del viaje es cerrado antes de salir: lo que no está aquí, no se cobra después.", "The trip price is fixed before leaving: nothing outside this list is charged later."), onChange: (v) => setF({ finc: v.slice(0, 360) }) });
  }
  if (rub === "noche" && !ex) {
    // Noche (neg-noche-listing.js k): entrada, lista, mesa, VIP, noche especial, por fecha. La app no vende tragos ni botellas.
    const KN: Record<string, [string, string]> = { cover: [E2("Entrada", "Entry"), E2("SIGUE A TU COVER DE «ESTA NOCHE» · SE PAGA EN LA PUERTA, NUNCA EN LA APP", "FOLLOWS YOUR “TONIGHT” COVER · PAID AT THE DOOR, NEVER IN THE APP")],
      lista: [E2("Lista", "Guest list"), E2("ANOTARSE ES GRATIS · ENTRA CON EL PRECIO DE LA LISTA HASTA ESA HORA", "SIGNING UP IS FREE · LIST PRICE UNTIL THAT TIME")], mesa: [E2("Mesa", "Table"), E2("CON PERSONAS, MÍNIMO DE CONSUMO Y DEPÓSITO", "WITH PEOPLE, MINIMUM SPEND AND DEPOSIT")],
      vip: [E2("VIP", "VIP"), E2("MESA CON LO QUE INCLUYE · LA BOTELLA SE PAGA EN EL LOCAL", "TABLE WITH WHAT IT INCLUDES · THE BOTTLE IS PAID AT THE VENUE")], evento: [E2("Noche especial", "Special night"), E2("CON BOLETO · SE VENDE EN EVENTOS", "WITH TICKET · SOLD IN EVENTS")],
      fecha: [E2("Por fecha", "By date"), E2("DJ, PROMOTOR O SALÓN · TE PIDEN LA FECHA POR MENSAJE", "DJ, PROMOTER OR HALL · THEY ASK FOR THE DATE BY MESSAGE")] };
    out.push({ type: "chips", k: E2("QUÉ ES", "WHAT IT IS"), help: KN[d.k]?.[1] || undefined, items: Object.entries(KN).map(([k, l]) => ({ l: l[0], v: d.k === k ? "selected" : "filter", onClick: () => setF({ k }) })) });
    if (d.k === "cover") out.push({ type: "note", tone: "info", icon: "info", t: E2("El precio es tu cover de «Esta noche»: cuando lo cambies allí, cambia aquí solo. El cover publicado es el de la puerta.", "The price is your “Tonight” cover: change it there and it changes here. The posted cover is the door price.") });
    if (d.k === "lista") out.push({ type: "chips", k: E2("LA LISTA VALE HASTA", "THE LIST IS VALID UNTIL"), items: [540, 600, 660, 720, 780].map((m) => ({ l: hNoche(m), v: d.nuntil === m ? "selected" : "filter", onClick: () => setF({ nuntil: m }) })) });
    if (d.k === "mesa" || d.k === "vip") {
      if (d.k === "mesa" && !gratis) out.push({ type: "chips", items: [[false, E2("Por noche", "Per night")], [true, E2("Por hora (billar)", "Hourly (pool)")]].map(([v, l]) => ({ l: l as string, v: d.nhr === v ? "selected" : "filter", onClick: () => setF({ nhr: v as boolean }) })) });
      out.push({ type: "step", t: E2("Personas", "People"), s: E2("Hasta cuántas caben en la mesa.", "How many fit at the table."), v: String(d.npax), onM: () => setF({ npax: Math.max(1, d.npax - 1) }), onP: () => setF({ npax: Math.min(50, d.npax + 1) }) });
      out.push({ type: "step", t: E2("Cuántas mesas así tienes", "How many of these tables"), s: E2("Con esto la app no promete una mesa que no hay.", "So the app never promises a table you do not have."), v: String(d.ntables), onM: () => setF({ ntables: Math.max(1, d.ntables - 1) }), onP: () => setF({ ntables: Math.min(50, d.ntables + 1) }) });
      if (!gratis) out.push({ type: "chips", k: E2("EL COVER DE ESA NOCHE", "THAT NIGHT'S COVER"), items: [[false, E2("Va aparte", "Is separate")], [true, E2("Va incluido", "Is included")], [null, E2("No lo digo", "Not stated")]].map(([v, l]) => ({ l: l as string, v: d.ncov === v ? "selected" : "filter", onClick: () => setF({ ncov: v as boolean | null }) })) });
      if (!gratis) out.push(cajaDinero(E2, { k: E2("DEPÓSITO · OPCIONAL", "DEPOSIT · OPTIONAL"), val: d.ndep, cero: true, enteros: true, ph: "0", help: E2("Se descuenta de su cuenta en el local. Sin depósito, no se pide tarjeta.", "It comes off their bill at the venue. With no deposit, no card is asked."), onChange: (v) => setF({ ndep: v }) }), ...esperaCobro(c, centavosDe(d.ndep, 0), true));
    }
    if (d.k === "vip" || d.k === "mesa" || d.k === "fecha") out.push({ type: "field", k: E2("LO QUE INCLUYE · UNO POR LÍNEA · OPCIONAL", "WHAT IS INCLUDED · ONE PER LINE · OPTIONAL"), val: d.finc, area: true, rows: 3, max: 360, ph: E2("Mesero propio\nMezcladores", "Own server\nMixers"),
      help: E2("Lo que no está escrito, no está incluido.", "What is not written is not included."), onChange: (v) => setF({ finc: v.slice(0, 360) }) });
    if (d.k === "fecha") out.push({ type: "step", t: E2("Personas · opcional", "People · optional"), s: E2("Para cuántos es (salón).", "How many it is for (hall)."), v: d.npax ? String(d.npax) : "—", onM: () => setF({ npax: Math.max(0, d.npax - 10) }), onP: () => setF({ npax: Math.min(2000, d.npax + 10) }) });
    if (d.k === "evento") {
      // 6b · La noche especial lleva a su evento de To'Latino: sale en tu página solo si el evento está publicado (y abre su ficha).
      const L = c.svc?.eventos ?? [], sel = L.find((x) => x.id === d.nev);
      out.push(L.length ? { type: "chips", k: E2("EL EVENTO AL QUE LLEVA", "THE EVENT IT LINKS TO"), help: E2("Elige uno de tus eventos. En tu página abre la ficha del evento.", "Pick one of your events. On your page it opens the event page."),
        items: L.map((x) => ({ l: `${c.es ? x.t.es : x.t.en || x.t.es} · ${x.dia.slice(5).replace("-", "/")}`, v: d.nev === x.id ? "selected" : "filter", onClick: () => setF({ nev: d.nev === x.id ? "" : x.id }) })) }
        : { type: "note", tone: "info", icon: "calendar", t: E2("Todavía no tienes eventos. Créalo en Eventos y aquí lo eliges.", "You have no events yet. Create it in Events and pick it here."), cta: E2("Ir a Eventos", "Go to Events"), onCta: () => c.go("evt") });
      out.push({ type: "note", tone: sel?.vivo ? "info" : "warn", icon: "calendar", t: !d.nev ? E2("Sin evento elegido no sale en tu página.", "Without an event it does not show on your page.")
        : sel?.vivo ? E2("Sale en tu página y abre la ficha del evento.", "It shows on your page and opens the event page.") : E2("Sale en tu página cuando el evento esté publicado.", "It shows on your page once the event is live.") });
    }
    if (d.k !== "fecha" && d.k !== "cover") out.push({ type: "chips", k: E2("NOCHES EN QUE VALE", "NIGHTS IT IS VALID"), help: d.ndows.length ? undefined : E2("TODAS LAS QUE ABRES", "EVERY NIGHT YOU OPEN"),
      items: (c.es ? ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"] : ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]).map((l, i) => ({ l, v: d.ndows.includes(i) ? "selected" : "filter", onClick: () => setF({ ndows: d.ndows.includes(i) ? d.ndows.filter((z) => z !== i) : [...d.ndows, i].sort((p, q) => p - q) }) })) });
  }
  if ((rub === "edu" || rub === "ninos" || rub === "dep") && !ex) {
    const nik = rub !== "edu"; // Niños y Deporte: sin plan de pagos ni certificado
    // Educación (neg-edu-listing.js k): curso completo (grupo con fecha, semanas, horas, matrícula, certificado) · por mes · por clase · por hora.
    const KE: Record<string, [string, string]> = rub === "dep" ? { mes: [E2("Membresía al mes", "Monthly membership"), E2("SE PAGA EL MES EN EL LUGAR · TO'LATINO NO COBRA LA MEMBRESÍA", "THE MONTH IS PAID AT THE PLACE · TO'LATINO DOES NOT CHARGE THE MEMBERSHIP")],
      clase: [E2("Pase o clase suelta", "Day pass or drop-in"), E2("SE PAGA EL DÍA QUE VAS", "PAID THE DAY YOU GO")], curso: [E2("Temporada de liga", "League season"), E2("CON FECHA DE INICIO · EL DEPÓSITO APARTA EL LUGAR", "WITH START DATE · THE DEPOSIT HOLDS THE SPOT")],
      hora: [E2("Por hora", "Per hour"), E2("CANCHA O ENTRENADOR · SE PAGA EN EL LUGAR", "FIELD OR TRAINER · PAID AT THE PLACE")] } : nik ? { semana: [E2("Por semana", "Per week"), E2("GUARDERÍA, AFTER SCHOOL O CAMPAMENTO · SE PAGA LA SEMANA EN EL LUGAR", "DAYCARE, AFTER SCHOOL OR CAMP · THE WEEK IS PAID AT THE PLACE")],
      mes: [E2("Por mes", "Per month"), E2("CLASES CADA SEMANA · SE PAGA EL MES EN EL LUGAR", "WEEKLY CLASSES · THE MONTH IS PAID AT THE PLACE")], clase: [E2("Por clase o cita", "Per class or visit"), E2("SE PAGA EN EL LUGAR · $0 = GRATIS SI CALIFICAS", "PAID AT THE PLACE · $0 = FREE IF YOU QUALIFY")],
      curso: [E2("Temporada o sesión", "Season or session"), E2("CON FECHA DE INICIO Y SEMANAS · LA INSCRIPCIÓN APARTA EL CUPO", "WITH START DATE AND WEEKS · THE SIGNUP FEE HOLDS THE SPOT")] } : { curso: [E2("Curso completo", "Full course"), E2("CON FECHA DE INICIO, SEMANAS Y HORAS · LA MATRÍCULA APARTA EL CUPO", "WITH START DATE, WEEKS AND HOURS · THE REGISTRATION HOLDS THE SEAT")],
      mes: [E2("Por mes", "Per month"), E2("CLASES CADA SEMANA · SE PAGA EL MES EN LA ESCUELA", "WEEKLY CLASSES · THE MONTH IS PAID AT THE SCHOOL")], clase: [E2("Por clase", "Per class"), E2("CLASE SUELTA · SE PAGA EN LA CLASE", "DROP-IN CLASS · PAID AT CLASS")],
      hora: [E2("Por hora", "Per hour"), E2("TUTORÍA · SE PAGA EN LA SESIÓN", "TUTORING · PAID AT THE SESSION")] };
    out.push({ type: "chips", k: E2("CÓMO LO COBRAS", "HOW YOU CHARGE"), help: KE[d.k]?.[1], items: Object.entries(KE).map(([k, l]) => ({ l: l[0], v: d.k === k ? "selected" : "filter", onClick: () => setF({ k }) })) });
    if (d.k === "curso") {
      out.push({ type: "step", t: E2("Semanas", "Weeks"), s: E2("Cuánto dura el curso.", "How long the course lasts."), v: String(d.esem), onM: () => setF({ esem: Math.max(1, d.esem - 1) }), onP: () => setF({ esem: Math.min(104, d.esem + 1) }) });
      out.push(cajaCantidad(E2, { k: nik ? E2("HORAS EN TOTAL · OPCIONAL", "TOTAL HOURS · OPTIONAL") : E2("HORAS EN TOTAL", "TOTAL HOURS"), val: d.ehrs, decimales: 0, ph: "72", help: E2(`Sale «${d.esem} semanas · ${d.ehrs || "—"} h».`, `Shows “${d.esem} weeks · ${d.ehrs || "—"} h”.`), onChange: (v) => setF({ ehrs: v }) }));
      if (rub === "dep") out.push({ type: "chips", k: E2("LA CUOTA ES", "THE FEE IS"), items: [[true, E2("Por equipo", "Per team")], [false, E2("Por jugador", "Per player")]].map(([v, l]) => ({ l: l as string, v: d.eteam === v ? "selected" : "filter", onClick: () => setF({ eteam: v as boolean }) })) });
      if (!gratis) out.push(cajaDinero(E2, { k: rub === "dep" ? E2("DEPÓSITO · APARTA EL LUGAR · OPCIONAL", "DEPOSIT · HOLDS THE SPOT · OPTIONAL") : nik ? E2("INSCRIPCIÓN · APARTA EL CUPO · OPCIONAL", "SIGNUP FEE · HOLDS THE SPOT · OPTIONAL") : E2("MATRÍCULA · APARTA EL CUPO · OPCIONAL", "REGISTRATION · HOLDS THE SEAT · OPTIONAL"), val: d.edep, cero: true, enteros: true, ph: "0", help: E2("Se retiene al inscribirse y se cobra cuando confirmas; se descuenta del total. Si el grupo no abre, se devuelve completa.", "Held at signup and charged when you confirm; it comes off the total. If the group does not open, it is refunded in full."), onChange: (v) => setF({ edep: v }) }), ...esperaCobro(c, centavosDe(d.edep, 0), true));
      if (!nik && !gratis) out.push({ type: "chips", k: E2("PLAN DE PAGOS · SIN INTERESES", "PAYMENT PLAN · INTEREST FREE"), items: [0, 3, 6, 12].map((n) => ({ l: n ? `${n} ${E2("pagos", "payments")}` : E2("Sin plan", "None"), v: d.eplan === n ? "selected" : "filter", onClick: () => setF({ eplan: n }) })) });
      if (!nik) out.push({ type: "field", k: E2("CERTIFICADO QUE TE LLEVAS · OPCIONAL", "CERTIFICATE YOU EARN · OPTIONAL"), val: d.ecert, max: 80, ph: E2("Ej. Certificado HHA de Pennsylvania", "e.g. Pennsylvania HHA certificate"), onChange: (v) => setF({ ecert: v.slice(0, 80) }) });
      if (d.ecert.trim() && !nik) {
        out.push({ type: "chips", k: E2("¿QUIÉN LO DA?", "WHO ISSUES IT?"), items: [[true, E2("El estado o una junta (oficial)", "The state or a board (official)")], [false, E2("La escuela (constancia)", "The school (certificate of completion)")]].map(([v, l]) => ({ l: l as string, v: d.eof === v ? "selected" : "filter", onClick: () => setF({ eof: v as boolean }) })) });
        out.push({ type: "field", k: E2("NOMBRE DE QUIEN LO DA · OPCIONAL", "ISSUER NAME · OPTIONAL"), val: d.ecertBy, max: 60, ph: d.eof ? E2("Ej. Departamento de Salud de PA", "e.g. PA Department of Health") : E2("Ej. La escuela", "e.g. The school"), onChange: (v) => setF({ ecertBy: v.slice(0, 60) }) });
      }
    } else if (!gratis) out.push({ type: "rows", items: [{ icon: "star", t: E2("Primera clase gratis", "First class free"), s: d.eg1 ? E2("Sin tarjeta y sin compromiso: paga el mes solo si se queda.", "No card and no commitment: they pay the month only if they stay.") : E2("Apagado", "Off"), tgOn: d.eg1, compact: true, onTg: () => setF({ eg1: !d.eg1 }) }] });
    out.push({ type: "rows", items: [{ icon: "check", t: E2("Pide el nivel al inscribirse", "Ask for the level at signup"), s: E2("Desde cero · algo · intermedio.", "Beginner · some · intermediate."), tgOn: d.elvl, compact: true, onTg: () => setF({ elvl: !d.elvl }) }] });
    out.push({ type: "field", k: E2("LO QUE INCLUYE · UNO POR LÍNEA · OPCIONAL", "WHAT IS INCLUDED · ONE PER LINE · OPTIONAL"), val: d.finc, area: true, rows: 3, max: 360, ph: E2("Libro\nExamen de práctica", "Book\nPractice test"), onChange: (v) => setF({ finc: v.slice(0, 360) }) });
    out.push({ type: "field", k: E2("LO QUE VA APARTE · UNO POR LÍNEA · OPCIONAL", "WHAT IS EXTRA · ONE PER LINE · OPTIONAL"), val: d.eno, area: true, rows: 2, max: 360, ph: E2("El examen oficial ($36) se paga aparte.", "The official exam ($36) is paid separately."),
      help: E2("El precio es el total: lo que no esté aquí ni en «incluye», no se cobra.", "The price is the total: anything not here or under “included” is not charged."), onChange: (v) => setF({ eno: v.slice(0, 360) }) });
  }
  if ((rub === "salud" || rub === "pro") && !ex) {
    const KL: Record<string, [string, string]> = rub === "salud"
      ? { cons: [E2("Consulta", "Visit"), E2("PRECIO SIN SEGURO · CON SEGURO, LO QUE CUBRA", "PRICE WITHOUT INSURANCE · WITH IT, WHAT IT COVERS")], tele: [E2("Por video", "By video"), E2("CONSULTA POR VIDEO · EL ENLACE SE ACUERDA POR MENSAJES", "VIDEO VISIT · YOU AGREE ON THE LINK IN MESSAGES")], walk: [E2("Sin cita", "Walk-in"), E2("LLEGA Y ESPERA TURNO", "COMES IN AND WAITS")], free: [E2("Gratis con tu seguro", "Free with your insurance"), E2("SIN COSTO CON EL SEGURO QUE ACEPTAS · SIN SEGURO, TU PRECIO O «PREGUNTA EL PRECIO»", "NO COST WITH INSURANCE YOU TAKE · WITHOUT IT, YOUR PRICE OR “ASK THE PRICE”")], proc: [E2("Precio fijo", "Fixed price"), E2("EL PRECIO COMPLETO, SIN SORPRESAS", "THE FULL PRICE, NO SURPRISES")], desde: [E2("Desde", "From"), E2("EL MÁS BAJO · EL TOTAL LO DICES EN LA CONSULTA", "THE LOWEST · YOU GIVE THE TOTAL AT THE VISIT")],
          cotiza: [E2("Se cotiza en la cita", "Quoted at the visit"), E2("PON DESDE CUÁNTO · SIN PRECIO SALE «PREGUNTA EL PRECIO»", "ADD A STARTING PRICE · WITHOUT ONE IT SHOWS “ASK THE PRICE”")], pack: [E2("Paquete de sesiones", "Session package"), E2("SE APARTA LA PRIMERA · SE PAGA EN TU LOCAL", "THE FIRST ONE IS BOOKED · PAID IN PERSON")] }
      : { cons: [E2("Consulta", "Consultation"), E2("GRATIS O CON PRECIO; PUEDE DESCONTARSE SI LO CONTRATA", "FREE OR PAID; CAN BE CREDITED IF HIRED")], fijo: [E2("Honorario fijo", "Flat fee"), E2("TU HONORARIO + LA TARIFA DEL GOBIERNO = EL TOTAL", "YOUR FEE + THE GOVERNMENT FEE = THE TOTAL")], hora: [E2("Por hora", "Hourly"), E2("CON LAS HORAS ESTIMADAS", "WITH THE ESTIMATED HOURS")], pct: [E2("Porcentaje", "Percentage"), E2("DE LO QUE GANE, DEL CHEQUE, DE LA FIANZA O POR CARGA. «SOLO SI GANAS» SALE SOLO CON UN ABOGADO", "OF THE AWARD, THE CHECK, THE BAIL OR PER LOAD. “ONLY IF YOU WIN” SHOWS ONLY FOR A LAWYER")], walk: [E2("Sin cita", "Walk-in"), E2("LLEGA Y LO ATIENDEN", "COMES IN AND IS SEEN")], cotiza: [E2("Se cotiza", "Quoted"), E2("EL TOTAL POR ESCRITO EN LA CONSULTA", "THE TOTAL IN WRITING AT THE CONSULTATION")] };
    out.push({ type: "chips", k: E2("CÓMO LO COBRAS", "HOW YOU CHARGE"), help: KL[d.k]?.[1], items: Object.entries(KL).map(([k, l]) => ({ l: l[0], v: d.k === k ? "selected" : "filter", onClick: () => setF({ k }) })) });
    if (rub === "salud" && d.k === "free") {
      const hs = c.svc?.sp?.rubro === "salud" ? c.svc.sp : null, mios = (hs?.cat ?? []).filter((x) => hs!.ins.includes(x.key));
      out.push(mios.length ? { type: "chips", k: E2("CON CUÁLES NO CUESTA", "WHICH ONES COST NOTHING"), help: E2("LO DICES TÚ · CON LOS DEMÁS SALE «PREGUNTA TU COPAGO»", "YOU SAY IT · OTHERS SHOW “ASK YOUR COPAY”"), items: mios.map((x) => ({ l: c.es ? x.name.es : x.name.en || x.name.es, v: d.seg.includes(x.key) ? "selected" : "filter", onClick: () => setF({ seg: d.seg.includes(x.key) ? d.seg.filter((z) => z !== x.key) : [...d.seg, x.key] }) })) }
        : { type: "note", tone: "info", icon: "info", t: E2("Primero marca los seguros que aceptas en tu herramienta.", "First pick the insurance you take in your tool.") });
    }
    if (rub === "salud" && d.k === "pack") out.push(cajaCantidad(E2, { k: E2("CUÁNTAS SESIONES · OPCIONAL", "HOW MANY SESSIONS · OPTIONAL"), val: d.ses, decimales: 0, max: 99, ph: "6", help: d.ses ? E2(`Sale «${d.ses} SESIONES».`, `Shows “${d.ses} SESSIONS”.`) : undefined, onChange: (v) => setF({ ses: v }) }));
    if (rub === "salud" && admiteEscala(d.k) && !gratis) out.push({ type: "chips", items: [[false, E2("Precio fijo para todos", "Same price for all")], [true, E2("Según tus ingresos", "Sliding scale")]].map(([v, l]) => ({ l: l as string, v: d.esc === v ? "selected" : "filter", onClick: () => setF({ esc: v as boolean }) })), help: d.esc ? E2("SALE «DESDE $X · SEGÚN TUS INGRESOS»", "SHOWS “FROM $X · SLIDING SCALE”") : undefined });
    if (rub === "pro") {
      if (d.k === "cons" && !gratis) out.push({ type: "chips", items: [[false, E2("No se descuenta", "Not credited")], [true, E2("Se descuenta si lo contrata", "Credited if hired")]].map(([v, l]) => ({ l: l as string, v: d.cred === v ? "selected" : "filter", onClick: () => setF({ cred: v as boolean }) })) });
      if (d.k === "fijo") {
        if (!gratis) out.push(cajaDinero(E2, { k: E2("TARIFA DEL GOBIERNO · APARTE · OPCIONAL", "GOVERNMENT FEE · SEPARATE · OPTIONAL"), val: d.gov, cero: true, enteros: true, ph: "0", help: (d.gov ? E2(`Tu página dice el total: $${prV + (enD(d.gov) || 0)}.`, `Your page shows the total: $${prV + (enD(d.gov) || 0)}.`) : E2("Lo que se paga al gobierno (USCIS, la corte…), sin tu ganancia.", "What is paid to the government (USCIS, the court…), with no profit for you.")), onChange: (v) => setF({ gov: v }) }));
        if (!gratis) out.push({ type: "chips", items: [[false, E2("Una vez", "One time")], [true, E2("Por mes", "Per month")]].map(([v, l]) => ({ l: l as string, v: d.mes === v ? "selected" : "filter", onClick: () => setF({ mes: v as boolean }) })) });
      }
      // PR-2a G · Lleva tarifa del gobierno y no sabe cuánto: la página lo dice igual. Si su sugerido la trae del catálogo, no se quita.
      if (d.k === "cotiza" || d.k === "hora" || (d.k === "fijo" && !Number(d.gov))) out.push({ type: "chips", k: E2("¿LLEVA TARIFA DEL GOBIERNO?", "IS THERE A GOVERNMENT FEE?"), help: s0?.gx ? E2("Este servicio siempre la lleva: tu página dice que va aparte. Si sabes cuánto es, ponlo.", "This service always has one: your page says it is separate. If you know the amount, add it.") : d.gx ? E2("Tu página dice que va aparte, y lo pones en el total por escrito.", "Your page says it is separate, and you put it in the written total.") : undefined,
        items: ([[false, E2("No lleva", "None")], [true, E2("Sí, va aparte", "Yes, separate")]] as const).filter(([v]) => v || !s0?.gx).map(([v, l]) => ({ l, v: (d.gx || !!s0?.gx) === v ? "selected" : "filter", onClick: () => setF({ gx: v }) })) });
      if (d.k === "hora") out.push({ type: "field", k: E2("HORAS ESTIMADAS · OPCIONAL", "ESTIMATED HOURS · OPTIONAL"), val: d.hrs, max: 7, ph: "8–15", help: E2("Sale «ESTIMADO 8–15 H».", "Shows “ESTIMATE 8–15 H”."), onChange: (v) => setF({ hrs: v.replace(/[^0-9–-]/g, "").slice(0, 7) }) });
      if (d.k === "cotiza") out.push({ type: "field", k: E2("POR CADA… · OPCIONAL", "PER… · OPTIONAL"), val: d.fu, max: 20, ph: E2("página", "page"), help: d.fu.trim().length >= 2 ? E2(`Sale «Desde $${prV} por ${d.fu.trim()}».`, `Shows “From $${prV} per ${d.fu.trim()}”.`) : E2("Si cobras por página, foto o prenda.", "If you charge per page, photo or garment."), onChange: (v) => setF({ fu: v.slice(0, 20) }) });
      if (d.k === "pct") out.push({ type: "chips", k: E2("¿DE QUÉ?", "OF WHAT?"), items: ([["caso", E2("De lo que gane", "Of the award")], ["cheque", E2("Del cheque", "Of the check")], ["fianza", E2("De la fianza", "Of the bail")], ["carga", E2("Por carga", "Per load")]] as const).map(([u, l]) => ({ l, v: d.unit === u ? "selected" : "filter", onClick: () => setF({ unit: u }) })) });
      out.push({ type: "chips", items: [[false, E2("En la oficina", "In the office")], [true, E2("También por video o teléfono", "Also by video or phone")]].map(([v, l]) => ({ l: l as string, v: d.rem === v ? "selected" : "filter", onClick: () => setF({ rem: v as boolean }) })) });
    }
  }
  if (rub === "fe" && !ex) {
    // Iglesias (neg-fe-listing.js fe; §4ia): gratis · donativo sugerido · precio total (solo funerarias) · curso con grupos (catecismo).
    // Ig-2 · precio de caja (solo tienda religiosa y botánica) y pieza suelta (solo funeraria); lo decide la subcategoría, también en una iglesia que además es tienda. El servidor lo revisa.
    const cajaF = d.k === "pcaja", piezaF = d.k === "pieza", sacroF = nombreSacro({ es: d.name, en: d.en }), soloTienda = X.fe?.kind === "tienda" && !X.fe.mixta;
    const KF0: [string, string, string][] = [["gratis", E2("Gratis", "Free"), E2("MISAS, CULTOS, GRUPOS, DESPENSA, ORACIÓN Y CONSEJERÍA · LLEGAN A LA HORA", "MASSES, SERVICES, GROUPS, PANTRY, PRAYER AND COUNSELING · THEY COME AT THE TIME")],
      ["don", E2("Donativo sugerido", "Suggested donation"), E2("SACRAMENTOS Y CELEBRACIONES · SI NO PUEDEN, NO SE COBRA", "SACRAMENTS AND CELEBRATIONS · IF THEY CANNOT, THERE IS NO CHARGE")],
      ...(X.fe?.kind === "fun" ? [["tot", E2("Precio total por escrito", "Written total price"), E2("EL TOTAL ANTES DE FIRMAR · LO QUE VA APARTE SE DICE", "THE TOTAL BEFORE SIGNING · ANYTHING EXTRA IS STATED")] as [string, string, string]] : []),
      ...(X.fe?.conPieza || piezaF ? [["pieza", E2("Pieza suelta", "Single item"), E2("URNA, COPIA DE UN CERTIFICADO, FLORES · SE PAGA ALLÁ", "URN, CERTIFICATE COPY, FLOWERS · PAID THERE")] as [string, string, string]] : []),
      ...(X.fe?.conCaja || cajaF ? [["pcaja", E2("Precio de caja", "Register price"), E2("LO QUE VENDES EN TU TIENDA · SE PAGA ALLÁ", "WHAT YOU SELL IN YOUR STORE · PAID THERE")] as [string, string, string]] : []),
      ["curso", E2("Curso con grupos", "Course with groups"), E2("CATECISMO O PREPARACIÓN · CON FECHA DE INICIO Y CUPO · SIN MATRÍCULA EN LA APP", "CATECHISM OR PREPARATION · WITH START DATE AND SPOTS · NO FEE IN THE APP")]], // Solo tienda: precio de caja o gratis; «Donativo sugerido» sale si lo que escribe es un sacramento o una ayuda.
      KF = soloTienda ? KF0.filter((x) => x[0] === "pcaja" || x[0] === "gratis" || x[0] === d.k || (x[0] === "don" && sacroF)).reverse() : KF0;
    out.push({ type: "chips", k: E2("CÓMO SE DA", "HOW IT IS OFFERED"), help: KF.find((x) => x[0] === d.k)?.[2], items: KF.map(([k, l]) => ({ l, v: d.k === k ? "selected" : "filter", onClick: () => setF({ k, price: k === "gratis" ? "" : d.price }) })) });
    if (d.k === "curso") out.push({ type: "step", t: E2("Semanas", "Weeks"), s: E2("Cuánto dura, por ejemplo 40 semanas.", "How long it lasts, for example 40 weeks."), v: String(d.esem), onM: () => setF({ esem: Math.max(1, d.esem - 1) }), onP: () => setF({ esem: Math.min(104, d.esem + 1) }) });
    if (!cajaF && !piezaF) out.push({ type: "field", k: E2("CUÁNDO Y CUÁNTO DURA · OPCIONAL", "WHEN AND HOW LONG · OPTIONAL"), val: d.fdur, max: 40, count: `${d.fdur.length}/40`, ph: E2("Ej. Con cita · 1 hora", "e.g. By appointment · 1 hour"), onChange: (v) => setF({ fdur: v.slice(0, 40) }) });
    if (!cajaF) out.push({ type: "field", k: E2("LO QUE INCLUYE · UNO POR LÍNEA · OPCIONAL", "WHAT IS INCLUDED · ONE PER LINE · OPTIONAL"), val: d.finc, area: true, rows: 3, max: 360, ph: E2("Velorio 4 horas\nTraslado", "4-hour wake\nTransport"), onChange: (v) => setF({ finc: v.slice(0, 360) }) });
    if (!cajaF && !piezaF) out.push({ type: "field", k: E2("LO QUE VA APARTE · UNO POR LÍNEA · OPCIONAL", "WHAT IS EXTRA · ONE PER LINE · OPTIONAL"), val: d.eno, area: true, rows: 2, max: 360, ph: E2("El terreno del cementerio va aparte.", "The cemetery plot is extra."), onChange: (v) => setF({ eno: v.slice(0, 360) }) });
    if (d.k === "curso" && s0?.k === "curso") out.push({ type: "acts", items: [{ l: E2("Abrir un grupo", "Open a group"), icon: "calendar", onClick: () => c.det(`grp:new:${s0.id}`) }, { l: E2("Ver los grupos", "See the groups"), v: "ghost", onClick: () => c.det(`grp:list:${s0.id}`) }] });
    out.push({ type: "note", tone: "ink", icon: "lock", t: cajaF || piezaF ? (c.es ? PAGO_ALLA.es : PAGO_ALLA.en) : d.k === "tot" ? (c.es ? LINEA_FUN.es : LINEA_FUN.en) : d.k === "don" || (d.k === "curso" && prV > 0) ? (c.es ? DONATIVO.es : DONATIVO.en) : (c.es ? LINEA_FE.es : LINEA_FE.en) });
  }
  if (chair && !ex && !gratis) {
    out.push({ type: "note", tone: "info", icon: "info", t: E2("Cada silla pone su precio. Déjalo vacío si esa silla no lo hace.", "Each chair sets its price. Leave it empty if that chair does not do it.") });
    for (const p of X.gente) out.push(cajaDinero(E2, { k: `${E2("SILLA", "CHAIR")} ${p.silla != null ? `${p.silla} ` : ""}· ${first(p.nombre).toUpperCase()}${p.kind === "owner" ? E2(" · TÚ", " · YOU") : ""}`, val: d.hacen[p.id] ?? "", cero: true, ...LIM_NUM.servicio, ph: E2("No lo hace", "Doesn’t do it"), onChange: (v) => setF({ hacen: { ...d.hacen, [p.id]: v || null } }) }));
    filaG();
  } else {
    if (gratis) { /* sin precio que poner */ }
    else if (rub === "fe" && !ex && (d.k === "pcaja" || d.k === "pieza")) out.push({ ...cajaP, k: d.k === "pcaja" ? E2("PRECIO DE CAJA", "REGISTER PRICE") : E2("PRECIO DE LA PIEZA", "ITEM PRICE"),
      help: d.k === "pcaja" ? E2("El mismo que en tu caja, con centavos si los lleva.", "The same as at your register, with cents if it has them.") : E2("Lo que cuesta esa pieza sola. Sale en tu lista de precios.", "What that item costs on its own. It shows on your price list.") });
    else if (rub === "fe" && !ex) { if (d.k !== "gratis") out.push({ ...cajaP, k: d.k === "tot" ? E2("PRECIO TOTAL POR ESCRITO", "WRITTEN TOTAL PRICE") : d.k === "curso" ? E2("DONATIVO SUGERIDO · 0 = GRATIS", "SUGGESTED DONATION · 0 = FREE") : E2("DONATIVO SUGERIDO", "SUGGESTED DONATION"),
      help: (d.k === "tot" ? E2("De $500 a $30,000. Lo que va aparte se dice.", "From $500 to $30,000. Anything extra is stated.") : E2("Si no pueden, no se cobra: tu página lo dice. Nada se cobra en la app.", "If they cannot, there is no charge: your page says so. Nothing is charged in the app.")) }); }
    else if ((rub === "edu" || rub === "ninos" || rub === "dep") && !ex) out.push({ ...cajaP, k: d.k === "curso" ? (rub !== "edu" ? E2("PRECIO DE LA TEMPORADA", "SEASON PRICE") : E2("PRECIO DEL CURSO COMPLETO", "FULL COURSE PRICE")) : d.k === "semana" ? E2("PRECIO POR SEMANA", "PRICE PER WEEK") : d.k === "mes" ? E2("PRECIO AL MES", "PRICE PER MONTH") : d.k === "clase" ? E2("PRECIO POR CLASE", "PRICE PER CLASS") : E2("PRECIO POR HORA", "PRICE PER HOUR"),
      help: (d.k === "curso" ? E2("El total: libros y examen incluidos o dichos aparte.", "The total: books and exam included or listed separately.") : undefined) });
    else if (rub === "noche" && !ex) { if (d.k !== "cover") out.push({ ...cajaP, k: d.k === "lista" ? E2("PRECIO DE LA LISTA POR PERSONA · 0 = GRATIS", "LIST PRICE PER PERSON · 0 = FREE") : d.k === "mesa" && d.nhr ? E2("PRECIO POR HORA", "PRICE PER HOUR")
      : d.k === "mesa" || d.k === "vip" ? E2("MÍNIMO DE CONSUMO · 0 = SIN MÍNIMO", "MINIMUM SPEND · 0 = NO MINIMUM") : d.k === "evento" ? E2("PRECIO DEL BOLETO", "TICKET PRICE") : E2("DESDE · 0 = SE COTIZA", "FROM · 0 = QUOTED"),
      help: (d.k === "mesa" && !d.nhr || d.k === "vip" ? E2("El mínimo es consumo, no un cargo aparte.", "The minimum is spend, not a separate fee.") : d.k === "lista" ? E2("Lo paga en la puerta si llega antes de la hora de la lista.", "Paid at the door if they arrive before the list time.") : undefined) }); }
    else if (!(rub && !ex && (d.k === "visita" || (rub !== "salud" && (d.k === "free" || (d.k === "cotiza" && rub !== "fiesta" && rub !== "trans" && rub !== "pro")))))) out.push({ ...cajaP, k: ex ? E2("SE SUMA", "ADDS") : rub === "fiesta" ? (d.k === "hora" ? E2("PRECIO POR HORA", "PRICE PER HOUR") : d.k === "unid" ? E2("PRECIO POR UNIDAD", "PRICE PER UNIT") : d.k === "cotiza" ? E2("DESDE", "FROM") : d.k === "pack" ? E2("PRECIO DEL PAQUETE", "PACKAGE PRICE") : E2("PRECIO", "PRICE")) : rub === "trans" ? (d.k === "asiento" ? E2("PRECIO POR PERSONA", "PRICE PER PERSON") : d.k === "caja" ? E2("PRECIO POR CAJA O ENVÍO", "PRICE PER BOX OR DELIVERY") : d.k === "cotiza" ? E2("DESDE", "FROM") : E2("PRECIO DEL VIAJE", "TRIP PRICE")) : rub === "salud" ? (d.k === "cotiza" || d.k === "desde" ? E2("SIN SEGURO, DESDE", "WITHOUT INSURANCE, FROM") : d.k === "pack" ? E2("PRECIO DEL PAQUETE SIN SEGURO", "PACKAGE PRICE WITHOUT INSURANCE") : E2("PRECIO SIN SEGURO", "PRICE WITHOUT INSURANCE")) : rub === "pro" ? (d.k === "pct" ? E2("PORCENTAJE", "PERCENTAGE") : d.k === "hora" ? E2("PRECIO POR HORA", "PRICE PER HOUR") : d.k === "cons" ? E2("PRECIO DE LA CONSULTA · 0 = GRATIS", "CONSULTATION PRICE · 0 = FREE") : d.k === "cotiza" ? E2("DESDE · EL PRECIO MÁS BAJO", "FROM · THE LOWEST PRICE") : E2("TU HONORARIO", "YOUR FEE")) : E2("PRECIO EN LA BARBERÍA", "SHOP PRICE"), help: (ex ? E2("Lo que cuesta además del servicio.", "What it costs on top of the service.") : X.gente.length > 1 ? E2("Es igual con cualquiera.", "Same with anyone.") : undefined) });
    if (!ex && !rub && !gratis) out.push({ type: "chips", items: ([[false, E2("Precio fijo", "Fixed price")], [true, E2("Desde · varía", "From · varies")]] as [boolean, string][]).map(([n, l]) => ({ l, v: d.desde === n ? "selected" : "filter", onClick: () => setF({ desde: n }) })) });
    filaG();
    if (rub === "salud" && !ex && admiteFases(d.k)) { // DO-7 · va después del precio que las visitas tienen que sumar
      const V = d.fases, up = (i: number, z: Partial<(typeof V)[number]>) => setF({ fases: V.map((f, j) => (j === i ? { ...f, ...z } : f)) }), C = V.map((f) => ({ cents: centavosDe(f.p, 0) })), total = centavosDe(d.price, 0);
      out.push({ type: "group", k: E2("EN VARIAS VISITAS · OPCIONAL", "IN SEVERAL VISITS · OPTIONAL") });
      if (!V.length) out.push({ type: "note", tone: "info", icon: "info", t: E2("Si el tratamiento va por partes (una corona, un implante), di qué se hace en cada visita. Solo lo que haces siempre: nunca el nombre ni el caso de un paciente.", "If the treatment goes in stages (a crown, an implant), say what is done at each visit. Only what you always do: never a patient’s name or case.") });
      V.forEach((f, i) => { out.push({ type: "field", k: E2(`VISITA ${i + 1}`, `VISIT ${i + 1}`), val: f.es, max: 60, ph: i ? E2("Poner la corona", "Place the crown") : E2("Examen y molde", "Exam and mold"), onChange: (v) => up(i, { es: v.slice(0, 60) }) },
        { type: "field", k: E2(`VISITA ${i + 1} · EN INGLÉS · OPCIONAL`, `VISIT ${i + 1} · IN ENGLISH · OPTIONAL`), val: f.en, max: 60, ph: i ? "Place the crown" : "Exam and mold", onChange: (v) => up(i, { en: v.slice(0, 60) }) });
        if (!gratis) out.push(cajaDinero(E2, { k: E2(`VISITA ${i + 1} · PRECIO SIN SEGURO · OPCIONAL`, `VISIT ${i + 1} · PRICE WITHOUT INSURANCE · OPTIONAL`), val: f.p, cero: true, ...LIM_NUM.servicio, ph: "0", onChange: (v) => up(i, { p: v }) })); });
      if (!gratis && V.length > 1 && !Number.isNaN(total) && !C.some((f) => Number.isNaN(f.cents)) && !fasesCuadran(C, total, d.k, d.esc)) out.push({ type: "note", tone: "warn", t: E2("Lo que cuestan las visitas no cuadra con el precio del servicio.", "The visit prices do not add up to the service price.") });
      out.push({ type: "acts", items: [...(V.length < MAX_FASES ? [{ l: V.length ? E2("Agregar otra visita", "Add another visit") : E2("Va en varias visitas", "It takes several visits"), v: "secondary", icon: "plus", onClick: () => setF({ fases: [...V, ...(V.length ? [] : [{ es: "", en: "", p: "" }]), { es: "", en: "", p: "" }] }) }] : []),
        ...(V.length ? [{ l: V.length > 2 ? E2("Quitar la última", "Remove the last one") : E2("Quitar las visitas", "Remove the visits"), v: "ghost", icon: "trash", onClick: () => setF({ fases: V.length > 2 ? V.slice(0, -1) : [] }) }] : [])] });
    }
    if (!ex && X.gente.length > 1) out.push({ type: "chips", k: E2("QUIÉN LO HACE", "WHO DOES IT"), help: X.model === "comm" ? E2("A CADA UNO LE TOCA SU PORCENTAJE", "EACH GETS THEIR PERCENTAGE") : undefined,
      items: X.gente.map((p) => { const on = d.hacen[p.id] != null; return { l: `${first(p.nombre)}${p.kind === "owner" ? E2(" · tú", " · you") : ""}`, v: on ? "selected" : "filter", onClick: () => setF({ hacen: { ...d.hacen, [p.id]: on ? null : "" } }) }; }) });
  }
  if (!ex && rub !== "salud" /* la reserva de Doctores no pide opciones ni extras: no se prometen (LAUNCH) */ && rub !== "noche" && rub !== "edu" && rub !== "ninos" && rub !== "dep" && rub !== "fe") {
    const sinP = rub === "pro" && d.k !== "fijo", G = d.opts, setG = (g: FSvc["opts"]) => setF({ opts: g }), upG = (gi: number, o: Partial<FSvc["opts"][number]>) => setG(G.map((x, j) => (j === gi ? { ...x, ...o } : x)));
    const upO = (gi: number, oi: number, o: Partial<FSvc["opts"][number]["o"][number]>) => upG(gi, { o: G[gi]!.o.map((x, j) => (j === oi ? { ...x, ...o } : x)) }), sg = (n: number) => (n > 0 ? "+" : n < 0 ? "−" : "");
    out.push({ type: "group", k: E2("OPCIONES · EL CLIENTE ELIGE UNA", "OPTIONS · THE CLIENT PICKS ONE"), link: G.length < 3 ? E2("Agregar grupo", "Add group") : undefined, onLink: () => setG([...G, { t: "", tEn: "", o: [{ n: "", nEn: "", p: 0, m: 0 }, { n: "", nEn: "", p: 0, m: 0 }] }]) });
    if (!G.length) out.push({ type: "note", tone: "info", icon: "info", t: rub === "trans" ? E2("Para cuando el precio cambia: con o sin regreso, ida al aeropuerto o de vuelta, tamaño de la caja. El cliente elige una al reservar.", "For when the price changes: one way or round trip, to or from the airport, box size. The client picks one when booking.") : rub === "fiesta" ? E2("Para cuando el precio cambia: viernes o sábado, con o sin decoración, sabor del pastel. El cliente elige una al pedir la fecha.", "For when the price changes: Friday or Saturday, with or without décor, cake flavor. The client picks one when asking for the date.") : rub === "pro" ? E2("Para cuando el precio o el tiempo cambian: individual o en pareja, con o sin dependientes. El cliente elige una al pedir la cita. Solo en precio fijo cambian el precio; no pongas aquí datos de un cliente.", "For when price or time changes: single or couple, with or without dependents. The client picks one when booking. Only flat prices can change the price; do not put a client’s details here.") : E2("Para cuando el precio o el tiempo cambian: largo del pelo, tamaño, con o sin pelo incluido. El cliente elige una al pedir la cita.", "For when price or time changes: hair length, size, hair included or not. The client picks one when booking.") });
    G.forEach((g, gi) => {
      out.push({ type: "field", k: E2(`GRUPO ${gi + 1} · QUÉ ELIGE`, `GROUP ${gi + 1} · WHAT THEY PICK`), val: g.t, max: 30, ph: E2("Ej. Largo del pelo", "e.g. Hair length"), onChange: (v) => upG(gi, { t: v.slice(0, 30) }) });
      g.o.forEach((o, oi) => {
        out.push({ type: "field", k: E2(`OPCIÓN ${oi + 1}`, `OPTION ${oi + 1}`), val: o.n, max: 30, ph: oi === 0 ? E2("Ej. Corto", "e.g. Short") : E2("Ej. Largo", "e.g. Long"), onChange: (v) => upO(gi, oi, { n: v.slice(0, 30) }) },
          ...(gratis || sinP ? [] : [{ type: "step", t: E2("Cambia el precio", "Price change"), s: o.p ? `${sg(o.p)}${fp(Math.abs(o.p) * 100)}` : E2("Igual", "Same"), v: o.p ? `${sg(o.p)}$${Math.abs(o.p)}` : "$0", onM: () => upO(gi, oi, { p: Math.max(-200, o.p - 5) }), onP: () => upO(gi, oi, { p: Math.min(500, o.p + 5) }) } as Bloque]),
          { type: "step", t: E2("Cambia el tiempo", "Time change"), s: o.m ? `${sg(o.m)}${Math.abs(o.m)} min` : E2("Igual", "Same"), v: `${o.m > 0 ? "+" : ""}${o.m} min`, onM: () => upO(gi, oi, { m: Math.max(-120, o.m - 5) }), onP: () => upO(gi, oi, { m: Math.min(240, o.m + 5) }) });
        if (g.o.length > 2) out.push({ type: "acts", items: [{ l: E2(`Quitar opción ${oi + 1}`, `Remove option ${oi + 1}`), v: "ghost", icon: "trash", onClick: () => upG(gi, { o: g.o.filter((_x, j) => j !== oi) }) }] });
      });
      out.push({ type: "acts", items: [...(g.o.length < 5 ? [{ l: E2("Agregar opción", "Add option"), v: "secondary", icon: "plus", onClick: () => upG(gi, { o: [...g.o, { n: "", nEn: "", p: 0, m: 0 }] }) }] : []), { l: E2("Quitar grupo", "Remove group"), v: "ghost", icon: "trash", onClick: () => setG(G.filter((_x, j) => j !== gi)) }] });
    });
    const vis = G.filter((g) => g.t.trim());
    if (vis.length) out.push({ type: "note", tone: "info", icon: "info", t: E2("Así lo ve el cliente al reservar: ", "What clients see when booking: ") + vis.map((g) => `«${E2("Elige", "Choose")}: ${g.t}» — ${g.o.filter((o) => o.n.trim()).map((o) => `${o.n}${o.p && !sinP ? ` ${sg(o.p)}$${Math.abs(o.p)}` : ""}${o.m ? ` ${sg(o.m)}${Math.abs(o.m)} min` : ""}`).join(" · ")}`).join(" / ") + "." });
  }
  if (rub === "salud" && !ex) for (const como of [false, true]) out.push({ type: "chips", k: como ? E2("CÓMO PREPARARSE · OPCIONAL", "HOW TO GET READY · OPTIONAL") : d.k === "tele" ? E2("QUÉ TENER A MANO · OPCIONAL", "WHAT TO HAVE READY · OPTIONAL") : E2("QUÉ TRAER · OPCIONAL", "WHAT TO BRING · OPTIONAL"), help: E2("SE LEE EN LA APP, NUNCA EN UN AVISO", "READ IN THE APP, NEVER IN A NOTIFICATION"),
    items: TRAE.filter((x) => COMO_VENIR.has(x[0]) === como).map(([k, tEs, tEn]) => ({ l: k === "implante" ? E2("Llámales antes: marcapasos, implante o metal", "Call first: pacemaker, implant or metal") : E2(tEs, tEn), v: d.trae.includes(k) ? "selected" : "filter", onClick: () => setF({ trae: d.trae.includes(k) ? d.trae.filter((z) => z !== k) : [...d.trae, k] }) })) });
  if ((rub === "salud" || rub === "pro") && !ex) out.push({ type: "field", k: rub === "salud" ? E2("IMPORTANTE · OPCIONAL", "IMPORTANT · OPTIONAL") : E2("LO QUE NO INCLUYE · OPCIONAL", "WHAT IS NOT INCLUDED · OPTIONAL"), val: d.no, max: 90, area: true, rows: 2, count: `${d.no.length}/90`,
    ph: rub === "salud" ? E2("Ej.: Dolor de pecho, falta de aire o sangrado fuerte: llama al 911.", "E.g. Chest pain, shortness of breath or heavy bleeding: call 911.") : E2("Ej.: No incluye la representación en corte.", "E.g. Does not include court representation."), onChange: (v) => setF({ no: v.slice(0, 90) }) });
  out.push({ type: "group", k: E2("EN TU PÁGINA", "ON YOUR PAGE") }, { type: "rows", items: [{ icon: "search", t: E2("Se ve en tu página", "Shows on your page"), s: d.visible ? E2("Sale en Servicios y se puede reservar.", "Shows in Services and can be booked.") : E2("Apagado: no sale ni se reserva. Queda guardado.", "Off: not shown or booked. It stays saved."), tgOn: d.visible, onTg: () => setF({ visible: !d.visible }) }] });
  const pr = prV, algunPrecio = gratis ? true : rub === "noche" && !ex ? (d.k !== "evento" || pr > 0) : rub === "fe" && !ex ? (d.k === "gratis" || d.k === "curso" || pr > 0) : rub && !ex ? (["free", "cotiza", "walk"].includes(d.k) || (d.k === "cons") || (rub === "ninos" && d.k !== "curso" && d.price !== "") || pr > 0) : chair && !ex ? Object.values(d.hacen).some((v) => enD(v) > 0) : pr > 0 || ex;
  const miss = [d.name.trim().length < 2 ? E2("nombre", "name") : null, algunPrecio ? null : E2("precio", "price"), ex || d.sec || d.newSec.trim() ? null : E2("categoría", "category")].filter(Boolean);
  if (miss.length && F.dirty) out.push({ type: "note", falta: true, tone: "warn", t: E2(`Para guardar falta: ${miss.join(" · ")}.`, `To save, add: ${miss.join(" · ")}.`) });
  const askDel = !isNew && ui.svDel === id;
  if (askDel) out.push({ type: "note", tone: "danger", icon: "trash", t: E2(`¿Quitar «${s0!.name.es}»? Las citas ya pedidas lo conservan. Si solo no lo ofreces por ahora, mejor apaga «Se ve en tu página».`, `Remove “${s0!.name.es}”? Booked appointments keep it. If you just don’t offer it for now, turn off “Shows on your page”.`) });
  const tail = isNew ? [] : askDel ? [{ l: E2("Sí, quitar", "Yes, remove"), v: "danger", icon: "trash", onClick: () => { c.setUi({ svDel: null }); c.run(() => servicioQuitar(c.d.id, id), E2("Quitado. Las citas ya pedidas lo conservan.", "Removed. Booked appointments keep it."), back); } }, { l: E2("Cancelar", "Cancel"), v: "ghost", onClick: () => c.setUi({ svDel: null }) }]
    : [{ l: E2("Quitar", "Remove"), v: "ghost", icon: "trash", onClick: () => c.setUi({ svDel: id }) }, ...(s0 && !s0.oculto ? [{ l: E2("Ocultar de tu página", "Hide from your page"), v: "ghost", icon: "ban", onClick: () => c.run(() => servicioVisible(c.d.id, id, false), E2("Oculto: no sale en tu página.", "Hidden: not on your page.")) }] : [])];
  // Las formas que ya dicen «gratis» (lo gratis y el curso sin donativo de una iglesia, la visita al salón) se guardan marcadas: elegirlas es marcarlo.
  const formaG = !ex && ((rub === "fe" && (d.k === "gratis" || (d.k === "curso" && !(prV > 0)))) || (rub === "fiesta" && d.k === "visita")), libre = gratis || formaG;
  const numeros = (x: FSvc) => [...(rub === "salud" && !ex && !libre && admiteFases(x.k) ? x.fases.map((f) => [f.p, (t: unknown) => leerDinero(t, LIM_NUM.servicio)] as const) : []), ...(libre ? [] : chair && !ex ? Object.values(x.hacen).map((v) => [v, (t: unknown) => leerDinero(t, LIM_NUM.servicio)] as const) : [[x.price, leeP] as const]),
    ...(ex ? [] : rub === "fiesta" ? [[x.fcap, leerEntero] as const, [x.fper, leerEntero] as const] : rub === "edu" || rub === "ninos" || rub === "dep" ? [[x.ehrs, leerEntero] as const, [x.edep, leerDolares] as const]
      : rub === "noche" ? [[x.ndep, leerDolares] as const] : rub === "trans" ? [[x.tchild, leerDinero] as const] : rub === "salud" || rub === "pro" ? [[x.gov, leerDolares] as const, [rub === "salud" && x.k === "pack" ? x.ses : "", leerEntero] as const] : [])];
  const apply = (x: FSvc, ok?: CambioPrecio[] | null) => noSiMal(...numeros(x)) ?? servicioGuardar(c.d.id, isNew ? "new" : id, {
    gratis: libre, model: X.model,
    name: x.name, en: x.en, desc: x.desc, descEn: x.descEn, sec: x.sec, newSec: x.newSec, price: libre ? 0 : chair && !ex ? minPositivo(Object.values(x.hacen).map((v) => enD(v) || 0)) : precioDe(x.price),
    desde: !libre && x.desde, dur: x.dur, buf: x.buf, foto: x.foto, visible: x.visible, extra: ex,
    hacen: Object.fromEntries(Object.entries(x.hacen).map(([k, v]) => [k, chair && !ex && !gratis ? (v ? enD(v) : -1) : v == null ? -1 : null])) as ServicioIn["hacen"],
    opts: rub === "pro" && x.k !== "fijo" ? x.opts.map((g) => ({ ...g, o: g.o.map((o) => ({ ...o, p: 0 })) })) : x.opts, // solo el precio fijo cambia con la opción
    ...(rub === "fiesta" && !ex ? { k: x.k, a: { h: x.fh, dias: x.fdias, cap: enteroDe(x.fcap) || undefined, mont: x.fmont, min: x.fmin, per: enteroDe(x.fper) || undefined, u: x.fu.trim() ? { es: x.fu.trim(), en: x.fu.trim() } : undefined,
      inc: x.finc.split("\n").map((z) => z.trim()).filter(Boolean).slice(0, 6).map((z) => ({ es: z, en: z })) } }
      : rub === "fe" && !ex ? { k: x.k, a: { sem: x.k === "curso" ? x.esem : undefined, dur: x.fdur.trim() ? { es: x.fdur.trim(), en: x.fdur.trim() } : undefined,
        inc: x.finc.split("\n").map((z) => z.trim()).filter(Boolean).slice(0, 8).map((z) => ({ es: z, en: z })), no: x.eno.split("\n").map((z) => z.trim()).filter(Boolean).slice(0, 6).map((z) => ({ es: z, en: z })) } }
      : (rub === "edu" || rub === "ninos" || rub === "dep") && !ex ? { k: x.k, a: { team: rub === "dep" ? x.eteam : undefined, sem: x.esem, horas: enteroDe(x.ehrs) || undefined, dep: centavosDe(x.edep, 0), plan_n: x.eplan, g1: x.eg1, lvl: x.elvl,
        cert: x.ecert.trim() ? { es: x.ecert.trim(), en: x.ecert.trim() } : undefined, certBy: x.ecertBy.trim() ? { es: x.ecertBy.trim(), en: x.ecertBy.trim() } : undefined, oficial: x.eof,
        inc: x.finc.split("\n").map((z) => z.trim()).filter(Boolean).slice(0, 8).map((z) => ({ es: z, en: z })), no: x.eno.split("\n").map((z) => z.trim()).filter(Boolean).slice(0, 6).map((z) => ({ es: z, en: z })) } }
      : rub === "noche" && !ex ? { k: x.k, a: { until: x.nuntil, pax: x.npax || undefined, tables: x.ntables, hr: x.nhr, cov: x.ncov ?? undefined, dep: centavosDe(x.ndep, 0), dows: x.ndows, event_id: x.nev || undefined,
        inc: x.finc.split("\n").map((z) => z.trim()).filter(Boolean).slice(0, 6).map((z) => ({ es: z, en: z })) } }
      : rub === "trans" && !ex ? { k: x.k, sub: x.tsub || undefined, a: { st: x.tst || undefined, sal: x.tsal, pax: x.tpax, dmin: x.tdmin, wait: x.twait, child: centavosDe(x.tchild, 0) || undefined,
        from: x.tfrom.trim() ? { es: x.tfrom.trim(), en: x.tfrom.trim() } : undefined, to: x.tto.trim() ? { es: x.tto.trim(), en: s0?.a?.to?.es === x.tto.trim() ? s0.a.to.en : x.tto.trim() } : undefined,
        u: x.k === "unid" && x.fu.trim() ? { es: x.fu.trim(), en: s0?.a?.u?.es === x.fu.trim() ? s0.a.u.en : x.fu.trim() } : undefined,
        inc: x.finc.split("\n").map((z) => z.trim()).filter(Boolean).slice(0, 6).map((z) => ({ es: z, en: z })) } } : rub && !ex ? { k: x.k, a: { esc: x.esc, ...(rub === "salud" && x.ses ? { ses: enteroDe(x.ses) } : {}), ...(rub === "salud" && x.k === "free" ? { seg: x.seg } : {}), ...(rub === "salud" ? { trae: x.trae, ...(admiteFases(x.k) && x.fases.length ? { fases: x.fases.map((f) => ({ es: f.es, en: f.en, cents: libre ? 0 : centavosDe(f.p, 0) })) } : {}) } : {}), gov: centavosDe(x.gov, 0), gx: x.gx, cred: x.cred, rem: x.rem, hrs: x.hrs, mes: x.mes, unit: x.unit as "caso", ...(rub === "pro" && x.k === "cotiza" && x.fu.trim() ? { u: { es: x.fu.trim(), en: s0?.a?.u?.es === x.fu.trim() ? s0.a.u.en : x.fu.trim() } } : {}), no: x.no.trim() ? [{ es: x.no.trim(), en: x.noEn.trim() || x.no.trim() }] : [] } } : {}),
  }, ok);
  return { blocks: out, tail: tail.length ? [{ type: "acts", items: tail }] : [], ed: { F, l: isNew ? E2("Agregar", "Add") : E2("Guardar", "Save"), valid: !miss.length, always: isNew, apply, onDone: back } };
}

/* ── Cómo trabaja tu negocio ── */
type FMod = { model: SvcPanel["model"]; rent: string; comm: number };
export function modeloDetalle(c: Ctx): Sec {
  const { E2 } = c, X = S(c), M = MODEL(c);
  const F = c.form<FMod>("det:svm", { model: X.model, rent: X.rent != null ? String(X.rent / 100) : "", comm: X.comm ?? 60 }), d = F.d;
  const out: (Bloque | null)[] = [{ type: "head", eye: E2("SERVICIOS", "SERVICES"), t: E2("Cómo trabaja tu negocio", "How your business works"), s: E2("Cambia cómo se ponen los precios y quién maneja la agenda.", "Changes how prices are set and who runs the schedule."), onBack: () => c.closeDet() },
    { type: "rows", items: (["chair", "comm", "emp"] as const).map((k) => ({ icon: k === "chair" ? "users" : k === "comm" ? "dollar" : "store", t: M[k][0], s: M[k][1], tag: X.model === k ? E2("ASÍ TRABAJAS", "CURRENT") : d.model === k ? E2("ELEGIDO", "CHOSEN") : null, tone: X.model === k ? "signal" : "pro", chev: false, onClick: () => F.set({ model: k }) })) }];
  if (d.model === "chair") out.push(cajaDinero(E2, { k: E2("RENTA DE LA SILLA · POR SEMANA · OPCIONAL", "CHAIR RENT · PER WEEK · OPTIONAL"), val: d.rent, cero: true, help: E2("Solo para tus cuentas: el cliente no lo ve.", "Only for your records: clients don’t see it."), onChange: (v) => F.set({ rent: v }) }));
  if (d.model === "comm") out.push({ type: "step", t: E2("Le toca a cada quien", "Each person gets"), s: E2("De cada servicio.", "Of each service."), v: `${d.comm} %`, onM: () => F.set({ comm: Math.max(0, d.comm - 5) }), onP: () => F.set({ comm: Math.min(100, d.comm + 5) }) });
  // Antes de cambiar se enseña qué precios cambian, uno por uno; el botón lo dice y el servidor lo comprueba (firmaCambios).
  const cambian = cambiosDePrecio(X.preciosSilla ?? [], X.model, d.model).filter((x) => X.gente.some((p) => p.id === x.member)), cobra = (n: number) => (n ? fp(n) : E2("sin precio", "no price"));
  if (d.model !== X.model) out.push({ type: "note", tone: "warn", icon: "info", t: d.model === "chair" ? E2("Con sillas rentadas cada uno pone su precio en cada servicio y decide si confirma al instante y su depósito.", "With rented chairs each sets their price on each service and decides instant approval and deposit.") : E2("Todos cobran el precio del negocio; las reglas de citas son las del negocio.", "Everyone charges the business’s price; booking rules are the business’s.") });
  if (cambian.length) out.push({ type: "rows", k: E2(`PRECIOS QUE CAMBIAN · ${cambian.length}`, `PRICES THAT CHANGE · ${cambian.length}`), items: cambian.map((x) => { const s = X.servicios.find((z) => z.id === x.item)!, p = X.gente.find((z) => z.id === x.member)!; return { key: `${x.item}:${x.member}`, icon: "dollar", t: `${E2(s.name.es, s.name.en || s.name.es)} · ${first(p.nombre)}`, s: E2(`Hoy ${cobra(x.de)}`, `Today ${cobra(x.de)}`), r: cobra(x.a), chev: false }; }) },
    { type: "note", tone: "info", icon: "info", t: d.model === "chair" ? E2("Vuelven los precios que tenía cada silla. Las citas ya pedidas conservan el precio que el cliente aceptó.", "Each chair’s earlier prices come back. Bookings already made keep the price the client accepted.") : E2("Los precios de cada silla se guardan por si vuelves a rentar. Las citas ya pedidas conservan el precio que el cliente aceptó.", "Each chair’s prices are kept in case you rent chairs again. Bookings already made keep the price the client accepted.") });
  return { blocks: out, ed: { F, l: cambian.length ? E2("Cambiar y guardar", "Change and save") : E2("Guardar", "Save"), valid: true, apply: (x: FMod, ok) => noSiMal([x.model === "chair" ? x.rent : "", leerDinero]) ?? modeloGuardar(c.d.id, x.model, x.model === "chair" && x.rent.trim() ? centavosDe(x.rent) / 100 : null, x.model === "comm" ? x.comm : null, ok, firmaCambios(cambian)), onDone: () => c.closeDet() } };
}

/* ── Citas: las reglas (Panel v2 · k === 'citas') ── */
type FCit = { auto: boolean; resp: number; dep: number; cxh: number; pick: boolean; corte: number; exp: number };
export function citasBloques(c: Ctx): Sec {
  const { E2 } = c, X = S(c), chair = X.model === "chair", solo = X.gente.length <= 1;
  const sal = c.d.citasSinTope; // DO-1 · Un consultorio no cobra depósito en la app, y una cita con seguro siempre espera a que la revise.
  const F = c.form<FCit>("cit", { auto: X.pol.auto, resp: X.pol.resp, dep: X.pol.dep, cxh: X.pol.cxh, pick: X.pol.pick, corte: X.pol.corte ?? 0, exp: X.pol.exp }), d = F.d;
  const out: (Bloque | null)[] = [{ type: "head", eye: E2("LO QUE VENDES", "WHAT YOU SELL"), t: E2("Citas", "Bookings"), s: sal ? E2("Cómo te piden cita en tu página: si confirmas tú y hasta qué hora entran.", "How patients book on your page: whether you confirm and how late they can book.") : E2("Cómo te piden cita en tu página: si confirmas tú, el depósito y hasta cuándo se cancela gratis.", "How clients book on your page: whether you confirm, the deposit and the free cancellation window."), onBack: () => c.go("mod") }];
  if (X.off.citas != null) out.push({ type: "note", tone: "danger", icon: "warning", t: E2(`To’Latino pausó tus Citas: tu página no recibe solicitudes en línea y dice «llama o pasa por el local». Motivo: ${X.off.citas}`, `To’Latino paused your Bookings: your page takes no online requests and says “call or stop by”. Reason: ${X.off.citas}`) });
  else if (!X.on) out.push({ type: "note", tone: "warn", icon: "calendar", t: E2("Citas está apagado: tu página no recibe solicitudes en línea.", "Bookings is off: your page takes no online requests."), cta: E2("Encender", "Turn on"), onCta: () => c.run(() => citasModulo(c.d.id, true), E2("Citas encendido.", "Bookings on.")) });
  // PR-2a · Lo que nadie puede tomar dice «Llama» en la página: aquí se sabe y se arregla.
  if (X.sinQuien?.length) {
    const L = X.servicios.filter((s) => X.sinQuien!.includes(s.id)), todos = L.length === X.servicios.filter((s) => !s.extra && !s.oculto && s.adm == null && s.k !== "walk").length, n = L.map((s) => (c.es ? s.name.es : s.name.en || s.name.es)).slice(0, 3).join(" · ");
    out.push({ type: "note", tone: "warn", icon: "users", t: todos ? E2("Nadie toma citas todavía: tu página dice «Llama». En Equipo, revisa que quien atiende reciba citas y salga en tu página. Si alguien tiene licencia verificada, solo esa persona las toma, y tiene que estar al día.", "No one takes bookings yet: your page says “Call”. In Team, check that whoever sees clients takes bookings and shows on your page. If someone has a verified license, only they take them, and it must be current.")
      : E2(`Nadie puede tomar: ${n}${L.length > 3 ? "…" : ""}. Tu página dice «Llama» en ${L.length === 1 ? "ese servicio" : "esos servicios"}. Revisa quién lo hace, si recibe citas, si sale en tu página y si su licencia está al día.`, `No one can take: ${n}${L.length > 3 ? "…" : ""}. Your page says “Call” for ${L.length === 1 ? "that service" : "those services"}. Check who does it, whether they take bookings, show on your page and have a current license.`),
      cta: E2("Ver mi equipo", "See my team"), onCta: () => c.go("pag", "equipo") });
  }
  if (chair) out.push({ type: "rows", k: E2("CADA SILLA", "EACH CHAIR"), items: [{ icon: "users", t: E2("Sillas y agenda", "Chairs and schedule"), s: E2("Si confirma al instante, cuánto tarda en contestar y el depósito: lo decide cada silla.", "Instant approval, reply time and deposit: each chair decides."), chev: true, onClick: () => c.go("mod", "sillas") }] });
  if (!chair) out.push({ type: "rows", items: [{ icon: "check", t: E2("Aprobar citas al instante", "Approve bookings instantly"), s: sal ? E2("Solo las de quien va sin seguro. Si trae un seguro que aceptas, la cita te espera para que lo revises.", "Only for uninsured patients. If they bring insurance you take, the visit waits for you to check it.") : E2("Apagado: tú confirmas cada una. Recomendado.", "Off: you confirm each one. Recommended."), tgOn: d.auto, onTg: () => F.set({ auto: !d.auto }) }] });
  if (!chair && !d.auto) out.push({ type: "chips", k: E2("TARDAS EN CONTESTAR", "YOU REPLY IN"), help: E2(`EL CLIENTE LO VE EN TU PÁGINA · SI NO CONTESTAS A TIEMPO, LA SOLICITUD VENCE${sal ? "" : " Y SE DEVUELVE EL DEPÓSITO"}`, `CLIENTS SEE IT ON YOUR PAGE · IF YOU DON’T REPLY IN TIME, THE REQUEST EXPIRES${sal ? "" : " AND THE DEPOSIT IS REFUNDED"}`),
    items: ([[15, "15 min"], [30, "30 min"], [60, "1 h"], [180, "3 h"]] as [number, string][]).map(([n, l]) => ({ l, v: d.resp === n ? "selected" : "filter", onClick: () => F.set({ resp: n }) })) });
  if (chair || sal || !d.auto) out.push(plazoChips(E2, d.exp, X.plazoMin, (n) => F.set({ exp: n }), !sal)); // DO-1 · en Salud, con un seguro que revisar la cita espera aunque confirme solo
  if (!chair && !sal) out.push({ type: "chips", k: E2("DEPÓSITO AL PEDIR LA CITA", "DEPOSIT WHEN BOOKING"), help: E2("SE RETIENE AL ENVIAR LA SOLICITUD Y SE COBRA CUANDO CONFIRMAS · SE DESCUENTA DEL TOTAL · SI NO CONFIRMAS, SE LIBERA", "HELD WHEN THE REQUEST IS SENT AND CHARGED WHEN YOU CONFIRM · TAKEN OFF THE TOTAL · RELEASED IF YOU DON’T CONFIRM"),
    items: ([[0, E2("Sin depósito", "No deposit")], [500, "$5"], [1000, "$10"], [2000, "$20"], [5000, "$50"]] as [number, string][]).map(([n, l]) => ({ l, v: d.dep === n ? "selected" : "filter", onClick: () => F.set({ dep: n }) })) }, ...esperaCobro(c, d.dep));
  if (!sal) out.push({ type: "chips", k: chair ? E2("TU SILLA · CANCELAR GRATIS HASTA", "YOUR CHAIR · FREE CANCELLATION UP TO") : E2("CANCELAR GRATIS HASTA", "FREE CANCELLATION UP TO"), help: E2("SI CANCELAN MÁS TARDE O NO LLEGAN, EL DEPÓSITO SE QUEDA CONTIGO", "IF THEY CANCEL LATER OR DON’T SHOW, YOU KEEP THE DEPOSIT"),
    items: ([[2, E2("2 h antes", "2 h before")], [4, E2("4 h antes", "4 h before")], [24, E2("24 h antes", "24 h before")], [72, E2("3 días antes", "3 days before")]] as [number, string][]).map(([n, l]) => ({ l, v: d.cxh === n ? "selected" : "filter", onClick: () => F.set({ cxh: n }) })) });
  // 9n-7 · Horario por módulo: las citas dejan de entrar antes de cerrar (el «último pedido» de Pedidos ya existe).
  out.push({ type: "chips", k: E2("LA ÚLTIMA CITA TERMINA", "THE LAST BOOKING ENDS"), help: E2("TU PÁGINA NO OFRECE HORAS QUE TERMINEN DESPUÉS · PARA RECOGER Y CERRAR A TIEMPO", "YOUR PAGE OFFERS NO TIMES THAT END LATER · TO CLEAN UP AND CLOSE ON TIME"),
    items: ([[0, E2("Al cerrar", "At closing")], [15, E2("15 min antes", "15 min before")], [30, E2("30 min antes", "30 min before")], [60, E2("1 h antes", "1 h before")]] as [number, string][]).map(([n, l]) => ({ l, v: d.corte === n ? "selected" : "filter", onClick: () => F.set({ corte: n }) })) });
  if (!chair && !solo) out.push({ type: "rows", items: [{ icon: "users", t: E2("El cliente elige con quién", "Client picks the person"), s: E2("Si lo apagas, se asigna a quien esté libre.", "If off, whoever is free is assigned."), tgOn: d.pick, onTg: () => F.set({ pick: !d.pick }) },
    { icon: "users", t: E2("Quién recibe citas", "Who takes bookings"), s: X.gente.filter((p) => p.recibe).map((p) => first(p.nombre)).join(" · ") || "—", chev: true, onClick: () => c.go("pag", "equipo") }] });
  if (!chair) {
    const prev = d.auto && sal ? E2("Sin seguro, la hora libre es suya al momento; con seguro, confirmas tú.", "Uninsured, an open time is theirs right away; with insurance, you confirm.") : d.auto ? E2("Confirmas al instante: si ven la hora libre, es suya.", "You confirm instantly: if the time is open, it is theirs.") : E2("Es una solicitud que tú confirmas. Antes de enviarla ven hasta cuándo contestas.", "This is a request you confirm. Before sending it they see when you reply by.");
    out.push({ type: "note", tone: "info", icon: "info", t: `${E2("Así lo ve el cliente: ", "What clients see: ")}${prev}${sal ? E2(" Puede cancelar desde la app sin costo.", " They can cancel in the app at no cost.") : ""}${d.dep && !sal && c.d.cobro.activa ? E2(` Depósito ${fp(d.dep)}.`, ` ${fp(d.dep)} deposit.`) : ""}${sal ? "" : E2(` Cancela gratis hasta ${d.cxh >= 24 ? `${d.cxh / 24} ${d.cxh === 24 ? "día" : "días"}` : `${d.cxh} h`} antes.`, ` Free cancellation up to ${d.cxh >= 24 ? `${d.cxh / 24} day(s)` : `${d.cxh} h`} before.`)}` });
  }
  if (X.on && X.off.citas == null) out.push({ type: "acts", items: [{ l: E2("Apagar Citas", "Turn off Bookings"), v: "ghost", icon: "ban", onClick: () => c.run(() => citasModulo(c.d.id, false), E2("Citas apagado: tu página no recibe solicitudes en línea.", "Bookings off: your page takes no online requests.")) }] });
  return { blocks: out, ed: { F, l: E2("Guardar", "Save"), valid: true, apply: (x: FCit) => citasGuardar(c.d.id, x), toast: E2("Guardado.", "Saved.") } };
}

/* ── Sillas y agenda (dash2-cat): cada silla decide ── */
export function sillasBloques(c: Ctx): Sec {
  if (S(c).model !== "chair") return citasBloques(c); // con empleados o a comisión mandan las reglas del negocio: lo de cada silla no se ve
  const { E2 } = c, X = S(c), G = X.gente;
  const out: (Bloque | null)[] = [{ type: "head", eye: E2("CITAS", "BOOKINGS"), t: E2("Sillas y agenda", "Chairs and schedule"), s: E2("Cada silla tiene su precio, su depósito y su forma de confirmar. Por ahora las ajustas tú aquí.", "Each chair has its own price, deposit and approval. For now, you set them here."), onBack: () => c.go("mod", "citas") },
    { type: "kpis", cols: c.desk ? "repeat(3,minmax(0,1fr))" : "repeat(3,minmax(0,1fr))", items: [{ k: E2("SILLAS", "CHAIRS"), v: String(G.length) }, { k: E2("AL INSTANTE", "INSTANT"), v: String(G.filter((p) => p.auto).length) }, { k: E2("CON DEPÓSITO", "WITH DEPOSIT"), v: String(G.filter((p) => (p.dep ?? 0) > 0).length) }] }];
  const guardar = (p: Persona, o: Partial<{ auto: boolean; resp: number; dep: number; recibe: boolean }>) => c.run(() => sillaGuardar(c.d.id, p.id, { auto: p.auto, resp: p.resp ?? 30, dep: p.dep ?? 0, recibe: p.recibe, ...o }), E2("Guardado.", "Saved."));
  for (const p of G) {
    out.push({ type: "group", k: `${E2("SILLA", "CHAIR")} ${p.silla != null ? `${p.silla} ` : ""}· ${p.nombre.toUpperCase()}${p.kind === "owner" ? E2(" · TÚ", " · YOU") : ""}` },
      { type: "rows", items: [{ icon: "check", t: E2("Aprobar citas al instante", "Approve bookings instantly"), s: p.auto ? E2("Si ven la hora libre, es suya.", "If the time is open, it is theirs.") : E2("Confirma cada una.", "Confirms each one."), tgOn: p.auto, onTg: () => guardar(p, { auto: !p.auto }) },
        { icon: "calendar", t: E2("Recibe citas en línea", "Takes online bookings"), s: p.recibe ? E2("Sale en el Booking del local.", "Shows in the shop’s Booking.") : E2("No sale en el Booking.", "Not in Booking."), tgOn: p.recibe, onTg: () => guardar(p, { recibe: !p.recibe }) }] });
    if (!p.auto) out.push({ type: "chips", k: E2("RESPONDE EN", "REPLIES IN"), items: ([[15, "15 min"], [30, "30 min"], [60, "1 h"]] as [number, string][]).map(([n, l]) => ({ l, v: (p.resp ?? 30) === n ? "selected" : "filter", onClick: () => guardar(p, { resp: n }) })) });
    out.push({ type: "chips", k: E2("DEPÓSITO AL PEDIR", "DEPOSIT WHEN BOOKING"), items: ([[0, E2("Sin depósito", "No deposit")], [500, "$5"], [1000, "$10"], [1500, "$15"]] as [number, string][]).map(([n, l]) => ({ l, v: (p.dep ?? 0) === n ? "selected" : "filter", onClick: () => guardar(p, { dep: n }) })) }, ...(p.kind === "renter" ? [] : esperaCobro(c, p.dep ?? 0))); // la silla rentada mira SU cuenta (abajo)
    if (p.kind === "renter") {
      // Su propia cuenta de cobro (3d): el depósito llega a su banco, no al tuyo. La conecta él desde su cuenta.
      const n = p.nombre.split(" ")[0], on = p.cobro === "enabled";
      out.push({ type: "rows", items: [{ icon: "wallet", t: E2("Su cuenta de cobro", "Their payout account"),
        s: on ? E2(`Conectada · banco ·· ${p.banco ?? "····"}. Los depósitos de su silla llegan a su banco.`, `Connected · bank ·· ${p.banco ?? "····"}. Their chair's deposits go to their bank.`)
          : p.cobro === "pending" || p.cobro === "restricted" ? E2(`${n} empezó a conectarla; falta terminar en Stripe.`, `${n} started connecting it; Stripe signup not finished.`)
            : p.invitado ? E2(`Ya se lo pediste a ${n}. Mientras no la conecte, su silla no pide depósito en línea.`, `You already asked ${n}. Until it is connected, the chair takes no online deposit.`)
              : E2(`Sin conectar: su silla no pide depósito en línea.`, `Not connected: the chair takes no online deposit.`),
        tag: on ? E2("CONECTADA", "CONNECTED") : E2("SIN CONECTAR", "NOT CONNECTED"), tone: on ? "signal" : "neutral",
        acts: on ? undefined : [{ l: p.invitado ? E2("Pedírselo otra vez", "Ask again") : E2(`Pedirle a ${n} que la conecte`, `Ask ${n} to connect it`), v: "secondary", icon: "bell", off: c.pending,
          onClick: () => c.run(() => sillaInvitarCobro(c.d.id, p.id), E2(`Le avisamos a ${n}.`, `${n} was notified.`)) }] }] });
    }
    if (p.silla) out.push({ type: "acts", items: [{ l: E2("Ver su página", "See their page"), v: "ghost", icon: "store", onClick: () => window.open(`/n/${c.d.id}/silla/${p.silla}`, "_blank", "noopener") }] });
  }
  if (!G.length) out.push({ type: "empty", icon: "users", t: E2("Sin sillas", "No chairs"), s: E2("Invita a tu equipo en Tu página › Equipo.", "Invite your team in Your page › Team."), cta: E2("Equipo", "Team"), onCta: () => c.go("pag", "equipo") });
  return { blocks: out, ed: null };
}
