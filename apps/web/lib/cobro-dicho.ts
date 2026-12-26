import "server-only";
import type { PoolClient } from "pg";
import { qAcceso } from "./acceso-db";
import { db } from "./db";
import { CAPTURA_TERMINAL, CAPTURA_TERMINAL_SQL, depositoCobrado, pagoDicho } from "./deposito-comun";
import { usd } from "./dinero-comun";

/* 25 dic (dinero) · Lo que se dice de un cobro sale de la base DESPUÉS de intentarlo, nunca de lo que se pidió. Lo usan los que cobran al confirmar (viajes, mudanzas, eventos privados,
   inscripciones, fiestas) y los que cobran al enviar o entregar (apartados con envío, mercado). El local de noche lo dice con sus palabras (cobroDicho) y lo de después va por aquí. Las citas tienen el suyo (cita-deposito.ts).
     · se cobró → se dice con su monto real;
     · el banco no contesta → «todavía no confirma»; la marca details.cobroPorDecir sigue y barrerCobrosPorDecir avisa una vez cuando se cobre (o cuando ya no se pueda);
     · ya no se puede cobrar → a los dos, una vez: a la persona, que no se le cobró nada; al negocio, que no cuente con ese dinero y qué puede hacer.
   Y el vigilante: una operación en pie cuya retención el banco ya soltó. No mueve dinero ni cancela nada: UNA alerta al equipo (cobrar:<cobro>, la misma de siempre) y un aviso a cada parte.
   Los avisos genéricos solo dicen el número y el monto (una inscripción puede ser de un menor). Prueba: pruebas/e2e/cobro-dicho.cjs. */
type Bi = { es: string; en: string };
/* Para el negocio: lo que lee quien lleva Cobros y, en `sin`, lo que lee el resto del equipo (qué hacer, sin montos ni lo que dijo el banco). */
export type BiEquipo = Bi & { sin: Bi };
type Leido = { id: string; num: string; kind: string; st: string; detail: string | null; mode: string | null; uid: string; biz: string; marca: string | null; pid: string | null; pi: string | null; pago: string | null; monto: number | null; codigo: string | null; pk: string | null; otra: boolean; cita: boolean; dicho: boolean; tienda: boolean; reservado: boolean; parte: boolean; comida: boolean; encargo: boolean; dia: string | null; sinsms: boolean };
export type EstadoCobro = "cobrado" | "despues" | "nunca" | "sin";
export type Dicho = { e: EstadoCobro; monto: string; cliente: Bi; negocio: BiEquipo };
const NADA: Bi = { es: "", en: "" };
/* Lo que lee del equipo quien no lleva Cobros. */
export const NO_ENTREGUES: Bi = { es: "no lo entregues todavía: el cobro no está confirmado. Avísale a quien lleva los cobros.", en: "do not hand it over yet: the payment is not confirmed. Tell whoever handles payments." };
export const SIN_CONFIRMAR: Bi = { es: "el cobro no está confirmado. Avísale a quien lleva los cobros.", en: "the payment is not confirmed. Tell whoever handles payments." };
const AVISA_COBROS: Bi = { es: "El cobro no está confirmado: avísale a quien lleva los cobros.", en: "The payment is not confirmed: tell whoever handles payments." };
const DET: Record<string, string> = { trip: "viaje", enrollment: "insc", party: "fiesta", private_event: "evp", hold: "apt", market_order: "merc", night: "noche", appointment: "cita" };
/* Lo que la persona puede pagar con otra tarjeta desde su pantalla (otra-tarjeta.ts): un pedido del mercado, o un apartado con envío o pagado en línea, que sigue en pie y no ha salido. Y un pedido de comida aceptado, también si ya va en camino.
   También el abono de un plan que la tienda ya aceptó. Las cuotas, un encargo y un pedido al por mayor tienen su propio camino. */
