"use client";
/* 9a · Panel › Eventos › un evento › PUERTA, las cinco pestañas aprobadas (pantallas 36 a 41 de /diseno-puerta, pantallas-panel.tsx): Porteros y reglas · En
   vivo · Historial · Mesas · Cierre. Todo con los bloques del panel (PanelBloques), con datos REALES (lib/puerta-panel.ts → lib/puerta-flujo.ts) y las
   acciones de acciones-puerta-flujo.ts / acciones-puerta.ts (mismo control de acceso del panel: accesoPanel(negocio, "evt")).
   Lo que se ve de una persona: nombre + inicial, tipo de boleto y los últimos 4 del código. Ni aquí ni en los CSV salen teléfonos, correos ni montos. */
import * as UI from "@tolatino/ui";
import type { PanelBloqueT as Bloque, PanelFila as Fila } from "@tolatino/ui";
import type { ComponentType } from "react";
import { Entregas } from "@tolatino/ui";
import { bi, diaCorto, hora } from "@/lib/evt-comun";
import type { EvtPanel } from "@/lib/evt";
import { puertaNombre, RESULTADO, textoIncidencia } from "@/lib/puerta-comun";
import type { ConteoHist, FilaHistorial, Porteros } from "@/lib/puerta-flujo";
import type { MesaFila, PuertaPanelX, TabPuerta } from "@/lib/puerta-panel";
import { uuid } from "@/lib/uuid";
import { evtEntregaPoner, evtMesaEntregar, evtMesaLlegada, evtPuertaAvisoFreno, evtPuertaEscalar, evtPuertaExportar, evtPuertaHistorial, evtPuertaResponder, evtPuertaSubirAforo } from "./acciones-puerta-flujo";
import { evtIncidenciaCerrar } from "./acciones-puerta";
import type { Ctx } from "./Panel";
import { enteroDe, leerEntero, malEscrito, tecleo, cajaCantidad } from "@/lib/dinero-comun";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const A = UI as unknown as Record<"Pager", ComponentType<any>>;
type Bi = { es: string; en: string };
export const TABS: [TabPuerta, string, string][] = [["reglas", "Porteros y reglas", "Staff and rules"], ["vivo", "En vivo", "Live"], ["historial", "Historial", "History"], ["mesas", "Mesas", "Tables"], ["cierre", "Cierre", "Close-out"]];
const ESTADO: Record<string, Bi> = { nueva: { es: "Nueva", en: "New" }, en_revision: { es: "En revisión", en: "In review" }, esperando_negocio: { es: "Esperando al negocio", en: "Waiting for you" }, resuelta: { es: "Resuelta", en: "Resolved" } };
const bajar = (nombre: string, texto: string) => {
  const b = new Blob(["﻿", texto], { type: "text/csv;charset=utf-8" }), u = URL.createObjectURL(b), a = document.createElement("a");
  a.href = u; a.download = nombre; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000);
};
const sinCeros = (h: string) => h.replace(":00 ", " ");
const dos = (c: Ctx) => (c.desk ? "repeat(2,minmax(0,1fr))" : undefined);

/* La pestaña que dice la ruta: door:{evento}@{fecha}[.{pestaña}] (sin pestaña = En vivo, a donde llevan los avisos y «Abrir modo puerta»). */
export function pestanaDe(det: string | null | undefined): TabPuerta {
  const m = /@\d+\.(reglas|vivo|historial|mesas|cierre)$/.exec(det ?? "");
  return (m?.[1] as TabPuerta | undefined) ?? "vivo";
}

/* La cabecera de la Puerta de un evento y sus cinco pestañas. */
export function cabeceraPuerta(c: Ctx, e: EvtPanel, P: PuertaPanelX, tab: TabPuerta, act?: Extract<Bloque, { type: "head" }>["act"]): Bloque[] {
  const { E2, es } = c, f = e.fechas.find((x) => x.id === P.fecha), v = e.pending ? e.vivo : e.d;
  return [
    { type: "head", onBack: () => c.det(`evt:${e.id}@${P.fecha}`), eye: `${E2("EVENTOS", "EVENTS")} · ${f ? `${diaCorto(f.dia, es)} · ${hora(f.h0)}` : ""} · ${E2("MODO PUERTA", "DOOR MODE")}`.toUpperCase(), t: bi(v.ti, es), act },
    { type: "tabs", items: TABS.map(([k, a, b]) => ({ l: E2(a, b), on: k === tab, onClick: () => c.det(`door:${e.id}@${P.fecha}.${k}`) })) },
  ];
}

/* ── Exportar CSV: la descarga la hace el servidor (sin teléfonos ni correos; queda en door_exports con quién y cuándo) ── */
function exportar(c: Ctx, e: EvtPanel, P: PuertaPanelX, tipo: "asistencia" | "cierre" | "historial") {
  const { E2 } = c;
  void c.run(() => evtPuertaExportar(c.d.id, e.id, P.fecha!, tipo), (r: { filas?: number }) => E2(`Listo: ${r.filas ?? 0} filas. Quedó anotado quién descargó y cuándo.`, `Done: ${r.filas ?? 0} rows. Who downloaded and when is logged.`),
    (r: { csv?: string }) => { if (r.csv != null) bajar(`puerta-${tipo}-${P.fecha}.csv`, r.csv); });
}

/* ── Aforo: subir (o bajar) pide motivo y queda en el registro del negocio ── */
function formAforo(c: Ctx, e: EvtPanel, aforoActual: number): Bloque[] {
  const { E2, ui } = c, f = ui.pAforo as { v: string; m: string } | undefined;
  if (!f) return [];
  const n = enteroDe(f.v), motivo = f.m.trim();
  return [
    cajaCantidad(E2, { k: E2("NUEVO AFORO DEL EVENTO", "NEW EVENT CAPACITY"), val: f.v, decimales: 0, ph: String(aforoActual || ""), onChange: (x: string) => c.setUi({ pAforo: { ...f, v: x } }) }),
    { type: "field", k: E2("¿POR QUÉ CAMBIAS EL AFORO?", "WHY ARE YOU CHANGING THE CAPACITY?"), val: f.m, max: 200, ph: E2("Ej. abrimos la terraza", "E.g. we opened the terrace"), onChange: (x: string) => c.setUi({ pAforo: { ...f, m: x.slice(0, 200) } }) },
    { type: "note", tone: "ink", icon: "lock", t: E2("Queda en el registro del negocio: quién, cuándo, el aforo de antes y el de ahora, y tu motivo. Lo ve To’Latino.", "It goes in the business log: who, when, the old and new capacity, and your reason. To’Latino can see it.") },
    { type: "acts", items: [{ l: E2("Guardar el aforo", "Save capacity"), v: "primary", icon: "check", off: c.pending || !(n >= 1 && n <= 100000) || motivo.length < 3,
      onClick: () => void c.run(() => evtPuertaSubirAforo(c.d.id, e.id, n, motivo), E2("Aforo cambiado. Quedó en el registro.", "Capacity changed. It is in the log."), () => c.setUi({ pAforo: undefined })) },
      { l: E2("Cancelar", "Cancel"), v: "secondary", onClick: () => c.setUi({ pAforo: undefined }) }] },
  ];
}

