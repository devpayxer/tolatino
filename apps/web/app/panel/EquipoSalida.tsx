"use client";
/* Equipo E-4 · Antes de quitar a alguien (o si dejó de atender): lo que tiene a su nombre y qué hacer con eso, en la misma pantalla. Solo compone bloques del panel; lo que se puede lo
   decide el servidor (lib/equipo-salida.ts). Comparado con Fresha (no deja archivar a alguien con citas sin moverlas) y Square (dice cuántas tiene). */
import { primerNombre } from "@/lib/nombre";
import type { PanelBloqueT as Bloque, PanelFila as Fila } from "@tolatino/ui";
import type { Hecho, QueTiene, Salida } from "@/lib/equipo-salida";
import { equipoQuitar, equipoSoltar, equipoTiene } from "./acciones-equipo";
import type { Ctx } from "./Panel";

type P = { id: string; name: string; kind: string };
type U = { de: string; modo: "quitar" | "soltar"; t: QueTiene; que: Salida | "una" | null; a: string | null };
const cuantas = (n: number, una: string, varias: string) => `${n} ${n === 1 ? una : varias}`;

export function abrirSalida(c: Ctx, m: P, modo: "quitar" | "soltar") {
  const { E2 } = c;
  void c.run(async () => {
    const t = await equipoTiene(c.d.id, m.id);
    return t ? { ok: true as const, t } : { ok: false as const, mensaje: { es: "Esa persona ya no está en tu equipo.", en: "That person is no longer on your team." } };
  }, (r: { t: QueTiene }) => (modo === "soltar" && !(r.t.citas + r.t.empezadas) ? E2("No tiene citas por venir.", "They have no upcoming bookings.") : undefined),
  (r: { t: QueTiene }) => c.setUi({ sal: { de: m.id, modo, t: r.t, que: null, a: null } satisfies U }));
}
function hechoL(c: Ctx, fn: string, h: Hecho | undefined, quitar: boolean): string {
  const { E2 } = c, L = [
    h?.pasadas ? E2(cuantas(h.pasadas, "cita pasada", "citas pasadas"), cuantas(h.pasadas, "booking handed over", "bookings handed over")) : "",
    h?.sueltas ? E2(cuantas(h.sueltas, "por asignar en Hoy", "por asignar en Hoy"), cuantas(h.sueltas, "to assign in Today", "to assign in Today")) : "",
    h?.canceladas ? E2(cuantas(h.canceladas, "cancelada", "canceladas"), cuantas(h.canceladas, "cancelled", "cancelled")) : "",
  ].filter(Boolean).join(" · ");
  return `${quitar ? E2(`${fn} ya no está en tu equipo.`, `${fn} is no longer on your team.`) : E2("Listo.", "Done.")}${L ? ` ${L}.` : ""}`;
}
export function salidaBloques(c: Ctx, m: P): Bloque[] {
  const { E2, d } = c, u = c.ui.sal as U | null | undefined, fn = primerNombre(m.name) || m.name, renta = m.kind === "renter";
  if (!u || u.de !== m.id) return [{ type: "acts", items: [{ l: E2("Quitar del equipo", "Remove from team"), icon: "trash", v: "secondary", off: c.pending, onClick: () => abrirSalida(c, m, "quitar") }] }];
  const { t } = u, quitar = u.modo === "quitar", n = t.citas + t.empezadas, pon = (x: Partial<U>) => c.setUi({ sal: { ...u, ...x } }), cerrar = () => c.setUi({ sal: null }), lleva = d.kind === "owner" || d.partes.includes("all") || d.partes.includes("ord"), out: Bloque[] = [];
  if (!quitar && !n) return [{ type: "acts", items: [{ l: E2("Quitar del equipo", "Remove from team"), icon: "trash", v: "secondary", off: c.pending, onClick: () => abrirSalida(c, m, "quitar") }] }];
  if (quitar) out.push({ type: "note", tone: "warn", icon: "warning", t: E2(`${fn} sale de tu página y de tu equipo, y su panel de tu negocio se cierra al momento.${renta ? " Su página propia sigue igual." : ""}`, `${fn} leaves your page and your team, and their dashboard for your business closes right away.${renta ? " Their own page stays the same." : ""}`) });
  const tiene: Fila[] = [
    ...(t.citas ? [{ icon: "calendar", t: E2(cuantas(t.citas, "cita por venir", "citas por venir"), cuantas(t.citas, "upcoming booking", "upcoming bookings")), s: E2(`De ${cuantas(t.clientes, "cliente", "clientes")}`, `From ${cuantas(t.clientes, "client", "clients")}`), chev: false, compact: true } as Fila] : []),
    ...(t.empezadas ? [{ icon: "clock", t: E2(cuantas(t.empezadas, "trabajo empezado", "trabajos empezados"), cuantas(t.empezadas, "job in progress", "jobs in progress")), chev: false, compact: true } as Fila] : []),
    ...(quitar && t.conversaciones ? [{ icon: "chat", t: E2(cuantas(t.conversaciones, "conversación", "conversaciones"), cuantas(t.conversaciones, "conversation", "conversations")), s: E2("Quedan sin asignar, para todo el equipo.", "They go back to the whole team."), chev: false, compact: true } as Fila] : []),
    ...(quitar && t.reparte ? [{ icon: "truck", t: E2("También reparte para ti", "Also delivers for you"), s: E2("Eso se quita aparte, en Entrega › Tus repartidores.", "Remove that separately, in Delivery › Your drivers."), onClick: () => c.go("dlv"), compact: true } as Fila] : []),
  ];
  if (tiene.length) out.push({ type: "rows", k: E2(`LO QUE TIENE ${fn.toUpperCase()}`, `WHAT ${fn.toUpperCase()} HAS`), items: tiene });
  if (n) {
    // Sin «Hoy y pedidos» no se decide por los clientes: la persona deja de recibir y pierde su acceso ya, y sus citas las decide quien lo lleva.
    out.push({ type: "chips", k: E2("¿QUÉ HACEMOS CON SUS CITAS?", "WHAT ABOUT THEIR BOOKINGS?"), items: (quitar && !lleva ? [["una", E2("Que las decida quien lleva Hoy", "Let whoever runs Today decide")]] as [Salida | "una", string][] : [
      ...(t.aQuien.length ? [["pasar", E2("Pasárselas a alguien", "Hand them over")]] : []), ["soltar", E2("Dejarlas por asignar", "Leave to assign")], ["cancelar", E2("Cancelarlas", "Cancel them")],
      ...(quitar ? [["una", E2("Decidir una por una", "Decide one by one")]] : []),
    ] as [Salida | "una", string][]).map(([k, l]) => ({ l, v: u.que === k ? "selected" : "filter", onClick: () => pon({ que: k }) })) });
    if (u.que === "pasar") out.push({ type: "chips", k: E2("¿A QUIÉN?", "TO WHOM?"), items: t.aQuien.map((p) => ({ l: primerNombre(p.nombre) || p.nombre, v: u.a === p.id ? "selected" : "filter", onClick: () => pon({ a: p.id }) })) },
      { type: "note", tone: "info", t: E2("La hora no cambia y a cada cliente le decimos quién lo atiende. Las que no pueda tomar quedan por asignar en Hoy.", "The time does not change and we tell each client who sees them. The ones they cannot take stay to be assigned in Today.") });
    if (u.que === "soltar") out.push({ type: "note", tone: "info", t: E2("La hora sigue guardada. Las ves en Hoy con «Por asignar» y ahí le pones a alguien a cada una.", "The time stays held. You see them in Today as “To assign” and pick someone for each.") });
    if (u.que === "cancelar") out.push({ type: "note", tone: "warn", icon: "warning", t: E2(`Se cancelan ${t.citas}, se le avisa a cada cliente${t.conDinero ? " y se devuelve lo que pagaron" : ""}. No se puede deshacer.`, `${t.citas} will be cancelled, each client is told${t.conDinero ? " and what they paid is refunded" : ""}. This cannot be undone.`) });
    if (u.que === "una") out.push({ type: "note", tone: "info", t: E2(`${fn} deja de recibir citas y pierde su acceso ya. Sale del equipo cuando no quede ninguna de sus citas por decidir.`, `${fn} stops taking bookings and loses access right away. They leave the team once none of their bookings are left to sort out.`) });
    if (t.silla && u.que && u.que !== "cancelar" && u.que !== "una") out.push({ type: "note", tone: "warn", icon: "card", t: E2(`${cuantas(t.silla, "cita tiene", "citas tienen")} el depósito en la cuenta de ${fn}: esas se cancelan y se devuelven completas.`, `${cuantas(t.silla, "booking has", "bookings have")} the deposit in ${fn}’s account: those are cancelled and refunded in full.`) });
  }
  const listo = !n || (u.que && (u.que !== "pasar" || u.a)), x = u.que && u.que !== "una" ? { que: u.que, a: u.a } : undefined;
  out.push({ type: "acts", items: [
    { l: quitar ? E2("Sí, quitar del equipo", "Yes, remove from team") : E2("Hacerlo", "Do it"), v: quitar ? "danger" : "primary", icon: quitar ? "trash" : "check", off: c.pending || !listo,
      onClick: () => void (quitar ? c.guardaHorario(() => equipoQuitar(d.id, m.id, x), (r: { hecho?: Hecho; saliendo?: boolean }) => (r.saliendo && !n ? E2(`${fn} ya no tiene acceso. Sale del equipo cuando salga una devolución que falta.`, `${fn} no longer has access. They leave the team once a pending refund goes through.`) : r.saliendo ? E2(`${fn} deja de recibir citas. Sale del equipo cuando decidas las suyas.`, `${fn} stops taking bookings and leaves the team once you sort theirs out.`) : hechoL(c, fn, r.hecho, true)), () => { cerrar(); c.closeDet(); })
        : c.run(() => equipoSoltar(d.id, m.id, x!), (r: { hecho?: Hecho }) => hechoL(c, fn, r.hecho, false), cerrar)) },
    { l: "No", v: "secondary", icon: null, onClick: cerrar }] });
  return out;
}
