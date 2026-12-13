"use client";
/* Alcohol (9al-4, §7.2) · EL SUPER ADMIN, compuesto con DATOS DE EJEMPLO (solo /diseno-alcohol; nada llama al servidor; las acciones no hacen nada).
   Piezas del sistema que ya usa el admin: QueueCard, DenseTable, Pager, AdminNote, AdminList, AuditLog, KpiRow, BarChart, HBars, ReasonConfirm y los bloques del panel. Sin pieza nueva:
   las direcciones prohibidas van por código postal (sin mapa; plan §7.5 #3). Los valores de las reglas son de fábrica y quedan «sin confirmar por el abogado» (BQ).
   Noche (botellas) queda fuera: decisión F5. */
import * as UI from "@tolatino/ui";
import { PanelBloques, type PanelBloqueT as Bloque, type PanelFila as Fila } from "@tolatino/ui";
import type { ComponentType, ReactNode } from "react";
import { usd } from "@/lib/dinero-comun";
import { hojaEt } from "@/app/admin/idioma-admin";
import { dosIdiomas } from "@/lib/dos-idiomas";
import type { Ctx, Pantalla } from "./tipos";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const A = UI as unknown as Record<"QueueCard" | "KpiRow" | "DenseTable" | "AuditLog" | "AdminNote" | "AdminList" | "AdminRow" | "ReasonConfirm" | "HBars" | "BarChart" | "Pager", ComponentType<any>>;
const nada = () => undefined;
const col: React.CSSProperties = { display: "flex", flexDirection: "column", gap: 14, minWidth: 0 };
const panel: React.CSSProperties = { ...col, gap: 12, padding: 18, borderRadius: 20, background: "var(--tl-white)", border: "1px solid rgba(11,14,18,.08)" };
const Bq = ({ B, h1 }: { B: Bloque[]; h1?: number }) => <PanelBloques bloques={B} h1={h1 ?? 22} />;
const chips = (items: [string, boolean][], k?: string): Bloque => ({ type: "chips", k, items: items.map(([l, on]) => ({ l, v: on ? "selected" : "filter", onClick: nada })) });
const tabla = (columns: string, head: string[], rows: { key: string; cells: unknown[] }[], label: string) => <A.DenseTable columns={columns} head={head.map((label) => ({ label }))} rows={rows} page={{ label, hasPrev: false, hasNext: false }} />;

/* ── Colas › Licencias (alcohol) ── */
type Caso = { id: string; icon: string; state: "ok" | "soon" | "late" | "done"; t: string; sub: string; meta: string; alta?: boolean; who: string; sla: string; a?: string };
function Tarjetas({ es, activo, ancho }: { es: boolean; activo?: string; ancho?: boolean }) {
  const L = { E2: (a: string, b: string) => dosIdiomas(es, a, b) };
  const casos: Caso[] = [
    { id: "LIC-0412", icon: "verified", state: "soon", t: L.E2("Licencia de licor · Mercado La Quisqueya", "Liquor license · La Quisqueya Market"), sub: L.E2("Hazleton · LID 70231 · subida el 10 dic", "Hazleton · LID 70231 · uploaded Dec 10"), meta: L.E2("ALCOHOL", "ALCOHOL"), alta: true, who: L.E2("Sube el negocio", "Uploaded by the business"), sla: L.E2("VENCE EN 20 H", "DUE IN 20 H") },
    { id: "LIC-0409", icon: "verified", state: "late", t: L.E2("Renovación · Restaurante El Rincón", "Renewal · El Rincón Restaurant"), sub: L.E2("Wilkes-Barre · LID 66118 · vence 3 ene 2027", "Wilkes-Barre · LID 66118 · expires Jan 3, 2027"), meta: L.E2("RENOVACIÓN", "RENEWAL"), who: L.E2("Sube el negocio", "Uploaded by the business"), sla: L.E2("VENCIDO 3 H", "OVERDUE 3 H"), a: "Luis P." },
    { id: "LIC-0405", icon: "verified", state: "ok", t: L.E2("Licencia de licor · Colmado Santo Domingo", "Liquor license · Santo Domingo Colmado"), sub: L.E2("Allentown · LID 71502 · subida el 12 dic", "Allentown · LID 71502 · uploaded Dec 12"), meta: L.E2("ALCOHOL", "ALCOHOL"), who: L.E2("Sube el negocio", "Uploaded by the business"), sla: L.E2("VENCE EN 2 DÍAS", "DUE IN 2 DAYS") },
    { id: "LIC-0398", icon: "verified", state: "done", t: L.E2("Licencia de licor · Bodega Tropical", "Liquor license · Bodega Tropical"), sub: L.E2("Reading · LID 69004", "Reading · LID 69004"), meta: L.E2("ALCOHOL", "ALCOHOL"), who: L.E2("Sube el negocio", "Uploaded by the business"), sla: L.E2("RESUELTA", "RESOLVED"), a: "Ana R." }];
  return <>{casos.map((x) => <A.QueueCard key={x.id} icon={x.icon} state={x.state} title={x.t} sub={`${x.id} · ${x.sub}`} meta={x.meta} priority={x.alta ? L.E2("ALTA", "HIGH") : undefined} who={x.who} sla={x.sla} assignee={x.a ? { name: x.a } : undefined} wide={!!ancho} columns={ancho ? "40px minmax(0,1.6fr) minmax(0,1fr) auto" : "40px minmax(0,1fr) auto"} active={x.id === activo} onClick={nada} />)}</>;
}
function detalleLic(L: { E2: (a: string, b: string) => string }, volver: boolean): Bloque[] {
  return [
    { type: "head", onBack: volver ? nada : undefined, eye: L.E2("LIC-0412 · ALCOHOL · HAZLETON · PRIORIDAD ALTA", "LIC-0412 · ALCOHOL · HAZLETON · HIGH PRIORITY"), t: L.E2("Licencia de licor · Mercado La Quisqueya", "Liquor license · La Quisqueya Market"), h1: 20 },
    { type: "kv", cols: 2, items: [{ k: "LID", v: "70231" }, { k: L.E2("TIPO", "TYPE"), v: L.E2("Mercado con vino y licor", "Market with wine and liquor") }, { k: L.E2("PERMISOS QUE DICE", "PERMITS CLAIMED"), v: L.E2("Cerveza · Vino", "Beer · Wine") }, { k: L.E2("VENCE", "EXPIRES"), v: L.E2("30 jun 2027", "Jun 30, 2027") }, { k: L.E2("LA SUBIÓ", "UPLOADED BY"), v: "Carmen Ureña" }, { k: L.E2("LA TIENE", "ASSIGNED TO"), v: L.E2("Sin tomar", "Unassigned") }] },
    { type: "photos", k: L.E2("DOCUMENTO", "DOCUMENT"), cols: 2, items: [{ bg: "var(--tl-photo-bg)", tag: L.E2("PÁGINA 1", "PAGE 1"), key: "p1", onClick: nada }] },
    { type: "timeline", k: L.E2("VERIFICACIÓN", "VERIFICATION"), items: [{ t: L.E2("10 dic · el negocio subió el documento", "Dec 10 · the business uploaded the document") }, { t: L.E2("Comparar el LID y el nombre con el registro del PLCB", "Match the LID and name against the PLCB registry"), s: L.E2("Paso 1 de 2 · lo hace una persona", "Step 1 of 2 · done by one person"), now: true }, { t: L.E2("Segunda persona confirma", "A second person confirms"), s: L.E2("Paso 2 de 2 · otra persona del equipo", "Step 2 of 2 · a different team member"), future: true }] },
    { type: "acts", items: [{ l: L.E2("Verificar", "Verify"), v: "primary", icon: "check", onClick: nada }, { l: L.E2("Rechazar con motivo", "Reject with a reason"), v: "secondary", onClick: nada }, { l: L.E2("Escribir al negocio", "Message the business"), v: "secondary", icon: "chat", onClick: nada }] },
    { type: "note", tone: "ink", icon: "lock", t: L.E2("La licencia vale solo si una persona la verifica y otra la confirma. Cada decisión pide motivo y queda en la auditoría.", "A license counts only if one person verifies it and another confirms it. Every decision asks for a reason and is audited.") }];
}
function ColasLicencias({ es, desk }: Ctx) {
  const L = { E2: (a: string, b: string) => dosIdiomas(es, a, b) };
  return (
    <div style={col}>
      <Bq h1={desk ? 26 : 22} B={[{ type: "head", eye: L.E2("OPERACIÓN · COLAS", "OPERATIONS · QUEUES"), t: L.E2("Licencias de alcohol", "Alcohol licenses"), s: L.E2("Lo que subió un negocio y espera verificación contra el registro del PLCB. Plazo: 72 h.", "What a business uploaded and awaits verification against the PLCB registry. Deadline: 72 h.") }, chips([[L.E2("Licencias · 4", "Licenses · 4"), true], [L.E2("Alcohol · 5", "Alcohol · 5"), false], [L.E2("Papeles · 12", "Documents · 12"), false]])]} />
      <A.KpiRow columns={desk ? undefined : "repeat(2,minmax(0,1fr))"} items={[{ label: L.E2("ABIERTAS", "OPEN"), value: "3", sub: L.E2("en 3 ciudades", "in 3 cities"), dark: true }, { label: L.E2("VENCIDAS", "OVERDUE"), value: "1", sub: L.E2("Wilkes-Barre", "Wilkes-Barre"), subColor: "var(--tl-danger)" }, { label: L.E2("POR VENCER", "EXPIRING"), value: "2", sub: L.E2("próximos 30 días", "next 30 days") }, { label: L.E2("RESUELTAS · 7 DÍAS", "RESOLVED · 7 DAYS"), value: "9", sub: L.E2("mediana 5 h", "median 5 h") }]} />
      {desk ? (
        <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) 440px", gap: 20, alignItems: "start" }}>
          <div style={{ ...col, gap: 8 }}><Tarjetas es={es} activo="LIC-0412" /></div>
          <div style={panel}><Bq B={detalleLic(L, false)} /></div>
        </div>) : <div style={{ ...col, gap: 8 }}><Tarjetas es={es} /></div>}
    </div>);
}
function Rechazar({ es, desk }: Ctx) {
  const L = { E2: (a: string, b: string) => dosIdiomas(es, a, b) };
  const E2 = L.E2;
  return (
    <div style={{ ...col, maxWidth: 760 }}>
      <A.ReasonConfirm {...hojaEt(E2)} desk={desk} eyebrow={L.E2("RECHAZAR LICENCIA · LIC-0412", "REJECT LICENSE · LIC-0412")} title={L.E2("Rechazar la licencia de Mercado La Quisqueya", "Reject La Quisqueya Market’s license")} sub={L.E2("El negocio ve el motivo y puede subir otra. Mientras tanto, su alcohol sigue pausado.", "The business sees the reason and can upload another. Meanwhile, its alcohol stays paused.")} onBack={nada} backLabel={L.E2("Volver", "Back")}
        warning={L.E2("No se puede deshacer: el negocio tendrá que subir el documento otra vez.", "This can’t be undone: the business will have to upload the document again.")}
        choices={[{ label: L.E2("MOTIVO", "REASON"), items: [{ label: L.E2("No aparece en el registro del PLCB", "Not in the PLCB registry"), on: true, onClick: nada }, { label: L.E2("El documento no se lee", "The document is unreadable"), on: false, onClick: nada }, { label: L.E2("Está vencida", "It is expired"), on: false, onClick: nada }, { label: L.E2("El nombre no coincide con el negocio", "The name does not match the business"), on: false, onClick: nada }] }]}
        templates={[{ label: L.E2("Plantilla: no aparece", "Template: not found"), on: false, onClick: nada }, { label: L.E2("Plantilla: no se lee", "Template: unreadable"), on: false, onClick: nada }]} templatesLabel={L.E2("PLANTILLAS", "TEMPLATES")}
        reasonLabel={L.E2("MOTIVO PARA EL NEGOCIO", "REASON FOR THE BUSINESS")} reason={L.E2("No encontramos el LID 70231 en el registro del PLCB. Revisa el número y vuelve a subir el documento.", "We could not find LID 70231 in the PLCB registry. Check the number and upload the document again.")} onReason={nada}
        cta={L.E2("Rechazar y avisar", "Reject and notify")} danger onConfirm={nada} />
    </div>);
}

