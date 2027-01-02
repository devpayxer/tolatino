"use client";
/* Equipo E-2 · «Qué puede hacer» (docs/diseno/plan/carril-equipo.md): el puesto con sus partes marcadas, cada parte con lo que la persona verá, y aparte Cobros y Equipo. La misma pieza
   al invitar (dentro de la invitación) y en la ficha de cada persona (?det=per:…). Solo compone bloques del panel; quién puede dar qué lo decide el servidor (acciones-equipo.ts). */
import { primerNombre } from "@/lib/nombre";
import type { PanelBloqueT as Bloque, PanelFila as Fila } from "@tolatino/ui";
import { cubre, DE_RENTA, dichas, esParte, partesDelNegocio, sinRepetir, puestoDe, puestos, sinClientes, soloProfesional, type Negocio2, type ParteDicha } from "@/lib/equipo-partes";
import { fechaEn } from "@/lib/zona";
import { equipoPermisos } from "./acciones-equipo";
import type { Ctx, Sec } from "./Panel";

/* «23 dic · 8:32 PM», en la hora de la ciudad del negocio. */
const fechaCorta = (iso: string, es: boolean, tz: string) => `${fechaEn(iso, es, tz, { day: "numeric", month: "short" })} · ${fechaEn(iso, false, tz, { hour: "numeric", minute: "2-digit" })}`;
export const negocioDe = (c: Ctx): Negocio2 => ({ cat: c.d.cat, cli: c.d.hayClientes, evt: c.d.evtAplica, reservado: c.d.reservado, dlv: (c.d.cat === "NEG-FOOD" || c.d.cat === "NEG-MERC") && c.d.mods.includes("pedidos") });
/* Lo que quien mira puede dar: lo que él mismo tiene (la dueña, todo). */
const puedeDar = (c: Ctx, k: string) => c.d.kind === "owner" || cubre(c.d.partes, k);
/* ¿Por qué quien mira no puede cambiar nada de esta persona? null = sí puede (o es el dueño en su propio perfil). Las mismas reglas que el servidor (puedeTocar). */
export function noTocas(c: Ctx, m: { kind: string; me: boolean; name: string; partes: readonly string[] }): Bloque | null {
  const { E2 } = c, fn = primerNombre(m.name) || m.name;
  const t = m.kind === "owner" ? (m.me ? null : E2("Lo del dueño solo lo cambia el dueño.", "Only the owner changes the owner’s profile."))
    : m.me ? E2("Lo tuyo lo cambia otra persona que maneje el equipo.", "Someone else who manages the team changes yours.")
    : m.partes.some((k) => !puedeDar(c, k)) ? E2(`${fn} tiene partes que tú no tienes, así que lo suyo lo cambia el dueño.`, `${fn} has parts you do not have, so the owner changes theirs.`) : null;
  return t ? { type: "note", tone: "info", icon: "lock", t } : null;
}

/* En una línea, para la ficha y la lista: «Recepción · Hoy y pedidos · Mensajes», «Sin panel», «Falta decir qué puede hacer». */
export function resumenPartes(c: Ctx, guardadas: readonly string[], dicho = false): string {
  const partes = sinClientes(guardadas, c.d.hayClientes);
  if (partes.includes("all")) return c.E2("Todo el panel", "The whole dashboard");
  if (!partes.length && dicho) return c.E2("Sin panel: sale en tu página, pero no lo abre.", "No dashboard: shows on your page, but cannot open it.");
  if (!partes.length) return c.E2("Todavía no abre ninguna parte del panel.", "Cannot open any part of the dashboard yet.");
  const p = puestoDe(partes, negocioDe(c), c.E2), d = dichas(partes, c.E2);
  return p ? `${p.l}: ${d}` : d;
}

