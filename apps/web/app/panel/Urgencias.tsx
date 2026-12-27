"use client";
/* 24 dic · Urgencias en el panel del negocio: la hora que prometió, lo que pasa al cancelar («vuelve a salir y no a ti», con el motivo «La dirección está mal»), «No vayas», la pausa con su
   revisión y la respuesta con foto a «no ha llegado nadie». Todo lo dice el servidor (lib/urgencia-reclamo.ts › pausaDe). Comparado con DoorDash (antes de soltar un pedido dice qué pasa;
   una disputa se contesta con foto) y Uber (la pausa se explica y se pide revisión desde el mismo aviso). */
import type { PanelBloqueT as Bloque } from "@tolatino/ui";
import { textoPanelCancelar } from "@/lib/devolucion-cancelar";
import type { CitaPanel } from "@/lib/citas-panel";
import { subirFoto } from "@/lib/subir-foto";
import { citaCancelar } from "./acciones-citas";
import { urgenciaContestar, urgenciaPedirRevision, urgenciaSoltarDireccion } from "./acciones-urgencias";
import type { Ctx } from "./Panel";

const hl = (m: number) => { const h = Math.floor(m / 60) % 24, mm = m % 60; return `${h % 12 || 12}:${String(mm).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`; };

/* En el detalle de la cita de una urgencia, arriba de todo lo demás. */
export function urgenciaCitaBloques(c: Ctx, x: CitaPanel): Bloque[] {
  const { E2 } = c, u = c.citas?.urg?.cita;
  if (!x.of?.emer || !u) return [];
  if (u.caso === "espera") return [{ type: "note", tone: "warn", icon: "clock", t: E2(`Prometiste llegar cerca de las ${u.hora}. Marca «Llegué» al llegar: desde las ${u.desde} el cliente puede buscar a otro.`, `You promised to arrive around ${u.hora}. Mark “I arrived” when you get there: from ${u.desde} the customer can find someone else.`) }];
  if (u.caso === "yo") return [{ type: "note", tone: "info", icon: "close", t: E2("Cancelaste esta urgencia. Ya no te vuelve a salir.", "You cancelled this emergency. It will not come to you again.") }];
  if (u.caso === "otro") return [{ type: "note", tone: "danger", icon: "warning", t: E2("El cliente buscó a otro. No vayas.", "The customer found someone else. Do not go.") }];
  if (u.caso === "no") return [{ type: "note", tone: "danger", icon: "warning", t: E2("El cliente ya no la necesita. No vayas.", "The customer no longer needs it. Do not go.") }];
  return [];
}
/* «Cancelar cita» de una urgencia: se dice qué pasa antes de tocar. */
export function urgenciaCancelar(c: Ctx, x: CitaPanel, puede: { puede: boolean; no: { es: string; en: string } | null }, cerrar: () => void): Bloque[] {
  const { E2, es, d } = c, motivo = (c.ui.salT as string | undefined) ?? "";
  if (!puede.puede) return [{ type: "note", tone: "warn", icon: "lock", t: puede.no ? (es ? puede.no.es : puede.no.en) : "" }];
  const listo = (r: { devolucion?: Parameters<typeof textoPanelCancelar>[0] } | unknown) => {
    const dev = (r as { devolucion?: Parameters<typeof textoPanelCancelar>[0] })?.devolucion, t = dev ? textoPanelCancelar(dev) : null;
    return `${E2("Cancelada: ya salió a otros negocios.", "Cancelled: it went to other businesses.")}${t ? ` ${es ? t.es : t.en}` : ""}`;
  };
  return [
    { type: "note", tone: "warn", icon: "warning", t: E2("Es una urgencia: se manda ahora mismo a otros negocios y no vuelve a ti.", "It is an emergency: it goes to other businesses right away and will not come back to you.") },
    { type: "field", area: true, rows: 3, max: 200, k: E2("MOTIVO · LO LEE EL CLIENTE", "REASON · THE CLIENT READS IT"), val: motivo, count: `${motivo.length}/200`, onChange: (v) => c.setUi({ salT: v.slice(0, 200) }) },
    { type: "acts", items: [
      { l: E2("Sí, cancelar la cita", "Yes, cancel booking"), v: "danger", icon: "close", off: c.pending || motivo.trim().length < 4, onClick: () => c.run(() => citaCancelar(d.id, x.numero, motivo), listo, cerrar) },
      { l: E2("La dirección está mal", "The address is wrong"), v: "secondary", icon: "pin", off: c.pending, onClick: () => c.run(() => urgenciaSoltarDireccion(d.id, x.numero, !!es), E2("Cancelada. El cliente ve que la dirección está mal. No cuenta para la pausa si es así.", "Cancelled. The client sees that the address is wrong. If so, it does not count toward the pause."), cerrar) },
      { l: E2("No, mantenerla", "No, keep it"), v: "secondary", icon: null, onClick: cerrar }] },
  ];
}
/* En Hoy: la pausa por dejar urgencias y los «no ha llegado nadie» que se pueden contestar. */
export function hoyPausa(c: Ctx): Bloque[] {
  const { E2, es, d } = c, P = c.citas?.urg;
  if (!P) return [];
  const out: Bloque[] = [];
  if (P.pausado) {
    out.push({ type: "note", tone: "danger", icon: "lock", t: E2(`Urgencias en pausa: dejaste ${P.n} en las últimas 24 horas. No recibes ni tomas otras hasta que la más vieja cumpla ese tiempo.`, `Emergencies paused: you dropped ${P.n} in the last 24 hours. You will not receive or take others until the oldest one is that old.`) });
    out.push(P.pedida ? { type: "note", tone: "info", icon: "clock", t: E2("Ya pediste que el equipo lo mire. Te avisamos si quita la pausa.", "You already asked the team to look. We will tell you if they lift the pause.") }
      : { type: "acts", items: [{ l: E2("Pedir revisión", "Ask for a review"), v: "secondary", icon: "shield", off: c.pending, onClick: () => c.run(() => urgenciaPedirRevision(d.id), E2("Enviado al equipo.", "Sent to the team.")) }] });
  } else if (P.max > 0 && P.n > 0 && P.n === P.max - 1) out.push({ type: "note", tone: "warn", icon: "warning", t: E2(`Dejaste ${P.n} urgencias en 24 horas. Con ${P.max} se ponen en pausa.`, `You dropped ${P.n} emergencies in 24 hours. At ${P.max} they pause.`) });
  for (const x of P.nadie) {
    if (x.contestada) continue;
    const F = c.form<{ t: string }>(`urgnadie:${x.cita}`, { t: "" });
    const elegir = () => {
      const i = document.createElement("input"); i.type = "file"; i.accept = "image/*";
      i.onchange = () => { const f = i.files?.[0]; if (!f) return; void c.run(async () => {
        const s = await subirFoto(f, "privado");
        if (!s.ok || !s.id) return { ok: false as const, mensaje: s.mensaje ?? { es: "No se pudo subir la foto.", en: "Could not upload the photo." } };
        return urgenciaContestar(d.id, x.cita, F.d.t, s.id);
      }, E2("Enviado: el equipo ve tu foto.", "Sent: the team sees your photo.")); };
      i.click();
    };
    out.push({ type: "note", tone: "warn", icon: "info", t: E2(`En la urgencia #${x.numero} el cliente dijo que no había llegado nadie. Si fuiste, contesta con tu foto del lugar: la ve el equipo, no el cliente.`, `On emergency #${x.numero} the client said nobody had arrived. If you were there, answer with your photo of the place: the team sees it, not the client.`) },
      { type: "field", area: true, rows: 2, max: 200, k: E2("QUÉ PASÓ · OPCIONAL", "WHAT HAPPENED · OPTIONAL"), val: F.d.t, count: `${F.d.t.length}/200`, onChange: (v) => F.set({ t: v.slice(0, 200) }) },
      { type: "acts", items: [{ l: E2("Subir mi foto del lugar", "Upload my photo of the place"), v: "primary", icon: "image", off: c.pending, onClick: elegir }] });
  }
  return out;
}
/* Antes de encender las emergencias 24/7 se dice que sonarán de noche; apagarlas es un toque. A quien ya las tenía sin haber aceptado el mensaje de noche se le pide aquí. */
export function noche24(c: Ctx, on: boolean, noche: boolean, save: (p: { h24: boolean }) => void): { toggle: () => void; bloques: Bloque[] } {
  const { E2 } = c, abierto = !!c.ui.h24Ab;
  const aviso = E2("Te sonarán de noche: notificación y mensaje de texto a cualquier hora. Las apagas en un toque, aquí mismo.", "They will ring at night: notification and text message at any hour. You turn them off in one tap, right here.");
  const acts = (l: string): Bloque => ({ type: "acts", items: [{ l, v: "primary", icon: "check", off: c.pending, onClick: () => { c.setUi({ h24Ab: false }); save({ h24: true }); } },
    ...(abierto ? [{ l: E2("No, por ahora no", "Not now"), v: "secondary", icon: null, onClick: () => c.setUi({ h24Ab: false }) }] : [])] });
  return { toggle: () => (on ? save({ h24: false }) : c.setUi({ h24Ab: !abierto })),
    bloques: !on && abierto ? [{ type: "note", tone: "warn", icon: "warning", t: aviso }, acts(E2("Encender 24/7", "Turn on 24/7"))]
      : on && !noche ? [{ type: "note", tone: "warn", icon: "info", t: E2("De noche te llega la notificación, pero no el mensaje de texto. Si aceptas, también te llegará el mensaje a cualquier hora.", "At night you get the notification, but not the text message. If you accept, you will also get the text at any hour.") }, acts(E2("Aceptar mensajes de noche", "Accept night texts"))] : [] };
}