/* ── Colas › Alcohol (alc) ── */
function ColaAlc({ es, desk }: Ctx) {
  const L = { E2: (a: string, b: string) => dosIdiomas(es, a, b) };
  const filas: [string, string, string, string, string, string][] = [
    ["ALC-118", L.E2("Menor que reintenta", "Under-21 retry"), "Pedro Núñez", L.E2("Declaró menor el 12 dic y volvió a declarar otra edad 3 h después", "Declared under 21 on Dec 12 and declared a different age 3 h later"), L.E2("ALTA", "HIGH"), "danger"],
    ["ALC-117", L.E2("Devoluciones repetidas", "Repeated returns"), "Luis Rosario", L.E2("3 pedidos devueltos por falta de ID en 90 días", "3 orders returned for no ID in 90 days"), L.E2("MEDIA", "MEDIUM"), "pro"],
    ["ALC-115", L.E2("Revisión sospechosa", "Suspicious check"), "Junior Almonte", L.E2("14 revisiones «ok» en menos de 20 s cada una", "14 “ok” checks in under 20 s each"), L.E2("MEDIA", "MEDIUM"), "pro"],
    ["ALC-112", L.E2("Licencia por vencer con ventas", "Expiring license with sales"), "Restaurante El Rincón", L.E2("Vence en 21 días y vendió 40 pedidos con alcohol esta semana", "Expires in 21 days and sold 40 alcohol orders this week"), L.E2("BAJA", "LOW"), "neutral"],
    ["ALC-109", L.E2("Constancia RAMP vencida", "Expired RAMP certificate"), "Kelvin Báez", L.E2("Hizo una entrega con alcohol con la constancia vencida", "Made an alcohol delivery with an expired certificate"), L.E2("ALTA", "HIGH"), "danger"]];
  return (
    <div style={col}>
      <Bq h1={desk ? 26 : 22} B={[{ type: "head", eye: L.E2("OPERACIÓN · COLAS", "OPERATIONS · QUEUES"), t: L.E2("Cola de alcohol", "Alcohol queue"), s: L.E2("Lo que el sistema marcó solo: menores que reintentan, devoluciones repetidas, revisiones raras y licencias por vencer.", "What the system flagged on its own: under-21 retries, repeated returns, odd checks and expiring licenses.") }, chips([[L.E2("Abiertas · 5", "Open · 5"), true], [L.E2("Mías · 0", "Mine · 0"), false], [L.E2("Resueltas", "Resolved"), false]])]} />
      {desk
        ? tabla("92px minmax(0,1.2fr) minmax(0,1fr) minmax(0,2.4fr) 90px 120px", [L.E2("CASO", "CASE"), L.E2("QUÉ PASÓ", "WHAT HAPPENED"), L.E2("QUIÉN", "WHO"), L.E2("DETALLE", "DETAIL"), L.E2("PRIORIDAD", "PRIORITY"), ""],
          filas.map(([id, q, quien, d, pr, tn]) => ({ key: id, cells: [{ text: id }, { text: q, bold: true }, { text: quien }, { text: d }, { tag: pr, tone: tn }, { text: L.E2("Tomar", "Take") }] })), L.E2("1–5 de 5", "1–5 of 5"))
        : <Bq B={[{ type: "rows", items: filas.map(([id, q, quien, d, pr, tn]): Fila => ({ key: id, icon: tn === "danger" ? "warning" : "shield", t: `${q} · ${quien}`, s: `${id} · ${d}`, tag: pr, tone: tn, compact: true, chev: true, onClick: nada })) }]} />}
      <A.AdminNote tone="info" icon="info">{L.E2("Un menor que declara otra edad abre un caso. Tres devoluciones por ID en 90 días abren otro y permiten quitar el alcohol a esa cuenta, con motivo y apelación.", "An under-21 who declares another age opens a case. Three returns for no ID in 90 days open another and allow removing alcohol from that account, with a reason and appeal.")}</A.AdminNote>
    </div>);
}