export const OTRA_TARJETA_SQL = `(o.pay_mode = 'app' and o.status in ('pending', 'change_proposed', 'confirmed') and (o.kind = 'market_order' and not coalesce(o.mayoreo, false)
  or o.kind = 'hold' and o.status = 'confirmed' and exists (select 1 from layaway_plans pl where pl.operation_id = o.id and pl.status = 'pending')
  or o.kind = 'order' and o.status = 'confirmed' and not exists (select 1 from operation_encargos en where en.operation_id = o.id)
  or o.kind = 'hold' and o.stage is distinct from 'on_the_way' and o.details->>'como' in ('envio', 'pagado') and not exists (select 1 from operation_encargos en where en.operation_id = o.id)))`;
/* Algo de la operación ya se cobró de verdad (en `payments`, sin alias). */
export const YA_COBRADO_SQL = `payments.status in ('captured', 'partially_refunded', 'refunded')`;
/* Los cargos de la app se congelan al pedir (operations_cargos_fijos): un pedido que los lleva no puede pasar a pagarse en la tienda (operations como `o`). */
export const CON_CARGOS_SQL = `(coalesce(o.service_fee_cents, 0) + coalesce(o.small_order_fee_cents, 0) > 0)`;
const leer = async (opId: string): Promise<Leido | null> => (await qAcceso<Leido>({ sistema: "cobros" },
  `select o.id::text, o.number as num, o.kind, o.status as st, o.status_detail as detail, o.mode, o.user_id::text as uid, o.business_id as biz, o.details->>'cobroPorDecir' as marca,
          p.id::text as pid, p.stripe_payment_intent as pi, p.status as pago, case when o.kind = 'market_order' and p.status = 'held' then least(h.monto, coalesce((o.details->>'approved_total')::int, h.monto)) else p.amount_cents end as monto, p.failure_code as codigo, p.kind as pk, ${OTRA_TARJETA_SQL} as otra, o.kind = 'appointment' and o.details ? 'depPorDecir' as cita, (o.kind = 'market_order' and o.details ? 'settled_at' or exists (select 1 from layaway_plans pl where pl.operation_id = o.id and pl.status <> 'pending')) as dicho, o.mode = 'pickup' and (o.kind = 'market_order' and not ${CON_CARGOS_SQL} and not exists (select 1 from payments where payments.operation_id = o.id and ${YA_COBRADO_SQL}) or o.details->>'como' = 'pagado') as tienda, exists (select 1 from payments where payments.operation_id = o.id and ${YA_COBRADO_SQL}) as parte, (o.details->>'rubro' in ('salud', 'fe') or o.details->>'neutro' = 'true' or (select b.category_id in ('NEG-SALUD', 'NEG-NINOS') from businesses b where b.id = o.business_id)) is true as reservado, o.kind = 'order' and o.status = 'confirmed' and not exists (select 1 from operation_encargos en where en.operation_id = o.id) as comida, exists (select 1 from operation_encargos en where en.operation_id = o.id) as encargo, to_char(o.scheduled_at at time zone (select ci.timezone from cities ci where ci.id = o.city_id), 'YYYY-MM-DD') as dia, coalesce(o.details->>'sms', '') = 'false' as sinsms
     from operations o left join lateral (select * from payments z where z.operation_id = o.id and z.kind in ('full', 'deposit', 'extra') order by (z.status = 'held') desc, (o.kind = 'market_order' and z.failure_code in ${CAPTURA_TERMINAL_SQL}) is true desc, z.id desc limit 1) p on true
       left join lateral (select sum(coalesce(z.held_cents, z.amount_cents))::int as monto from payments z where z.operation_id = o.id and z.kind in ('full', 'extra') and z.status = 'held' and (z.failure_code in ${CAPTURA_TERMINAL_SQL}) is true = (p.failure_code in ${CAPTURA_TERMINAL_SQL}) is true) h on true where o.id = $1::bigint`, [opId])).rows[0] ?? null;
