"use client";
/* ADM-NEG · 360° › Operación (Super Admin.dc.html, pestaña «oper»): cómo trabaja el negocio con lo que le piden. Cifras de 90 y 30 días, las vistas
   de 7 días, lo que tocan en su ficha, lo que le queda si es Free y sus operaciones de 90 días por tipo (de a 8), cada una a Transacciones.
   Solo lectura; sale a quien ve transacciones (tx:ver), como Dinero. */
import { precioCitaL } from "@/lib/oficios-texto";
import * as UI from "@tolatino/ui";
import { PanelBloques, type PanelBloqueT as Bloque } from "@tolatino/ui";
import { useRouter } from "next/navigation";
import type { ComponentType } from "react";
import type { Oper360 } from "@/lib/admin-negocio-oper";
import { useE2 } from "./idioma-admin";
import { pagoLocalAdmin } from "@/lib/pago-local";
import { CX_ROJO_PCT, cxEnRojo } from "@/lib/cancelaciones-umbral";
import { fechaConSigla } from "@/lib/zona";

type EF = (es: string, en: string) => string;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const A = UI as unknown as Record<"HBars" | "AdminNote", ComponentType<any>>;
const money = (c: number) => `$${(c / 100).toFixed(2)}`;
const dia = (iso: string, en: boolean, tz: string) => fechaConSigla(iso, !en, tz, { weekday: "short", day: "numeric", month: "short" }).replace(/\./g, "");
const DOW = (E2: EF) => [E2("D", "S"), E2("L", "M"), E2("M", "T"), E2("M", "W"), E2("J", "T"), E2("V", "F"), "S"];
const KIND = (E2: EF): Record<string, [string, string]> => ({
  order: [E2("Pedido", "Order"), "bag"], market_order: [E2("Pedido del mercado", "Market order"), "bag"],
  appointment: [E2("Cita", "Booking"), "calendar"], visit: [E2("Visita", "Visit"), "key"], enrollment: [E2("Inscripción", "Enrollment"), "users"],
  party: [E2("Fiesta", "Party"), "party"], trip: [E2("Viaje", "Trip"), "truck"], table: [E2("Mesa", "Table"), "calendar"],
  night: [E2("Noche", "Night"), "drink"], private_event: [E2("Evento privado", "Private event"), "party"],
  tickets: [E2("Boletos", "Tickets"), "ticket"], hold: [E2("Apartado", "Hold"), "bag"], rental: [E2("Renta", "Rental"), "wrench"],
  plan: ["Plan", "calendar"]
});
const ST = (E2: EF): Record<string, [string, string]> => ({
  pend: [E2("PENDIENTE", "PENDING"), "neutral"], curso: [E2("EN CURSO", "IN PROGRESS"), "action"], done: [E2("TERMINADO", "DONE"), "signal"],
  cx: [E2("CANCELADO", "CANCELLED"), "neutral"], no: [E2("NO SE DIO", "DIDN’T HAPPEN"), "danger"]
});
const TOQUE = (E2: EF): Record<string, string> => ({
  call: E2("Llamar", "Call"), whatsapp: "WhatsApp", directions: E2("Cómo llegar", "Directions"), web: E2("Sitio web", "Website"),
  msg: E2("Mensaje", "Message"), share: E2("Compartir", "Share"), menu: E2("Menú", "Menu")
});
const CHIPS = (E2: EF): [string, string][] => [["all", E2("Todo", "All")], ["ped", E2("Pedidos", "Orders")], ["cita", E2("Citas", "Bookings")], ["rsv", E2("Mesas", "Tables")], ["bol", E2("Boletos", "Tickets")], ["apt", E2("Apartados", "Holds")]];