/* ── REGLAS NUEVAS (aviso al X %, freno al 100 %) y LO QUE SE ENTREGA A LAS MESAS: se suman a REGLAS DE PUERTA ── */
export function reglasAforoFilas(c: Ctx, e: EvtPanel, P: PuertaPanelX): Fila[] {
  const { E2 } = c, G = P.flujo?.reglas;
  if (!G) return [];
  const aviso = G.aviso, pct = G.avisoPct;
  return [
    { key: "a9", icon: "bell", t: E2(`Avisarme al ${pct} % del aforo`, `Alert me at ${pct}% of capacity`),
      s: aviso ? E2("Push a ti y aviso ámbar en cada puerta.", "Push to you and an amber notice at each door.") : E2("Apagado: sin push ni aviso ámbar; al 100 % la puerta sigue diciendo que se llenó.", "Off: no push and no amber notice; at 100% the door still says it is full."), compact: true, tgOn: aviso,
      onTg: () => void c.run(() => evtPuertaAvisoFreno(c.d.id, e.id, { aviso: !aviso }), E2("Regla guardada.", "Rule saved.")) },
    { key: "a1", icon: "users", t: E2("Detener la entrada al 100 %", "Stop entry at 100%"),
      s: G.freno ? E2("La puerta deja de marcar hasta que salga alguien.", "The door stops marking until someone leaves.") : E2("Apagado: la puerta deja pasar aunque se llene el aforo.", "Off: the door lets people in even when capacity is full."), compact: true, tgOn: G.freno,
      onTg: () => void c.run(() => evtPuertaAvisoFreno(c.d.id, e.id, { freno: !G.freno }), E2("Regla guardada.", "Rule saved.")) },
  ];
}
export function entregasBloques(c: Ctx, e: EvtPanel, P: PuertaPanelX): Bloque[] {
  const { E2, es, ui } = c, G = P.flujo;
  if (!G) return [];
  const out: Bloque[] = [], f = ui.eAdd as { n: string; en: string; por: "persona" | "mesa"; q: number; tipos: string[]; mesas: string[] } | undefined;
  const alcance = (x: (typeof G.entregas)[number]) => {
    const t = G.opciones.tipos.filter((o) => x.tipos.includes(o.id)).map((o) => bi(o.nombre, es)), m = G.opciones.mesas.filter((o) => x.mesas.includes(o.id)).map((o) => bi(o.nombre, es));
    return [...t, ...m].join(", ") || E2("todas las mesas", "all tables");
  };
  out.push({ type: "rows", k: E2("MESAS · LO QUE SE ENTREGA EN LA PUERTA", "TABLES · WHAT THE DOOR HANDS OUT"), link: f ? "" : E2("Agregar", "Add"), onLink: () => c.setUi({ eAdd: { n: "", en: "", por: "persona", q: 1, tipos: [], mesas: [] } }), cols: dos(c),
    items: G.entregas.length ? G.entregas.map((x): Fila => ({ key: x.id, icon: x.por === "mesa" ? "drink" : "ticket", t: bi(x.nombre, es) || x.nombre.es, compact: true, tgOn: x.activo,
      s: `${x.por === "mesa" ? E2(`${x.cantidad} por mesa`, `${x.cantidad} per table`) : E2(`${x.cantidad} por persona`, `${x.cantidad} per person`)} · ${alcance(x)}`,
      onTg: () => void c.run(() => evtEntregaPoner(c.d.id, e.id, { ...x, activo: !x.activo }), x.activo ? E2("Apagado: la puerta ya no lo entrega.", "Off: the door no longer hands it out.") : E2("Encendido.", "On.")) }))
      : [{ key: "x", icon: "ticket", t: E2("No se entrega nada", "Nothing is handed out"), s: E2("Pulseras, paquetes de botella… lo que la puerta le da a cada mesa.", "Wristbands, bottle packages… what the door gives each table."), compact: true, chev: false }] });
  if (f) {
    const set = (p: Partial<typeof f>) => c.setUi({ eAdd: { ...f, ...p } }), alt = (k: "tipos" | "mesas", id: string) => set({ [k]: f[k].includes(id) ? f[k].filter((z) => z !== id) : [...f[k], id] });
    out.push({ type: "field", k: E2("NOMBRE EN ESPAÑOL", "NAME IN SPANISH"), val: f.n, max: 30, ph: E2("Pulsera VIP", "VIP wristband"), onChange: (x: string) => set({ n: x.slice(0, 30) }) });
    out.push({ type: "field", k: E2("NOMBRE EN INGLÉS · OPCIONAL", "NAME IN ENGLISH · OPTIONAL"), val: f.en, max: 30, onChange: (x: string) => set({ en: x.slice(0, 30) }) });
    out.push({ type: "chips", k: E2("SE ENTREGA", "HANDED OUT"), items: [{ l: E2("Una por persona", "One per person"), v: f.por === "persona" ? "selected" : "filter", onClick: () => set({ por: "persona" }) }, { l: E2("Una por mesa", "One per table"), v: f.por === "mesa" ? "selected" : "filter", onClick: () => set({ por: "mesa" }) }] });
    out.push({ type: "chips", k: E2("CUÁNTAS", "HOW MANY"), items: [1, 2, 3, 4, 5].map((q) => ({ l: String(q), v: f.q === q ? "selected" : "filter", onClick: () => set({ q }) })) });
    out.push({ type: "chips", k: E2("¿A QUIÉN LE TOCA?", "WHO GETS IT?"), help: E2("SIN ELEGIR = TODAS LAS MESAS", "NONE PICKED = ALL TABLES"),
      items: [...G.opciones.tipos.map((o) => ({ l: bi(o.nombre, es), v: f.tipos.includes(o.id) ? "selected" : "filter", onClick: () => alt("tipos", o.id) })), ...G.opciones.mesas.map((o) => ({ l: `${E2("Mesa", "Table")} · ${bi(o.nombre, es)}`, v: f.mesas.includes(o.id) ? "selected" : "filter", onClick: () => alt("mesas", o.id) }))] });
    out.push({ type: "acts", items: [{ l: E2("Agregar", "Add"), v: "primary", icon: "check", off: c.pending || f.n.trim().length < 1,
      onClick: () => void c.run(() => evtEntregaPoner(c.d.id, e.id, { nombre: { es: f.n, en: f.en }, por: f.por, cantidad: f.q, mesas: f.mesas, tipos: f.tipos, activo: true }), E2("Listo: la puerta ya lo entrega.", "Done: the door now hands it out."), () => c.setUi({ eAdd: undefined })) },
      { l: E2("Cancelar", "Cancel"), v: "secondary", onClick: () => c.setUi({ eAdd: undefined }) }] });
  }
  out.push({ type: "note", tone: "ink", icon: "shield", t: E2("En la puerta no se venden boletos: el portero solo escanea. No ve teléfonos, correos ni lo que pagó cada quien.", "No tickets are sold at the door: door staff only scan. They never see phones, emails or what anyone paid.") });
  return out;
}

