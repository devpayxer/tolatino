"use client";
/* Panel v2 · Eventos (DASH-EVENTOS; Panel negocio v2.dc.html evtBlocks L2890, evTag, evMiss, evDup, evCalB L2379, evEdit L3011; datos
   TLEvP de dash2-evt.js). 6a: la lista (evrow), «Lo que puedes publicar» (los formatos de su categoría), el editor por formato (solo sus
   campos y sus palabras), «Así lo ve el cliente», «Para guardar falta», enviar a revisión (o publicar si el organizador está
   verificado), «Repetir otro día» y la ficha con el estado de la revisión (en revisión · cambios pedidos · no aprobado · oculto por
   To'Latino · cambio en revisión con la versión anterior en vivo). 6c: lo vendido (evView: VENDIDO · MESAS · ÓRDENES, BOLETOS con QUEDAN,
   MESAS · QUIÉN LAS TIENE, DINERO con la comisión de fee_rules y «Te llega · A tu banco con el pago del martes de la semana siguiente al evento», CÓDIGOS DE DESCUENTO
   y COMPRADORES con nombre + inicial y «Reenviar boletos»), y la barra de venta de cada evento en la lista. Series y varios días llegan en
   6f; la puerta, en 6g. El servidor decide todo (lib/evt.ts, lib/boletos.ts). */
import { candadoPro, ctaPro, siVendePro } from "./pro-cta";
import { enGuardado } from "@/lib/dos-idiomas";
import type { PanelBloqueT as Bloque, PanelFila as Fila } from "@tolatino/ui";
import { juntas, subirFoto } from "@/lib/subir-foto";
import {
  EXTRA_KINDS, EXTRA_KIND_L, LIM, bi, diaCorto, dinero, dowDe, esAlcohol, etiquetaEvt, faltaEvt, fechasSerie, hora, mesCorto, nuevoBorrador, repL, spanL, sumarDias,
  type Bi, type BorradorEvt, type FormatoEvt, type FormatoKey,
} from "@/lib/evt-comun";
import type { EvtPanel, FilaPanelEvt } from "@/lib/evt";
import type { VentasPanel } from "@/lib/boletos";
import type { DespuesPanel } from "@/lib/boletos-despues";
import type { EsperaPanel } from "@/lib/espera";
import type { CodigoPanel } from "@/lib/codigos-evt";
import type { CambiosPanel } from "@/lib/evt-cambios";
import type { LiqPanel } from "@/lib/evt-liquidacion";
import { diaSemana, diaSemanaTxt } from "@/lib/plazo-txt";
import { cambiosBloques } from "./EventosCambios";
import { porterosSinPro, puertaFicha, telefonosBloques } from "./EventosPuerta";
import type { PuertaPanelX } from "@/lib/puerta-panel";
import type { PorteroPanel } from "@/lib/puerta-equipo";
import type { TelefonoPuerta } from "@/lib/puerta-aparatos";
import { chipsFechas, crearPorDia, duracionBloques, fechaVista, horarioBloques, modoDe, seriesBloques, valePara } from "./EventosSeries";
import { evtAvisarLista, evtBoletosOrden, evtCodigoCambiar, evtCodigoCrear, evtCortesia, evtDevolver, evtEnviar, evtGuardar, evtModulo, evtPasadosMas, evtQuitarCortesia, evtReenviar, evtRepetir, evtTraducir } from "./acciones-eventos";
import { tieneCobros } from "./cobros-permiso";
import type { Ctx, Editor, Form, Sec } from "./Panel";
import { uuid } from "@/lib/uuid";
import { especialesValidos, MAX_ESPECIALES } from "@/lib/eventos-especiales";
import type { PatEvtPanel } from "@/lib/patrocinio-evento";
import { patEvtBloques } from "./PatrocinioEvento";
import { leerDinero, leerEntero, malEscrito, noSiMal, numeroDe, tecleo, type Leido, cajaCantidad, cajaDinero, LIM_NUM, textoDeCentavos, type LimitesNumero } from "@/lib/dinero-comun";

export type EvtData = {
  lista: FilaPanelEvt[]; masPasados?: boolean; formatos: FormatoEvt[]; generos: { key: string; label: Bi }[]; org: { verificado: boolean; bloqueado: string | null };
  det: EvtPanel | null; cfg: { revisionH: number; fotosMax: number; diasAdelante: number; fechasMax: number; diasMax: number; pagoDia: number; bancoDia: number }; fee: { bp: number; fixed: number } | null; hoy: string; dir: string | null;
  /* 6b · El módulo Eventos (interruptor del negocio y pausa de To'Latino) y QUIÉN VA del evento abierto (nombre + inicial). */
  mod: { aplica: boolean; on: boolean; pausa: string | null }; quien: { nombre: string; party: number; st: string; at: string; dia: string }[];
  /* 6c · Lo vendido del evento abierto, sus códigos y lo vendido de cada evento (barra de la lista). */
  ventas: VentasPanel | null; codigos: CodigoPanel[]; vendidos: Record<string, number>;
  /* 6d · Cortesías, devoluciones, transferencias, ayuda con órdenes y LISTA DE ESPERA del evento abierto. */
  despues: DespuesPanel | null; espera: EsperaPanel | null;
  /* 6e · Cambios del evento (venta, fecha, cancelación, avisos) y su dinero por fecha (la liquidación del martes). */
  cambios: CambiosPanel | null; liq: LiqPanel | null;
  /* 6f · La FECHA QUE ESTÁS VIENDO de una serie (evt:{id}@{fecha}) y lo vendido (o apuntado) por día de esa fecha. */
  fver: string | null; chart: { dias: string[]; n: number[] } | null;
  /* 6g · La puerta: porteros, reglas, la sesión del modo puerta de esta persona y el Monitor de la fecha. */
  puerta: PuertaPanelX | null;
  /* Sin Pro: los porteros que quedan, para poder quitarlos (con Pro se ven en cada evento). */
  porteros: PorteroPanel[];
  /* S-67 · Los teléfonos fuera de la puerta: los revocados y los que esperan permiso. */
  telefonos: TelefonoPuerta[];
  /* Y este aparato, si está fuera (revocado o esperando): por qué. La puerta y quién va no se leen aquí. */
  puertaFuera: { es: string; en: string } | null; puertaCierra: { es: string; en: string; llave: boolean } | null;
  /* C-003 · Patrocinar el evento abierto (evt:pat:{id}; solo con Cobros), si ya tiene un patrocinio vivo y si quien mira maneja los cobros. */
  pat?: PatEvtPanel | null; patVivo?: boolean; cobra?: boolean;
};
type FormEvt = BorradorEvt & { enviar: boolean };
const MES_L: Bi[] = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"].map((es, i) => ({ es, en: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"][i]! }));
const usd = (c: number) => String(Math.round(c) / 100).replace(/\.0+$/, "");
const RUTA_APELAR = (id: string) => `/cuenta/moderacion?k=event&id=${id}`;

const fmtDe = (c: Ctx, k: FormatoKey | string) => c.evt!.formatos.find((f) => f.key === k) ?? c.evt!.formatos.find((f) => f.ofrece !== false) ?? c.evt!.formatos[0]!;
const cuando = (c: Ctx, d: BorradorEvt) => d.span > 1 ? `${spanL(d.dia, d.span, c.es)} · ${d.span}${c.E2(" días", " days")}${d.dh ? c.E2(" · horario por día", " · hours by day") : ` · ${hora(d.h0)} – ${hora(d.h1)}`}`
  : `${diaCorto(d.dia, c.es)} · ${hora(d.h0)} – ${hora(d.h1)}${d.h1 >= 1440 ? c.E2(" (día siguiente)", " (next day)") : ""}${d.puertas ? c.E2(` · puertas ${hora(d.h0 - d.puertas)}`, ` · doors ${hora(d.h0 - d.puertas)}`) : ""}${d.rep.k !== "none" ? ` · ${repL(d.dia, d.rep, c.es)}` : ""}`;
const donde = (c: Ctx, d: BorradorEvt) => (d.donde === "other" ? `${d.lugar}${d.dir ? ` · ${d.dir}` : ""}${d.cp ? ` ${d.cp}` : ""}` : `${c.d.name}${c.evt!.dir ? ` · ${c.evt!.dir}` : ""}`);
const entradaL = (c: Ctx, F: FormatoEvt, e: BorradorEvt["entrada"]) => (e === "free" ? c.E2("Entrada libre · sin lista", "Free entry · no list") : e === "rsvp" ? bi(F.f.freeL, c.es) : bi(F.f.tixL, c.es));

/* ── Lista (evtBlocks) ── */
export function evtBloques(c: Ctx): Sec {
  const { E2, es, d, ui } = c, X = c.evt!, out: (Bloque | null)[] = [];
  out.push({ type: "head", t: E2("Eventos", "Events"), s: E2("Lo que publicas aquí sale en el módulo Eventos y en la pestaña Eventos de tu página, después de que To’Latino lo revise.", "What you publish here shows in the Events module and on your page’s Events tab, after To’Latino reviews it."),
    act: d.pro && !X.org.bloqueado ? { l: E2("Crear", "Create"), icon: "plus", onClick: () => c.det("evt:new") } : undefined });
  out.push(...telefonosBloques(c));
  if (!d.pro) {
    out.push(candadoPro(c, E2("Publica eventos con boletos o gratis", "Publish ticketed or free events"), E2("Eventos es parte de Pro: publicar no cuesta, y la prueba de 30 días no pide tarjeta.", "Events is part of Pro: publishing is free, and the 30-day trial needs no card.")), ...porterosSinPro(c, X.porteros));
    return { blocks: out, ed: null };
  }
  // 6b · El interruptor del módulo: apagado, ninguno de tus eventos sale (no cambian de estado); la pausa de To'Latino manda.
  out.push({ type: "rows", items: [{ key: "mod", icon: "ticket", t: E2("Eventos en To’Latino", "Events on To’Latino"),
    s: X.mod.pausa ? E2("PAUSADO POR TO’LATINO · No salen en Eventos ni en tu página.", "PAUSED BY TO’LATINO · They do not show in Events or on your page.")
      : X.mod.on ? E2("Encendido: tus eventos publicados salen en Eventos y en tu página.", "On: your live events show in Events and on your page.") : E2("Apagado: ninguno de tus eventos sale. Enciéndelo para que se vean.", "Off: none of your events show. Turn it on so they show."),
    ...(X.mod.pausa ? { m: X.mod.pausa, mFg: "var(--tl-danger)" } : {}), chev: false,
    ...(X.puertaCierra ? {} : { tgOn: X.mod.on, onTg: () => c.run(() => evtModulo(d.id, !X.mod.on), X.mod.on ? E2("Eventos apagado. Tus eventos ya no salen.", "Events off. Your events no longer show.") : E2("Eventos encendido.", "Events on.")) }) }] });
  if (X.mod.pausa) out.push({ type: "note", tone: "danger", icon: "ban", t: E2(`To’Latino pausó tus eventos: no salen en Eventos ni en tu página. Motivo: ${X.mod.pausa}`, `To’Latino paused your events: they do not show in Events or on your page. Reason: ${X.mod.pausa}`) });
  if (X.org.bloqueado) out.push({ type: "note", tone: "danger", icon: "ban", t: E2(`To’Latino bloqueó tus eventos: no puedes enviar ni publicar. Motivo: ${X.org.bloqueado}`, `To’Latino blocked your events: you cannot send or publish. Reason: ${X.org.bloqueado}`), cta: E2("Apelar", "Appeal"), onCta: () => c.nav(`/cuenta/moderacion?k=evt_org&id=${d.id}`) });
  else if (X.org.verificado) out.push({ type: "note", tone: "ok", icon: "verified", t: E2("Eres organizador verificado: tus eventos se publican al enviarlos.", "You are a verified organizer: your events go live when you send them.") });
  const grp = (e: FilaPanelEvt) => (e.st === "draft" ? "draft" : e.st === "cancelled" || e.st === "rejected" || e.st === "done" || e.pasado ? "done" : "up");
  // 9n-2 · Pasados y cancelados con cursor (L972): lo de las páginas siguientes se suma aquí; «Ver más» pide la que sigue.
  const extra = (ui.evMas as { filas: FilaPanelEvt[]; mas: boolean } | undefined) ?? null, todos = extra ? [...X.lista, ...extra.filas.filter((z) => !X.lista.some((y) => y.id === z.id))] : X.lista, hayMas = extra ? extra.mas : !!X.masPasados;
  const TB = ([["up", E2("Próximos", "Upcoming")], ["draft", E2("Borradores", "Drafts")], ["done", E2("Pasados y cancelados", "Past and cancelled")]] as const)
    .map(([k, l]) => ({ k, l, n: todos.filter((e) => grp(e) === k).length })).filter((x) => x.k === "up" || x.n);
  const tb = TB.some((x) => x.k === ui.evTab) ? (ui.evTab as string) : "up";
  if (TB.length > 1) out.push({ type: "tabs", items: TB.map((x) => ({ l: x.l, n: x.k === "done" && hayMas ? `${x.n}+` : String(x.n), on: tb === x.k, onClick: () => c.setUi({ evTab: x.k }) })) });
  const cards = todos.filter((e) => grp(e) === tb).map((e) => {
    const F = fmtDe(c, e.fmt), [tag, tone] = etiquetaEvt({ status: e.st, hidden: e.hidden, pending: e.pending, hoy: e.dia === X.hoy }, es), tix = e.entrada === "tickets";
    // 6f · Una serie: la próxima fecha y «CADA JUEVES · N FECHAS»; varios días: el rango.
    const forma = e.kind === "series" && e.rep ? ` · ${repL(e.inicio, e.rep, es).toUpperCase()}` : e.kind === "span" ? ` · ${e.span}${E2(" DÍAS", " DAYS")}` : "";
    return { key: e.id, img: e.foto ? `url("${e.foto}")` : undefined, bm: mesCorto(e.dia, es), bd: String(Number(e.dia.slice(8))), m: `${bi(F.label, es).toUpperCase()}${forma}${e.origen === "publica" ? E2(" · DESDE PUBLICA TU EVENTO", " · FROM PUBLISH YOUR EVENT") : ""}${e.destacado ? E2(" · DESTACADO POR TO’LATINO", " · FEATURED BY TO’LATINO") : ""}`, tag, tone,
      t: bi(e.t, es) || E2("Sin nombre", "Untitled"), s: `${e.kind === "span" ? spanL(e.dia, e.span, es) : diaCorto(e.dia, es)} · ${hora(e.h0)}${e.kind === "series" && e.nf > 1 ? E2(` · ${e.nf} fechas por delante`, ` · ${e.nf} dates ahead`) : ""}${e.nota && (e.hidden || e.st === "changes" || e.st === "rejected" || e.pending === "changes" || e.pending === "rejected") ? ` · ${e.nota}` : ""}`,
      hasBar: tix && e.cap > 0, pct: `${Math.min(100, Math.round(((X.vendidos[e.id] ?? 0) * 100) / Math.max(1, e.cap)))}%`, barC: (X.vendidos[e.id] ?? 0) >= e.cap ? "var(--tl-danger)" : "var(--tl-signal)",
      l: tix ? E2(`${X.vendidos[e.id] ?? 0} ${e.cap ? `de ${e.cap} ` : ""}${F.f.cntL.es} vendidos`, `${X.vendidos[e.id] ?? 0} ${e.cap ? `of ${e.cap} ` : ""}${F.f.cntL.en} sold`) : e.entrada === "rsvp" ? (e.cupo ? E2(`Cupo de ${e.cupo}`, `${e.cupo} spots`) : E2("RSVP sin límite", "RSVP, no limit")) : E2("Sin lista", "No list"),
      r: tix && e.desde ? E2(`Desde ${dinero(e.desde)}`, `From ${dinero(e.desde)}`) : E2("Gratis", "Free"), op: tb === "done" ? 0.55 : 1, onClick: () => c.det(`evt:${e.id}`) };
  });
  out.push(cards.length ? { type: "evrow", cols: c.desk && c.w >= 900 && !c.ruta.det ? "repeat(2,minmax(0,1fr))" : "minmax(0,1fr)", items: cards }
    : { type: "empty", icon: "ticket", t: tb === "up" ? E2("Sin eventos próximos", "No upcoming events") : E2("Nada aquí", "Nothing here"), s: tb === "up" ? E2("Crea uno abajo: cada tipo trae solo lo que necesitas.", "Create one below: each type comes with only what you need.") : "",
      cta: tb === "up" && !X.org.bloqueado ? E2("Crear evento", "Create event") : undefined, onCta: () => c.det("evt:new") });
  if (tb === "done" && hayMas) {
    const ult = todos.filter((e) => grp(e) === "done").at(-1);
    if (ult) out.push({ type: "acts", items: [{ l: E2("Ver más", "See more"), v: "secondary", icon: "plus", off: c.pending, onClick: () => c.run(() => evtPasadosMas(d.id, `${ult.inicio}|${ult.id}`).then((r) => { if (r.ok && r.filas) c.setUi({ evMas: { filas: [...(extra?.filas ?? []), ...r.filas], mas: !!r.mas } }); return r; }), "") }] });
  }
  if (!X.org.bloqueado) out.push({ type: "rows", k: E2("LO QUE PUEDES PUBLICAR", "WHAT YOU CAN PUBLISH"), cols: c.desk && c.w >= 1100 && !c.ruta.det ? "repeat(2,minmax(0,1fr))" : undefined,
    items: X.formatos.filter((F) => F.ofrece !== false).map((F): Fila => ({ key: F.key, icon: F.icon, t: bi(F.label, es), s: bi(F.sub, es), acts: [{ l: E2("Crear", "Create"), icon: "plus", onClick: () => c.det(`evt:new:${F.key}`) }], onClick: () => c.det(`evt:new:${F.key}`) })) });
  return { blocks: out, ed: null };
}

