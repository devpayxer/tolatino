"use client";
/* Lo que vendes › Servicios y Tu herramienta de un taller (Auto) o un servicio del hogar (Hogar). Diseño: Panel v2
   asvBlocks / asvDet (dash2-asv.js, «Servicios de Auto») y dash2-cat.js blocksB («Taller y estimados» · «Visitas, planes y
   renta»). Servicios de Hogar no tiene pantalla en el diseño: es la misma de Auto con las formas de cobrar de Hogar
   (neg-hogar-listing.js: visita · fijo · hora · área · presupuesto · emergencia · plan) — anotado en docs/REVISION.md. */
import { claveSug } from "@/lib/onb/alta-auto-comun";
import { pasoSrv } from "@tolatino/ui";
import { marcasDichas } from "@/lib/marcas-cliente";
import { avisoCampo } from "@/app/_aviso/avisoPanel";
import type { PanelBloqueT as Bloque, PanelFila as Fila } from "@tolatino/ui";
import { plazoChips } from "./plazo-chips";
import { fotoDe, subirFoto } from "@/lib/subir-foto";
import type { Attrs, Bi, OfiPanel, Oficio, Rubro, SugOficio } from "@/lib/oficios";
import { cuandoL, detalleL, dondePermitido, dondeQueda, puedeGratis, seDescuenta, unidadL, unidadNota, visitaCero, type Donde, type Medida } from "@/lib/oficios-texto";
import { ESP, MARCAS_TALLER, TIPOS_VEH, TIPOS_VEH_IDS } from "@/lib/catalogo-auto-comun";
import { conRed } from "@/lib/con-red";
import { citasOficioGuardar, especialidadGuardar, especialidadDeclarar, especialidadTocar, herramientaGuardar, oficioGuardar, type CitasOficioIn, type OficioForm } from "./acciones-oficios";
import { editorOpciones } from "./opciones-editor";
import { LIM_OPCION, OPC, OPC_OFICIO, ejemploOpcion, llevaOpciones, opcionSinPrecio, porUnidadL, precioLista, precioOpcionL, type GrupoForm, type GrupoOpc } from "@/lib/opciones-svc";
import { faltaEspecialidad, sinSalir } from "./Especialidad";
import { citasModulo, servicioMover, servicioQuitar, servicioVisible } from "./acciones-servicios";
import { filasRenta } from "./RentaArticulo";
import { faltaPermiso, pidePermiso } from "./Licencias";
import type { Ctx, Sec } from "./Panel";
import { enEspera, esperaCobro } from "./cobro-espera";
import { siVendePro } from "./pro-cta";

import { cajaDinero, centavosDe, leerDinero, leerDolares, malEscrito, noSiMal, tecleo, textoDeCentavos, usd as money, type CambioPrecio } from "@/lib/dinero-comun";
import { DEP_DESDE_MAX, depositoCita, montoDe } from "@/lib/monto";
import { CON_DEPOSITO } from "@/lib/total-servicio";
import { dosIdiomas, enGuardado } from "@/lib/dos-idiomas";
import { ETIQUETAS_EDITABLES, FILTRO_ETIQUETA } from "@/lib/esp-etiquetas-comun";
import { noche24 } from "./Urgencias";
import { enRevision, esMano, etiquetaOculto, notaMano } from "@/lib/escrito-comun";
const dol = (c: number | null | undefined) => (c ? String(c / 100) : "");
/* Vacío = 0; mal escrito = NaN (la caja dice por qué y no se guarda). */
const cts = (v: string) => centavosDe(v, 0);
const O = (c: Ctx): OfiPanel => c.ofi!;
/* Lo que se guarda en sym: las claves que no son «u:» (p. ej. «s:») se conservan tal cual y las «u:» son solo las marcadas. */
const symDe = (viejo: string[] | undefined, urg: string[]): string[] | undefined => { const r = [...(viejo ?? []).filter((z) => !z.startsWith("u:")), ...urg]; return r.length ? r : undefined; };

/* Las formas de cobrar (Auto: asvK del diseño; Hogar: compuesto con los tipos de neg-hogar-listing). */
export function formas(c: Ctx, r: Rubro): [string, string, string][] {
  const E2 = c.E2;
  return r === "auto" ? [
    ["fijo", E2("Precio cerrado", "Fixed price"), E2("Lo que ve el cliente es lo que paga.", "What the client sees is what they pay.")],
    ["desde", E2("Desde · final en el estimado", "From · final in the estimate"), E2("Precio mínimo; el final va en el estimado que el cliente aprueba.", "Minimum price; the final goes in the estimate the client approves.")],
    ["cotiza", E2("Se cotiza después de verlo", "Quoted after seeing it"), E2("Pones un rango típico; el precio sale del diagnóstico.", "You set a typical range; the price comes from the diagnosis.")],
    ["diag", E2("Diagnóstico", "Diagnosis"), E2("Lo que cobras por encontrar la falla.", "What you charge to find the problem.")],
    ["goma", E2("Por goma", "Per tire"), E2("Montaje, balanceo o ponchadura.", "Mounting, balancing or flats.")],
    ["insp", E2("Inspección del estado", "State inspection"), E2("Seguridad o emisiones, con calcomanía.", "Safety or emissions, with sticker.")],
    ["lav", E2("Por tamaño de carro", "By car size"), E2("Lavado o detallado: carro, SUV o van.", "Wash or detail: car, SUV or van.")],
    ["grua", E2("Se llama · grúa", "Call · towing"), siVendePro(c, E2("El cliente te llama. Con Pro y 24 horas, también te pide auxilio desde la app.", "The client calls you. With Pro and 24-hour service, they can also request roadside help in the app."), E2("El cliente te llama.", "The client calls you."))],
  ] : [
    ["visita", E2("Visita y diagnóstico", "Visit and diagnosis"), E2("Lo que cobras por ir y ver qué pasa.", "What you charge to come and see what is wrong.")],
    ["fijo", E2("Precio cerrado", "Fixed price"), E2("Lo que ve el cliente es lo que paga.", "What the client sees is what they pay.")],
    ["hora", E2("Por hora", "Per hour"), E2("Con un mínimo de horas; los materiales van aparte.", "With a minimum of hours; materials are extra.")],
    ["area", E2("Por medida", "By size"), E2("Por pie², pie lineal, cuarto y más, con un mínimo.", "Per sq ft, linear ft, room and more, with a minimum.")],
    ["pres", E2("Presupuesto en tu casa", "Estimate at the home"), E2("Vas, mides y das el precio completo antes de empezar.", "You go, measure and give the full price before starting.")],
    ["emer", E2("Emergencia 24/7", "24/7 emergency"), E2("La salida, con el recargo incluido.", "The call-out, surcharge included.")],
    ["plan", E2("Plan", "Plan"), E2("Una visita y un cobro cada mes.", "One visit and one charge every month.")],
  ];
}
/* Las filas de Lo que vendes (Servicios · Tu herramienta · Citas). */
export function vendesOficios(c: Ctx): Fila[] {
  const { E2 } = c, X = O(c), vis = X.servicios.filter((s) => !s.oculto && s.adm == null).length, auto = X.rubro === "auto", t = X.tool;
  return [
    { icon: "wrench", t: E2("Servicios", "Services"), s: X.servicios.length ? E2(`${X.servicios.length} servicios · ${vis} en tu página`, `${X.servicios.length} services · ${vis} on your page`) : E2("Todavía no tienes servicios", "No services yet"),
      ...(X.off.svc != null ? { m: E2("PAUSADO POR TO’LATINO · NO SALE EN TU PÁGINA", "PAUSED BY TO’LATINO · NOT ON YOUR PAGE"), mFg: "var(--tl-danger)" } : {}), tag: vis && X.off.svc == null ? E2("EN TU PÁGINA", "LIVE") : null, tone: "signal", chev: true, onClick: () => c.go("mod", "servicios") },
    { icon: auto ? "wrench" : "home", t: auto ? E2("Taller y estimados", "Shop and estimates") : E2("Visitas, planes y renta", "Visits, plans and rentals"),
      s: auto ? E2(`${money(t.rate)}/h · garantía ${t.warrM ?? 12} meses · mismo día antes de las ${hL(t.cut ?? 14)}`, `${money(t.rate)}/h · ${t.warrM ?? 12}-month warranty · same day before ${hL(t.cut ?? 14)}`)
        : E2(`${money(t.rate)}/h · hasta ${t.zone ?? 20} mi · ${t.h24 ? "emergencias 24 h" : "sin emergencias"}`, `${money(t.rate)}/h · up to ${t.zone ?? 20} mi · ${t.h24 ? "24 h emergencies" : "no emergencies"}`),
      tag: E2("TU HERRAMIENTA", "YOUR TOOL"), tone: "action", chev: true, onClick: () => c.go("mod", "herramienta") },
    { icon: "calendar", t: E2("Citas", "Bookings"), s: !X.on ? E2("Apagado · tu página no recibe solicitudes en línea", "Off · your page takes no online requests") : `${X.pol.auto ? E2("Al instante", "Instant") : E2(`Tú confirmas · ~${X.pol.resp} min`, `You confirm · ~${X.pol.resp} min`)} · ${X.pol.dep ? `${E2(`depósito ${money(X.pol.dep)}`, `${money(X.pol.dep)} deposit`)}${enEspera(c, X.pol.dep)}` : E2("sin depósito", "no deposit")}`,
      ...(X.off.citas != null ? { m: E2("PAUSADAS POR TO’LATINO", "PAUSED BY TO’LATINO"), mFg: "var(--tl-danger)" } : {}), tag: X.on && X.off.citas == null ? E2("ENCENDIDO", "ON") : null, tone: "signal", chev: true, onClick: () => c.go("mod", "citas") },
  ];
}
/* H-1b (P3) · Por qué un plan que no es de una vez al mes no sale (PLAN_OFRECIDO, lib/visible-publico.ts). */
const PLAN_FUERA = (E2: Ctx["E2"]) => E2("Un plan de cada semana, de cada dos semanas, de cada tres meses, por nevada o de varias veces por semana todavía no se ofrece en la app: no sale en tu página ni se contrata. Los clientes que ya lo tienen siguen igual.", "A weekly, biweekly, quarterly, per-snowfall or several-times-a-week plan is not offered in the app yet: it does not show on your page or get signed up. Customers who already have it keep it.");
const hL = (h: number) => `${h % 12 || 12} ${h < 12 ? "AM" : "PM"}`;

/* 24 dic · Sin su punto en el mapa: qué pasa y dónde se pone. Auto, si va donde está el carro; Hogar, siempre (va a la casa del cliente). */
const notaPunto = (c: Ctx, auto: boolean): Bloque => ({ type: "note", tone: "warn", icon: "pin", t: auto ? c.E2("Te falta tu punto en el mapa. Hasta que lo pongas, lo que haces donde está el carro no se reserva y tu página dice que todavía no atiendes a domicilio.", "Your point on the map is missing. Until you add it, what you do where the car is can’t be booked and your page says you don’t do home service yet.")
  : c.E2("Te falta tu punto en el mapa. Con él sabemos quién está dentro de tu zona y te llegan las emergencias.", "Your point on the map is missing. We use it to know who is in your area and to send you emergencies."), ...(c.d.soloVer ? {} : { cta: c.E2("Dirección y mapa", "Address and map"), onCta: () => c.go("pag", "dir") }) });