/* ── Negocio 360 › Lo que vende › Alcohol ── */
function N360({ es, desk }: Ctx) {
  const L = { E2: (a: string, b: string) => dosIdiomas(es, a, b) };
  return (
    <div style={col}>
      <Bq h1={desk ? 26 : 22} B={[{ type: "head", onBack: nada, eye: L.E2("NEGOCIOS · HAZLETON · MERCADOS", "BUSINESSES · HAZLETON · MARKETS"), t: "Mercado La Quisqueya", s: L.E2("Negocio 360 · Lo que vende · Alcohol", "Business 360 · What it sells · Alcohol") },
        { type: "utabs", wrap: true, items: [[L.E2("Resumen", "Summary"), "home", false], [L.E2("Lo que vende", "What it sells"), "bag", true], [L.E2("Dinero", "Money"), "wallet", false], [L.E2("Equipo", "Team"), "users", false]].map(([l, icon, on]) => ({ l: l as string, icon: icon as string, on: on as boolean, onClick: nada })) }]} />
      <A.AdminNote tone="ok" icon="check">{L.E2("Vende alcohol por la app: licencia verificada hasta el 30 jun 2027.", "Sells alcohol through the app: license verified until Jun 30, 2027.")}</A.AdminNote>
      <A.AdminList label={L.E2("LICENCIA Y REGLAS", "LICENSE AND RULES")} columns={desk ? "repeat(2,minmax(0,1fr))" : undefined} rows={[
        { key: "l", icon: "verified", title: "LID 70231", sub: L.E2("Mercado con vino y licor · cerveza y vino", "Market with wine and liquor · beer and wine"), tag: L.E2("VERIFICADA", "VERIFIED"), tone: "signal", chevron: true, onClick: nada },
        { key: "rv", icon: "ban", title: L.E2("Revocar la licencia verificada", "Revoke the verified license"), sub: L.E2("Con motivo; el alcohol del negocio queda pausado.", "With a reason; the business’s alcohol is paused."), chevron: true, onClick: nada },
        { key: "r", icon: "scale", title: L.E2("Regla de Mercado · versión 3", "Market rule · version 3"), sub: L.E2("9 AM a 11 PM · 2 six-packs · 2 botellas de vino", "9 AM to 11 PM · 2 six-packs · 2 wine bottles"), tag: L.E2("SIN CONFIRMAR", "UNCONFIRMED"), tone: "pro", chevron: true, onClick: nada },
        { key: "v", icon: "drink", title: L.E2("Vende alcohol", "Sells alcohol"), sub: L.E2("Lo enciende el negocio en su panel.", "The business turns it on in its panel."), toggle: true, onToggle: nada },
        { key: "p", icon: "bag", title: L.E2("Para recoger", "Pickup"), toggle: true, onToggle: nada },
        { key: "t", icon: "truck", title: L.E2("Entrega con su equipo", "Delivery with its own team"), toggle: true, onToggle: nada },
        { key: "d", icon: "truck", title: L.E2("DoorDash puede llevarlo (drive_ok)", "DoorDash can carry it (drive_ok)"), sub: L.E2("Apagado: falta la adenda de alcohol de DoorDash.", "Off: DoorDash’s alcohol addendum is missing."), toggle: false, onToggle: nada },
        { key: "u", icon: "truck", title: L.E2("Uber puede llevarlo (uber_ok)", "Uber can carry it (uber_ok)"), sub: L.E2("Apagado.", "Off."), toggle: false, onToggle: nada }]} />
      <Bq B={[{ type: "group", k: L.E2("LO QUE VENDE CON ALCOHOL", "WHAT IT SELLS WITH ALCOHOL") },
        { type: "rows", cols: desk ? "repeat(2,minmax(0,1fr))" : undefined, items: [{ key: "a", icon: "drink", t: "Cerveza Presidente · 6 pack", s: L.E2("Cerveza · 6 × 355 ml · 5 %", "Beer · 6 × 355 ml · 5%"), tag: "21+", tone: "ink", compact: true, chev: false, acts: [{ l: L.E2("Pausar este artículo", "Pause this item"), v: "secondary", onClick: nada }] }, { key: "b", icon: "drink", t: L.E2("Vino tinto Malbec · 750 ml", "Malbec red wine · 750 ml"), s: L.E2("Vino · 1 × 750 ml · 13.5 %", "Wine · 1 × 750 ml · 13.5%"), tag: "21+", tone: "ink", compact: true, chev: false, acts: [{ l: L.E2("Pausar este artículo", "Pause this item"), v: "secondary", onClick: nada }] }] },
        { type: "acts", items: [{ l: L.E2("Pausar la venta de alcohol de este negocio", "Pause this business’s alcohol sales"), v: "secondary", icon: "ban", onClick: nada }] }]} />
      <div className="rounded-card border border-line bg-white"><A.AuditLog rows={[
        { key: "1", who: "Ana Rivas", initials: "AR", action: L.E2("Verificó la licencia", "Verified the license"), why: L.E2("Coincide con el registro del PLCB", "Matches the PLCB registry"), when: L.E2("2 dic", "Dec 2"), section: "LID 70231" },
        { key: "2", who: "Carmen Ureña", initials: "CU", action: L.E2("Encendió «Vende alcohol»", "Turned on “Sells alcohol”"), before: L.E2("apagado", "off"), after: L.E2("encendido", "on"), when: L.E2("3 dic", "Dec 3"), section: L.E2("panel del negocio", "business panel") }]} /></div>
    </div>);
}
function Pausar({ es, desk }: Ctx) {
  const L = { E2: (a: string, b: string) => dosIdiomas(es, a, b) };
  const E2 = L.E2;
  return (
    <div style={{ ...col, maxWidth: 760 }}>
      <A.ReasonConfirm {...hojaEt(E2)} desk={desk} eyebrow={L.E2("PAUSAR ALCOHOL", "PAUSE ALCOHOL")} title={L.E2("Pausar el alcohol de Mercado La Quisqueya", "Pause La Quisqueya Market’s alcohol")} sub={L.E2("Los artículos con alcohol dejan de mostrarse y de venderse. Los pedidos que ya van en camino terminan su entrega.", "Alcohol items stop showing and selling. Orders already on the way finish their delivery.")} onBack={nada} backLabel={L.E2("Volver", "Back")}
        warning={L.E2("El negocio recibe un aviso con este motivo.", "The business receives a notice with this reason.")}
        choices={[{ label: L.E2("MOTIVO", "REASON"), items: [{ label: L.E2("Queja de un cliente", "Customer complaint"), on: true, onClick: nada }, { label: L.E2("Revisión en curso de la licencia", "License under review"), on: false, onClick: nada }, { label: L.E2("Pedido del PLCB", "PLCB request"), on: false, onClick: nada }] }]}
        reasonLabel={L.E2("EXPLICACIÓN", "EXPLANATION")} reason="" onReason={nada} placeholder={L.E2("Escríbelo como se lo dirías al negocio.", "Write it the way you would tell the business.")}
        cta={L.E2("Pausar alcohol", "Pause alcohol")} danger disabled onConfirm={nada} />
    </div>);
}

