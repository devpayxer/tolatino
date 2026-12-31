"use client";
/* Mesas y lista en el panel (4nc · huecos #3 y #4 del plan: el diseño solo trae «Esta noche»; compuesto con los bloques del panel).
   Hoy: «Mesas que esperan tu respuesta» (vencen en `reply_min`), «Mesas de esta noche» (con código; Llegaron · No llegaron · No entró:
   sin identificación) y «La lista de esta noche» para la puerta (buscar por nombre o código; «Entraron N de M»; teléfono primero).
   El detalle: personas, hora, ocasión, nota, depósito, lo de la puerta, cuántas mesas de ese tipo quedan esa noche; Confirmar (cobra el
   depósito) · Otra hora · No hay mesa; «Cancelar la mesa» con motivo (devolución completa). «Pasó la noche» no es un botón: el barrido
   cierra la noche a las 6 AM. */
import { rotuloPago } from "@/lib/como-se-pago";
import { hayQueDevolver, notaAlSoltar, textoPanelCancelar, type DevCuenta } from "@/lib/devolucion-cancelar";
import { pasoSrv } from "@tolatino/ui";
import type { PanelBloqueT as Bloque, PanelFila as Fila } from "@tolatino/ui";
import { cuentaNoche, hNoche, nocheCorta, usdN } from "@/lib/noche-comun";
import type { CobroMesa, FilaNoche, NochePanelV, nocheHoy } from "@/lib/noche-reservas";
import { notaCobros, segunCobros, tieneCobros } from "./cobros-permiso";
import { nocheAclarar, nocheAdelantar, nocheCancelarNeg, nocheDeshacer, nocheMarcar, nocheResponder } from "./acciones-noche";
import { pideAcceso } from "./EventosPuerta";
import { ayudaCita } from "./Citas";
import type { Ctx, Editor } from "./Panel";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { cabezaDe } from "./con-nombre";

type Sec = { blocks: (Bloque | null)[]; ed: Editor | null };
type Bi = { es: string; en: string };
export type NocPanel = { hoy?: Awaited<ReturnType<typeof nocheHoy>>; det?: NochePanelV | null; baja?: (Bi & { pide: boolean }) | null };
const OCC = (es: unknown): Record<string, string> => { const E2 = (a: string, b: string) => dosIdiomas(es, a, b); return { bailar: E2("A bailar", "Dancing"), cumple: E2("Cumpleaños", "Birthday"), despedida: E2("Despedida", "Farewell"), celebra: E2("Celebración", "Celebration") }; };

function tagDe(c: Ctx, x: FilaNoche): [string, string] {
  const { E2 } = c;
  if (x.st === "pending") return [x.resp != null ? E2(`RESPONDE EN ${x.resp} MIN`, `REPLY IN ${x.resp} MIN`) : E2("VENCE", "EXPIRES"), "action"];
  if (x.st === "change_proposed") return [E2("ESPERA AL CLIENTE", "AWAITING CLIENT"), "ink"];
  if (x.st === "done") return x.detalle === "noid" ? [E2("SIN IDENTIFICACIÓN", "NO ID"), "danger"] : x.detalle === "nollegaron" ? [E2("NO LLEGARON", "NO-SHOW"), "neutral"] : x.detalle === "por_aclarar" ? (x.fueNeg == null ? [E2("¿LLEGARON?", "DID THEY ARRIVE?"), "action"] : [E2("ESPERA AL CLIENTE", "AWAITING CLIENT"), "ink"]) : x.detalle === "en_ayuda" ? [E2("EN REVISIÓN", "UNDER REVIEW"), "ink"] : x.detalle === "resuelta" ? [E2("RESUELTA", "RESOLVED"), "neutral"] : [E2("CERRADA", "CLOSED"), "neutral"];
  if (x.llego || (x.inN ?? 0) > 0) return [x.k === "lista" ? E2(`ENTRARON ${x.inN} DE ${x.pax}`, `${x.inN} OF ${x.pax} IN`) : E2("LLEGARON", "ARRIVED"), "signal"];
  return [E2("CONFIRMADA", "CONFIRMED"), "signal"];
}