/* ── EN VIVO: alerta de aforo, cuatro cifras, entradas por hora, por puerta, por portero (lo pinta EventosPuerta), incidencias y mesas ── */
export function vivoAlerta(c: Ctx, e: EvtPanel, P: PuertaPanelX): Bloque[] {
  const { E2 } = c, m = P.flujo?.monitor;
  if (!m) return [];
  const out: Bloque[] = [], casi = m.puertas.filter((p) => p.cap > 0 && p.adentro >= (p.cap * m.alertaPct) / 100).map((p) => E2(`La puerta ${puertaNombre(p.puerta, c.es)} va en ${p.adentro} de ${p.cap}.`, `The ${puertaNombre(p.puerta, c.es)} door is at ${p.adentro} of ${p.cap}.`)).join(" ");
  const sube = c.ui.pAforo ? undefined : E2("Subir el aforo", "Raise capacity"), onCta = () => c.setUi({ pAforo: { v: "", m: "" } });
  // 24 dic · Quien entró sin señal se queda adentro aunque pase el aforo (decidido): el panel dice por cuántos se pasó, del evento y de cada puerta.
  const deMas = m.aforo > 0 ? m.adentro - m.aforo : 0, pasadas = m.puertas.filter((p) => p.cap > 0 && p.adentro > p.cap).map((p) => E2(`La puerta ${puertaNombre(p.puerta, c.es)} tiene ${p.adentro} y caben ${p.cap}.`, `The ${puertaNombre(p.puerta, c.es)} door has ${p.adentro} and fits ${p.cap}.`)).join(" ");
  if (deMas > 0 || pasadas) out.push({ type: "note", tone: "danger", icon: "warning", t: `${deMas > 0 ? E2(`Se pasó el aforo por ${deMas}: hay ${m.adentro} adentro y caben ${m.aforo}.`, `Over capacity by ${deMas}: ${m.adentro} inside and it fits ${m.aforo}.`) : E2("Una puerta se pasó de su aforo.", "A door went over its capacity.")} ${pasadas} ${E2("Lo que un portero marca sin señal no se frena: quien ya entró se queda adentro y se cuenta al volver la señal.", "What a door person marks offline is not stopped: whoever got in stays in and is counted when the signal is back.")} ${m.freno ? E2("Con señal, no entra nadie más hasta que haya lugar.", "With signal, nobody else gets in until there is room.") : E2("El freno está apagado: la puerta deja pasar.", "The stop is off: the door lets people in.")}`.replace(/ {2,}/g, " ").trim(), cta: sube, onCta });
  else if (m.lleno) out.push({ type: "note", tone: "danger", icon: "warning", t: `${E2(`Llegaste al aforo de hoy (${m.aforo}).`, `You reached today’s capacity (${m.aforo}).`)} ${m.freno ? E2("La puerta no deja entrar hasta que salga alguien.", "The door will not let anyone in until someone leaves.") : E2("El freno está apagado: la puerta deja pasar.", "The stop is off: the door lets people in.")} ${casi}`.trim(), cta: sube, onCta });
  else if (m.alerta) out.push({ type: "note", tone: "warn", icon: "users", t: `${E2(`Adentro ${m.pct} % del aforo (${m.adentro} de ${m.aforo}).`, `${m.pct}% of capacity inside (${m.adentro} of ${m.aforo}).`)} ${casi}`.trim(), cta: sube, onCta });
  out.push(...formAforo(c, e, m.aforo));
  return out;
}
export function vivoCifras(c: Ctx, e: EvtPanel, P: PuertaPanelX): Bloque[] {
  const { E2 } = c, m = P.flujo?.monitor, r = P.r;
  if (!m || !r) return [];
  const salieron = m.horas.reduce((a, x) => a + x.salieron, 0), cierre = P.reglas.cierre, f = e.fechas.find((x) => x.id === P.fecha);
  const out: Bloque[] = [{ type: "kpis", cols: c.desk ? "repeat(4,minmax(0,1fr))" : "repeat(2,minmax(0,1fr))", items: [
    { k: E2("ADENTRO", "INSIDE"), v: String(m.adentro), s: m.aforo ? E2(`de ${m.aforo} · ${m.pct} %`, `of ${m.aforo} · ${m.pct}%`) : E2("ahora", "now"), bg: m.lleno ? "var(--tl-danger)" : "var(--tl-ink)", fg: "var(--tl-white)" },
    { k: E2("ENTRARON", "CAME IN"), v: String(m.entraron), s: E2(`de ${r.esperados} · salieron ${salieron}`, `of ${r.esperados} · ${salieron} left`) },
    { k: E2("FALTAN", "TO COME"), v: String(r.faltan), s: cierre != null && f ? E2(`la puerta cierra ${hora(f.h0 + cierre)}`, `door closes ${hora(f.h0 + cierre)}`) : undefined },
    { k: E2("RECHAZADOS", "REJECTED"), v: String(m.rechazados), s: m.repetidos ? E2(`${m.repetidos} ya ${m.repetidos === 1 ? "había" : "habían"} entrado`, `${m.repetidos} were already in`) : undefined }] }];
  if (!m.aforo || !c.ui.pAforo) out.push({ type: "acts", items: [{ l: E2("Cambiar el aforo", "Change capacity"), v: "secondary", icon: "users", onClick: () => c.setUi({ pAforo: { v: "", m: "" } }) }] });
  return out;
}
const graficoHoras = (c: Ctx, m: NonNullable<PuertaPanelX["flujo"]>["monitor"], k: string): Bloque[] => {
  const { E2 } = c;
  if (!m || !m.horas.length) return [];
  const max = Math.max(1, ...m.horas.map((x) => x.entraron)), mejor = m.horas.reduce((a, x) => (x.entraron > a.entraron ? x : a), m.horas[0]!);
  return [{ type: "chart", k, v: String(m.entraron), bars: m.horas.map((x, i) => ({ h: `${Math.max(5, Math.round((x.entraron * 100) / max))}%`, l: sinCeros(x.h), on: i === m.horas.length - 1 })),
    s: E2(`La hora más fuerte: ${sinCeros(mejor.h)} (${mejor.entraron}).`, `Busiest hour: ${sinCeros(mejor.h)} (${mejor.entraron}).`) }];
};
export function vivoGraficos(c: Ctx, P: PuertaPanelX): Bloque[] {
  const { E2 } = c, m = P.flujo?.monitor;
  if (!m) return [];
  const out: Bloque[] = [...graficoHoras(c, m, E2("ENTRADAS POR HORA", "ENTRIES BY HOUR"))];
  if (m.puertas.length) out.push({ type: "rows", k: E2("POR PUERTA", "BY DOOR"), items: m.puertas.map((p): Fila => {
    const llena = p.cap > 0 && p.adentro >= p.cap, casi = !llena && p.cap > 0 && p.adentro >= (p.cap * m.alertaPct) / 100;
    return { key: p.puerta, icon: "key", t: puertaNombre(p.puerta, c.es), s: E2(`adentro ${p.adentro}${p.cap ? ` de ${p.cap}` : ""} · rechazados ${p.rechazados}${p.repetidos ? ` · repetidos ${p.repetidos}` : ""}`, `inside ${p.adentro}${p.cap ? ` of ${p.cap}` : ""} · rejected ${p.rechazados}${p.repetidos ? ` · repeated ${p.repetidos}` : ""}`), r: String(p.entraron),
      tag: llena && p.adentro > p.cap ? E2(`SE PASÓ POR ${p.adentro - p.cap}`, `OVER BY ${p.adentro - p.cap}`) : llena ? E2("LLENA", "FULL") : casi ? E2("CASI LLENA", "ALMOST FULL") : undefined, tone: llena ? "danger" : "pro", compact: true, chev: false };
  }) });
  return out;
}
/* INCIDENCIAS: cerrar, ESCALAR a To'Latino (con motivo) y, ya escaladas, su estado, su plazo y lo que To'Latino le escribió al negocio (nunca la nota interna). */
export function vivoIncidencias(c: Ctx, P: PuertaPanelX): Bloque[] {
  const { E2, es, ui } = c;
  if (!P.incidencias.length) return [];
  const G = P.flujo?.escaladas ?? {}, esc = ui.pEsc as { id: string; m: string } | undefined, resp = ui.pResp as { id: string; t: string } | undefined;
  const out: Bloque[] = [{ type: "rows", k: `${E2("INCIDENCIAS", "INCIDENTS")} · ${P.incidencias.length}`, cols: dos(c), items: P.incidencias.map((x): Fila => {
    const g = G[x.id], t = textoIncidencia(x, es), abierta = x.st === "open";
    const estado = g ? (ESTADO[g.estado ?? "nueva"] ? bi(ESTADO[g.estado ?? "nueva"]!, es) : "") : "";
    return { key: x.id, icon: t.icon, t: t.t, compact: true, chev: false, m: x.hora,
      s: [t.s, g ? `${E2("Con To’Latino", "With To’Latino")}: ${estado}${g.vence && g.estado !== "resuelta" ? E2(` · responde antes de ${g.vence}`, ` · reply by ${g.vence}`) : ""}` : null, g?.mensaje ? `${E2("To’Latino", "To’Latino")}: “${g.mensaje}”` : null].filter(Boolean).join(" · "),
      tag: g ? (g.estado === "resuelta" ? E2("RESUELTA POR TO’LATINO", "RESOLVED BY TO’LATINO") : E2("ESCALADA A TO’LATINO", "ESCALATED TO TO’LATINO")) : abierta ? E2("ABIERTA", "OPEN") : E2("CERRADA", "CLOSED"),
      tone: g ? (g.estado === "resuelta" ? "neutral" : "danger") : abierta ? "pro" : "neutral",
      acts: g ? (g.estado && g.estado !== "resuelta" ? [{ l: E2("Responder a To’Latino", "Reply to To’Latino"), v: "secondary", icon: "chat", onClick: () => c.setUi({ pResp: { id: x.id, t: "" }, pEsc: undefined }) }] : undefined)
        : abierta ? [{ l: E2("Cerrar", "Close"), v: "secondary", onClick: () => void c.run(() => evtIncidenciaCerrar(c.d.id, x.id, ""), E2("Incidencia cerrada.", "Incident closed.")) },
          { l: E2("Escalar a To’Latino", "Escalate to To’Latino"), v: "secondary", icon: "shield", onClick: () => c.setUi({ pEsc: { id: x.id, m: "" }, pResp: undefined }) }] : undefined };
  }) }];
  if (esc) out.push({ type: "field", k: E2("¿POR QUÉ LA PASAS A TO’LATINO?", "WHY ARE YOU PASSING IT TO TO’LATINO?"), val: esc.m, max: 300, area: true, rows: 3, ph: E2("Qué pasó y qué necesitas de nosotros", "What happened and what you need from us"), onChange: (x: string) => c.setUi({ pEsc: { ...esc, m: x.slice(0, 300) } }) },
    { type: "acts", items: [{ l: E2("Escalar a To’Latino", "Escalate to To’Latino"), v: "primary", icon: "shield", off: c.pending || esc.m.trim().length < 3,
      onClick: () => void c.run(() => evtPuertaEscalar(c.d.id, esc.id, esc.m), E2("Listo: To’Latino ya la tiene. Seguridad, en 4 horas; lo demás, en 24.", "Done: To’Latino has it. Security within 4 hours; the rest within 24."), () => c.setUi({ pEsc: undefined })) },
      { l: E2("Cancelar", "Cancel"), v: "secondary", onClick: () => c.setUi({ pEsc: undefined }) }] });
  if (resp) out.push({ type: "field", k: E2("TU RESPUESTA A TO’LATINO", "YOUR REPLY TO TO’LATINO"), val: resp.t, max: 1000, area: true, rows: 3, onChange: (x: string) => c.setUi({ pResp: { ...resp, t: x.slice(0, 1000) } }) },
    { type: "acts", items: [{ l: E2("Mandar", "Send"), v: "primary", icon: "chat", off: c.pending || resp.t.trim().length < 2,
      onClick: () => void c.run(() => evtPuertaResponder(c.d.id, resp.id, resp.t), E2("Mandado.", "Sent."), () => c.setUi({ pResp: undefined })) },
      { l: E2("Cancelar", "Cancel"), v: "secondary", onClick: () => c.setUi({ pResp: undefined }) }] });
  return out;
}
/* El resumen de las mesas de la noche (lo mismo que ve la pestaña Mesas). */
const resumenMesas = (c: Ctx, M: MesaFila[]) => {
  const { E2 } = c, llegaron = M.filter((x) => x.llego).length, faltan = M.filter((x) => x.llego && x.entregas.some((y) => y.dados < y.de)).length;
  const por = new Map<string, { n: string; dados: number; de: number }>();
  for (const x of M) for (const y of x.entregas) { const z = por.get(y.tipo) ?? { n: y.nombre, dados: 0, de: 0 }; z.dados += y.dados; z.de += y.de; por.set(y.tipo, z); }
  return { llegaron, faltan, por: [...por.values()], t: E2(`Llegaron ${llegaron} de ${M.length} ${M.length === 1 ? "mesa" : "mesas"}`, `${llegaron} of ${M.length} ${M.length === 1 ? "table" : "tables"} arrived`) };
};
export function vivoMesas(c: Ctx, e: EvtPanel, P: PuertaPanelX): Bloque[] {
  const { E2 } = c, M = P.flujo?.mesas;
  if (!M?.length) return [];
  const r = resumenMesas(c, M);
  return [{ type: "rows", k: E2("MESAS", "TABLES"), link: E2("Ver las mesas", "See the tables"), onLink: () => c.det(`door:${e.id}@${P.fecha}.mesas`), items: [{ key: "m", icon: "drink", t: r.t,
    s: [...r.por.map((z) => `${z.n} ${z.dados} ${E2("de", "of")} ${z.de}`), r.faltan ? E2(`falta entregar en ${r.faltan} ${r.faltan === 1 ? "mesa" : "mesas"}`, `handouts left at ${r.faltan} ${r.faltan === 1 ? "table" : "tables"}`) : null].filter(Boolean).join(" · ") || E2("Sin entregas configuradas", "No handouts set up"),
    compact: true, chev: true, onClick: () => c.det(`door:${e.id}@${P.fecha}.mesas`) }] }];
}