/* ── Catálogo › Alcohol › Reglas ── */
function Reglas({ es, desk }: Ctx) {
  const L = { E2: (a: string, b: string) => dosIdiomas(es, a, b) };
  const filas: [string, string, string, string, string, string, string][] = [
    [L.E2("Restaurante", "Restaurant"), L.E2("11 AM a 12 AM", "11 AM to 12 AM"), L.E2("Cerveza 4 · vino 2", "Beer 4 · wine 2"), L.E2("No entrega", "No delivery"), "v1", L.E2("SIN CONFIRMAR", "UNCONFIRMED"), "pro"],
    [L.E2("Cerveza para llevar", "Beer to go"), L.E2("9 AM a 11 PM", "9 AM to 11 PM"), L.E2("Cerveza 2 six-packs", "Beer 2 six-packs"), L.E2("Pickup y equipo", "Pickup and team"), "v2", L.E2("SIN CONFIRMAR", "UNCONFIRMED"), "pro"],
    [L.E2("Mercado con vino y licor", "Market with wine and liquor"), L.E2("9 AM a 11 PM", "9 AM to 11 PM"), L.E2("Cerveza 2 six-packs · vino 2", "Beer 2 six-packs · wine 2"), L.E2("Pickup y equipo", "Pickup and team"), "v3", L.E2("SIN CONFIRMAR", "UNCONFIRMED"), "pro"],
    [L.E2("Mercado · licor", "Market · liquor"), "—", L.E2("Licor 0", "Liquor 0"), L.E2("Solo en tienda", "In store only"), "v1", L.E2("CONFIRMADA", "CONFIRMED"), "signal"]];
  return (
    <div style={col}>
      <Bq h1={desk ? 26 : 22} B={[{ type: "head", eye: L.E2("CONTENIDO Y OFERTA · CATÁLOGO · ALCOHOL", "CONTENT AND OFFER · CATALOG · ALCOHOL"), t: L.E2("Reglas de alcohol", "Alcohol rules"), s: L.E2("Horas, límites y qué se entrega, por tipo de licencia. Cada cambio es una versión nueva con motivo; los pedidos ya pagados guardan la regla con la que se vendieron.", "Hours, limits and what is delivered, by license type. Every change is a new version with a reason; orders already paid keep the rule they were sold under."), act: { l: L.E2("Nueva versión", "New version"), icon: "plus", onClick: nada } },
        chips([[L.E2("Reglas", "Rules"), true], [L.E2("Direcciones prohibidas", "Prohibited addresses"), false]])]} />
      <A.AdminNote tone="warn" icon="warning">{L.E2("Estos valores son de fábrica y no están confirmados por el abogado. Ninguna regla se enciende en producción sin esa confirmación.", "These values are factory defaults and are not confirmed by the lawyer. No rule goes live in production without that confirmation.")}</A.AdminNote>
      {desk
        ? tabla("minmax(0,1.5fr) minmax(0,1fr) minmax(0,1.6fr) minmax(0,1.1fr) 70px 150px", [L.E2("TIPO DE LICENCIA", "LICENSE TYPE"), L.E2("HORAS", "HOURS"), L.E2("LÍMITES POR PEDIDO", "LIMITS PER ORDER"), L.E2("SE ENTREGA", "DELIVERED"), L.E2("VERSIÓN", "VERSION"), L.E2("ABOGADO", "LAWYER")],
          filas.map(([t, h, l, e, v, tag, tn]) => ({ key: t, cells: [{ text: t, bold: true }, { text: h }, { text: l }, { text: e }, { text: v }, { tag, tone: tn }] })), L.E2("1–4 de 4", "1–4 of 4"))
        : <Bq B={[{ type: "rows", items: filas.map(([t, h, l, e, v, tag, tn]): Fila => ({ key: t, icon: "scale", t, s: `${h} · ${l} · ${e}`, m: v, tag, tone: tn, compact: true, chev: true, onClick: nada })) }]} />}
      <Bq B={[{ type: "acts", items: [{ l: L.E2("Nueva versión de una regla", "New rule version"), v: "primary", icon: "plus", onClick: nada }] }, { type: "group", k: L.E2("ÚLTIMOS CAMBIOS", "LATEST CHANGES") }]} />
      <div className="rounded-card border border-line bg-white"><A.AuditLog rows={[
        { key: "1", who: "Ana Rivas", initials: "AR", action: L.E2("Nueva versión de la regla de Mercado", "New version of the Market rule"), before: L.E2("v2 · 2 six-packs", "v2 · 2 six-packs"), after: L.E2("v3 · 2 six-packs y 2 vinos", "v3 · 2 six-packs and 2 wines"), why: L.E2("Se añadió el vino con su permiso", "Wine added with its permit"), when: L.E2("10 dic", "Dec 10"), section: L.E2("reglas de alcohol", "alcohol rules") }]} /></div>
    </div>);
}

/* ── Catálogo › Alcohol › Direcciones prohibidas (por código postal, sin mapa) ── */
function Direcciones({ es, desk }: Ctx) {
  const L = { E2: (a: string, b: string) => dosIdiomas(es, a, b) };
  const filas: [string, string, string, string][] = [["18201", "Hazleton", L.E2("Zona escolar", "School zone"), L.E2("2 dic · Ana Rivas", "Dec 2 · Ana Rivas")], ["18202", "Hazleton", L.E2("Campus", "Campus"), L.E2("2 dic · Ana Rivas", "Dec 2 · Ana Rivas")], ["18702", "Wilkes-Barre", L.E2("Zona seca del municipio", "Municipal dry zone"), L.E2("4 dic · Luis P.", "Dec 4 · Luis P.")]];
  return (
    <div style={col}>
      <Bq h1={desk ? 26 : 22} B={[{ type: "head", eye: L.E2("CONTENIDO Y OFERTA · CATÁLOGO · ALCOHOL", "CONTENT AND OFFER · CATALOG · ALCOHOL"), t: L.E2("Direcciones prohibidas", "Prohibited addresses"), s: L.E2("Códigos postales a los que no se entrega alcohol. Si el cliente cambia la dirección a uno de ellos después de pagar, el pedido no sale.", "ZIP codes where alcohol is not delivered. If the customer changes the address to one of them after paying, the order does not go out.") },
        chips([[L.E2("Reglas", "Rules"), false], [L.E2("Direcciones prohibidas", "Prohibited addresses"), true]])]} />
      {desk
        ? tabla("minmax(0,.8fr) minmax(0,1fr) minmax(0,1.4fr) minmax(0,1.2fr) 120px", [L.E2("CÓDIGO POSTAL", "ZIP CODE"), L.E2("CIUDAD", "CITY"), L.E2("MOTIVO", "REASON"), L.E2("ALTA", "ADDED"), ""], filas.map(([z, c, m, a]) => ({ key: z, cells: [{ text: z, bold: true }, { text: c }, { text: m }, { text: a }, { text: L.E2("Retirar", "Remove") }] })), L.E2("1–3 de 3", "1–3 of 3"))
        : <Bq B={[{ type: "rows", items: filas.map(([z, c, m, a]): Fila => ({ key: z, icon: "ban", t: `${z} · ${c}`, s: `${m} · ${a}`, compact: true, chev: false, acts: [{ l: L.E2("Retirar", "Remove"), v: "secondary", onClick: nada }] })) }]} />}
      <Bq B={[{ type: "group", k: L.E2("AGREGAR UNA ZONA", "ADD A ZONE") },
        { type: "field", k: L.E2("CÓDIGO POSTAL", "ZIP CODE"), val: "18201", onChange: nada, im: "numeric", max: 5 },
        { type: "field", k: L.E2("MOTIVO", "REASON"), val: "", onChange: nada, ph: L.E2("Por ejemplo: zona escolar.", "For example: school zone."), max: 80 },
        { type: "acts", items: [{ l: L.E2("Agregar con motivo", "Add with a reason"), v: "primary", icon: "plus", off: true, onClick: nada }] },
        { type: "note", tone: "info", icon: "info", t: L.E2("Por ahora se prohíbe por código postal. Las zonas dibujadas en un mapa vendrán después.", "For now zones are prohibited by ZIP code. Zones drawn on a map come later.") }]} />
    </div>);
}