export function N360Oper({ o, id, grupo, desk }: { o: Oper360; id: string; grupo: string; desk: boolean }) {
  const router = useRouter(), { E2 } = useE2(), en = E2("", "x") === "x", dow = DOW(E2), kind = KIND(E2), st = ST(E2), toque = TOQUE(E2);
  const ir = (k: string, antes?: string) => router.push(`/admin/negocios/${id}?tab=oper${k !== "all" ? `&k=${k}` : ""}${antes ? `&antes=${antes}` : ""}`, { scroll: false });
  const cols = desk ? "repeat(4,minmax(0,1fr))" : "repeat(2,minmax(0,1fr))", max7 = Math.max(1, ...o.dias.map((d) => d.n));
  const B: Bloque[] = [
    { type: "kpis", cols, items: [
      { k: E2("OPERACIONES · 90 D", "PURCHASES · 90 D"), v: String(o.k90.ops) },
      { k: E2("ACEPTA", "ACCEPTS"), v: o.k90.acepta == null ? "—" : `${o.k90.acepta} %`, s: E2("de lo que le piden", "of what is requested") },
      { k: E2("RESPONDE EN", "REPLIES IN"), v: o.k90.resp == null ? "—" : `${o.k90.resp} min`, s: E2("promedio", "average") },
      { k: E2("CANCELADAS", "CANCELLED"), v: String(o.k90.canc), s: E2("o que no se dieron", "or didn’t happen") },
    ] },
    { type: "kpis", cols, items: [
      { k: E2("VISTAS · 30 D", "VIEWS · 30 D"), v: String(o.k30.vistas) },
      { k: E2("CONTACTOS", "CONTACTS"), v: String(o.k30.contactos), s: E2("toques en su ficha", "taps on their page") },
      { k: E2("PEDIDOS O CITAS", "ORDERS OR BOOKINGS"), v: String(o.k30.ops) },
      { k: E2("CONVERSIÓN", "CONVERSION"), v: o.k30.conv == null ? "—" : `${o.k30.conv} %`,
        s: o.k30.conv == null ? E2("Sin datos suficientes", "Not enough data") : E2(`${o.k30.pidieron} de ${o.k30.vieron} personas pidieron después de verla`, `${o.k30.pidieron} of ${o.k30.vieron} people ordered after viewing it`) },
    ] },
    { type: "chart", k: E2("VISTAS · 7 DÍAS", "VIEWS · 7 DAYS"), v: String(o.dias.reduce((a, d) => a + d.n, 0)),
      bars: o.dias.map((d, i) => ({ h: `${Math.max(4, Math.round((d.n / max7) * 84))}px`, on: i === o.dias.length - 1, l: dow[new Date(`${d.d}T12:00:00Z`).getUTCDay()] })) },
  ];
  // 23 dic (admin-avisos-4) · Citas a domicilio en que el negocio no llegó (lo marcó el cliente).
  if (o.k90.noLlego) B.push({ type: "note", tone: "warn", icon: "info", t: E2(`El negocio no llegó (lo marcó el cliente): ${o.k90.noLlego} en 90 días.`, `The business did not come (marked by the customer): ${o.k90.noLlego} in 90 days.`) });
  // DO-3 · Doctores: la lista de espera y las faltas, en conteos.
  if (o.sal && (o.sal.espera || o.sal.faltas || o.sal.fila)) B.push({ type: "note", tone: "info", icon: "clock", t: E2(`En lista de espera ahora: ${o.sal.espera}. Lugares sin cita dados hoy: ${o.sal.fila}. Pacientes que no llegaron, en 90 días: ${o.sal.faltas}. Aquí solo hay conteos: quiénes son es privado.`, `On the waitlist now: ${o.sal.espera}. Walk-in spots given today: ${o.sal.fila}. Patients who did not come, in 90 days: ${o.sal.faltas}. Counts only: who they are is private.`) });
  // BX · Cancelaciones de pedidos ya aceptados (las hizo el negocio): la tasa de 30 días (derivada en la base) y las últimas con su motivo.
  const ETAPA: Record<string, string> = { accepted: E2("aceptado", "accepted"), preparing: E2("en cocina", "in the kitchen"), ready: E2("listo", "ready") };
  const cxB: Bloque[] = o.cx.aceptados || o.cx.filas.length ? [
    { type: "group", k: E2("CANCELACIONES DEL NEGOCIO · 30 D", "BUSINESS CANCELLATIONS · 30 D") },
    { type: "kpis", cols: desk ? "repeat(3,minmax(0,1fr))" : "repeat(2,minmax(0,1fr))", items: [
      { k: E2("TASA", "RATE"), v: `${o.cx.tasa} %`, s: cxEnRojo(o.cx.tasa) ? E2(`en rojo desde ${CX_ROJO_PCT} %`, `red from ${CX_ROJO_PCT} %`) : o.cx.citas ? E2("de lo aceptado", "of what was accepted") : E2("de los pedidos aceptados", "of accepted orders"),
        ...(cxEnRojo(o.cx.tasa) ? { bg: "var(--tl-danger)", fg: "var(--tl-white)", bd: "none" } : {}) },
      { k: E2("CANCELÓ", "CANCELLED"), v: String(o.cx.cancelados), s: E2(`de ${o.cx.aceptados} aceptados`, `of ${o.cx.aceptados} accepted`) },
    ] },
    o.cx.filas.length
      ? { type: "rows", k: E2("ÚLTIMAS, CON SU MOTIVO", "LATEST, WITH THEIR REASON"), items: o.cx.filas.map((x, i) => ({ key: `cx${x.num || i}`, icon: "close", t: `${kind[x.k]?.[0] ?? x.k}${x.num ? ` ${x.num}` : ""} · ${en ? x.m.en : x.m.es}`,
          s: [x.etapa ? ETAPA[x.etapa] ?? x.etapa : "", x.drive ? "DoorDash" : "", x.rep ? E2("con repartidor propio", "with own driver") : "", x.quien, dia(x.at, en, o.tz)].filter(Boolean).join(" · "),
          ...(x.reservado ? {} : { chev: true, onClick: () => router.push(`/admin/transacciones?q=${encodeURIComponent(x.num)}`) }) })) }
      : { type: "note", tone: "info", icon: "check", t: o.cx.citas ? E2("No ha cancelado nada de lo que aceptó.", "It has not cancelled anything it accepted.") : E2("No ha cancelado pedidos aceptados.", "It has not cancelled accepted orders.") },
  ] : [];
  if (o.plazoCita != null) B.push({ type: "note", tone: "info", icon: "clock", t: o.plazoCita >= 24
    ? E2(`Plazo para contestar una cita: ${o.plazoCita} h de reloj, y al menos ${o.plazoMin} h con el local abierto. El negocio lo cambia en su panel, en Citas (de 1 a 48 h).`, `Time to reply to a booking: ${o.plazoCita} clock hours, and at least ${o.plazoMin} h while open. The business changes it in its panel, under Bookings (1 to 48 h).`)
    : E2(`Plazo para contestar una cita: ${o.plazoCita} h con el local abierto. El negocio lo cambia en su panel, en Citas (de 1 a 48 h).`, `Time to reply to a booking: ${o.plazoCita} h while open. The business changes it in its panel, under Bookings (1 to 48 h).`) });
  const top = o.toques[0]?.n ?? 1;
  const free: Bloque[] = o.free ? [{ type: "note", tone: "info", icon: "info", t: E2(`Free: le ${o.free.quedan === 1 ? "queda" : "quedan"} ${o.free.quedan} de ${o.free.cap} ${o.free.soloPedidos ? "pedidos" : "pedidos o citas"} en línea este mes; después, Llamar.`, `Free: ${o.free.quedan} of ${o.free.cap} online ${o.free.soloPedidos ? "orders" : "orders or bookings"} left this month; then, Call.`),
    cta: E2("Ir a Planes", "Go to Plans"), onCta: () => router.push("/admin/planes?tab=subs") }] : [];
  const lista: Bloque[] = [
    { type: "group", k: E2("OPERACIONES · 90 DÍAS", "PURCHASES · 90 DAYS"), link: o.cuenta.all ? E2("Ver en Transacciones", "See in Transactions") : undefined, onLink: () => router.push(`/admin/transacciones?q=${encodeURIComponent(id)}`) },
    ...(o.cuenta.all ? [{ type: "chips", items: CHIPS(E2).filter(([k]) => k === "all" || o.cuenta[k]).map(([k, l]) => ({ l: `${l} · ${o.cuenta[k] ?? 0}`, v: grupo === k ? "selected" : "filter", onClick: () => ir(k) })) } as Bloque] : []),
    o.filas.length
      ? { type: "rows", items: o.filas.map((x, i) => ({ key: x.num || `r${i}`, icon: kind[x.k]?.[1] ?? "bag", t: `${kind[x.k]?.[0] ?? x.k}${x.num ? ` ${x.num}` : ""}${x.total ? ` · ${x.desde ? precioCitaL(x.total, x, !en) : money(x.total)}` : ""}`, s: `${x.quien} · ${dia(x.at, en, o.tz)}${x.noLlego ? E2(" · el negocio no llegó", " · the business did not come") : ""}${x.mat != null && x.total ? (x.mat ? E2(` · por la app, matrícula de ${money(x.mat)}`, ` · through the app, ${money(x.mat)} registration fee`) : E2(" · se paga en el lugar", " · paid at the place")) : ""}${x.como ? ` · ${pagoLocalAdmin(!en, x.como)}` : ""}`,
          tag: st[x.st]?.[0], tone: st[x.st]?.[1] ?? "neutral", ...(x.reservado ? {} : { chev: true, onClick: () => router.push(`/admin/transacciones?q=${encodeURIComponent(x.num)}`) }) })) }
      : { type: "note", tone: "info", icon: "bag", t: E2("Sin operaciones en 90 días.", "No purchases in 90 days.") },
  ];
  if (o.siguiente) lista.push({ type: "acts", items: [{ l: E2("Ver más", "See more"), v: "secondary", icon: "chevronDown", onClick: () => ir(grupo, o.siguiente!) }] });
  return (
    <>
      <PanelBloques bloques={B} />
      {o.toques.length ? <A.HBars label={E2("LO QUE TOCAN EN SU FICHA", "WHAT PEOPLE TAP ON THEIR PAGE")} help={E2("30 días", "30 days")}
        items={o.toques.map((t) => ({ label: toque[t.k] ?? t.k, width: `${Math.round((t.n / top) * 100)}%`, color: "var(--tl-action)", value: String(t.n) }))} /> : null}
      <PanelBloques bloques={[...cxB, ...free, ...lista]} />
    </>
  );
}

/* dinero fijo: super admin (cifras de contabilidad del equipo, siempre con dos decimales) */