/* ── Servicios: la lista (asvBlocks) ── */
export function oficiosBloques(c: Ctx): Sec {
  const { E2, es, ui } = c, X = O(c), ord = !!ui.ofOrd, vis = X.servicios.filter((s) => !s.oculto && !s.sinPrecio && !s.fuera && s.adm == null && !c.d.sinPermiso.includes(s.id) && !sinSalir(c, s.id)), nMano = X.servicios.filter((s) => esMano(s.adm)).length, nA = X.servicios.filter((s) => s.adm != null).length - nMano;
  const out: (Bloque | null)[] = [{ type: "head", eye: E2("LO QUE VENDES", "WHAT YOU SELL"), t: E2("Servicios", "Services"), s: E2("Lo que pones aquí es lo que el cliente ve en Servicios y reserva en el Booking.", "What you set here is what clients see in Services and book."), onBack: () => c.go("mod"),
    act: { l: E2("Agregar", "Add"), icon: "plus", onClick: () => c.det("of:new") } }];
  if (X.off.svc != null) out.push({ type: "note", tone: "danger", icon: "warning", t: E2(`To’Latino pausó tus Servicios: no salen en tu página. Motivo: ${X.off.svc}`, `To’Latino paused your Services: they do not show on your page. Reason: ${X.off.svc}`) });
  if (c.d.pausas.cot != null && ["NEG-AUTO", "NEG-HOGAR", "NEG-TRANS", "NEG-FIESTA"].includes(c.d.cat)) out.push({ type: "note", tone: "danger", icon: "warning", t: E2(`To’Latino pausó tus Cotizaciones: tu página no recibe pedidos de precio nuevos (pre-estimado, presupuesto o precio por escrito); lo ya pedido sigue. Motivo: ${c.d.pausas.cot}`, `To’Latino paused your Quotes: your page takes no new price requests (pre-estimate, quote or written price); existing ones continue. Reason: ${c.d.pausas.cot}`) });
  if (nMano) out.push({ type: "note", tone: "warn", icon: "clock", t: E2(...enRevision(nMano)) });
  if (nA) out.push({ type: "note", tone: "danger", icon: "ban", t: nA === 1 ? E2("1 servicio lo ocultó To’Latino: no sale en tu página.", "1 service was hidden by To’Latino: it is not on your page.") : E2(`${nA} servicios los ocultó To’Latino: no salen en tu página.`, `${nA} services were hidden by To’Latino: they are not on your page.`) });
  if (X.sinPunto && (X.rubro === "hogar" ? X.servicios.length > 0 : X.servicios.some((s) => s.a?.w === "dom"))) out.push(notaPunto(c, X.rubro === "auto"));
  const pc = X.servicios.length ? Math.round((vis.length / X.servicios.length) * 100) : 0;
  if (X.rubro === "auto") {
    const ps = vis.filter((s) => s.k !== "cotiza").map((s) => (s.k === "lav" && s.a.sz ? s.a.sz[0] : s.cents)).filter((p) => p > 0), dg = vis.find((s) => s.k === "diag"), nq = vis.filter((s) => s.k === "desde" || s.k === "cotiza").length;
    out.push({ type: "rvsum", icon: "wrench", t: E2(`${X.servicios.length} servicios`, `${X.servicios.length} services`), s: E2("Nada se hace ni se cobra sin el OK del cliente: los «desde» y «se cotiza» llevan estimado.", "Nothing is done or charged without the client’s OK: “from” and “quoted” need an estimate."),
      tag: E2(`${X.secciones.length} SECCIONES`, `${X.secciones.length} SECTIONS`), tone: "neutral", progT: E2(`${vis.length} de ${X.servicios.length} se ven en tu página`, `${vis.length} of ${X.servicios.length} show on your page`), progR: `${pc} %`, pct: `${Math.max(vis.length ? 3 : 0, pc)}%`, barC: "var(--tl-signal)",
      stats: [{ k: E2("DESDE", "FROM"), v: ps.length ? money(Math.min(...ps)) : "—", s: E2("el más barato", "the cheapest") }, { k: E2("DIAGNÓSTICO", "DIAGNOSIS"), v: dg ? (dg.cents ? money(dg.cents) : visitaCero({ gratis: dg.gratis, siNo: Number(dg.a.alt) || 0 }, es).corto) : "—", s: dg?.cents ? E2("se descuenta", "credited") : "" }, { k: E2("CON ESTIMADO", "WITH ESTIMATE"), v: String(nq), s: E2("desde o se cotiza", "from or quoted") }],
      tools: [{ l: c.lim ? E2("Ver mi página", "View my page") : E2("Ver página", "View page"), icon: "search", onClick: () => (c.lim ? c.verPagina("svc") : void window.open(`/n/${c.d.id}?tab=svc`, "_blank", "noopener")) }, { l: E2("Agregar", "Add"), icon: "plus", onClick: () => c.det("of:new") }, { l: ord ? E2("Listo", "Done") : E2("Ordenar", "Reorder"), icon: ord ? "check" : "filter", onClick: () => c.setUi({ ofOrd: !ord }) }] });
  } else {
    const vt = vis.find((s) => s.k === "visita"), emer = vis.filter((s) => s.k === "emer").length, pres = vis.filter((s) => s.k === "pres").length;
    out.push({ type: "rvsum", icon: "home", t: E2(`${X.servicios.length} servicios`, `${X.servicios.length} services`), s: E2("Precio completo antes de empezar. Si algo cambia, le preguntas primero.", "Full price before starting. If something changes, you ask first."),
      tag: E2(`${X.secciones.length} SECCIONES`, `${X.secciones.length} SECTIONS`), tone: "neutral", progT: E2(`${vis.length} de ${X.servicios.length} se ven en tu página`, `${vis.length} of ${X.servicios.length} show on your page`), progR: `${pc} %`, pct: `${Math.max(vis.length ? 3 : 0, pc)}%`, barC: "var(--tl-signal)",
      stats: [{ k: E2("VISITA", "VISIT"), v: vt ? (vt.cents ? money(vt.cents) : visitaCero({ gratis: vt.gratis }, es).corto) : "—", s: !vt?.cents ? "" : vt.a.free ? E2("gratis con el arreglo", "free with the repair") : E2("se descuenta", "credited") }, { k: E2("PRESUPUESTO", "ESTIMATE"), v: String(pres), s: E2("en su casa", "at their home") }, { k: "24/7", v: String(emer), s: E2("emergencias", "emergencies") }],
      tools: [{ l: c.lim ? E2("Ver mi página", "View my page") : E2("Ver página", "View page"), icon: "search", onClick: () => (c.lim ? c.verPagina("svc") : void window.open(`/n/${c.d.id}?tab=svc`, "_blank", "noopener")) }, { l: E2("Agregar", "Add"), icon: "plus", onClick: () => c.det("of:new") }, { l: ord ? E2("Listo", "Done") : E2("Ordenar", "Reorder"), icon: ord ? "check" : "filter", onClick: () => c.setUi({ ofOrd: !ord }) }] });
  }
  // E-1 · «Pon el precio»: los servicios que creó el alta (o que quedaron sin precio) no salen en la página hasta tener precio.
  const sinP = X.servicios.filter((s) => s.sinPrecio && s.adm == null).length;
  if (sinP) out.push({ type: "note", tone: "info", icon: "info", t: sinP === 1 ? E2("Pon el precio a 1 servicio: sin precio no sale en tu página ni se reserva.", "Set the price of 1 service: without a price it does not show on your page or get booked.") : E2(`Pon el precio a ${sinP} servicios: sin precio no salen en tu página ni se reservan.`, `Set the price of ${sinP} services: without a price they do not show on your page or get booked.`) });
  // AUT-75 · Con 24 horas, un servicio de grúa suyo sin marcar no recibe urgencias: se dice cuál es y se abre para marcarlo.
  const sU = X.tool.h24 && c.d.pro ? X.servicios.filter((s) => s.sinUrg) : [];
  if (sU.length) out.push({ type: "note", tone: "warn", icon: "info", t: sU.length === 1 ? E2(`«${sU[0]!.name.es}» no recibe urgencias: falta marcar para qué es. Ábrelo y toca las que atiende.`, `“${sU[0]!.name.en || sU[0]!.name.es}” gets no emergencies: it is missing what it is for. Open it and tap the ones it covers.`)
    : E2(`${sU.length} servicios de grúa no reciben urgencias: falta marcar para qué es cada uno. Abre cada uno y toca las que atiende.`, `${sU.length} tow services get no emergencies: they are missing what each one is for. Open each one and tap the ones it covers.`) });
  const nF = X.servicios.filter((s) => s.fuera && !s.oculto && s.adm == null).length;
  if (nF) out.push({ type: "note", tone: "info", icon: "info", t: PLAN_FUERA(E2) });
  out.push(...sugeridosBloques(c));
  const row = (s: Oficio): Fila => ({ key: s.id, ...(s.foto ? { img: `url("${s.foto}")` } : { imgIni: (s.name.es || "?").slice(0, 1).toUpperCase() }), imgW: "44px", t: s.name.es || E2("Sin nombre", "Untitled"), s: `${s.sinUrg && X.tool.h24 && c.d.pro ? `${E2("Sin urgencias", "No emergencies")} · ` : ""}${detalleL(X.rubro, s, es)}${s.sub && espNombre(X, s.sub, es) && (X.espec.length > 1 || !X.espec.some((e) => e.id === s.sub)) ? ` · ${espNombre(X, s.sub, es)}` : ""}`, r: s.sinPrecio ? undefined : precioLista(s, es),
    tag: s.adm != null ? E2(...etiquetaOculto(s.adm)) : s.sinPrecio ? E2("PON EL PRECIO", "SET THE PRICE") : s.oculto ? E2("OCULTO", "HIDDEN") : s.fuera ? E2("NO SALE TODAVÍA", "NOT SHOWN YET") : s.a.pm ? E2("EL PRECIO DEPENDE DE LA MEDIDA", "PRICE DEPENDS ON THE SIZE") : null, tone: s.adm != null ? "danger" : s.sinPrecio ? "action" : "neutral", dim: s.oculto || s.adm != null, tgOn: !s.oculto,
    // E-1 (cambio 2) · Sin precio no se muestra: el interruptor lleva a ponerle precio (el servidor tampoco lo dejaría mostrar).
    onTg: () => s.sinPrecio && s.oculto ? c.det(`of:${s.id}`) : c.guardaHorario(() => servicioVisible(c.d.id, s.id, s.oculto), s.oculto ? E2(`«${s.name.es}» ya sale en tu página.`, `“${s.name.es}” now shows on your page.`) : E2(`«${s.name.es}» oculto: no sale ni se reserva.`, `“${s.name.es}” hidden: not shown or booked.`)),
    onClick: () => c.det(`of:${s.id}`), acts: ord ? [{ l: E2("Subir", "Up"), onClick: () => c.run(() => servicioMover(c.d.id, s.id, -1)) }, { l: E2("Bajar", "Down"), onClick: () => c.run(() => servicioMover(c.d.id, s.id, 1)) }] : [], ...(!ord && s.adm == null ? faltaEspecialidad(c, s.id) ?? faltaPermiso(c, s.id) ?? {} : {}) }); // CA-7a · sin su permiso no sale: lo dice y lleva a Tus licencias
  if (!X.servicios.length) out.push({ type: "empty", icon: "wrench", t: E2("Todavía no tienes servicios", "No services yet"), s: E2("Agrega lo que haces, cómo lo cobras y cuánto tarda.", "Add what you do, how you charge and how long it takes."), cta: E2("Agregar servicio", "Add service"), onCta: () => c.det("of:new") });
  for (const sec of X.secciones) {
    const L = X.servicios.filter((s) => s.sec === sec.id);
    if (!L.length) continue;
    out.push({ type: "rows", k: `${(es ? sec.name.es : sec.name.en || sec.name.es).toUpperCase()} · ${L.length}`, link: ord ? undefined : E2("Agregar", "Add"), onLink: ord ? undefined : () => c.det(`of:new:${sec.id}`), items: L.map(row) });
  }
  return { blocks: out, ed: null };
}