/* S-70 · Antes de su momento no se marca que entraron: se dice desde cuándo. */
const desdeL = (c: Ctx, x: FilaNoche) => c.E2(`Se marca desde las ${hNoche(x.desdeN ?? x.llega)}.`, `It can be marked from ${hNoche(x.desdeN ?? x.llega)}.`);
/* 21 nov · «Entraron N de M»: cada toque guarda el total en el servidor; el paso suma sobre el último valor pedido (pasoSrv). */
const entraron = (c: Ctx, t: string, s: string, x: FilaNoche): Bloque => { const { E2 } = c; return pasoSrv({ t, s, n: x.inN ?? 0, fmt: (n) => `${n}/${x.pax}`, sig: (n, d) => d < 0 ? Math.max(0, n - 1) : x.desdeN != null ? undefined : Math.min(x.pax, n + 1),
  tope: () => c.toast(desdeL(c, x)),
  save: (n, desde) => c.run(() => nocheMarcar(c.d.id, x.numero, "entraron", n), n > desde ? E2("Entró.", "Got in.") : E2("Listo.", "Done.")) }); };

/* S-147 · El teléfono dado de baja en la puerta: qué no se ve desde aquí y a quién pedirle acceso. */
export const notaBaja = (c: Ctx, b: Bi & { pide: boolean }): Bloque => ({ type: "note", tone: "danger", icon: "lock", t: `${c.es ? b.es : b.en} ${pideAcceso(c, b.pide)}`, ...(b.pide ? { cta: c.E2("Pedir permiso", "Ask for permission"), onCta: () => c.nav("/puerta") } : {}) });

export function hoyNoche(c: Ctx): Bloque[] {
  const { E2, es, ui } = c, H = c.noc?.hoy, nm = (b: Bi) => (es ? b.es : b.en || b.es);
  if (!H) return [];
  const out: Bloque[] = [];
  if (c.noc?.baja) out.push(notaBaja(c, c.noc.baja));
  const fila = (x: FilaNoche): Fila => {
    const [tag, tone] = tagDe(c, x);
    return { key: x.numero, icon: x.k === "lista" ? "check" : "drink", t: `${x.who} · ${nm(x.svc)} · ${x.pax} ${x.pax === 1 ? E2("persona", "person") : E2("personas", "people")}`,
      s: `${x.numero} · ${x.esHoy ? E2("esta noche", "tonight") : nocheCorta(x.night, es)} · ${hNoche(x.llega)}${x.code ? ` · ${E2("código", "code")} ${x.code}` : ""}${x.dep ? ` · ${E2("depósito", "deposit")} ${usdN(x.dep)}` : ""}`,
      tag, tone, chev: true, onClick: () => c.det(`noche:${x.numero}`) };
  };
  if (H.dudas.length) out.push({ type: "rows", k: `${E2("MESAS QUE QUEDARON SIN MARCAR", "TABLES LEFT UNMARKED")} · ${H.dudas.length}`, items: H.dudas.map(fila) });
  if (H.esperan.length) out.push({ type: "rows", k: `${E2("MESAS QUE ESPERAN TU RESPUESTA", "TABLES AWAITING YOUR REPLY")} · ${H.esperan.length}`, items: H.esperan.map(fila) });
  if (H.mesas.length) out.push({ type: "rows", k: `${E2("MESAS DE ESTA NOCHE", "TONIGHT'S TABLES")} · ${H.mesas.length}`, items: H.mesas.map(fila) });
  if (H.lista.length) {
    const vivas = H.lista.filter((x) => x.st === "confirmed"), total = vivas.reduce((n, x) => n + x.pax, 0), dentro = vivas.reduce((n, x) => n + (x.inN ?? 0), 0);
    const q = String(ui.nqLista ?? "").trim().toLowerCase();
    const L = vivas.filter((x) => !q || x.who.toLowerCase().includes(q) || (x.code ?? "").includes(q) || x.numero.toLowerCase().includes(q));
    out.push({ type: "group", k: `${E2("LA LISTA DE ESTA NOCHE", "TONIGHT'S LIST")} · ${E2(`ENTRARON ${dentro} DE ${total}`, `${dentro} OF ${total} IN`)}` });
    out.push({ type: "field", k: E2("BUSCAR POR NOMBRE O CÓDIGO", "SEARCH BY NAME OR CODE"), val: String(ui.nqLista ?? ""), max: 30, ph: E2("Ej.: Ana o 4821", "e.g. Ana or 4821"), onChange: (v) => c.setUi({ nqLista: v.slice(0, 30) }) });
    for (const x of L.slice(0, 40)) out.push(entraron(c, `${x.who} · ${x.code ?? "—"}`, `${E2(`${x.pax} en la lista · llega ${hNoche(x.llega)}`, `${x.pax} on the list · arrives ${hNoche(x.llega)}`)}${x.desdeN != null ? ` · ${desdeL(c, x)}` : ""}`, x));
    if (!L.length) out.push({ type: "note", tone: "info", icon: "search", t: E2("Nadie en la lista con ese nombre o código.", "Nobody on the list with that name or code.") });
  }
  return out;
}

