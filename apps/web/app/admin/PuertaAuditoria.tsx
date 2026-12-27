"use client";
/* 9a-adm · Super Admin › Eventos y boletos › Modo puerta › Auditoría de la puerta de una fecha (maqueta /diseno-puerta: 44 adm-auditoria). Solo lectura: las cifras, las sesiones
   de portero (cada una es un teléfono), cada escaneo con su puerta, portero y cómo entró (pasa por el historial de lib/puerta-flujo.ts, por cursor), lo que hizo el negocio
   en la puerta y las exportaciones CSV: piden el permiso evt:exportar y un motivo, no llevan teléfonos ni correos y quedan en door_exports y en la auditoría del equipo. */
import * as UI from "@tolatino/ui";
import { PanelBloques, type PanelBloqueT as Bloque, type PanelFila as Fila } from "@tolatino/ui";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState, type ComponentType } from "react";
import { diaCorto } from "@/lib/evt-comun";
import type { AccionNegocio, puertaAdmin } from "@/lib/puerta-admin";
import { puertaNombre, RESULTADO, type Bi } from "@/lib/puerta-comun";
import type { ConteoHist, FilaHistorial, TipoExport } from "@/lib/puerta-flujo";
import { ConfirmarMotivo, Toast, useAncho, useToast, type Confirmar } from "./Colas";
import { puertaExportar } from "./acciones-puerta-adm";
import { useE2 } from "./idioma-admin";
import { pestanasPuerta } from "./puerta-pestanas";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const A = UI as unknown as Record<"KpiRow" | "DenseTable" | "AuditLog" | "Pager", ComponentType<any>>;
type D = NonNullable<Awaited<ReturnType<typeof puertaAdmin>>>;
const tono = (t: "ok" | "warn" | "bad") => (t === "ok" ? "signal" : t === "warn" ? "action" : "danger");
const txt = (b: Bi | null | undefined, en: boolean) => (b ? (en ? b.en || b.es : b.es) : "");

/* Las exportaciones de la auditoría: cuál, qué lleva (sin teléfonos ni correos). */
const EXPORTS: TipoExport[] = ["asistencia", "cierre", "auditoria_escaneos", "auditoria_sesiones", "auditoria_negocio"];

