"use client";
/* Puerta · flujo completo · EL PANEL DEL NEGOCIO (Eventos › un evento › Puerta), compuesto con DATOS DE EJEMPLO (solo /diseno-puerta; nada llama al servidor).
   Todo con los bloques del panel (PanelBloques), como EventosPuerta.tsx. Lo nuevo que pidió el fundador: (a) historial de check-ins y monitor en vivo completo,
   (c) exportar la lista y el cierre en CSV, (d) mesas: llegada y lo entregado. En escritorio el historial usa DenseTable (hoy solo en el Super Admin: para aprobar).
   El negocio ve a sus compradores por su nombre; ni aquí ni en el CSV salen teléfonos ni correos. */
import * as UI from "@tolatino/ui";
import { PanelBloques, type PanelBloqueT as Bloque, type PanelFila as Fila } from "@tolatino/ui";
import type { ComponentType } from "react";
import { Entregas } from "@tolatino/ui";
import type { Ctx, Pantalla } from "./tipos";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const A = UI as unknown as Record<"DenseTable" | "Pager", ComponentType<any>>;
const nada = () => undefined;
const EVT = (c: Ctx) => c.E2("Noche de Bachata · Aniversario", "Bachata Night · Anniversary");
type Tab = "reglas" | "vivo" | "historial" | "mesas" | "cierre";
/* La cabecera de la Puerta de un evento y sus cinco pestañas. */
const cab = (c: Ctx, tab: Tab, act?: Extract<Bloque, { type: "head" }>["act"]): Bloque[] => [
  { type: "head", onBack: nada, eye: c.E2("EVENTOS · SÁB 12 DIC · 9:00 PM · PUERTA", "EVENTS · SAT DEC 12 · 9:00 PM · DOOR"), t: EVT(c), act },
  { type: "tabs", items: ([["reglas", c.E2("Porteros y reglas", "Staff and rules")], ["vivo", c.E2("En vivo", "Live")], ["historial", c.E2("Historial", "History")], ["mesas", c.E2("Mesas", "Tables")], ["cierre", c.E2("Cierre", "Close-out")]] as [Tab, string][]).map(([k, l]) => ({ l, on: k === tab, onClick: nada })) },
];
const dos = (c: Ctx) => (c.desk ? "repeat(2,minmax(0,1fr))" : undefined);
const Bq = ({ B }: { B: Bloque[] }) => <PanelBloques bloques={B} h1={24} />;

