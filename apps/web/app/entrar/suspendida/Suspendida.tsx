"use client";
/* 24 dic (S-92) · La cuenta suspendida: por qué y hasta cuándo, apelar, lo que tiene con dinero en curso (solo mirar), bajar sus datos y borrar la cuenta. Con los bloques de
   Mi cuenta, sin su navegación (nada de eso se abre). Todo lo decide el servidor: acciones.ts y lib/cuenta-suspendida.ts. */
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Marco, useCuentaUi, type Bloque } from "@/app/(app)/cuenta/Marco";
import { filasArchivo, puedePedir } from "@/app/(app)/cuenta/ajustes/privacidad/datos/comun";
import { alBajarSinSenal, bajarPorPost } from "@/lib/bajar-post";
import type { EnCurso } from "@/lib/cuenta-suspendida";
import type { Exportacion } from "@/lib/datos/exportar";
import { usd } from "@/lib/dinero-comun";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { MAX_APELACION, MIN_APELACION } from "@/lib/moderacion-comun";
import { refrescar } from "@/lib/nativo/senal";
import { suspApelar, suspArchivoCodigo, suspArchivoPedir, suspBorrar, suspBorrarCodigo, suspNoBorrar, suspSalir } from "./acciones";

type Bi = { es: string; en: string };
type Res = Awaited<ReturnType<typeof suspApelar>>;
const tipos = (E2: (a: string, b: string) => string): Record<string, [string, string]> => ({
  order: [E2("Pedido", "Order"), "bag"], market_order: [E2("Pedido del mercado", "Market order"), "bag"], hold: [E2("Apartado", "Hold"), "bag"], appointment: [E2("Cita", "Appointment"), "calendar"], table: [E2("Reservación", "Reservation"), "calendar"],
  visit: [E2("Visita", "Visit"), "calendar"], party: [E2("Fiesta", "Party"), "calendar"], trip: [E2("Viaje", "Trip"), "calendar"], night: [E2("Noche", "Night out"), "calendar"], enrollment: [E2("Inscripción", "Enrollment"), "calendar"], rental: [E2("Renta", "Rental"), "calendar"],
  tickets: [E2("Boletos", "Tickets"), "ticket"], private_event: [E2("Evento privado", "Private event"), "calendar"], plan: [E2("Plan", "Plan"), "calendar"], shipment: [E2("Envío", "Shipment"), "bag"], mandao: [E2("Mandao", "Errand"), "bag"], quote: [E2("Cotización", "Quote"), "dollar"],
});