/* ── Sugeridos para tu negocio (0484): lo que suele hacer cada especialidad; el negocio marca lo que hace y pone SU precio (nunca se le sugiere uno) ── */
/* Nombre de la especialidad de un servicio: la viva, o el de la subcategoría que ya no está entre las suyas (subNombres); sin nombre, nada (nunca un id). */
const espNombre = (X: OfiPanel, id: string, es: boolean) => { const n = X.espec.find((e) => e.id === id)?.name ?? X.subNombres[id]; return n ? (es ? n.es : n.en || n.es) || n.es || "" : ""; };
function sugeridosBloques(c: Ctx): Bloque[] {
  const { E2, es, ui } = c, X = O(c);
  const grupos = X.espec.filter((e) => X.sug.some((t) => t.sub === e.id));
  if (!grupos.length || X.off.svc != null) return [];
  const clave = (t: { name: { es: string }; k: string }) => claveSug(t.name.es, "svc", t.k, false), suyas = new Set(X.sug.filter((t) => X.servicios.some((s) => s.tpl === t.id)).map(clave));
  const tiene = (t: { name: { es: string }; k: string }) => suyas.has(clave(t)); // BEL-22 · el mismo servicio en dos especialidades se tiene una vez
  const pend = (id: string) => X.sug.filter((t) => t.sub === id && !tiene(t)).length;
  const out: Bloque[] = [{ type: "group", k: E2("SUGERIDOS PARA TU NEGOCIO", "SUGGESTED FOR YOUR BUSINESS") }];
  if (!grupos.some((g) => pend(g.id))) return [...out, { type: "note", tone: "ok", icon: "check", t: E2("Ya ofreces todos los servicios sugeridos de tu especialidad.", "You already offer every suggested service for your specialty.") }];
  const sel = grupos.find((g) => g.id === ui.ofSub) ?? grupos.find((g) => pend(g.id)) ?? grupos[0]!;
  if (grupos.length > 1) out.push({ type: "chips", items: grupos.map((g) => ({ l: `${es ? g.name.es : g.name.en || g.name.es} · ${pend(g.id)}`, v: sel.id === g.id ? "selected" : "filter", onClick: () => c.setUi({ ofSub: g.id, ofSugTodos: false }) })) });
  out.push({ type: "note", tone: "info", icon: "wrench", t: E2("Marca lo que haces y pon tu precio. El precio es solo tuyo: no te sugerimos ninguno.", "Pick what you do and set your price. The price is yours alone: we never suggest one.") });
  const L = X.sug.filter((t) => t.sub === sel.id), P = L.filter((t) => !tiene(t)), Y = L.filter(tiene), todos = !!ui.ofSugTodos, cab = 5;
  const kl = (k: string) => formas(c, X.rubro).find((f) => f[0] === k)?.[1] ?? k;
  const fila = (t: SugOficio, ya: boolean): Fila => ({ key: `sug${t.id}`, imgIni: (t.name.es || "?").slice(0, 1).toUpperCase(), imgW: "44px", t: es ? t.name.es : t.name.en || t.name.es, s: [kl(t.k), cuandoL({ dur: t.dur, a: t.a }, es)].filter(Boolean).join(" · "),
    ...(ya ? { tag: E2("YA LO OFRECES", "YOU ALREADY OFFER IT"), tone: "ok", dim: true, chev: false } : pidePermiso(c, t.id) ?? { tag: E2("AGREGAR", "ADD"), tone: "action", chev: true, onClick: () => c.det(`of:sug:${t.id}`) }) });
  if (!P.length) out.push({ type: "note", tone: "ok", icon: "check", t: E2("Ya ofreces todos los sugeridos de esta especialidad.", "You already offer every suggestion for this specialty.") });
  const ver = todos ? P : P.slice(0, cab);
  out.push({ type: "rows", k: `${(es ? sel.name.es : sel.name.en || sel.name.es).toUpperCase()} · ${P.length}`, items: [...ver.map((t) => fila(t, false)), ...Y.map((t) => fila(t, true))] });
  if (P.length > cab) out.push({ type: "acts", items: [{ l: todos ? E2("Ver menos", "Show less") : E2(`Ver los ${P.length} sugeridos`, `See all ${P.length} suggestions`), v: "secondary", onClick: () => c.setUi({ ofSugTodos: !todos }) }] });
  return out;
}

/* H-2 (pieza 4) · El precio de una opción: si suma o resta, y cuánto (el texto escrito). «Igual» es un +$0 que el negocio dijo; sin elegir (s vacío), todavía no tiene precio y no se
   guarda. La seña va en su botón porque el teclado de números del teléfono no trae el «−». */
type PrecioOpc = { s: "" | "0" | "+" | "-"; t: string };
const textoOpc = (p: PrecioOpc) => (p.s === "0" ? "0" : p.s && p.t.trim() ? `${p.s}${p.t.trim()}` : "");
const centsOpc = (p: PrecioOpc): number | null => { const r = leerDinero(textoOpc(p), LIM_OPCION); return r.ok ? r.v : null; };
const formaOpc = (G: readonly GrupoOpc[], sinPrecio = false): GrupoForm<PrecioOpc>[] => G.map((g) => ({ t: g.t.es, tEn: g.t.en, o: g.o.map((o) => ({ n: o.n.es, nEn: o.n.en, m: o.m,
  p: sinPrecio ? { s: "", t: "" } : o.p ? { s: o.p > 0 ? "+" : "-", t: textoDeCentavos(Math.abs(o.p)) } : { s: "0", t: "" } })) }));

/* Lo primero que le falta a las opciones para guardarse (el servidor vuelve a mirarlo todo: opcionesDeOficio). */
function faltaOpc(G: readonly GrupoForm<PrecioOpc>[], gratis: boolean, E2: Ctx["E2"]): string | null {
  for (const g of G) {
    if (!g.t.trim()) return E2("qué elige el cliente en cada grupo", "what the client picks in each group");
    if (g.o.some((o) => !o.n.trim())) return E2(`el nombre de cada opción de «${g.t}»`, `the name of each option in “${g.t}”`);
    if (!gratis && g.o.some((o) => centsOpc(o.p) === null)) return E2(`el precio de cada opción de «${g.t}»`, `the price of each option in “${g.t}”`);
  }
  return null;
}
/* ── Un servicio (asvDet) ── */
type FOf = { name: string; en: string; desc: string; descEn: string; sec: string; newSec: string; k: string; price: string; dur: number; dias: boolean; days: [number, number]; w: string; walk: boolean; per: string;
  cred: boolean; alt: string; free: boolean; gratis: boolean; mh: number; u: Medida | ""; min: string; sur: string; fr: string; rng: [string, string]; sz: [string, string, string]; inc: string[][]; no: string[][]; x: { n: string; en: string; p: string; m: number }[]; urg: string[]; foto: string | null; visible: boolean; sub: string; tpl: string; opts: GrupoForm<PrecioOpc>[] };