export function nocheDetalle(c: Ctx): Sec {
  const { E2, es, ui } = c, x = c.noc?.det, nm = (b: Bi) => (es ? b.es : b.en || b.es);
  if (!x && c.noc?.baja) return { blocks: [{ type: "head", t: E2("Reserva de Noche", "Nightlife booking"), onBack: c.closeDet }, notaBaja(c, c.noc.baja),
    // La ayuda que espera respuesta sí se contesta: con su plazo, dejarla sin respuesta decide el dinero.
    ...ayudaCita(c, (c.ruta.det ?? "").slice(6), E2("tu cliente", "your customer"))], ed: null };
  if (!x) return { blocks: [{ type: "head", t: E2("Reserva no encontrada", "Booking not found"), onBack: c.closeDet }, { type: "empty", icon: "drink", t: E2("Esa reserva no existe", "That booking does not exist"), s: E2("Puede ser de otro negocio.", "It may belong to another business.") }], ed: null };
  const lista = x.k === "lista";
  const stL = ({ pending: E2("ESPERA TU RESPUESTA", "AWAITING YOUR REPLY"), change_proposed: E2("PROPUSISTE OTRA HORA", "YOU PROPOSED ANOTHER TIME"), confirmed: lista ? E2("EN LA LISTA", "ON THE LIST") : E2("CONFIRMADA", "CONFIRMED"),
    declined: E2("NO HABÍA MESA", "NO TABLE"), expired: E2("VENCIÓ", "EXPIRED"), cancelled: E2("CANCELADA", "CANCELLED"), done: E2("CERRADA", "CLOSED") } as Record<string, string>)[x.st] ?? x.st.toUpperCase();
  const pay = rotuloPago(x.st, x.dicho, E2) ?? "—";
  const enLocal = (x as { resta?: number | null }).resta; // S-148 · sin Cobros, lo que pagan en el local lo dice el servidor
  const cu = x.mesa ? cuentaNoche(x.mesa, x.pay === "captured" ? x.dep : 0) : null;
  const out: (Bloque | null)[] = [
    cabezaDe(c, x.who, x.numero, { type: "head", eye: `${lista ? E2("LISTA", "LIST") : E2("MESA", "TABLE")} · ${stL}`, t: x.numero, s: `${x.who} · ${x.esHoy ? E2("esta noche", "tonight") : nocheCorta(x.night, es)} · ${hNoche(x.llega)}`, onBack: c.closeDet }),
    x.st === "pending" ? { type: "note", tone: "info", icon: "clock", t: x.resp != null ? (x.dep && x.pay === "held" ? E2(`Responde en ${x.resp} min. Si no, vence y pedimos que se suelte la retención del depósito de su tarjeta.`, `Reply within ${x.resp} min. Otherwise it expires and we ask for the deposit hold to come off their card.`) : E2(`Responde en ${x.resp} min. Si no, vence.`, `Reply within ${x.resp} min. Otherwise it expires.`)) : E2("Está por vencer.", "About to expire.") } : null,
    { type: "kv", items: [
      { k: lista ? E2("LISTA", "LIST") : E2("MESA", "TABLE"), v: nm(x.svc) }, { k: E2("PERSONAS", "PEOPLE"), v: String(x.pax) }, { k: E2("LLEGAN", "ARRIVE"), v: hNoche(x.llega) },
      ...(x.occ && OCC(es)[x.occ] ? [{ k: E2("OCASIÓN", "OCCASION"), v: OCC(es)[x.occ]! }] : []),
      { k: E2("EN LA PUERTA", "AT THE DOOR"), v: nm(x.puerta) }, { k: E2("EDAD", "AGE"), v: E2(`${x.edad}+ con identificación`, `${x.edad}+ with ID`) },
      ...(lista ? [] : [{ k: E2("DEPÓSITO", "DEPOSIT"), v: x.dep ? segunCobros(c, `${usdN(x.dep)} · ${pay}`, usdN(x.dep)) : E2("Sin depósito", "No deposit") }]),
      ...(cu?.total ? [{ k: E2("LES QUEDA POR PAGAR, APROXIMADO", "LEFT TO PAY, APPROXIMATE"), v: `${usdN(enLocal ?? cu.resta ?? 0)} · ${E2("sin impuesto ni propina", "before tax and tip")}` }] : []),
      ...(x.code ? [{ k: E2("CÓDIGO", "CODE"), v: x.code }] : []),
      ...(x.cupo != null && x.st === "pending" ? [{ k: E2("SI CONFIRMAS, QUEDAN", "IF YOU CONFIRM, LEFT"), v: E2(`${x.cupo} ${x.cupo === 1 ? "mesa" : "mesas"} de este tipo esa noche`, `${x.cupo} ${x.cupo === 1 ? "table" : "tables"} of this kind that night`) }] : []),
    ] },
    x.nota ? { type: "note", tone: "ink", icon: "bubble", t: `«${x.nota}»` } : null,
  ];
  if (c.noc?.baja) out.push(notaBaja(c, c.noc.baja)); // desde aquí no se confirma ni se cancela
  if (x.st === "pending" && !c.noc?.baja) {
    const otra = ui.nOtra === x.numero;
    out.push({ type: "acts", items: [
      { l: E2("Confirmar", "Confirm"), v: "primary", icon: "check", off: c.pending, onClick: () => c.run(() => nocheResponder(c.d.id, x.numero, "confirmar"), (r: { cobro?: CobroMesa }) => r?.cobro === "cobrado" ? E2("Confirmada: se cobró el depósito y le llegó su código.", "Confirmed: the deposit was charged and they got their code.")
        : r?.cobro === "retenido" ? E2("Confirmada: le llegó su código. El depósito sigue retenido, todavía no se cobró.", "Confirmed: they got their code. The deposit is still held, not charged yet.")
        : r?.cobro === "nosepudo" ? E2("Confirmada: le llegó su código. El depósito no se pudo cobrar.", "Confirmed: they got their code. The deposit could not be charged.") : E2("Confirmada: le llegó su código.", "Confirmed: they got their code.")) },
      { l: E2("Otra hora", "Another time"), v: "secondary", icon: "clock", off: c.pending || !x.slots.length, onClick: () => c.setUi({ nOtra: otra ? null : x.numero }) },
      { l: E2("No hay mesa", "No table"), v: "ghost", icon: "close", off: c.pending, onClick: () => c.run(() => nocheResponder(c.d.id, x.numero, "nohay"), tieneCobros(c) ? (r) => (r?.soltada ? notaAlSoltar(r.soltada, "negocio", E2) : E2("Listo: el cliente sabe y no se cobra nada.", "Done: the client knows and nothing is charged.")) : E2("Listo: el cliente ya lo sabe.", "Done: the client knows.")) }] });
    if (otra) out.push({ type: "chips", k: E2("¿A QUÉ HORA SÍ TIENES MESA?", "WHAT TIME DO YOU HAVE A TABLE?"), help: E2("EL CLIENTE TIENE 30 MIN PARA ACEPTAR", "THE CLIENT HAS 30 MIN TO ACCEPT"),
      items: x.slots.map((m) => ({ l: hNoche(m), v: "filter", onClick: () => c.run(() => nocheResponder(c.d.id, x.numero, "otra", m), E2(`Propusiste las ${hNoche(m)}.`, `You proposed ${hNoche(m)}.`), () => c.setUi({ nOtra: null })) })) });
  }
  if (x.st === "confirmed" && x.esHoy) {
    // S-70 · Fuera de su momento «Llegaron» está apagado, dice desde cuándo se puede y deja preguntarle al cliente.
    const e = x.entrada, temprano = !!e && !e.vale, dentro = x.llego || (x.inN ?? 0) > 0;
    if (lista && (!temprano || dentro)) out.push(entraron(c, E2("Entraron", "Got in"), E2(`De ${x.pax} en la lista. Pagan en la puerta lo que dice «En la puerta».`, `Of ${x.pax} on the list. They pay at the door what “At the door” says.`), x));
    else if (!lista && !dentro) {
      const yaPuede = x.nowN >= x.llega + x.hold, yaHora = x.nowN >= x.llega;
      out.push({ type: "acts", items: [
        { l: E2("Llegaron", "They arrived"), v: "primary", icon: "check", off: c.pending || temprano, onClick: () => c.run(() => nocheMarcar(c.d.id, x.numero, "llegaron"), E2("Listo: llegaron.", "Done: they arrived.")) },
        { l: E2("No llegaron", "No-show"), v: "secondary", icon: "clock", off: c.pending || !yaPuede || x.deshecha, onClick: () => c.run(() => nocheMarcar(c.d.id, x.numero, "nollegaron"), x.dep && x.pay === "captured" ? E2("Marcada: no llegaron. El depósito se queda contigo.", "Marked: no-show. You keep the deposit.") : E2("Marcada: no llegaron.", "Marked: no-show.")) },
        { l: E2("No entró: sin identificación", "Turned away: no ID"), v: "ghost", icon: "warning", off: c.pending || !yaHora || x.deshecha, onClick: () => c.run(() => nocheMarcar(c.d.id, x.numero, "noid"), E2("Marcada: no entró sin identificación.", "Marked: turned away without ID.")) }] });
      if (x.deshecha) out.push({ type: "note", tone: "info", icon: "clock", t: E2("Deshiciste la llegada. Si no vienen, déjala así: a las 6 AM se cierra sola y, si hay depósito, les preguntamos a ti y al cliente.", "You undid the arrival. If they do not come, leave it as it is: at 6 AM it closes on its own and, if there is a deposit, we ask you and the customer.") });
      else if (!yaPuede) out.push({ type: "note", tone: "info", icon: "clock", t: E2(`«No llegaron» se puede marcar desde las ${hNoche(x.llega + x.hold)} (su mesa se guarda ${x.hold} min).${yaHora ? "" : ` «Sin identificación», desde las ${hNoche(x.llega)}.`}`, `“No-show” can be marked from ${hNoche(x.llega + x.hold)} (the table is held ${x.hold} min).${yaHora ? "" : ` “No ID”, from ${hNoche(x.llega)}.`}`) });
    }
    if (temprano && !dentro) {
      out.push({ type: "note", tone: "info", icon: "clock", t: `${lista ? E2("«Entraron»", "“Got in”") : E2("«Llegaron»", "“They arrived”")}: ${nm(e!.msg!)}${e!.pedido === "declined" ? E2(" El cliente prefiere esperar a su hora.", " The customer prefers to wait for the time.") : e!.puedeProponer ? E2(" Si ya están ahí, pregúntale al cliente.", " If they are already there, ask the customer.") : ""}` });
      if (e!.puedeProponer) out.push({ type: "acts", items: [{ l: E2("Preguntarle si ya llegó", "Ask if they are here"), v: "secondary", icon: "bubble", off: c.pending, onClick: () => c.run(() => nocheAdelantar(c.d.id, x.numero), E2("Le preguntamos. Con su sí ya puedes marcarlo.", "We asked. With their yes you can mark it.")) }] });
    }
    if (dentro) out.push({ type: "acts", items: [{ l: lista ? E2("Deshacer la entrada", "Undo the entry") : E2("Deshacer «Llegaron»", "Undo “They arrived”"), v: "ghost", icon: "close", off: c.pending, onClick: () => c.run(() => nocheDeshacer(c.d.id, x.numero), E2("Listo: la reserva volvió a como estaba.", "Done: the booking is back to how it was.")) }] });
  }
  // D2 · La noche se cerró sin marcar: el local dice si llegaron. Lo del cliente no se enseña hasta que se cierre.
  if (x.detalle === "por_aclarar") {
    out.push({ type: "note", tone: "info", icon: "clock", t: x.fueNeg == null ? E2(`Esta mesa quedó sin marcar. Di si llegaron: tienes ${x.horas ?? 1} h. Si dices que no llegaron, se lo avisamos al cliente y tiene su plazo para contestar; si nadie contesta, su depósito vuelve al cliente; si tú y el cliente dicen cosas distintas, lo decide To’Latino.`, `This table was left unmarked. Say whether they arrived: you have ${x.horas ?? 1} h. If you say they did not arrive, we let the customer know and they get their time to answer; if nobody answers, the deposit goes back to the customer; if you and the customer say different things, To’Latino decides.`)
      : x.fueNeg === false ? E2(`Dijiste que no llegaron. Se lo avisamos al cliente: le quedan ${x.horas ?? 1} h para contestar, desde que el aviso le llega. Si no contesta, vale lo que dijiste; si dice que sí estuvo, pide ayuda o el aviso no le puede llegar, lo decide To’Latino.`, `You said they did not arrive. We are letting the customer know: they have ${x.horas ?? 1} h left to answer, from when the notice reaches them. If they do not answer, what you said counts; if they say they were there, ask for help or the notice cannot reach them, To’Latino decides.`)
      : E2(`Dijiste que sí llegaron. El cliente tiene ${x.horas ?? 1} h para decir lo suyo.`, `You said they arrived. The customer has ${x.horas ?? 1} h to answer.`) });
    if (x.fueNeg == null) out.push({ type: "acts", items: [
      { l: E2("Sí llegaron", "They arrived"), v: "primary", icon: "check", off: c.pending, onClick: () => c.run(() => nocheAclarar(c.d.id, x.numero, true), E2("Listo: quedó tu respuesta.", "Done: your answer is saved.")) },
      { l: E2("No llegaron", "No-show"), v: "secondary", icon: "clock", off: c.pending, onClick: () => c.run(() => nocheAclarar(c.d.id, x.numero, false), E2("Listo: quedó tu respuesta.", "Done: your answer is saved.")) }] });
  }
  if (x.detalle === "nadie_dijo") out.push({ type: "note", tone: "ink", icon: "clock", t: !tieneCobros(c) ? E2("Nadie dijo a tiempo si llegaron.", "Nobody said in time whether they arrived.") : x.pay === "refunded" || x.pay === "released" ? E2("Nadie dijo a tiempo si llegaron: el depósito volvió al cliente.", "Nobody said in time whether they arrived: the deposit went back to the customer.") : E2("Nadie dijo a tiempo si llegaron: pedimos que el depósito vuelva al cliente.", "Nobody said in time whether they arrived: we are requesting that the deposit go back to the customer.") });
  if (x.detalle === "resuelta") out.push({ type: "note", tone: "ink", icon: "check", t: !tieneCobros(c) ? E2("El equipo de To’Latino ya decidió este caso.", "The To’Latino team has decided this case.") : E2(`El equipo de To’Latino ya decidió este caso. El depósito: ${pay}.`, `The To’Latino team has decided this case. The deposit: ${pay}.`) });
  if (x.detalle === "en_ayuda") out.push({ type: "note", tone: "ink", icon: "help", t: !tieneCobros(c) ? E2("No quedó claro si llegaron: lo revisa el equipo de To’Latino.", "It is not clear whether they arrived: the To’Latino team is reviewing it.") : E2("No quedó claro si llegaron: lo revisa el equipo de To’Latino. El depósito sigue como está hasta entonces.", "It is not clear whether they arrived: the To’Latino team is reviewing it. The deposit stays as it is until then.") });
  if (x.st === "confirmed" && !lista && !x.llego && !c.noc?.baja) {
    const k = `ncx:${x.numero}`, mot = (ui[k] as string | undefined) ?? null, falta = notaCobros(c, (x as { pideCobros?: boolean }).pideCobros ?? hayQueDevolver({ status: x.st, pay: x.pay }));
    if (falta) out.push(falta);
    else if (mot == null) out.push({ type: "acts", items: [{ l: E2("Cancelar la mesa", "Cancel the table"), v: "ghost", icon: "close", off: c.pending, onClick: () => c.setUi({ [k]: "" }) }] });
    else {
      out.push({ type: "note", tone: "danger", icon: "warning", t: !tieneCobros(c) ? E2("Queda en tu historial. Escribe el motivo: el cliente lo ve.", "It stays on your record. Write the reason: the client sees it.") : E2("Si cancelas, le mandamos al cliente la devolución completa de su depósito y te decimos si salió. Queda en tu historial. Escribe el motivo: el cliente lo ve.", "If you cancel, we send the client the full refund of their deposit and tell you whether it went through. It stays on your record. Write the reason: the client sees it.") });
      out.push({ type: "field", k: E2("MOTIVO", "REASON"), val: mot, max: 200, ph: E2("Ej.: evento privado esa noche", "E.g. private event that night"), onChange: (v) => c.setUi({ [k]: v.slice(0, 200) }) });
      out.push({ type: "acts", items: [
        { l: segunCobros(c, E2("Sí, cancelar y devolver", "Yes, cancel and refund"), E2("Sí, cancelar", "Yes, cancel")), v: "primary", icon: "close", off: c.pending || mot.trim().length < 4, onClick: () => c.run(() => nocheCancelarNeg(c.d.id, x.numero, mot), (r: { devolucion?: DevCuenta }) => { const t = textoPanelCancelar(r?.devolucion); return `${E2("Cancelada.", "Cancelled.")} ${segunCobros(c, E2(t.es, t.en), "")}`.trim(); }, () => c.setUi({ [k]: null })) },
        { l: E2("No, volver", "No, go back"), v: "ghost", off: c.pending, onClick: () => c.setUi({ [k]: null }) }] });
    }
  }
  if (x.motivoNeg) out.push({ type: "note", tone: "ink", icon: "close", t: E2(`Cancelaste: «${x.motivoNeg}».`, `You cancelled: “${x.motivoNeg}”.`) });
  out.push(...ayudaCita(c, x.numero, x.who));
  out.push({ type: "rows", k: E2("LÍNEA DE TIEMPO", "TIMELINE"), items: x.linea.map((e, i): Fila => ({ key: `e${i}`, icon: "clock", t: e.note ? nm(e.note) : verbo(e.kind, es),
    s: new Date(e.at).toLocaleString(es ? "es-US" : "en-US", { timeZone: "America/New_York", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) })) });
  return { blocks: out, ed: null };
}
function verbo(k: string, es: boolean) {
  const V: Record<string, [string, string]> = { night_said: ["El cliente contestó", "The customer answered"], night_biz_said: ["Contestaste", "You answered"], night_list: ["Se anotó en la lista", "Joined the list"], night_sent: ["Pidió la mesa", "Requested the table"], night_ok: ["Confirmaste", "You confirmed"], night_no: ["No había mesa", "No table"],
    night_alt: ["Propusiste otra hora", "You proposed another time"], alt_accepted: ["Aceptó la otra hora", "Accepted the other time"], alt_declined: ["No le sirvió la otra hora", "The other time did not work"],
    night_exp: ["Venció sin respuesta", "Expired without reply"], night_cx: ["Canceló", "Cancelled"], night_cx_kept: ["Canceló después del corte", "Cancelled after the cutoff"], night_biz_cx: ["Cancelaste", "You cancelled"],
    night_in: ["Entraron", "Got in"], night_in_undo: ["Deshiciste la llegada", "You undid the arrival"], night_early_ask: ["Le preguntaste si ya llegó", "You asked if they were here"], night_early_yes: ["Dijo que ya llegó", "They said they are here"], night_early_no: ["Prefiere esperar a su hora", "They prefer to wait for the time"], night_noshow: ["No llegaron", "No-show"], night_noid: ["No entró: sin identificación", "Turned away: no ID"], cancelled: ["Cancelada", "Cancelled"],
    payment_captured: ["Se cobró el depósito", "Deposit charged"], payment_released: ["Se liberó el depósito", "Deposit released"], refund: ["Se devolvió el depósito", "Deposit refunded"] };
  const v = V[k]; return v ? v[es ? 0 : 1] : k;
}