/* ── Detalle: la ficha o el editor ── */
/* S-147 · En un aparato que está fuera de la puerta: qué no se hace desde aquí y desde dónde sí (lo dice el servidor: noDesdeFuera). El dueño con su llave de acceso lo confirma ahí mismo. */
export const notaFuera = (c: Ctx): Bloque | null => { const x = c.evt?.puertaCierra; return x ? { type: "note", tone: "warn", icon: "lock", t: c.es ? x.es : x.en, ...(x.llave ? { cta: c.E2("Confirmar aquí", "Confirm here"), onCta: () => c.nav("/puerta") } : {}) } : null; };
export function evtDetalle(c: Ctx): Sec {
  const id = c.ruta.det!.slice(4).split("@")[0]!, X = c.evt!, E2 = c.E2;
  const H = (o: { eye?: string; t: string; s?: string }): Bloque => ({ type: "head", ...o, onBack: () => c.closeDet() });
  if (!c.d.pro) return { blocks: [H({ t: siVendePro(c, E2("Eventos es parte de Pro", "Events is part of Pro")) })], ed: null };
  if (id === "new" || id.startsWith("new:")) return editor(c, null, id.slice(4) || null);
  if (id.startsWith("pat:")) return X.puertaCierra ? { blocks: [H({ t: E2("Patrocinar", "Sponsor") }), notaFuera(c)], ed: null } : { blocks: patEvtBloques(c, id.slice(4), X.pat), ed: null };
  if (id.startsWith("edit:")) {
    if (!X.det || X.det.id !== id.slice(5)) return { blocks: [H({ t: E2("Ya no está", "No longer here") })], ed: null };
    return editor(c, X.det, null);
  }
  if (!X.det || X.det.id !== id) return { blocks: [H({ t: E2("Ya no está", "No longer here") })], ed: null };
  return ficha(c, X.det);
}