export function oficioDetalle(c: Ctx, id: string): Sec {
  const { E2, es, ui } = c, X = O(c), auto = X.rubro === "auto", isNew = id === "new" || id.startsWith("new:") || id.startsWith("sug:"), s0 = X.servicios.find((x) => x.id === id), tp = id.startsWith("sug:") ? X.sug.find((t) => t.id === id.slice(4)) : undefined, back = () => c.closeDet();
  if ((!isNew && !s0) || (id.startsWith("sug:") && !tp)) return { blocks: [{ type: "head", t: E2("Ya no está", "No longer here"), onBack: back }], ed: null };
  const lavB = auto && X.servicios.some((s) => s.k === "lav"), domB = auto && X.servicios.some((s) => s.a.w === "dom"), gruaB = auto && X.servicios.some((s) => s.k === "grua");
  const a0: Attrs = s0?.a ?? tp?.a ?? {}, perf = (sb: string) => X.perfiles[sb];
  // Un servicio sugerido llega lleno (nombre, descripción, forma de cobrar, tiempo y dónde se hace) y SIN precio: lo pone el negocio.
  const src = s0 ?? (tp ? { name: tp.name, desc: tp.desc, k: tp.k, cents: 0, dur: tp.dur, foto: null, oculto: false, sec: null, sub: tp.sub, tpl: tp.id } : undefined);
  // H-2 (pieza 4) · Un sugerido de Hogar llega con la sección de su plantilla: la que el negocio ya tenga con ese nombre, o una nueva. Así la lista sale ordenada.
  const secT = !auto && tp?.sec ? X.secciones.find((z) => z.name.es.trim().toLowerCase() === tp.sec!.es.trim().toLowerCase()) : undefined, secN = !auto && tp?.sec && !secT ? tp.sec.es.slice(0, 30) : null;
  const base: FOf = src ? {
    name: src.name.es, en: src.name.en, desc: src.desc.es, descEn: src.desc.en, sec: s0 ? s0.sec ?? "" : secT ? secT.id : secN ? "" : X.secciones[0]?.id ?? "", newSec: secN ?? (!s0 && !X.secciones.length ? "Taller" : ""), opts: formaOpc(s0?.opts ?? []), k: src.k, price: dol(src.cents), dur: src.dur ?? 60, dias: !!a0.days, days: a0.days ?? [1, 2], w: a0.w ?? "espera", walk: !!a0.walk, per: a0.per ?? "",
    cred: !!a0.cred, alt: dol(a0.alt), free: !!a0.free, gratis: !!s0?.gratis, mh: a0.mh ?? 1, u: a0.u ?? "", min: dol(a0.min), sur: dol(a0.sur), fr: a0.fr ?? "mes", rng: [dol(a0.rng?.[0]), dol(a0.rng?.[1])], sz: [dol(a0.sz?.[0]), dol(a0.sz?.[1]), dol(a0.sz?.[2])],
    inc: (a0.inc ?? []).map((z) => [z.es, z.en]), no: (a0.no ?? []).map((z) => [z.es, z.en]), x: (a0.x ?? []).map((z) => ({ n: z.n.es, en: z.n.en, p: dol(z.p), m: z.m })), urg: (a0.sym ?? []).filter((z) => z.startsWith("u:")), foto: src.foto, visible: !src.oculto || !!(s0 && s0.sinPrecio), sub: src.sub ?? "", tpl: src.tpl ?? "",
  } : { name: "", en: "", desc: "", descEn: "", sec: id.startsWith("new:") ? id.slice(4) : X.secciones[0]?.id ?? "", newSec: X.secciones.length ? "" : auto ? "Taller" : E2("Servicios", "Services"), k: auto ? (lavB ? "lav" : "fijo") : "visita", price: auto ? "50" : "89",
    dur: 60, dias: false, days: [1, 2], w: domB ? "dom" : "espera", walk: false, per: "", cred: !auto, alt: "", free: false, gratis: false, mh: 1, u: "", min: "", sur: "", fr: "mes", rng: auto ? ["500", "900"] : ["", ""], sz: ["20", "25", "30"], inc: [], no: [], x: [], urg: [], foto: null, visible: true, opts: [],
    sub: X.espec.find((e) => perf(e.id))?.id ?? "", tpl: "" };
  if (!base.sub) base.sub = "";
  if (isNew && !tp && base.sub && !perf(base.sub)!.kinds.includes(base.k)) base.k = perf(base.sub)!.kinds[0]!;
  const F = c.form<FOf>(`det:of:${id}`, base), d = F.d, setF = F.set, out: (Bloque | null)[] = [];
  const mano = notaMano(s0?.adm); // 1146 · en revisión por lo que dice su nombre: con cómo seguir
  if (mano) out.push({ type: "note", tone: "warn", icon: "clock", t: E2(mano.es, mano.en) });
  else if (s0?.adm != null) out.push({ type: "note", tone: "danger", icon: "ban", t: E2(`To’Latino ocultó este servicio: no sale en tu página. Motivo: ${s0.adm}`, `To’Latino hid this service: it is not on your page. Reason: ${s0.adm}`) });
  const secName = X.secciones.find((s) => s.id === d.sec)?.name.es ?? d.newSec;
  out.push({ type: "head", eye: `${E2("SERVICIO", "SERVICE")}${secName ? ` · ${secName.toUpperCase()}` : ""}${d.sub && espNombre(X, d.sub, es) && (X.espec.length > 1 || !X.espec.some((e) => e.id === d.sub)) ? ` · ${espNombre(X, d.sub, es).toUpperCase()}` : ""}`, t: isNew ? (d.tpl ? d.name || E2("Nuevo servicio", "New service") : E2("Nuevo servicio", "New service")) : s0!.name.es,
    s: isNew ? (d.tpl ? E2("Ya viene lleno: pon tu precio y guarda.", "It comes filled in: set your price and save.") : E2("Con nombre, cómo lo cobras y el tiempo ya se puede reservar.", "Name, how you charge and the time are enough to book.")) : undefined, onBack: back });
  out.push({ type: "photos", k: E2("FOTO · LA VE EL CLIENTE EN SERVICIOS Y AL RESERVAR", "PHOTO · CLIENTS SEE IT IN SERVICES AND WHEN BOOKING"), count: `${d.foto ? 1 : 0}/1`, cols: 3, items: d.foto ? [{ key: d.foto, bg: `url("${d.foto}")`, onClick: () => setF({ foto: null }) }] : [],
    addL: E2("Subir foto", "Upload photo"), onAdd: d.foto ? undefined : () => c.pickFiles(false, async (fs) => { const r = await subirFoto(fotoDe("item", fs[0]!)); if (r.ok && r.url) setF({ foto: r.url }); else c.toast(r.mensaje ? r.mensaje[es ? "es" : "en"] : E2("No se pudo subir la foto.", "Couldn’t upload the photo.")); }) });
  const gal = c.d.fotos.map((x) => x.url);
  if (gal.length && !d.foto) { out.push({ type: "acts", items: [{ l: ui.ofGal ? E2("Cerrar tu galería", "Close your gallery") : E2("Elegir de tu galería", "Pick from your gallery"), icon: "image", onClick: () => c.setUi({ ofGal: !ui.ofGal }) }] });
    if (ui.ofGal) out.push({ type: "photos", cols: 4, items: gal.slice(0, 12).map((ph) => ({ key: ph, bg: `url("${ph}")`, onClick: () => { setF({ foto: ph }); c.setUi({ ofGal: false }); } })) }); }
  const fld = (k: string, val: string, set: (v: string) => void, max: number, ph?: string, area?: boolean): Bloque => ({ type: "field", k, val, area, rows: 2, max, ph, count: `${val.length}/${max}`, onChange: (v) => set(v.slice(0, max)) });
  const usd = (k: string, val: string, set: (v: string) => void, help?: string, ph?: string): Bloque => cajaDinero(E2, { k, val, cero: true, help, ph: ph ?? "0", onChange: set });
  out.push({ type: "group", k: E2("NOMBRE Y DESCRIPCIÓN", "NAME AND DESCRIPTION") }, fld(E2("NOMBRE", "NAME"), d.name, (v) => setF({ name: v }), 50, auto ? E2("Ej. Cambio de aceite", "e.g. Oil change") : E2("Ej. Cambiar grifo", "e.g. Replace faucet")),
    fld(E2("QUÉ SE HACE · OPCIONAL", "WHAT IS DONE · OPTIONAL"), d.desc, (v) => setF({ desc: v }), 140, auto ? E2("Ej. Hasta 5 cuartos, filtro nuevo y revisión de 20 puntos", "e.g. Up to 5 quarts, new filter and 20-point check") : E2("Ej. Cocina o baño. Llevamos el grifo o pones el tuyo.", "e.g. Kitchen or bathroom. We bring one or use yours."), true));
  const marcas = marcasDichas(s0?.marcas, es);
  if (marcas.length) out.push({ type: "note", tone: "info", icon: "info", t: `${E2("Tu página dice de este trabajo: ", "Your page says about this job: ")}${marcas.join(" · ")}. ${E2("Sale del tipo de trabajo; no es una comprobación de tu negocio.", "It comes from the kind of job; it is not a check of your business.")}` });
  const nueva = !X.secciones.some((s) => s.id === d.sec);
  out.push({ type: "group", k: E2("SECCIÓN", "SECTION") }, { type: "chips", items: [...X.secciones.map((s) => ({ l: s.name.es, v: d.sec === s.id ? "selected" : "filter", onClick: () => setF({ sec: s.id, newSec: "" }) })), { l: `+ ${E2("Nueva", "New")}`, v: nueva ? "selected" : "filter", onClick: () => setF({ sec: "", newSec: d.newSec }) }] });
  if (nueva) out.push(fld(E2("NUEVA SECCIÓN", "NEW SECTION"), d.newSec, (v) => setF({ newSec: v }), 30, auto ? E2("Ej. Suspensión, Eléctrico", "e.g. Suspension, Electrical") : E2("Ej. Plomería, Calentadores", "e.g. Plumbing, Water heaters")));
  // De qué especialidad es (solo un servicio propio que no la tiene: la guardada no se cambia, CA-7a P2; el sugerido ya trae la suya) y, si la especialidad tiene perfil, solo sus formas de cobrar.
  if (!d.tpl && !s0?.sub && X.espec.length > 1) out.push({ type: "group", k: E2("DE QUÉ ESPECIALIDAD ES", "WHICH SPECIALTY IT IS") }, { type: "chips", items: X.espec.map((e) => ({ l: es ? e.name.es : e.name.en || e.name.es, v: d.sub === e.id ? "selected" : "filter",
    onClick: () => { const pf = perf(e.id); setF({ sub: e.id, ...(pf && !pf.kinds.includes(d.k) ? { k: pf.kinds[0]! } : {}) }); } })) });
  // Cómo lo cobras (en Auto, el lavado y la grúa solo si el negocio ya los hace, como el diseño).
  const pf = d.sub ? perf(d.sub) : undefined;
  // GUA-1 · Dónde se hace: solo lo que el servidor va a guardar (la regla de su especialidad). `queda` es lo que se ve, lo que se manda y lo que se guarda.
  const ubic = !auto || !d.sub ? undefined : s0 && s0.sub === d.sub ? s0.ubic : pf?.ask.ubic, queda = dondeQueda(ubic, d.w);
  // «Solo sin cita» es «el cliente llega y espera turno»: donde el que va es el negocio no existe (el servidor tampoco lo guarda).
  const sinCita = d.walk && d.k !== "grua" && queda !== "dom", dejaSinCita = auto && d.k !== "grua" && queda === "dom" && !!s0?.a.walk;
  const guardado = auto && s0 && s0.k !== "grua" ? s0.a.w ?? "espera" : null, seMueve = d.k !== "grua" && !!guardado && guardado !== "call" && !dondePermitido(ubic).includes(guardado);
  const KS = formas(c, X.rubro).filter(([k]) => k === d.k || (pf ? pf.kinds.includes(k) : !auto || (k === "lav" ? lavB : k === "grua" ? gruaB : !lavB || k === "fijo")));
  out.push({ type: "group", k: E2("CÓMO LO COBRAS", "HOW YOU CHARGE") }, { type: "rows", items: KS.map(([k, l, s2]) => { const pick = () => setF({ k, ...(k === "grua" ? { w: "call", walk: false } : d.w === "call" ? { w: "espera" } : {}) }); return { t: l, s: s2, compact: true, chev: false, onClick: pick, sel: { on: d.k === k, onClick: pick } }; }) });
  if (d.k === "cotiza" || d.k === "pres") out.push(usd(E2("SUELE SALIR DESDE", "USUALLY FROM"), d.rng[0], (v) => setF({ rng: [v, d.rng[1]] }), d.k === "cotiza" ? E2("El rango que ve el cliente antes del diagnóstico.", "The range clients see before the diagnosis.") : E2("Opcional: el rango que ve el cliente antes de que vayas.", "Optional: the range clients see before you go.")), usd(E2("HASTA", "UP TO"), d.rng[1], (v) => setF({ rng: [d.rng[0], v] })));
  if (d.k === "lav") ([E2("CARRO", "CAR"), E2("SUV O PICKUP", "SUV OR PICKUP"), E2("VAN O 3 FILAS", "VAN OR 3 ROWS")] as string[]).forEach((l, i) => out.push(usd(l, d.sz[i]!, (v) => { const z = [...d.sz] as FOf["sz"]; z[i] = v; setF({ sz: z }); }, i ? undefined : E2("El cliente ve el precio de su tamaño.", "Clients see the price for their size."))));
  // CZ · «Gratis» lo marca el dueño (las formas de GRATIS_K): un $0 a secas del catálogo no sale. Thumbtack y Angi: el profesional declara «presupuesto gratis».
  const conG = puedeGratis(X.rubro, d.k), gratis = conG && d.gratis;
  if (d.k !== "cotiza" && d.k !== "lav" && !gratis) {
    const pl = d.k === "desde" ? E2("DESDE", "FROM") : d.k === "diag" ? E2("PRECIO DEL DIAGNÓSTICO", "DIAGNOSIS PRICE") : d.k === "grua" ? E2("REMOLQUE HASTA 10 MILLAS", "TOW UP TO 10 MILES") : d.k === "visita" ? E2("PRECIO DE LA VISITA", "VISIT PRICE")
      : d.k === "hora" ? E2("PRECIO POR HORA", "PRICE PER HOUR") : d.k === "area" ? (d.u ? E2(`PRECIO POR ${unidadL(true)[d.u].toUpperCase()}`, `PRICE PER ${unidadL(false)[d.u].toUpperCase()}`) : E2("PRECIO POR UNIDAD", "PRICE PER UNIT")) : d.k === "pres" ? (conG && d.sub ? E2("LA VISITA PARA MEDIR", "THE MEASURING VISIT") : E2("LA VISITA PARA MEDIR · 0 = SIN CARGO", "THE MEASURING VISIT · 0 = NO CHARGE")) : d.k === "emer" ? E2("LA SALIDA", "THE CALL-OUT") : d.k === "plan" ? E2("PRECIO DEL PLAN", "PLAN PRICE") : E2("PRECIO", "PRICE");
    const ph = d.k === "desde" ? E2("El mínimo. Lo que salga de más va en el estimado y el cliente lo aprueba.", "The minimum. Anything more goes in the estimate for the client to approve.") : d.k === "diag" && !cts(d.price) ? E2("En 0 es gratis si hace el arreglo contigo.", "At 0 it is free if they do the repair with you.")
      : (d.k === "visita" || d.k === "pres") && !cts(d.price) && X.pol.dep ? E2("Tu depósito se cobra igual al reservar y vuelve entero si no aprueba nada.", "Your deposit is still charged at booking and fully refunded if they approve nothing.") : undefined;
    out.push(usd(pl, d.price, (v) => setF({ price: v }), ph));
  }
  if (conG) out.push({ type: "rows", items: [{ icon: "check", t: E2("Gratis", "Free"), s: d.gratis ? E2("Tu página dice «Gratis» y se reserva sin depósito.", "Your page says “Free” and it is booked with no deposit.") : !d.sub ? E2("Márcalo si no cobras nada: se reserva sin depósito.", "Turn it on if you charge nothing: it is booked with no deposit.") : E2("Apagado: pon tu precio para que salga en tu página.", "Off: set your price so it shows on your page."), tgOn: d.gratis, onTg: () => setF(d.gratis ? { gratis: false } : { gratis: true, price: "", alt: "", per: "", opts: d.opts.map((g) => ({ ...g, o: g.o.map((o) => ({ ...o, p: { s: "0", t: "" } as PrecioOpc })) })) }) }] });
  // 22 dic (D2) · El diagnóstico y la visita se descuentan siempre: es una regla fija (seDescuenta), no un interruptor. Con «gratis si hacen el arreglo contigo» no hay mínimo y lo dice su fila.
  if (seDescuenta(d.k) && !gratis && cts(d.price) && !(d.k === "visita" && d.free)) out.push({ type: "rows", items: [{ icon: "lock", ibg: "rgba(11,14,18,.06)", ifg: "var(--tl-ink)", chev: false, t: d.k === "diag" ? E2("El diagnóstico se descuenta", "The diagnosis is credited") : E2("La visita se descuenta", "The visit is credited"), s: d.k === "diag" ? E2("Siempre que el cliente apruebe algo. Lo mínimo que paga es el diagnóstico. No se apaga.", "Whenever the customer approves something. The minimum they pay is the diagnosis. Always on.") : E2("Siempre que el cliente apruebe algo. Lo mínimo que paga es la visita. No se apaga.", "Whenever the customer approves something. The minimum they pay is the visit. Always on.") }] });
  if (d.k === "visita" && !gratis && cts(d.price)) out.push({ type: "rows", items: [{ icon: "check", t: E2("Gratis si hacen el arreglo contigo", "Free if they do the repair with you"), s: d.free ? E2("Si aprueba algo, no paga la visita, cueste lo que cueste el arreglo. Si no, la paga completa.", "If they approve something, they do not pay for the visit, whatever the work costs. Otherwise, they pay it in full.") : E2("Apagado.", "Off."), tgOn: d.free, onTg: () => setF({ free: !d.free }) }] });
  if (d.k === "diag" && !gratis && !cts(d.price)) out.push(usd(E2("SI NO HACE EL ARREGLO CONTIGO", "IF THEY DO NOT DO THE REPAIR WITH YOU"), d.alt, (v) => setF({ alt: v })));
  if (auto && !gratis && ["fijo", "desde", "goma"].includes(d.k)) out.push({ type: "chips", k: E2("EL PRECIO ES", "THE PRICE IS"), items: ([["", E2("Por el trabajo", "Per job")], ["eje", E2("Por eje", "Per axle")], ["goma", E2("Por goma", "Per tire")], ["sensor", E2("Por sensor", "Per sensor")]] as [string, string][]).map(([k, l]) => ({ l, v: d.per === k ? "selected" : "filter", onClick: () => setF({ per: k }) })) });
  // C-2b · «precio según la medida» (a.pm): el servicio no se reserva directo; el cliente pregunta el precio y tú respondes por llanta. Se conserva al guardar (el servidor lo vuelve a decidir).
  const porGoma = d.k === "goma" ? !d.per || d.per === "goma" : d.per === "goma";
  if (auto && a0.pm && ["fijo", "desde", "goma"].includes(d.k) && porGoma) out.push({ type: "note", tone: "ok", icon: "info", t: E2("El precio depende de la medida: el cliente te pregunta con su medida y cantidad, y tú respondes el precio por llanta instalada.", "The price depends on the tire size: the customer asks with their size and quantity, and you reply with the price per installed tire.") });
  else if (auto && a0.pm) out.push({ type: "note", tone: "warn", icon: "info", t: E2("Al guardar, el precio deja de depender de la medida: eso solo vale en un precio por goma.", "When you save, the price no longer depends on the tire size: that only applies to a per-tire price.") });
  if (d.k === "hora") out.push({ type: "step", t: E2("Mínimo de horas", "Minimum hours"), s: E2("Lo que cobras aunque termines antes.", "What you charge even if you finish earlier."), v: `${d.mh} h`, onM: () => setF({ mh: Math.max(1, d.mh - 1) }), onP: () => setF({ mh: Math.min(8, d.mh + 1) }) });
  if (d.k === "area") out.push({ type: "chips", k: E2("POR", "PER"), help: d.u === "salida" ? E2("Cada salida de aire. Para tomas, luces o salidas de red, elige «punto».", "Each air vent. For outlets, lights or network jacks, pick “outlet or light”.") : d.u ? unidadNota(d.u, es)?.larga : E2("Elige la unidad: es lo que el cliente ve junto al precio.", "Pick the unit: it is what clients see next to the price."), items: (Object.entries(unidadL(es)) as [Medida, string][]).map(([k, l]) => ({ l, v: d.u === k ? "selected" : "filter", onClick: () => setF({ u: k }) })) }, usd(E2("MÍNIMO · OPCIONAL", "MINIMUM · OPTIONAL"), d.min, (v) => setF({ min: v })));
  if (d.k === "emer") out.push(usd(E2("RECARGO INCLUIDO · OPCIONAL", "SURCHARGE INCLUDED · OPTIONAL"), d.sur, (v) => setF({ sur: v }), E2("El cliente ve que la salida ya lo incluye.", "Clients see the call-out already includes it.")));
  // H-1b (P3) · Un plan es de una visita y un cobro cada mes. Otra frecuencia solo sale si este plan ya la tenía (no se puede poner de nuevo).
  if (d.k === "plan" && (a0.fr ?? "mes") !== "mes") out.push({ type: "chips", k: E2("SE COBRA", "BILLED"), items: ([["mes", E2("Cada mes", "Monthly")], [a0.fr!, { temp: E2("Por temporada", "Per season"), semana: E2("Cada semana", "Every week"), quincena: E2("Cada dos semanas", "Every two weeks"), nevada: E2("Por nevada", "Per snowfall") }[a0.fr as "temp"]]] as [string, string][]).map(([k, l]) => ({ l, v: d.fr === k ? "selected" : "filter", onClick: () => setF({ fr: k }) })) });
  if (d.k === "plan") out.push({ type: "note", tone: "info", icon: "info", t: s0?.fuera && d.fr === (a0.fr ?? "mes") ? PLAN_FUERA(E2) : d.fr === "temp" ? E2("Sale en tu página con «Llamar»: el cliente no lo contrata en la app.", "It shows on your page with “Call”: clients do not sign up in the app.") : E2("El cliente lo contrata en la app: una visita y un cobro cada mes.", "Clients sign up in the app: one visit and one charge every month.") });
  if (auto && d.k === "grua") out.push({ type: "chips", k: E2("QUÉ URGENCIAS ATIENDES", "WHICH ROADSIDE JOBS YOU TAKE"), help: E2("Marca para qué es este servicio. Sin marcar, no te llegan urgencias con él, salvo que lo hayas escrito tú, sea el único de grúa de su especialidad y esa especialidad sea de una sola urgencia.", "Mark what this service is for. Unmarked, you get no emergencies with it, unless you wrote it yourself, it is your only tow service in its specialty and that specialty covers a single emergency."),
    items: X.urgAuto.map((t) => { const on = d.urg.includes(t.k); return { l: es ? t.es : t.en, v: on ? "selected" : "filter", onClick: () => setF({ urg: on ? d.urg.filter((y) => y !== t.k) : [...d.urg, t.k] }) }; }) });
  if (d.k !== "grua") {
    const MS = [15, 20, 30, 45, 60, 90, 120, 180, 240];
    out.push({ type: "group", k: E2("TIEMPO", "TIME") }, { type: "chips", items: ([[false, E2("En minutos u horas", "Minutes or hours")], [true, E2("En días", "In days")]] as [boolean, string][]).map(([k, l]) => ({ l, v: d.dias === k ? "selected" : "filter", onClick: () => setF({ dias: k }) })) });
    if (d.dias) out.push({ type: "step", t: E2("Desde", "From"), s: auto ? E2("Días hábiles en el taller.", "Business days at the shop.") : E2("Días de trabajo en la casa.", "Work days at the home."), v: `${d.days[0]} ${E2("días", "days")}`, onM: () => setF({ days: [Math.max(1, d.days[0] - 1), d.days[1]] }), onP: () => setF({ days: [Math.min(30, d.days[0] + 1), Math.max(d.days[1], Math.min(30, d.days[0] + 1))] }) },
      { type: "step", t: E2("Hasta", "Up to"), v: `${d.days[1]} ${E2("días", "days")}`, onM: () => setF({ days: [Math.min(d.days[0], Math.max(1, d.days[1] - 1)), Math.max(1, d.days[1] - 1)] }), onP: () => setF({ days: [d.days[0], Math.min(30, d.days[1] + 1)] }) });
    else {
      out.push({ type: "chips", k: E2("DURA", "TAKES"), items: [...MS.map((n) => ({ l: n < 60 ? `${n} min` : `${n / 60} h`, v: d.dur === n ? "selected" : "filter", onClick: () => setF({ dur: n }) })), { l: E2("Otro", "Other"), v: MS.includes(d.dur) ? "filter" : "selected", onClick: () => setF({ dur: MS.includes(d.dur) ? Math.min(600, d.dur + 5) : d.dur }) }] });
      if (!MS.includes(d.dur)) out.push({ type: "step", t: E2("Minutos", "Minutes"), v: `${d.dur} min`, onM: () => setF({ dur: Math.max(5, d.dur - 5) }), onP: () => setF({ dur: Math.min(600, d.dur + 5) }) });
    }
    if (auto) {
      const WS: Record<Donde, string> = { espera: E2("Espera en el taller", "Waits at the shop"), deja: E2("Lo deja", "Drops it off"), ambos: E2("Elige: espera o lo deja", "Chooses: wait or drop off"), dom: E2("Vas donde está el carro", "You go to the car") };
      // Sin regla en su especialidad, «a domicilio» sale solo si el negocio ya lo hace (como el diseño).
      const hay = dondePermitido(ubic).filter((k) => k !== "dom" || !!ubic || domB || d.w === "dom");
      const porQue = ubic === "req" ? E2("Esta especialidad siempre va donde está el carro: no hay otra opción.", "This specialty always goes to where the car is: there is no other option.")
        : ubic === "no" && (domB || guardado === "dom") ? E2("Esta especialidad no se hace a domicilio.", "This specialty is not done at the customer's location.") : undefined;
      out.push({ type: "chips", k: E2("EL CLIENTE", "THE CLIENT"), items: hay.map((k) => ({ l: WS[k], v: queda === k ? "selected" : "filter", onClick: () => setF({ w: k }) })) },
        ...(porQue ? [{ type: "note", tone: "info", icon: "info", t: porQue } as Bloque] : []),
        ...(seMueve ? [{ type: "note", tone: "warn", icon: "info", t: E2(`Hoy está guardado como «${WS[guardado as Donde]}». Al guardar queda «${WS[queda]}».`, `It is saved today as “${WS[guardado as Donde]}”. When you save it becomes “${WS[queda]}”.`) } as Bloque] : []),
        ...(queda === "dom" && X.sinPunto ? [notaPunto(c, true)] : []),
        queda === "dom" ? (dejaSinCita ? { type: "note", tone: "warn", icon: "info", t: E2("Estaba en «Solo sin cita». Como vas donde está el carro, al guardar se reserva con Booking.", "It was set to “Walk-in only”. Since you go to the car, once saved it is booked with Booking.") } : null)
          : { type: "rows", items: [{ icon: "clock", t: E2("Solo sin cita", "Walk-in only"), s: d.walk ? E2("No sale el Booking: el cliente llega y espera turno.", "No Booking: the client comes in and waits.") : E2("Apagado: se reserva con Booking.", "Off: it is booked with Booking."), tgOn: d.walk, onTg: () => setF({ walk: !d.walk }) }] });
    }
  }
  const lst = (key: "inc" | "no", k: string, ph: string, max: number) => {
    const L = d[key];
    out.push({ type: "group", k });
    L.forEach((z, i) => out.push(fld(`${E2("LÍNEA ", "LINE ")}${i + 1}`, z[0] ?? "", (v) => { const a = L.map((q) => [...q]); a[i] = [v, a[i]![1] ?? ""]; setF({ [key]: a } as Partial<FOf>); }, 90, ph)));
    out.push({ type: "acts", items: [L.length < max ? { l: E2("Agregar línea", "Add line"), icon: "plus", onClick: () => setF({ [key]: [...L, ["", ""]] } as Partial<FOf>) } : null, L.length ? { l: E2("Quitar la última", "Remove the last one"), v: "secondary", icon: "trash", onClick: () => setF({ [key]: L.slice(0, -1) } as Partial<FOf>) } : null].filter(Boolean) as never });
  };
  lst("inc", E2("INCLUYE · OPCIONAL", "INCLUDES · OPTIONAL"), auto ? E2("Ej. Filtro nuevo", "e.g. New filter") : E2("Ej. Revisión con cámara si hace falta", "e.g. Camera check if needed"), 5);
  lst("no", E2("NO INCLUYE · OPCIONAL", "NOT INCLUDED · OPTIONAL"), auto ? E2("Ej. Discos gastados: en el estimado", "e.g. Worn rotors: in the estimate") : E2("Ej. Llaves de paso: $45 cada una, con tu OK", "e.g. Shutoff valves: $45 each, with your OK"), 4);
  if ((d.k === "grua" || d.k === "plan") && d.x.some((z) => z.n.trim())) out.push({ type: "note", tone: "warn", icon: "info", t: E2("Los extras no van con esta forma de cobrar: al guardar se quitan.", "Add-ons do not go with this way of charging: they are removed when you save.") });
  if (d.k !== "grua" && d.k !== "plan") {
    out.push({ type: "group", k: E2("EXTRAS · EL CLIENTE LOS SUMA AL RESERVAR", "EXTRAS · CLIENTS ADD THEM WHEN BOOKING") });
    d.x.forEach((z, i) => { const set = (p: Partial<FOf["x"][number]>) => setF({ x: d.x.map((q, j) => (j === i ? { ...q, ...p } : q)) });
      out.push(fld(`${E2("EXTRA ", "EXTRA ")}${i + 1}`, z.n, (v) => set({ n: v }), 50, auto ? E2("Ej. Rotación de gomas", "e.g. Tire rotation") : E2("Ej. Llave de paso nueva", "e.g. New shutoff valve")), usd(E2("SE SUMA", "ADDS"), z.p, (v) => set({ p: v })),
        { type: "step", t: E2("Tiempo de más", "Extra time"), v: `${z.m} min`, onM: () => set({ m: Math.max(0, z.m - 5) }), onP: () => set({ m: Math.min(240, z.m + 5) }) }); });
    out.push({ type: "acts", items: [d.x.length < 6 ? { l: E2("Agregar extra", "Add extra"), icon: "plus", onClick: () => setF({ x: [...d.x, { n: "", en: "", p: "10", m: 10 }] }) } : null, d.x.length ? { l: E2("Quitar el último", "Remove the last one"), v: "secondary", icon: "trash", onClick: () => setF({ x: d.x.slice(0, -1) }) } : null].filter(Boolean) as never });
  }
  // H-2 (pieza 4) · Las opciones, con el editor de Belleza. En Auto, solo el servicio que ya las tiene. Las de la plantilla se ofrecen aparte, sin precio: no entran hasta que el negocio
  // las agrega y dice si cada una vale igual, suma o resta.
  // En un presupuesto las opciones describen el trabajo y no llevan precio (opcionSinPrecio), como en lo gratis.
  const sinP = gratis || opcionSinPrecio(d.k);
  const conOpc = auto ? !!s0?.opts.length && llevaOpciones(d.k) : llevaOpciones(d.k), svcU = { k: d.k, a: { u: d.u || undefined, per: (d.per || undefined) as Attrs["per"], mh: d.mh, min: cts(d.min) } as Attrs }, porU = porUnidadL(svcU, es);
  if (conOpc) {
    out.push(...editorOpciones<PrecioOpc>(E2, { G: d.opts, setG: (g) => setF({ opts: g }), nuevo: { s: "", t: "" }, letras: OPC_OFICIO.letras, sinInglesViejo: true,
      vacio: auto ? E2("Para cuando el precio o el tiempo cambian: tipo de aceite, delantero o trasero. El cliente elige una al reservar.", "For when the price or time changes: oil type, front or rear. The client picks one when booking.")
        : E2("Para cuando el precio o el tiempo cambian: tamaño, material, con o sin retirar lo viejo. El cliente elige una al reservar.", "For when the price or time changes: size, material, with or without removing the old one. The client picks one when booking."),
      ej: auto ? { grupo: E2("Ej. Tipo de aceite", "e.g. Oil type"), una: E2("Ej. Convencional", "e.g. Conventional"), otra: E2("Ej. Sintético", "e.g. Synthetic") }
        : { grupo: E2("Ej. Tamaño", "e.g. Size"), una: E2("Ej. 40 galones", "e.g. 40 gallons"), otra: E2("Ej. 50 galones", "e.g. 50 gallons") },
      precioL: (p) => { const v = sinP ? 0 : centsOpc(p); return v === null ? E2(" (sin precio)", " (no price)") : v ? ` ${precioOpcionL(svcU, v, es)}` : ""; },
      precio: (o, pon) => (sinP ? [] : [
        { type: "chips", k: `${E2("CAMBIA EL PRECIO", "PRICE CHANGE")}${porU ? ` · ${porU.toUpperCase()}` : ""}`, items: ([["0", E2("Igual", "Same")], ["+", E2("Suma", "Adds")], ["-", E2("Resta", "Takes off")]] as [PrecioOpc["s"], string][]).map(([k, l]) => ({ l, v: o.p.s === k ? "selected" : "filter", onClick: () => pon({ s: k, t: k === "0" ? "" : o.p.t }) })) },
        ...(o.p.s === "+" || o.p.s === "-" ? [cajaDinero(E2, { k: `${o.p.s === "+" ? E2("CUÁNTO SUMA", "HOW MUCH IT ADDS") : E2("CUÁNTO RESTA", "HOW MUCH IT TAKES OFF")}${porU ? ` · ${porU.toUpperCase()}` : ""}`, val: o.p.t, onChange: (v) => pon({ s: o.p.s, t: v }), min: 0, max: o.p.s === "+" ? OPC_OFICIO.pMax : -OPC_OFICIO.pMin, cero: false, ph: "0" })] : []),
      ]) }));
    if (opcionSinPrecio(d.k) && d.opts.length) out.push({ type: "note", tone: "info", icon: "info", t: E2("En un presupuesto las opciones no cambian el precio: te dicen cómo es el trabajo. El precio lo pones tú en la respuesta.", "In an estimate, options do not change the price: they tell you what the job is like. You set the price in your reply.") });
    const ej = porU ? ejemploOpcion({ ...svcU, cents: cts(d.price) }, d.opts.map((g) => ({ o: g.o.map((o) => ({ n: o.n || E2("tu opción", "your option"), p: centsOpc(o.p) ?? 0 })) })), es) : null;
    if (porU && d.opts.length) out.push({ type: "note", tone: "info", icon: "info", t: `${E2(`El precio de cada opción es ${porU}: se multiplica por la cantidad.`, `Each option’s price is ${porU}: it is multiplied by the quantity.`)} ${ej ? `${ej} ` : ""}${E2("Lo que se cobra una sola vez va en Extras.", "What you charge only once goes in Extras.")}` });
    const sugO = auto ? [] : ((tp ?? X.sug.find((t) => t.id === d.tpl))?.opts ?? []).filter((g) => !d.opts.some((z) => z.t.trim().toLowerCase() === g.t.es.toLowerCase()));
    if (sugO.length && d.opts.length < OPC.grupos) out.push({ type: "rows", k: sinP ? E2("OPCIONES SUGERIDAS", "SUGGESTED OPTIONS") : E2("OPCIONES SUGERIDAS · SIN PRECIO", "SUGGESTED OPTIONS · NO PRICE"), items: sugO.map((g) => ({ key: g.t.es, icon: "filter", t: es ? g.t.es : g.t.en || g.t.es, s: g.o.map((o) => (es ? o.n.es : o.n.en || o.n.es)).join(" · "), tag: E2("AGREGAR", "ADD"), tone: "action", chev: false, onClick: () => setF({ opts: [...d.opts, ...formaOpc([g], !sinP)] }) })) },
      { type: "note", tone: "info", icon: "info", t: sinP ? E2("No salen en tu página hasta que las agregues.", "They do not show on your page until you add them.") : E2("No salen en tu página hasta que las agregues y les pongas precio.", "They do not show on your page until you add them and set their price.") });
  }
  out.push({ type: "group", k: E2("EN INGLÉS · OPCIONAL", "IN ENGLISH · OPTIONAL") }, fld(E2("NOMBRE EN INGLÉS", "NAME IN ENGLISH"), d.en, (v) => setF({ en: v }), 50, E2("Si lo dejas vacío, sale en español.", "Leave empty to show the Spanish one.")));
  if (d.desc.trim()) out.push(fld(E2("QUÉ SE HACE EN INGLÉS", "WHAT IS DONE IN ENGLISH"), d.descEn, (v) => setF({ descEn: v }), 140, "", true));
  // Ligado al catálogo y sin precio: no sale (tienePrecio, lib/oficios.ts). Se dice en la vista previa y en «Se ve en tu página», esté o no guardado; nunca «Gratis».
  const sinPrecio = !gratis && !!(d.sub || d.tpl) && (d.k === "cotiza" ? !cts(d.rng[0]) : d.k === "lav" ? !cts(d.sz[0]) : d.k === "diag" ? !cts(d.price) && !cts(d.alt) : !cts(d.price));
  out.push({ type: "group", k: E2("EN TU PÁGINA", "ON YOUR PAGE") }, { type: "rows", items: [{ icon: "search", t: E2("Se ve en tu página", "Shows on your page"), s: d.visible ? sinPrecio ? E2("Todavía no sale: saldrá cuando le pongas precio.", "Not showing yet: it will once you set a price.") : E2("Sale en Servicios y se puede reservar.", "Shows in Services and can be booked.") : E2("Apagado: no sale ni se reserva. Queda guardado.", "Off: not shown or booked. It stays saved."), tgOn: d.visible, onTg: () => setF({ visible: !d.visible }) }] });
  // Lo que se manda al servidor (que vuelve a validar todo) y la vista previa con los mismos datos.
  // El inglés de estas líneas no se enseña aquí: vale mientras el español sea el mismo. Si cambió, va vacío (sale en español) y no con la traducción de otra cosa.
  const lineas = (L: string[][], antes?: Bi[]): Bi[] => L.map((z) => (z[0] ?? "").trim()).filter(Boolean).map((t) => ({ es: t, en: enGuardado(t, antes) }));
  const attrs = (): Attrs => ({
    ...(d.dias && d.k !== "grua" ? { days: d.days } : {}), ...(auto ? { w: d.k === "grua" ? "call" : queda, ...(sinCita ? { walk: true } : {}), ...(["fijo", "desde", "goma"].includes(d.k) && d.per ? { per: d.per as Attrs["per"] } : {}), ...(a0.pm && ["fijo", "desde", "goma"].includes(d.k) && porGoma ? { pm: true } : {}) } : {}),
    ...(seDescuenta(d.k) && cts(d.price) && !gratis ? { cred: true } : {}), ...(d.free && d.k === "visita" && !gratis ? { free: true } : {}), ...(d.k === "diag" && !gratis && !cts(d.price) ? { alt: cts(d.alt) } : {}), ...(d.k === "hora" ? { mh: d.mh } : {}), ...(d.k === "area" ? { ...(d.u ? { u: d.u } : {}), ...(cts(d.min) ? { min: cts(d.min) } : {}) } : {}),
    ...(d.k === "emer" && cts(d.sur) ? { sur: cts(d.sur) } : {}), ...(d.k === "plan" ? { fr: d.fr as Attrs["fr"] } : {}), ...((d.k === "cotiza" || d.k === "pres") && cts(d.rng[0]) && cts(d.rng[1]) ? { rng: [cts(d.rng[0]), cts(d.rng[1])] as [number, number] } : {}),
    ...(d.k === "lav" ? { sz: d.sz.map(cts) as [number, number, number] } : {}), ...(symDe(a0.sym, d.k === "grua" && auto ? d.urg : []) ? { sym: symDe(a0.sym, d.k === "grua" && auto ? d.urg : [])! } : {}),
    inc: lineas(d.inc, a0.inc), no: lineas(d.no, a0.no),
    x: d.x.filter((z) => z.n.trim()).map((z) => ({ n: lineas([[z.n]], a0.x?.map((b) => b.n))[0]!, p: cts(z.p), m: z.m })),
  });
  const cents = d.k === "cotiza" ? cts(d.rng[0]) : d.k === "lav" ? cts(d.sz[0]) : gratis ? 0 : cts(d.price), pv = { k: d.k, cents, dur: d.dias || d.k === "grua" ? null : d.dur, a: attrs() };
  out.push({ type: "rows", k: E2("ASÍ LO VE EL CLIENTE", "HOW THE CLIENT SEES IT"), items: [{ ...(d.foto ? { img: `url("${d.foto}")` } : { imgIni: (d.name || "?").slice(0, 1).toUpperCase() }), imgW: "44px", t: (es ? d.name : d.en || d.name) || E2("Nombre del servicio", "Service name"), s: detalleL(X.rubro, pv, es), r: sinPrecio ? E2("Pon tu precio", "Set your price") : precioLista({ ...pv, opts: conOpc && !sinP ? d.opts.map((g) => ({ t: { es: g.t, en: g.tEn }, o: g.o.flatMap((o) => { const p = centsOpc(o.p); return p === null ? [] : [{ n: { es: o.n, en: o.nEn }, p, m: o.m }]; }) })) : [] }, es),
    m: d.k === "grua" ? E2("BOTÓN «LLAMAR»", "“CALL” BUTTON") : sinCita ? E2("SIN BOOKING · LLEGA Y ESPERA", "NO BOOKING · WALK IN") : "BOOKING", chev: false }] });
  const miss = [d.name.trim().length < 2 ? E2("el nombre", "the name") : null, !d.sec && !d.newSec.trim() ? E2("la sección", "the section") : null,
    d.k === "cotiza" ? (!(cts(d.rng[0]) > 0 && cts(d.rng[1]) >= cts(d.rng[0])) ? E2("el rango", "the range") : null) : d.k === "lav" ? (!d.sz.every((v) => cts(v) > 0) ? E2("el precio de cada tamaño", "the price for each size") : null)
      : d.k === "pres" && d.rng.some((v) => v.trim()) && !(cts(d.rng[0]) > 0 && cts(d.rng[1]) >= cts(d.rng[0])) ? E2("el rango, desde y hasta, o los dos vacíos", "the range, from and to, or both empty")
      : d.k === "diag" ? (!gratis && !(cts(d.price) > 0 || cts(d.alt) > 0) ? E2("el precio si no hace el arreglo contigo", "the price if they do not repair with you") : null)
      : (["desde", "hora", "area", "emer", "plan"].includes(d.k) || (!!d.tpl && !s0 && !gratis && ["fijo", "insp", "goma", "grua"].includes(d.k))) && !cts(d.price) ? E2("el precio", "the price") : conG && d.sub && !gratis && d.visible && d.k !== "diag" && !cts(d.price) ? E2("el precio, o marca «Gratis»", "the price, or mark “Free”") : sinPrecio && d.visible ? E2("el precio", "the price") : null,
    d.k === "area" && !d.u ? E2("la unidad", "the unit") : null, conOpc ? faltaOpc(d.opts, sinP, E2) : null,
    // GUA-1 · Lo que se perdería al guardar se pide antes: un extra sin nombre (el rango a medias o al revés, arriba).
    d.k !== "grua" && d.k !== "plan" && d.x.some((z) => !z.n.trim()) ? E2("el nombre de cada extra (o quítalo)", "a name for every add-on (or remove it)") : null].filter(Boolean);
  if (miss.length && (F.dirty || isNew || seMueve || dejaSinCita)) out.push({ type: "note", falta: true, tone: "warn", t: `${E2("Para guardar falta: ", "To save, add: ")}${miss.join(" · ")}.` });
  const tail = s0 ? [ui.ofDel === s0.id ? { l: E2(`Sí, quitar «${s0.name.es}»`, `Yes, remove “${s0.name.es}”`), v: "danger", icon: "trash", onClick: () => c.guardaHorario(() => servicioQuitar(c.d.id, s0.id), E2("Quitado. Las citas ya hechas lo conservan.", "Removed. Bookings already made keep it."), () => { c.setUi({ ofDel: null }); back(); }) }
    : { l: E2("Quitar servicio", "Remove service"), v: "secondary", icon: "trash", onClick: () => c.setUi({ ofDel: s0.id }) }, ...(ui.ofDel === s0.id ? [{ l: "No", v: "secondary", onClick: () => c.setUi({ ofDel: null }) }] : [])] : [];
  const hechoT = s0?.fuera && d.fr === (a0.fr ?? "mes") ? E2("Guardado.", "Saved.") : E2("Guardado · el cliente ya lo ve así.", "Saved · clients see it like this now.");
  // Un precio o una opción que ya estaba y cambia diez veces o más se confirma en el panel, con el antes y el después (Panel › confP): una sola confirmación para todo.
  // Las opciones viajan solo si se tocaron (o si el servicio es nuevo): editar lo demás no las cambia.
  const quitaP = opcionSinPrecio(d.k) && base.opts.some((g) => g.o.some((o) => o.p.s === "+" || o.p.s === "-")); // pasó a presupuesto: sus opciones quedan sin precio
  const optsIn = (x: FOf) => (!conOpc ? (auto ? {} : { opts: [] }) : !isNew && !quitaP && JSON.stringify(x.opts) === JSON.stringify(base.opts) ? {} : { opts: x.opts.map((g) => ({ ...g, o: g.o.map((o) => ({ ...o, p: sinP ? "0" : textoOpc(o.p) })) })) });
  const plata = (x: FOf) => [...(x.k === "cotiza" || x.k === "pres" ? x.rng : []), ...(x.k === "lav" ? x.sz : x.k === "cotiza" || gratis ? [] : [x.price]), ...(x.k === "diag" && !gratis && !cts(x.price) ? [x.alt] : []), ...(x.k === "area" ? [x.min] : []), ...(x.k === "emer" ? [x.sur] : []), ...x.x.filter((z) => z.n.trim()).map((z) => z.p)].map((t) => [t, leerDinero] as const);
  const apply = (x: FOf, ok?: CambioPrecio[] | null) => noSiMal(...plata(x)) ?? conRed(() => oficioGuardar(c.d.id, s0 ? s0.id : "new", { name: x.name, en: x.en, desc: x.desc, descEn: x.descEn, sec: x.sec, newSec: x.newSec, k: x.k, cents, dur: pv.dur, a: attrs(), foto: x.foto, visible: x.visible, subcategory_id: x.sub || null, template_id: x.tpl || null, gratis, ...optsIn(x) } satisfies OficioForm, ok));
  return { blocks: out, tail: tail.length ? [{ type: "acts", items: tail }] : [], ed: { F, l: isNew ? E2("Agregar", "Add") : E2("Guardar", "Save"), valid: !miss.length, always: isNew || seMueve || dejaSinCita, apply, onDone: back, toast: sinPrecio ? E2("Guardado. Sale en tu página cuando le pongas precio.", "Saved. It shows on your page once you set a price.") : hechoT } };
}

