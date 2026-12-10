"use client";
/* Puerta · flujo completo · EL SUPER ADMIN (Eventos y boletos), compuesto con DATOS DE EJEMPLO (solo /diseno-puerta; nada llama al servidor).
   (b) La cola de incidencias de puerta escaladas, entre ciudades, con estados: QueueCard + detalle al lado (como ADM-COLAS). (c) La auditoría de un evento con
   su exportación: KpiRow, DenseTable de los escaneos, AuditLog de lo que hizo el negocio. Sin teléfonos, sin montos (D1: en la puerta no se vende). */
import * as UI from "@tolatino/ui";
import { PanelBloques, type PanelBloqueT as Bloque, type PanelFila as Fila } from "@tolatino/ui";
import type { ComponentType, ReactNode } from "react";
import type { Ctx, Pantalla } from "./tipos";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const A = UI as unknown as Record<"QueueCard" | "KpiRow" | "DenseTable" | "AuditLog" | "AdminNote", ComponentType<any>>;
const nada = () => undefined;
const col: React.CSSProperties = { display: "flex", flexDirection: "column", gap: 14, minWidth: 0 };
const pest = (c: Ctx, on: "inc" | "puerta"): Bloque => ({ type: "tabs", items: ([["ev", c.E2("Eventos", "Events")], ["bol", c.E2("Buscar boleto", "Find a ticket")], ["puerta", c.E2("Modo puerta", "Door mode")], ["inc", c.E2("Incidencias de puerta", "Door incidents")], ["org", c.E2("Organizadores", "Organizers")]] as [string, string][]).map(([k, l]) => ({ l, n: k === "inc" ? "5" : undefined, on: k === on, onClick: nada })) });

type Caso = { id: string; icon: string; state: "ok" | "soon" | "late" | "done"; t: string; sub: string; meta: string; alta?: boolean; who: string; sla: string; a?: string };
const casos = (c: Ctx): Caso[] => [
  { id: "PI-2041", icon: "emergency", state: "soon", t: c.E2("Seguridad · pelea en la fila, llamaron al 911", "Security · fight in the line, 911 was called"), sub: c.E2("La Terraza Club · Hazleton · Noche de Bachata · sáb 12 dic", "La Terraza Club · Hazleton · Bachata Night · Sat Dec 12"), meta: c.E2("SEGURIDAD", "SECURITY"), alta: true, who: c.E2("Escaló el negocio · Carmen Ureña", "Escalated by the business · Carmen Ureña"), sla: c.E2("VENCE EN 2 H", "DUE IN 2 H"), a: "Ana R." },
  { id: "PI-2039", icon: "ticket", state: "late", t: c.E2("Boleto duplicado · 6 intentos con el mismo QR en 2 puertas", "Duplicate ticket · 6 tries with the same QR at 2 doors"), sub: c.E2("Club Ritmo · Allentown · Reggaetón Old School · sáb 12 dic", "Club Ritmo · Allentown · Old School Reggaeton · Sat Dec 12"), meta: c.E2("POSIBLE REVENTA", "POSSIBLE RESALE"), alta: true, who: c.E2("Lo marcó el sistema", "Flagged by the system"), sla: c.E2("VENCIDO 1 H", "OVERDUE 1 H") },
  { id: "PI-2036", icon: "ban", state: "ok", t: c.E2("Entró sin conexión con un boleto devuelto", "Got in offline with a refunded ticket"), sub: c.E2("Salón Quisqueya · Reading · Fiesta de Fin de Año (preventa) · vie 11 dic", "Salón Quisqueya · Reading · New Year’s Party (presale) · Fri Dec 11"), meta: c.E2("SIN CONEXIÓN", "OFFLINE"), who: c.E2("Lo marcó el sistema", "Flagged by the system"), sla: c.E2("VENCE EN 14 H", "DUE IN 14 H"), a: "Luis P." },
  { id: "PI-2033", icon: "card", state: "ok", t: c.E2("Pide devolución · «pagué y no me dejaron entrar»", "Wants a refund · “I paid and was not let in”"), sub: c.E2("El Rincón Sabroso · Wilkes-Barre · Salsa en Vivo · vie 11 dic", "El Rincón Sabroso · Wilkes-Barre · Live Salsa · Fri Dec 11"), meta: c.E2("DEVOLUCIÓN", "REFUND"), who: c.E2("Escaló el negocio · José Peña", "Escalated by the business · José Peña"), sla: c.E2("VENCE EN 19 H", "DUE IN 19 H") },
  { id: "PI-2030", icon: "shield", state: "done", t: c.E2("Edad · menor con boleto de evento 21+", "Age · minor with a ticket for a 21+ event"), sub: c.E2("Mi Tierra Lounge · Scranton · Noche de Karaoke · jue 10 dic", "Mi Tierra Lounge · Scranton · Karaoke Night · Thu Dec 10"), meta: c.E2("EDAD", "AGE"), who: c.E2("Escaló el negocio · Rosa Almonte", "Escalated by the business · Rosa Almonte"), sla: c.E2("RESUELTA", "RESOLVED"), a: "Ana R." },
];
const tarjetas = (c: Ctx, activo?: string, ancho = false): ReactNode => casos(c).map((x) => (
  <A.QueueCard key={x.id} icon={x.icon} state={x.state} title={x.t} sub={`${x.id} · ${x.sub}`} meta={x.meta} priority={x.alta ? c.E2("ALTA", "HIGH") : undefined}
    who={x.who} sla={x.sla} assignee={x.a ? { name: x.a } : undefined} wide={ancho} columns={ancho ? "40px minmax(0,1.6fr) minmax(0,1fr) auto" : "40px minmax(0,1fr) auto"} active={x.id === activo} onClick={nada} />));