const estado = (o: Leido): EstadoCobro => { const p = pagoDicho(o.st, o.pago, o.codigo); return !p ? "sin" : depositoCobrado(p) ? "cobrado" : p === "held" ? "despues" : "nunca"; };
const frase = (o: Leido): Dicho => {
  const e = estado(o), m = usd(o.monto ?? 0);
  if (e === "cobrado") return { e, monto: m, cliente: { es: ` Se cobraron ${m} en tu tarjeta.`, en: ` ${m} was charged to your card.` }, negocio: { es: ` Se cobraron ${m}.`, en: ` ${m} was charged.`, sin: { es: " El cobro ya está confirmado.", en: " The payment is confirmed." } } };
  if (e === "despues") return { e, monto: m, cliente: { es: ` Tu banco todavía no confirma el cobro de ${m}: siguen retenidos y te avisamos cuando se cobren.`, en: ` Your bank has not confirmed the ${m} charge yet: it is still on hold and we will tell you when it is charged.` },
    negocio: { es: ` El banco todavía no confirma el cobro de ${m}: lo seguimos intentando y te avisamos.`, en: ` The bank has not confirmed the ${m} charge yet: we keep trying and will tell you.`, sin: { es: " El cobro todavía no está confirmado: te avisamos.", en: " The payment is not confirmed yet: we will tell you." } } };
  if (e === "nunca") return { e, monto: m, cliente: { es: " No se pudo cobrar tu tarjeta: no se te cobró nada.", en: " Your card could not be charged: you were not charged anything." }, negocio: { es: ` Los ${m} no se pudieron cobrar.`, en: ` The ${m} could not be charged.`, sin: { es: ` ${AVISA_COBROS.es}`, en: ` ${AVISA_COBROS.en}` } } };
  return { e, monto: "", cliente: NADA, negocio: { ...NADA, sin: NADA } };
};
export const cobroDe = async (opId: string): Promise<Dicho> => { const o = await leer(opId); return o ? frase(o) : { e: "sin", monto: "", cliente: NADA, negocio: { ...NADA, sin: NADA } }; };

/* En la MISMA transacción que confirma (o que marca el envío): si el proceso se corta antes de decirlo, el barrido lo dice. */
export async function porDecir(c: Pick<PoolClient, "query">, opId: string): Promise<void> {
  await c.query(`update operations o set details = coalesce(o.details, '{}'::jsonb) || jsonb_build_object('cobroPorDecir', 'nuevo') where o.id = $1::bigint and o.pay_status = 'held'`, [opId]);
}
/* Un cobro que no salió fuera de `cobrarYDecir` (el mercado al liquidar, también desde el repartidor, DoorDash o el barrido): si ya no se puede, se dice ahora; si el banco no contesta, cuando se sepa. */
export async function quedaPorDecir(opId: string): Promise<void> {
  await db().query(`update operations o set details = coalesce(o.details, '{}'::jsonb) || jsonb_build_object('cobroPorDecir', 'espera') where o.id = $1::bigint and o.status in ('confirmed', 'done') and not (coalesce(o.details, '{}'::jsonb) ? 'cobroPorDecir')`, [opId]);
  await decirPendiente(opId);
}
const quitar = (id: string) => db().query(`update operations set details = details - 'cobroPorDecir' where id = $1::bigint and details ? 'cobroPorDecir'`, [id]);