/* ── Sistema › Interruptores ── */
function Interruptores({ es, desk }: Ctx) {
  const L = { E2: (a: string, b: string) => dosIdiomas(es, a, b) };
  const sw = (key: string, icon: string, t: string, s: string): Fila => ({ key, icon, t, s, compact: true, tgOn: false, onTg: nada });
  return (
    <div style={col}>
      <Bq h1={desk ? 26 : 22} B={[{ type: "head", eye: L.E2("SISTEMA · INTERRUPTORES", "SYSTEM · SWITCHES"), t: L.E2("Alcohol", "Alcohol"), s: L.E2("Cuatro interruptores por ciudad. Todos nacen apagados.", "Four switches per city. All start off.") },
        chips([["Hazleton", true], ["Allentown", false], ["Wilkes-Barre", false], ["Scranton", false], ["Reading", false]], L.E2("CIUDAD", "CITY")),
        { type: "rows", k: L.E2("HAZLETON", "HAZLETON"), cols: desk ? "repeat(2,minmax(0,1fr))" : undefined, items: [
          sw("v", "drink", "alcohol.venta", L.E2("Los negocios con licencia pueden vender.", "Licensed businesses can sell.")),
          sw("e", "truck", "alcohol.entrega", L.E2("Entrega con el equipo del negocio.", "Delivery with the business’s own team.")),
          sw("d", "truck", "alcohol.drive", L.E2("DoorDash lleva alcohol. Necesita la adenda firmada.", "DoorDash carries alcohol. Needs the signed addendum.")),
          { key: "n", icon: "drink", t: "alcohol.noche", s: L.E2("Botellas con la mesa: viene después de abrir.", "Bottles with the table: comes after opening."), tag: L.E2("LUEGO", "LATER"), tone: "neutral", compact: true, chev: false }] },
        { type: "rows", k: L.E2("PRODUCCIÓN", "PRODUCTION"), items: [{ key: "c", icon: "lock", t: L.E2("Candado de producción", "Production lock"), s: L.E2("Cerrado. Se ve aquí y no se toca desde ninguna pantalla.", "Closed. Shown here and not touchable from any screen."), tag: L.E2("CERRADO", "CLOSED"), tone: "danger", compact: true, chev: false }] },
        { type: "note", tone: "info", icon: "info", t: L.E2("Con el interruptor apagado, el alcohol no se muestra ni se vende en esa ciudad, aunque el negocio tenga licencia vigente.", "With the switch off, alcohol is not shown or sold in that city, even if the business has a current license.") }]} />
    </div>);
}

/* ── Transacciones › filtro «con alcohol» ── */
function Transacciones({ es, desk }: Ctx) {
  const L = { E2: (a: string, b: string) => dosIdiomas(es, a, b) };
  const filas: [string, string, string, string, string, string, string, string][] = [
    ["M-2041", "Mercado La Quisqueya", "LID 70231", L.E2("Sin ID", "No ID"), "danger", L.E2("Mercado La Quisqueya", "La Quisqueya Market"), `${usd(2407)}`, L.E2(`−${usd(1200)}`, `−${usd(1200)}`)],
    ["M-2039", "Mercado La Quisqueya", "LID 70231", L.E2("OK", "OK"), "signal", L.E2("Mercado La Quisqueya", "La Quisqueya Market"), `${usd(1850)}`, "—"],
    ["M-2036", "Mercado La Quisqueya", "LID 70231", L.E2("OK", "OK"), "signal", L.E2("Mercado La Quisqueya", "La Quisqueya Market"), `${usd(3600)}`, "—"]];
  return (
    <div style={col}>
      <Bq h1={desk ? 26 : 22} B={[{ type: "head", eye: L.E2("DINERO · TRANSACCIONES", "MONEY · TRANSACTIONS"), t: L.E2("Transacciones", "Transactions"), s: L.E2("Con el filtro «con alcohol»: la licencia con que se vendió, la revisión de identificación y a nombre de quién salió el cobro.", "With the “with alcohol” filter: the license it was sold under, the ID check and in whose name it was charged.") },
        chips([[L.E2("Todas", "All"), false], [L.E2("Con alcohol · 31", "With alcohol · 31"), true], [L.E2("Devueltas por ID · 2", "Returned for ID · 2"), false]])]} />
      {desk
        ? tabla("84px minmax(0,1.3fr) 100px 110px minmax(0,1.3fr) 90px 90px", [L.E2("PEDIDO", "ORDER"), L.E2("NEGOCIO", "BUSINESS"), L.E2("LICENCIA", "LICENSE"), L.E2("REVISIÓN DE ID", "ID CHECK"), L.E2("COBRADO A NOMBRE DE", "CHARGED IN THE NAME OF"), L.E2("COBRADO", "CHARGED"), L.E2("DEVUELTO", "REFUNDED")],
          filas.map(([id, n, l, r, tn, q, c, d]) => ({ key: id, cells: [{ text: id, bold: true }, { text: n }, { text: l }, { tag: r, tone: tn }, { text: q }, { text: c }, { text: d }] })), L.E2("1–3 de 31", "1–3 of 31"))
        : <Bq B={[{ type: "rows", items: filas.map(([id, n, l, r, tn, q, c, d]): Fila => ({ key: id, icon: "card", t: `${id} · ${n}`, s: `${l} · ${L.E2("cobrado a nombre de", "charged in the name of")} ${q} · ${c}${d === "—" ? "" : ` · ${d}`}`, tag: r, tone: tn, compact: true, chev: true, onClick: nada })) }]} />}
      <Bq B={[{ type: "group", k: L.E2("M-2041 · DETALLE", "M-2041 · DETAIL") }]} />
      <div style={{ display: "grid", gridTemplateColumns: desk ? "minmax(0,1fr) minmax(0,1fr)" : "minmax(0,1fr)", gap: 14, alignItems: "start" }}>
        <Bq B={[{ type: "kv", cols: 2, items: [{ k: L.E2("LICENCIA CON QUE SE VENDIÓ", "LICENSE IT WAS SOLD UNDER"), v: "LID 70231" }, { k: L.E2("REGLA", "RULE"), v: L.E2("Mercado · v3", "Market · v3") }, { k: L.E2("REVISIÓN DE ID", "ID CHECK"), v: L.E2("Sin ID · Junior Almonte · 7:21 PM", "No ID · Junior Almonte · 7:21 PM"), fg: "var(--tl-danger)" }, { k: L.E2("COBRO A NOMBRE DE", "CHARGE IN THE NAME OF"), v: "Mercado La Quisqueya" }] },
          { type: "note", tone: "info", icon: "info", t: L.E2("Se devolvió la cerveza que volvió cerrada. La comisión de To’Latino sobre ella no se cobró.", "The beer that came back sealed was refunded. To’Latino’s commission on it was not charged.") }]} />
        <div className="rounded-card border border-line bg-white"><A.AuditLog rows={[
          { key: "1", who: L.E2("Sistema", "System"), initials: "S", action: L.E2("Revisión de identificación: sin ID", "ID check: no ID"), when: "7:21 PM", section: "M-2041" },
          { key: "2", who: L.E2("Sistema", "System"), initials: "S", action: L.E2("Pedido devuelto a la tienda", "Order returned to the store"), after: L.E2("Devuelto", "Returned"), when: "7:48 PM", section: "M-2041" },
          { key: "3", who: L.E2("Sistema", "System"), initials: "S", action: L.E2("Devolución parcial al cliente", "Partial refund to the customer"), after: `${usd(1200)}`, when: "7:48 PM", section: "M-2041" }]} /></div>
      </div>
    </div>);
}

