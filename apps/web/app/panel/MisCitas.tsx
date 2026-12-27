"use client";
/* Equipo E-6 · «Mis citas»: la agenda de quien solo abre las suyas. Como «Basic» de Fresha y «su propio calendario» de Square: por día, sin precios ni las citas de los demás. Solo compone
   bloques del panel; qué se ve y qué se puede marcar lo decide el servidor (lib/citas-quien.ts). */
import { abrirTelefono } from "@/lib/nativo/senal";
import type { PanelBloqueT as Bloque, PanelFila as Fila } from "@tolatino/ui";
import type { MiCita, MiFila } from "@/lib/citas-quien";
import type { PasoCita } from "@/lib/citas-flujo";
import { miCitaLlamar, miCitaMarcar } from "./acciones-mias";
import { diaL, hora, noPudeEntrar } from "./Citas";
import type { Ctx, Sec } from "./Panel";
import { telBonito } from "@/lib/tel-bonito";

export type MiasData = { vivas: MiFila[]; hechas: MiFila[]; det?: MiCita | null };
const estado = (c: Ctx, st: MiFila["st"]): [string, string] | null => {
  const { E2 } = c;
  return st === "ok" ? null : st === "road" ? [E2("EN CAMINO", "ON THE WAY"), "action"] : st === "in" ? [E2("EN ATENCIÓN", "IN PROGRESS"), "action"] : st === "work" ? [E2("TRABAJANDO", "WORKING"), "action"] : st === "est" ? [E2("ESPERA SU OK", "AWAITING OK"), "action"]
    : st === "ready" ? [E2("LISTO", "READY"), "signal"] : st === "nos" ? [E2("NO LLEGÓ", "NO-SHOW"), "danger"] : [E2("TERMINADA", "DONE"), "neutral"];
};
const fila = (c: Ctx, x: MiFila): Fila => { const t = estado(c, x.st); return { key: x.numero, icon: "calendar", t: `${hora(x.m)} · ${x.who}`, s: `${(c.es ? x.svc.es : x.svc.en || x.svc.es) || c.E2("Cita", "Booking")} · ${x.dur} min`, ...(t ? { tag: t[0], tone: t[1] as Fila["tone"] } : {}), onClick: () => c.det(`mia:${x.numero}`) }; };

export function misCitasBloques(c: Ctx): Sec {
  const { E2 } = c, m = c.mias, vivas = m?.vivas ?? [], hechas = m?.hechas ?? [], porDia = new Map<string, MiFila[]>();
  for (const x of vivas) porDia.set(x.ymd, [...(porDia.get(x.ymd) ?? []), x]);
  return { ed: null, blocks: [
    { type: "head", eye: c.d.name, t: E2("Mis citas", "My bookings"), s: E2("Solo las que atiendes tú.", "Only the ones you take.") },
    ...(vivas.length ? [...porDia.values()].map((L): Bloque => ({ type: "rows", k: diaL(c, L[0]!.ymd, L[0]!.dia).toUpperCase(), items: L.map((x) => fila(c, x)) }))
      : [{ type: "note", tone: "info", icon: "calendar", t: E2("No tienes citas confirmadas. Cuando el negocio confirme una contigo, sale aquí y te avisamos.", "You have no confirmed bookings. When the business confirms one with you, it shows here and we let you know.") } as Bloque]),
    ...(hechas.length ? [{ type: "rows", k: E2("TERMINADAS · 7 DÍAS", "DONE · 7 DAYS"), items: hechas.map((x) => ({ ...fila(c, x), s: `${diaL(c, x.ymd, x.dia)} · ${(c.es ? x.svc.es : x.svc.en || x.svc.es) || E2("Cita", "Booking")}` })) } as Bloque] : []),
  ] };
}