/* Después de confirmar: se intenta el cobro, se lee lo que quedó y `avisa` lo dice con esas palabras. Un cobro que falla nunca deja sin aviso. */
export async function cobrarYDecir(opId: string, cobra: () => Promise<unknown>, avisa: (d: Dicho) => Promise<unknown>): Promise<Dicho> {
  await cobra().catch((e) => console.error(`[cobro] operación ${opId}: el cobro no terminó (el barrido lo reintenta): ${String((e as Error)?.message ?? e).slice(0, 200)}`));
  const d = await cobroDe(opId);
  await avisa(d);
  if (d.e === "despues") await db().query(`update operations set details = details || jsonb_build_object('cobroPorDecir', 'espera') where id = $1::bigint and details ? 'cobroPorDecir'`, [opId]);
  else if (d.e !== "nunca") await quitar(opId);
  else await decirPendiente(opId);
  return d;
}
/* De qué se habla: su número. En lo reservado (salud, niños), a quien no lleva Cobros solo el día. */
const elDia = (dia: string): Bi => { const f = (l: string) => new Intl.DateTimeFormat(l, { timeZone: "UTC", day: "numeric", month: "long" }).format(new Date(`${dia}T12:00:00Z`)); return { es: f("es-US"), en: f("en-US") }; };
const deQue = (o: Pick<Leido, "num" | "reservado" | "dia">): BiEquipo => {
  const d = o.dia ? elDia(o.dia) : null;
  return { es: o.num, en: o.num, sin: !o.reservado ? { es: o.num, en: o.num } : d ? { es: `Lo del ${d.es}`, en: `Your ${d.en} booking` } : { es: "Una reserva", en: "A booking" } };
};
export const deQueEs = async (opId: string): Promise<BiEquipo> => { const o = await leer(opId); return o ? deQue(o) : { es: "Un pedido", en: "An order", sin: { es: "Un pedido", en: "An order" } }; };
/* «la solicitud …» de una inscripción reservada: su número para quien lleva Cobros; para el resto, el día. */
export const solicitudDe = async (opId: string): Promise<BiEquipo> => { const o = await leer(opId), d = o?.dia ? elDia(o.dia) : null; return { es: `la solicitud ${o?.num ?? ""}`, en: `request ${o?.num ?? ""}`, sin: d ? { es: `la solicitud del ${d.es}`, en: `the ${d.en} request` } : { es: "una solicitud", en: "a request" } }; };
const enlaces = (o: Leido) => ({ c: async () => { const R = (await import("./cobros")).refDe(o.kind, o.num); return { href: R.href, ref: R.ref }; }, n: async () => ({ href: `/panel/${o.biz}/hoy?det=${DET[o.kind] ?? "ped"}:${o.num}`, ref: (await import("./cobros")).refDe(o.kind, o.num).ref }) });
/* La retención ya no sirve: un aviso a cada parte, una vez por retención y por momento (antes de aceptar, o ya aceptada). true = le quedó a los dos. */
async function avisarSinRetencion(o: Leido): Promise<boolean> {
  const av = await import("./avisos"), L = enlaces(o), antes = o.st === "pending" || o.st === "change_proposed", otra = o.otra && ["full", "extra", "deposit"].includes(o.pk ?? ""), m = usd(o.monto ?? 0);
  // Un encargo sin aceptar: al aceptarlo se cobra, y con la tarjeta muerta se cancela (encargos-ciclo › cobrarEncargo). No se promete arreglar el pago después.
  const enc = antes && o.encargo;
  const unaVez = `ret_no:${o.pi ?? o.pid}:${antes ? "antes" : "ya"}`;
  const c = await av.avisar(o.uid, otra ? "cobro_otra" : enc ? "cobro_no" : antes ? "cobro_solto" : "cobro_no", { num: o.num, monto: m, nada: o.parte ? { es: ": ese cobro no se hizo y lo que ya habías pagado sigue igual", en: ": that charge did not go through and what you already paid stays the same" } : { es: " y no se te cobró nada", en: " and you were not charged anything" }, sigue: enc ? { es: "Con esa tarjeta el negocio no puede aceptarlo: cancélalo y pídelo otra vez con otra.", en: "The business can't accept it with that card: cancel it and order again with another one." } : o.st === "done" ? { es: "Ya está cerrado: si queda algo por pagar, el negocio se pone de acuerdo contigo.", en: "It is already closed: if anything is left to pay, the business will agree on it with you." } : { es: "Sigue en pie: el negocio se pone de acuerdo contigo para el pago.", en: "It still stands: the business will agree on payment with you." } }, { ...(await L.c()), unaVez, sinSms: o.sinsms });
  // Cada salida que se dice existe en su pantalla: el mercado recogido se cobra en la tienda desde que está pesado; sin aceptar se dice «No puedo»; en camino se cierra.
  const S: Bi = o.kind === "hold" ? (o.tienda ? { es: "cobrarle en la caja o soltar el apartado", en: "charge them at the register or release the hold" } : { es: "soltar el apartado", en: "release the hold" })
    : antes ? { es: "decir que no puedes", en: "say you can't take it" } : o.detail === "camino" ? { es: "cerrarlo con «No se pudo entregar»", en: "close it with “Could not deliver”" }
    : o.tienda && ["pesado", "listo"].includes(o.detail ?? "") ? { es: "cobrarle en la tienda o cancelarlo", en: "charge them at the store or cancel it" } : { es: "cancelarlo", en: "cancel it" };
  const sigue: Bi = otra ? { es: `No lo entregues todavía: le pedimos otra tarjeta. También puedes ${S.es}.`, en: `Do not hand it over yet: we asked for another card. You can also ${S.en}.` }
    : enc ? { es: "Si lo aceptas, se cancela solo: le pedimos al cliente que lo pida otra vez con otra tarjeta. Puedes decir que no puedes.", en: "If you accept it, it cancels itself: we asked the customer to order again with another card. You can say you can't take it." }
    : antes ? { es: "Si aceptas, ese dinero no te llega por la app: ponte de acuerdo antes.", en: "If you accept, that money will not reach you through the app: agree on payment first." }
    : o.st === "done" ? { es: "Ya está cerrado y ese dinero no te va a llegar por la app.", en: "It is already closed and that money will not reach you through the app." }
    : { es: "Sigue en pie: ponte de acuerdo con la persona para el pago.", en: "It still stands: agree on payment with the person." };
  const n = await av.avisarNegocio(o.biz, "biz_cobro_no", { num: deQue(o), dice: { es: `el banco no deja cobrar ${m}. ${sigue.es}`, en: `the bank will not allow the ${m} charge. ${sigue.en}`,
    sin: otra ? NO_ENTREGUES : SIN_CONFIRMAR } }, { ...(await L.n()), unaVez });
  return c !== false && n !== false;
}