/* El detalle de una incidencia escalada: qué pasó, de dónde viene, su línea de tiempo, el estado y la decisión con motivo. */
const detalle = (c: Ctx, volver: boolean): Bloque[] => [
  { type: "head", onBack: volver ? nada : undefined, eye: c.E2("PI-2041 · SEGURIDAD · HAZLETON · PRIORIDAD ALTA", "PI-2041 · SECURITY · HAZLETON · HIGH PRIORITY"), t: c.E2("Pelea en la fila, llamaron al 911", "Fight in the line, 911 was called"), h1: 20 },
  { type: "chips", k: c.E2("ESTADO", "STATUS"), items: [[c.E2("Nueva", "New"), false], [c.E2("En revisión", "In review"), true], [c.E2("Esperando al negocio", "Waiting on the business"), false], [c.E2("Resuelta", "Resolved"), false]].map(([l, on]) => ({ l: l as string, v: on ? "selected" : "filter", onClick: nada })) },
  { type: "kv", cols: 2, items: [
    { k: c.E2("EVENTO", "EVENT"), v: c.E2("Noche de Bachata · Aniversario", "Bachata Night · Anniversary") }, { k: c.E2("NEGOCIO", "BUSINESS"), v: "La Terraza Club" },
    { k: c.E2("PUERTA Y PORTERO", "DOOR AND STAFF"), v: c.E2("Principal · Junior Almonte", "Main · Junior Almonte") }, { k: c.E2("CUÁNDO", "WHEN"), v: c.E2("sáb 12 dic · 10:58 PM", "Sat Dec 12 · 10:58 PM") },
    { k: c.E2("LA ESCALÓ", "ESCALATED BY"), v: c.E2("Carmen Ureña · dueña", "Carmen Ureña · owner") }, { k: c.E2("LA TIENE", "ASSIGNED TO"), v: c.E2("Ana R. · Confianza", "Ana R. · Trust") }] },
  { type: "timeline", k: c.E2("LO QUE PASÓ", "WHAT HAPPENED"), items: [
    { t: c.E2("10:58 PM · Junior Almonte la abrió en la puerta", "10:58 PM · Junior Almonte opened it at the door"), s: c.E2("«Pelea en la fila, llamaron al 911». La app le mostró «Llamar al 911» primero.", "“Fight in the line, 911 was called.” The app showed “Call 911” first.") },
    { t: c.E2("11:02 PM · Carmen Ureña la escaló a To’Latino", "11:02 PM · Carmen Ureña escalated it to To’Latino"), s: c.E2("«Una persona sacada del local dice que va a pedir contracargo de 4 boletos.»", "“A person removed from the venue says they will dispute 4 tickets.”") },
    { t: c.E2("11:20 PM · Ana R. la tomó", "11:20 PM · Ana R. took it"), s: c.E2("En revisión · plazo de 24 h", "In review · 24 h deadline"), now: true },
    { t: c.E2("Decisión con motivo", "Decision with a reason"), future: true }] },
  { type: "rows", k: c.E2("BOLETOS Y ESCANEOS RELACIONADOS", "RELATED TICKETS AND SCANS"), items: [
    { key: "b", icon: "ticket", t: c.E2("Orden B-48213 · 4 boletos General", "Order B-48213 · 4 General tickets"), s: c.E2("4 de 4 entraron por Principal 10:12 PM · 2 salieron 10:57 PM", "4 of 4 in through Main 10:12 PM · 2 left 10:57 PM"), tag: c.E2("USADOS", "USED"), tone: "neutral", compact: true, chev: true, onClick: nada },
    { key: "a", icon: "clock", t: c.E2("Auditoría del evento", "Event audit"), s: c.E2("447 escaneos · 3 sesiones de portero", "447 scans · 3 door sessions"), compact: true, chev: true, onClick: nada }] },
  { type: "field", k: c.E2("NOTA INTERNA · SOLO EL EQUIPO", "INTERNAL NOTE · TEAM ONLY"), val: c.E2("Los escaneos prueban que los 4 entraron. Guardar para la disputa si llega.", "The scans prove all 4 got in. Keep for the dispute if it comes."), area: true, rows: 2, max: 500, count: "74/500", onChange: nada },
  { type: "acts", items: [{ l: c.E2("Resolver con motivo", "Resolve with a reason"), v: "primary", icon: "check", onClick: nada }, { l: c.E2("Escribir al negocio", "Message the business"), v: "secondary", icon: "chat", onClick: nada }, { l: c.E2("Pasar a otra persona", "Hand to someone else"), v: "secondary", onClick: nada }] },
  { type: "note", tone: "ink", icon: "lock", t: c.E2("Cada cambio de estado pide motivo y queda en la auditoría. El negocio ve el estado; nunca la nota interna.", "Every status change asks for a reason and is audited. The business sees the status; never the internal note.") },
];
const cabInc = (c: Ctx): Bloque[] => [
  { type: "head", eye: c.E2("CONTENIDO Y OFERTA · EVENTOS Y BOLETOS", "CONTENT AND OFFER · EVENTS AND TICKETS"), t: c.E2("Incidencias de puerta", "Door incidents"), s: c.E2("Lo que un negocio escaló o el sistema marcó solo, en todas las ciudades. Plazo: 24 h; seguridad, 4 h.", "What a business escalated or the system flagged, across all cities. Deadline: 24 h; security, 4 h."), h1: c.desk ? 26 : 22 },
  pest(c, "inc")];
