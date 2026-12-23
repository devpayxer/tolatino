"use client";
/* Equipo E-2 · «Qué puede hacer» (docs/diseno/plan/carril-equipo.md): el puesto con sus partes marcadas, cada parte con lo que la persona verá, y aparte Cobros y Equipo. La misma pieza
   al invitar (dentro de la invitación) y en la ficha de cada persona (?det=per:…). Solo compone bloques del panel; quién puede dar qué lo decide el servidor (acciones-equipo.ts). */
import { primerNombre } from "@/lib/nombre";
import type { PanelBloqueT as Bloque, PanelFila as Fila } from "@tolatino/ui";
import { PARTES, abre, dichas, partesDelNegocio, puestoDe, puestos, type Negocio2 } from "@/lib/equipo-partes";
import { equipoPermisos } from "./acciones-equipo";
import type { Ctx, Sec } from "./Panel";

export const negocioDe = (c: Ctx): Negocio2 => ({ cat: c.d.cat, evt: c.d.evtAplica, dlv: (c.d.cat === "NEG-FOOD" || c.d.cat === "NEG-MERC") && c.d.mods.includes("pedidos") });
/* Lo que quien mira puede dar: lo que él mismo tiene (la dueña, todo). */
const puedeDar = (c: Ctx, k: string) => abre(c.d, k);
/* ¿Por qué quien mira no puede cambiar nada de esta persona? null = sí puede (o es el dueño en su propio perfil). Las mismas reglas que el servidor (puedeTocar). */
export function noTocas(c: Ctx, m: { kind: string; me: boolean; name: string; partes: readonly string[] }): Bloque | null {
  const { E2 } = c, fn = primerNombre(m.name) || m.name;
  const t = m.kind === "owner" ? (m.me ? null : E2("Lo del dueño solo lo cambia el dueño.", "Only the owner changes the owner’s profile."))
    : m.me ? E2("Lo tuyo lo cambia otra persona que maneje el equipo.", "Someone else who manages the team changes yours.")
    : m.partes.some((k) => !puedeDar(c, k)) ? E2(`${fn} tiene partes que tú no tienes, así que lo suyo lo cambia el dueño.`, `${fn} has parts you do not have, so the owner changes theirs.`) : null;
  return t ? { type: "note", tone: "info", icon: "lock", t } : null;
}

/* En una línea, para la ficha y la lista: «Recepción · Hoy y pedidos · Mensajes», «Sin panel», «Falta decir qué puede hacer». */
export function resumenPartes(c: Ctx, partes: readonly string[], dicho = false): string {
  if (partes.includes("all")) return c.E2("Todo el panel", "The whole dashboard");
  if (!partes.length && dicho) return c.E2("Sin panel: sale en tu página, pero no lo abre.", "No dashboard: shows on your page, but cannot open it.");
  if (!partes.length) return c.E2("Todavía no abre ninguna parte del panel.", "Cannot open any part of the dashboard yet.");
  const p = puestoDe(partes, negocioDe(c)), d = dichas(partes, c.es);
  return p ? `${c.E2(...p.l)}: ${d}` : d;
}