/* `partes: null` = todavía nadie eligió: solo los puestos (al invitar, y con quien entró sin que se dijera). */
export function partesBloques(c: Ctx, o0: { nombre: string; partes: string[] | null; set: (p: string[]) => void; renta?: boolean }): Bloque[] {
  const { E2 } = c, o = { ...o0, partes: o0.partes ?? [] }, elige = o0.partes === null, n = negocioDe(c), Fn = o.nombre || E2("Esta persona", "This person"), hay = partesDelNegocio(n, E2).filter((p) => (!o0.renta || DE_RENTA.has(p.k)) && (p.k !== "pac" || o.partes.includes("ord"))), ve = sinClientes(o.partes, n.cli), actual = elige ? null : puestoDe(ve, n, E2);
  // «Mis citas» y «Hoy y pedidos» se reemplazan: la segunda ya las abre todas.
  // Lo guardado que hoy no se ofrece («Clientes») viaja con lo demás; si no queda nada a la vista, es «Sin panel».
  const pone = (p: string[]) => o.set(sinClientes(p, n.cli).length ? p : []);
  const pon = (k: string) => pone(sinRepetir((o.partes.includes(k) ? o.partes.filter((x) => x !== k) : [...o.partes.filter((x) => !(k === "ord" && x === "own") && !(k === "own" && x === "ord")), k]).filter(esParte)));
  const fila = (p: ParteDicha): Fila => {
    const on = o.partes.includes(p.k), mia = puedeDar(c, p.k);
    return { key: `pt-${p.k}`, icon: p.icon, t: p.l, s: mia ? p.ve : E2("Tú no tienes esta parte, así que no la puedes dar ni quitar.", "You do not have this part, so you cannot give it or take it away."), dim: !mia, chev: false, ...(mia ? { tgOn: on, onTg: () => pon(p.k) } : { tag: on ? E2("LA TIENE", "HAS IT") : null, tone: "neutral" }) };
  };
  const out: Bloque[] = [
    { type: "chips", k: E2("PUESTO", "ROLE"), help: elige ? E2("ELIGE UNO", "PICK ONE") : actual ? E2("LO PUEDES AJUSTAR ABAJO", "ADJUST IT BELOW") : E2("A TU MANERA", "YOUR OWN MIX"),
      items: puestos(n, E2).filter((p) => p.partes.every((k) => puedeDar(c, k) && (!o0.renta || DE_RENTA.has(k)))).map((p) => ({ l: p.l, v: actual?.k === p.k ? "selected" : "filter", onClick: () => o.set(sinRepetir([...p.partes, ...o.partes.filter(esParte).filter((k) => !puedeDar(c, k))])) })) },
  ];
  if (elige) return out;
  if (n.reservado && soloProfesional(o.partes)) out.push({ type: "note", tone: "warn", icon: "warning", t: E2(`Solo con «Hoy y pedidos» no se puede guardar: ${Fn} vería las citas de los clientes de todos. Si atiende citas, dale «Mis citas».`, `You cannot save only “Today and orders”: ${Fn} would see everyone’s client appointments. If they take bookings, give them “My bookings”.`) });
  if (actual?.nota) out.push({ type: "note", tone: "info", t: actual.nota });
  out.push({ type: "rows", k: E2("QUÉ PUEDE ABRIR", "WHAT THEY CAN OPEN"), items: hay.filter((p) => !p.aparte).map(fila) });
  if (o.renta) out.push({ type: "note", tone: "info", icon: "lock", t: E2(`${Fn} renta su espacio: abre solo sus citas y sus clientes. Lo que cobra llega a su cuenta, no a la tuya.`, `${Fn} rents a space: they open only their own bookings and clients. What they charge goes to their account, not yours.`) });
  if (hay.some((p) => p.aparte)) out.push({ type: "rows", k: E2("APARTE · DALO SOLO A QUIEN MÁS CONFÍAS", "SEPARATE · ONLY FOR THOSE YOU TRUST MOST"), items: hay.filter((p) => p.aparte).map(fila) });
  if (o.partes.includes("pay")) out.push({ type: "note", tone: "warn", icon: "warning", t: E2(`${Fn} va a ver tu dinero y puede cambiar tu plan. La cuenta del banco la cambia solo el dueño.`, `${Fn} will see your money and can change your plan. Only the owner can change the bank account.`) });
  if (o.partes.includes("team")) out.push({ type: "note", tone: "warn", icon: "warning", t: E2(`${Fn} va a poder invitar y quitar gente de tu equipo. A ti nadie te puede quitar.`, `${Fn} will be able to invite and remove people. Nobody can remove you.`) });
  const no = hay.filter((p) => !o.partes.includes(p.k)).map((p) => p.l), abreL = dichas(ve, E2);
  if (ve.length) out.push({ type: "note", tone: "ink", icon: "shield", t: E2(`${Fn} abre: ${abreL}.${no.length ? ` No ve: ${no.join(" · ")}.` : ""}`, `${Fn} opens: ${abreL}.${no.length ? ` Does not see: ${no.join(" · ")}.` : ""}`) });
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
  // JT · Lo que se cambió, quién y cuándo: solo lo ve el dueño (sale de la auditoría; lib/equipo-permisos › cambiosDePartes).
  const hist: Bloque[] = m.cambios?.length ? [{ type: "timeline", k: E2("CAMBIOS", "CHANGES"), items: m.cambios.map((x) => {
    const da = dichas(x.partes.filter((k) => !x.antes.includes(k)), E2), qu = dichas(x.antes.filter((k) => !x.partes.includes(k)), E2), q = x.quien ?? "To’Latino";
    return { t: [da ? E2(`${q} le dio: ${da}`, `${q} gave: ${da}`) : null, qu ? E2(`${da ? "le" : `${q} le`} quitó: ${qu}`, `${da ? "" : `${q} `}removed: ${qu}`) : null].filter(Boolean).join(" · ") || E2(`${q} lo dejó sin panel`, `${q} set no dashboard`), s: fechaCorta(x.at, c.es, c.d.hoy.tz) };
  }) }] : [];
  // S-71 · El negocio cambió de dueño: lo que abría está vacío hasta que el dueño nuevo decida; se lo devuelve con un toque (y Guardar).
  const antes = sinClientes(m.antes, d.hayClientes).filter((k) => esParte(k) && puedeDar(c, k)), vuelve: Bloque[] = antes.length && !m.partes.length && !m.dicho && F.d.partes === null
    ? [{ type: "note", tone: "warn", icon: "shield", t: E2(`Con el dueño anterior abría: ${dichas(antes, E2)}. Ahora no abre nada: tú decides.`, `With the previous owner they opened: ${dichas(antes, E2)}. They open nothing now: you decide.`), cta: E2("Darle lo mismo", "Give the same"), onCta: () => F.set({ partes: antes }) }] : [];
  return { blocks: [H, ...vuelve, ...partesBloques(c, { nombre: fn, partes: F.d.partes, set: (partes) => F.set({ partes }), renta: m.kind === "renter" }), ...hist],
    ed: { F, l: E2("Guardar", "Save"), valid: !!F.d.partes, apply: (z) => equipoPermisos(d.id, m.id, z.partes ?? []), toast: m.st === "inv" ? E2("Listo. Vale cuando acepte.", "Done. Applies once they accept.") : m.fuera ? E2("Guardado.", "Saved.") : E2(`Listo. ${fn} se entera en la app.`, `Done. ${fn} will see it in the app.`), onDone: atras } };
}