const filtrosInc = (c: Ctx): Bloque[] => [
  { type: "chips", items: [[c.E2("Abiertas · 5", "Open · 5"), true], [c.E2("Nuevas · 2", "New · 2"), false], [c.E2("En revisión · 2", "In review · 2"), false], [c.E2("Esperando al negocio · 1", "Waiting on the business · 1"), false], [c.E2("Resueltas · 18", "Resolved · 18"), false]].map(([l, on]) => ({ l: l as string, v: on ? "selected" : "filter", onClick: nada })) },
  { type: "chips", k: c.E2("TIPO", "KIND"), items: [[c.E2("Todas", "All"), true], [c.E2("Seguridad", "Security"), false], [c.E2("Duplicado o reventa", "Duplicate or resale"), false], [c.E2("Sin conexión", "Offline"), false], [c.E2("Devolución", "Refund"), false], [c.E2("Edad", "Age"), false]].map(([l, on]) => ({ l: l as string, v: on ? "selected" : "filter", onClick: nada })) }];
const kpisInc = (c: Ctx) => <A.KpiRow columns={c.desk ? undefined : "repeat(2,minmax(0,1fr))"} items={[
  { label: c.E2("ABIERTAS", "OPEN"), value: "5", sub: c.E2("en 4 ciudades", "in 4 cities"), dark: true }, { label: c.E2("VENCIDAS", "OVERDUE"), value: "1", sub: c.E2("Allentown · posible reventa", "Allentown · possible resale"), subColor: "var(--tl-danger)" },
  { label: c.E2("SIN TOMAR", "UNASSIGNED"), value: "2", sub: c.E2("la más vieja: 9 h", "oldest: 9 h") }, { label: c.E2("RESUELTAS · 7 DÍAS", "RESOLVED · 7 DAYS"), value: "18", sub: c.E2("mediana 6 h", "median 6 h") }]} />;