/* Los porteros del negocio (door_staff): el negocio ve el nombre que puso y los últimos 4 del teléfono. */
const porteros = (c: Ctx): Fila[] => [
  { key: "1", icon: "key", t: "Junior Almonte", s: `··0142 · ${c.E2("Este evento · Puerta Principal · En la puerta ahora", "This event · Main door · At the door now")}`, tag: c.E2("ACTIVO", "ACTIVE"), tone: "signal", compact: true, chev: false, acts: [{ l: c.E2("Quitar", "Remove"), v: "secondary", icon: "trash", onClick: nada }] },
  { key: "2", icon: "key", t: "Kelvin Báez", s: `··0178 · ${c.E2("Todos tus eventos · Puerta VIP · En la puerta ahora", "All your events · VIP door · At the door now")}`, tag: c.E2("ACTIVO", "ACTIVE"), tone: "signal", compact: true, chev: false, acts: [{ l: c.E2("Quitar", "Remove"), v: "secondary", icon: "trash", onClick: nada }] },
  { key: "3", icon: "key", t: "Daniela Reyes", s: `··0116 · ${c.E2("Este evento · Código K7M2QD · vence 19 dic", "This event · Code K7M2QD · expires Dec 19")}`, tag: c.E2("INVITADA", "INVITED"), tone: "pro", compact: true, chev: false,
    acts: [{ l: c.E2("Mandar el código otra vez", "Send the code again"), v: "secondary", onClick: nada }, { l: c.E2("Quitar", "Remove"), v: "secondary", icon: "trash", onClick: nada }] },
];
const reglas = (c: Ctx): Bloque[] => [
  { type: "rows", k: c.E2("REGLAS DE PUERTA", "DOOR RULES"), cols: dos(c), items: [
    { key: "re", icon: "shield", t: c.E2("Se puede salir y volver a entrar", "Re-entry allowed"), s: c.E2("El QR marca la salida y deja volver.", "The QR marks the exit and lets them back in."), compact: true, tgOn: true, onTg: nada },
    { key: "id", icon: "shield", t: c.E2("Pedir ID · 21+", "Check ID · 21+"), s: c.E2("El portero confirma la edad antes de marcar cada entrada.", "Door staff confirm age before marking each entry."), compact: true, tgOn: true, onTg: nada },
    { key: "a9", icon: "bell", t: c.E2("Avisarme al 90 % del aforo", "Alert me at 90% of capacity"), s: c.E2("Push a ti y aviso ámbar en cada puerta.", "Push to you and an amber notice at each door."), compact: true, tgOn: true, onTg: nada },
    { key: "a1", icon: "users", t: c.E2("Detener la entrada al 100 %", "Stop entry at 100%"), s: c.E2("La puerta deja de marcar hasta que salga alguien.", "The door stops marking until someone leaves."), compact: true, tgOn: true, onTg: nada }] },
  { type: "chips", k: c.E2("HORA DE CERRAR LA PUERTA", "DOOR CLOSING TIME"), help: c.E2("DESPUÉS NO ENTRA NADIE NUEVO", "NO NEW ENTRIES AFTER"), items: [[c.E2("Sin hora", "No time"), false], [c.E2("1 h después de empezar", "1 h after start"), false], [c.E2("2 h después", "2 h after"), false], [c.E2("3 h después · 12:00 AM", "3 h after · 12:00 AM"), true]].map(([l, on]) => ({ l: l as string, v: on ? "selected" : "filter", onClick: nada })) },
  { type: "rows", k: c.E2("AFORO POR PUERTA", "CAPACITY BY DOOR"), link: c.E2("Agregar", "Add"), onLink: nada, cols: dos(c), items: [
    { key: "v", icon: "key", t: "VIP", s: c.E2("Solo boletos VIP y mesas", "VIP tickets and tables only"), r: "100", compact: true, chev: false, acts: [{ l: c.E2("Quitar", "Remove"), v: "secondary", onClick: nada }] },
    { key: "t", icon: "key", t: c.E2("Terraza", "Terrace"), s: c.E2("Cualquier boleto", "Any ticket"), r: "80", compact: true, chev: false, acts: [{ l: c.E2("Quitar", "Remove"), v: "secondary", onClick: nada }] }] },
  { type: "rows", k: c.E2("MESAS · LO QUE SE ENTREGA EN LA PUERTA", "TABLES · WHAT THE DOOR HANDS OUT"), link: c.E2("Agregar", "Add"), onLink: nada, cols: dos(c), items: [
    { key: "pu", icon: "ticket", t: c.E2("Pulsera VIP", "VIP wristband"), s: c.E2("Una por persona · mesas y boletos VIP", "One per person · tables and VIP tickets"), compact: true, tgOn: true, onTg: nada },
    { key: "pa", icon: "drink", t: c.E2("Paquete de botella", "Bottle package"), s: c.E2("Uno por mesa · se entrega en la mesa", "One per table · handed out at the table"), compact: true, tgOn: true, onTg: nada }] },
  { type: "note", tone: "ink", icon: "shield", t: c.E2("En la puerta no se venden boletos: el portero solo escanea. No ve teléfonos, correos ni lo que pagó cada quien.", "No tickets are sold at the door: door staff only scan. They never see phones, emails or what anyone paid.") },
];