function ficha(c: Ctx, e: EvtPanel): Sec {
  const { E2, es } = c, X = c.evt!, F = fmtDe(c, e.d.fmt), d = e.d, out: (Bloque | null)[] = [];
  const [tag, tone] = etiquetaEvt({ status: e.st, hidden: !!e.hidden, pending: e.pending, hoy: e.vivo.dia === X.hoy }, es);
  const editable = !["cancelled", "rejected", "done"].includes(e.st) && !X.org.bloqueado, enviable = (e.st === "draft" || e.st === "changes") && !X.org.bloqueado;
  const v = e.pending ? e.vivo : d, tix = v.entrada === "tickets";
  const enviar = () => c.run(() => evtEnviar(c.d.id, e.id), (r) => (r.envio === "publicado" ? E2("Publicado. Ya sale en Eventos y en tu página.", "Published. It shows in Events and on your page now.") : E2(`Enviado. To’Latino lo revisa en ${X.cfg.revisionH} h.`, `Sent. To’Latino reviews it within ${X.cfg.revisionH} h.`)));
  const repetir = () => c.run(() => evtRepetir(c.d.id, e.id), (r) => `${E2("Copia lista como borrador, 7 días después. Revísala y envíala.", "Copy ready as a draft, 7 days later. Check it and send it.")}${r.aviso ? ` ${E2(r.aviso.es, r.aviso.en)}` : ""}`, (r) => r.id && c.det(`evt:edit:${r.id}`));
  // 6f · Serie: FECHA QUE ESTÁS VIENDO (todo lo de abajo es de esa fecha); varios días: el rango y N DÍAS.
  const fx = e.kind === "series" ? fechaVista(c, e) : null;
  const publico = (e.st === "live" || e.st === "paused") && !e.hidden;
  out.push({ type: "evhd", onBack: () => c.closeDet(), eye: `${bi(F.label, es).toUpperCase()}${e.kind === "series" ? ` · ${repL(v.dia, v.rep, es).toUpperCase()}` : e.kind === "span" ? ` · ${v.span}${E2(" DÍAS", " DAYS")}` : ""}${e.version > 1 ? E2(` · VERSIÓN ${e.version}`, ` · VERSION ${e.version}`) : ""}`, tag, tone,
    img: v.fotos[0] ? `url("${v.fotos[0].url}")` : undefined, t: bi(v.ti, es) || E2("Sin nombre", "Untitled"), when: fx ? `${diaCorto(fx.dia, es)} · ${hora(fx.h0)} – ${hora(fx.h1)}` : cuando(c, v), where: donde(c, v), ...chipsFechas(c, e),
    progT: tix && X.ventas ? E2(`${X.ventas.kpi.vendidos} ${X.ventas.kpi.capacidad ? `de ${X.ventas.kpi.capacidad} ` : ""}${F.f.cntL.es} vendidos`, `${X.ventas.kpi.vendidos} ${X.ventas.kpi.capacidad ? `of ${X.ventas.kpi.capacidad} ` : ""}${F.f.cntL.en} sold`) : tix ? E2(`${v.boletos.reduce((a, b) => a + b.cap, 0)} ${F.f.cntL.es} configurados`, `${v.boletos.reduce((a, b) => a + b.cap, 0)} ${F.f.cntL.en} set up`) : v.entrada === "rsvp" ? (v.cupo ? E2(`Cupo de ${v.cupo} personas`, `${v.cupo} spots`) : E2("RSVP sin límite", "RSVP with no limit")) : E2("Entrada libre, sin lista", "Free entry, no list"),
    progR: tix ? (X.ventas?.venta === "abierta" ? E2("VENDIENDO", "SELLING") : X.ventas?.venta === "pausada" ? E2("VENTA PAUSADA", "SALES PAUSED") : X.ventas?.venta === "cerrada" ? E2("VENTA CERRADA", "SALES CLOSED") : E2("SIN VENTA", "NOT SELLING")) : "",
    ...(tix && X.ventas ? { pct: `${Math.min(100, Math.round((X.ventas.kpi.vendidos * 100) / Math.max(1, X.ventas.kpi.capacidad)))}%`, barC: "var(--tl-signal)" } : {}),
    stats: [{ k: E2("ENTRADA", "ENTRY"), v: tix ? E2("Boletos", "Tickets") : v.entrada === "rsvp" ? "RSVP" : E2("Libre", "Free"), s: tix && v.boletos.length ? E2(`desde ${dinero(Math.min(...v.boletos.map((b) => b.p)))}`, `from ${dinero(Math.min(...v.boletos.map((b) => b.p)))}`) : E2("gratis", "free") },
      { k: E2("EDAD", "AGE"), v: v.edad ? `${v.edad}+` : E2("Todas", "All"), s: v.edad ? E2("el portero pide ID", "ID checked at the door") : E2("familias", "families") },
      { k: E2("FOTOS", "PHOTOS"), v: String(v.fotos.length), s: E2(`de ${X.cfg.fotosMax}`, `of ${X.cfg.fotosMax}`) }],
    mainL: enviable ? (X.org.verificado ? E2("Publicar", "Publish") : E2("Enviar a revisión", "Send for review")) : undefined, onMain: enviar,
    // C-003 · Ver página y Copiar enlace (publicado), Editar, Repetir y Patrocinar (publicado y por venir; solo quien maneja los cobros).
    tools: [...(publico ? [{ l: E2("Ver página", "View page"), icon: "search", onClick: () => c.nav(`/eventos/${e.slug}`) },
        { l: E2("Copiar enlace", "Copy link"), icon: "share", onClick: () => { void navigator.clipboard?.writeText(`${location.origin}/eventos/${e.slug}`).catch(() => undefined); c.toast(E2("Enlace copiado.", "Link copied.")); } }] : []),
      ...(editable ? [{ l: E2("Editar", "Edit"), icon: "edit", onClick: () => c.det(`evt:edit:${e.id}`) }] : []), { l: E2("Repetir otro día", "Repeat another day"), icon: "calendar", onClick: repetir },
      ...(publico && X.cobra && !X.puertaCierra && (X.patVivo || e.fechas.some((f) => f.st === "scheduled" && !f.pasada)) ? [{ l: X.patVivo ? E2("Patrocinio", "Sponsorship") : E2("Patrocinar", "Sponsor"), icon: "star", onClick: () => { c.setUi({ pePaso: 0, peDesde: "hoy" }); c.det(`evt:pat:${e.id}`); } }] : []),
      ...(e.puedeApelar ? [{ l: E2("Apelar", "Appeal"), icon: "scale", onClick: () => c.nav(RUTA_APELAR(e.id)) }] : [])] });
  // Lo que pasó con la revisión (triángulo: lo que decidió To'Latino se ve aquí con su motivo).
  if (e.hidden) out.push({ type: "note", tone: "danger", icon: "ban", t: E2(`OCULTO POR TO’LATINO · No sale en Eventos ni en tu página. Motivo: ${e.hidden}`, `HIDDEN BY TO’LATINO · It does not show in Events or on your page. Reason: ${e.hidden}`),
    cta: e.puedeApelar ? E2("Apelar", "Appeal") : undefined, onCta: () => c.nav(RUTA_APELAR(e.id)) });
  // 9t · Espejo de Destacados de Eventos (Super Admin › Crecimiento › Destacados): To'Latino lo fijó arriba de Eventos de la ciudad, desde y hasta cuándo.
  if (e.destacado) {
    const fd = (iso: string) => new Date(iso).toLocaleString(es ? "es-US" : "en-US", { timeZone: c.d.hoy.tz, day: "numeric", month: "short" });
    // «hasta» es el comienzo del día siguiente (hora de la ciudad): el último día que sale es el de un minuto antes.
    const D0 = { ...e.destacado, hasta: new Date(Date.parse(e.destacado.hasta) - 60_000).toISOString() };
    out.push({ type: "note", tone: D0.sale ? "ok" : "ink", icon: "star", t: D0.luego
      ? E2(`DESTACADO POR TO’LATINO · Del ${fd(D0.desde)} al ${fd(D0.hasta)} sale arriba de Eventos de tu ciudad y primero en la lista de su día. No cuesta nada.`, `FEATURED BY TO’LATINO · From ${fd(D0.desde)} to ${fd(D0.hasta)} it shows at the top of Events in your city and first in its day’s list. It costs nothing.`)
      : D0.sale ? E2(`DESTACADO POR TO’LATINO · Sale arriba de Eventos de tu ciudad y primero en la lista de su día hasta el ${fd(D0.hasta)}. No cuesta nada.`, `FEATURED BY TO’LATINO · It shows at the top of Events in your city and first in its day’s list until ${fd(D0.hasta)}. It costs nothing.`)
      : E2("DESTACADO POR TO’LATINO · Ahora no sale: el evento no se ve en Eventos (oculto, pausado o sin fechas por delante).", "FEATURED BY TO’LATINO · Not showing now: the event is not visible in Events (hidden, paused or with no upcoming dates).") });
  }
  if (e.st === "review") out.push({ type: "note", tone: "info", icon: "clock", t: E2(`EN REVISIÓN · To’Latino lo revisa en ${X.cfg.revisionH} h. Nada se publica antes; te avisamos.`, `UNDER REVIEW · To’Latino reviews it within ${X.cfg.revisionH} h. Nothing goes live before; we will let you know.`) });
  if (e.st === "changes") out.push({ type: "note", tone: "warn", icon: "edit", t: E2(`To’Latino pide un cambio: ${e.nota ?? ""}. Cámbialo y envíalo otra vez.`, `To’Latino asks for a change: ${e.nota ?? ""}. Change it and send it again.`), cta: E2("Editar", "Edit"), onCta: () => c.det(`evt:edit:${e.id}`) });
  if (e.st === "rejected") out.push({ type: "note", tone: "danger", icon: "warning", t: E2(`No se publicó: ${e.nota ?? ""}.`, `It was not published: ${e.nota ?? ""}.`), cta: e.puedeApelar ? E2("Apelar", "Appeal") : undefined, onCta: () => c.nav(RUTA_APELAR(e.id)) });
  if (e.apelacion) out.push({ type: "note", tone: "ink", icon: "scale", t: e.apelacion.estado === "open" ? E2(`Apelaste (${e.apelacion.numero}). Otra persona del equipo lo revisa.`, `You appealed (${e.apelacion.numero}). Another team member reviews it.`) : e.apelacion.estado === "lifted" ? E2(`Apelación ${e.apelacion.numero}: tenías razón.`, `Appeal ${e.apelacion.numero}: you were right.`) : E2(`Apelación ${e.apelacion.numero}: se mantuvo la decisión.`, `Appeal ${e.apelacion.numero}: the decision stands.`) });
  if (e.pending === "review") out.push({ type: "note", tone: "info", icon: "clock", t: E2(`CAMBIO EN REVISIÓN · Cambiaste ${cambiosL(c, e.cambios)}. To’Latino lo revisa en ${X.cfg.revisionH} h; mientras, sigue en vivo la versión anterior.`, `CHANGE UNDER REVIEW · You changed ${cambiosL(c, e.cambios)}. To’Latino reviews it within ${X.cfg.revisionH} h; meanwhile, the previous version stays live.`) });
  if (e.pending === "changes") out.push({ type: "note", tone: "warn", icon: "edit", t: E2(`Tu cambio necesita algo más: ${e.pendingNota ?? ""}. Sigue en vivo la versión anterior.`, `Your change needs something else: ${e.pendingNota ?? ""}. The previous version stays live.`), cta: E2("Editar", "Edit"), onCta: () => c.det(`evt:edit:${e.id}`) });
  if (e.pending === "rejected") out.push({ type: "note", tone: "danger", icon: "warning", t: E2(`Tu cambio no se aprobó: ${e.pendingNota ?? ""}. Sigue en vivo la versión anterior.`, `Your change was not approved: ${e.pendingNota ?? ""}. The previous version stays live.`) });
  if (e.st === "draft") out.push({ type: "note", tone: "ink", icon: "lock", t: E2("Borrador: solo tú lo ves. Envíalo cuando esté listo.", "Draft: only you see it. Send it when it is ready.") });
  if (tix) out.push(...ventaBloques(c, e));
  // 6f · FECHAS de la serie, QUIÉN SE PRESENTA · SOLO ESTA FECHA, POR DÍA · CUÁNTOS VAN y VENDIDOS POR DÍA.
  out.push(...seriesBloques(c, e, v, F));
  // 6e · Venta pausada / cambiar fecha u hora / cancelar con devolución total / avisos a los que van / el dinero por fecha.
  out.push(...cambiosBloques(c, e, v));
  // 6g · PUERTA: adentro y «Abrir modo puerta», PORTEROS · ESCANEAN EN LA PUERTA y REGLAS DE PUERTA.
  out.push(...puertaFicha(c, e));
  out.push(asiLoVe(c, F, e.pending ? d : v));
  // 6b · QUIÉN VA (RSVP con personas; contar en la puerta llega con 6g). Nombre + inicial: nunca teléfono.
  if (v.entrada === "rsvp") {
    const Q = X.quien, vivos = Q.filter((q) => q.st === "going"), pers = vivos.reduce((a, q) => a + q.party, 0);
    out.push({ type: "kpis", cols: "repeat(3,minmax(0,1fr))", items: [
      { k: E2("VAN", "GOING"), v: String(pers), s: E2(`${vivos.length} RSVP`, `${vivos.length} RSVPs`) },
      { k: E2("CUPO", "SPOTS"), v: v.cupo ? String(v.cupo) : "—", s: v.cupo ? E2(`quedan ${Math.max(0, v.cupo - pers)}`, `${Math.max(0, v.cupo - pers)} left`) : E2("sin límite", "no limit") },
      { k: E2("YA NO VAN", "NOT GOING"), v: String(Q.filter((q) => q.st === "cancelled").length), s: E2("liberaron su lugar", "freed their spot") }] });
    const ST: Record<string, [string, string]> = { going: ["VA", "GOING"], cancelled: ["YA NO VA", "NOT GOING"], expired: ["NO LLEGÓ A TIEMPO", "DID NOT ARRIVE IN TIME"], attended: ["LLEGÓ", "ARRIVED"] };
    out.push(Q.length ? { type: "rows", k: E2(`QUIÉN VA · ${pers}`, `WHO IS GOING · ${pers}`), items: Q.map((q, i) => ({ key: `q${i}`, icon: "users", t: q.nombre, s: `${q.party === 1 ? E2("1 persona", "1 person") : E2(`${q.party} personas`, `${q.party} people`)} · ${diaCorto(q.dia, es)}`,
      tag: E2(...(ST[q.st] ?? ["", ""])), tone: q.st === "going" ? "signal" : "neutral", compact: true, chev: false, dim: q.st !== "going" })) }
      : { type: "empty", icon: "users", t: E2("Todavía nadie dice que va", "Nobody has RSVP’d yet"), s: E2("Cuando alguien toque «Voy» en tu evento, sale aquí con cuántas personas van.", "When someone taps “I’m going” on your event, they show here with how many are coming.") });
  }
  if (e.log.length) out.push({ type: "timeline", k: E2("REVISIÓN", "REVIEW"), items: e.log.map((l) => ({ t: DEC[l.decision] ? E2(...DEC[l.decision]!) : l.decision, s: `${l.by === "staff" ? "TO’LATINO" : l.by === "auto" ? E2("AUTOMÁTICO · VERIFICADO", "AUTOMATIC · VERIFIED") : E2("TÚ", "YOU")} · ${new Date(l.at).toLocaleString(es ? "es-US" : "en-US", { timeZone: c.d.hoy.tz, day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}${l.nota ? ` · ${l.nota}` : ""}` })) });
  return { blocks: out, ed: null };
}
/* Seguridad · S-69 · Lo que lee quien lleva «Eventos» sin «Cobros» donde iría el dinero. */
const SIN_COBROS = (E2: Ctx["E2"]) => E2("El dinero de este evento lo ve quien tiene la parte «Cobros». Tú ves los boletos, las órdenes y quién compró. Si te hace falta, pídesela al dueño: se da en Más › Equipo.", "Only people with the “Payouts” part see this event’s money. You see tickets, orders and who bought. If you need it, ask the owner: it is set in More › Team.");
/* 6c · Lo vendido (evView): estado de la venta y por qué no vende, KPI, boletos, mesas, dinero, códigos y compradores. */
function ventaBloques(c: Ctx, e: EvtPanel): (Bloque | null)[] {
  const { E2, es } = c, X = c.evt!, V = X.ventas, out: (Bloque | null)[] = [];
  if (!V) return [{ type: "note", tone: "info", icon: "ticket", t: E2("Tus boletos, mesas y extras están guardados. Se venden cuando el evento esté publicado.", "Your tickets, tables and extras are saved. They go on sale once the event is live.") }];
  const fee = X.fee, feeL = fee ? `${(fee.bp / 100).toLocaleString(es ? "es-US" : "en-US")} % + ${dinero(fee.fixed)}` : "";
  if (V.venta === "abierta") out.push({ type: "note", tone: "ok", icon: "ticket", t: E2("VENDIENDO · El precio que pones es el que paga el cliente: cargos incluidos. En la puerta no se venden boletos.", "SELLING · The price you set is what the customer pays: fees included. No tickets are sold at the door.") });
  else if (!V.pro) out.push({ type: "note", tone: "warn", icon: "lock", t: siVendePro(c, E2("La venta de boletos es parte de Pro. Con Free tu evento se ve, pero no se venden boletos.", "Ticket sales are part of Pro. On Free your event shows, but tickets are not sold."), E2("Tu evento se ve, pero no se venden boletos.", "Your event shows, but tickets are not sold.")), ...ctaPro(c, E2("Ver Pro", "See Pro")) });
  else if (!V.cobros && !tieneCobros(c)) out.push({ type: "note", tone: "warn", icon: "card", t: E2("Los boletos todavía no se venden: falta encender Cobros. Pídeselo al dueño o a quien tiene el permiso «Cobros».", "Tickets are not on sale yet: Payouts must be turned on. Ask the owner or someone with the “Payouts” permission.") });
  else if (!V.cobros) out.push({ type: "note", tone: "warn", icon: "card", t: E2(`Para vender boletos, enciende Cobros: tu cuenta de cobro recibe lo vendido ${diaSemanaTxt(X.cfg.pagoDia, true)} después del evento.`, `To sell tickets, turn on Payouts: your payout account receives sales the ${diaSemanaTxt(X.cfg.pagoDia, false)} after the event.`), cta: E2("Ir a Cobros", "Go to Payouts"), onCta: () => c.go("pay") });
  else if (V.aviso) out.push({ type: "note", tone: "ink", icon: "ticket", t: V.aviso });
  const k = V.kpi, conC = tieneCobros(c), m = conC ? V.dinero : null; // S-69 y S-151 · lo cobrado, la comisión, lo devuelto y lo que llega: solo con Cobros (el servidor tampoco lo manda)
  out.push({ type: "kpis", cols: "repeat(3,minmax(0,1fr))", items: [
    { k: E2("VENDIDO", "SOLD"), v: String(k.vendidos), s: k.capacidad ? E2(`de ${k.capacidad}`, `of ${k.capacidad}`) : undefined },
    { k: E2("MESAS", "TABLES"), v: String(k.mesas), s: k.mesasCap ? E2(`de ${k.mesasCap}`, `of ${k.mesasCap}`) : undefined },
    { k: E2("ÓRDENES", "ORDERS"), v: String(k.ordenes), ...(conC ? { s: m ? dinero(m.bruto) : E2("pagadas en To'Latino", "paid on To'Latino") } : {}) }] });
  if (k.antes && !conC) out.push({ type: "note", tone: "info", icon: "ticket", t: E2(`${k.antes === 1 ? "1 orden es" : `${k.antes} órdenes son`} del dueño anterior: esos boletos valen igual en tu puerta.`, `${k.antes === 1 ? "1 order belongs" : `${k.antes} orders belong`} to the previous owner: those tickets are just as valid at your door.`) });
  if (k.antes && conC) out.push({ type: "note", tone: "info", icon: "wallet", t: E2(`${k.antes === 1 ? "1 orden es" : `${k.antes} órdenes son`} del dueño anterior: esos boletos valen igual en tu puerta, pero su dinero es de esa persona y no está en estas cuentas.`, `${k.antes === 1 ? "1 order belongs" : `${k.antes} orders belong`} to the previous owner: those tickets are just as valid at your door, but the money is theirs and isn’t in these totals.`) });
  if (V.tipos.length) out.push({ type: "rows", k: E2("BOLETOS", "TICKETS"), items: V.tipos.map((x, i) => ({ key: `t${i}`, icon: "ticket", t: x.n, s: `${dinero(x.p)} · ${E2(`${x.vendidos} ${x.vendidos === 1 ? "vendido" : "vendidos"}`, `${x.vendidos} sold`)}`,
    tag: x.quedan === 0 ? E2("AGOTADO", "SOLD OUT") : E2(`QUEDAN ${x.quedan}`, `${x.quedan} LEFT`), tone: x.quedan === 0 ? "danger" : x.quedan <= 10 ? "pro" : "neutral", compact: true, chev: false })) });
  if (V.mesas.length || k.mesasCap) out.push(V.mesas.length ? { type: "rows", k: E2("MESAS · QUIÉN LAS TIENE", "TABLES · WHO HAS THEM"), items: V.mesas.map((m, i) => ({ key: `m${i}`, icon: "drink", t: m.n, s: `${m.quien} · ${m.num}`, compact: true, chev: false })) }
    : { type: "note", tone: "ink", icon: "drink", t: E2("Todavía no se vende ninguna mesa.", "No table sold yet.") });
  // S-69 · El dinero, solo con la parte «Cobros» (el servidor no lo manda); quien no la tiene lee por qué y a quién pedirla.
  if (!m) out.push({ type: "note", tone: "ink", icon: "lock", t: SIN_COBROS(E2) });
  else out.push({ type: "kv", cols: 2, items: [
    { k: E2("BRUTO", "GROSS"), v: dinero(m.bruto) }, { k: E2("DEPÓSITOS DE MESA", "TABLE DEPOSITS"), v: dinero(m.depositos) }, { k: E2("EXTRAS", "EXTRAS"), v: dinero(m.extras) },
    { k: E2("DESCUENTOS (CÓDIGOS)", "DISCOUNTS (CODES)"), v: m.descuentos ? `−${dinero(m.descuentos)}` : dinero(0) },
    { k: E2(`COMISIÓN TO'LATINO ${feeL} POR BOLETO`, `TO'LATINO FEE ${feeL} PER TICKET`), v: `−${dinero(m.comision)}` },
    { k: E2(`TE LLEGA · A TU BANCO CON EL PAGO DEL ${diaSemana(X.cfg.bancoDia, true).toUpperCase()} DE LA SEMANA SIGUIENTE AL EVENTO`, `YOU GET · TO YOUR BANK WITH THE ${diaSemana(X.cfg.bancoDia, false).toUpperCase()} PAYOUT OF THE WEEK AFTER THE EVENT`), v: dinero(m.neto), fg: "var(--tl-open-text)" }] });
  if (X.puertaCierra) return out; // S-147 · códigos, reenviar, devolver y cortesías: desde otro aparato
  // Códigos de descuento.
  const leeUsos = (t: unknown) => leerEntero(t, { min: 1, max: 10000 }), leeDesc = (t: unknown) => (Fc.d.kind === "pct" ? leerEntero(t, { min: 1, max: 100 }) : leerDinero(t, LIM_NUM.boletoVenta));
  const Fc = c.form<{ code: string; kind: "pct" | "amount"; value: string; usos: string }>(`det:evcod:${e.id}`, { code: "", kind: "pct", value: "10", usos: "20" });
  out.push({ type: "group", k: E2("CÓDIGOS DE DESCUENTO", "DISCOUNT CODES") });
  out.push({ type: "note", tone: "info", icon: "info", t: conC ? E2("El descuento sale de lo tuyo: baja el precio del boleto, no la comisión de To'Latino.", "The discount comes out of your share: it lowers the ticket price, not To'Latino's fee.") : E2("El descuento baja el precio del boleto para quien use el código.", "The discount lowers the ticket price for whoever uses the code.") });
  if (X.codigos.length) out.push({ type: "rows", items: X.codigos.map((x) => ({ key: x.id, icon: "hash", t: x.code, s: `${x.kind === "pct" ? `−${x.value} %` : `−${dinero(x.value)}`} · ${E2(`${x.usados} de ${x.usos} usos`, `${x.usados} of ${x.usos} uses`)}${x.apartados ? E2(` · ${x.apartados} en un pago`, ` · ${x.apartados} in checkout`) : ""}`,
    chev: false, tgOn: x.on, onTg: () => c.run(() => evtCodigoCambiar(c.d.id, x.id, !x.on), x.on ? E2("Código apagado.", "Code off.") : E2("Código encendido.", "Code on.")) })) });
  out.push({ type: "field", k: E2("CÓDIGO", "CODE"), val: Fc.d.code, onChange: (v) => Fc.set({ code: v.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 16) }), ph: E2("Ej. AMIGOS10", "e.g. FRIENDS10") });
  out.push({ type: "chips", items: [{ l: E2("Porcentaje", "Percent"), v: Fc.d.kind === "pct" ? "selected" : "filter", onClick: () => Fc.set({ kind: "pct", value: "10" }) }, { l: E2("Monto fijo", "Fixed amount"), v: Fc.d.kind === "amount" ? "selected" : "filter", onClick: () => Fc.set({ kind: "amount", value: "5" }) }] });
  out.push(Fc.d.kind === "pct" ? cajaCantidad(E2, { k: E2("DESCUENTO · %", "DISCOUNT · %"), val: Fc.d.value, decimales: 0, min: 1, max: 100, suf: "%", onChange: (value) => Fc.set({ value }) })
    : cajaDinero(E2, { k: E2("DESCUENTO · $", "DISCOUNT · $"), val: Fc.d.value, cero: false, ...LIM_NUM.boletoVenta, onChange: (value) => Fc.set({ value }) }));
  out.push(cajaCantidad(E2, { k: E2("USOS", "USES"), val: Fc.d.usos, decimales: 0, min: 1, max: 10000, onChange: (usos) => Fc.set({ usos }) }));
  out.push({ type: "acts", items: [{ l: E2("Crear código", "Create code"), icon: "plus", v: "primary", onClick: () => c.run(() => noSiMal([Fc.d.value, leeDesc], [Fc.d.usos, leeUsos]) ?? evtCodigoCrear(c.d.id, e.id, { code: Fc.d.code, kind: Fc.d.kind, value: numeroDe(Fc.d.value, leeDesc, 0), usos: numeroDe(Fc.d.usos, leeUsos, 0) }), E2("Código creado.", "Code created."), () => Fc.set({ code: "" })) }] } as Bloque);
  // Compradores (nombre + inicial; nunca teléfono ni correo).
  // 6d · «Devolver» (total o por boleto, 100 %; pide la parte de Cobros): se cargan los boletos de la orden y se confirma lo que vuelve.
  const puedeDev = conC;
  const abrirDev = async (num: string) => { const L = await evtBoletosOrden(c.d.id, num).catch(() => null); if (!L) { c.toast(E2("No se pudo cargar. Revisa tu conexión.", "Could not load. Check your connection.")); return; } const vivos = L.filter((x) => x.estado === "valid");
    c.setUi({ evDev: { num, L, sel: vivos.map((x) => x.code), k: uuid() } }); };
  const fil = (c.ui.evBuy as string) ?? "all", q = String(c.ui.evBuyQ ?? "").toLowerCase();
  // Cómo quedó la orden (estadoOrden, del servidor); sin Cobros no se dice si se devolvió: solo que no queda nada por usar.
  const QUEDO = { devuelta: E2("DEVUELTA", "REFUNDED"), parte: E2("DEVUELTA EN PARTE", "PARTLY REFUNDED"), usada: E2("USADA", "USED"), anulada: E2("ANULADA", "VOID") };
  const L = V.compradores.filter((b) => (fil === "mesa" ? b.mesa : fil === "extras" ? b.extras : true) && (!q || b.quien.toLowerCase().includes(q) || b.num.toLowerCase().includes(q)));
  out.push({ type: "group", k: E2(`COMPRADORES · ${V.compradores.length}`, `BUYERS · ${V.compradores.length}`) });
  out.push({ type: "chips", items: ([["all", E2("Todos", "All")], ["mesa", E2("Con mesa", "With table")], ["extras", E2("Con extras", "With extras")]] as const).map(([kk, l]) => ({ l, v: fil === kk ? "selected" : "filter", onClick: () => c.setUi({ evBuy: kk }) })) });
  if (V.compradores.length > 6) out.push({ type: "search", val: String(c.ui.evBuyQ ?? ""), ph: E2("Nombre u orden", "Name or order"), onChange: (v) => c.setUi({ evBuyQ: v }), onClear: () => c.setUi({ evBuyQ: "" }) });
  out.push(L.length ? { type: "evbuy", items: L.map((b) => ({ key: b.num, ini: b.quien.split(/\s+/).map((w) => w[0] ?? "").join("").slice(0, 2).toUpperCase(), n: b.quien, m: b.num, open: c.ui.evBuyOpen === b.num,
    onClick: () => c.setUi({ evBuyOpen: c.ui.evBuyOpen === b.num ? null : b.num }),
    lines: [{ icon: "ticket", l: `${b.boletos} ${b.boletos === 1 ? E2("boleto", "ticket") : E2("boletos", "tickets")}${b.mesa ? E2(" · con mesa", " · with table") : ""}${b.extras ? E2(" · con extras", " · with extras") : ""}` },
      ...(b.devuelto ? [{ icon: "dollar", l: E2(`Devuelto ${dinero(b.devuelto)}${b.vivos ? "" : " · sin boletos por usar"}`, `Refunded ${dinero(b.devuelto)}${b.vivos ? "" : " · no tickets left to use"}`), tone: "pro" as const }] : []),
      ...(b.antes ? [{ icon: "wallet", l: E2("La vendió el dueño anterior", "Sold by the previous owner") }] : [])],
    tag: conC ? (b.estado ? QUEDO[b.estado] : undefined) : b.vivos ? undefined : E2("SIN BOLETOS POR USAR", "NO TICKETS LEFT TO USE"), tone: b.estado || !b.vivos ? "neutral" : undefined, dim: !b.vivos,
    det: [{ l: E2("Orden", "Order"), v: b.num }, { l: E2("Compró", "Bought"), v: new Date(b.at).toLocaleString(es ? "es-US" : "en-US", { timeZone: c.d.hoy.tz, day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) }],
    acts: [{ l: E2("Reenviar boletos", "Resend tickets"), icon: "share", onClick: () => c.run(() => evtReenviar(c.d.id, b.num), E2("Le llegó un aviso con sus boletos.", "They got a notice with their tickets.")) },
      ...(b.vivos && puedeDev && !b.antes ? [{ l: E2("Devolver", "Refund"), icon: "dollar", onClick: () => void abrirDev(b.num) }] : [])] })) }
    : { type: "empty", icon: "ticket", t: V.compradores.length ? E2("Nadie con ese filtro", "Nobody with that filter") : E2("Todavía nadie compra", "Nobody has bought yet"), s: E2("Cuando alguien compre en To'Latino, sale aquí con su nombre e inicial.", "When someone buys on To'Latino, they show here with their first name and initial.") });
  out.push(...devolverBloques(c), ...despuesBloques(c, e));
  return out;
}