/* Lo que quedó por decir de una operación: cuando ya se cobró, o cuando ya no se puede. Se quita la marca solo si a cada uno le quedó su aviso. */
export async function decirPendiente(opId: string): Promise<void> {
  const o = await leer(opId);
  if (!o?.marca) return;
  // Se canceló o se cerró mientras tanto: su salida ya dice qué pasó con el dinero.
  if (o.st !== "confirmed" && o.st !== "done") { await quitar(o.id); return; }
  const e = estado(o);
  if (e === "despues") return;
  if (e === "sin") { await quitar(o.id); return; }
  if (e === "nunca") { if (await avisarSinRetencion(o)) await quitar(o.id); return; }
  // El mercado dice «Pedido cobrado» al liquidar (mercado › liquidarMercado, settled_at); si lo anotó el aviso de Stripe, no lo dijo nadie.
  const av = await import("./avisos"), L = enlaces(o), callado = !o.dicho, unaVez = `cobro_si:${o.pid}`, v = { num: o.num, monto: usd(o.monto ?? 0) };
  const c = !callado || await av.avisar(o.uid, "cobro_hecho", v, { ...(await L.c()), unaVez, sinSms: o.sinsms }), n = await av.avisarNegocio(o.biz, "biz_cobro_hecho", { num: deQue(o), dice: { es: `se cobraron ${v.monto} en la tarjeta.`, en: `${v.monto} was charged to the card.`, sin: { es: "el cobro ya está confirmado.", en: "the payment is confirmed." } } }, { ...(await L.n()), unaVez });
  if (c !== false && n !== false) await quitar(o.id);
}
export async function barrerCobrosPorDecir(): Promise<void> {
  const L = (await qAcceso<{ id: string }>({ sistema: "cobros" },
    `select id::text from operations where details ? 'cobroPorDecir' and not exists (select 1 from payments p where p.operation_id = operations.id and p.status = 'held' and p.kind in ('full', 'deposit', 'extra') and not (coalesce(p.failure_code, '') = any($1::text[]))) and updated_at between now() - interval '30 days' and now() - interval '2 minutes' order by updated_at limit 100`, [[...CAPTURA_TERMINAL]])).rows; // lo que el banco todavía no contesta no ocupa sitio
  const B = new (await import("./barrido-uno")).Fallos("cobros.por-decir");
  await B.cada(L, (x) => x.id, (x) => decirPendiente(x.id));
  B.fin();
}

