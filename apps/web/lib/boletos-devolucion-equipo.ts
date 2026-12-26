import "server-only";
/* 23 dic · La devolución de un boleto que hace el EQUIPO (Colas › Ayuda y Soporte): qué se puede hacer con esa compra, quién lo paga y qué pasa con el boleto. Lo decide el
   servidor mirando los cobros, nunca la hoja:
   · «repetido»  hay de verdad dos cobros capturados de la misma compra: vuelve entero el que sobra, el organizador conserva lo de la compra buena y ese boleto vale;
   · «normal»    hay un solo cobro: vuelve lo de los boletos válidos, sale del organizador (To'Latino no cobra su comisión) y esos boletos se anulan;
   · «cortesia»  la paga To'Latino (refunds.keep_transfer, 0818): el boleto vale y al organizador no se le descuenta nada.
   La hoja enseña `dice` antes de confirmar y manda la `huella` de lo que enseñó; al anotar, con las órdenes y sus cobros bloqueados, se vuelve a mirar: si algo cambió (otra
   persona ya devolvió), no se hace nada. Lo que se hizo queda en UNA frase (`que`: operation_events 'team_refund', la auditoría y los dos avisos) y todos leen esa.
   Guardián boletosDineroJusto; pruebas pruebas/e2e/evt-equipo-dinero.cjs. */
import type { PoolClient } from "pg";
import { db } from "./db";
import { hayAcceso, ponerAcceso, qAcceso, txAcceso } from "./acceso-db";
import { esSuPersona } from "./su-persona";
import { usd } from "./dinero-comun";
import { DEVUELTO_COBRO, DEVUELTO_EN_DUDA } from "./boletos-ventana";
import type { Bi } from "./evt-comun";

type Q = { query: PoolClient["query"] };
export type ModoDev = "repetido" | "normal" | "cortesia";
export type OpcionDev = { k: ModoDev; huella: string; monto: number; l: Bi; dice: Bi };
type Cobro = { id: string; op: string; num: string; st: string; cx: string | null; amt: number; fee: number; resto: number; duda: boolean; disp: boolean; min: number; firma: string; validos: number; usados: number };
type Plan = OpcionDev & { pago: string; opId: string; num: string; buena: string | null; anula: number; vale: boolean; queda: boolean };
/* Dos compras iguales en estos minutos pueden ser la misma pagada dos veces. Lo confirma la persona del equipo: la hoja le dice cuáles son. */
const MIN_IGUALES = 30;
const NADA_DISPUTA: Bi = { es: "Ese cobro está en disputa con el banco: el dinero va por ahí. Una devolución aquí lo pagaría dos veces.", en: "That charge is in dispute with the bank: the money goes through there. A refund here would pay it twice." };
const NADA: Bi = { es: "A esta orden no le queda nada cobrado por devolver.", en: "This order has nothing left to refund." };
const boletos = (n: number): Bi => ({ es: n === 1 ? "1 boleto" : `${n} boletos`, en: n === 1 ? "1 ticket" : `${n} tickets` });