export function Suspendida({ es, tz, tel, hasta, baneada, motivo, puedeApelar, vence, apelacion, dinero, archivos, borrado, pruebas }: {
  es: boolean; tz: string; tel: string; hasta: string | null; baneada: boolean; motivo: Bi | null; puedeApelar: boolean; vence: string | null;
  apelacion: { numero: string; estado: "open" | "upheld" | "lifted"; decision: Bi | null } | null; dinero: EnCurso[]; archivos: Exportacion[]; borrado: { d: string | null; admin: boolean }; pruebas: boolean;
}) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), bi = (x: Bi) => (es ? x.es : x.en);
  const router = useRouter(), ui = useCuentaUi();
  const [txt, setTxt] = useState(""), [paso, setPaso] = useState<"" | "archivo" | "borrar">(""), [code, setCode] = useState(""), [err, setErr] = useState(""), [prueba, setPrueba] = useState<string | null>(null), [busy, setBusy] = useState(false);
  useEffect(() => alBajarSinSenal(() => ui.toast(E2("Sin señal. Si el archivo no se guardó, revisa tu internet y vuelve a tocar Bajar.", "No signal. If the file did not save, check your internet and tap Download again."))));
  const dia = (iso: string) => new Intl.DateTimeFormat(es ? "es-US" : "en-US", { timeZone: tz, day: "numeric", month: "long" }).format(new Date(iso));
  const telL = tel.replace(/^\+1(\d{3})(\d{3})(\d{4})$/, "+1 ($1) $2-$3");
  /* Una acción a la vez; si se acabó el tiempo, a entrar otra vez. */
  const hacer = async (f: () => Promise<Res>, bien: (r: Extract<Res, { ok: true }>) => void, mal?: (m: string) => void) => {
    if (busy) return;
    setBusy(true); const r = await f().catch(() => null); setBusy(false);
    if (r?.ok) return bien(r);
    const m = r ? bi(r.msg) : E2("No se pudo. Revisa tu conexión.", "Could not do it. Check your connection.");
    if (r && !r.ok && r.fuera) { ui.toast(m); router.replace("/entrar"); return; }
    if (mal) mal(m); else ui.toast(m);
  };
  const conCodigo = (que: "archivo" | "borrar") => void hacer(que === "archivo" ? suspArchivoCodigo : suspBorrarCodigo, (r) => { setPaso(que); setCode(""); setErr(""); setPrueba(r.codigoPrueba ?? null); });
  const confirmar = () => void hacer(() => (paso === "archivo" ? suspArchivoPedir(code) : suspBorrar(code)), () => {
    ui.toast(paso === "archivo" ? E2("Listo. Tu archivo aparece aquí en unos minutos.", "Done. Your file shows up here in a few minutes.") : E2("Listo. Tu cuenta se borra en 30 días.", "Done. Your account will be deleted in 30 days."));
    setPaso(""); refrescar(router);
  }, (m) => { setErr(m); setCode(""); });
  const codigo = (l: string, tono: "primary" | "danger"): Bloque[] => [
    ...(pruebas && prueba ? [{ type: "note", tone: "warn", ic: "info", s: E2(`Sandbox: el código es ${prueba} (en producción llega por SMS).`, `Sandbox: the code is ${prueba} (in production it arrives by text).`) } as Bloque] : []),
    { type: "form", fields: [{ k: E2("CÓDIGO QUE TE MANDAMOS POR SMS", "CODE WE TEXTED YOU"), v: code, onV: (v) => { setCode(v.replace(/\D/g, "").slice(0, 6)); setErr(""); }, ph: "482913", im: "numeric", max: 6, err, h: `${E2("Lo mandamos al ", "Sent to ")}${telL}` }] },
    { type: "acts", btns: [[l, tono, tono === "danger" ? "trash" : "folder", confirmar, !/^\d{6}$/.test(code) || busy], [E2("Mejor no", "Never mind"), "secondary", "close", () => setPaso("")]] },
  ];

  const B: Bloque[] = [
    { type: "note", tone: "danger", ic: "lock", t: baneada ? E2("Tu cuenta está cerrada por To'Latino", "Your account was closed by To'Latino") : hasta ? E2(`Tu cuenta está suspendida hasta el ${dia(hasta)}`, `Your account is suspended until ${dia(hasta)}`) : E2("Tu cuenta está suspendida", "Your account is suspended"),
      s: motivo ? E2(`Motivo: ${motivo.es}`, `Reason: ${motivo.en}`) : E2("Escríbele a Soporte para saber por qué.", "Contact Support to find out why.") },
    { type: "note", tone: "info", ic: "info", s: baneada ? E2("Puedes apelar, ver lo que tienes en curso y bajar tus datos. Lo demás está cerrado.", "You can appeal, see what you have in progress and download your data. Everything else is closed.")
        : E2("Mientras tanto puedes apelar, ver lo que tienes en curso, bajar tus datos o borrar tu cuenta. Lo demás está cerrado.", "Meanwhile you can appeal, see what you have in progress, download your data or delete your account. Everything else is closed.") },
    { type: "sec", t: E2("Apelar", "Appeal"), fs: "15px" },
  ];
  if (apelacion) B.push({ type: "note", tone: apelacion.estado === "open" ? "info" : "warn", ic: "clock", t: E2(`Tu apelación · ${apelacion.numero}`, `Your appeal · ${apelacion.numero}`),
    s: apelacion.estado === "open" ? E2("La revisa otra persona del equipo, no quien lo decidió. Te respondemos en 72 h por mensaje de texto.", "Another person on the team reviews it, not the one who decided. We will answer within 72 h by text message.")
      : `${E2("Ya la revisamos y la decisión es final.", "We already reviewed it and the decision is final.")}${apelacion.decision ? ` ${bi(apelacion.decision)}` : ""}` });
  else if (puedeApelar) B.push(
    { type: "form", fields: [{ k: E2("¿POR QUÉ CREES QUE ES UN ERROR?", "WHY DO YOU THINK IT IS A MISTAKE?"), v: txt, onV: setTxt, ta: true, max: MAX_APELACION, h: E2(`Se apela una sola vez${vence ? `, hasta el ${dia(vence)}` : ""}. Entre ${MIN_APELACION} y ${MAX_APELACION} letras.`, `You can appeal only once${vence ? `, until ${dia(vence)}` : ""}. Between ${MIN_APELACION} and ${MAX_APELACION} characters.`) }] },
    { type: "acts", cols: "minmax(0,280px)", btns: [[E2("Enviar apelación", "Send appeal"), "primary", "chat", () => void hacer(() => suspApelar(txt), () => { ui.toast(E2("Recibimos tu apelación.", "We received your appeal.")); refrescar(router); }), txt.trim().length < MIN_APELACION || busy]] });
  else B.push({ type: "note", tone: "info", ic: "clock", s: E2("Ya pasaron los días para apelar.", "The time to appeal has passed.") });

  B.push({ type: "sec", t: E2("Lo que tienes con dinero en curso", "What you have with money in progress"), fs: "15px", s: E2("SOLO PARA MIRAR", "VIEW ONLY") });
  const TIPO = tipos(E2);
  B.push(dinero.length ? { type: "rows", rows: dinero.map((o) => { const n = TIPO[o.kind] ?? [E2("Compra", "Purchase"), "bag"];
    const partes = [o.negocio, o.fecha ? dia(o.fecha) : "", usd(o.total), o.devuelve ? E2(`${usd(o.devuelve)} de regreso, en camino`, `${usd(o.devuelve)} refund on its way`) : "", o.parado ? E2(`${usd(o.parado)} de regreso, lo está revisando To'Latino`, `${usd(o.parado)} refund, To'Latino is checking it`) : "",
      o.hecho && o.hechoEl ? E2(`${usd(o.hecho)} devueltos el ${dia(o.hechoEl)}`, `${usd(o.hecho)} refunded on ${dia(o.hechoEl)}`) : ""].filter(Boolean).join(" · ");
    return { key: o.num, ic: n[1], t: `${n[0]} ${o.num}`, s: partes, tag: (o.devuelve || o.parado ? [E2("REEMBOLSO", "REFUND"), "gold"] : o.curso ? [E2("EN CURSO", "IN PROGRESS"), "action"] : [E2("DEVUELTO", "REFUNDED"), "open"]) as [string, string] }; }) }
    : { type: "note", tone: "ok", ic: "check", s: E2("No tienes pedidos ni reembolsos en curso.", "You have no orders or refunds in progress.") });

  B.push({ type: "sec", t: E2("Bajar mis datos", "Download my data"), fs: "15px" });
  if (archivos.length) B.push({ type: "rows", rows: filasArchivo(archivos, es, tz).map((f) => ({ key: f.id, ic: f.icon, t: f.t, s: f.s, tag: f.tag, acts: f.bajar ? [[E2("Bajar", "Download"), "primary", () => bajarPorPost(`/entrar/suspendida/archivo/${encodeURIComponent(f.id)}`, () => refrescar(router))]] as [string, string, () => void][] : undefined })) });
  const p = puedePedir(archivos, es, tz);
  if (paso === "archivo") B.push(...codigo(E2("Pedir mi archivo", "Request my file"), "primary"));
  else if (p.puede) B.push({ type: "acts", cols: "minmax(0,280px)", btns: [[E2("Pedir mi archivo", "Request my file"), "secondary", "folder", () => conCodigo("archivo"), busy]] });
  else if (p.nota) B.push({ type: "note", tone: "info", ic: "clock", s: p.nota });
  else B.push({ type: "acts", cols: "minmax(0,280px)", btns: [[E2("Actualizar", "Refresh"), "secondary", "clock", () => refrescar(router)]] });

  B.push({ type: "sec", t: E2("Borrar mi cuenta", "Delete my account"), fs: "15px" });
  if (borrado.d) {
    B.push({ type: "note", tone: "danger", ic: "clock", t: E2(`Tu cuenta se borra el ${dia(borrado.d)}`, `Your account will be deleted on ${dia(borrado.d)}`), s: borrado.admin ? E2("To'Latino programó el borrado. Si es un error, escríbele a Soporte.", "To'Latino scheduled the deletion. If it is a mistake, contact Support.") : E2("Hasta ese día puedes arrepentirte aquí mismo.", "Until that day you can change your mind right here.") });
    if (!borrado.admin) B.push({ type: "acts", cols: "minmax(0,280px)", btns: [[E2("Cancelar el borrado", "Cancel deletion"), "secondary", "check", () => void hacer(suspNoBorrar, () => { ui.toast(E2("Listo. Tu cuenta no se borra.", "Done. Your account will not be deleted.")); refrescar(router); }), busy]] });
  } else if (baneada) B.push({ type: "note", tone: "info", ic: "info", s: E2("Para borrar una cuenta cerrada, escríbele a Soporte.", "To delete a closed account, write to Support.") });
  else if (paso === "borrar") B.push(...codigo(E2("Borrar mi cuenta", "Delete my account"), "danger"));
  else B.push({ type: "note", tone: "warn", ic: "clock", s: E2("Se borran tu perfil, tus direcciones, tus reseñas y lo que guardaste. Tienes 30 días para arrepentirte. Lo que está en curso se termina primero.", "Your profile, addresses, reviews and saved items are deleted. You have 30 days to change your mind. What is in progress finishes first.") },
    { type: "acts", cols: "minmax(0,280px)", btns: [[E2("Borrar mi cuenta", "Delete my account"), "danger", "trash", () => conCodigo("borrar"), busy]] });
  B.push({ type: "acts", cols: "minmax(0,280px)", btns: [[E2("Salir", "Leave"), "secondary", "right", async () => { await suspSalir().catch(() => undefined); router.replace("/"); }]] });
  return <Marco solo es={es} code="USR-SUSPENDIDA" t={E2("Tu cuenta suspendida", "Your suspended account")} s={telL} blocks={B} yo={{ nombre: "", ini: "", badge: "", tz }} ui={ui} />;
}