/* ── ¿Sigue viva la retención? ── */
type Held = { id: string; pi: string; monto: number; codigo: string | null };
/* El banco ya no la deja cobrar: queda anotado en su cobro, el equipo tiene UNA alerta y cada parte su aviso. No se suelta, no se cobra y no se cancela nada. */
async function anotarMuerta(opId: string, p: Held, codigo: string): Promise<void> {
  const o = await leer(opId);
  const sigue = (await qAcceso({ sistema: "cobros" }, `select 1 from payments where id = $1::bigint and status = 'held' and stripe_payment_intent = $2`, [p.id, p.pi])).rowCount;
  if (sigue && o && ["pending", "change_proposed", "confirmed"].includes(o.st)) {
    const city = (await db().query<{ city: string | null }>(`select city_id as city from operations where id = $1::bigint`, [opId])).rows[0]?.city ?? null, m = usd(p.monto);
    await (await import("./dinero-alertas")).alertarOReabrir("hold_stuck", `cobrar:${p.id}`, { monto: p.monto, negocio: o.biz, ciudad: city, detalle: {
      es: `${o.num}: sigue en pie y el banco ya soltó lo retenido (${m}; ${codigo}). No se cobró nada y no se canceló nada: se les avisó a la persona y al negocio.`,
      en: `${o.num}: it still stands and the bank already released the hold (${m}; ${codigo}). Nothing was charged and nothing was cancelled: the person and the business were told.` } });
    // La cita confirmada que todavía no dijo su depósito lo dice ella (cita-deposito.ts).
    // El pedido de comida ya aceptado tiene los suyos (pedido-sin-cobro.ts), abajo: salen cuando el código ya está anotado.
    if (!o.cita && !o.comida && !(await avisarSinRetencion({ ...o, pid: p.id, pi: p.pi, monto: p.monto }))) throw new Error(`${o.num}: el aviso de la retención que ya no sirve no les quedó a los dos`);
  }
  // Al final: si algo de arriba falla, la próxima vuelta lo repite (la alerta y los avisos salen una sola vez).
  const u = await qAcceso({ sistema: "cobros" }, `update payments set failure_code = $2, updated_at = now() where id = $1::bigint and status = 'held' and stripe_payment_intent = $3`, [p.id, codigo, p.pi]);
  // Mientras se avisaba, la persona puso otra tarjeta (el renglón ya tiene otra retención): esa no se toca y la alerta sobra.
  if (!u.rowCount) await (await import("./dinero-alertas")).cerrarAlertaSola("hold_stuck", `cobrar:${p.id}`, { es: "Cerrada sola: el cobro ya cambió.", en: "Closed by itself: the charge already changed." });
  else if (sigue && o?.comida) await (await import("./pedido-sin-cobro")).decirSinCobro(opId); // lo que no quede lo manda barrerSinCobro
}
/* Antes de enviar o entregar: ¿el banco dijo un «no» claro? Si solo no contesta, no es un «no» (muerta: false) y se sigue. */
export async function retencionMuerta(opId: string): Promise<{ muerta: boolean; monto: number; parte: boolean /* algo ya se cobró en la app, o lleva cargos de la app: en la tienda no */ }> {
  const L = (await qAcceso<Held>({ sistema: "cobros" }, `select id::text, stripe_payment_intent as pi, coalesce(held_cents, amount_cents) as monto, failure_code as codigo from payments where operation_id = $1::bigint and kind in ('full', 'extra') and status = 'held' order by payments.id`, [opId])).rows;
  const { pasarela } = await import("./pagos/pasarela");
  let monto = 0;
  for (const p of L) {
    const codigo = CAPTURA_TERMINAL.has(p.codigo ?? "") ? p.codigo! : ((x) => (x && (x.estado === "canceled" || x.estado === "requires_payment_method") ? x.estado : null))(await pasarela.intento(p.pi).catch(() => null));
    if (!codigo) continue;
    monto += p.monto;
    // También la que ya estaba anotada (la anotó el cobro que falló): la alerta y los avisos salen una sola vez.
    await anotarMuerta(opId, p, codigo).catch((e) => console.error(`[retencion] cobro ${p.id}: ${String((e as Error)?.message ?? e).slice(0, 200)}`));
  }
  return { muerta: monto > 0, monto, parte: monto > 0 && !!(await qAcceso({ sistema: "cobros" }, `select 1 from operations o where o.id = $1::bigint and (${CON_CARGOS_SQL} or exists (select 1 from payments where payments.operation_id = o.id and ${YA_COBRADO_SQL}))`, [opId])).rowCount };
}
const enUnRato = (pid: string) => qAcceso({ sistema: "cobros" }, `update payments set hold_checked_at = now() - interval '5 hours 45 minutes' where id = $1::bigint and status = 'held'`, [pid]);
/* El vigilante: cada retención de algo en pie se mira a los 3 minutos y después cada 6 horas (si el banco no contesta, otra vez en 15 minutos). */
export async function vigilarRetenciones(): Promise<void> {
  const L = (await qAcceso<Held & { op: string }>({ sistema: "cobros" },
    `update payments p set hold_checked_at = now() from (
        select x.id from payments x join operations o on o.id = x.operation_id
         where x.status = 'held' and x.kind in ('full', 'deposit', 'extra', 'balance', 'visit', 'estimate') and x.stripe_payment_intent is not null and o.status in ('pending', 'change_proposed', 'confirmed')
           and not (coalesce(x.failure_code, '') = any($1::text[])) and x.held_at < now() - interval '3 minutes' and (x.hold_checked_at is null or x.hold_checked_at < now() - interval '6 hours')
           and not exists (select 1 from hold_renewals h where h.payment_id = x.id and h.status in ('done', 'failed')) -- la que se cambió por otra la suelta su barrido
         order by x.hold_checked_at nulls first, x.id limit 40 for update of x skip locked) z
      where p.id = z.id returning p.id::text, p.operation_id::text as op, p.stripe_payment_intent as pi, coalesce(p.held_cents, p.amount_cents) as monto, p.failure_code as codigo`, [[...CAPTURA_TERMINAL]])).rows;
  const { pasarela } = await import("./pagos/pasarela"), B = new (await import("./barrido-uno")).Fallos("cobros.vigilar");
  await B.cada(L, (x) => `cobro ${x.id}`, async (x) => {
    const r = await pasarela.intento(x.pi).catch(() => null);
    if (!r) return void (await enUnRato(x.id));
    if (r.estado === "canceled" || r.estado === "requires_payment_method") await anotarMuerta(x.op, x, r.estado).catch(async (e) => { await enUnRato(x.id); throw e; });
  });
  B.fin();
}
/* Al enviar, el cobro contestó un «no» claro: el aviso a cada parte (la alerta ya la puso quien cobró). */
export async function avisarSinCobro(opId: string, de: Partial<Pick<Leido, "pid" | "pi" | "monto">> = {}): Promise<void> { const o = await leer(opId); if (o) await avisarSinRetencion({ ...o, ...de }); }
/* Lo que lee el negocio cuando quiere entregar o enviar algo que ya no se puede cobrar, y qué puede hacer. */
export const NO_SALGA = (como: "apartado" | "recoge" | "envio" | "camino"): Bi => {
  const fin = { apartado: ["; si no la pone, suelta el apartado o avísale a quien lleva los cobros", "; if they do not add one, release the hold or tell whoever handles payments"], recoge: ["; también puedes cobrarle en la tienda o cancelarlo, o avísale a quien lleva los cobros", "; you can also charge them at the store or cancel it, or tell whoever handles payments"],
    envio: ["; si no la pone, cancélalo o avísale a quien lleva los cobros", "; if they do not add one, cancel it or tell whoever handles payments"], camino: ["; si no la pone, ciérralo con «No se pudo entregar» o avísale a quien lleva los cobros", "; if they do not add one, close it with “Could not deliver” or tell whoever handles payments"] }[como];
  return { es: `El cobro no está confirmado: no lo entregues ni lo envíes todavía. Ya le pedimos otra tarjeta${fin[0]}.`, en: `The payment is not confirmed: do not hand it over or ship it yet. We already asked for another card${fin[1]}.` };
};