/* ── HISTORIAL: cada escaneo con su resultado (solo lectura), filtros con sus cifras (las del servidor), puerta y portero, búsqueda en el servidor, cursor y exportar ── */
type Hist = { res: string | null; puerta: string | null; portero: string | null; filas: FilaHistorial[]; siguiente: string | null; conteo: ConteoHist | null; porteros: Porteros; pila: (string | null)[]; actual: string | null; q: string; carga: boolean };
let buscarTimer: ReturnType<typeof setTimeout> | null = null;
async function cargarHist(c: Ctx, e: EvtPanel, P: PuertaPanelX, h: Hist, p: { res?: string | null; puerta?: string | null; portero?: string | null; q?: string; antes: string | null; pila: (string | null)[]; juntar?: boolean }) {
  const res = p.res === undefined ? h.res : p.res, puerta = p.puerta === undefined ? h.puerta : p.puerta, portero = p.portero === undefined ? h.portero : p.portero, q = p.q === undefined ? h.q : p.q;
  c.setUi({ pHist: { ...h, res, puerta, portero, q, carga: true } });
  const r = await evtPuertaHistorial(c.d.id, e.id, P.fecha!, { res, puerta, portero, q: q.trim() || null, antes: p.antes }, c.es).catch(() => null);
  if (!r || !r.ok) { c.setUi({ pHist: { ...h, res, puerta, portero, q, carga: false } }); c.toast(r && !r.ok ? r.mensaje[c.es ? "es" : "en"] : c.E2("No se pudo cargar. Revisa tu conexión.", "Couldn’t load. Check your connection.")); return; }
  c.setUi({ pHist: { res, puerta, portero, filas: p.juntar ? [...h.filas, ...r.filas] : r.filas, siguiente: r.siguiente, conteo: r.conteo, porteros: r.porteros, pila: p.pila, actual: p.antes, q, carga: false } });
}
const COMO = (c: Ctx, x: FilaHistorial) => {
  const p = x.primeroPuerta ? `${puertaNombre(x.primeroPuerta, c.es)} ${x.primeroHora ?? ""}`.trim() : null;
  if (x.como === "manual") return x.motivo ? x.motivo : c.E2("A mano", "By hand");
  const base = x.como === "offline" ? c.E2("QR · sin conexión", "QR · offline") : x.k > 1 ? c.E2(`QR · grupo · ${x.k}`, `QR · group · ${x.k}`) : "QR";
  return base + (p && (x.res === "already_used" || x.resolucion === "duplicate") ? c.E2(` · entró por ${p}`, ` · in through ${p}`) : "");
};
const ETIQ = (c: Ctx, x: FilaHistorial) => (x.resolucion === "duplicate" ? c.E2("REPETIDO", "REPEATED") : x.como === "manual" && x.resolucion === "accepted" ? c.E2("A MANO", "BY HAND") : x.dir === "out" && x.resolucion === "accepted" ? c.E2("SALIÓ", "OUT") : bi(RESULTADO[x.res].t, c.es));
const TONO = (x: FilaHistorial) => (x.resolucion === "duplicate" ? "danger" : x.como === "manual" && x.resolucion === "accepted" ? "action" : x.dir === "out" && x.resolucion === "accepted" ? "neutral" : RESULTADO[x.res].tono === "ok" ? "signal" : RESULTADO[x.res].tono === "warn" ? "pro" : "danger");
export function historialBloques(c: Ctx, e: EvtPanel, P: PuertaPanelX): Bloque[] {
  const { E2, ui } = c, G = P.flujo;
  const base: Hist = { res: null, puerta: null, portero: null, filas: G?.historial?.filas ?? [], siguiente: G?.historial?.siguiente ?? null, conteo: G?.historial?.conteo ?? null, porteros: G?.historial?.porteros ?? [], pila: [], actual: null, q: "", carga: false };
  const h = (ui.pHist as Hist | undefined) ?? base, filas = h.filas, K = h.conteo;
  const puertas = G?.monitor?.puertas.map((p) => p.puerta) ?? [];
  const n = (k: keyof ConteoHist) => (K ? ` · ${K[k]}` : "");
  // La búsqueda va al servidor (toda la fecha, no solo lo cargado), medio segundo después de dejar de escribir.
  const buscar = (x: string) => { c.setUi({ pHist: { ...h, q: x } }); if (buscarTimer) clearTimeout(buscarTimer); buscarTimer = setTimeout(() => void cargarHist(c, e, P, { ...h, q: x }, { q: x, antes: null, pila: [] }), 450); };
  const out: Bloque[] = [
    { type: "search", val: h.q, ph: E2("Nombre, código del boleto o portero", "Name, ticket code or door staff"), onChange: buscar, onClear: () => void cargarHist(c, e, P, h, { q: "", antes: null, pila: [] }) },
    { type: "chips", k: E2("QUÉ PASÓ", "WHAT HAPPENED"), items: ([[null, E2(`Todo${n("todos")}`, `All${n("todos")}`)], ["entradas", E2(`Entradas${n("entradas")}`, `Entries${n("entradas")}`)], ["salidas", E2(`Salidas${n("salidas")}`, `Exits${n("salidas")}`)],
      ["rechazados", E2(`Rechazados${n("rechazados")}`, `Rejected${n("rechazados")}`)], ["repetidos", E2(`Repetidos${n("repetidos")}`, `Repeated${n("repetidos")}`)], ["manual", E2(`A mano${n("manual")}`, `By hand${n("manual")}`)],
      ["offline", E2(`Sin conexión${n("offline")}`, `Offline${n("offline")}`)]] as [string | null, string][])
      .map(([k, l]) => ({ l, v: h.res === k ? "selected" : "filter", onClick: () => void cargarHist(c, e, P, h, { res: k, antes: null, pila: [] }) })) },
  ];
  if (puertas.length || h.porteros.length) out.push({ type: "chips", k: E2("PUERTA Y PORTERO", "DOOR AND STAFF"), items: [
    { l: E2("Todas las puertas", "All doors"), v: !h.puerta && !h.portero ? "selected" : "filter", onClick: () => void cargarHist(c, e, P, h, { puerta: null, portero: null, antes: null, pila: [] }) },
    ...puertas.map((p) => ({ l: puertaNombre(p, c.es), v: h.puerta === p ? "selected" : "filter", onClick: () => void cargarHist(c, e, P, h, { puerta: h.puerta === p ? null : p, antes: null, pila: [] }) })),
    ...h.porteros.map((p) => ({ l: p.nombre, v: h.portero === p.k ? "selected" : "filter", onClick: () => void cargarHist(c, e, P, h, { portero: h.portero === p.k ? null : p.k, antes: null, pila: [] }) }))] });
  const pagina = E2(`Página ${h.pila.length + 1}`, `Page ${h.pila.length + 1}`);
  const buscando = h.q.trim().length >= 2;
  if (!filas.length) out.push({ type: "empty", icon: "clock", t: h.carga ? E2("Cargando…", "Loading…") : buscando ? E2("Nadie con eso en esta fecha", "Nobody matches on this date") : E2("Todavía no hay escaneos", "No scans yet"),
    s: buscando ? E2("Busca por nombre, los últimos 4 del código o el portero, en todos los escaneos de la fecha.", "Search by name, the last 4 of the code or the door staff, across every scan of the date.") : E2("Cada escaneo de tus porteros sale aquí, del más nuevo al más viejo.", "Every scan from your door staff shows here, newest first.") });
  else {
    // 11 dic (DISP) · Siempre filas, nunca la tabla de 7 columnas: el historial vive en el panel de detalle (420 px a partir de 1200, 560 en la ventana de 1024), donde las
    // columnas «fr» de la tabla se caían a 0 y NOMBRE, BOLETO, PORTERO y CÓMO desaparecían (o quedaban en «Z…»). En escritorio, ← → por página (el Pager del sistema); en teléfono, «Ver más».
    out.push({ type: "rows", k: K ? E2(`${K.todos} ESCANEOS · DEL MÁS NUEVO`, `${K.todos} SCANS · NEWEST FIRST`) : E2("ESCANEOS · DEL MÁS NUEVO", "SCANS · NEWEST FIRST"), items: filas.map((x): Fila => {
      const tono = TONO(x), tone = tono;
      return { key: x.id, icon: tono === "danger" ? "warning" : tono === "neutral" ? "right" : "check", ibg: tono === "danger" ? "rgba(192,57,43,.1)" : tono === "signal" ? "rgba(0,229,196,.18)" : undefined, ifg: tono === "danger" ? "var(--tl-danger)" : tono === "signal" ? "var(--tl-open-text)" : undefined,
        t: x.nombre, s: `${[x.tipo, x.c4 ? `····${x.c4}` : ""].filter(Boolean).join(" · ")} · ${E2("Puerta", "Door")} ${puertaNombre(x.puerta, c.es)} · ${x.portero} · ${COMO(c, x)}`, m: x.hora, tag: ETIQ(c, x), tone, compact: true, chev: false };
    }) });
    if (c.desk) out.push({ type: "pieza", el: <A.Pager label={`${pagina}${h.carga ? "…" : ""}`} hasPrev={h.pila.length > 0 && !h.carga} hasNext={!!h.siguiente && !h.carga}
      onPrev={() => { const p = h.pila.slice(0, -1), antes = h.pila.at(-1) ?? null; void cargarHist(c, e, P, h, { antes, pila: p }); }}
      onNext={() => void cargarHist(c, e, P, h, { antes: h.siguiente, pila: [...h.pila, h.actual] })} /> });
    else if (h.siguiente) out.push({ type: "acts", items: [{ l: h.carga ? E2("Cargando…", "Loading…") : E2("Ver más", "See more"), v: "secondary", off: h.carga, onClick: () => void cargarHist(c, e, P, h, { antes: h.siguiente, pila: [...h.pila, h.actual], juntar: true }) }] });
  }
  out.push({ type: "note", tone: "ink", icon: "lock", t: E2("El historial no se edita ni se borra: cada escaneo queda como pasó, con su puerta, su portero y su hora.", "The history cannot be edited or deleted: every scan stays as it happened, with its door, its staff and its time.") });
  return out;
}