/* Los cobros capturados de la persona para esa fecha: los de su orden y los de sus otras órdenes de lo mismo. */
async function mirar(c: Q, opId: string, bloquear: boolean): Promise<{ planes: Plan[]; aviso: Bi | null }> {
  const ops = (await c.query<{ id: string }>(
    `select z.id::text from operations o join operations z on z.user_id = o.user_id and z.kind = 'tickets' and z.pay_mode = 'app' and z.details->>'event_date_id' = o.details->>'event_date_id'
      where o.id = $1::bigint and o.kind = 'tickets' and o.pay_mode = 'app' order by z.id limit 200`, [opId])).rows.map((x) => x.id);
  if (!ops.length) return { planes: [], aviso: NADA };
  if (bloquear) {
    // Siempre en el mismo orden (órdenes por id y después sus cobros): dos personas del equipo a la vez pasan de una en una, y la segunda ve lo que hizo la primera.
    await c.query(`select 1 from operations where id = any($1::bigint[]) order by id for update`, [ops]);
    await c.query(`select 1 from payments where operation_id = any($1::bigint[]) order by id for update`, [ops]);
  }
  const L = (await c.query<Cobro>(
    `select p.id::text, o.id::text as op, o.number as num, o.status as st, o.cancelled_by as cx, p.amount_cents as amt, p.fee_cents as fee,
            greatest(0, p.amount_cents - ${DEVUELTO_COBRO})::int as resto, ${DEVUELTO_EN_DUDA} as duda,
            exists (select 1 from disputes d where d.payment_id = p.id and d.status in ('needs_response', 'under_review', 'lost', 'accepted')) as disp,
            (extract(epoch from coalesce(p.captured_at, p.held_at, p.created_at)) / 60)::float8 as min,
            coalesce((select string_agg((l.options->0->>'k') || ':' || (l.options->0->>'id') || 'x' || l.qty || '@' || l.unit_price_cents, ',' order by l.options->0->>'k', l.options->0->>'id') from operation_lines l where l.operation_id = o.id), '') || '=' || o.total_cents as firma,
            (select count(*)::int from tickets t where t.operation_id = o.id and t.kind = 'paid' and t.status = 'valid') as validos,
            (select count(*)::int from tickets t where t.operation_id = o.id and t.kind = 'paid' and t.status = 'used') as usados
       from payments p join operations o on o.id = p.operation_id
      where p.operation_id = any($1::bigint[]) and p.kind = 'full' and p.status in ('captured', 'partially_refunded') order by p.id`, [ops])).rows;
  const { previoDevolucionTotal, EN_DUDA } = await import("./boletos-despues");
  // No se sabe cuánto volvió ya de su cobro (una nuestra en camino que Stripe pudo hacer): ninguna salida hasta que se confirme.
  if (L.some((p) => p.op === opId && p.duda && !p.disp)) return { planes: [], aviso: EN_DUDA };
  const mios = L.filter((p) => p.op === opId && p.resto > 0);
  // La compra que se queda tiene que ser buena de verdad: si el banco la tiene en disputa, su dinero puede volver por ahí y devolver «la repetida» lo pagaría dos veces.
  const buenaDe = (p: Cobro) => p.st === "confirmed" && !p.disp && !p.duda && p.resto > 0 && p.validos + p.usados > 0;
  let rep: { p: Cobro; buena: Cobro; iguales: boolean } | null = null;
  // (a) Dos cobros en la misma orden: sobra el último.
  if (mios.length > 1 && mios.some((p) => p.disp)) return { planes: [], aviso: NADA_DISPUTA };
  if (mios.length > 1) rep = { p: mios[mios.length - 1]!, buena: mios[0]!, iguales: false };
  for (const p of L) for (const b of L) {
    if (rep || p.op === b.op || (p.op !== opId && b.op !== opId) || p.firma !== b.firma || !buenaDe(b) || p.duda || !(p.resto > 0)) continue;
    // (b) Una orden que el sistema anuló y que Stripe sí cobró, con la misma compra hecha en otra.
    if (p.st === "cancelled" && p.cx === "system" && p.validos + p.usados === 0) rep = { p, buena: b, iguales: false };
  }
  for (const p of L) for (const b of L) {
    if (rep || p.op === b.op || (p.op !== opId && b.op !== opId) || p.firma !== b.firma || !buenaDe(b) || !buenaDe(p)) continue;
    // (c) La misma compra entera dos veces seguidas: vuelve la segunda (la primera, si la segunda ya se usó).
    if (p.resto === p.amt && b.resto === b.amt && p.usados === 0 && Math.abs(p.min - b.min) <= MIN_IGUALES && (Number(p.id) > Number(b.id) || b.usados > 0)) rep = { p, buena: b, iguales: true };
  }
  // «Sigue valiendo» solo de una orden confirmada a la que le queda un boleto válido (sin boletos, o ya usados, no se dice).
  const vale = (p: Cobro) => p.st === "confirmed" && p.validos > 0;
  const planes: Plan[] = [];
  const poner = (k: ModoDev, p: Cobro, monto: number, anula: number, buena: Cobro | null, l: Bi, dice: Bi) =>
    planes.push({ k, pago: p.id, opId: p.op, num: p.num, buena: buena?.num ?? null, monto, anula, vale: vale(buena ?? p), queda: (buena ?? p).st === "confirmed", l, dice, huella: `${k}:${p.id}:${monto}:${anula}` });
  if (rep && !rep.p.disp) {
    const { p, buena, iguales } = rep, m = usd(p.resto), b = boletos(p.validos), n = Math.round(Math.abs(p.min - buena.min)), mins: Bi = n < 1 ? { es: "menos de 1 min", en: "less than 1 min" } : { es: `${n} min`, en: `${n} min` };
    if (iguales) {
      const v = await previoDevolucionTotal(c, p.op, p.fee, p.resto);
      if (v.n > 0 && v.total === p.resto) poner("repetido", p, p.resto, v.n, buena, { es: `Compra repetida ${p.num} · ${m}`, en: `Duplicate purchase ${p.num} · ${m}` }, {
        es: `Hay dos compras iguales con ${mins.es} de diferencia: ${buena.num} y ${p.num}. Vuelve entera ${p.num} (${m}) y se ${v.n === 1 ? "anula su boleto" : `anulan sus ${b.es}`}. ${vale(buena) ? `${buena.num} sigue valiendo y el` : "El"} organizador conserva lo de la compra ${buena.num}.`,
        en: `There are two identical purchases ${mins.en} apart: ${buena.num} and ${p.num}. ${p.num} is refunded in full (${m}) and its ${v.n === 1 ? "ticket is" : `${b.en} are`} voided. ${vale(buena) ? `${buena.num} stays valid and the` : "The"} organizer keeps the money from purchase ${buena.num}.` });
    } else poner("repetido", p, p.resto, 0, buena, { es: `Cobro repetido · ${m}`, en: `Duplicate charge · ${m}` }, {
      es: `Hay dos cobros de la misma compra${p.num === buena.num ? ` (${p.num})` : ` (${buena.num} y ${p.num})`}. Vuelve entero el que sobra: ${m}.${buena.st === "confirmed" ? ` El organizador conserva lo de la compra buena${vale(buena) ? " y el boleto sigue valiendo" : ""}.` : " La orden está anulada y no tiene boletos."}`,
      en: `There are two charges for the same purchase${p.num === buena.num ? ` (${p.num})` : ` (${buena.num} and ${p.num})`}. The extra one is refunded in full: ${m}.${buena.st === "confirmed" ? ` The organizer keeps the money from the good purchase${vale(buena) ? " and the ticket stays valid" : ""}.` : " The order is voided and has no tickets."}` });
  }
  // Con un cobro repetido de verdad, eso es lo que se devuelve. Con dos compras iguales pudo querer las dos: también quedan las otras salidas.
  if (!rep || rep.iguales) {
    const p = mios.find((x) => !x.disp);
    if (p) {
      const v = p.st === "confirmed" ? await previoDevolucionTotal(c, p.op, p.fee, p.resto) : { n: 0, total: 0 };
      const b = boletos(v.n), uno = v.n === 1;
      if (v.total > 0) poner("normal", p, v.total, v.n, null, { es: `Devolución normal · ${usd(v.total)}`, en: `Regular refund · ${usd(v.total)}` }, {
        es: `Hay un solo cobro de ${p.num}. Vuelven ${usd(v.total)}: los paga el organizador (To'Latino no le cobra su comisión) y ${uno ? "el boleto se anula: ya no entra" : `los ${b.es} se anulan: ya no entran`}.`,
        en: `There is only one charge for ${p.num}. ${usd(v.total)} is refunded: the organizer pays it (To'Latino does not charge its fee) and ${uno ? "the ticket is voided: it no longer gets in" : `the ${b.en} are voided: they no longer get in`}.` });
      // Sin boletos: Stripe cobró una orden que el sistema anuló. No hay nada que anular: vuelve todo.
      else if (p.st === "cancelled" && p.validos + p.usados === 0) poner("normal", p, p.resto, 0, null, { es: `Devolver el cobro · ${usd(p.resto)}`, en: `Refund the charge · ${usd(p.resto)}` }, {
        es: `La orden ${p.num} se anuló y el banco la cobró: no dejó boletos. Vuelve todo (${usd(p.resto)}) y al organizador no le queda nada de ella.`, en: `Order ${p.num} was voided and the bank charged it: it left no tickets. Everything goes back (${usd(p.resto)}) and the organizer keeps nothing from it.` });
      if (p.st === "confirmed" && p.validos + p.usados > 0) poner("cortesia", p, p.resto, 0, null, { es: "Cortesía de To'Latino", en: "Courtesy from To'Latino" }, {
        es: `La paga To'Latino, hasta ${usd(p.resto)}. Al organizador no se le descuenta nada${vale(p) ? " y el boleto sigue valiendo" : ""}.`, en: `To'Latino pays it, up to ${usd(p.resto)}. Nothing is taken from the organizer${vale(p) ? " and the ticket stays valid" : ""}.` });
    }
  }
  return { planes, aviso: planes.length ? null : L.some((p) => p.op === opId && p.disp) || rep?.p.disp ? NADA_DISPUTA : NADA };
}