/* Los escaneos del evento para la auditoría. */
type Esc = [string, string, string, string, string, string, string, string];
const esc = (c: Ctx): Esc[] => [
  ["11:23:41 PM", "Pedro Núñez", c.E2("General · TL-KQF-5530", "General · TL-KQF-5530"), c.E2("YA ENTRÓ", "ALREADY IN"), "danger", c.E2("Principal", "Main"), "Junior Almonte", c.E2("QR · en línea · 1.ª entrada: VIP 10:17 PM", "QR · online · 1st entry: VIP 10:17 PM")],
  ["11:21:09 PM", "Kiara Batista", c.E2("Cortesía · 2 de 2", "Comp · 2 of 2"), c.E2("VÁLIDO", "VALID"), "signal", c.E2("Terraza", "Terrace"), "Daniela Reyes", c.E2("QR · sin conexión · subió 11:21 PM · aceptado", "QR · offline · uploaded 11:21 PM · accepted")],
  ["11:19:52 PM", "Luis Rosario", c.E2("General · TL-KQF-3306", "General · TL-KQF-3306"), c.E2("DEVUELTO", "REFUNDED"), "danger", c.E2("Principal", "Main"), "Junior Almonte", c.E2("QR · en línea · devuelto jue 10 dic", "QR · online · refunded Thu Dec 10")],
  ["11:16:30 PM", "Miguel Santos", c.E2("VIP · TL-KQF-8841", "VIP · TL-KQF-8841"), c.E2("A MANO", "BY HAND"), "action", c.E2("VIP", "VIP"), "Kelvin Báez", c.E2("Motivo: teléfono sin batería", "Reason: phone is dead")],
  ["10:48:12 PM", "Ana Cruz", c.E2("General · TL-KQF-7401", "General · TL-KQF-7401"), c.E2("REPETIDO", "REPEATED"), "danger", c.E2("Principal", "Main"), "Junior Almonte", c.E2("QR · sin conexión · ya había entrado por VIP 10:46 PM", "QR · offline · already in through VIP 10:46 PM")],
  ["10:12:03 PM", "Orden B-48213", c.E2("General · 4 de 4", "General · 4 of 4"), c.E2("VÁLIDO", "VALID"), "signal", c.E2("Principal", "Main"), "Junior Almonte", c.E2("QR · en línea · grupo", "QR · online · group")],
];