const BOTON = (E2: Ctx["E2"]): Partial<Record<PasoCita, { l: string; ok: string }>> => ({
  llego: { l: E2("Ya llegó", "They are here"), ok: E2("Anotado · en atención.", "Noted · in progress.") }, camino: { l: E2("Voy en camino", "I am on my way"), ok: E2("El cliente ya sabe que vas en camino.", "The client knows you are on the way.") },
  llegue: { l: E2("Llegué", "I arrived"), ok: E2("Anotado: ya llegaste.", "Noted: you arrived.") }, empezar: { l: E2("Empezar", "Start"), ok: E2("Anotado · trabajando.", "Noted · in progress.") },
  listo: { l: E2("Terminé", "Done"), ok: E2("El cliente ya sabe que está listo.", "The client knows it is ready.") }, nadie: { l: E2("No había nadie", "Nobody home"), ok: E2("Anotado. El negocio ya lo sabe.", "Noted. The business knows.") },
});
export function miCitaDetalle(c: Ctx, numero: string): Sec {
  const { E2, es } = c, x = c.mias?.det;
  if (!x || x.numero !== numero) return { ed: null, blocks: [{ type: "head", onBack: c.closeDet, t: E2("Esta cita ya no está en tu agenda", "This booking is no longer on your schedule") }] };
  const B = BOTON(E2), t = estado(c, x.st), it = (k: string, v: string | null) => (v ? [{ k, v }] : []), seguro = c.ui.nadie === x.numero, pasos = x.ausente ? x.pasos.filter((p) => p !== "nadie") : x.pasos;
  const marca = (p: PasoCita) => () => { if (p === "nadie" && !seguro) return c.setUi({ nadie: x.numero }); c.setUi({ nadie: null }); c.run(() => miCitaMarcar(c.d.id, x.numero, p), B[p]!.ok); };
  return { ed: null, blocks: [
    { type: "head", onBack: c.closeDet, eye: `${E2("CITA", "BOOKING")} ${x.numero}${t ? ` · ${t[0]}` : ""}`, t: x.who, s: `${diaL(c, x.ymd, x.dia)} · ${hora(x.m)} · ${x.dur} min` },
    { type: "kv", items: [...it(E2("SERVICIO", "SERVICE"), es ? x.svc.es : x.svc.en || x.svc.es), ...it(E2("PIDIÓ", "THEY ASKED FOR"), x.pide.map((z) => (es ? z.es : z.en)).join(" · ")), ...it(E2("TRABAJO APROBADO", "APPROVED WORK"), x.aprobado.map((z) => (es ? z.es : z.en)).join(" · ")), ...it(E2("VEHÍCULO", "VEHICLE"), x.veh), ...it(E2("DÓNDE", "WHERE"), x.dir), ...it(E2("CÓMO ENTRAR", "ACCESS"), x.entrada), ...it(E2("TELÉFONO", "PHONE"), x.tel && telBonito(x.tel))] },
    ...(x.nota ? [{ type: "note", tone: "warn", icon: "edit", t: `${E2("Nota del cliente: ", "Client note: ")}${x.nota}` } as Bloque] : []),
    ...(x.reservado && x.viva ? [{ type: "note", tone: "info", icon: "lock", t: E2("Lo que el cliente escribió es privado. Si lo necesitas para atenderlo, pídeselo al negocio.", "What the client wrote is private. If you need it to see them, ask the business.") } as Bloque] : []),
    ...(seguro ? [{ type: "note", tone: "warn", icon: "warning", t: E2("¿Fuiste y no había nadie? La cita se cierra y el negocio se entera de que lo marcaste tú. Toca otra vez para confirmar.", "You went and nobody was home? The booking closes and the business sees that you marked it. Tap again to confirm.") } as Bloque] : []),
    ...(pasos.length ? [{ type: "acts", items: pasos.map((p, i) => ({ l: B[p]!.l, v: i ? "secondary" : "primary", icon: i ? null : "check", off: c.pending || !!c.d.soloVer, onClick: marca(p) })) } as Bloque] : []),
    ...(x.ausente && !c.d.soloVer ? noPudeEntrar(c, x, { ...x.ausente, ausente: x.ausente }, "", {
      sinTel: !x.tel, llamar: () => c.run(() => miCitaLlamar(c.d.id, x.numero), undefined, (r: { tel: string }) => abrirTelefono(r.tel)),
      marcar: (a, cierra) => c.run(() => miCitaMarcar(c.d.id, x.numero, "nadie", a), E2("Anotado: el cliente ya lo sabe y puede contestar.", "Noted: the customer knows and can answer."), cierra) }) : []),
    ...(x.tel && !x.ausente ? [{ type: "acts", items: [{ l: E2("Llamar", "Call"), icon: "phone", v: "secondary", onClick: () => window.location.assign(`tel:${x.tel}`) }] } as Bloque] : []),
    ...(x.viva && !x.pasos.length ? [{ type: "note", tone: "info", t: E2("Lo que sigue lo marca quien lleva «Hoy y pedidos».", "Whoever has “Today and orders” marks what comes next.") } as Bloque] : []),
    ...(!x.viva ? [{ type: "note", tone: "info", icon: "lock", t: E2("Ya terminó: el teléfono y la dirección ya no se ven.", "It is done: the phone and address are no longer shown.") } as Bloque] : []),
  ] };
}