/* 6d · «Devolver» a un comprador (con confirmación): qué boletos (los usados no), cuánto vuelve (el precio de cada uno; la comisión no se
   cobra) y el aviso. El servidor lo vuelve a calcular y lo hace idempotente con la clave de este intento. */
type DevUi = { num: string; L: { code: string; tipo: string; precio: number; estado: string; quien: string }[]; sel: string[]; k: string };
function devolverBloques(c: Ctx): Bloque[] {
  const { E2 } = c, D = c.ui.evDev as DevUi | undefined;
  if (!D) return [];
  const total = D.L.filter((x) => D.sel.includes(x.code)).reduce((s, x) => s + x.precio, 0);
  const ST: Record<string, [string, string]> = { valid: ["VÁLIDO", "VALID"], used: ["USADO · NO SE DEVUELVE", "USED · NOT REFUNDABLE"], refunded: ["DEVUELTO", "REFUNDED"], void: ["ANULADO", "VOID"] };
  return [
    { type: "group", k: E2(`DEVOLVER · ORDEN ${D.num}`, `REFUND · ORDER ${D.num}`) },
    { type: "rows", items: D.L.map((x) => ({ key: x.code, icon: "ticket", t: `${x.tipo} · ${x.code}`, s: `${dinero(x.precio)} · ${x.quien}`, tag: E2(...(ST[x.estado] ?? ["", ""])), tone: x.estado === "valid" ? "signal" : "neutral", compact: true, chev: false, dim: x.estado !== "valid",
      sel: x.estado === "valid" ? { on: D.sel.includes(x.code), onClick: () => c.setUi({ evDev: { ...D, sel: D.sel.includes(x.code) ? D.sel.filter((y) => y !== x.code) : [...D.sel, x.code] } }) } : undefined })) },
    { type: "note", tone: "warn", icon: "dollar", t: E2(`Le devolvemos ${dinero(total)} a su tarjeta (3–5 días hábiles) y esos boletos dejan de entrar. La comisión de To'Latino de esos boletos no se cobra. Si la orden queda sin boletos, también vuelven sus extras.`, `We refund ${dinero(total)} to their card (3–5 business days) and those tickets stop working. To'Latino's fee on those tickets is not charged. If the order has no tickets left, its extras are refunded too.`) },
    { type: "acts", items: [{ l: total > 0 ? E2(`Devolver ${dinero(total)}`, `Refund ${dinero(total)}`) : E2("Elige qué boletos", "Pick which tickets"), v: "danger", icon: "check", off: c.pending || !D.sel.length,
        onClick: () => c.run(() => evtDevolver(c.d.id, D.num, D.sel, D.k), (r: { monto?: number; devolucion?: string }) => r?.devolucion === "en_camino" ? E2(`Los boletos ya no entran. La devolución de ${dinero(r.monto ?? 0)} va en camino: se manda sola. Le avisamos.`, `The tickets no longer get in. The ${dinero(r.monto ?? 0)} refund is on its way: it is sent automatically. We let them know.`)
          : r?.devolucion === "fallida" ? E2(`Los boletos ya no entran, pero la devolución de ${dinero(r.monto ?? 0)} no salió: el equipo de To'Latino ya tiene el aviso.`, `The tickets no longer get in, but the ${dinero(r.monto ?? 0)} refund did not go through: the To'Latino team already has the alert.`)
          : E2("Devuelto. Le avisamos y los boletos ya no entran.", "Refunded. We let them know and the tickets no longer get in."), () => c.setUi({ evDev: null })) },
      { l: E2("Cancelar", "Cancel"), v: "secondary", onClick: () => c.setUi({ evDev: null }) }] },
  ];
}