export function PuertaAuditoria({ d, hist, siguiente, conteo, res, puerta, acciones, puede }: {
  d: D; hist: FilaHistorial[]; siguiente: string | null; conteo: ConteoHist; res: string | null; puerta: string | null; acciones: AccionNegocio[]; puede: { exportar: boolean };
}) {
  const { E2 } = useE2(), en = E2("", "x") === "x", router = useRouter(), path = usePathname(), sp = useSearchParams(), w = useAncho(), desk = w >= 1024;
  const [toast, setToast] = useToast(), [conf, setConf] = useState<Confirmar | null>(null), [aviso, setAviso] = useState<string | null>(null);
  const ir = (p: Record<string, string | null>) => { const u = new URLSearchParams(sp.toString()); for (const [k, v] of Object.entries(p)) { if (v) u.set(k, v); else u.delete(k); } if (!("antes" in p)) u.delete("antes"); router.push(`${path}?${u}`); };

  const NOMBRE_EXP: Record<TipoExport, { t: string; s: string }> = {
    asistencia: { t: E2("Lista de asistencia", "Attendance list"), s: E2("Quién vino y quién no, con hora y puerta. Nombre corto y últimos 4 del código.", "Who came and who did not, with time and door. Short name and last 4 of the code.") },
    cierre: { t: E2("Cierre de la noche", "Night close-out"), s: E2("Cifras por puerta y por hora, entregas e incidencias.", "Figures by door and by hour, handouts and incidents.") },
    historial: { t: E2("Historial", "History"), s: "" },
    auditoria_escaneos: { t: E2("Todos los escaneos", "Every scan"), s: E2("Resultado, puerta, portero, en línea o no, hora del teléfono y del servidor, y resolución.", "Result, door, staff, online or not, phone and server time, and resolution.") },
    auditoria_sesiones: { t: E2("Sesiones de portero", "Door sessions"), s: E2("Cada teléfono: quién, en qué puerta, cuándo, cómo se cerró y el reloj.", "Each phone: who, which door, when, how it closed and the clock.") },
    auditoria_negocio: { t: E2("Lo que hizo el negocio", "What the business did"), s: E2("Cambios de aforo y reglas, porteros y revocaciones, con quién y por qué.", "Capacity and rule changes, door staff and revocations, with who and why.") },
  };
  const descargar = (csv: string, nombre: string) => { const u = URL.createObjectURL(new Blob(["﻿" + csv.replace(/^﻿/, "")], { type: "text/csv;charset=utf-8" })); const a = document.createElement("a"); a.href = u; a.download = nombre; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000); };
  const exportar = (tipo: TipoExport) => setConf({
    titulo: E2(`Exportar · ${NOMBRE_EXP[tipo].t}`, `Export · ${NOMBRE_EXP[tipo].t}`), cta: E2("Descargar CSV", "Download CSV"),
    sub: E2("El motivo queda en la auditoría del equipo con tu nombre. El archivo no lleva teléfonos ni correos.", "The reason stays in the team audit log under your name. The file has no phones or emails."),
    plantillas: [E2("Disputa de «me cobraron y no entré»", "Dispute: “I was charged and did not get in”"), E2("Contracargo del banco", "Bank chargeback"), E2("Pedido del organizador", "Request from the organizer")],
    nota: "interna",
    hacer: async (m) => { const r = await puertaExportar(d.fecha, tipo, m); if (!r.ok) return { ok: false, mensaje: r.mensaje }; descargar(r.csv, r.nombre); setAviso(r.aviso); return { ok: true, mensaje: r.aviso ?? E2(`Descargado: ${r.filas} filas. Quedó en la auditoría.`, `Downloaded: ${r.filas} rows. It stays in the audit log.`) }; } });

  const rcab = d.r;
  const rechPorPuerta = d.puertas.length ? d.puertas.map((p) => p.rechazados).join(" · ") : "—";
  const K = d.cifras;
  const head: Bloque[] = [
    { type: "head", onBack: () => router.push(`/admin/eventos/puerta?fecha=${d.fecha}`), eye: `${d.negocio.toUpperCase()} · ${d.ciudad.toUpperCase()} · ${diaCorto(d.dia, !en).toUpperCase()} · ${d.h0}`, t: txt(d.titulo, en),
      s: E2("Auditoría de la puerta · solo lectura. Para un «me cobraron y no entré» o un contracargo.", "Door audit · read only. For an “I was charged and did not get in” or a chargeback."),
      ...(puede.exportar ? { act: { l: E2("Exportar CSV", "Export CSV"), icon: "folder", onClick: () => document.getElementById("exportar-puerta")?.scrollIntoView({ behavior: "smooth" }) } } : {}), h1: desk ? 26 : 22 },
    pestanasPuerta(E2, "puerta", (h) => router.push(h))];
  const kpis = <A.KpiRow columns={desk ? "repeat(6,minmax(0,1fr))" : "repeat(2,minmax(0,1fr))"} items={[
    { label: E2("ENTRARON", "CAME IN"), value: String(rcab.entraron), sub: rcab.esperados ? E2(`de ${rcab.esperados} · ${Math.round((rcab.entraron / rcab.esperados) * 100)} %`, `of ${rcab.esperados} · ${Math.round((rcab.entraron / rcab.esperados) * 100)}%`) : E2("sin lista", "no list"), dark: true },
    { label: E2("RECHAZADOS", "REJECTED"), value: String(rcab.rechazados), sub: E2(`por puerta: ${rechPorPuerta}`, `by door: ${rechPorPuerta}`) },
    { label: E2("REPETIDOS", "REPEATED"), value: String(rcab.repetidos), sub: K.dupOff ? E2(`${K.dupOff} sin conexión`, `${K.dupOff} offline`) : E2("ya habían entrado", "had already come in"), subColor: rcab.repetidos ? "var(--tl-danger)" : undefined },
    { label: E2("SIN CONEXIÓN", "OFFLINE"), value: String(K.offline), sub: K.offline ? E2("todos subidos", "all uploaded") : E2("ninguno", "none") },
    { label: E2("A MANO", "BY HAND"), value: String(K.manual), sub: E2("con motivo", "with a reason") },
    { label: E2("INCIDENCIAS", "INCIDENTS"), value: String(d.incidencias.length), sub: E2(`${d.incidencias.filter((x) => x.escalada).length} escaladas`, `${d.incidencias.filter((x) => x.escalada).length} escalated`) }]} />;

  const sesiones: Bloque = { type: "rows", k: E2("SESIONES DE PORTERO · CADA UNA ES UN TELÉFONO", "DOOR SESSIONS · EACH ONE IS A PHONE"), cols: desk ? "repeat(3,minmax(0,1fr))" : undefined,
    items: d.equipo.length ? d.equipo.map((x): Fila => ({ key: x.sesion, icon: "users", t: `${x.nombre}${x.miembro ? E2(" · equipo del negocio", " · business team") : ""}`,
      s: E2(`Puerta ${puertaNombre(x.puerta, true)} · desde ${x.desde}${x.ultimo ? ` · último ${x.ultimo}` : ""} · ${x.rechazos} rechazos${x.sinConexion ? ` · ${x.sinConexion} sin conexión${x.subio ? ` (subió ${x.subio})` : ""}` : ""}${x.repetidos ? ` · ${x.repetidos} repetidos` : ""}${x.desfase != null ? ` · reloj ${x.desfase > 0 ? "atrasado" : "adelantado"} ${Math.abs(Math.round(x.desfase / 60000)) || 1} min` : " · reloj al día"}`,
        `${puertaNombre(x.puerta, false)} door · since ${x.desde}${x.ultimo ? ` · last ${x.ultimo}` : ""} · ${x.rechazos} rejections${x.sinConexion ? ` · ${x.sinConexion} offline${x.subio ? ` (uploaded ${x.subio})` : ""}` : ""}${x.repetidos ? ` · ${x.repetidos} repeated` : ""}${x.desfase != null ? ` · clock ${x.desfase > 0 ? "behind" : "ahead"} ${Math.abs(Math.round(x.desfase / 60000)) || 1} min` : " · clock in sync"}`),
      r: String(x.entradas), tag: x.sinCuenta ? E2("CUENTA SIN ACCESO", "ACCOUNT BLOCKED") : x.activa ? E2("ABIERTA", "OPEN") : x.cerradaPor === "revoked" ? E2("REVOCADA", "REVOKED") : E2("CERRADA", "CLOSED"), tone: x.sinCuenta ? "danger" : x.activa ? "signal" : x.cerradaPor === "revoked" ? "danger" : "neutral", compact: true, chev: false }))
      : [{ key: "nada", icon: "key", t: E2("Ninguna puerta se abrió en esta fecha", "No door was opened on this date"), compact: true, chev: false }] };
  const filtros: Bloque[] = [
    { type: "group", k: E2(`ESCANEOS · ${conteo.todos}`, `SCANS · ${conteo.todos}`) },
    { type: "chips", items: ([[null, E2(`Todos · ${conteo.todos}`, `All · ${conteo.todos}`)], ["no_entraron", E2(`Rechazados y repetidos · ${conteo.no_entraron}`, `Rejected and repeated · ${conteo.no_entraron}`)], ["manual", E2(`A mano · ${conteo.manual}`, `By hand · ${conteo.manual}`)],
      ["offline", E2(`Sin conexión · ${conteo.offline}`, `Offline · ${conteo.offline}`)], ["salidas", E2(`Salidas · ${conteo.salidas}`, `Exits · ${conteo.salidas}`)]] as [string | null, string][]).map(([k, l]) => ({ l, v: res === k ? "selected" : "filter", onClick: () => ir({ res: k }) })) },
    ...(d.puertas.length > 1 ? [{ type: "chips", k: E2("PUERTA", "DOOR"), items: [[null, E2("Todas", "All")] as [string | null, string], ...d.puertas.map((p) => [p.puerta, puertaNombre(p.puerta, !en)] as [string | null, string])].map(([k, l]) => ({ l, v: puerta === k ? "selected" : "filter", onClick: () => ir({ puerta: k }) })) } as Bloque] : [])];

  /* «CÓMO Y POR QUÉ» (pantalla 44): a mano con su motivo; sin conexión con cuándo subió y cómo quedó; en línea con el grupo y, si ya había entrado, la 1.ª entrada. */
  const primera = (x: FilaHistorial) => (x.primeroPuerta ? `${puertaNombre(x.primeroPuerta, !en)} ${x.primeroHora ?? ""}`.trim() : null);
  const como = (x: FilaHistorial) => {
    if (x.como === "manual") return x.motivo ? E2(`Motivo: ${x.motivo}`, `Reason: ${x.motivo}`) : E2("A mano", "By hand");
    const p = primera(x), grupo = x.k > 1 ? E2(" · grupo", " · group") : "", sale = x.dir === "out" ? E2(" · salida", " · exit") : "";
    if (x.como === "offline") return E2(`QR · sin conexión · subió ${x.llego ?? ""}`, `QR · offline · uploaded ${x.llego ?? ""}`) + sale + grupo
      + (x.resolucion === "accepted" ? E2(" · aceptado", " · accepted") : x.resolucion === "duplicate" ? (p ? E2(` · ya había entrado por ${p}`, ` · already in through ${p}`) : E2(" · ya había entrado", " · already in")) : E2(" · rechazado", " · rejected"));
    return E2("QR · en línea", "QR · online") + sale + grupo + (x.res === "already_used" && p ? E2(` · 1.ª entrada: ${p}`, ` · 1st entry: ${p}`) : "");
  };
  const rotulo = (x: FilaHistorial) => (x.resolucion === "duplicate" ? E2("REPETIDO", "REPEATED") : x.como === "manual" && x.resolucion === "accepted" ? E2("A MANO", "BY HAND") : x.dir === "out" && x.resolucion === "accepted" ? E2("SALIÓ", "OUT") : txt(RESULTADO[x.res].t, en));
  const tn = (x: FilaHistorial) => (x.resolucion === "duplicate" ? "danger" : x.como === "manual" && x.resolucion === "accepted" ? "action" : x.dir === "out" && x.resolucion === "accepted" ? "neutral" : tono(RESULTADO[x.res].tono));
  const pager = { label: E2(`${hist.length} en esta página`, `${hist.length} on this page`), hasPrev: !!sp.get("antes"), hasNext: !!siguiente, onPrev: () => router.back(), onNext: () => siguiente && ir({ antes: siguiente }) };
  const tabla = !hist.length ? <PanelBloques bloques={[{ type: "empty", icon: "ticket", t: E2("Sin escaneos con este filtro", "No scans with this filter"), s: E2("Aquí sale cada escaneo con su resultado, puerta, portero y hora.", "Every scan shows up here with its result, door, staff and time.") }]} />
    : desk
      ? <A.DenseTable columns="118px minmax(0,1.2fr) minmax(0,1.4fr) 130px 100px minmax(0,1fr) minmax(0,2fr)"
          head={[E2("HORA DEL SERVIDOR", "SERVER TIME"), E2("PERSONA", "PERSON"), E2("BOLETO", "TICKET"), E2("RESULTADO", "RESULT"), E2("PUERTA", "DOOR"), E2("PORTERO", "DOOR STAFF"), E2("CÓMO Y POR QUÉ", "HOW AND WHY")].map((label) => ({ label }))}
          rows={hist.map((x) => ({ key: x.id, cells: [{ text: x.seg }, { text: x.nombre, bold: true }, { text: `${x.tipo}${x.c4 ? ` · ···${x.c4}` : ""}` }, { tag: rotulo(x), tone: tn(x) }, { text: puertaNombre(x.puerta, !en) }, { text: x.portero }, { text: como(x) }] }))}
          page={pager} />
      : <PanelBloques bloques={[{ type: "rows", items: hist.map((x): Fila => ({ key: x.id, icon: tn(x) === "danger" ? "warning" : "check", ibg: tn(x) === "danger" ? "rgba(192,57,43,.1)" : tn(x) === "signal" ? "rgba(0,229,196,.18)" : undefined, ifg: tn(x) === "danger" ? "var(--tl-danger)" : tn(x) === "signal" ? "var(--tl-open-text)" : undefined,
          t: x.nombre, s: `${x.tipo}${x.c4 ? ` · ···${x.c4}` : ""} · ${E2("Puerta", "Door")} ${puertaNombre(x.puerta, !en)} · ${x.portero} · ${como(x)}`, m: x.seg, tag: rotulo(x), tone: tn(x), compact: true, chev: false })) }]} />;

  const ACC: Record<string, [string, string]> = {
    "puerta.aforo": ["Cambió el aforo", "Changed the capacity"], "puerta.reglas": ["Cambió las reglas de la puerta", "Changed the door rules"], "puerta.invitar": ["Invitó a un portero", "Invited door staff"],
    "puerta.revocar_telefono": ["Revocó el teléfono de un portero", "Revoked a door staff phone"], "puerta.reenviar": ["Mandó otra vez el código a un portero", "Sent the code again to door staff"], "puerta.entregas": ["Configuró las entregas de mesa", "Set up the table handouts"],
    "puerta.cerrar": ["Se cerró la puerta de un portero: cambió el dueño", "A door staffer was closed out: new owner"], "puerta.devolver": ["Le devolvió la puerta a un portero", "Gave a door staffer the door back"],
    "puerta.quitar": ["Quitó a un portero", "Removed door staff"], "puerta.aceptar": ["Aceptó la invitación de portero", "Accepted the door staff invitation"],
    "incidencia.escalada": ["Escaló una incidencia a To’Latino", "Escalated an incident to To’Latino"], "incidencia.respuesta_negocio": ["Respondió a To’Latino sobre una incidencia", "Replied to To’Latino about an incident"], "incidencia.cerrada": ["Cerró una incidencia", "Closed an incident"] };
  const SEC: Record<string, [string, string]> = { event: ["reglas del evento", "event rules"], business: ["porteros del negocio", "business door staff"] };
  const log = acciones.length
    ? <div className="rounded-card border border-line bg-white"><A.AuditLog rows={acciones.map((x) => ({ key: x.key, who: x.quien, initials: x.quien.slice(0, 1).toUpperCase(), action: E2(...(ACC[x.accion] ?? [x.accion, x.accion])), why: x.motivo ?? undefined, before: x.antes ?? undefined, after: x.despues ?? undefined,
        when: `${diaCorto(x.dia, !en)} · ${x.hora}`, section: x.seccion ? (SEC[x.seccion] ? E2(...SEC[x.seccion]!) : x.seccion) : undefined }))} /></div>
    : <PanelBloques bloques={[{ type: "empty", icon: "clock", t: E2("El negocio no cambió nada en la puerta", "The business changed nothing at the door"), s: E2("Aquí salen los cambios de aforo y reglas, los porteros invitados o revocados y lo que escaló.", "Capacity and rule changes, invited or revoked door staff and what it escalated show up here.") }]} />;

  const exportes: Bloque[] = puede.exportar
    ? [{ type: "rows", k: E2("EXPORTAR · CSV", "EXPORT · CSV"), cols: desk ? "repeat(3,minmax(0,1fr))" : undefined, items: EXPORTS.map((k): Fila => ({ key: k, icon: "folder", t: NOMBRE_EXP[k].t, s: NOMBRE_EXP[k].s, compact: true, chev: false, acts: [{ l: E2("Descargar CSV", "Download CSV"), v: "action", icon: "folder", onClick: () => exportar(k) }] })) },
       ...(aviso ? [{ type: "note", tone: "warn", icon: "warning", t: aviso } as Bloque] : []),
       { type: "note", tone: "info", icon: "lock", t: E2("Cada exportación pide motivo y queda en la auditoría del equipo. Sin teléfonos ni correos; los nombres, solo con el permiso «evt:exportar».", "Every export asks for a reason and stays in the team audit. No phones or emails; names only with the “evt:exportar” permission.") }]
    : [{ type: "note", tone: "warn", icon: "lock", t: E2("Tu rol no puede exportar. Pide el permiso «evt:exportar» a un Admin.", "Your role cannot export. Ask an Admin for the “evt:exportar” permission.") }];

  if (conf) return (<div style={{ display: "flex", flexDirection: "column", gap: 12, maxWidth: 560 }}><ConfirmarMotivo desk={desk} c={conf} onBack={() => setConf(null)} onDone={(r) => { setConf(null); setToast(r.mensaje ?? ""); }} /><Toast t={toast} desk={desk} /></div>);
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14, minWidth: 0 }}>
      <PanelBloques bloques={head} h1={desk ? 26 : 22} />
      {kpis}
      <PanelBloques bloques={[sesiones, ...filtros]} />
      {tabla}
      {!desk && (hist.length && (pager.hasPrev || pager.hasNext)) ? <A.Pager {...pager} /> : null}
      <PanelBloques bloques={[{ type: "group", k: E2("LO QUE HIZO EL NEGOCIO EN LA PUERTA", "WHAT THE BUSINESS DID AT THE DOOR") }]} />
      {log}
      <div id="exportar-puerta"><PanelBloques bloques={exportes} /></div>
      <Toast t={toast} desk={desk} />
    </div>
  );
}