/* ── Repartidores › constancias RAMP ── */
function RampAdmin({ es, desk }: Ctx) {
  const L = { E2: (a: string, b: string) => dosIdiomas(es, a, b) };
  const filas: [string, string, string, string, string, string][] = [
    ["Kelvin Báez", "Mercado La Quisqueya", L.E2("25 dic 2026", "Dec 25, 2026"), L.E2("VENCE EN 12 DÍAS", "EXPIRES IN 12 DAYS"), "pro", L.E2("Hazleton", "Hazleton")],
    ["Daniela Reyes", "Mercado La Quisqueya", "—", L.E2("SIN CONSTANCIA", "NO CERTIFICATE"), "danger", "Hazleton"],
    ["Junior Almonte", "Mercado La Quisqueya", L.E2("14 sep 2027", "Sep 14, 2027"), L.E2("VIGENTE", "CURRENT"), "signal", "Hazleton"]];
  return (
    <div style={col}>
      <Bq h1={desk ? 26 : 22} B={[{ type: "head", eye: L.E2("OPERACIÓN · REPARTIDORES", "OPERATIONS · DRIVERS"), t: L.E2("Constancias RAMP", "RAMP certificates"), s: L.E2("Las suben los negocios por cada repartidor. Sin una constancia vigente aprobada, no se ofrecen pedidos con alcohol.", "Businesses upload them for each driver. Without a current approved certificate, alcohol orders are not offered.") },
        chips([[L.E2("Por revisar · 2", "To review · 2"), true], [L.E2("Por vencer · 1", "Expiring · 1"), false], [L.E2("Todas", "All"), false]])]} />
      <A.QueueCard icon="verified" state="soon" title={L.E2("Constancia RAMP · Kelvin Báez", "RAMP certificate · Kelvin Báez")} sub={L.E2("RAMP-0031 · Mercado La Quisqueya · renovación subida hoy", "RAMP-0031 · La Quisqueya Market · renewal uploaded today")} meta="RAMP" who={L.E2("Sube el negocio", "Uploaded by the business")} sla={L.E2("VENCE EN 22 H", "DUE IN 22 H")} wide={desk} columns={desk ? "40px minmax(0,1.6fr) minmax(0,1fr) auto" : "40px minmax(0,1fr) auto"} onClick={nada} />
      {desk
        ? tabla("minmax(0,1.2fr) minmax(0,1.4fr) minmax(0,1fr) 170px minmax(0,.8fr) 180px", [L.E2("REPARTIDOR", "DRIVER"), L.E2("NEGOCIO", "BUSINESS"), L.E2("VENCE", "EXPIRES"), L.E2("ESTADO", "STATUS"), L.E2("CIUDAD", "CITY"), ""], filas.map(([n, b, v, tag, tn, c]) => ({ key: n, cells: [{ text: n, bold: true }, { text: b }, { text: v }, { tag, tone: tn }, { text: c }, { text: tn === "signal" ? L.E2("Ver", "View") : L.E2("Aprobar · Rechazar", "Approve · Reject") }] })), L.E2("1–3 de 3", "1–3 of 3"))
        : <Bq B={[{ type: "rows", items: filas.map(([n, b, v, tag, tn]): Fila => ({ key: n, icon: "truck", t: n, s: `${b} · ${v}`, tag, tone: tn, compact: true, chev: false, acts: tn === "signal" ? undefined : [{ l: L.E2("Aprobar", "Approve"), v: "primary", onClick: nada }, { l: L.E2("Rechazar", "Reject"), v: "secondary", onClick: nada }] })) }]} />}
    </div>);
}

/* ── Usuario 360 ── */
function U360({ es, desk }: Ctx) {
  const L = { E2: (a: string, b: string) => dosIdiomas(es, a, b) };
  return (
    <div style={col}>
      <Bq h1={desk ? 26 : 22} B={[{ type: "head", onBack: nada, eye: L.E2("USUARIOS · HAZLETON", "USERS · HAZLETON"), t: "Luis Rosario", s: L.E2("Usuario 360 · Alcohol", "User 360 · Alcohol") },
        { type: "note", tone: "ink", icon: "lock", t: L.E2("Aquí se ve el resultado y la fecha de cada declaración de edad. La fecha de nacimiento no existe en ningún lugar: nunca se guardó.", "Here you see the result and date of each age declaration. The date of birth exists nowhere: it was never kept.") },
        { type: "rows", k: L.E2("DECLARACIONES DE EDAD", "AGE DECLARATIONS"), cols: desk ? "repeat(2,minmax(0,1fr))" : undefined, items: [
          { key: "1", icon: "shield", t: L.E2("21 o más", "21 or older"), s: L.E2("Al pagar · 13 dic 2026 · 6:40 PM", "At checkout · Dec 13, 2026 · 6:40 PM"), tag: "OK", tone: "signal", compact: true, chev: false },
          { key: "2", icon: "shield", t: L.E2("21 o más", "21 or older"), s: L.E2("Al pagar · 2 oct 2026 · 8:12 PM", "At checkout · Oct 2, 2026 · 8:12 PM"), tag: "OK", tone: "signal", compact: true, chev: false }] },
        { type: "rows", k: L.E2("DEVOLUCIONES POR FALTA DE ID · 90 DÍAS", "RETURNS FOR NO ID · 90 DAYS"), cols: desk ? "repeat(2,minmax(0,1fr))" : undefined, items: [
          { key: "a", icon: "ban", t: "M-2041", s: L.E2("13 dic · Sin ID · Mercado La Quisqueya", "Dec 13 · No ID · La Quisqueya Market"), tag: L.E2("DEVUELTO", "RETURNED"), tone: "danger", compact: true, chev: true, onClick: nada },
          { key: "b", icon: "ban", t: "M-1988", s: L.E2("29 nov · La foto no coincide · Colmado Santo Domingo", "Nov 29 · Photo does not match · Santo Domingo Colmado"), tag: L.E2("DEVUELTO", "RETURNED"), tone: "danger", compact: true, chev: true, onClick: nada },
          { key: "c", icon: "ban", t: "M-1941", s: L.E2("18 nov · Sin ID · Mercado La Quisqueya", "Nov 18 · No ID · La Quisqueya Market"), tag: L.E2("DEVUELTO", "RETURNED"), tone: "danger", compact: true, chev: true, onClick: nada }] },
        { type: "note", tone: "warn", icon: "warning", t: L.E2("Tres devoluciones en 90 días abrieron el caso ALC-117. Puedes quitarle el alcohol a esta cuenta, con motivo; la persona puede apelar.", "Three returns in 90 days opened case ALC-117. You can remove alcohol from this account, with a reason; the person can appeal."), cta: L.E2("Ver el caso", "See the case"), onCta: nada },
        { type: "acts", items: [{ l: L.E2("Quitar el alcohol a esta cuenta", "Remove alcohol from this account"), v: "secondary", icon: "ban", onClick: nada }] }]} />
    </div>);
}

/* ── Integraciones › DoorDash ── */
function DoorDash({ es, desk }: Ctx) {
  const L = { E2: (a: string, b: string) => dosIdiomas(es, a, b) };
  return (
    <div style={col}>
      <Bq h1={desk ? 26 : 22} B={[{ type: "head", onBack: nada, eye: L.E2("SISTEMA · INTEGRACIONES", "SYSTEM · INTEGRATIONS"), t: "DoorDash Drive", s: L.E2("Adenda de alcohol", "Alcohol addendum") }]} />
      <A.AdminNote tone="warn" icon="lock">{L.E2("DoorDash no lleva alcohol de To’Latino todavía. Falta la adenda firmada: es un paso del fundador, en persona.", "DoorDash does not carry To’Latino alcohol yet. The signed addendum is missing: it is a founder step, in person.")}</A.AdminNote>
      <A.AdminList label={L.E2("ADENDA DE ALCOHOL", "ALCOHOL ADDENDUM")} columns={desk ? "repeat(2,minmax(0,1fr))" : undefined} rows={[
        { key: "r", icon: "folder", title: L.E2("Adenda registrada", "Addendum on file"), sub: L.E2("Aún no se pidió ni se firmó.", "Not requested or signed yet."), tag: L.E2("NO", "NO"), tone: "neutral" },
        { key: "f", icon: "calendar", title: L.E2("Fecha de la adenda", "Addendum date"), sub: "—", tag: L.E2("SIN FECHA", "NO DATE"), tone: "neutral" },
        { key: "s", icon: "truck", title: "alcohol.drive", sub: L.E2("Apagado en todas las ciudades.", "Off in all cities."), tag: L.E2("APAGADO", "OFF"), tone: "neutral" },
        { key: "c", icon: "shield", title: L.E2("El cliente consiente que DoorDash procese su ID", "The customer consents to DoorDash processing their ID"), sub: L.E2("Se pide al pagar cuando se encienda.", "Asked at checkout once it is turned on."), tag: L.E2("APAGADO", "OFF"), tone: "neutral" }]} />
    </div>);
}