/* 6d · Cortesías (evCompDet), LISTA DE ESPERA, devoluciones, transferencias y ayuda con órdenes del evento abierto. */
function despuesBloques(c: Ctx, e: EvtPanel): Bloque[] {
  const { E2, es } = c, X = c.evt!, D = X.despues, W = X.espera, V = X.ventas, out: Bloque[] = [];
  if (!D || !V) return out;
  const cuando2 = (at: string) => new Date(at).toLocaleString(es ? "es-US" : "en-US", { timeZone: c.d.hoy.tz, day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
  // LISTA DE ESPERA · N (nombre + inicial, cuántos, estado) y «Avisar a la lista» solo si hay lugar.
  if (W && (W.filas.length || V.tipos.some((t) => t.quedan === 0))) {
    out.push({ type: "group", k: E2(`LISTA DE ESPERA · ${W.esperan}`, `WAITLIST · ${W.esperan}`) });
    out.push({ type: "kpis", cols: "repeat(3,minmax(0,1fr))", items: [{ k: E2("ESPERAN", "WAITING"), v: String(W.esperan), s: E2(`${W.personas} personas`, `${W.personas} people`) },
      { k: E2("CON LUGAR AHORA", "OFFERED NOW"), v: String(W.ofertas), s: E2("tienen su tiempo para pagar", "have their time to pay") }, { k: E2("COMPRARON", "BOUGHT"), v: String(W.compraron), s: E2("desde la lista", "from the list") }] });
    const ST: Record<string, [string, string]> = { waiting: ["ESPERA", "WAITING"], offered: ["SE LE OFRECIÓ", "OFFERED"], converted: ["COMPRÓ", "BOUGHT"], left: ["SALIÓ", "LEFT"], expired: ["NO PAGÓ A TIEMPO", "DID NOT PAY IN TIME"] };
    if (W.filas.length) out.push({ type: "rows", items: W.filas.slice(0, 30).map((x, i) => ({ key: `w${i}`, icon: "users", t: `${x.pos ? `#${x.pos} · ` : ""}${x.quien}`, s: `${x.party === 1 ? E2("1 persona", "1 person") : E2(`${x.party} personas`, `${x.party} people`)} · ${cuando2(x.at)}`,
      tag: E2(...(ST[x.estado] ?? ["", ""])), tone: x.estado === "waiting" ? "pro" : x.estado === "offered" || x.estado === "converted" ? "signal" : "neutral", compact: true, chev: false, dim: !["waiting", "offered"].includes(x.estado) })) });
    out.push(W.esperan && W.libres ? { type: "note", tone: "ok", icon: "bell", t: E2(`Hay ${W.libres} lugar(es) libre(s): avisa a la lista. Cada persona, en orden, tiene su tiempo para pagar (Configuración).`, `There are ${W.libres} free spot(s): notify the list. Each person, in order, gets their time to pay (Settings).`), cta: E2("Avisar a la lista", "Notify the list"),
      onCta: () => c.run(() => evtAvisarLista(c.d.id, e.id), (r: { n?: number }) => E2(`Avisamos a ${r?.n ?? 0}. Si no pagan a tiempo, pasa a la siguiente.`, `We notified ${r?.n ?? 0}. If they do not pay in time, it goes to the next.`)) }
      : { type: "note", tone: "info", icon: "info", t: W.esperan ? E2("Cuando se libere un lugar (alguien cancela, devuelves un boleto o subes la cantidad en el editor), se le ofrece solo a la siguiente de la lista.", "When a spot opens up (someone cancels, you refund a ticket or raise the quantity in the editor), it is offered automatically to the next on the list.")
        : E2("Cuando se agota, la gente se anota aquí y, si se libera un lugar, se le ofrece en orden de llegada.", "When it sells out, people join here and, if a spot opens up, it is offered in order of arrival.") });
  }
  // DAR CORTESÍA (nombre, teléfono opcional, cuántas; el tipo del que salen).
  const Fc = c.form<{ n: string; tel: string; q: number; tipo: string }>(`det:evcomp:${e.id}`, { n: "", tel: "", q: 1, tipo: "" });
  out.push({ type: "group", k: E2(`CORTESÍAS · ${D.cortesiasDadas} DE ${D.cortesiasTope}`, `COMPS · ${D.cortesiasDadas} OF ${D.cortesiasTope}`) });
  out.push({ type: "note", tone: "info", icon: "ticket", t: E2("Entra gratis con su QR y en la puerta cuenta como un boleto. Con su teléfono, le avisamos con el enlace para recibirla en To'Latino; sin teléfono, la puerta la busca por nombre. Salen de tus boletos y nunca se venden.", "They get in free with their QR and it counts at the door like a ticket. With their phone, we send them the link to receive it on To'Latino; without a phone, the door finds it by name. Comps come out of your tickets and are never sold.") });
  if (D.cortesias.length) out.push({ type: "rows", items: D.cortesias.map((x) => ({ key: x.num, icon: "ticket", t: `${x.nombre} · ${x.q} ${x.q === 1 ? E2("entrada", "entry") : E2("entradas", "entries")}`,
    s: `${x.num} · ${x.sms === "recibida" ? E2("la recibió en su cuenta", "received in their account") : x.sms === "pendiente" ? E2("aviso enviado · esperando que la reciba", "notice sent · waiting to be received") : x.sms === "vencida" ? E2("no la recibió: la puerta la busca por nombre", "not received: the door finds it by name") : E2("sin teléfono: la puerta la busca por nombre", "no phone: the door finds it by name")}`,
    tag: x.vivas ? E2("VÁLIDA", "VALID") : x.usadas ? E2("USADA", "USED") : E2("QUITADA", "REMOVED"), tone: x.vivas ? "signal" : "neutral", compact: true, chev: false, dim: !x.vivas,
    acts: x.vivas ? [{ l: E2("Quitar", "Remove"), icon: "close", v: "secondary", onClick: () => c.run(() => evtQuitarCortesia(c.d.id, x.num), E2("Cortesía quitada. El lugar volvió a la venta.", "Comp removed. The spot went back on sale.")) }] : undefined })) });
  out.push({ type: "field", k: E2("NOMBRE", "NAME"), val: Fc.d.n, onChange: (v) => Fc.set({ n: v.slice(0, 40) }), ph: E2("Ej. DJ Cri Cri + 1", "e.g. DJ Cri Cri + 1") });
  out.push({ type: "field", k: E2("TELÉFONO · OPCIONAL", "PHONE · OPTIONAL"), val: Fc.d.tel, onChange: (v) => Fc.set({ tel: v.replace(/\D/g, "").slice(0, 10) }), ph: E2("10 dígitos", "10 digits") });
  out.push({ type: "step", t: E2("Cuántas entradas", "How many"), v: String(Fc.d.q), onM: () => Fc.set({ q: Math.max(1, Fc.d.q - 1) }), onP: () => Fc.set({ q: Math.min(10, Fc.d.q + 1) }) });
  if (V.tipos.length > 1) out.push({ type: "chips", k: E2("DE QUÉ BOLETO", "WHICH TICKET"), items: V.tipos.map((t, i) => ({ l: `${t.n}${t.quedan ? "" : E2(" · agotado", " · sold out")}`, v: (Fc.d.tipo || (i === 0 ? t.id : "")) === t.id ? "selected" : "filter", onClick: () => Fc.set({ tipo: t.id }) })) });
  out.push({ type: "acts", items: [{ l: E2("Dar cortesía", "Give comp"), icon: "plus", v: "primary", off: c.pending || Fc.d.n.trim().length < 2,
    onClick: () => c.run(() => evtCortesia(c.d.id, e.id, { nombre: Fc.d.n, tel: Fc.d.tel, q: Fc.d.q, tipo: Fc.d.tipo || null }), (r: { numero?: string; ya?: true }) => r.ya ? E2(`Esa cortesía ya estaba dada (${r.numero}). Si es otra, cambia el nombre.`, `That comp was already given (${r.numero}). If it is another one, change the name.`) : Fc.d.tel ? E2("Cortesía lista. Le avisamos a su teléfono para que la reciba en To'Latino.", "Comp ready. We notify their phone so they receive it on To'Latino.") : E2("Cortesía lista. En la puerta la buscan por nombre.", "Comp ready. At the door they find it by name."), () => Fc.set({ n: "", tel: "", q: 1 })) }] } as Bloque);
  // DEVOLUCIONES (cancelaciones del comprador y las tuyas) y TRANSFERENCIAS.
  if (tieneCobros(c)) { out.push({ type: "group", k: E2(`DEVOLUCIONES · ${D.devoluciones.length}`, `REFUNDS · ${D.devoluciones.length}`) });
  out.push(D.devoluciones.length ? { type: "rows", items: D.devoluciones.map((x, i) => ({ key: `d${i}`, icon: "dollar", t: `${x.quien} · ${x.num}`, s: x.que ? `${bi(x.que, es)} · ${cuando2(x.at)}` : `${x.por === "buyer" ? E2("Canceló", "Cancelled") : x.por === "admin" ? E2("La hizo To'Latino:", "Made by To'Latino:") : E2("Devolviste", "You refunded")} ${x.boletos} ${x.boletos === 1 ? E2("boleto", "ticket") : E2("boletos", "tickets")} · ${cuando2(x.at)}`,
      r: x.monto === null ? undefined : dinero(x.monto), tag: x.estado === "done" ? E2("DEVUELTO", "REFUNDED") : x.estado === "pending" ? E2("EN CAMINO", "ON THE WAY") : E2("FALLÓ", "FAILED"), tone: x.estado === "done" ? "signal" : x.estado === "pending" ? "pro" : "danger", compact: true, chev: false })) }
    : { type: "note", tone: "ink", icon: "dollar", t: E2("Nadie ha cancelado. Si alguien cancela (hasta el plazo de Configuración), se le devuelve lo pagado menos el cargo de servicio y el lugar vuelve a la venta.", "Nobody has cancelled. If someone cancels (within the Settings window), they get back what they paid minus the service fee and the spot goes back on sale.") }); }
  out.push({ type: "kv", cols: 2, items: [{ k: E2("TRANSFERIDOS", "TRANSFERRED"), v: String(D.transferidos) }, { k: E2("EN CAMINO A OTRA PERSONA", "ON THE WAY TO SOMEONE"), v: String(D.pendientes) }] });
  // AYUDA CON ÓRDENES (B-): la revisa To'Latino; aquí solo se ve.
  if (D.ayudas.length) {
    const MOT: Record<string, [string, string]> = { doble: ["Cobro doble", "Charged twice"], monto: ["El cobro no es el que vio", "Charge not what they saw"], sinbol: ["Pagó y no tiene boletos", "Paid, no tickets"], otro: ["Otra cosa del pago", "Other payment issue"] };
    out.push({ type: "group", k: E2(`AYUDA CON ÓRDENES · ${D.ayudas.length}`, `ORDER HELP · ${D.ayudas.length}`) });
    out.push({ type: "rows", items: D.ayudas.map((x) => ({ key: x.num, icon: "help", t: `${x.quien} · ${x.orden}`, s: [E2(...(MOT[x.motivo] ?? ["", ""])), cuando2(x.at)].filter(Boolean).join(" · "), tag: x.estado === "resolved" ? E2("RESUELTA", "RESOLVED") : E2("LA REVISA TO'LATINO", "TO'LATINO REVIEWING"), tone: x.estado === "resolved" ? "signal" : "pro", compact: true, chev: false })) });
  }
  return out;
}
const DEC: Record<string, [string, string]> = { submitted: ["Enviado a revisión", "Sent for review"], resubmitted: ["Enviado otra vez", "Sent again"], approved: ["Publicado", "Published"], changes: ["To’Latino pidió un cambio", "To’Latino asked for a change"], rejected: ["No se aprobó", "Not approved"] };
const CAMBIO_L: Record<string, Bi> = { dia: { es: "el día", en: "the day" }, h0: { es: "la hora", en: "the time" }, h1: { es: "la hora de terminar", en: "the end time" }, puertas: { es: "las puertas", en: "the doors" }, donde: { es: "el lugar", en: "the place" }, lugar: { es: "el lugar", en: "the place" }, dir: { es: "la dirección", en: "the address" }, cp: { es: "el código postal", en: "the ZIP code" }, edad: { es: "la edad", en: "the age" }, entrada: { es: "la entrada", en: "the entry" }, boletos: { es: "los boletos", en: "the tickets" }, mesas: { es: "las mesas", en: "the tables" }, extras: { es: "los extras", en: "the extras" },
  rep: { es: "cómo se repite", en: "how it repeats" }, span: { es: "los días seguidos", en: "the days in a row" }, dh: { es: "el horario de cada día", en: "each day’s hours" }, dcap: { es: "el aforo por día", en: "the daily capacity" } };
const cambiosL = (c: Ctx, k: string[]) => [...new Set(k.map((x) => bi(CAMBIO_L[x] ?? { es: x, en: x }, c.es)))].join(", ") || c.E2("algo que importa", "something important");

/* «Así lo ve el cliente» (pv del editor). */
function asiLoVe(c: Ctx, F: FormatoEvt, d: BorradorEvt): Bloque {
  const E2 = c.E2, tix = d.entrada === "tickets";
  const pv: [string, string][] = [
    [F.dark ? "drink" : "image", F.dark ? E2("Página oscura, de noche, con tu cartel grande.", "Dark night-style page with your big poster.") : E2("Página clara, con tu cartel grande.", "Light page with your big poster.")],
    ["calendar", cuando(c, d)], ["pin", donde(c, d)],
    tix ? ["ticket", `${E2("Desde ", "From ")}${d.boletos.length ? dinero(Math.min(...d.boletos.map((b) => b.p))) : "$—"}${E2(" · cargos incluidos", " · fees included")}${F.f.mesas && d.mesas.length ? E2(` · mesas desde ${dinero(Math.min(...d.mesas.map((m) => m.dep)))}`, ` · tables from ${dinero(Math.min(...d.mesas.map((m) => m.dep)))}`) : ""}`]
      : ["users", `${entradaL(c, F, d.entrada)}${d.entrada === "rsvp" && d.cupo ? E2(` · cupo de ${d.cupo}`, ` · ${d.cupo} spots`) : ""}${d.entrada === "rsvp" && F.f.party && d.personas > 1 ? E2(` · hasta ${d.personas} por RSVP`, ` · up to ${d.personas} per RSVP`) : ""}`],
    ...(d.edad ? [["lock", E2(`${d.edad}+ · el portero pide ID`, `${d.edad}+ · ID checked at the door`)] as [string, string]] : []),
    ...(d.lu.some((l) => l.who.trim()) ? [["clock", `${bi(F.f.luL, c.es)}: ${d.lu.filter((l) => l.who.trim()).length}${E2(" momentos", " items")}`] as [string, string]] : []),
  ];
  return { type: "rows", k: E2("ASÍ LO VE EL CLIENTE", "HOW THE CLIENT SEES IT"), items: pv.map(([icon, t], i) => ({ key: String(i), icon, t, compact: true, chev: false })) };
}

/* S-147 · Lo que el editor enseña sin dejar cambiarlo en un aparato que está fuera de la puerta. */
function resumenFijo(c: Ctx, F: FormatoEvt, d: BorradorEvt, noSale: boolean): Bloque[] {
  const { E2, es } = c, out: Bloque[] = [{ type: "group", k: E2("CUÁNDO, DÓNDE Y ENTRADA", "WHEN, WHERE AND ENTRY") },
    { type: "note", tone: "warn", icon: "lock", t: E2("Este aparato está fuera de la puerta de tu negocio: desde aquí cambias los textos, las fotos y quién se presenta. El día, la hora, el lugar, la entrada, los precios, el cupo, las cantidades de boletos, la duración y la edad se cambian desde otro aparato tuyo que sí abra la puerta.", "This device is off your business’s door: from here you change the texts, the photos and who performs. Change the day, the time, the place, the entry, the prices, the spots, the ticket quantities, the duration and the age from another device of yours that can open the door.") }];
  if (noSale) out.push({ type: "note", tone: "info", icon: "clock", t: E2("Hay un cambio que no salió. Se manda desde un aparato que sí abra la puerta; aquí ves lo que está publicado.", "There is a change that did not go out. Send it from a device that can open the door; here you see what is live.") });
  out.push({ type: "kv", items: [{ k: E2("CUÁNDO", "WHEN"), v: cuando(c, d) }, ...(d.rep.k === "none" ? [] : [{ k: E2("FECHAS", "DATES"), v: String(d.rep.n) }]), { k: E2("DÓNDE", "WHERE"), v: donde(c, d) },
    { k: E2("ENTRADA", "ENTRY"), v: entradaL(c, F, d.entrada) }, { k: E2("EDAD", "AGE"), v: d.edad ? `${d.edad}+` : E2("Todas", "All") },
    ...(d.entrada === "rsvp" ? [{ k: E2("CUPO", "SPOTS"), v: d.cupo ? E2(`${d.cupo} personas`, `${d.cupo} people`) : E2("Sin límite", "No limit") }] : []),
    ...(d.span > 1 && d.entrada === "tickets" ? [{ k: E2("AFORO POR DÍA", "DAILY CAPACITY"), v: d.dcap ? E2(`${d.dcap} personas`, `${d.dcap} people`) : E2("Sin límite", "No limit") }] : [])] });
  if (d.entrada !== "tickets") return out;
  const fila = (key: string, icon: string, t: string, s: string): Fila => ({ key, icon, t, s, compact: true, chev: false });
  out.push({ type: "rows", k: bi(F.f.tkL, es).toUpperCase(), items: d.boletos.map((t, i) => fila(`b${i}`, "ticket", bi(t.n, es), `${dinero(t.p)} · ${E2(`hay ${t.cap}`, `${t.cap} available`)}${d.span > 1 ? ` · ${t.dy == null ? E2("todos los días", "every day") : diaCorto(sumarDias(d.dia, t.dy), es)}` : ""}`)) });
  if (d.mesas.length) out.push({ type: "rows", k: E2("MESAS", "TABLES"), items: d.mesas.map((m, i) => fila(`m${i}`, "drink", bi(m.z, es), `${E2(`${m.cap} ${m.cap === 1 ? "mesa" : "mesas"} de ${m.seats} personas`, `${m.cap} ${m.cap === 1 ? "table" : "tables"} for ${m.seats} people`)} · ${E2("mínimo", "minimum")} ${dinero(m.min)} · ${E2("depósito", "deposit")} ${dinero(m.dep)}`)) });
  if (d.extras.length) out.push({ type: "rows", k: E2("EXTRAS", "EXTRAS"), items: d.extras.map((a, i) => fila(`x${i}`, "star", bi(a.n, es), dinero(a.p))) });
  return out;
}

/* ── Editor por formato (evEdit) ── */
function editor(c: Ctx, e0: EvtPanel | null, fmt0: string | null): Sec {
  const { E2, es, d: biz, ui } = c, X = c.evt!, Fs = X.formatos, out: (Bloque | null)[] = [];
  if (!e0 && X.org.bloqueado) return { blocks: [{ type: "head", t: E2("No puedes publicar eventos", "You cannot publish events"), onBack: () => c.closeDet() }, { type: "note", tone: "danger", icon: "ban", t: X.org.bloqueado }], ed: null };
  const F0 = fmtDe(c, e0 ? e0.d.fmt : fmt0 && Fs.some((f) => f.key === fmt0) ? fmt0 : Fs[0]!.key);
  const vivo = !!e0 && (e0.st === "live" || e0.st === "paused"), puedeEnviar = !e0 || e0.st === "draft" || e0.st === "changes";
  // S-147 · Desde un aparato fuera de la puerta, un aumento que no salió (devuelto, no aprobado, o de un negocio que ya publica solo) no se reenvía: se parte de lo publicado.
  const noSale = vivo && !!X.puertaFuera && !!e0?.pending && (e0.pending !== "review" || X.org.verificado) && (!!X.puertaCierra || e0.cambios.some((k) => ["entrada", "boletos", "mesas", "edad", "rep", "span", "dcap"].includes(k) || (k === "dia" && modoDe(e0.vivo) !== "one")));
  const base: FormEvt = { ...(e0 ? (noSale ? e0.vivo : e0.d) : nuevoBorrador(F0, X.hoy)), enviar: puedeEnviar };
  // GUA-1 · Boletos, extras, vestimenta, línea de tiempo y «antes de ir» no enseñan su inglés: vale mientras el español sea el mismo (lib/dos-idiomas enGuardado).
  const conSuEn = (v: string, antes: ({ es: string; en: string } | undefined)[]) => ({ es: v, en: enGuardado(v, antes) });
  const Fm = c.form<FormEvt>(`det:ev:${e0 ? e0.id : `new:${F0.key}`}`, base), d = Fm.d, F = fmtDe(c, d.fmt), tix = d.entrada === "tickets";
  const set = (p: Partial<FormEvt>) => Fm.set(p);
  const cuanto = (k: string, v: string): Bloque => ({ type: "kv", items: [{ k, v }] });
  // S-147 · En un aparato que está fuera de la puerta, lo que decide quién entra se ve pero no se cambia (lo decide el servidor: lib/evt guardarEvento).
  const fija = vivo && !!X.puertaFuera, porFija: Bloque = { type: "note", tone: "warn", icon: "lock", t: E2("Este aparato está fuera de la puerta de tu negocio: desde aquí no se cambian la entrada, el cupo, las cantidades de boletos, la duración, cuántas fechas tiene ni la edad que pide ID. Eso se hace desde un aparato que sí abra la puerta. Lo demás del evento sí se cambia aquí.", "This device is off your business’s door: from here you cannot change the entry, the spots, the ticket quantities, the duration, how many dates it has or the age that asks for ID. Do that from a device that can open the door. Everything else you can change here.") };
  const upA = <K extends "boletos" | "mesas" | "extras" | "lu" | "antes">(k: K, i: number, p: Partial<FormEvt[K][number]>) => set({ [k]: (d[k] as any[]).map((x, j) => (j === i ? (typeof x === "object" && !Array.isArray(x) ? { ...x, ...p } : p) : x)) } as Partial<FormEvt>);
  const delA = (k: "boletos" | "mesas" | "extras" | "lu" | "antes", i: number) => set({ [k]: (d[k] as unknown[]).filter((_, j) => j !== i) } as Partial<FormEvt>);
  const txt = (k: string, val: string, onChange: (v: string) => void, max: number, o: { ph?: string; area?: boolean; rows?: number; help?: string; pre?: string; suf?: string; im?: string } = {}): Bloque =>
    ({ type: "field", k, val, onChange: (v) => onChange(v.slice(0, max)), max, count: o.pre || o.suf || o.im ? undefined : `${val.length}/${max}`, ph: o.ph, area: o.area, rows: o.rows, help: o.help, pre: o.pre, suf: o.suf, im: o.im });
  // El evento guarda centavos y enteros, no lo escrito: mientras se teclea, el texto queda aparte tal cual. Mal escrito = NaN: la caja dice por qué y no se guarda.
  const escritos = (c.ui.evTx ?? {}) as Record<string, { t: string; n: number }>;
  const numC = (id: string, k: string, n: number, poner: (n: number) => void, o: { dinero: boolean; lim: LimitesNumero; cero: boolean; help?: string }): Bloque => {
    const lee = (t: unknown) => (o.dinero ? leerDinero : leerEntero)(t, { ...o.lim, cero: o.cero });
    const key = `${Fm.key}:${id}`, e = escritos[key], val = e && Object.is(e.n, n) ? e.t : o.dinero ? textoDeCentavos(n) : Number.isFinite(n) ? String(n) : "";
    const b = { k, val, help: o.help, ...o.lim, cero: o.cero, onChange: (t: string) => { const x = numeroDe(t, lee); c.setUi({ evTx: { ...escritos, [key]: { t, n: x } } }); poner(x); } };
    return o.dinero ? cajaDinero(E2, b) : cajaCantidad(E2, { ...b, decimales: 0 });
  };
  const hstp = (t: string, v: number, setV: (x: number) => void, min: number, max: number): Bloque =>
    ({ type: "step", t, v: `${hora(v)}${v >= 1440 ? E2(" · día siguiente", " · next day") : ""}`, onM: () => setV(Math.max(min, v - 30)), onP: () => setV(Math.min(max, v + 30)) });
  const tog = (icon: string, t: string, s: string, on: boolean, f: () => void): Bloque => ({ type: "rows", items: [{ icon, t, s, tgOn: on, onTg: f }] });

  out.push({ type: "head", eye: e0 ? bi(F.label, es).toUpperCase() : E2("EVENTO NUEVO", "NEW EVENT"), t: e0 ? E2("Editar evento", "Edit event") : E2("Crear evento", "Create event"), s: E2("Solo ves lo que sirve para este tipo de evento.", "You only see what fits this kind of event."),
    onBack: () => (e0 ? c.det(`evt:${e0.id}`) : c.closeDet()) });
  if (vivo && !X.org.verificado && !X.puertaCierra) out.push({ type: "note", tone: "ink", icon: "shield", t: E2("Está publicado. Si cambias el día, la hora, las puertas, el lugar, la edad, la entrada, los boletos, las mesas, los extras o cómo se repite, To’Latino revisa el cambio y mientras sigue en vivo la versión de ahora. Lo demás se aplica al guardar. Un cambio de hora de la serie no mueve las fechas que ya tienen gente: esas se cambian una por una, con aviso.", "It is live. If you change the day, time, doors, place, age, entry, tickets, tables, extras or how it repeats, To’Latino reviews the change and meanwhile the current version stays live. Everything else applies on save. A series time change does not move dates that already have people: those change one by one, with notice.") });
  if (e0?.st === "changes" && e0.nota) out.push({ type: "note", tone: "warn", icon: "edit", t: E2(`To’Latino pide: ${e0.nota}`, `To’Latino asks: ${e0.nota}`) });
  if (e0?.pending === "changes" && e0.pendingNota) out.push({ type: "note", tone: "warn", icon: "edit", t: E2(`To’Latino pide sobre tu cambio: ${e0.pendingNota}`, `To’Latino asks about your change: ${e0.pendingNota}`) });
  if (Fs.length > 1 && !vivo) out.push({ type: "chips", k: E2("QUÉ TIPO DE EVENTO", "WHAT KIND OF EVENT"), items: Fs.map((f) => ({ l: bi(f.label, es), v: d.fmt === f.key ? "selected" : "filter", onClick: () => {
    if (f.key === d.fmt) return;
    set({ fmt: f.key, edad: f.ages.includes(d.edad) ? d.edad : f.f.age0, ninos: f.f.kids ? d.ninos : false, comidaLocal: f.f.payAt ? d.comidaLocal : false, mesas: f.f.mesas ? d.mesas : [], gen: f.f.gen ? d.gen : [],
      vest: f.f.dress ? d.vest : { es: "", en: "" }, extras: f.f.adds ? d.extras : [], personas: f.f.party ? (d.personas > 1 ? d.personas : 6) : 1,
      boletos: d.boletos.length ? d.boletos : [{ id: "t1", n: { ...f.f.tk0 }, s: { es: "", en: "" }, p: f.f.p0, cap: f.f.c0, off: false }] });
  } })) });
  out.push({ type: "note", tone: "info", icon: F.icon, t: bi(F.sub, es) });

  // Cartel y fotos (la primera es el cartel).
  const sp = ui.evPh && ui.evPh.k === Fm.key ? (ui.evPh.i as number) : null, max = X.cfg.fotosMax;
  out.push({ type: "photos", k: E2("CARTEL Y FOTOS · LA PRIMERA ES EL CARTEL", "POSTER AND PHOTOS · THE FIRST IS THE POSTER"), count: `${d.fotos.length}/${max}`, cols: 3,
    items: d.fotos.map((f, i) => ({ key: f.id, bg: `url("${f.url}")`, tag: i === 0 ? E2("CARTEL", "POSTER") : undefined, on: sp === i, onClick: () => c.setUi({ evPh: sp === i ? null : { k: Fm.key, i } }) })),
    addL: d.fotos.length ? E2("Subir foto", "Upload photo") : E2("Subir cartel", "Upload poster"),
    onAdd: d.fotos.length < max ? () => c.pickFiles(true, async (files) => {
      const nuevas: { id: string; url: string }[] = [];
      for (const f of juntas("event", files.slice(0, max - d.fotos.length))) { const r = await subirFoto(f).catch(() => null); if (r?.ok && r.id && r.url) nuevas.push({ id: r.id, url: r.url }); else { c.toast(r?.mensaje ? (es ? r.mensaje.es : r.mensaje.en) : E2("No se pudo subir la foto.", "Could not upload the photo.")); break; } }
      if (nuevas.length) set({ fotos: [...d.fotos, ...nuevas].slice(0, max) });
    }) : undefined,
    selActs: sp != null && d.fotos[sp] ? [...(sp > 0 ? [{ l: E2("Hacer cartel", "Make poster"), icon: "star", v: "secondary", onClick: () => { const a = d.fotos.slice(), [t] = a.splice(sp, 1); set({ fotos: [t!, ...a] }); c.setUi({ evPh: { k: Fm.key, i: 0 } }); } }] : []),
      { l: E2("Quitar foto", "Remove photo"), icon: "trash", v: "secondary", onClick: () => { set({ fotos: d.fotos.filter((_, j) => j !== sp) }); c.setUi({ evPh: null }); } }] : [] });

  // Nombre y descripción, y en inglés con «Traducir» (traductor propio; El Compa en la Fase 7).
  out.push({ type: "group", k: E2("NOMBRE Y DESCRIPCIÓN", "NAME AND DESCRIPTION") },
    txt(E2("NOMBRE", "NAME"), d.ti.es, (v) => set({ ti: { ...d.ti, es: v } }), LIM.titulo, { ph: bi(F.f.ph, es) }),
    txt(E2("DESCRIPCIÓN · OPCIONAL", "DESCRIPTION · OPTIONAL"), d.desc.es, (v) => set({ desc: { ...d.desc, es: v } }), LIM.desc, { area: true, rows: 3, ph: E2("Lo que va a pasar, en tus palabras.", "What will happen, in your words.") }));
  const traducir = () => {
    if (!d.ti.es.trim()) { c.toast(E2("Escribe primero el nombre en español.", "Write the Spanish name first.")); return; }
    const T = [d.ti.es, d.desc.es, ...d.antes.map((b) => b.es), ...d.lu.map((l) => l.role.es), ...d.esp.map((x) => x.t.es)];
    c.run(() => evtTraducir(biz.id, T), E2("Traducido. Revísalo antes de guardar.", "Translated. Check it before saving."), (r) => {
      const en = (r.en ?? []) as string[]; if (!en.length) return;
      const a = 2, b = a + d.antes.length, ce = b + d.lu.length;
      set({ ti: { ...d.ti, en: (en[0] ?? "").slice(0, LIM.titulo) }, desc: { ...d.desc, en: (en[1] ?? "").slice(0, LIM.desc) }, antes: d.antes.map((x, i) => ({ ...x, en: (en[a + i] ?? "").slice(0, LIM.antes) })), lu: d.lu.map((l, i) => ({ ...l, role: { ...l.role, en: (en[b + i] ?? "").slice(0, LIM.rol) } })),
        esp: d.esp.map((x, i) => ({ ...x, t: { ...x.t, en: (en[ce + i] ?? "").slice(0, 80) } })) });
    });
  };
  out.push({ type: "group", k: E2("EN INGLÉS · OPCIONAL", "IN ENGLISH · OPTIONAL"), link: E2("Traducir", "Translate"), onLink: traducir },
    txt(E2("NOMBRE EN INGLÉS", "NAME IN ENGLISH"), d.ti.en, (v) => set({ ti: { ...d.ti, en: v } }), LIM.titulo, { ph: E2("Si lo dejas vacío, sale en español.", "Leave empty to show the Spanish one.") }));
  if (d.desc.es.trim()) out.push(txt(E2("DESCRIPCIÓN EN INGLÉS", "DESCRIPTION IN ENGLISH"), d.desc.en, (v) => set({ desc: { ...d.desc, en: v } }), LIM.desc, { area: true, rows: 3 }));

  const cerrada = vivo && !!X.puertaCierra, desde = out.length; // S-147 · de aquí a la línea de tiempo: cuándo, dónde y entrada
  // Cuándo: calendario de los meses que se pueden publicar (Configuración), horas y puertas.
  out.push({ type: "group", k: E2("CUÁNDO", "WHEN") }, fija && modoDe(d) !== "one" ? null : calendario(c, Fm, e0),
    ...(fija ? [cuanto(E2("DURACIÓN", "DURATION"), d.span > 1 ? E2(`${d.span} días seguidos · ${spanL(d.dia, d.span, es)}`, `${d.span} days in a row · ${spanL(d.dia, d.span, es)}`) : d.rep.k === "none" ? E2("Un día", "One day") : `${repL(d.dia, d.rep, es)} · ${E2(`${d.rep.n} fechas`, `${d.rep.n} dates`)}`)] : duracionBloques(c, Fm, e0, X.cfg.fechasMax, X.cfg.diasMax)));
  out.push(hstp(E2("Empieza", "Starts"), d.h0, (v) => set({ h0: v, h1: Math.max(v + 30, Math.min(v + 720, d.h1 + (v - d.h0))), lu: d.lu.map((l) => ({ ...l, h: l.h + (v - d.h0) })) }), 360, 1410),
    hstp(E2("Termina", "Ends"), d.h1, (v) => set({ h1: v }), d.h0 + 30, d.h0 + 720),
    { type: "chips", k: E2("ABREN PUERTAS", "DOORS OPEN"), items: ([[0, E2("Al empezar", "At start")], [30, E2("30 min antes", "30 min before")], [60, E2("1 h antes", "1 h before")]] as const).map(([v, l]) => ({ l, v: d.puertas === v ? "selected" : "filter", onClick: () => set({ puertas: v }) })) },
    ...horarioBloques(c, Fm));
  { const [y, m, dd] = d.dia.split("-").map(Number), dow = new Date(Date.UTC(y!, m! - 1, dd!)).getUTCDay(), h = biz.horas[(dow + 6) % 7];
    if (d.donde === "own" && h && !h.on) out.push({ type: "note", tone: "info", icon: "clock", t: E2("Ese día tu horario dice cerrado. El evento sale igual en Eventos y en tu página.", "Your hours say you are closed that day. The event still shows in Events and on your page.") }); }

  // Dónde.
  out.push({ type: "group", k: E2("DÓNDE", "WHERE") }, { type: "chips", items: ([["own", E2("En mi local", "At my place")], ["other", E2("En otro lugar", "Somewhere else")]] as const).map(([v, l]) => ({ l, v: d.donde === v ? "selected" : "filter", onClick: () => set({ donde: v }) })) });
  if (d.donde === "own") out.push({ type: "rows", items: [{ icon: "pin", t: biz.name, s: X.dir ?? biz.ciudad, chev: false, compact: true }] });
  else out.push(txt(E2("LUGAR", "PLACE"), d.lugar, (v) => set({ lugar: v }), LIM.lugar, { ph: E2("Ej. Parque Memorial", "e.g. Memorial Park") }), txt(E2("DIRECCIÓN", "ADDRESS"), d.dir, (v) => set({ dir: v }), LIM.dir, { ph: E2("Calle y número", "Street and number") }),
    txt(E2("CÓDIGO POSTAL", "ZIP CODE"), d.cp ?? "", (v) => set({ cp: v.replace(/\D/g, "").slice(0, 5) }), 5, { ph: "18201" }),
    { type: "note", tone: "info", icon: "pin", t: E2("Con la dirección y el código postal lo ubicamos en el mapa para «Cómo llegar» y la distancia.", "With the address and ZIP we place it on the map for directions and distance.") });

  // Entrada (en la puerta no se vende: D1).
  out.push({ type: "group", k: E2("ENTRADA", "ENTRY") }, { type: "chips", items: (["rsvp", "tickets", "free"] as const).filter((v) => !fija || v === d.entrada).map((v) => ({ l: entradaL(c, F, v), v: d.entrada === v ? "selected" : "filter", onClick: () => {
    if (v === d.entrada) return;
    set({ entrada: v, boletos: v === "tickets" && !d.boletos.length ? [{ id: "t1", n: { ...F.f.tk0 }, s: { es: "", en: "" }, p: F.f.p0, cap: F.f.c0, off: false }] : d.boletos, comidaLocal: v === "tickets" ? false : d.comidaLocal });
  } })) });
  if (fija) out.push(porFija);
  if (noSale) out.push({ type: "note", tone: "info", icon: "clock", t: E2("Hay un cambio que no salió y que toca la entrada, los boletos, las fechas o la edad. Se manda desde un aparato que sí abra la puerta; aquí ves lo que está publicado. Si desde aquí cambias la hora, el lugar o un precio, tu cambio toma su lugar.", "There is a change that did not go out and that affects the entry, the tickets, the dates or the age. Send it from a device that can open the door; here you see what is live. If you change the time, the place or a price from here, your change takes its place.") });
  if (d.entrada === "free") out.push({ type: "note", tone: "info", icon: "users", t: E2("Sin lista: la gente llega y entra. No se aparta lugar.", "No list: people just show up. No spots are held.") });
  if (d.entrada === "rsvp") {
    if (fija) out.push(cuanto(E2("CUPO", "SPOTS"), d.cupo ? E2(`${d.cupo} personas`, `${d.cupo} people`) : E2("Sin límite", "No limit")));
    else out.push({ type: "step", t: E2("Cupo", "Spots"), s: d.cupo ? E2("Cuando se llena, la página dice «Cupo lleno».", "When full, the page says “Full”.") : E2("0 = sin límite.", "0 = no limit."), v: d.cupo ? E2(`${d.cupo} personas`, `${d.cupo} people`) : E2("Sin límite", "No limit"), onM: () => set({ cupo: Math.max(0, d.cupo - 10) }), onP: () => set({ cupo: Math.min(20000, d.cupo + 10) }) });
    if (F.f.party) out.push({ type: "chips", k: E2("PERSONAS POR RSVP", "PEOPLE PER RSVP"), help: E2("UNA FAMILIA DICE CUÁNTOS VAN", "A FAMILY SAYS HOW MANY ARE GOING"), items: [1, 2, 4, 6, 8, 10].map((n) => ({ l: String(n), v: d.personas === n ? "selected" : "filter", onClick: () => set({ personas: n }) })) });
    out.push(tog("check", E2("Contar en la puerta", "Count at the door"), E2("Para saber cuántos llegaron de verdad. Opcional.", "To know how many actually came. Optional."), d.contar, () => set({ contar: !d.contar })));
  }
  if (tix) {
    out.push({ type: "note", tone: "info", icon: "ticket", t: E2("Boletos, mesas y extras se venden en la app cuando el evento sale publicado. El precio que pones es el que paga el cliente, cargos incluidos. En la puerta no se vende.", "Tickets, tables and extras sell in the app once the event is live. The price you set is what the customer pays, fees included. No sales at the door.") });
    out.push({ type: "group", k: bi(F.f.tkL, es).toUpperCase(), link: !fija && d.boletos.length < (d.span > 1 ? LIM.boletosDias : LIM.boletos) ? `+ ${bi(F.f.tk1, es)}` : undefined, onLink: () => set({ boletos: [...d.boletos, { id: `t${Date.now()}`, n: { es: "", en: "" }, s: { es: "", en: "" }, p: F.f.p0, cap: 20, off: false, ...(d.span > 1 ? { dy: null } : {}) }] }) });
    if (!fija) out.push(crearPorDia(c, Fm, F));
    d.boletos.forEach((t, i) => out.push(
      { type: "group", k: `${bi(F.f.tk1, es).toUpperCase()} ${i + 1}`, link: !fija && d.boletos.length > 1 ? E2("Quitar", "Remove") : undefined, onLink: () => delA("boletos", i) },
      txt(E2("NOMBRE", "NAME"), t.n.es, (v) => upA("boletos", i, { n: conSuEn(v, [...base.boletos.map((z) => z.n), F.f.tk0]) }), LIM.boletoN, { ph: `${E2("Ej. ", "e.g. ")}${bi(F.f.tk0, es)}` }),
      txt(E2("QUÉ INCLUYE · OPCIONAL", "WHAT IT INCLUDES · OPTIONAL"), t.s.es, (v) => upA("boletos", i, { s: conSuEn(v, base.boletos.map((z) => z.s)) }), LIM.boletoS, { ph: F.dark ? E2("Ej. Antes de las 11 PM", "e.g. Before 11 PM") : E2("Ej. Incluye almuerzo", "e.g. Lunch included") }),
      numC(`${t.id}:p`, E2("PRECIO · CARGOS INCLUIDOS", "PRICE · FEES INCLUDED"), t.p, (p) => upA("boletos", i, { p }), { dinero: true, lim: LIM_NUM.boleto, cero: true, help: E2("Lo que paga el cliente: el precio que ve es el que paga. Hasta $500 por boleto.", "What the client pays: the price they see is what they pay. Up to $500 per ticket.") }),
      fija ? cuanto(E2("CUÁNTOS", "HOW MANY"), String(t.cap)) : numC(`${t.id}:cap`, E2("CUÁNTOS", "HOW MANY"), t.cap, (cap) => upA("boletos", i, { cap }), { dinero: false, lim: LIM_NUM.boletos, cero: true }),
      fija ? (d.span > 1 ? cuanto(E2("VALE PARA", "VALID FOR"), t.dy == null ? E2("Todos los días · pase", "Every day · pass") : diaCorto(sumarDias(d.dia, t.dy), es)) : null) : valePara(c, Fm, i, (X.ventas?.tipos.find((z) => e0 && z.n === t.n.es)?.vendidos ?? 0) > 0)));
    { const pp = d.maxP, cus = pp > 0 && ![2, 4, 6].includes(pp);
      out.push({ type: "chips", k: E2("MÁXIMO POR PERSONA", "MAX PER PERSON"), help: pp ? E2(`NADIE COMPRA MÁS DE ${pp} EN UNA ORDEN`, `NO ONE BUYS MORE THAN ${pp} IN ONE ORDER`) : E2("CADA UNO COMPRA LOS QUE QUIERA", "EACH PERSON BUYS AS MANY AS THEY WANT"),
        items: [...([[0, E2("Sin límite", "No limit")], [2, "2"], [4, "4"], [6, "6"]] as [number, string][]).concat(cus ? [[pp, String(pp)]] : []).map(([n, l]) => ({ l, v: pp === n ? "selected" : "filter", onClick: () => set({ maxP: n }) })),
          { l: E2("Otro", "Other"), v: "filter", onClick: () => set({ maxP: pp >= 6 ? Math.min(50, pp + 1) : 8 }) }] }); }
    out.push({ type: "chips", k: E2("SE VENDE EN LÍNEA HASTA", "SOLD ONLINE UNTIL"), help: E2("EN LA PUERTA NO SE VENDE", "NO DOOR SALES"), items: ([["start", E2("Que empiece", "It starts")], ["doors", E2("Abran puertas", "Doors open")], ["day_before", E2("1 día antes", "1 day before")]] as const).map(([v, l]) => ({ l, v: d.hasta === v ? "selected" : "filter", onClick: () => set({ hasta: v }) })) });
    // 6f · Aforo por día (varios días): pases y boletos de ese día juntos; la base no deja pasar de ahí.
    if (d.span > 1 && fija) out.push(cuanto(E2("AFORO POR DÍA", "DAILY CAPACITY"), d.dcap ? E2(`${d.dcap} personas`, `${d.dcap} people`) : E2("Sin límite", "No limit")));
    else if (d.span > 1) out.push({ type: "step", t: E2("Aforo por día", "Daily capacity"), s: E2("Máximo adentro cada día, sumando pases y boletos de ese día. 0 = sin límite.", "Max inside each day, counting passes and that day’s tickets. 0 = no limit."),
      v: d.dcap ? E2(`${d.dcap} personas`, `${d.dcap} people`) : E2("Sin límite", "No limit"), onM: () => set({ dcap: Math.max(0, d.dcap - 50) }), onP: () => set({ dcap: Math.min(20000, d.dcap + 50) }) });
    if (F.f.mesas && d.span > 1) out.push({ type: "note", tone: "info", icon: "drink", t: E2("Un evento de varios días no vende mesas: una mesa es de una noche. Si las necesitas, hazlo como serie.", "A multi-day event does not sell tables: a table is for one night. If you need them, make it a series.") });
    if (F.f.mesas && d.span === 1) {
      out.push({ type: "group", k: E2("MESAS · CADA UNA SE VENDE UNA VEZ", "TABLES · EACH SOLD ONCE"), link: !fija && d.mesas.length < LIM.mesas ? E2("+ Mesa", "+ Table") : undefined, onLink: () => set({ mesas: [...d.mesas, { id: `m${Date.now()}`, z: { es: "", en: "" }, seats: 4, min: 12000, dep: 4000, cap: 4 }] }) });
      if (!d.mesas.length) out.push({ type: "note", tone: "info", icon: "drink", t: E2("Vende mesas con consumo mínimo: el depósito aparta la mesa y se descuenta esa noche.", "Sell tables with a minimum spend: the deposit holds it and is deducted that night.") });
      d.mesas.forEach((m, i) => out.push(
        { type: "group", k: `${E2("MESA ", "TABLE ")}${i + 1}`, link: fija ? undefined : E2("Quitar", "Remove"), onLink: () => delA("mesas", i) },
        txt(E2("ZONA", "AREA"), m.z.es, (v) => upA("mesas", i, { z: { ...m.z, es: v } }), LIM.mesaZ, { ph: E2("Ej. Mesa VIP · Balcón", "e.g. VIP table · Balcony") }),
        fija ? cuanto(E2("PERSONAS", "PEOPLE"), String(m.seats)) : { type: "step", t: E2("Personas", "People"), s: E2("Incluye sus entradas.", "Includes their entry."), v: String(m.seats), onM: () => upA("mesas", i, { seats: Math.max(2, m.seats - 1) }), onP: () => upA("mesas", i, { seats: Math.min(20, m.seats + 1) }) },
        numC(`${m.id ?? i}:min`, E2("CONSUMO MÍNIMO", "MINIMUM SPEND"), m.min, (x) => upA("mesas", i, { min: x }), { dinero: true, lim: LIM_NUM.mesaMin, cero: false }),
        numC(`${m.id ?? i}:dep`, E2("DEPÓSITO AL RESERVAR", "DEPOSIT TO BOOK"), m.dep, (dep) => upA("mesas", i, { dep }), { dinero: true, lim: { ...LIM_NUM.mesaDep, max: m.min >= LIM_NUM.mesaDep.min * 100 ? m.min / 100 : LIM_NUM.mesaDep.max }, cero: false, help: E2("Se descuenta del consumo esa noche.", "Deducted from the spend that night.") }),
        fija ? cuanto(E2("CUÁNTAS", "HOW MANY"), String(m.cap)) : { type: "step", t: E2("Cuántas", "How many"), v: String(m.cap), onM: () => upA("mesas", i, { cap: Math.max(1, m.cap - 1) }), onP: () => upA("mesas", i, { cap: Math.min(60, m.cap + 1) }) }));
    }
    if (F.f.adds) {
      out.push({ type: "group", k: E2("EXTRAS · OPCIONALES", "EXTRAS · OPTIONAL"), link: d.extras.length < LIM.extras ? E2("+ Extra", "+ Extra") : undefined, onLink: () => set({ extras: [...d.extras, { id: `a${Date.now()}`, n: { es: "", en: "" }, s: { es: "", en: "" }, p: 2000, kind: "detalle", mesa: false }] }) });
      out.push({ type: "note", tone: "ink", icon: "ban", t: E2("La app no vende alcohol, botellas ni hookah. Un extra es un detalle (cumpleaños, decoración), un material o un servicio.", "The app does not sell alcohol, bottles or hookah. An extra is a special touch (birthday, decoration), materials or a service.") });
      d.extras.forEach((a, i) => { out.push(
        { type: "group", k: `EXTRA ${i + 1}`, link: E2("Quitar", "Remove"), onLink: () => delA("extras", i) },
        txt(E2("NOMBRE", "NAME"), a.n.es, (v) => upA("extras", i, { n: conSuEn(v, base.extras.map((z) => z.n)) }), LIM.extraN, { ph: F.f.mesas ? E2("Ej. Detalle de cumpleaños", "e.g. Birthday setup") : d.fmt === "clase" ? E2("Ej. Materiales", "e.g. Materials") : E2("Ej. Delantal", "e.g. Apron") }),
        { type: "chips", k: E2("QUÉ ES", "WHAT IT IS"), items: EXTRA_KINDS.map((k) => ({ l: bi(EXTRA_KIND_L[k], es), v: a.kind === k ? "selected" : "filter", onClick: () => upA("extras", i, { kind: k }) })) },
        numC(`${a.id ?? i}:p`, E2("PRECIO", "PRICE"), a.p, (p) => upA("extras", i, { p }), { dinero: true, lim: LIM_NUM.extraEvt, cero: false }));
        if (esAlcohol(a)) out.push({ type: "note", tone: "danger", icon: "ban", t: E2("Este extra no se puede guardar: To’Latino no vende alcohol, botellas ni hookah.", "This extra cannot be saved: To’Latino does not sell alcohol, bottles or hookah.") });
        if (F.f.mesas) out.push(tog("drink", E2("Solo con mesa", "Table only"), E2("Se pide junto a una mesa.", "Ordered together with a table."), a.mesa, () => upA("extras", i, { mesa: !a.mesa }))); });
    }
  }

  if (cerrada) out.splice(desde, out.length - desde, ...resumenFijo(c, F, d, noSale));

  // Line-up / programa.
  out.push({ type: "group", k: `${bi(F.f.luL, es).toUpperCase()}${E2(" · OPCIONAL", " · OPTIONAL")}`, link: d.lu.length < (d.span > 1 ? LIM.luDias : LIM.lu) ? E2("+ Agregar", "+ Add") : undefined, onLink: () => set({ lu: [...d.lu, { h: d.lu.length ? Math.min(d.h1, d.lu[d.lu.length - 1]!.h + 60) : d.h0, who: "", role: { es: "", en: "" }, ...(d.span > 1 ? { dy: d.lu.at(-1)?.dy ?? 0 } : {}) }] }) });
  d.lu.forEach((l, i) => out.push(...(d.span > 1 ? [{ type: "chips", k: E2("QUÉ DÍA", "WHICH DAY"), items: Array.from({ length: d.span }, (_, j) => ({ l: diaCorto(sumarDias(d.dia, j), es), v: (l.dy ?? 0) === j ? "selected" : "filter", onClick: () => upA("lu", i, { dy: j }) })) } as Bloque] : []),
    hstp(`${E2("Hora · ", "Time · ")}${l.who.trim() || bi(F.f.luWho, es)}`, l.h, (v) => upA("lu", i, { h: v }), Math.max(0, d.h0 - 60), Math.max(d.h1, ...(d.dh ?? []).map((x) => x.h1))),
    txt(bi(F.f.luWho, es).toUpperCase(), l.who, (v) => upA("lu", i, { who: v }), LIM.quien),
    txt(E2("DETALLE · OPCIONAL", "DETAIL · OPTIONAL"), l.role.es, (v) => upA("lu", i, { role: conSuEn(v, base.lu.map((z) => z.role)) }), LIM.rol, { ph: bi(F.f.luRole, es) }),
    { type: "acts", items: [{ l: E2("Quitar", "Remove"), icon: "trash", v: "soft", onClick: () => delA("lu", i) }] }));

  // Lo de este formato.
  const ex: Bloque[] = [];
  if (F.f.gen) ex.push({ type: "chips", k: E2("MÚSICA · HASTA 3", "MUSIC · UP TO 3"), items: X.generos.map((g) => { const on = d.gen.includes(g.key); return { l: bi(g.label, es), v: on ? "selected" : "filter", onClick: () => set({ gen: on ? d.gen.filter((x) => x !== g.key) : [...d.gen, g.key].slice(0, 3) }) }; }) });
  if (F.ages.length > 1 && !cerrada) ex.push({ type: "chips", k: E2("EDAD MÍNIMA", "MINIMUM AGE"), help: d.edad ? E2("EL PORTERO PIDE ID", "DOOR STAFF CHECK ID") : E2("PUEDEN IR NIÑOS Y FAMILIAS", "KIDS AND FAMILIES CAN GO"), items: F.ages.filter((a) => !fija || a === d.edad).map((a) => ({ l: a ? `${a}+` : E2("No · todas las edades", "No · all ages"), v: d.edad === a ? "selected" : "filter", onClick: () => set({ edad: a, pideId: a > 0 }) })) });
  if (F.f.dress) ex.push(txt(E2("VESTIMENTA · OPCIONAL", "DRESS CODE · OPTIONAL"), d.vest.es, (v) => set({ vest: conSuEn(v, [base.vest]) }), LIM.vest, { ph: E2("Ej. Casual elegante: sin gorras ni chancletas", "e.g. Smart casual: no caps, no flip flops") }));
  if (F.f.kids) ex.push(tog(F.f.kids === "care" ? "heart" : "users", F.f.kids === "care" ? E2("Hay cuidado de niños", "Childcare available") : E2("Para toda la familia", "For the whole family"), E2("Sale como etiqueta en el evento.", "Shows as a tag on the event."), d.ninos, () => set({ ninos: !d.ninos })));
  if (F.f.payAt && !tix) ex.push(tog("restaurant", E2("La comida se paga en el local", "Food is paid at the venue"), E2("La entrada es libre; el cliente lo ve claro antes de ir.", "Entry is free; the client sees it clearly before going."), d.comidaLocal, () => set({ comidaLocal: !d.comidaLocal })));
  if (ex.length) out.push({ type: "group", k: E2("PARA ESTE TIPO DE EVENTO", "FOR THIS KIND OF EVENT") }, ...ex);

  // Antes de ir.
  out.push({ type: "group", k: E2("ANTES DE IR · OPCIONAL", "BEFORE YOU GO · OPTIONAL"), link: d.antes.length < LIM.antesN ? E2("+ Agregar", "+ Add") : undefined, onLink: () => set({ antes: [...d.antes, { es: "", en: "" }] }) });
  d.antes.forEach((b, i) => out.push(txt(`${E2("LÍNEA ", "LINE ")}${i + 1}${E2(" · VACÍA NO SALE", " · EMPTY IS HIDDEN")}`, b.es, (v) => set({ antes: d.antes.map((x, j) => (j === i ? conSuEn(v, base.antes) : x)) }), LIM.antes, { ph: i === 0 ? E2("Ej. Estacionamiento gratis detrás del local.", "e.g. Free parking behind the venue.") : undefined })));

  // C-016 · Especiales (como en los flyers: «alitas 2×1 hasta las 10», «tacos a $1 toda la noche»): hasta 6, cada uno con su hora límite o sin ella.
  // Se aplican al guardar, sin esperar revisión; el servidor los valida y les pasa la revisión de texto. Vacío no sale.
  const upE = (i: number, p: Partial<FormEvt["esp"][number]>) => set({ esp: d.esp.map((x, j) => (j === i ? { ...x, ...p } : x)) });
  out.push({ type: "group", k: E2("ESPECIALES · OPCIONAL", "SPECIALS · OPTIONAL"), link: d.esp.length < MAX_ESPECIALES ? E2("+ Agregar especial", "+ Add special") : undefined, onLink: () => set({ esp: [...d.esp, { t: { es: "", en: "" }, hasta: null }] }) });
  if (!d.esp.length) out.push({ type: "note", tone: "info", icon: "star", t: E2("Lo que ofreces esa noche: «Alitas 2×1 hasta las 10», «Tacos a $1 toda la noche». Con hora, los vecinos ven cuánto le queda.", "What you offer that night: «2-for-1 wings until 10», «$1 tacos all night». With a time, neighbors see how long is left.") });
  d.esp.forEach((x, i) => out.push(
    { type: "group", k: `${E2("ESPECIAL ", "SPECIAL ")}${i + 1}`, link: E2("Quitar", "Remove"), onLink: () => set({ esp: d.esp.filter((_, j) => j !== i) }) },
    txt(E2("QUÉ ES", "WHAT IT IS"), x.t.es, (v) => upE(i, { t: { ...x.t, es: v } }), 80, { ph: i === 0 ? E2("Ej. Alitas 2×1", "e.g. 2-for-1 wings") : undefined }),
    txt(E2("EN INGLÉS · OPCIONAL", "IN ENGLISH · OPTIONAL"), x.t.en, (v) => upE(i, { t: { ...x.t, en: v } }), 80, { ph: E2("Si lo dejas vacío, sale en español.", "Leave empty to show the Spanish one.") }),
    { type: "chips", k: E2("HASTA", "UNTIL"), items: [{ l: E2("Toda la noche", "All night"), v: x.hasta == null ? "selected" : "filter", onClick: () => upE(i, { hasta: null }) },
      { l: E2("Hasta una hora", "Until a time"), v: x.hasta != null ? "selected" : "filter", onClick: () => x.hasta == null && upE(i, { hasta: (Math.round(Math.min(d.h1, d.h0 + 120) / 30) * 30) % 1440 }) }] },
    ...(x.hasta != null ? [{ type: "step", t: E2("Hasta las", "Until"), v: hora(x.hasta), onM: () => upE(i, { hasta: (x.hasta! + 1410) % 1440 }), onP: () => upE(i, { hasta: (x.hasta! + 30) % 1440 }) } as Bloque] : [])));
  const espBien = especialesValidos(d.esp.filter((x) => x.t.es.trim() || x.t.en.trim())) !== null;
  if (!espBien) out.push({ type: "note", falta: true, tone: "warn", t: E2("Cada especial lleva de 2 a 80 letras.", "Each special takes 2 to 80 characters.") });
  out.push(asiLoVe(c, F, d));
  const fee = X.fee ? `${X.fee.bp % 100 ? (X.fee.bp / 100).toFixed(1) : X.fee.bp / 100} % + ${dinero(X.fee.fixed)}` : null;
  out.push({ type: "note", tone: "ink", icon: "shield", t: tix ? E2(`Siempre igual: el precio que ve el cliente es el que paga.${fee ? ` To’Latino cobra ${fee} por boleto, de lo tuyo.` : ""} Si cancelas, devolvemos todo. En la puerta no se venden boletos: el portero solo escanea.`, `Always the same: the price the client sees is what they pay.${fee ? ` To’Latino takes ${fee} per ticket, from your side.` : ""} If you cancel, everyone gets a full refund. No door sales: staff only scan.`)
    : E2("Siempre igual: no se cobra nada. El RSVP solo guarda el lugar.", "Always the same: nothing is charged. The RSVP only holds the spot.") });
  if (puedeEnviar) out.push(tog("ticket", X.org.verificado ? E2("Publicar al guardar", "Publish on save") : E2("Enviar a revisión al guardar", "Send for review on save"),
    d.enviar ? (X.org.verificado ? E2("Sale en Eventos y en tu página al guardar.", "Shows in Events and on your page on save.") : E2(`To’Latino lo revisa en ${X.cfg.revisionH} h. Nada se publica antes.`, `To’Latino reviews it within ${X.cfg.revisionH} h. Nothing goes live before.`)) : E2("Apagado: queda como borrador. Solo tú lo ves.", "Off: saved as a draft. Only you see it."),
    d.enviar, () => set({ enviar: !d.enviar })));
  const enviar = puedeEnviar && d.enviar, falta = faltaEvt(d, F, { enviar: enviar || vivo }), alcohol = d.extras.some(esAlcohol);
  // El extra con alcohol se avisa junto a él, lejos del botón: aquí se repite como lo que impide guardar.
  if (alcohol) out.push({ type: "note", falta: true, tone: "danger", t: E2("Para guardar quita el extra de alcohol, botellas o hookah.", "To save, remove the alcohol, bottle or hookah extra.") });
  if (falta.length && (Fm.dirty || !e0)) out.push({ type: "note", falta: true, tone: "warn", t: E2(`Para guardar falta: ${falta.map((m) => m.es).join(" · ")}.`, `To save, add: ${falta.map((m) => m.en).join(" · ")}.`) });
  const numMal = [...d.boletos.flatMap((t) => [t.p, t.cap]), ...d.mesas.flatMap((m) => [m.min, m.dep, m.dep > m.min ? NaN : 0]), ...d.extras.map((a) => a.p)].some((n) => !Number.isFinite(n));
  if (numMal) out.push({ type: "note", tone: "warn", t: E2("Hay un número sin escribir o mal escrito: corrígelo para guardar.", "There is a number missing or written wrong: fix it to save.") });
  let nuevoId: string | null = null;
  const ed: Editor = {
    F: Fm as Form<any>, always: !e0, valid: !falta.length && !numMal && !alcohol && espBien && !(enviar && X.org.bloqueado),
    l: e0 && !puedeEnviar ? E2("Guardar", "Save") : enviar ? (X.org.verificado ? E2("Publicar evento", "Publish event") : E2("Enviar a revisión", "Send for review")) : E2("Guardar borrador", "Save draft"),
    apply: (x: FormEvt, ok) => { const { enviar: en, ...dd } = x; return evtGuardar(biz.id, e0 ? e0.id : null, { ...dd, esp: dd.esp.filter((y) => y.t.es.trim() || y.t.en.trim()) }, puedeEnviar && en, ok); },
    toast: (r: { id?: string; envio?: string }) => { nuevoId = r.id ?? null; return ENVIO[r.envio ?? "guardado"] ? E2(...ENVIO[r.envio ?? "guardado"]!(X.cfg.revisionH)) : undefined; },
    onDone: () => { if (nuevoId) c.det(`evt:${nuevoId}`); },
  };
  return { blocks: out, ed };
}
const ENVIO: Record<string, (h: number) => [string, string]> = {
  borrador: () => ["Guardado como borrador.", "Saved as a draft."], guardado: () => ["Guardado.", "Saved."],
  revision: (h) => [`Enviado. To’Latino lo revisa en ${h} h y te avisa.`, `Sent. To’Latino reviews it within ${h} h and lets you know.`],
  publicado: () => ["Publicado. Sale en Eventos y en tu página.", "Published. It shows in Events and on your page."],
  cambio_revision: (h) => [`Guardado. El cambio va a revisión (${h} h); mientras, sigue en vivo la versión anterior.`, `Saved. The change goes to review (${h} h); meanwhile, the previous version stays live.`],
  cambio_publicado: () => ["Guardado y publicado.", "Saved and published."],
};

/* Calendario (evCalB, 6a: un día): los meses que se pueden publicar, el día elegido, tus otros eventos (punto ámbar) y los días que
   tu horario dice cerrado (gris). Series y varios días llegan en 6f. */
export function calendario(c: Ctx, Fm: Form<FormEvt>, e0: EvtPanel | null): Bloque {
  const { E2, es, ui } = c, X = c.evt!, d = Fm.d, hoy = X.hoy, fin = sumarDias(hoy, X.cfg.diasAdelante);
  const [y0, m0] = hoy.split("-").map(Number), [ys, ms] = (d.dia || hoy).split("-").map(Number);
  const mesesMax = (Number(fin.slice(0, 4)) - y0!) * 12 + Number(fin.slice(5, 7)) - m0!;
  const sel = (ys! - y0!) * 12 + ms! - m0!, k = ui.evCalK === Fm.key && typeof ui.evCalM === "number" ? (ui.evCalM as number) : sel, mo = Math.max(0, Math.min(mesesMax, k));
  const y = y0! + Math.floor((m0! - 1 + mo) / 12), m = (m0! - 1 + mo) % 12, dim = new Date(Date.UTC(y, m + 1, 0)).getUTCDate(), lead = (new Date(Date.UTC(y, m, 1)).getUTCDay() + 6) % 7;
  const otros = new Map<string, string>(); for (const z of X.lista) if (z.id !== e0?.id && !["cancelled", "rejected", "draft"].includes(z.st)) otros.set(z.dia, bi(z.t, es));
  let hayCerrado = false, hayOtro = false;
  // 6f · La serie (las fechas de la regla, tocar una la salta) y los días de un evento de varios días, marcados (evCalB).
  const vivo = !!e0 && (e0.st === "live" || e0.st === "paused");
  const regla = d.rep.k !== "none" && d.span === 1 ? fechasSerie(d.dia, { ...d.rep, skip: [] }, d.rep.n, fin) : [], enRegla = new Set(regla), salt = new Set(d.rep.skip);
  const conGente = new Set((e0?.fechas ?? []).filter((f) => f.gente && f.serie).map((f) => f.serie!));
  const diasSpan = new Set(d.span > 1 ? Array.from({ length: d.span - 1 }, (_, j) => sumarDias(d.dia, j + 1)) : []);
  const days: { n: string; bg?: string; fg?: string; ring?: string; td?: string; fw?: number; dot?: string; off?: boolean; onClick?: () => void; label?: string }[] = Array.from({ length: lead }, () => ({ n: "", off: true }));
  for (let i = 1; i <= dim; i++) {
    const iso = `${y}-${String(m + 1).padStart(2, "0")}-${String(i).padStart(2, "0")}`, off = iso < hoy || iso > fin, on = iso === d.dia;
    const oc = on ? null : enRegla.has(iso) ? (salt.has(iso) ? "skip" : "on") : diasSpan.has(iso) ? "on" : null;
    const dow = new Date(Date.UTC(y, m, i)).getUTCDay(), cerr = !off && d.donde === "own" && c.d.horas[(dow + 6) % 7]?.on === false, ot = !off && otros.has(iso);
    if (cerr) hayCerrado = true; if (ot) hayOtro = true;
    const elegir = () => {
      if (oc && enRegla.has(iso)) {
        if (vivo) { c.toast(E2("Para saltar una fecha de una serie publicada, usa FECHAS en la ficha.", "To skip a date of a live series, use DATES on the event page.")); return; }
        if (conGente.has(iso)) { c.toast(E2("Esa fecha ya tiene boletos vendidos: no se puede saltar.", "That date already has tickets sold: it cannot be skipped.")); return; }
        Fm.set({ rep: { ...d.rep, skip: salt.has(iso) ? d.rep.skip.filter((z) => z !== iso) : [...d.rep.skip, iso] } });
        c.toast(salt.has(iso) ? E2("Fecha puesta otra vez.", "Date added back.") : E2("Fecha saltada: no sale en Eventos.", "Date skipped: it will not show in Events."));
        return;
      }
      // Cambiar la primera fecha: en una serie semanal, el día de la semana nuevo reemplaza al de antes.
      const dw = dowDe(iso), ds = d.rep.days;
      Fm.set({ dia: iso, rep: d.rep.k === "none" ? d.rep : { ...d.rep, skip: [], days: d.rep.k === "m" ? [] : ds.length <= 1 ? [dw] : [...new Set([...ds.filter((z) => z !== dowDe(d.dia)), dw])] } });
    };
    days.push({ n: String(i), off, bg: on ? "var(--tl-ink)" : oc === "on" ? "rgba(75,55,245,.12)" : "transparent", fg: on ? "var(--tl-white)" : off ? "rgba(11,14,18,.22)" : oc === "on" ? "var(--tl-action)" : oc === "skip" || cerr ? "rgba(11,14,18,.6)" : "var(--tl-ink)",
      ring: oc === "skip" ? "inset 0 0 0 1.5px rgba(75,55,245,.4)" : iso === hoy && !on ? "inset 0 0 0 1.5px rgba(11,14,18,.55)" : "none", td: oc === "skip" ? "line-through" : undefined, fw: on || oc === "on" || iso === hoy ? 800 : 600,
      dot: ot ? "var(--tl-pro)" : "transparent", label: `${diaCorto(iso, es)}${oc === "skip" ? E2(" · saltada", " · skipped") : oc === "on" ? E2(" · del evento", " · event date") : ""}`, onClick: elegir });
  }
  while (days.length % 7) days.push({ n: "", off: true });
  const leg = [{ c: "var(--tl-ink)", r: "4px", t: E2("Fecha del evento", "Event date") }, ...(regla.length > 1 ? [{ c: "rgba(75,55,245,.25)", r: "4px", t: E2("Se repite · toca una para saltarla", "Repeats · tap one to skip it") }] : []),
    ...(diasSpan.size ? [{ c: "rgba(75,55,245,.25)", r: "4px", t: E2("Días del evento", "Event days") }] : []), ...(hayOtro ? [{ c: "var(--tl-pro)", r: "99px", t: E2("Otro evento tuyo", "Another event of yours") }] : []), ...(hayCerrado ? [{ c: "rgba(11,14,18,.14)", r: "4px", t: E2("Cerrado según tu horario", "Closed per your hours") }] : [])];
  const otro = otros.get(d.dia);
  return { type: "cal", month: `${bi(MES_L[m]!, es)} ${y}`, prevOff: mo <= 0, nextOff: mo >= mesesMax, onPrev: () => c.setUi({ evCalK: Fm.key, evCalM: mo - 1 }), onNext: () => c.setUi({ evCalK: Fm.key, evCalM: mo + 1 }),
    wd: es ? ["L", "M", "X", "J", "V", "S", "D"] : ["M", "T", "W", "T", "F", "S", "S"], days, leg,
    s: !d.dia ? E2("Elige el día.", "Pick the day.") : d.span > 1 ? `${spanL(d.dia, d.span, es)} · ${d.span}${E2(" días seguidos", " days in a row")}`
      : regla.length > 1 ? `${diaCorto(d.dia, es)} · ${repL(d.dia, d.rep, es)} · ${regla.length - d.rep.skip.filter((z) => enRegla.has(z)).length}${E2(" fechas, hasta el ", " dates, through ")}${diaCorto(regla.at(-1)!, es)}${d.rep.skip.length ? E2(` · ${d.rep.skip.length} saltada${d.rep.skip.length === 1 ? "" : "s"}`, ` · ${d.rep.skip.length} skipped`) : ""}${regla.length < d.rep.n ? E2(` · las demás se crean cuando lleguen`, ` · the rest are created as they come`) : ""}`
      : `${diaCorto(d.dia, es)}${otro ? E2(` · ese día ya tienes «${otro}»`, ` · you already have “${otro}” that day`) : ""}` };
}