/* Lo que la hoja enseña (sin bloquear). null: la operación no es de boletos. */
export async function previoEquipo(staffId: string, opId: string): Promise<{ opciones: OpcionDev[]; aviso: Bi | null } | null> {
  if (!/^\d{1,18}$/.test(String(opId))) return null;
  return txAcceso({ equipo: staffId }, async (c) => {
    if (!(await c.query(`select 1 from operations where id = $1::bigint and kind = 'tickets'`, [opId])).rowCount) return null;
    const { planes, aviso } = await mirar(c, opId, false);
    return { opciones: planes.map(({ k, huella, monto, l, dice }) => ({ k, huella, monto, l, dice })), aviso };
  });
}

/* Lo que se hizo, dicho una vez para todos (la persona, el organizador y la auditoría). */
function queSeHizo(x: Plan, monto: number): Bi {
  const m = usd(monto), b = boletos(x.anula);
  if (x.k === "cortesia") return { es: `Cortesía de ${m} en la orden ${x.num}: la paga To'Latino. ${x.vale ? "El boleto sigue valiendo y al" : "Al"} organizador no se le descuenta nada.`, en: `${m} courtesy on order ${x.num}: To'Latino pays it. ${x.vale ? "The ticket stays valid and nothing" : "Nothing"} is taken from the organizer.` };
  if (x.k === "normal") return x.anula ? { es: `Devolución de ${m} de la orden ${x.num}: la paga el organizador y ${x.anula === 1 ? "su boleto quedó anulado" : `sus ${b.es} quedaron anulados`}.`, en: `${m} refund on order ${x.num}: the organizer pays it and its ${x.anula === 1 ? "ticket was" : `${b.en} were`} voided.` }
    : { es: `Devolución de ${m} de la orden ${x.num}, que se anuló y no dejó boletos.`, en: `${m} refund on order ${x.num}, which was voided and left no tickets.` };
  // Lo de la compra que se queda: solo si la orden sigue viva; «sigue valiendo», solo con un boleto válido.
  const Q: Bi = !x.queda ? { es: "", en: "" } : x.vale ? { es: `la compra ${x.buena} sigue valiendo y el organizador conserva lo de ella`, en: `purchase ${x.buena} stays valid and the organizer keeps its money` } : { es: `el organizador conserva lo de la compra ${x.buena}`, en: `the organizer keeps the money from purchase ${x.buena}` };
  const May = (t: string) => t && ` ${t[0]!.toUpperCase()}${t.slice(1)}.`;
  return x.anula ? { es: `Devolución de la compra repetida ${x.num}: ${m}. ${x.anula === 1 ? "Su boleto quedó anulado" : `Sus ${b.es} quedaron anulados`}; ${Q.es}.`, en: `Refund of the duplicate purchase ${x.num}: ${m}. Its ${x.anula === 1 ? "ticket was" : `${b.en} were`} voided; ${Q.en}.` }
    : { es: `Devolución del cobro repetido de la orden ${x.num}: ${m}.${May(Q.es)}`, en: `Refund of the duplicate charge on order ${x.num}: ${m}.${May(Q.en)}` };
}
export type EleccionDev = { modo: ModoDev; huella: string };
export type DevAnotada = { rf: string; monto: number; pago: string; conBoletos: boolean; que: Bi; aviso: { op: string; holders: string[]; fecha: string | null } };
export function eleccionOk(x: unknown): EleccionDev | null {
  const o = (x ?? {}) as { modo?: unknown; huella?: unknown };
  return (o.modo === "repetido" || o.modo === "normal" || o.modo === "cortesia") && typeof o.huella === "string" && /^[a-z]{6,8}:\d{1,18}:\d{1,9}:\d{1,4}$/.test(o.huella) ? { modo: o.modo, huella: o.huella } : null;
}
const CAMBIO: Bi = { es: "Esta orden cambió mientras la mirabas (otra devolución, o un boleto que ya entró). No se devolvió nada: ciérrala y ábrela otra vez.", en: "This order changed while you were looking at it (another refund, or a ticket already used). Nothing was refunded: close it and open it again." };
/* Lo elegido, mirado otra vez con las órdenes bloqueadas: qué cobro y cuánto. Soporte lo pide antes (su libro anota el cobro y el monto primero). */
export async function planEquipo(c: PoolClient, opId: string, e: EleccionDev, centavos: number): Promise<{ ok: true; plan: Plan; monto: number } | { ok: false; msg: Bi }> {
  if (!(await hayAcceso(c))) await ponerAcceso(c, { sistema: "devolucion-equipo" }); // quien llama ya declaró a la persona del equipo; se respeta
  const { planes, aviso } = await mirar(c, opId, true);
  const plan = planes.find((p) => p.k === e.modo && p.huella === e.huella);
  if (!plan) return { ok: false, msg: planes.length ? CAMBIO : aviso ?? CAMBIO };
  if (plan.k !== "cortesia") return { ok: true, plan, monto: plan.monto };
  if (!(centavos > 0) || centavos > plan.monto) return { ok: false, msg: { es: `Escribe cuánto paga To'Latino: hasta ${usd(plan.monto)}.`, en: `Write how much To'Latino pays: up to ${usd(plan.monto)}.` } };
  return { ok: true, plan, monto: centavos };
}
/* `anotar`: cobros › anotarDevolucionPago llamado por quien abrió la transacción y declaró quién pide (Seguridad · S-02). */
/* La devolución, con su llave, en la transacción de quien decide (que audita con `que`). Después del commit: mandarEquipo y avisarEquipo. */
async function anotarDentro(c: PoolClient, x: { opId: string; eleccion: EleccionDev; centavos: number; actor: string; motivo: string; idem: string },
  anotar: (x: Omit<Parameters<typeof import("./cobros").anotarDevolucionPago>[1], "por">) => ReturnType<typeof import("./cobros").anotarDevolucionPago>): Promise<{ ok: true; d: DevAnotada } | { ok: false; msg: Bi }> {
  if (!(await hayAcceso(c))) await ponerAcceso(c, { equipo: x.actor });
  const uid = (await c.query<{ u: string | null }>(`select user_id::text as u from operations where id = $1::bigint`, [x.opId])).rows[0]?.u ?? null;
  if (await esSuPersona(c, x.actor, uid)) return { ok: false, msg: { es: "Ese dinero es para tu cuenta, o para una que se juntó con la tuya: la devolución la hace otra persona del equipo.", en: "That money goes to your account, or one merged with yours: another team member makes the refund." } };
  const v = await planEquipo(c, x.opId, x.eleccion, x.centavos);
  if (!v.ok) return v;
  const { plan, monto } = v;
  let rf: string, holders: string[] = [];
  if (plan.anula > 0) {
    const t = await (await import("./boletos-despues")).anotarDevolucionTotal(c, { op: plan.opId, por: "admin", actor: x.actor, byKind: "staff", idem: x.idem, motivo: x.motivo, usados: false });
    if (!t.rf || t.total !== plan.monto) return { ok: false, msg: CAMBIO }; // no es lo que se enseñó: anotarEquipo deshace todo
    rf = t.rf; holders = t.holders.filter((h) => h !== t.uid);
  } else {
    const a = await anotar({ paymentId: plan.pago, centavos: monto, actorId: x.actor, motivo: x.motivo, idem: x.idem, conservar: plan.k === "cortesia" });
    if (!a.ok) return a;
    rf = a.id;
  }
  const que = queSeHizo(plan, monto);
  await c.query(`insert into operation_events (operation_id, kind, actor, actor_id, note) values ($1::bigint, 'team_refund', 'admin', $2, $3::jsonb)`, [plan.opId, x.actor, JSON.stringify({ ...que, devolucion: rf, modo: plan.k })]);
  const f = (await c.query<{ f: string | null }>(`select details->>'event_date_id' as f from operations where id = $1::bigint`, [plan.opId])).rows[0];
  return { ok: true, d: { rf, monto, pago: plan.pago, conBoletos: plan.anula > 0, que, aviso: { op: plan.opId, holders, fecha: plan.anula > 0 ? f?.f ?? null : null } } };
}
/* Con su punto de guardado: si no se puede, vuelve lo que alcanzó a tocar y quien llama deja escrito por qué en su libro. */
type Anotar = Parameters<typeof anotarDentro>;
export async function anotarEquipo(...[c, x, anotar]: Anotar): ReturnType<typeof anotarDentro> {
  if (!(await hayAcceso(c))) await ponerAcceso(c, { equipo: x.actor });
  await c.query("savepoint boletos_equipo");
  const r = await anotarDentro(c, x, anotar).catch(async (e: unknown): Promise<{ ok: false; msg: Bi }> => {
    // Lo que la base o el motor de boletos no dejan pasar porque la orden cambió se dice; cualquier otro fallo sigue siendo un fallo.
    const msg = (await import("./boletos-despues")).mensajeDe(e) ?? (/devolucion_de_mas|devolucion_sin_cobro|ticket_refund_lines_(boleto|linea)_idx/.test(String((e as Error)?.message)) ? CAMBIO : null);
    if (!msg) throw e;
    return { ok: false, msg };
  });
  if (!r.ok) await c.query("rollback to savepoint boletos_equipo");
  return r;
}
/* La pasarela. Una devolución con boletos la manda y la cierra el motor de los boletos (si Stripe no contesta sigue sola); las demás, cobros › ejecutarDevolucionPago. */
export async function esDeBoletos(rf: string): Promise<boolean> {
  return !!(await db().query(`select 1 from ticket_refund_lines where refund_id = $1::bigint limit 1`, [rf])).rowCount;
}
export async function mandarBoletos(rf: string, alCerrar?: import("./cobros").AlCerrar): Promise<{ ok: true } | { ok: false; enCamino: boolean; msg: Bi }> {
  const { ejecutarDevolucion, estadoDevolucion } = await import("./boletos-despues");
  if (await ejecutarDevolucion(rf, alCerrar)) return { ok: true };
  return (await estadoDevolucion(rf)) === "fallida" ? { ok: false, enCamino: false, msg: { es: "Stripe no hizo la devolución: el equipo de dinero tiene la alerta.", en: "Stripe did not make the refund: the money team has the alert." } }
    : { ok: false, enCamino: true, msg: { es: "Stripe no contestó. La devolución quedó en camino y se termina sola: no la repitas.", en: "Stripe did not answer. The refund is on its way and finishes by itself: do not repeat it." } };
}
/* Lo que pasa al decidir, salga como salga el dinero: los boletos anulados salen de Wallet, quien tenía uno que le pasaron se entera y su lugar se ofrece a la lista de espera. */
export async function avisarAnulados(d: DevAnotada): Promise<void> {
  if (!d.conBoletos) return;
  try {
    (await import("./pases/pronto")).pasesPronto();
    const o = await orden(d.aviso.op), { avisar } = await import("./avisos");
    if (o) for (const h of d.aviso.holders) await avisar(h, "bol_anulado", { codigo: { es: "Tu boleto", en: "Your ticket" }, evento: o.title, motivo: { es: "Se le devolvió a quien lo pagó", en: "It was refunded to the person who paid for it" } }, { href: "/cuenta/boletos", ref: ["tickets", o.num] });
    if (d.aviso.fecha) await (await import("./espera")).ofrecer(d.aviso.fecha);
  } catch (e) { console.error(`[boletos] aviso de la devolución ${d.rf}: ${String((e as Error)?.message ?? e).slice(0, 200)}`); }
}
const orden = async (op: string) => (await qAcceso<{ uid: string; biz: string; num: string; eid: string; title: Bi }>({ sistema: "devolucion-equipo" },
  `select o.user_id::text as uid, o.business_id as biz, o.number as num, o.details->>'event_id' as eid, o.details->'title' as title from operations o where o.id = $1::bigint`, [op])).rows[0];