/* `partes: null` = todavía nadie eligió: solo los puestos (al invitar, y con quien entró sin que se dijera). */
export function partesBloques(c: Ctx, o0: { nombre: string; partes: string[] | null; set: (p: string[]) => void; renta?: boolean }): Bloque[] {
  const { E2 } = c, o = { ...o0, partes: o0.partes ?? [] }, elige = o0.partes === null, n = negocioDe(c), Fn = o.nombre || E2("Esta persona", "This person"), hay = partesDelNegocio(n), actual = elige ? null : puestoDe(o.partes, n);
  const pon = (k: string) => o.set(o.partes.includes(k) ? o.partes.filter((x) => x !== k) : [...o.partes, k]);
  const fila = (p: (typeof PARTES)[number]): Fila => {
    const on = o.partes.includes(p.k), mia = puedeDar(c, p.k);
    return { key: `pt-${p.k}`, icon: p.icon, t: E2(...p.l), s: mia ? E2(...p.ve) : E2("Tú no tienes esta parte, así que no la puedes dar ni quitar.", "You do not have this part, so you cannot give it or take it away."), dim: !mia, chev: false, ...(mia ? { tgOn: on, onTg: () => pon(p.k) } : { tag: on ? E2("LA TIENE", "HAS IT") : null, tone: "neutral" }) };
  };
  const out: Bloque[] = [
    { type: "chips", k: E2("PUESTO", "ROLE"), help: elige ? E2("ELIGE UNO", "PICK ONE") : actual ? E2("LO PUEDES AJUSTAR ABAJO", "ADJUST IT BELOW") : E2("A TU MANERA", "YOUR OWN MIX"),
      items: puestos(n).filter((p) => p.partes.every((k) => puedeDar(c, k))).map((p) => ({ l: E2(...p.l), v: actual?.k === p.k ? "selected" : "filter", onClick: () => o.set([...p.partes, ...o.partes.filter((k) => !puedeDar(c, k))]) })) },
  ];
  if (elige) return out;
  if (actual?.nota) out.push({ type: "note", tone: "info", t: E2(...actual.nota) });
  out.push({ type: "rows", k: E2("QUÉ PUEDE ABRIR", "WHAT THEY CAN OPEN"), items: hay.filter((p) => !p.aparte).map(fila) });
  if (o.renta && o.partes.includes("ord")) out.push({ type: "note", tone: "warn", icon: "warning", t: E2(`${Fn} renta su espacio, pero con «Hoy y pedidos» ve las citas y los clientes de todo tu negocio, no solo los suyos.`, `${Fn} rents a space, but with “Today and orders” they see appointments and clients for your whole business, not only their own.`) });
  out.push({ type: "rows", k: E2("APARTE · DALO SOLO A QUIEN MÁS CONFÍAS", "SEPARATE · ONLY FOR THOSE YOU TRUST MOST"), items: hay.filter((p) => p.aparte).map(fila) });
  if (o.partes.includes("pay")) out.push({ type: "note", tone: "warn", icon: "warning", t: E2(`${Fn} va a ver tu dinero y puede cambiar el banco al que te llega.`, `${Fn} will see your money and can change the bank it goes to.`) });
  if (o.partes.includes("team")) out.push({ type: "note", tone: "warn", icon: "warning", t: E2(`${Fn} va a poder invitar y quitar gente de tu equipo. A ti nadie te puede quitar.`, `${Fn} will be able to invite and remove people. Nobody can remove you.`) });
  const no = hay.filter((p) => !o.partes.includes(p.k)).map((p) => E2(...p.l));
  if (o.partes.length) out.push({ type: "note", tone: "ink", icon: "shield", t: E2(`${Fn} abre: ${dichas(o.partes, true)}.${no.length ? ` No ve: ${no.join(" · ")}.` : ""}`, `${Fn} opens: ${dichas(o.partes, false)}.${no.length ? ` Does not see: ${no.join(" · ")}.` : ""}`) });
  return out;
}

/* La pantalla de una persona: Guardar abajo, como el resto del panel. */
export function permisosDetalle(c: Ctx, mid: string): Sec {
  const { d, E2 } = c, m = d.equipo.find((x) => x.id === mid), atras = () => c.det(`stf:${mid}`);
  if (!m || (m.st !== "ok" && m.st !== "inv")) return { blocks: [{ type: "head", onBack: c.closeDet, t: E2("Ya no está en tu equipo", "No longer on your team") }], ed: null };
  const fn = primerNombre(m.name) || m.name, H: Bloque = { type: "head", onBack: atras, eye: E2("QUÉ PUEDE HACER", "WHAT THEY CAN DO"), t: m.name, s: m.fuera ? E2("To’Latino le quitó el acceso al panel: lo que pongas aquí vale cuando se lo devuelva.", "To’Latino removed their dashboard access: what you set here applies once it is restored.") : m.st === "inv" ? E2("Vale cuando acepte la invitación.", "Takes effect once they accept the invite.") : E2("Vale en cuanto guardas, también si tiene el panel abierto.", "Takes effect as soon as you save, even if they have the dashboard open.") };
  if (m.kind === "owner") return { blocks: [H, { type: "note", tone: "info", icon: "shield", t: E2("Quien es dueño abre todo el panel, siempre. Nadie se lo puede quitar.", "The owner always opens the whole dashboard. Nobody can take that away.") }], ed: null };
  const nt = noTocas(c, m);
  if (nt) return { blocks: [H, nt, { type: "rows", items: [{ icon: "shield", t: E2("Hoy", "Today"), s: resumenPartes(c, m.partes, m.dicho), chev: false }] }], ed: null };
  const F = c.form(`det:per:${m.id}`, { partes: (m.partes.length || m.dicho ? [...m.partes] : null) as string[] | null });
  return { blocks: [H, ...partesBloques(c, { nombre: fn, partes: F.d.partes, set: (partes) => F.set({ partes }), renta: m.kind === "renter" })],
    ed: { F, l: E2("Guardar", "Save"), valid: !!F.d.partes, apply: (z) => equipoPermisos(d.id, m.id, z.partes ?? []), toast: m.st === "inv" ? E2("Listo. Vale cuando acepte.", "Done. Applies once they accept.") : m.fuera ? E2("Guardado.", "Saved.") : E2(`Listo. ${fn} se entera en la app.`, `Done. ${fn} will see it in the app.`), onDone: atras } };
}