/* ── Tu herramienta (blocksB): cada toque se guarda ── */
export function herramientaBloques(c: Ctx): Sec {
  const { E2 } = c, X = O(c), A = X.rubro === "auto", S = X.tool;
  const lock = (t: string, s: string): Fila => ({ icon: "lock", ibg: "rgba(11,14,18,.06)", ifg: "var(--tl-ink)", t, s, compact: true });
  const cols2 = c.desk ? "repeat(2,minmax(0,1fr))" : undefined;
  const save = (p: Parameters<typeof herramientaGuardar>[1]) => c.run(() => herramientaGuardar(c.d.id, p), E2("Guardado", "Saved"));
  const N = noche24(c, S.h24, !!S.noche, save);
  const planesL = X.servicios.filter((s) => s.k === "plan" && s.adm == null), delMes = (p: Oficio) => !p.fuera && (p.a.fr ?? "mes") === "mes";
  const out: (Bloque | null)[] = [{ type: "head", eye: E2("LO QUE VENDES · TU HERRAMIENTA", "WHAT YOU SELL · YOUR TOOL"), t: A ? E2("Taller y estimados", "Shop and estimates") : E2("Visitas, planes y renta", "Visits, plans and rentals"),
    s: A ? E2("Tu tarifa, la garantía y a qué hora entregas el mismo día. El estimado le llega al cliente línea por línea y nada se hace sin su OK.", "Your rate, warranty and same-day cutoff. Customers get the estimate line by line and nothing is done without their OK.")
      : E2("Tu tarifa, hasta dónde vas, emergencias, tus planes y lo que rentas.", "Your rate, how far you go, emergencies, your plans and what you rent."), onBack: () => c.go("mod") },
    pasoSrv({ t: E2("Mano de obra por hora", "Labor per hour"), s: E2("Con esto se arma cada línea del estimado.", "Every estimate line is built with this."), n: S.rate, fmt: money, sig: (n, d) => d < 0 ? Math.max(4000, n - 500) : Math.min(25000, n + 500), save: (n) => save({ rate: n }) })];
  if (A) {
    out.push({ type: "chips", k: E2("GARANTÍA DEL TRABAJO", "WORK WARRANTY"), items: ([[3, 3000], [12, 12000], [24, 24000]] as [number, number][]).map((w) => ({ l: `${w[0]}${E2(" meses · ", " months · ")}${w[1].toLocaleString("en-US")} mi`, v: S.warrM === w[0] && S.warrMi === w[1] ? "selected" : "filter", onClick: () => save({ warr: w }) })) },
      { type: "chips", k: E2("LISTO EL MISMO DÍA SI LO DEJAN ANTES DE", "SAME DAY IF DROPPED OFF BY"), items: [11, 12, 14, 15].map((h) => ({ l: hL(h), v: S.cut === h ? "selected" : "filter", onClick: () => save({ cut: h }) })) },
      { type: "rows", k: E2("REGLAS DEL ESTIMADO · NO SE APAGAN", "ESTIMATE RULES · ALWAYS ON"), cols: cols2, items: [lock(E2("Línea por línea", "Line by line"), E2("Necesario · recomendado · puede esperar, con pieza y mano de obra.", "Needed · recommended · can wait, with part and labor.")),
        lock(E2("Nada extra sin su OK", "Nothing extra without their OK"), E2("Cada extra va con foto y precio; si dice que no, no se hace.", "Each extra comes with a photo and price; if they say no, it is not done.")),
        lock(E2("El impuesto se calcula solo", "Tax is calculated for you"), E2("Con la tasa de tu ciudad; sale en cada línea.", "At your city’s rate; shown on each line.")), lock(E2("Piezas viejas", "Old parts"), E2("Se le entregan al cliente al recoger.", "Handed to the customer at pickup."))] },
      { type: "note", tone: "info", icon: "info", t: E2("El diagnóstico se descuenta del trabajo si el cliente lo aprueba. Es lo mínimo que paga, salvo que lo des gratis con el arreglo.", "The diagnosis is credited if the customer approves the work. It is the minimum they pay, unless you give it free with the repair.") },
      ...espBloques(c, save));
  } else {
    out.push({ type: "chips", k: E2("HASTA DÓNDE VAS", "HOW FAR YOU GO"), items: [10, 15, 20, 30].map((z) => ({ l: `${z} mi`, v: S.zone === z ? "selected" : "filter", onClick: () => save({ zone: z }) })) },
      { type: "rows", items: [{ icon: "emergency", t: E2("Emergencias 24 h", "24 h emergencies"), s: c.d.pro ? E2("Con el plan Pro, las emergencias de tu zona te llegan a Hoy y tomas la que quieras. Con el plan Free no te llegan: sales con tu teléfono en «Llama directo» cuando la emergencia no se resuelve por la app.", "With the Pro plan, emergencies in your area reach you in Today and you take the ones you want. With the Free plan they do not reach you: you show with your phone under “Call directly” when the emergency is not solved in the app.") : siVendePro(c, E2("Con el plan Pro, las emergencias de tu zona te llegan a Hoy y tomas la que quieras. Con el plan Free no te llegan: sales con tu teléfono en «Llama directo» cuando la emergencia no se resuelve por la app.", "With the Pro plan, emergencies in your area reach you in Today and you take the ones you want. With the Free plan they do not reach you: you show with your phone under “Call directly” when the emergency is not solved in the app."), E2("Cuando la emergencia no se resuelve por la app, sales con tu teléfono en «Llama directo».", "When the emergency is not solved in the app, you show with your phone under “Call directly”.")), tgOn: S.h24, onTg: N.toggle }] }, ...N.bloques,
      // dash2-cat.js blocksB: un interruptor por plan y por artículo que renta (apagado = no sale en tu página; lo ya empezado sigue).
      planesL.length ? { type: "rows", k: planesL.every(delMes) ? E2("PLANES · COBRO CADA MES", "PLANS · BILLED MONTHLY") : E2("PLANES", "PLANS"), cols: cols2, items: planesL.map((p): Fila => ({ icon: "calendar", t: c.es ? p.name.es : p.name.en || p.name.es, s: delMes(p) ? E2(`${money(p.cents)} al mes · primer cobro el día de la primera visita`, `${money(p.cents)} a month · first charge on the first visit`)
        : p.fuera ? E2("No es de una vez al mes: todavía no sale en tu página ni se contrata en la app.", "Not once a month: it does not show on your page or get signed up in the app yet.") : E2(`${money(p.cents)} por temporada · en tu página sale con «Llamar»`, `${money(p.cents)} per season · your page shows it with “Call”`), tgOn: !p.oculto && !p.fuera,
        onTg: p.fuera ? () => c.det(`of:${p.id}`) : () => c.guardaHorario(() => servicioVisible(c.d.id, p.id, p.oculto), p.oculto ? E2("El plan ya sale en tu página.", "The plan now shows on your page.") : E2("Plan apagado: no sale en tu página. Los que ya lo tienen siguen.", "Plan off: not on your page. Existing plans continue.")) })) } : null,
      ...filasRenta(c), // 9n-16 · cada artículo abre su editor (nombre, precio, depósito, unidades, fotos y si sale en tu Tienda)
      { type: "rows", k: E2("REGLAS · NO SE APAGAN", "RULES · ALWAYS ON"), cols: cols2, items: [lock(E2("Precio completo antes de empezar", "Full price before starting"), E2("Presupuesto por línea; materiales con precio antes de comprarlos.", "Line-by-line quote; materials priced before buying.")),
        lock(E2("La visita se descuenta", "The visit is credited"), E2("Si el cliente aprueba el trabajo. Es lo mínimo que paga, salvo que la des gratis con el arreglo.", "If the customer approves the work. It is the minimum they pay, unless you give it free with the repair.")), lock(E2("El impuesto se calcula solo", "Tax is calculated for you"), E2("Con la tasa de tu ciudad; sale en cada línea.", "At your city’s rate; shown on each line."))] });
  }
  return { blocks: out, ed: null };
}

