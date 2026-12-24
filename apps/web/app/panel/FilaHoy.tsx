"use client";
/* C-11a · La fila de hoy en el panel (Yelp Guest Manager y OpenTable): en Hoy, una sola lista con los de la app y los de la puerta, «Mesa lista», «Se sentaron» y «Quitar»; en Lo que vendes ›
   Reservaciones, encenderla, los minutos por grupo y el grupo más grande. Los pasos los decide el servidor (lib/fila-hoy.ts). */
import { pasoSrv } from "@tolatino/ui";
import type { PanelBloqueT as Bloque, PanelFila as Fila } from "@tolatino/ui";
import type { EnFila, PasoFila } from "@/lib/fila-hoy";
import { filaAjustes, filaPaso, filaPausa, filaPuerta } from "./acciones-fila";
import type { Ctx } from "./Panel";

const P = (E2: Ctx["E2"], n: number) => `${n} ${n === 1 ? E2("persona", "guest") : E2("personas", "guests")}`;
function dar(c: Ctx, x: EnFila, p: PasoFila) {
  const { E2 } = c;
  c.run(() => filaPaso(c.d.id, x.id, p), p === "lista" ? (x.app ? E2(`${x.quien} ya sabe que su mesa está lista.`, `${x.quien} knows the table is ready.`) : E2(`Llama a ${x.quien}: se anotó en la puerta.`, `Call ${x.quien}: they joined at the door.`))
    : p === "sentar" ? E2("Anotado · en su mesa.", "Noted · seated.") : x.app ? E2(`${x.quien} ya sabe que salió de la fila.`, `${x.quien} knows they are off the list.`) : E2("Salió de la fila.", "Off the list."));
}
function fila(c: Ctx, x: EnFila, i: number): Fila {
  const { E2 } = c, tarde = x.st !== "waiting" && x.quedan != null && x.quedan <= 0;
  const seguro = c.ui.filaQ === x.id; // sale de la fila y no vuelve a su lugar: se pregunta
  const quitar = { l: E2("Quitar", "Remove"), v: "ghost", icon: null, off: c.pending, onClick: () => c.setUi({ filaQ: x.id }) };
  return {
    icon: "users", t: `${i + 1}. ${x.quien} · ${P(E2, x.p)}`, chev: false, bd: x.st === "coming" ? "1.5px solid var(--tl-ink)" : undefined,
    s: seguro ? (x.st === "coming" ? E2("Dijo que va para allá. ¿Lo quitas de la fila? Pierde su lugar.", "They said they are coming. Remove them? They lose their place.") : E2("¿Lo quitas de la fila? Pierde su lugar.", "Remove them from the list? They lose their place.")) : x.st === "waiting" ? E2(`Espera hace ${x.mins} min`, `Waiting for ${x.mins} min`) : x.st === "coming" ? E2("Dijo que va: espéralo en la entrada", "They are coming: expect them at the door")
      : tarde ? E2("Pasaron los 10 minutos y no ha contestado", "The 10 minutes passed with no reply") : x.app ? E2(`Le guardas la mesa ${x.quedan} min más`, `You hold the table for ${x.quedan} more min`) : E2("Lo llamaste a su mesa", "You called them to their table"),
    tag: x.st === "waiting" ? null : x.st === "coming" ? E2("VA PARA ALLÁ", "ON THE WAY") : tarde ? E2("NO CONTESTA", "NO REPLY") : E2("AVISADO", "TOLD"), tone: x.st === "coming" ? "signal" : tarde ? "danger" : "action",
    acts: seguro ? [{ l: E2("Sí, quitar", "Yes, remove"), v: "danger", icon: null, off: c.pending, onClick: () => { c.setUi({ filaQ: null }); dar(c, x, "quitar"); } }, { l: E2("Dejarlo", "Keep them"), v: "secondary", icon: null, onClick: () => c.setUi({ filaQ: null }) }]
      : x.st === "waiting" ? [{ l: E2("Mesa lista", "Table ready"), v: "primary", icon: "check", off: c.pending, onClick: () => dar(c, x, "lista") }, { l: E2("Se sentaron", "Seated"), v: "secondary", icon: null, off: c.pending, onClick: () => dar(c, x, "sentar") }, quitar]
      : [{ l: E2("Se sentaron", "Seated"), v: "primary", icon: "check", off: c.pending, onClick: () => dar(c, x, "sentar") }, quitar],
  };
}
/* Hoy: la lista viva. Sale con la fila encendida, o si queda alguien en ella. */
export function filaHoyBloques(c: Ctx): (Bloque | null)[] {
  const { E2 } = c, F = c.rsv?.fila;
  if (!F || !((F.on && F.pro && !F.off) || F.hay)) return [];
  const u = c.ui.filaN as { n: string; p: number } | null | undefined, puede = F.on && F.pro && !F.off;
  const out: (Bloque | null)[] = [{ type: "group", k: `${E2("FILA DE HOY", "TODAY’S LIST")}${F.hay ? ` · ${F.hay}` : ""}` }];
  if (F.hay && !F.filas.length) return [...out, { type: "note", tone: "info", icon: "users", t: E2("Quién está en la fila lo ve solo el negocio.", "Only the business sees who is on the list.") }];
  if (puede && F.pausa) out.push({ type: "note", tone: "warn", icon: "clock", t: E2("En pausa: nadie se puede anotar desde la app. Tú sí puedes anotar en la puerta.", "Paused: nobody can join from the app. You can still add people at the door."), cta: E2("Reanudar", "Resume"), onCta: () => c.run(() => filaPausa(c.d.id, false), E2("La fila recibe gente otra vez.", "The list is taking names again.")) });
  out.push(F.filas.length ? { type: "rows", items: F.filas.map((x, i) => fila(c, x, i)) }
    : { type: "empty", icon: "users", t: E2("Nadie en la fila", "Nobody on the list"), s: F.abierto ? E2("Quien quiera mesa ahora se anota desde tu página. También puedes anotar a quien llega.", "People who want a table now join from your page. You can also add walk-ins.") : E2("La fila abre cuando abras.", "The list opens when you open.") });
  if (!puede || !F.abierto) return out;
  if (u) out.push(
    { type: "field", k: E2("NOMBRE", "NAME"), val: u.n, max: 40, ph: E2("Ej. Rosa", "E.g. Rosa"), onChange: (v: string) => c.setUi({ filaN: { ...u, n: v.slice(0, 40) } }), help: E2("Solo el nombre, sin teléfono. Se borra a las 24 horas.", "Just the name, no phone number. It is deleted after 24 hours.") },
    { type: "step", t: E2("Cuántos son", "How many"), v: String(u.p), onM: () => c.setUi({ filaN: { ...u, p: Math.max(1, u.p - 1) } }), onP: () => c.setUi({ filaN: { ...u, p: Math.min(20, u.p + 1) } }) },
    { type: "acts", items: [{ l: E2("Anotar en la fila", "Add to the list"), v: "primary", icon: "check", off: c.pending || !u.n.trim(), onClick: () => c.run(() => filaPuerta(c.d.id, u.n, u.p), E2("Anotado al final de la fila.", "Added at the end of the list."), () => c.setUi({ filaN: null })) }, { l: E2("Volver", "Back"), v: "secondary", icon: null, onClick: () => c.setUi({ filaN: null }) }] });
  else out.push({ type: "acts", items: [{ l: E2("Anotar a quien llegó", "Add a walk-in"), v: "secondary", icon: "plus", off: c.pending, onClick: () => c.setUi({ filaN: { n: "", p: 2 } }) },
    ...(F.pausa ? [] : [{ l: E2("Pausar la fila", "Pause the list"), v: "ghost", icon: null, off: c.pending, onClick: () => c.run(() => filaPausa(c.d.id, true), E2("En pausa. Los que ya están siguen en su lugar.", "Paused. Those already on it keep their place.")) }])] });
  return out;
}
/* Lo que vendes › Reservaciones: los ajustes de la fila (se guardan al tocar). */
export function filaAjusteBloques(c: Ctx): (Bloque | null)[] {
  const { E2 } = c, F = c.rsv?.fila;
  if (!F?.pro) return [];
  const pon = (x: { on?: boolean; min?: number; max?: number }, t: string) => c.run(() => filaAjustes(c.d.id, { on: F.on, min: F.min, max: F.max, ...x }), t);
  const out: (Bloque | null)[] = [{ type: "group", k: E2("FILA DE HOY", "TODAY’S LIST") }, { type: "rows", items: [{ icon: "users", t: E2("Fila para quien quiere mesa ahora", "List for people who want a table now"), chev: false, tgOn: F.on,
    s: F.on ? E2("Tus clientes ven cuántos hay delante y se anotan desde tu página. La llevas en Hoy.", "Customers see how many are ahead and join from your page. You run it in Today.") : E2("Apagada: no sale en tu página.", "Off: not on your page."),
    onTg: () => pon({ on: !F.on }, F.on ? E2("Fila apagada. Los que ya están siguen en Hoy.", "List off. Those already on it stay in Today.") : E2("Fila encendida: ya sale en tu página cuando estés abierto.", "List on: it shows on your page while you are open.")) }] }];
  if (!F.on) return out;
  out.push({ type: "chips", k: E2("MINUTOS POR GRUPO · PARA CALCULAR LA ESPERA", "MINUTES PER GROUP · TO ESTIMATE THE WAIT"), items: [5, 10, 15, 20, 30].map((m) => ({ l: `${m} min`, v: F.min === m ? "selected" : "filter", onClick: () => { if (F.min !== m) pon({ min: m }, E2("Guardado · la espera ya sale así.", "Saved · the wait shows like this now.")); } })) },
    pasoSrv({ t: E2("Grupos de hasta", "Groups up to"), s: E2("Los más grandes ven que te llamen.", "Bigger ones are told to call you."), n: F.max, sig: (n, d) => (n + d < 1 || n + d > 20 ? undefined : n + d), fmt: (n) => P(E2, n),
      save: (n) => pon({ max: n }, E2("Guardado.", "Saved.")) }));
  return out;
}