/* El historial: cada escaneo con su resultado (ticket_scans, solo inserción). */
type Esc = [hora: string, quien: string, boleto: string, res: string, tono: string, puerta: string, portero: string, como: string];
const esc = (c: Ctx): Esc[] => [
  ["11:24 PM", "Yaritza Vargas", c.E2("General · TL-KQF-2345", "General · TL-KQF-2345"), c.E2("VÁLIDO", "VALID"), "signal", c.E2("Principal", "Main"), "Junior Almonte", c.E2("QR", "QR")],
  ["11:23 PM", "Pedro Núñez", c.E2("General · TL-KQF-5530", "General · TL-KQF-5530"), c.E2("YA ENTRÓ", "ALREADY IN"), "danger", c.E2("Principal", "Main"), "Junior Almonte", c.E2("QR · entró por VIP 10:17 PM", "QR · in through VIP 10:17 PM")],
  ["11:22 PM", "Carlos Mena", c.E2("Mesa VIP · 4 de 4", "VIP table · 4 of 4"), c.E2("VÁLIDO", "VALID"), "signal", c.E2("VIP", "VIP"), "Kelvin Báez", c.E2("QR · mesa 12", "QR · table 12")],
  ["11:21 PM", "Kiara Batista", c.E2("Cortesía · 2 de 2", "Comp · 2 of 2"), c.E2("VÁLIDO", "VALID"), "signal", c.E2("Terraza", "Terrace"), "Daniela Reyes", c.E2("QR · sin conexión", "QR · offline")],
  ["11:19 PM", "Luis Rosario", c.E2("General · TL-KQF-3306", "General · TL-KQF-3306"), c.E2("DEVUELTO", "REFUNDED"), "danger", c.E2("Principal", "Main"), "Junior Almonte", c.E2("QR", "QR")],
  ["11:18 PM", "Rosa Almonte", c.E2("General · 2 de 5", "General · 2 of 5"), c.E2("VÁLIDO", "VALID"), "signal", c.E2("Principal", "Main"), "Junior Almonte", c.E2("QR · grupo", "QR · group")],
  ["11:16 PM", "Miguel Santos", c.E2("VIP · TL-KQF-8841", "VIP · TL-KQF-8841"), c.E2("A MANO", "BY HAND"), "action", c.E2("VIP", "VIP"), "Kelvin Báez", c.E2("Teléfono sin batería", "Phone is dead")],
  ["11:15 PM", "Daniela Rojas", c.E2("VIP · TL-KQF-6128", "VIP · TL-KQF-6128"), c.E2("SALIÓ", "OUT"), "neutral", c.E2("VIP", "VIP"), "Kelvin Báez", c.E2("QR", "QR")],
  ["11:12 PM", "—", c.E2("Código que no es de To’Latino", "Code that is not To’Latino’s"), c.E2("QR NO VÁLIDO", "INVALID QR"), "danger", c.E2("Terraza", "Terrace"), "Daniela Reyes", c.E2("QR", "QR")],
];
const filtros = (c: Ctx): Bloque[] => [
  { type: "search", val: "", ph: c.E2("Nombre, código del boleto o portero", "Name, ticket code or door staff"), onChange: nada },
  { type: "chips", k: c.E2("QUÉ PASÓ", "WHAT HAPPENED"), items: [[c.E2("Todo · 447", "All · 447"), true], [c.E2("Entradas · 421", "Entries · 421"), false], [c.E2("Salidas · 7", "Exits · 7"), false], [c.E2("Rechazados · 12", "Rejected · 12"), false], [c.E2("A mano · 6", "By hand · 6"), false], [c.E2("Sin conexión · 23", "Offline · 23"), false]].map(([l, on]) => ({ l: l as string, v: on ? "selected" : "filter", onClick: nada })) },
  { type: "chips", k: c.E2("PUERTA Y PORTERO", "DOOR AND STAFF"), items: [[c.E2("Todas las puertas", "All doors"), true], [c.E2("Principal", "Main"), false], ["VIP", false], [c.E2("Terraza", "Terrace"), false], ["Junior Almonte", false], ["Kelvin Báez", false], ["Daniela Reyes", false]].map(([l, on]) => ({ l: l as string, v: on ? "selected" : "filter", onClick: nada })) },
];
const exportar = (c: Ctx): Bloque[] => [
  { type: "rows", k: c.E2("EXPORTAR · CSV", "EXPORT · CSV"), cols: dos(c), items: [
    { key: "l", icon: "folder", t: c.E2("Lista de asistencia", "Attendance list"), s: c.E2("438 filas · quién vino y quién no: nombre, tipo de boleto, entró, hora y puerta.", "438 rows · who came and who did not: name, ticket type, admitted, time and door."), compact: true, chev: false, acts: [{ l: c.E2("Descargar CSV", "Download CSV"), v: "action", icon: "folder", onClick: nada }] },
    { key: "c", icon: "folder", t: c.E2("Cierre de la noche", "Night close-out"), s: c.E2("Las cifras del cierre por puerta, por portero y por hora, con las incidencias.", "The close-out figures by door, by door staff and by hour, with the incidents."), compact: true, chev: false, acts: [{ l: c.E2("Descargar CSV", "Download CSV"), v: "action", icon: "folder", onClick: nada }] }] },
  { type: "note", tone: "info", icon: "lock", t: c.E2("Abre en Excel o Sheets. Sin teléfonos ni correos. Cada descarga queda anotada: quién y cuándo.", "Opens in Excel or Sheets. No phones or emails. Every download is logged: who and when.") },
];