/* ── Datos de tu especialidad (Auto): lo que piden las subcategorías del negocio, y nada más. Cada toque se guarda. Zona y 24 h viven en trade_settings /
   businesses.service_radius_mi (se editan aquí con la misma acción de Tu herramienta); la garantía ya está arriba; lo demás va en category_attrs.esp. ── */
function espBloques(c: Ctx, save: (p: Parameters<typeof herramientaGuardar>[1]) => void): Bloque[] {
  const { E2 } = c, X = O(c), S = X.tool, es = c.es, N = noche24(c, S.h24, !!S.noche, save);
  const pide = new Set(Object.values(X.perfiles).flatMap((p) => p.biz));
  if (!pide.size || !["marcas", "tipos_veh", "espera_sala", "transporte_cortesia", "vende_piezas", "instala", "pago_plazos", "zona", "h24", ...ETIQUETAS_EDITABLES].some((k) => pide.has(k))) return [];
  const e = X.esp, L = (k: string) => { const r = X.etq?.[k] ?? ESP[k]!; return es ? r.es : r.en || r.es; }, A = (k: string) => (es ? ESP[k]!.ayuda!.es : ESP[k]!.ayuda!.en);
  const lista = (k: "marcas" | "tipos_veh"): string[] => (Array.isArray(e[k]) ? (e[k] as unknown[]).map(String) : []);
  const guardar = (p: Record<string, boolean | string[]>) => c.run(() => especialidadGuardar(c.d.id, p), E2("Guardado", "Saved"));
  const tocar = (k: "marcas" | "tipos_veh", v: string, poner: boolean) => c.run(() => especialidadTocar(c.d.id, k, v, poner), E2("Guardado", "Saved"));
  const out: Bloque[] = [{ type: "group", k: E2("DATOS DE TU ESPECIALIDAD", "YOUR SPECIALTY DETAILS") },
    { type: "note", tone: "info", icon: "info", t: E2("Con esto preparamos tu página y Buscar.", "We use this to set up your page and Search.") }];
  if (pide.has("zona")) out.push({ type: "chips", k: E2("ZONA QUE CUBRES · HASTA DÓNDE VAS", "AREA YOU COVER · HOW FAR YOU GO"), items: [10, 15, 20, 30].map((z) => ({ l: `${z} mi`, v: S.zone === z ? "selected" : "filter", onClick: () => save({ zone: z }) })) });
  const sw = ["espera_sala", "transporte_cortesia", "vende_piezas", "instala", "pago_plazos"].filter((k) => pide.has(k)),
    filas = [...sw.map((k): Fila => ({ icon: "check", t: L(k), s: A(k), tgOn: e[k] === true, onTg: () => guardar({ [k]: e[k] !== true }) })),
      ...(pide.has("h24") ? [{ icon: "emergency", t: L("h24"), s: c.d.pro ? E2("Sale en tu página como atención las 24 horas. Con el plan Pro recibes urgencias en carretera; con el plan Free sales con tu teléfono en «Llama directo» cuando nadie las toma.", "Shows on your page as 24-hour service. With the Pro plan you receive roadside emergencies; with the Free plan you show with your phone under “Call directly” when nobody takes them.") : siVendePro(c, E2("Sale en tu página como atención las 24 horas. Con el plan Pro recibes urgencias en carretera; con el plan Free sales con tu teléfono en «Llama directo» cuando nadie las toma.", "Shows on your page as 24-hour service. With the Pro plan you receive roadside emergencies; with the Free plan you show with your phone under “Call directly” when nobody takes them."), E2("Sale en tu página como atención las 24 horas. En una urgencia que nadie toma, sales con tu teléfono en «Llama directo».", "Shows on your page as 24-hour service. In an emergency nobody takes, you show with your phone under “Call directly”.")), tgOn: S.h24, onTg: N.toggle } as Fila] : [])];
  if (filas.length) out.push({ type: "rows", cols: c.desk ? "repeat(2,minmax(0,1fr))" : undefined, items: filas });
  if (pide.has("h24")) out.push(...N.bloques); // 24/7: se dice que suena de noche antes de encenderlo
  if (pide.has("tipos_veh")) out.push({ type: "chips", k: L("tipos_veh").toUpperCase(), items: TIPOS_VEH_IDS.map((v) => { const on = lista("tipos_veh").includes(v);
    return { l: es ? TIPOS_VEH[v]!.es : TIPOS_VEH[v]!.en, v: on ? "selected" : "filter", onClick: () => tocar("tipos_veh", v, !on) }; }) });
  if (pide.has("marcas")) out.push({ type: "chips", k: L("marcas").toUpperCase(), help: E2("Sin marcas marcadas, atiendes todas.", "None marked means you work on all."), items: MARCAS_TALLER.map(([v, n]) => { const on = lista("marcas").includes(v);
    return { l: n, v: on ? "selected" : "filter", onClick: () => tocar("marcas", v, !on) }; }) });
  if (pide.has("garantia")) out.push({ type: "note", tone: "info", icon: "check", t: E2("La garantía del trabajo la pones arriba, en «Garantía del trabajo».", "You set the work warranty above, in “Work warranty”.") });
  // ASE, inspector y seguros: el negocio lo declara aquí; la etiqueta verificada la pone To’Latino (filter_values) y es la única que sale en la página.
  const etqs = ETIQUETAS_EDITABLES.filter((k) => pide.has(k));
  if (etqs.length) out.push({ type: "rows", k: E2("LO QUE DECLARAS", "WHAT YOU DECLARE"), items: etqs.map((k): Fila => {
    const si = X.declarado[k] === true, ver = X.verificadas.includes(FILTRO_ETIQUETA[k]);
    return { icon: "shield", t: L(k), tgOn: si, onTg: () => c.run(() => especialidadDeclarar(c.d.id, k, !si), E2("Guardado", "Saved")),
      s: ver ? E2("Verificado por To’Latino. Sale en tu página.", "Verified by To’Latino. It shows on your page.") : si ? E2("Declarado por ti, sin verificar. No sale en tu página.", "Declared by you, not verified. It does not show on your page.") : E2("Sin declarar.", "Not declared.") };
  }) }, { type: "note", tone: "info", icon: "info", t: E2("Lo que declaras lo revisa To’Latino. Declararlo no lo marca como verificado.", "To’Latino reviews what you declare. Declaring it does not mark it as verified.") });
  return out;
}