/* ── Analítica ── */
function Analitica({ es, desk }: Ctx) {
  const L = { E2: (a: string, b: string) => dosIdiomas(es, a, b) };
  return (
    <div style={col}>
      <Bq h1={desk ? 26 : 22} B={[{ type: "head", eye: L.E2("SISTEMA · ANALÍTICA", "SYSTEM · ANALYTICS"), t: L.E2("Alcohol", "Alcohol"), s: L.E2("Últimos 7 días · Hazleton", "Last 7 days · Hazleton") }]} />
      <A.KpiRow columns={desk ? undefined : "repeat(2,minmax(0,1fr))"} items={[{ label: L.E2("PEDIDOS CON ALCOHOL", "ALCOHOL ORDERS"), value: "31", sub: L.E2("15 % de todos", "15% of all"), dark: true }, { label: L.E2("DEVUELTOS POR ID", "RETURNED FOR ID"), value: "6 %", sub: L.E2("2 de 31", "2 of 31"), subColor: "var(--tl-danger)" }, { label: L.E2("MENORES QUE INTENTAN", "UNDER-21 ATTEMPTS"), value: "4", sub: L.E2("1 reintentó", "1 retried") }, { label: L.E2("LICENCIAS POR VENCER", "LICENSES EXPIRING"), value: "2", sub: L.E2("próximos 30 días", "next 30 days") }]} />
      <div style={{ display: "grid", gridTemplateColumns: desk ? "repeat(2,minmax(0,1fr))" : "minmax(0,1fr)", gap: 14 }}>
        <A.BarChart label={L.E2("PEDIDOS CON ALCOHOL POR DÍA", "ALCOHOL ORDERS PER DAY")} value="31" height={110} note={L.E2("El viernes y el sábado concentran más de la mitad.", "Friday and Saturday hold more than half.")}
          bars={[[L.E2("L", "M"), 2], [L.E2("M", "T"), 2], [L.E2("M", "W"), 3], [L.E2("J", "T"), 4], [L.E2("V", "F"), 9], [L.E2("S", "S"), 8], [L.E2("D", "S"), 3]].map(([label, value]) => ({ label, value }))} />
        <A.HBars label={L.E2("POR QUÉ VOLVIERON", "WHY THEY CAME BACK")} help={L.E2("2 pedidos · 7 días", "2 orders · 7 days")} items={[{ label: L.E2("Sin ID", "No ID"), value: "1", width: 50 }, { label: L.E2("La foto o el nombre no coinciden", "Photo or name does not match"), value: "1", width: 50 }, { label: L.E2("Menor de 21", "Under 21"), value: "0", width: 0 }]} />
      </div>
      <A.AdminNote tone="info" icon="info">{L.E2("Las licencias vencidas ya se cuentan en la analítica de papeles; aquí se ven las que vencen pronto y tienen ventas.", "Expired licenses are already counted in the documents analytics; here you see those expiring soon that have sales.")}</A.AdminNote>
    </div>);
}

/* ── Triángulo §7.6: revocar licencia, pausar un artículo, nueva versión de reglas, quitar el alcohol a una cuenta ── */
const noEsp = (L: { E2: (a: string, b: string) => string }) => ({ placeholder: L.E2("Escríbelo como se lo dirías a la persona.", "Write it the way you would tell the person.") });
function Revocar({ es, desk }: Ctx) {
  const L = { E2: (a: string, b: string) => dosIdiomas(es, a, b) };
  const E2 = L.E2;
  return (
    <div style={{ ...col, maxWidth: 760 }}>
      <A.ReasonConfirm {...hojaEt(E2)} desk={desk} eyebrow={L.E2("REVOCAR LICENCIA · LID 70231", "REVOKE LICENSE · LID 70231")} title={L.E2("Revocar la licencia de Mercado La Quisqueya", "Revoke La Quisqueya Market’s license")} sub={L.E2("La licencia deja de valer y todo su alcohol se pausa. Para volver a vender tendrá que subir y verificar otra.", "The license stops counting and all its alcohol is paused. To sell again it must upload and verify another.")} onBack={nada} backLabel={L.E2("Volver", "Back")}
        warning={L.E2("Queda en la auditoría con tu nombre. El negocio recibe un aviso con este motivo.", "It goes into the audit trail with your name. The business receives a notice with this reason.")}
        choices={[{ label: L.E2("MOTIVO", "REASON"), items: [{ label: L.E2("El PLCB la canceló", "The PLCB cancelled it"), on: true, onClick: nada }, { label: L.E2("Se verificó por error", "Verified by mistake"), on: false, onClick: nada }, { label: L.E2("El negocio cambió de dueño", "The business changed owner"), on: false, onClick: nada }] }]}
        reasonLabel={L.E2("EXPLICACIÓN PARA EL NEGOCIO", "EXPLANATION FOR THE BUSINESS")} reason="" onReason={nada} {...noEsp(L)}
        cta={L.E2("Revocar y avisar", "Revoke and notify")} danger disabled onConfirm={nada} />
    </div>);
}
function PausarArticulo({ es, desk }: Ctx) {
  const L = { E2: (a: string, b: string) => dosIdiomas(es, a, b) };
  const E2 = L.E2;
  return (
    <div style={{ ...col, maxWidth: 760 }}>
      <A.ReasonConfirm {...hojaEt(E2)} desk={desk} eyebrow={L.E2("PAUSAR UN ARTÍCULO", "PAUSE AN ITEM")} title={L.E2("Pausar Cerveza Presidente · 6 pack", "Pause Cerveza Presidente · 6 pack")} sub={L.E2("Solo este artículo deja de mostrarse y venderse. El resto del alcohol de Mercado La Quisqueya sigue igual.", "Only this item stops showing and selling. The rest of La Quisqueya Market’s alcohol stays as is.")} onBack={nada} backLabel={L.E2("Volver", "Back")}
        warning={L.E2("El negocio recibe un aviso con este motivo.", "The business receives a notice with this reason.")}
        choices={[{ label: L.E2("MOTIVO", "REASON"), items: [{ label: L.E2("El contenido no coincide con la etiqueta", "Content does not match the label"), on: true, onClick: nada }, { label: L.E2("Queja de un cliente", "Customer complaint"), on: false, onClick: nada }, { label: L.E2("Producto retirado", "Product recalled"), on: false, onClick: nada }] }]}
        reasonLabel={L.E2("EXPLICACIÓN", "EXPLANATION")} reason="" onReason={nada} {...noEsp(L)}
        cta={L.E2("Pausar artículo", "Pause item")} danger disabled onConfirm={nada} />
    </div>);
}
function QuitarAlcohol({ es, desk }: Ctx) {
  const L = { E2: (a: string, b: string) => dosIdiomas(es, a, b) };
  const E2 = L.E2;
  return (
    <div style={{ ...col, maxWidth: 760 }}>
      <A.ReasonConfirm {...hojaEt(E2)} desk={desk} eyebrow={L.E2("QUITAR EL ALCOHOL · CUENTA DE YARITZA VARGAS", "REMOVE ALCOHOL · YARITZA VARGAS’S ACCOUNT")} title={L.E2("Quitar el alcohol a esta cuenta", "Remove alcohol from this account")} sub={L.E2("Esta cuenta ya no podrá pedir artículos con 21+. Lo demás de la cuenta sigue igual.", "This account will no longer be able to order 21+ items. Everything else on the account stays the same.")} onBack={nada} backLabel={L.E2("Volver", "Back")}
        warning={L.E2("La persona recibe un aviso con el motivo y puede apelar. Una persona del equipo revisa la apelación.", "The person receives a notice with the reason and can appeal. A team member reviews the appeal.")}
        choices={[{ label: L.E2("MOTIVO", "REASON"), items: [{ label: L.E2("Tres devoluciones por falta de ID en 90 días (ALC-117)", "Three returns for no ID in 90 days (ALC-117)"), on: true, onClick: nada }, { label: L.E2("Declaró 21+ siendo menor", "Declared 21+ while under 21"), on: false, onClick: nada }, { label: L.E2("Pidió para un menor", "Ordered for a minor"), on: false, onClick: nada }] }, { label: L.E2("APELACIÓN", "APPEAL"), items: [{ label: L.E2("Puede apelar desde su cuenta", "Can appeal from their account"), on: true, onClick: nada }, { label: L.E2("Sin apelación (solo por orden legal)", "No appeal (legal order only)"), on: false, onClick: nada }] }]}
        reasonLabel={L.E2("MOTIVO PARA LA PERSONA", "REASON FOR THE PERSON")} reason="" onReason={nada} {...noEsp(L)}
        cta={L.E2("Quitar alcohol y avisar", "Remove alcohol and notify")} danger disabled onConfirm={nada} />
    </div>);
}
function ReglaNueva({ es, desk }: Ctx) {
  const L = { E2: (a: string, b: string) => dosIdiomas(es, a, b) };
  return (
    <div style={col}>
      <Bq h1={desk ? 26 : 22} B={[{ type: "head", onBack: nada, eye: L.E2("CATÁLOGO · ALCOHOL · REGLAS", "CATALOG · ALCOHOL · RULES"), t: L.E2("Nueva versión · Mercado con vino y licor", "New version · Market with wine and liquor"), s: L.E2("Parte de la versión 3. Los pedidos ya pagados siguen con la regla con la que se vendieron.", "Starts from version 3. Orders already paid keep the rule they were sold under.") },
        { type: "field", k: L.E2("HORAS", "HOURS"), val: "9 AM - 11 PM", onChange: nada, max: 30 },
        { type: "field", k: L.E2("CERVEZA POR PEDIDO", "BEER PER ORDER"), val: "2", onChange: nada, im: "numeric", suf: L.E2("six-packs", "six-packs"), max: 2 },
        { type: "field", k: L.E2("VINO POR PEDIDO", "WINE PER ORDER"), val: "2", onChange: nada, im: "numeric", suf: L.E2("botellas", "bottles"), max: 2 },
        { type: "field", k: L.E2("MOTIVO DEL CAMBIO", "REASON FOR THE CHANGE"), val: "", onChange: nada, area: true, rows: 3, ph: L.E2("Qué cambia y por qué.", "What changes and why."), max: 240 },
        { type: "rows", k: L.E2("CONFIRMACIÓN LEGAL", "LEGAL CONFIRMATION"), items: [{ key: "ab", icon: "law", t: L.E2("Confirmado por el abogado", "Confirmed by the lawyer"), s: L.E2("Sin esta marca la versión queda «sin confirmar» y no se enciende en producción.", "Without this mark the version stays “unconfirmed” and does not go live in production."), compact: true, tgOn: false, onTg: nada }] },
        { type: "acts", items: [{ l: L.E2("Guardar versión 4", "Save version 4"), v: "primary", icon: "check", off: true, onClick: nada }, { l: L.E2("Cancelar", "Cancel"), v: "secondary", onClick: nada }] },
        { type: "note", tone: "info", icon: "info", t: L.E2("La versión guarda quién la hizo, el motivo y la marca del abogado. Nada se sobrescribe.", "The version keeps who made it, the reason and the lawyer mark. Nothing is overwritten.") }]} />
    </div>);
}