/* ── MESAS: quién llegó, qué número tiene y qué se le entregó (el negocio también marca) ── */
const estadoMesa = (x: MesaFila): "sin" | "llegando" | "falta" | "completa" => {
  if (!x.llego && x.entraron === 0) return "sin";
  const falta = x.entregas.some((y) => y.dados < y.de);
  if (x.entraron < x.de) return "llegando";
  return falta || !x.llego ? "falta" : "completa";
};
export function mesasBloques(c: Ctx, e: EvtPanel, P: PuertaPanelX): Bloque[] {
  const { E2, ui } = c, M = P.flujo?.mesas ?? [];
  if (!M.length) return [{ type: "empty", icon: "drink", t: E2("Este evento no tiene mesas vendidas", "This event has no tables sold"), s: E2("Cuando alguien compre una mesa, aparece aquí con su llegada y lo que se le entrega.", "When someone buys a table, it shows here with its arrival and what it gets.") }];
  const r = resumenMesas(c, M), fil = (ui.pMf as string | undefined) ?? "todas", est = M.map(estadoMesa), N = (k: string) => est.filter((z) => z === k).length;
  const lista = M.filter((_, i) => fil === "todas" || (fil === "sin" && est[i] === "sin") || (fil === "falta" && est[i] === "falta") || (fil === "completa" && est[i] === "completa"));
  const personas = M.reduce((a, x) => a + x.entraron, 0), cupo = M.reduce((a, x) => a + x.de, 0);
  const out: Bloque[] = [
    { type: "kpis", cols: c.desk ? "repeat(4,minmax(0,1fr))" : "repeat(2,minmax(0,1fr))", items: [
      { k: E2("LLEGARON", "ARRIVED"), v: String(r.llegaron), s: E2(`de ${M.length} mesas`, `of ${M.length} tables`), bg: "var(--tl-ink)", fg: "var(--tl-white)" }, { k: E2("PERSONAS", "PEOPLE"), v: String(personas), s: E2(`de ${cupo} entraron`, `of ${cupo} came in`) },
      ...r.por.slice(0, 2).map((z) => ({ k: z.n.toUpperCase(), v: String(z.dados), s: E2(`de ${z.de} entregadas`, `of ${z.de} handed out`) }))] },
    { type: "chips", items: ([["todas", E2(`Todas · ${M.length}`, `All · ${M.length}`)], ["sin", E2(`Sin llegar · ${N("sin")}`, `Not here · ${N("sin")}`)], ["falta", E2(`Falta entregar · ${N("falta")}`, `Handouts left · ${N("falta")}`)], ["completa", E2(`Completas · ${N("completa")}`, `Done · ${N("completa")}`)]] as [string, string][])
      .map(([k, l]) => ({ l, v: fil === k ? "selected" : "filter", onClick: () => c.setUi({ pMf: k }) })) },
    { type: "rows", k: E2("MESAS DE ESTA NOCHE", "TONIGHT’S TABLES"), cols: dos(c), items: lista.map((x): Fila => {
      const s = estadoMesa(x), sel = ui.pMesa === x.id, falta = x.entregas.filter((y) => y.dados < y.de).length;
      return { key: x.id, icon: s === "completa" ? "check" : "drink", ibg: s === "completa" ? "rgba(0,229,196,.18)" : undefined, ifg: s === "completa" ? "var(--tl-open-text)" : undefined, t: x.nombre,
        s: [x.zona, x.numero != null ? E2(`Mesa ${x.numero}`, `Table ${x.numero}`) : E2("sin número", "no number"), E2(`entraron ${x.entraron} de ${x.de}`, `${x.entraron} of ${x.de} in`), x.llego ? E2(`llegó ${x.llego}`, `arrived ${x.llego}`) : null,
          ...x.entregas.map((y) => `${y.nombre} ${y.dados}/${y.de}`), falta && s === "falta" ? E2("falta entregar", "handouts left") : null].filter(Boolean).join(" · "),
        tag: s === "sin" ? E2("SIN LLEGAR", "NOT HERE") : s === "llegando" ? E2("LLEGANDO", "ARRIVING") : s === "falta" ? E2("FALTA ENTREGAR", "HANDOUTS LEFT") : E2("COMPLETA", "DONE"),
        tone: s === "sin" ? "neutral" : s === "llegando" ? "action" : s === "falta" ? "pro" : "signal", compact: true, chev: false, bd: sel ? "1.5px solid var(--tl-ink)" : undefined, onClick: () => c.setUi({ pMesa: sel ? undefined : x.id }) };
    }) },
  ];
  const sel = M.find((x) => x.id === ui.pMesa);
  if (sel) {
    out.push({ type: "group", k: `${sel.nombre} · ${sel.zona}${sel.numero != null ? ` · ${E2("MESA", "TABLE")} ${sel.numero}` : ""}`.toUpperCase() });
    out.push({ type: "rows", items: [{ key: "ll", icon: "check", ibg: sel.llego ? "rgba(0,229,196,.18)" : undefined, ifg: sel.llego ? "var(--tl-open-text)" : undefined, t: E2("Llegó la mesa", "The table arrived"),
      s: sel.llego ? E2(`${sel.llego} · marcada`, `${sel.llego} · marked`) : E2("Márcala cuando se siente", "Mark it when they sit down"), compact: true, tgOn: !!sel.llego,
      onTg: () => void c.run(() => evtMesaLlegada(c.d.id, P.fecha!, sel.id, !sel.llego, E2("Desde el panel", "From the dashboard")), sel.llego ? E2("Llegada deshecha.", "Arrival undone.") : E2("Llegó la mesa.", "The table arrived.")) }] });
    if (sel.entregas.length) out.push({ type: "pieza", el: <Entregas k={E2("LO QUE SE LE ENTREGA", "WHAT TO HAND OUT")} menos={E2("Uno menos", "One fewer")} mas={E2("Uno más", "One more")}
      items={sel.entregas.map((y) => ({ icon: "ticket", t: y.nombre, s: y.dados >= y.de ? E2("Todo entregado", "All handed out") : E2(`Faltan ${y.de - y.dados}`, `${y.de - y.dados} left`), n: y.dados, de: y.de }))}
      onMenos={(i: number) => void c.run(() => evtMesaEntregar(c.d.id, P.fecha!, sel.id, sel.entregas[i]!.tipo, -1, uuid()))} onMas={(i: number) => void c.run(() => evtMesaEntregar(c.d.id, P.fecha!, sel.id, sel.entregas[i]!.tipo, 1, uuid()))} /> });
    else out.push({ type: "note", tone: "info", icon: "ticket", t: E2("A esta mesa no le toca nada. Configura lo que se entrega en «Porteros y reglas».", "This table gets nothing. Set what is handed out in “Staff and rules”.") });
  }
  out.push({ type: "note", tone: "info", icon: "users", t: E2("Tú y tu equipo también pueden marcar aquí. Lo que marca un portero aparece al momento.", "You and your team can mark here too. What door staff mark shows up right away.") });
  return out;
}