/* ── Citas de un taller o servicio del hogar (Panel v2 · citas, con el depósito de DEP: por forma, trabajo grande y mínimo) ── */
type FCo = { auto: boolean; resp: number; dep: string; cxh: number; pick: boolean; kinds: string[]; big: boolean; bigOver: string; bigAmt: string; min: string; exp: number };
export function citasOficioBloques(c: Ctx): Sec {
  const { E2 } = c, X = O(c), p = X.pol;
  const F = c.form<FCo>("cito", { auto: p.auto, resp: p.resp, dep: dol(p.dep), cxh: p.cxh, pick: p.pick, kinds: p.kinds ?? [], big: p.big != null, bigOver: dol(p.bigOver), bigAmt: dol(p.big), min: dol(p.min), exp: p.exp }), d = F.d;
  const out: (Bloque | null)[] = [{ type: "head", eye: E2("LO QUE VENDES", "WHAT YOU SELL"), t: E2("Citas", "Bookings"), s: E2("Cómo te piden cita en tu página: si confirmas tú, el depósito y hasta cuándo se cancela gratis.", "How clients book on your page: whether you confirm, the deposit and the free cancellation window."), onBack: () => c.go("mod") }];
  if (X.off.citas != null) out.push({ type: "note", tone: "danger", icon: "warning", t: E2(`To’Latino pausó tus Citas: tu página no recibe solicitudes en línea. Motivo: ${X.off.citas}`, `To’Latino paused your Bookings: your page takes no online requests. Reason: ${X.off.citas}`) });
  else if (!X.on) out.push({ type: "note", tone: "warn", icon: "calendar", t: E2("Citas está apagado: tu página no recibe solicitudes en línea.", "Bookings is off: your page takes no online requests."), cta: E2("Encender", "Turn on"), onCta: () => c.guardaHorario(() => citasModulo(c.d.id, true), E2("Citas encendido.", "Bookings on.")) });
  out.push({ type: "rows", items: [{ icon: "check", t: E2("Aprobar citas al instante", "Approve bookings instantly"), s: d.auto ? E2("Encendido: se confirman solas.", "On: they are confirmed automatically.") : E2("Apagado: tú confirmas cada una. Recomendado.", "Off: you confirm each one. Recommended."), tgOn: d.auto, onTg: () => F.set({ auto: !d.auto }) }] });
  if (!d.auto) out.push({ type: "chips", k: E2("SUELES CONTESTAR EN", "YOU USUALLY REPLY IN"), help: E2("SOLO ES LO QUE VE EL CLIENTE EN TU PÁGINA: AQUÍ NO VENCE NADA. EL LÍMITE LO PONE «PLAZO PARA CONTESTAR UNA CITA»", "ONLY WHAT CLIENTS SEE ON YOUR PAGE: NOTHING EXPIRES HERE. THE LIMIT IS SET BY “TIME TO REPLY TO A BOOKING”"),
    items: ([[15, "15 min"], [30, "30 min"], [60, "1 h"], [180, "3 h"]] as [number, string][]).map(([n, l]) => ({ l, v: d.resp === n ? "selected" : "filter", onClick: () => F.set({ resp: n }) })) });
  if (!d.auto) out.push(plazoChips(E2, d.exp, X.plazoMin, (n) => F.set({ exp: n })));
  // La misma regla que el servidor (lib/monto.ts): encendido sin su monto es 0, y se dice qué falta; apagado es null.
  const montos = (x: FCo) => ({ dep: cts(x.dep), big: x.big ? cts(x.bigAmt) : null, bigOver: x.big ? cts(x.bigOver) : null, min: cts(x.min) || null }), D = depositoCita(montos(d)), falta = cts(d.dep) > 0 && d.big && !(cts(d.bigAmt) > 0 && cts(d.bigOver) > 0);
  // 24 dic · El porqué va justo debajo del campo que falla (al final de la pantalla, en el teléfono «Guardar» salía apagado y no se veía por qué) y se trae a la vista.
  const malo = "mal" in D ? D.campo : falta ? (montoDe(cts(d.bigOver), DEP_DESDE_MAX, 500) ? "big" : "bigOver") : null;
  const porQue = (k: NonNullable<typeof malo>) => (malo === k ? avisoCampo(k, "mal" in D ? E2(D.mal.es, D.mal.en) : k === "big" ? E2("Falta el depósito del trabajo grande, de 5 en 5 dólares.", "Add the big job deposit, in steps of $5.") : E2("Falta desde qué precio es un trabajo grande, de 5 en 5 dólares.", "Add the price a big job starts at, in steps of $5.")) : null);
  out.push({ type: "group", k: E2("DEPÓSITO AL PEDIR LA CITA", "DEPOSIT WHEN BOOKING") },
    cajaDinero(E2, { k: E2("DEPÓSITO", "DEPOSIT"), val: d.dep, cero: true, enteros: true, ph: "0", help: E2("De 5 en 5. Se retiene al enviar y se cobra cuando confirmas; se descuenta del total. Si no confirmas, se libera. En 0, sin depósito.", "In steps of 5. Held when sent and charged when you confirm; taken off the total. Released if you don’t confirm. At 0, no deposit."), onChange: (v) => F.set({ dep: v }) }), porQue("dep"));
  if (cts(d.dep)) {
    out.push(...esperaCobro(c, cts(d.dep)));
    // 23 dic (DS) · El depósito no paga la ida: si no se aprueba nada, vuelve completo.
    out.push({ type: "note", tone: "info", icon: "info", t: X.rubro === "auto" ? E2("Lo que sobre del depósito vuelve al cliente al cerrar. Si no aprueba nada, vuelve completo: para cobrar la revisión, ponle precio al diagnóstico.", "What is left of the deposit goes back to the client at closing. If they approve nothing, all of it goes back: to charge for the check, set a price on the diagnosis.")
      : E2("Lo que sobre del depósito vuelve al cliente al cerrar. Si no aprueba nada, vuelve completo: para cobrar la ida, pon un cargo de visita.", "What is left of the deposit goes back to the client at closing. If they approve nothing, all of it goes back: to charge for the trip, set a visit fee.") });
    const KS = formas(c, X.rubro).filter(([k]) => CON_DEPOSITO[X.rubro].includes(k));
    out.push({ type: "chips", k: E2("SOLO EN · VACÍO = EN TODOS", "ONLY ON · EMPTY = ALL"), items: KS.map(([k, l]) => ({ l, v: d.kinds.includes(k) ? "selected" : "filter", onClick: () => F.set({ kinds: d.kinds.includes(k) ? d.kinds.filter((x) => x !== k) : [...d.kinds, k] }) })) },
      { type: "rows", items: [{ icon: "dollar", t: E2("Más depósito en trabajos grandes", "Bigger deposit on big jobs"), s: d.big ? E2("Desde el precio que pongas, el depósito es otro.", "From the price you set, the deposit is different.") : E2("Apagado.", "Off."), tgOn: d.big, onTg: () => F.set({ big: !d.big }) }] });
    if (d.big) out.push(cajaDinero(E2, { k: E2("TRABAJO GRANDE · DESDE", "BIG JOB · FROM"), val: d.bigOver, cero: false, enteros: true, ph: "1000", onChange: (v) => F.set({ bigOver: v }) }), porQue("bigOver"),
      cajaDinero(E2, { k: E2("DEPÓSITO DEL TRABAJO GRANDE", "BIG JOB DEPOSIT"), val: d.bigAmt, cero: false, enteros: true, ph: "150", onChange: (v) => F.set({ bigAmt: v }) }), porQue("big"));
    out.push(cajaDinero(E2, { k: E2("SOLO SI EL TRABAJO CUESTA DESDE · OPCIONAL", "ONLY IF THE JOB COSTS FROM · OPTIONAL"), val: d.min, cero: true, enteros: true, ph: "0", onChange: (v) => F.set({ min: v }) }), porQue("min"));
  }
  out.push({ type: "chips", k: E2("CANCELAR GRATIS HASTA", "FREE CANCELLATION UP TO"), help: E2("SI CANCELAN MÁS TARDE O NO ESTÁN, EL DEPÓSITO SE QUEDA CONTIGO", "IF THEY CANCEL LATER OR ARE NOT THERE, YOU KEEP THE DEPOSIT"),
    items: ([[2, E2("2 h antes", "2 h before")], [4, E2("4 h antes", "4 h before")], [12, E2("12 h antes", "12 h before")], [24, E2("24 h antes", "24 h before")], [72, E2("3 días antes", "3 days before")]] as [number, string][]).map(([n, l]) => ({ l, v: d.cxh === n ? "selected" : "filter", onClick: () => F.set({ cxh: n }) })) });
  if (X.on && X.off.citas == null) out.push({ type: "acts", items: [{ l: E2("Apagar Citas", "Turn off Bookings"), v: "ghost", icon: "ban", onClick: () => c.guardaHorario(() => citasModulo(c.d.id, false), E2("Citas apagado: tu página no recibe solicitudes en línea.", "Bookings off: your page takes no online requests.")) }] });
  return { blocks: out, ed: { F, l: E2("Guardar", "Save"), valid: !("mal" in D) && !falta, apply: (x: FCo, ok) => noSiMal([x.dep, leerDolares], [x.min, leerDolares], [x.big ? x.bigOver : "", leerDolares], [x.big ? x.bigAmt : "", leerDolares]) ?? citasOficioGuardar(c.d.id, { auto: x.auto, resp: x.resp, cxh: x.cxh, pick: x.pick, exp: x.exp, kinds: x.kinds, ...montos(x) } satisfies CitasOficioIn, ok), toast: E2("Guardado.", "Saved.") } };
}