export const ADMIN: Pantalla[] = [
  { id: "adm-incidencias", donde: "admin", grupo: "Super Admin", es: "Super Admin · Cola de incidencias de puerta", en: "Super Admin · Door incident queue", que: "Entre ciudades, con plazo y estados; en escritorio, la lista y el detalle al lado.",
    v: (c) => <div style={col}>
      <PanelBloques bloques={cabInc(c)} h1={c.desk ? 26 : 22} />
      {kpisInc(c)}
      <PanelBloques bloques={filtrosInc(c)} />
      {c.desk
        ? <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) 440px", gap: 20, alignItems: "start" }}>
            <div style={{ ...col, gap: 8 }}>{tarjetas(c, "PI-2041")}</div>
            <div style={{ ...col, gap: 12, padding: 18, borderRadius: 20, background: "var(--tl-white)", border: "1px solid rgba(11,14,18,.08)" }}><PanelBloques bloques={detalle(c, false)} /></div>
          </div>
        : <div style={{ ...col, gap: 8 }}>{tarjetas(c)}</div>}
    </div> },
  { id: "adm-incidencia", donde: "admin", grupo: "Super Admin", es: "Super Admin · Una incidencia escalada", en: "Super Admin · One escalated incident", que: "De dónde viene, su línea de tiempo, los escaneos que la prueban, el estado y la decisión con motivo.",
    v: (c) => <div style={{ ...col, maxWidth: 760 }}><PanelBloques bloques={detalle(c, true)} /></div> },
  { id: "adm-auditoria", donde: "admin", grupo: "Super Admin", es: "Super Admin · Auditoría de un evento", en: "Super Admin · Event audit", que: "Solo lectura: cifras, sesiones de portero, cada escaneo y lo que hizo el negocio; exportar con motivo.",
    v: (c) => <div style={col}>
      <PanelBloques h1={c.desk ? 26 : 22} bloques={[
        { type: "head", onBack: nada, eye: c.E2("LA TERRAZA CLUB · HAZLETON · SÁB 12 DIC · 9:00 PM", "LA TERRAZA CLUB · HAZLETON · SAT DEC 12 · 9:00 PM"), t: c.E2("Noche de Bachata · Aniversario", "Bachata Night · Anniversary"),
          s: c.E2("Auditoría de la puerta · solo lectura. Para un «me cobraron y no entré» o un contracargo.", "Door audit · read only. For a “I was charged and did not get in” or a chargeback."), act: { l: c.E2("Exportar CSV", "Export CSV"), icon: "folder", onClick: nada }, h1: c.desk ? 26 : 22 },
        pest(c, "puerta")]} />
      <A.KpiRow columns={c.desk ? "repeat(6,minmax(0,1fr))" : "repeat(2,minmax(0,1fr))"} items={[
        { label: c.E2("ENTRARON", "CAME IN"), value: "431", sub: c.E2("de 438 · 98 %", "of 438 · 98%"), dark: true }, { label: c.E2("RECHAZADOS", "REJECTED"), value: "14", sub: c.E2("9 · 4 · 1 por puerta", "9 · 4 · 1 by door") },
        { label: c.E2("REPETIDOS", "REPEATED"), value: "4", sub: c.E2("1 sin conexión", "1 offline"), subColor: "var(--tl-danger)" }, { label: c.E2("SIN CONEXIÓN", "OFFLINE"), value: "39", sub: c.E2("todos subidos", "all uploaded") },
        { label: c.E2("A MANO", "BY HAND"), value: "6", sub: c.E2("con motivo", "with a reason") }, { label: c.E2("INCIDENCIAS", "INCIDENTS"), value: "3", sub: c.E2("1 escalada", "1 escalated") }]} />
      <PanelBloques bloques={[
        { type: "rows", k: c.E2("SESIONES DE PORTERO · CADA UNA ES UN TELÉFONO", "DOOR SESSIONS · EACH ONE IS A PHONE"), cols: c.desk ? "repeat(3,minmax(0,1fr))" : undefined, items: ([
          ["Junior Almonte", c.E2("Puerta Principal · 7:48 PM a 2:05 AM · 9 rechazos · 16 sin conexión · reloj al día", "Main door · 7:48 PM to 2:05 AM · 9 rejections · 16 offline · clock in sync"), "268", c.E2("CERRADA", "CLOSED"), "neutral"],
          ["Kelvin Báez", c.E2("Puerta VIP · 7:41 PM a 2:07 AM · 4 rechazos · reloj al día", "VIP door · 7:41 PM to 2:07 AM · 4 rejections · clock in sync"), "98", c.E2("CERRADA", "CLOSED"), "neutral"],
          ["Daniela Reyes", c.E2("Puerta Terraza · 8:05 PM a 1:30 AM · 23 sin conexión · 1 repetido · reloj atrasado 3 min", "Terrace door · 8:05 PM to 1:30 AM · 23 offline · 1 repeated · clock 3 min behind"), "65", c.E2("REVOCADA 1:30 AM", "REVOKED 1:30 AM"), "danger"]] as [string, string, string, string, string][]).map(([t, s, r, tag, tone]): Fila => ({ key: t, icon: "users", t, s, r, tag, tone, compact: true, chev: false })) },
        { type: "group", k: c.E2("ESCANEOS · 461", "SCANS · 461") },
        { type: "chips", items: [[c.E2("Todos · 461", "All · 461"), false], [c.E2("Rechazados y repetidos · 18", "Rejected and repeated · 18"), true], [c.E2("A mano · 6", "By hand · 6"), false], [c.E2("Sin conexión · 39", "Offline · 39"), false], [c.E2("Salidas · 26", "Exits · 26"), false]].map(([l, on]) => ({ l: l as string, v: on ? "selected" : "filter", onClick: nada })) }]} />
      {c.desk
        ? <A.DenseTable columns="118px minmax(0,1.2fr) minmax(0,1.4fr) 130px 100px minmax(0,1fr) minmax(0,2fr)"
            head={[c.E2("HORA DEL SERVIDOR", "SERVER TIME"), c.E2("PERSONA", "PERSON"), c.E2("BOLETO", "TICKET"), c.E2("RESULTADO", "RESULT"), c.E2("PUERTA", "DOOR"), c.E2("PORTERO", "DOOR STAFF"), c.E2("CÓMO Y POR QUÉ", "HOW AND WHY")].map((label) => ({ label }))}
            rows={esc(c).map(([h, q, b, r, tono, p, po, como]) => ({ key: h, cells: [{ text: h }, { text: q, bold: true }, { text: b }, { tag: r, tone: tono }, { text: p }, { text: po }, { text: como }] }))}
            page={{ label: c.E2("1–18 de 18", "1–18 of 18"), hasPrev: false, hasNext: false }} />
        : <PanelBloques bloques={[{ type: "rows", items: esc(c).map(([h, q, b, r, tono, p, po, como]): Fila => ({ key: h, icon: tono === "danger" ? "warning" : "check", ibg: tono === "danger" ? "rgba(192,57,43,.1)" : tono === "signal" ? "rgba(0,229,196,.18)" : undefined, ifg: tono === "danger" ? "var(--tl-danger)" : tono === "signal" ? "var(--tl-open-text)" : undefined,
            t: q, s: `${b} · ${c.E2("Puerta", "Door")} ${p} · ${po} · ${como}`, m: h, tag: r, tone: tono, compact: true, chev: false })) }]} />}
      <PanelBloques bloques={[{ type: "group", k: c.E2("LO QUE HIZO EL NEGOCIO EN LA PUERTA", "WHAT THE BUSINESS DID AT THE DOOR") }]} />
      <div className="rounded-card border border-line bg-white">
        <A.AuditLog rows={[
          { key: "1", who: "Carmen Ureña", initials: "CU", action: c.E2("Revocó el teléfono de Daniela Reyes", "Revoked Daniela Reyes’s phone"), why: c.E2("Se fue antes de cerrar con el teléfono del local", "Left before close with the venue’s phone"), when: "1:30 AM", section: c.E2("puerta · sesión Terraza", "door · Terrace session") },
          { key: "2", who: "Carmen Ureña", initials: "CU", action: c.E2("Escaló una incidencia a To’Latino", "Escalated an incident to To’Latino"), why: c.E2("Posible contracargo de 4 boletos", "Possible dispute of 4 tickets"), when: "11:02 PM", section: "PI-2041" },
          { key: "3", who: "Carmen Ureña", initials: "CU", action: c.E2("Cambió el aforo de la puerta VIP", "Changed the VIP door capacity"), before: "80", after: "100", when: "9:15 PM", section: c.E2("reglas de puerta", "door rules") },
          { key: "4", who: "Carmen Ureña", initials: "CU", action: c.E2("Invitó a un portero", "Invited door staff"), after: "Daniela Reyes · ··0116", when: c.E2("vie 11 dic · 4:20 PM", "Fri Dec 11 · 4:20 PM"), section: c.E2("porteros", "door staff") }]} />
      </div>
      <PanelBloques bloques={[
        { type: "rows", k: c.E2("EXPORTAR · CSV", "EXPORT · CSV"), cols: c.desk ? "repeat(3,minmax(0,1fr))" : undefined, items: ([
          [c.E2("Lista de asistencia", "Attendance list"), c.E2("438 filas · quién vino y quién no, con hora y puerta.", "438 rows · who came and who did not, with time and door.")],
          [c.E2("Cierre de la noche", "Night close-out"), c.E2("Cifras por puerta, portero y hora, con las incidencias.", "Figures by door, staff and hour, with the incidents.")],
          [c.E2("Todos los escaneos", "Every scan"), c.E2("461 filas · resultado, puerta, portero, en línea o no y resolución.", "461 rows · result, door, staff, online or not and resolution.")]] as [string, string][]).map(([t, s]): Fila => ({ key: t, icon: "folder", t, s, compact: true, chev: false, acts: [{ l: c.E2("Descargar CSV", "Download CSV"), v: "action", icon: "folder", onClick: nada }] })) },
        { type: "note", tone: "info", icon: "lock", t: c.E2("Cada exportación pide motivo y queda en la auditoría del equipo. Sin teléfonos ni correos; los nombres, solo con el permiso «evt:exportar».", "Every export asks for a reason and stays in the team audit. No phones or emails; names only with the “evt:exportar” permission.") }]} />
    </div> },
];