export const PANEL: Pantalla[] = [
  { id: "pan-porteros", donde: "panel", grupo: "Panel", es: "Panel · Porteros y reglas de puerta", en: "Panel · Door staff and door rules", que: "Quién escanea y con qué reglas; nuevo: alertas de aforo y lo que la puerta entrega a las mesas.",
    v: (c) => <Bq B={[...cab(c, "reglas"),
      { type: "rows", k: c.E2("PORTEROS · ESCANEAN EN LA PUERTA", "DOOR STAFF · SCAN AT THE DOOR"), link: c.E2("Agregar", "Add"), onLink: nada, cols: dos(c), items: porteros(c) },
      ...reglas(c)]} /> },
  { id: "pan-invitar", donde: "panel", grupo: "Panel", es: "Panel · Invitar a un portero", en: "Panel · Invite door staff", que: "Nombre y teléfono; el código de 7 días le llega por SMS y solo sirve con ese teléfono.",
    v: (c) => <Bq B={[...cab(c, "reglas"),
      { type: "group", k: c.E2("INVITAR A UN PORTERO", "INVITE DOOR STAFF"), first: true },
      { type: "field", k: c.E2("NOMBRE DEL PORTERO", "DOOR STAFF NAME"), val: "Daniela Reyes", max: 40, onChange: nada },
      { type: "field", k: c.E2("SU TELÉFONO · CON ÉL ENTRA A LA PUERTA", "THEIR PHONE · THEY SIGN IN WITH IT"), val: "(570) 555-0116", pre: "+1", im: "tel", onChange: nada },
      { type: "chips", k: c.E2("¿EN QUÉ EVENTOS ESCANEA?", "WHICH EVENTS DO THEY SCAN?"), items: [{ l: c.E2("Solo este evento", "Only this event"), v: "selected", onClick: nada }, { l: c.E2("Todos tus eventos", "All your events"), v: "filter", onClick: nada }] },
      { type: "note", tone: "ink", icon: "shield", t: c.E2("Entra con su propia cuenta de To’Latino y el código que le mandamos. Solo escanea: no vende, no ve teléfonos ni lo que pagó cada quien.", "They sign in with their own To’Latino account and the code we text them. They only scan: no selling, no phones, no payment details.") },
      { type: "acts", items: [{ l: c.E2("Invitar", "Invite"), v: "primary", icon: "check", onClick: nada }, { l: c.E2("Cancelar", "Cancel"), v: "secondary", onClick: nada }] },
      { type: "note", tone: "ok", icon: "key", t: c.E2("Código K7M2QD: le llegó por SMS al (570) 555-0116. Vale 7 días y solo con su teléfono. Entra a To’Latino Puerta con su cuenta y lo escribe.", "Code K7M2QD: texted to (570) 555-0116. Valid 7 days and only with their phone. They open To’Latino Door with their account and type it.") },
      { type: "rows", k: c.E2("PORTEROS · ESCANEAN EN LA PUERTA", "DOOR STAFF · SCAN AT THE DOOR"), cols: dos(c), items: porteros(c) }]} /> },
  { id: "pan-monitor", donde: "panel", grupo: "Panel", es: "Panel · Monitor en vivo", en: "Panel · Live monitor", que: "Aforo con su alerta, entradas por hora, por puerta y por portero, incidencias (con «Escalar a To'Latino») y mesas.",
    v: (c) => <Bq B={[...cab(c, "vivo"),
      { type: "note", tone: "warn", icon: "users", t: c.E2("Adentro 92 % del aforo (414 de 450). La puerta VIP va en 96 de 100.", "92% of capacity inside (414 of 450). The VIP door is at 96 of 100."), cta: c.E2("Subir el aforo", "Raise capacity"), onCta: nada },
      { type: "kpis", cols: c.desk ? "repeat(4,minmax(0,1fr))" : "repeat(2,minmax(0,1fr))", items: [
        { k: c.E2("ADENTRO", "INSIDE"), v: "414", s: c.E2("de 450 · 92 %", "of 450 · 92%"), bg: "var(--tl-ink)", fg: "var(--tl-white)" }, { k: c.E2("ENTRARON", "CAME IN"), v: "421", s: c.E2("de 438 · salieron 7", "of 438 · 7 left") },
        { k: c.E2("FALTAN", "TO COME"), v: "17", s: c.E2("la puerta cierra 12:00 AM", "door closes 12:00 AM") }, { k: c.E2("RECHAZADOS", "REJECTED"), v: "12", s: c.E2("4 ya habían entrado", "4 were already in") }] },
      { type: "chart", k: c.E2("ENTRADAS POR HORA · 11:24 PM", "ENTRIES BY HOUR · 11:24 PM"), v: "421", bars: [["8 PM", 38], ["9 PM", 121], ["10 PM", 164], ["11 PM", 98]].map(([l, n], i) => ({ h: `${Math.round(((n as number) * 100) / 164)}%`, l: l as string, on: i === 3 })), s: c.E2("Ahora: 4 por minuto. La hora más fuerte fue 10 PM (164).", "Now: 4 per minute. The busiest hour was 10 PM (164).") },
      { type: "rows", k: c.E2("POR PUERTA", "BY DOOR"), cols: c.desk ? "repeat(3,minmax(0,1fr))" : undefined, items: [
        { key: "p", icon: "key", t: c.E2("Principal", "Main"), s: c.E2("adentro 259 · rechazados 8", "inside 259 · rejected 8"), r: "263", compact: true, chev: false },
        { key: "v", icon: "key", t: "VIP", s: c.E2("adentro 96 de 100 · rechazados 3", "inside 96 of 100 · rejected 3"), r: "96", tag: c.E2("CASI LLENA", "ALMOST FULL"), tone: "pro", compact: true, chev: false },
        { key: "t", icon: "key", t: c.E2("Terraza", "Terrace"), s: c.E2("adentro 59 de 80 · rechazados 1", "inside 59 of 80 · rejected 1"), r: "62", compact: true, chev: false }] },
      { type: "rows", k: c.E2("POR PORTERO · CADA PUERTA ES UN TELÉFONO", "BY DOOR STAFF · EACH DOOR IS A PHONE"), cols: dos(c), items: [
        { key: "1", icon: "key", t: "Junior Almonte", s: c.E2("Puerta Principal · desde 7:48 PM · último 11:24 PM · 8 rechazos", "Main door · since 7:48 PM · last 11:24 PM · 8 rejections"), r: "263", tag: c.E2("ABIERTA", "OPEN"), tone: "signal", compact: true, chev: false, acts: [{ l: c.E2("Cerrar su puerta", "Close their door"), v: "secondary", onClick: nada }] },
        { key: "2", icon: "key", t: "Kelvin Báez", s: c.E2("Puerta VIP · desde 7:41 PM · último 11:22 PM · 3 rechazos", "VIP door · since 7:41 PM · last 11:22 PM · 3 rejections"), r: "96", tag: c.E2("ABIERTA", "OPEN"), tone: "signal", compact: true, chev: false, acts: [{ l: c.E2("Cerrar su puerta", "Close their door"), v: "secondary", onClick: nada }] },
        { key: "3", icon: "key", t: "Daniela Reyes", s: c.E2("Puerta Terraza · desde 8:05 PM · 23 sin conexión (subió 11:21 PM) · 1 repetido", "Terrace door · since 8:05 PM · 23 offline (uploaded 11:21 PM) · 1 repeated"), r: "62", tag: c.E2("ABIERTA", "OPEN"), tone: "signal", compact: true, chev: false,
          acts: [{ l: c.E2("Cerrar su puerta", "Close their door"), v: "secondary", onClick: nada }, { l: c.E2("Revocar este teléfono", "Revoke this phone"), v: "danger", onClick: nada }] }] },
      { type: "rows", k: c.E2("INCIDENCIAS · 3", "INCIDENTS · 3"), cols: dos(c), items: [
        { key: "i1", icon: "emergency", t: c.E2("Seguridad", "Security"), s: c.E2("Puerta Principal · Junior Almonte · «Pelea en la fila, llamaron al 911»", "Main door · Junior Almonte · “Fight in the line, 911 was called”"), m: "10:58 PM", tag: c.E2("ESCALADA A TO’LATINO", "ESCALATED TO TO’LATINO"), tone: "danger", compact: true, chev: false },
        { key: "i2", icon: "ticket", t: c.E2("Boleto duplicado", "Duplicate ticket"), s: c.E2("Puerta VIP · Kelvin Báez · «Dos personas con la misma captura»", "VIP door · Kelvin Báez · “Two people with the same screenshot”"), m: "10:09 PM", tag: c.E2("ABIERTA", "OPEN"), tone: "pro", compact: true, chev: false,
          acts: [{ l: c.E2("Cerrar", "Close"), v: "secondary", onClick: nada }, { l: c.E2("Escalar a To’Latino", "Escalate to To’Latino"), v: "secondary", icon: "shield", onClick: nada }] },
        { key: "i3", icon: "shield", t: c.E2("Edad o identificación", "Age or ID"), s: c.E2("Puerta Terraza · Daniela Reyes · «ID vencido, no entró»", "Terrace door · Daniela Reyes · “Expired ID, no entry”"), m: "9:58 PM", tag: c.E2("CERRADA", "CLOSED"), tone: "neutral", compact: true, chev: false }] },
      { type: "rows", k: c.E2("MESAS", "TABLES"), link: c.E2("Ver las mesas", "See the tables"), onLink: nada, items: [{ key: "m", icon: "drink", t: c.E2("Llegaron 8 de 10 mesas", "8 of 10 tables arrived"), s: c.E2("Pulseras 30 de 40 · paquetes 7 de 10 · falta entregar en 1 mesa", "Wristbands 30 of 40 · packages 7 of 10 · handouts left at 1 table"), compact: true, chev: true, onClick: nada }] },
      { type: "acts", items: [{ l: c.E2("Escanear desde aquí", "Scan from here"), v: "primary", icon: "grid", onClick: nada }, { l: c.E2("Ver el historial", "See the history"), v: "secondary", icon: "clock", onClick: nada }] }]} /> },
  { id: "pan-historial", donde: "panel", grupo: "Panel", es: "Panel · Historial de check-ins", en: "Panel · Check-in history", que: "Quién escaneó qué, cuándo, en qué puerta y cómo (QR, a mano, sin conexión); filtros y exportar.",
    v: (c) => <Bq B={[...cab(c, "historial", { l: c.E2("Exportar CSV", "Export CSV"), icon: "folder", onClick: nada }), ...filtros(c),
      c.desk ? { type: "pieza", el: <A.DenseTable columns="92px minmax(0,1.3fr) minmax(0,1.5fr) 150px 110px minmax(0,1.1fr) minmax(0,1.5fr)"
        head={[c.E2("HORA", "TIME"), c.E2("PERSONA", "PERSON"), c.E2("BOLETO", "TICKET"), c.E2("RESULTADO", "RESULT"), c.E2("PUERTA", "DOOR"), c.E2("PORTERO", "DOOR STAFF"), c.E2("CÓMO", "HOW")].map((label) => ({ label }))}
        rows={esc(c).map(([h, q, b, r, tono, p, po, como]) => ({ key: h + q, cells: [{ text: h }, { text: q, bold: true }, { text: b }, { tag: r, tone: tono }, { text: p }, { text: po }, { text: como }] }))}
        page={{ label: c.E2("1–25 de 447", "1–25 of 447"), hasPrev: false, onNext: nada }} /> }
        : { type: "rows", k: c.E2("447 ESCANEOS · DEL MÁS NUEVO", "447 SCANS · NEWEST FIRST"), items: esc(c).map(([h, q, b, r, tono, p, po, como]): Fila => ({ key: h + q, icon: tono === "danger" ? "warning" : tono === "neutral" ? "right" : "check",
          ibg: tono === "danger" ? "rgba(192,57,43,.1)" : tono === "signal" ? "rgba(0,229,196,.18)" : undefined, ifg: tono === "danger" ? "var(--tl-danger)" : tono === "signal" ? "var(--tl-open-text)" : undefined,
          t: q, s: `${b} · ${c.E2("Puerta", "Door")} ${p} · ${po} · ${como}`, m: h, tag: r, tone: tono, compact: true, chev: false })) },
      ...(c.desk ? [] : [{ type: "acts", items: [{ l: c.E2("Ver más", "See more"), v: "secondary", onClick: nada }] } as Bloque]),
      { type: "note", tone: "ink", icon: "lock", t: c.E2("El historial no se edita ni se borra: cada escaneo queda como pasó, con su puerta, su portero y su hora.", "The history cannot be edited or deleted: every scan stays as it happened, with its door, its staff and its time.") }]} /> },
  { id: "pan-mesas", donde: "panel", grupo: "Panel", es: "Panel · Mesas: llegada y lo entregado", en: "Panel · Tables: arrival and handouts", que: "El espejo de las mesas de la puerta: quién llegó, qué número tiene y qué se le entregó (y quién).",
    v: (c) => <Bq B={[...cab(c, "mesas"),
      { type: "kpis", cols: c.desk ? "repeat(4,minmax(0,1fr))" : "repeat(2,minmax(0,1fr))", items: [{ k: c.E2("LLEGARON", "ARRIVED"), v: "8", s: c.E2("de 10 mesas", "of 10 tables"), bg: "var(--tl-ink)", fg: "var(--tl-white)" }, { k: c.E2("PERSONAS", "PEOPLE"), v: "37", s: c.E2("de 40 entraron", "of 40 came in") },
        { k: c.E2("PULSERAS", "WRISTBANDS"), v: "30", s: c.E2("de 40 entregadas", "of 40 handed out") }, { k: c.E2("PAQUETES", "PACKAGES"), v: "7", s: c.E2("de 10 entregados", "of 10 handed out") }] },
      { type: "chips", items: [[c.E2("Todas · 10", "All · 10"), true], [c.E2("Sin llegar · 2", "Not here · 2"), false], [c.E2("Falta entregar · 1", "Handouts left · 1"), false], [c.E2("Completas · 7", "Done · 7"), false]].map(([l, on]) => ({ l: l as string, v: on ? "selected" : "filter", onClick: nada })) },
      { type: "rows", k: c.E2("MESAS DE ESTA NOCHE", "TONIGHT’S TABLES"), cols: dos(c), items: [
        { key: "1", icon: "drink", t: "Carlos Mena", s: c.E2("VIP · Mesa 12 · entraron 4 de 4 · llegó 10:31 PM · pulseras 4 de 4 (Junior Almonte) · falta 1 paquete", "VIP · Table 12 · 4 of 4 in · arrived 10:31 PM · wristbands 4 of 4 (Junior Almonte) · 1 package left"), tag: c.E2("FALTA ENTREGAR", "HANDOUTS LEFT"), tone: "pro", compact: true, chev: false, bd: "1.5px solid var(--tl-ink)", onClick: nada },
        { key: "2", icon: "drink", t: "Marisol Peña", s: c.E2("VIP · Mesa 3 · entraron 2 de 6 · llegó 11:02 PM · pulseras 2 de 6 (Kelvin Báez)", "VIP · Table 3 · 2 of 6 in · arrived 11:02 PM · wristbands 2 of 6 (Kelvin Báez)"), tag: c.E2("LLEGANDO", "ARRIVING"), tone: "action", compact: true, chev: false, onClick: nada },
        { key: "3", icon: "check", ibg: "rgba(0,229,196,.18)", ifg: "var(--tl-open-text)", t: "Jonathan Féliz", s: c.E2("Terraza · Mesa 7 · entraron 4 de 4 · llegó 9:40 PM · todo entregado 9:44 PM (Daniela Reyes)", "Terrace · Table 7 · 4 of 4 in · arrived 9:40 PM · all handed out 9:44 PM (Daniela Reyes)"), tag: c.E2("COMPLETA", "DONE"), tone: "signal", compact: true, chev: false, onClick: nada },
        { key: "4", icon: "drink", t: "Rosa Almonte", s: c.E2("VIP · sin número · nadie ha entrado", "VIP · no number · nobody in yet"), tag: c.E2("SIN LLEGAR", "NOT HERE"), tone: "neutral", compact: true, chev: false, onClick: nada }] },
      { type: "group", k: c.E2("CARLOS MENA · VIP · MESA 12", "CARLOS MENA · VIP · TABLE 12") },
      { type: "rows", items: [{ key: "ll", icon: "check", ibg: "rgba(0,229,196,.18)", ifg: "var(--tl-open-text)", t: c.E2("Llegó la mesa", "The table arrived"), s: c.E2("10:31 PM · la marcó Junior Almonte en Principal", "10:31 PM · marked by Junior Almonte at Main"), compact: true, tgOn: true, onTg: nada }] },
      { type: "pieza", el: <Entregas k={c.E2("LO QUE SE LE ENTREGA", "WHAT TO HAND OUT")} menos={c.E2("Uno menos", "One fewer")} mas={c.E2("Uno más", "One more")} items={[
        { icon: "ticket", t: c.E2("Pulsera VIP", "VIP wristband"), s: c.E2("10:32 PM · Junior Almonte", "10:32 PM · Junior Almonte"), n: 4, de: 4 },
        { icon: "drink", t: c.E2("Paquete de botella", "Bottle package"), s: c.E2("Nota: cuando llegue el cumpleañero", "Note: when the birthday guest arrives"), n: 0, de: 1 }]} /> },
      { type: "note", tone: "info", icon: "users", t: c.E2("Tú y tu equipo también pueden marcar aquí. Lo que marca un portero aparece al momento.", "You and your team can mark here too. What door staff mark shows up right away.") }]} /> },
  { id: "pan-cierre", donde: "panel", grupo: "Panel", es: "Panel · Cierre de la noche con exportar", en: "Panel · Night close-out with export", que: "El reporte de la noche: asistencia, pico, por puerta, por portero, mesas, incidencias y los dos CSV.",
    v: (c) => <Bq B={[...cab(c, "cierre", { l: c.E2("Exportar CSV", "Export CSV"), icon: "folder", onClick: nada }),
      { type: "note", tone: "ok", icon: "check", t: c.E2("La noche cerró a las 2:07 AM: las 3 puertas cerradas y todo lo escaneado sin conexión ya subió.", "The night closed at 2:07 AM: all 3 doors closed and everything scanned offline has uploaded.") },
      { type: "kpis", cols: c.desk ? "repeat(4,minmax(0,1fr))" : "repeat(2,minmax(0,1fr))", items: [
        { k: c.E2("ENTRARON", "CAME IN"), v: "431", s: c.E2("de 438 · 98 %", "of 438 · 98%"), bg: "var(--tl-ink)", fg: "var(--tl-white)" }, { k: c.E2("NO VINIERON", "NO-SHOWS"), v: "7", s: c.E2("5 General · 2 VIP", "5 General · 2 VIP") },
        { k: c.E2("PICO ADENTRO", "PEAK INSIDE"), v: "427", s: c.E2("12:10 AM · 95 % del aforo", "12:10 AM · 95% of capacity") }, { k: c.E2("RECHAZADOS", "REJECTED"), v: "14", s: c.E2("4 ya habían entrado", "4 were already in") }] },
      { type: "chart", k: c.E2("ENTRADAS POR HORA", "ENTRIES BY HOUR"), v: "431", bars: [["8 PM", 38], ["9 PM", 121], ["10 PM", 164], ["11 PM", 102], ["12 AM", 6]].map(([l, n], i) => ({ h: `${Math.max(5, Math.round(((n as number) * 100) / 164))}%`, l: l as string, on: i === 2 })), s: c.E2("La hora más fuerte: 10 PM (164). La puerta cerró a las 12:00 AM.", "Busiest hour: 10 PM (164). The door closed at 12:00 AM.") },
      { type: "rows", k: c.E2("POR PUERTA Y PORTERO", "BY DOOR AND STAFF"), cols: c.desk ? "repeat(3,minmax(0,1fr))" : undefined, items: [
        { key: "p", icon: "key", t: c.E2("Principal · Junior Almonte", "Main · Junior Almonte"), s: c.E2("7:48 PM a 2:05 AM · 9 rechazos · 16 sin conexión", "7:48 PM to 2:05 AM · 9 rejections · 16 offline"), r: "268", compact: true, chev: false },
        { key: "v", icon: "key", t: "VIP · Kelvin Báez", s: c.E2("7:41 PM a 2:07 AM · 4 rechazos", "7:41 PM to 2:07 AM · 4 rejections"), r: "98", compact: true, chev: false },
        { key: "t", icon: "key", t: c.E2("Terraza · Daniela Reyes", "Terrace · Daniela Reyes"), s: c.E2("8:05 PM a 1:30 AM · 1 rechazo · 23 sin conexión · 1 repetido", "8:05 PM to 1:30 AM · 1 rejection · 23 offline · 1 repeated"), r: "65", compact: true, chev: false }] },
      { type: "rows", k: c.E2("RESUMEN", "SUMMARY"), cols: dos(c), items: ([
        [c.E2("Por tipo", "By type"), c.E2("General 295 de 300 · VIP 70 de 72 · Mesa VIP 40 de 40 · Cortesía 26 de 26", "General 295 of 300 · VIP 70 of 72 · VIP table 40 of 40 · Comp 26 of 26"), "431", "ticket"],
        [c.E2("Entradas a mano", "Entries by hand"), c.E2("4 sin batería · 2 el QR no se leía", "4 dead phone · 2 QR would not scan"), "6", "edit"],
        [c.E2("Salieron y volvieron", "Left and came back"), c.E2("Reentrada encendida", "Re-entry on"), "19", "right"],
        [c.E2("Mesas", "Tables"), c.E2("Llegaron 10 de 10 · pulseras 40 de 40 · paquetes 10 de 10", "10 of 10 arrived · wristbands 40 of 40 · packages 10 of 10"), "10", "drink"],
        [c.E2("Incidencias", "Incidents"), c.E2("2 cerradas · 1 escalada a To’Latino (seguridad)", "2 closed · 1 escalated to To’Latino (security)"), "3", "warning"],
        [c.E2("Sin conexión", "Offline"), c.E2("39 escaneos · todos subidos · 1 repetido", "39 scans · all uploaded · 1 repeated"), "39", "wifi"]] as [string, string, string, string][]).map(([t, s, r, icon]): Fila => ({ key: t, icon, t, s, r, compact: true, chev: false })) },
      ...exportar(c)]} /> },
];