/* El dinero SALIÓ (la llama quien marca la devolución 'done', una vez: al momento, el barrido o la consulta a Stripe): la persona y el organizador leen la misma frase que quedó
   anotada. Es el ÚNICO aviso a la persona por esto: sustituye a «Te devolvimos», «Tu caso quedó resuelto» y «Solicitud resuelta». Si Stripe dijo que no, no se avisa de nada. */
export async function avisarHecha(rf: string, caso: string | null): Promise<void> {
  try {
    const d = (await qAcceso<{ op: string; monto: number; que: Bi }>({ sistema: "devolucion-equipo" },
      `select v.operation_id::text as op, r.amount_cents as monto, jsonb_build_object('es', v.note->>'es', 'en', v.note->>'en') as que
         from refunds r join payments p on p.id = r.payment_id join operation_events v on v.operation_id = p.operation_id and v.kind = 'team_refund' and v.note->>'devolucion' = r.id::text
        where r.id = $1::bigint and r.status = 'done' limit 1`, [rf])).rows[0];
    const o = d && await orden(d.op);
    if (!d || !o) return;
    const { dineroDevolucion } = await import("./boletos-despues"), { avisar, avisarNegocio } = await import("./avisos"), dinero = dineroDevolucion("hecha", d.monto);
    await avisar(o.uid, "bol_dev_equipo", { evento: o.title, que: d.que, dinero }, { href: caso ? `/soporte?caso=${encodeURIComponent(caso)}` : `/eventos/orden/${o.num}`, ref: ["tickets", o.num] });
    await avisarNegocio(o.biz, "evt_dev_equipo", { evento: o.title, num: o.num, que: d.que }, { href: `/panel/${o.biz}/eventos?det=evt:${o.eid}`, ref: ["tickets", o.num] });
  } catch (e) { console.error(`[boletos] aviso de la devolución ${rf}: ${String((e as Error)?.message ?? e).slice(0, 200)}`); }
}