const mk = (id: string, grupo: string, es: string, en: string, que: string, v: (c: Ctx) => ReactNode): Pantalla => ({ id, donde: "admin", grupo, es, en, que, v });
export const ADMIN_ALC: Pantalla[] = [
  mk("adm-colas-licencias", "Colas", "Super Admin · Colas › Licencias de alcohol", "Super Admin · Queues › Alcohol licenses", "Verificar contra el registro del PLCB con paso doble; lista y detalle al lado.", (c) => <ColasLicencias {...c} />),
  mk("adm-licencia-rechazar", "Colas", "Super Admin · Rechazar una licencia con motivo", "Super Admin · Reject a license with a reason", "ReasonConfirm: el motivo que ve el negocio.", (c) => <Rechazar {...c} />),
  mk("adm-cola-alc", "Colas", "Super Admin · Colas › Alcohol (alc)", "Super Admin · Queues › Alcohol (alc)", "Menor que reintenta, devoluciones repetidas, revisiones sospechosas, licencia por vencer.", (c) => <ColaAlc {...c} />),
  mk("adm-n360-alcohol", "Negocio 360", "Super Admin · Negocio 360 › Alcohol", "Super Admin · Business 360 › Alcohol", "Licencia, reglas, drive_ok y uber_ok, y pausar la venta de ese negocio.", (c) => <N360 {...c} />),
  mk("adm-n360-pausar", "Negocio 360", "Super Admin · Pausar el alcohol de un negocio", "Super Admin · Pause a business’s alcohol", "ReasonConfirm con el motivo (se avisa al negocio).", (c) => <Pausar {...c} />),
  mk("adm-reglas", "Catálogo", "Super Admin · Catálogo › Alcohol › Reglas", "Super Admin · Catalog › Alcohol › Rules", "Horas, límites y entrega por tipo de licencia; versión nueva con motivo y marca del abogado.", (c) => <Reglas {...c} />),
  mk("adm-direcciones", "Catálogo", "Super Admin · Catálogo › Alcohol › Direcciones prohibidas", "Super Admin · Catalog › Alcohol › Prohibited addresses", "Altas y retiros por código postal, sin mapa.", (c) => <Direcciones {...c} />),
  mk("adm-interruptores", "Sistema", "Super Admin · Sistema › Interruptores de alcohol", "Super Admin · System › Alcohol switches", "Cuatro por ciudad, todos apagados; el candado de producción se ve y no se toca.", (c) => <Interruptores {...c} />),
  mk("adm-transacciones", "Dinero", "Super Admin · Transacciones con alcohol", "Super Admin · Alcohol transactions", "Licencia, revisión de ID y a nombre de quién salió el cobro.", (c) => <Transacciones {...c} />),
  mk("adm-ramp", "Repartidores", "Super Admin · Repartidores › constancias RAMP", "Super Admin · Drivers › RAMP certificates", "Aprobar o rechazar y la lista de las que vencen.", (c) => <RampAdmin {...c} />),
  mk("adm-usuario360", "Usuarios", "Super Admin · Usuario 360 › Alcohol", "Super Admin · User 360 › Alcohol", "Declaraciones de edad (resultado y fecha), devoluciones por ID y quitar alcohol a la cuenta.", (c) => <U360 {...c} />),
  mk("adm-licencia-revocar", "Negocio 360", "Super Admin · Revocar una licencia verificada", "Super Admin · Revoke a verified license", "ReasonConfirm: motivo que ve el negocio; pausa todo su alcohol.", (c) => <Revocar {...c} />),
  mk("adm-n360-pausar-articulo", "Negocio 360", "Super Admin · Pausar un artículo con alcohol", "Super Admin · Pause an alcohol item", "ReasonConfirm por artículo, sin tocar el resto del alcohol.", (c) => <PausarArticulo {...c} />),
  mk("adm-reglas-nueva", "Catálogo", "Super Admin · Reglas › Nueva versión", "Super Admin · Rules › New version", "Versión nueva con motivo y marca «confirmado por el abogado».", (c) => <ReglaNueva {...c} />),
  mk("adm-usuario360-quitar", "Usuarios", "Super Admin · Quitar el alcohol a una cuenta", "Super Admin · Remove alcohol from an account", "ReasonConfirm con motivo y apelación.", (c) => <QuitarAlcohol {...c} />),
  mk("adm-doordash", "Integraciones", "Super Admin · Integraciones › DoorDash › adenda de alcohol", "Super Admin · Integrations › DoorDash › alcohol addendum", "Registrada sí o no y fecha, todo apagado.", (c) => <DoorDash {...c} />),
  mk("adm-analitica", "Analítica", "Super Admin · Analítica de alcohol", "Super Admin · Alcohol analytics", "Pedidos con alcohol, porcentaje devuelto por ID y licencias por vencer.", (c) => <Analitica {...c} />),
];