/* ── CIERRE: el reporte de la noche y las dos descargas ── */
export function cierreBloques(c: Ctx, e: EvtPanel, P: PuertaPanelX): Bloque[] {
  const { E2, es } = c, K = P.flujo?.cierre, m = P.flujo?.monitor;
  if (!K || !m) return [{ type: "empty", icon: "clock", t: E2("Sin fecha", "No date"), s: "" }];
  const esp = K.c.boletos + K.c.cortesias + K.c.rsvp, pct = esp ? Math.round((K.c.llegaron * 100) / esp) : 0, cerrada = K.c.abiertas === 0 && !!K.cerro;
  const M = P.flujo?.mesas ?? [], rm = M.length ? resumenMesas(c, M) : null;
  const out: Bloque[] = [
    cerrada ? { type: "note", tone: "ok", icon: "check", t: E2(`La última puerta cerró a las ${K.cerro}.`, `The last door closed at ${K.cerro}.`) }
      : { type: "note", tone: "info", icon: "clock", t: K.c.abiertas ? E2(`Quedan ${K.c.abiertas} ${K.c.abiertas === 1 ? "puerta abierta" : "puertas abiertas"}: las cifras siguen moviéndose.`, `${K.c.abiertas} ${K.c.abiertas === 1 ? "door is" : "doors are"} still open: the figures are still moving.`) : E2("Todavía no se abrió ninguna puerta.", "No door has been opened yet.") },
    { type: "kpis", cols: c.desk ? "repeat(4,minmax(0,1fr))" : "repeat(2,minmax(0,1fr))", items: [
      { k: E2("ENTRARON", "CAME IN"), v: String(K.c.entraron), s: E2(`de ${esp} · ${pct} %`, `of ${esp} · ${pct}%`), bg: "var(--tl-ink)", fg: "var(--tl-white)" },
      { k: E2("NO VINIERON", "NO-SHOWS"), v: String(K.c.noVinieron), s: E2("con boleto, cortesía o RSVP", "with a ticket, comp or RSVP") },
      { k: E2("PICO ADENTRO", "PEAK INSIDE"), v: K.pico ? String(K.pico.n) : "—", s: K.pico ? E2(`al cerrar las ${sinCeros(K.pico.hora)}${m.aforo ? ` · ${Math.round((K.pico.n * 100) / m.aforo)} % del aforo` : ""}`, `by ${sinCeros(K.pico.hora)}${m.aforo ? ` · ${Math.round((K.pico.n * 100) / m.aforo)}% of capacity` : ""}`) : undefined },
      { k: E2("RECHAZADOS", "REJECTED"), v: String(K.c.rechazados), s: K.c.repetidos ? E2(`${K.c.repetidos} ya habían entrado`, `${K.c.repetidos} were already in`) : undefined }] },
    ...graficoHoras(c, m, E2("ENTRADAS POR HORA", "ENTRIES BY HOUR")),
  ];
  if (P.equipo.length) out.push({ type: "rows", k: E2("POR PUERTA Y PORTERO", "BY DOOR AND STAFF"), cols: c.desk ? "repeat(3,minmax(0,1fr))" : undefined, items: P.equipo.map((x): Fila => ({ key: x.sesion, icon: "key", t: `${puertaNombre(x.puerta, es)} · ${x.nombre}`,
    s: [`${x.desde}${x.ultimo ? ` ${E2("a", "to")} ${x.ultimo}` : ""}`, x.rechazos ? E2(`${x.rechazos} rechazos`, `${x.rechazos} rejections`) : null, x.sinConexion ? E2(`${x.sinConexion} sin conexión`, `${x.sinConexion} offline`) : null, x.repetidos ? E2(`${x.repetidos} repetidos`, `${x.repetidos} repeated`) : null].filter(Boolean).join(" · "),
    r: String(x.entradas), compact: true, chev: false })) });
  const R: [string, string, string, string][] = [];
  if (K.porTipo.length) R.push([E2("Por tipo", "By type"), K.porTipo.map((z) => `${z.comp ? E2("Cortesía", "Comp") : bi(z.tipo, es)} ${z.entraron} ${E2("de", "of")} ${z.de}`).join(" · "), String(K.c.entraron), "ticket"]);
  R.push([E2("Entradas a mano", "Entries by hand"), E2("Sin escanear el QR, con su motivo", "Without scanning the QR, with a reason"), String(K.manual), "edit"]);
  R.push([E2("Salieron", "Left"), P.reglas.reentrada ? E2("Reentrada encendida", "Re-entry on") : E2("Sin reentrada", "No re-entry"), String(K.salieron), "right"]);
  if (rm) R.push([E2("Mesas", "Tables"), [rm.t, ...rm.por.map((z) => `${z.n} ${z.dados} ${E2("de", "of")} ${z.de}`)].join(" · "), String(M.length), "drink"]);
  R.push([E2("Incidencias", "Incidents"), E2(`${K.incidencias.abiertas} abiertas · ${K.incidencias.escaladas} escaladas a To’Latino`, `${K.incidencias.abiertas} open · ${K.incidencias.escaladas} escalated to To’Latino`), String(K.incidencias.total), "warning"]);
  R.push([E2("Sin conexión", "Offline"), E2("Escaneos hechos sin señal y subidos después", "Scans made without a signal and uploaded later"), String(K.sinConexion), "wifi"]);
  out.push({ type: "rows", k: E2("RESUMEN", "SUMMARY"), cols: dos(c), items: R.map(([t, s, r, icon]): Fila => ({ key: t, icon, t, s, r, compact: true, chev: false })) });
  out.push({ type: "rows", k: E2("EXPORTAR · CSV", "EXPORT · CSV"), cols: dos(c), items: [
    { key: "l", icon: "folder", t: E2("Lista de asistencia", "Attendance list"), s: E2("Quién vino y quién no: nombre, tipo de boleto, entró, hora y puerta.", "Who came and who did not: name, ticket type, admitted, time and door."), compact: true, chev: false, acts: [{ l: E2("Descargar CSV", "Download CSV"), v: "action", icon: "folder", onClick: () => exportar(c, e, P, "asistencia") }] },
    { key: "c", icon: "folder", t: E2("Cierre de la noche", "Night close-out"), s: E2("Las cifras del cierre por puerta, por hora, con lo entregado y las incidencias.", "The close-out figures by door and by hour, with what was handed out and the incidents."), compact: true, chev: false, acts: [{ l: E2("Descargar CSV", "Download CSV"), v: "action", icon: "folder", onClick: () => exportar(c, e, P, "cierre") }] }] });
  out.push({ type: "note", tone: "info", icon: "lock", t: E2("Abre en Excel o Sheets. Sin teléfonos ni correos. Cada descarga queda anotada: quién y cuándo.", "Opens in Excel or Sheets. No phones or emails. Every download is logged: who and when.") });
  return out;
}
export const accionHistorial = (c: Ctx, e: EvtPanel, P: PuertaPanelX) => ({ l: c.E2("Exportar CSV", "Export CSV"), icon: "folder", onClick: () => exportar(c, e, P, "historial") });
export const accionCierre = (c: Ctx, e: EvtPanel, P: PuertaPanelX) => ({ l: c.E2("Exportar CSV", "Export CSV"), icon: "folder", onClick: () => exportar(c, e, P, "cierre") });
