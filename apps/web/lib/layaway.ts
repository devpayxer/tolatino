import "server-only";
import type { PoolClient } from "pg";
import { db, tx, type AlGuardar } from "./db";
import { ponerAcceso, qAcceso, txAcceso, type Acceso } from "./acceso-db";
import { usd as money } from "./dinero-comun";
import { puedeCobrarNuevo, textoParte } from "./partes-vivas";
import { cargoVisto, montoVisto } from "./monto-visto";

/* Layaway: plan de pagos de Tiendas (Fase 4 · bloque 4r). Diseño: neg-tienda-flow.js (abono del plan) y plan §4r.
   - Solo artículos «en plan» (shop_kind 'plan') de una Tienda con plan en Tu herramienta y cobro con tarjeta. Se recoge en la
     tienda al terminar de pagar (sin envío).
   - El acuerdo por escrito se arma aquí (terminos) y se guarda tal cual lo aceptó la persona: hora, IP y versión. No cambia.
   - El abono se RETIENE al apartar (con la persona en la app) y se COBRA cuando la tienda confirma que lo tiene; si no lo
     tiene, se libera completo. Cada pago se paga en la app («Pagar $X», con la persona presente: nada se cobra solo) o en la
     tienda («Pagó en la tienda», sin comisión). Lo pagado sale de los pagos; nunca se escribe a mano.
   - Atrasado: el día después de la fecha. Con 14 días de atraso la tienda puede cancelar el plan; la persona puede cancelarlo
     cuando quiera. Se devuelve lo abonado menos el cargo (cancel_pct de lo abonado); lo pagado en la app vuelve por la tarjeta y
     lo pagado en la tienda lo devuelve la tienda. La unidad vuelve al estante.
   - Terminó de pagar → «Listo para recoger» → la tienda marca «Lo recogió». */
type Bi = { es: string; en: string };
type Q = PoolClient | ReturnType<typeof db>;
type Res<T = object> = ({ ok: true } & T) | { ok: false; msg: Bi; ya?: true; cambio?: true };
const no = (es: string, en: string): { ok: false; msg: Bi } => ({ ok: false, msg: { es, en } });
const NUM = /^A-\d{1,10}$/;
export { VERSION_PLAN, DIAS_PARA_CANCELAR, cuotas, terminos, type ReglaPlan } from "./layaway-comun";
import { DIAS_PARA_CANCELAR, cuotas, terminos, VERSION_PLAN, type ReglaPlan } from "./layaway-comun";

/* La regla del plan de la tienda (Tu herramienta) — solo si la tienda tiene plan y cobra con tarjeta ahora. */
export async function reglaPlan(negocio: string): Promise<ReglaPlan | null> {
  const r = (await db().query<{ pct: number; n: number; cada: number; cargo: number }>(
    `select r.lay_down_pct as pct, r.lay_payments as n, r.lay_every_days as cada, r.lay_cancel_pct as cargo from retail_settings r join businesses b on b.id = r.business_id
      where r.business_id = $1 and b.category_id = 'NEG-TIENDA' and r.layaway`, [negocio])).rows[0];
  if (!r || !(r.pct >= 5 && r.pct <= 50) || !(r.n >= 1 && r.n <= 12) || !(r.cada >= 7 && r.cada <= 31) || !(r.cargo >= 0 && r.cargo <= 20)) return null;
  const T = await (await import("./cobros")).tarjetaDe(negocio);
  return T.on ? { pct: r.pct, n: r.n, cada: r.cada, cargo: r.cargo } : null;
}
/* Dentro de la transacción del apartado: guarda el plan aceptado y sus pagos (0 = abono). */
export async function crearPlan(c: PoolClient, x: { opId: string; city: string; negocio: string; total: number; r: ReglaPlan; ip: string | null }) {
  const { abono, pagos } = cuotas(x.total, x.r);
  const id = (await c.query<{ id: string }>(
    `insert into layaway_plans (operation_id, city_id, total_cents, down_pct, down_cents, n_payments, every_days, cancel_pct, terms, accepted_ip, accepted_version)
     values ($1::bigint, $2, $3::int, $4, $5::int, $6, $7, $8, $9::jsonb, $10, $11) returning id::text`,
    [x.opId, x.city, x.total, x.r.pct, abono, x.r.n, x.r.cada, x.r.cargo, JSON.stringify(terminos(x.negocio, x.total, x.r)), x.ip ? x.ip.slice(0, 64) : null, VERSION_PLAN])).rows[0]!.id;
  await c.query(`insert into layaway_payments (plan_id, seq, due_at, amount_cents) values ($1::bigint, 0, now(), $2::int)`, [id, abono]);
  for (let i = 0; i < pagos.length; i++) await c.query(`insert into layaway_payments (plan_id, seq, amount_cents) values ($1::bigint, $2, $3::int)`, [id, i + 1, pagos[i]]);
  return id;
}

/* ── Lectura ── */
export type PagoPlan = { seq: number; monto: number; vence: string | null; st: "due" | "paid" | "late" | "waived"; donde: "app" | "store" | null; pagado: string | null };
export type PlanVista = { id: string; st: string; total: number; abono: number; pct: number; n: number; cada: number; cargo: number; terminos: Bi; aceptado: string; version: string;
  pagado: number; enApp: number; enTienda: number; falta: number; siguiente: PagoPlan | null; pagos: PagoPlan[]; atrasoDias: number; puedeCancelarTienda: boolean;
  // Si se cancelara hoy: el cargo, lo que vuelve por la tarjeta y lo que devuelve la tienda.
  siCancela: { cargo: number; app: number; tienda: number }; cargoAlCobrar: number; cancelado: { cargo: number } | null };
/* Seguridad · S-02 · de: la transacción ya declarada de quien llama, o quién pide (lo pagado en la app sale de los cobros, con RLS: sin declarar daría 0). */
export async function planDe(opId: string, de: Acceso | PoolClient): Promise<PlanVista | null> {
  if (!("query" in de)) return txAcceso(de, (t) => planDe(opId, t));
  const c = de;
  const p = (await c.query<{ id: string; st: string; total: number; abono: number; pct: number; n: number; cada: number; cargo: number; terminos: Bi; aceptado: string; version: string; kept: number; sigue: boolean }>(
    `select id::text, status as st, total_cents as total, down_cents as abono, down_pct as pct, n_payments as n, every_days as cada, cancel_pct as cargo, terms as terminos, accepted_at as aceptado, accepted_version as version, fee_kept_cents as kept,
            (select not negocio_se_fue(o.business_id) from operations o where o.id = layaway_plans.operation_id) as sigue
       from layaway_plans where operation_id = $1::bigint`, [opId])).rows[0];
  if (!p) return null;
  const pagos = (await c.query<PagoPlan>(`select seq, amount_cents as monto, due_at as vence, status as st, paid_where as donde, paid_at as pagado from layaway_payments where plan_id = $1::bigint order by seq`, [p.id])).rows;
  const enApp = Number((await c.query<{ n: number }>(`select coalesce(sum(p.amount_cents - p.refunded_cents), 0)::int as n from payments p where p.operation_id = $1::bigint and p.kind in ('deposit', 'balance') and p.status in ('captured', 'partially_refunded', 'refunded')`, [opId])).rows[0]!.n);
  const enTienda = pagos.filter((x) => x.st === "waived").reduce((s, x) => s + x.monto, 0);
  const pagado = pagos.filter((x) => x.st === "paid" || x.st === "waived").reduce((s, x) => s + x.monto, 0);
  const siguiente = pagos.find((x) => x.seq >= 1 && (x.st === "due" || x.st === "late")) ?? null;
  const tarde = pagos.filter((x) => x.st === "late" && x.vence).map((x) => new Date(x.vence!).getTime());
  const atrasoDias = tarde.length ? Math.floor((Date.now() - Math.min(...tarde)) / 86400000) : 0;
  // Decisión DE · Si la tienda dejó de recibir, cancelar no cuesta: la persona recupera todo lo que no recibió.
  const cargo = p.sigue ? Math.round((pagado * p.cargo) / 100) : 0, app = Math.max(0, enApp - cargo), tienda = Math.max(0, pagado - cargo - app);
  return { id: p.id, st: p.st, total: p.total, abono: p.abono, pct: p.pct, n: p.n, cada: p.cada, cargo: p.cargo, terminos: p.terminos, aceptado: p.aceptado, version: p.version,
    pagado, enApp, enTienda, falta: p.total - pagado, siguiente, pagos, atrasoDias, puedeCancelarTienda: p.st === "late" && atrasoDias >= DIAS_PARA_CANCELAR,
    // Confirmado y con el abono cobrándose: lo que costará en cuanto se cobre (la hoja y cancelarPlan dicen lo mismo); con la tienda fuera, nada.
    siCancela: { cargo, app, tienda }, cargoAlCobrar: p.sigue ? Math.round((p.abono * p.cargo) / 100) : 0, cancelado: p.st === "cancelled" ? { cargo: p.kept } : null };
}
async function ev(c: Q, opId: string, kind: string, actor: "user" | "business" | "system", actorId: string | null, note: Bi) {
  await c.query(`insert into operation_events (operation_id, kind, actor, actor_id, note) values ($1::bigint, $2, $3, $4, $5::jsonb)`, [opId, kind, actor, actorId, JSON.stringify(note)]);
}
/* Estado del plan según sus pagos: pagado si no falta nada; atrasado si hay uno vencido; si no, activo. */
async function recalcular(c: Q, planId: string): Promise<{ listo: boolean }> {
  const r = (await c.query<{ falta: number; tarde: number; prox: string | null }>(
    `select count(*) filter (where status in ('due', 'late'))::int as falta, count(*) filter (where status = 'late')::int as tarde, min(due_at) filter (where status in ('due', 'late')) as prox
       from layaway_payments where plan_id = $1::bigint`, [planId])).rows[0]!;
  const st = r.falta === 0 ? "paid" : r.tarde ? "late" : "active";
  const u = await c.query(`update layaway_plans set status = $2, next_due_at = $3, updated_at = now() where id = $1::bigint and status in ('active', 'late') returning id`, [planId, st, r.prox]);
  return { listo: st === "paid" && !!u.rowCount };
}
type OpPlan = { op: string; numero: string; biz: string; bname: string; uid: string; cliente: string | null; plan: string; st: string; sms: boolean };
async function opDe(where: string, args: unknown[], c: Q = db()): Promise<OpPlan | null> {
  return (await c.query<OpPlan>(
    // nosemgrep: tolatino-sql-con-texto-interpolado — opDe() es privada y cada llamada pasa una condición fija con $1/$2
    `select o.id::text as op, o.number as numero, o.business_id as biz, b.name as bname, o.user_id::text as uid, nullif(u.first_name, '') as cliente, lp.id::text as plan, lp.status as st,
            coalesce((o.details->>'sms')::boolean, true) as sms
       from operations o join layaway_plans lp on lp.operation_id = o.id join businesses b on b.id = o.business_id join users u on u.id = o.user_id where o.kind = 'hold' and ${where}`, args)).rows[0] ?? null;
}
const hrefC = (x: OpPlan) => ({ href: `/apartado/${x.numero}`, ref: ["apartado", x.numero] as [string, string], sinSms: !x.sms });
const hrefN = (x: OpPlan) => ({ href: `/panel/${x.biz}/hoy?det=apt:${x.numero}`, ref: ["apartado", x.numero] as [string, string] });
const fechaL = (iso: string | null): { es: string; en: string } => { const f = (l: string) => (iso ? new Date(iso).toLocaleDateString(l, { timeZone: "America/New_York", weekday: "short", day: "numeric", month: "short" }) : ""); return { es: f("es-US"), en: f("en-US") }; };

/* La tienda confirmó que lo tiene: se cobra el abono y empieza el calendario. Idempotente (también lo usa la reparación). */
export async function activarPlan(opId: string, quien: Acceso): Promise<void> {
  const cob = await import("./cobros");
  await cob.cobrarOperacion(opId);
  const r = await txAcceso(quien, async (c) => {
    const p = (await c.query<{ id: string; cada: number; pid: string | null }>(
      `select lp.id::text, lp.every_days as cada, (select p.id::text from payments p where p.operation_id = lp.operation_id and p.kind = 'deposit' and p.status = 'captured' limit 1) as pid
         from layaway_plans lp join operations o on o.id = lp.operation_id where lp.operation_id = $1::bigint and lp.status = 'pending' and o.status = 'confirmed' for update of lp`, [opId])).rows[0];
    if (!p?.pid) return null;
    await c.query(`update layaway_payments set status = 'paid', paid_at = now(), paid_where = 'app', payment_id = $2::bigint where plan_id = $1::bigint and seq = 0`, [p.id, p.pid]);
    await c.query(`update layaway_payments set due_at = now() + make_interval(days => seq * $2::int) where plan_id = $1::bigint and seq >= 1`, [p.id, p.cada]);
    await c.query(`update layaway_plans set status = 'active', next_due_at = now() + make_interval(days => $2::int), updated_at = now() where id = $1::bigint`, [p.id, p.cada]);
    await ev(c, opId, "lay_accepted", "system", null, { es: "La tienda confirmó: se cobró el abono y empieza el plan", en: "Store confirmed: down payment charged, plan started" });
    return p.id;
  });
  // S-62 · El abono se cobró y el plan ya no estaba esperando: si se canceló, vuelve lo que toca (reembolsarPlan: todo menos su cargo; sin cancelar, nada).
  if (!r) { await reembolsarPlan(opId, quien); return; }
  const x = await opDe("o.id = $1::bigint", [opId]), v = await planDe(opId, quien);
  if (x && v) await (await import("./avisos")).avisar(x.uid, "lay_abono", { negocio: x.bname, monto: money(v.abono), pago: money(v.siguiente?.monto ?? 0), fecha: fechaL(v.siguiente?.vence ?? null) }, hrefC(x));
}
/* Un apartado en plan que no siguió antes de empezar (no lo tenían, canceló, venció): el plan queda cerrado; el abono se libera aparte. */
export async function cerrarPlanPendiente(c: Q, opId: string, st: "declined" | "cancelled") {
  await c.query(`update layaway_plans set status = $2, cancelled_at = now(), updated_at = now() where operation_id = $1::bigint and status = 'pending'`, [opId, st]);
}

/* ── Pagar un pago en la app (con la persona presente): se retiene y se cobra en el acto ── */
/* Seguridad · S-48 · La persona paga LA cuota que tiene en pantalla: manda cuál (su número) y su monto. Con el plan bloqueado: si esa ya se pagó, se dice y no se cobra
   otra; si no es la que sigue, si no viene el monto o si es más de lo que vio, tampoco. */
export type CuotaVista = { seq: number; monto: number };
/* La cuota ya no se va a cobrar como la vio (se pagó en la tienda, cambió o el plan terminó): lo que el banco verificó para ella, sin cobro en el libro, se suelta ya. Con el plan bloqueado. */
async function soltarVerificada(c: PoolClient, x: OpPlan, userId: string, seq: number): Promise<void> {
  const cob = await import("./cobros"), V = (await c.query<{ pi: string; monto: number }>(
    `select a.pi, a.amount_cents as monto from payment_actions a where a.user_id = $1::uuid and a.kind = 'en_sesion' and a.status in ('pendiente', 'verificada') and starts_with(a.base_idem, $2::text)
        and not exists (select 1 from payments p where p.stripe_payment_intent = a.pi)`, [userId, `ord-lay-${x.plan}-${seq}-`])).rows;
  for (const v of V) await cob.soltarVerificacion(v.pi, { que: { es: `Verificación del banco del plan ${x.numero}, pago ${seq} (ya no se cobra así)`, en: `Bank verification of plan ${x.numero}, payment ${seq} (no longer charged that way)` }, monto: v.monto, persona: userId, negocio: x.biz, luego: "sigue", ultimo: false });
}
/* Seguridad · S-65 */
const cuotaPagada = async (c: PoolClient, plan: string, cuota: number) => (await c.query<{ monto: number; listo: boolean }>(
  `select amount_cents as monto, not exists (select 1 from layaway_payments z where z.plan_id = $1::bigint and z.seq >= 1 and z.status in ('due', 'late')) as listo
     from layaway_payments where plan_id = $1::bigint and seq = $2::int and status in ('paid', 'waived')`, [plan, cuota])).rows[0] ?? null;
const cuotaValida = (n: unknown): n is number => Number.isInteger(n) && (n as number) >= 1 && (n as number) <= 100;
const NO_CUOTA = no("Ese pago ya cambió. Actualiza la pantalla.", "That payment already changed. Refresh the screen.");
export async function pagarCuota(userId: string, numero: string, pm: string, visto: CuotaVista | null): Promise<Res<{ monto: number; listo: boolean; bajo?: true; ya?: true }>> {
  if (!NUM.test(String(numero)) || typeof pm !== "string" || !/^pm_[A-Za-z0-9_]{3,80}$/.test(pm)) return no("Elige la tarjeta con que pagas.", "Choose the card you pay with.");
  const x = await opDe("o.number = $1 and o.user_id = $2", [numero, userId]);
  if (!x) return no("Ese plan no existe.", "That plan does not exist.");
  // La que ya está pagada lo dice aunque la tienda ya no acepte tarjeta. Con el plan bloqueado se vuelve a mirar abajo.
  const seq = cuotaValida(visto?.seq) ? visto!.seq : null;
  const antes = seq ? await tx(async (c) => { await ponerAcceso(c, { usuario: userId }); const p = await cuotaPagada(c, x.plan, seq); if (p) await soltarVerificada(c, x, userId, seq); return p; }) : null;
  if (antes) return { ok: true, ya: true, ...antes };
  const cob = await import("./cobros"), T = await cob.tarjetaDe(x.biz);
  if (!T.on || !T.cuenta) return no("La tienda no está cobrando con tarjeta ahora. Paga en la tienda.", "The store is not taking cards right now. Pay at the store.");
  // 26 nov · La retención recién creada y de quién es: si el pago no se guarda, se suelta por cobros › soltarSuelta (alerta si Stripe no la suelta).
  let pi = null as import("./cobros").Retenida | null;
  try {
    const r = await tx(async (c): Promise<Res<{ pid: string; monto: number; fee: number; seq: number; bajo: boolean } | { ya: true; monto: number; listo: boolean }>> => {
      await ponerAcceso(c, { usuario: userId });
      const st = (await c.query<{ st: string }>(`select status as st from layaway_plans where id = $1::bigint for update`, [x.plan])).rows[0]!.st;
      // La que mandó, por su número y con el plan ya bloqueado: pagada en la app o en la tienda mientras tanto.
      const cual = cuotaValida(visto?.seq) ? visto!.seq : null;
      // Seguridad · S-65 · La misma cuota otra vez: lo mismo que la primera (ya está, con su monto), sin cobrar.
      const pagada = cual ? await cuotaPagada(c, x.plan, cual) : null;
      if (cual && pagada) { await soltarVerificada(c, x, userId, cual); return { ok: true, ya: true, ...pagada }; }
      if (st !== "active" && st !== "late") { if (cual) await soltarVerificada(c, x, userId, cual); return no("Este plan no tiene pagos pendientes.", "This plan has no pending payments."); }
      const s = (await c.query<{ seq: number; monto: number }>(`select seq, amount_cents as monto from layaway_payments where plan_id = $1::bigint and seq >= 1 and status in ('due', 'late') order by seq limit 1`, [x.plan])).rows[0];
      if (!s) return no("Ya pagaste todo el plan.", "You already paid the whole plan.");
      if (cual && s.seq !== cual) { await soltarVerificada(c, x, userId, cual); return { ...NO_CUOTA, cambio: true }; }
      const ya = (await c.query<{ id: string; st: string }>(`select id::text, status as st from payments where operation_id = $1::bigint and kind = 'balance' and seq = $2 and status in ('held', 'captured')`, [x.op, s.seq])).rows[0];
      if (ya) return no("Ese pago ya se está procesando. Actualiza la pantalla.", "That payment is already being processed. Refresh the screen.");
      const vio = montoVisto({ total: cual === s.seq ? visto!.monto : undefined }, { total: s.monto }, { total: { es: `el pago ${s.seq} es`, en: `payment ${s.seq} is` } });
      if (!vio.vale && cual) await soltarVerificada(c, x, userId, cual);
      if (!vio.vale) return { ok: false, msg: vio.msg, cambio: true };
      // Decisión DE · Una cuota más no se cobra si la tienda se fue (cancelar sigue abierto). Por la persona no se pregunta: paga ella misma algo que ya le aceptaron,
      // y con su cuenta en borrado puede terminarlo.
      const pn = await puedeCobrarNuevo({ negocio: x.biz }, c);
      if (!pn.ok) return { ok: false, msg: textoParte(pn.parte, "cliente") };
      const ret = await cob.retenerPedido({ negocio: x.biz, cuenta: T.cuenta!, clave: `lay-${x.plan}-${s.seq}`, total: s.monto, subtotal: s.monto, pm, userId, numero: x.numero, tipo: "apt" }, c);
      if (!ret.ok) return no(ret.mensaje.es, ret.mensaje.en);
      pi = { pi: ret.pi, que: { es: `Plan ${x.numero}, pago ${s.seq} (se retuvo y no se guardó)`, en: `Plan ${x.numero}, payment ${s.seq} (held and not saved)` }, monto: s.monto, persona: userId, negocio: x.biz };
      if (ret.estado === "accion") { const v = (await import("./pagos/verificacion")).pideVerificar(ret); if (v) pi = null; return { ...no(v ? "Tu banco pide confirmar que eres tú. Confírmalo y seguimos; no se cobró nada todavía." : "Tu banco pide una verificación extra. Prueba con otra tarjeta o paga en la tienda.", v ? "Your bank asks you to confirm it is you. Confirm it and we continue; nothing was charged yet." : "Your bank asks for an extra verification. Try another card or pay at the store."), ...(v ?? {}) }; }
      const pid = (await c.query<{ id: string }>(
        `insert into payments (operation_id, user_id, business_id, city_id, kind, seq, method, stripe_payment_intent, amount_cents, held_cents, fee_cents, status, card_brand, card_last4, held_at, simulated, payment_method)
         select $1::bigint, $2, $3, o.city_id, 'balance', $4, 'card', $5, $6::int, $6::int, $7::int, 'held', $8, $9, now(), $10, $11 from operations o where o.id = $1::bigint returning id::text`,
        [x.op, userId, x.biz, s.seq, ret.pi, s.monto, ret.comision, ret.marca, ret.ultimos4, ret.pi.startsWith("pi_sim_"), pm])).rows[0]!.id;
      return { ok: true, pid, monto: s.monto, fee: ret.comision, seq: s.seq, bajo: vio.bajo };
    });
    if (!r.ok) { if (pi) await cob.soltarSuelta(pi.pi, pi); return r; }
    pi = null;
    if ("ya" in r) return r;
    const l = await liquidarCuota(r.pid, { usuario: userId });
    if (!l.ok) return no("El banco no aprobó el cobro. Prueba con otra tarjeta o paga en la tienda.", "The bank did not approve the charge. Try another card or pay at the store.");
    if (l.cancelado) return { ...no("Tu plan se canceló mientras pagabas. Este pago no se queda: vuelve a tu tarjeta.", "Your plan was canceled while you were paying. This payment is not kept: it goes back to your card."), ya: true as const };
    return { ok: true, monto: r.monto, listo: l.listo, ...(r.bajo ? { bajo: true as const } : {}) };
  } catch (e) {
    if (pi) await cob.soltarSuelta(pi.pi, pi);
    throw e;
  }
}
/* Cobra un pago del plan retenido y lo marca pagado. Idempotente: también lo usa la reparación. */
export async function liquidarCuota(paymentId: string, quien: Acceso): Promise<{ ok: boolean; listo: boolean; cancelado?: true }> {
  const { pasarela } = await import("./pagos/pasarela");
  const p = (await qAcceso<{ id: string; pi: string; monto: number; fee: number; seq: number; op: string; st: string }>(quien,
    `select id::text, stripe_payment_intent as pi, amount_cents as monto, fee_cents as fee, seq, operation_id::text as op, status as st from payments where id = $1::bigint and kind = 'balance'`, [paymentId])).rows[0];
  if (!p || p.st !== "held") return { ok: p?.st === "captured", listo: false };
  const r = await pasarela.cobrar(p.pi, p.monto, Math.min(p.fee, p.monto));
  if (!r.ok) { await qAcceso(quien, `update payments set failure_code = $2, updated_at = now() where id = $1::bigint`, [p.id, r.codigo ?? "error"]); return { ok: false, listo: false }; }
  const hecho = await txAcceso(quien, async (c) => {
    // 25 nov · Ya capturado con otro monto (reintento o respuesta perdida): se anota lo que Stripe capturó de verdad.
    const u = await c.query(`update payments set status = 'captured', amount_cents = $2, fee_cents = least(fee_cents, $2::int), captured_at = now(), failure_code = null, updated_at = now() where id = $1::bigint and status = 'held'`, [p.id, r.cobrado ?? p.monto]);
    if (!u.rowCount) return null;
    const { id: plan, st } = (await c.query<{ id: string; st: string }>(`select id::text, status as st from layaway_plans where operation_id = $1::bigint for update`, [p.op])).rows[0]!;
    await c.query(`update layaway_payments set status = 'paid', paid_at = now(), paid_where = 'app', payment_id = $3::bigint where plan_id = $1::bigint and seq = $2 and status in ('due', 'late')`, [plan, p.seq, p.id]);
    await ev(c, p.op, "lay_paid", "user", null, { es: `Pagó ${money(p.monto)} del plan en la app (pago ${p.seq})`, en: `Paid ${money(p.monto)} of the plan in the app (payment ${p.seq})` });
    return { ...(await recalcular(c, plan)), cancelado: st === "cancelled" };
  });
  // 25 nov (revisión de 621f214) · Otro monto que el pedido (Stripe ya lo había capturado): el equipo de dinero lo sabe (dinero-alertas › alertarOtroMonto).
  if (hecho) await (await import("./dinero-alertas")).alertarOtroMontoPago(p.id, p.monto, r.cobrado);
  // El plan se canceló mientras se cobraba: vuelve en el acto (si la pasarela no contesta, lo sigue repararPlanes); no se le dice que pagó.
  if (hecho?.cancelado) { await reembolsarPlan(p.op, quien); return { ok: true, listo: false, cancelado: true }; }
  if (hecho) await avisarPago(p.op, p.monto, hecho.listo);
  return { ok: true, listo: !!hecho?.listo };
}
async function avisarPago(opId: string, monto: number, listo: boolean) {
  const x = await opDe("o.id = $1::bigint", [opId]), v = await planDe(opId, { sistema: "avisos-layaway" }), av = await import("./avisos");
  if (!x || !v) return;
  if (listo) {
    await av.avisar(x.uid, "lay_listo", { negocio: x.bname }, hrefC(x));
    await av.avisarNegocio(x.biz, "biz_apartado", { cliente: x.cliente ?? { es: "Cliente", en: "Customer" }, que: { es: "terminó de pagar su plan · tenlo listo para recoger", en: "finished paying their plan · have it ready for pickup" } }, hrefN(x));
  } else await av.avisar(x.uid, "lay_pagado", { negocio: x.bname, monto: money(monto), falta: money(v.falta) }, hrefC(x));
}

/* ── La tienda: «Pagó en la tienda» (el pago que sigue; sin comisión) ── */
export async function pagoEnTienda(negocio: string, numero: string, cuota: number, actorId: string, alGuardar?: AlGuardar): Promise<Res<{ ya?: true }>> {
  if (!cuotaValida(cuota)) return NO_CUOTA;
  const x = NUM.test(String(numero)) ? await opDe("o.number = $1 and o.business_id = $2", [numero, negocio]) : null;
  if (!x) return no("Ese plan no existe.", "That plan does not exist.");
  let monto = 0;
  const r = await tx(async (c): Promise<Res<{ listo: boolean; ya?: true }>> => {
    await ponerAcceso(c, { negocio });
    const st = (await c.query<{ st: string }>(`select status as st from layaway_plans where id = $1::bigint for update`, [x.plan])).rows[0]!.st;
    const antes = await cuotaPagada(c, x.plan, cuota);
    if (antes) return { ok: true, ya: true, listo: antes.listo };
    if (st !== "active" && st !== "late") return no("Este plan no tiene pagos pendientes.", "This plan has no pending payments.");
    const s = (await c.query<{ seq: number; monto: number }>(`select seq, amount_cents as monto from layaway_payments where plan_id = $1::bigint and seq >= 1 and status in ('due', 'late') order by seq limit 1`, [x.plan])).rows[0];
    if (s?.seq !== cuota) return NO_CUOTA;
    if ((await c.query(`select 1 from payments where operation_id = $1::bigint and kind = 'balance' and seq = $2 and status = 'held'`, [x.op, s.seq])).rowCount) return no("Ese pago se está cobrando en la app ahora mismo.", "That payment is being charged in the app right now.");
    await c.query(`update layaway_payments set status = 'waived', paid_at = now(), paid_where = 'store' where plan_id = $1::bigint and seq = $2`, [x.plan, s.seq]);
    await ev(c, x.op, "lay_paid", "business", actorId, { es: `Pagó ${money(s.monto)} del plan en la tienda (pago ${s.seq})`, en: `Paid ${money(s.monto)} of the plan at the store (payment ${s.seq})` });
    monto = s.monto;
    const listo = await recalcular(c, x.plan);
    await alGuardar?.(c);
    return { ok: true, ...listo };
  });
  if (!r.ok) return r;
  if (r.ya) return { ok: true, ya: true };
  await avisarPago(x.op, monto, r.listo);
  return { ok: true };
}

/* ── Cancelar el plan: lo abonado menos el cargo; lo de la app vuelve por la tarjeta; la unidad vuelve al estante ── */
/* Seguridad · S-62 · visto: cuando cancela la persona, lo que su pantalla dijo que se pierde (el cargo en centavos; 0 = gratis). Se compara con el cargo de ahora, con
   el apartado y el plan ya bloqueados y ANTES de cancelar nada: si es más, o no llegó, sigue todo igual y se pregunta otra vez. La tienda y el equipo no lo mandan.
   Candados: operations y después layaway_plans (como cerrarPlanPendiente); NO KEY para no chocar con quien inserta un pago o un renglón del apartado. */
export async function cancelarPlan(f: { numero: string; userId?: string; negocio?: string; visto?: unknown }, por: "user" | "business" | "admin", actorId: string | null, alGuardar?: AlGuardar): Promise<Res<{ devuelto: number; tienda: number }>> {
  if (!NUM.test(String(f.numero))) return no("Ese plan no existe.", "That plan does not exist.");
  const x = f.userId ? await opDe("o.number = $1 and o.user_id = $2", [f.numero, f.userId]) : f.negocio ? await opDe("o.number = $1 and o.business_id = $2", [f.numero, f.negocio]) : await opDe("o.number = $1", [f.numero]);
  if (!x) return no("Ese plan no existe.", "That plan does not exist.");
  const quien: Acceso = f.userId ? { usuario: f.userId } : f.negocio ? { negocio: f.negocio } : actorId ? { equipo: actorId } : { sistema: "cancelar-plan" };
  const v0 = await planDe(x.op, quien);
  // Recién confirmado y con el abono cobrándose (pending): lo decide abajo, con la fila bloqueada.
  if (!v0 || (v0.st !== "active" && v0.st !== "late" && !(por === "user" && v0.st === "pending"))) return no("Este plan ya no está vivo.", "This plan is no longer active.");
  if (por === "business" && !v0.puedeCancelarTienda) return no(`Solo puedes cancelar un plan con ${DIAS_PARA_CANCELAR} días de atraso.`, `You can only cancel a plan ${DIAS_PARA_CANCELAR} days late.`);
  const r = await tx(async (c): Promise<Res<{ cargo: number }>> => {
    await ponerAcceso(c, quien);
    await c.query(`select 1 from operations where id = $1::bigint for no key update`, [x.op]);
    await c.query(`select 1 from layaway_plans where id = $1::bigint for update`, [x.plan]);
    const v = (await planDe(x.op, c))!;
    if (por === "user" && ["pending", "active", "late"].includes(v.st)) {
      // Sin el abono cobrado todavía, el cargo es el que tendrá en cuanto se cobre: no se dice «gratis».
      const cargo = v.st === "pending" ? v.cargoAlCobrar : v.siCancela.cargo;
      const vio = cargoVisto(f.visto, cargo);
      if (!vio.vale) return { ok: false, msg: vio.msg, cambio: true };
      if (v.st === "pending") return no("La tienda acaba de confirmar y tu abono se está cobrando. Prueba en un momento.", "The store just confirmed and your down payment is being charged. Try again in a moment.");
    }
    const u = await c.query(`update layaway_plans set status = 'cancelled', cancelled_at = now(), cancelled_by = $2, updated_at = now() where id = $1::bigint and status in ('active', 'late')`, [x.plan, por]);
    if (!u.rowCount) return no("Este plan ya no está vivo.", "This plan is no longer active.");
    // fee_kept_cents se fija una vez (es lo que se queda la tienda); el disparador no lo protege porque nace en 0.
    await c.query(`update layaway_plans set fee_kept_cents = $2::int where id = $1::bigint`, [x.plan, v.siCancela.cargo]);
    const o = await c.query(`update operations set status = 'cancelled', cancelled_at = now(), cancelled_by = $2, status_detail = 'plan_cancelado', updated_at = now() where id = $1::bigint and status = 'confirmed'`, [x.op, por === "admin" ? "system" : por]);
    if (o.rowCount) {
      // La unidad que estaba guardada para el plan vuelve al estante.
      await c.query(`update item_variants vv set stock_left = least(9999, vv.stock_left + l.qty), updated_at = now() from operation_lines l where l.operation_id = $1::bigint and l.variant_id = vv.id and l.status = 'ok'`, [x.op]);
      await c.query(`update items i set stock_left = i.stock_left + l.qty, updated_at = now() from operation_lines l where l.operation_id = $1::bigint and l.item_id = i.id and l.status = 'ok' and l.variant_id is null and i.stock_mode = 'qty'`, [x.op]);
    }
    await ev(c, x.op, "lay_cancelled", por === "user" ? "user" : por === "business" ? "business" : "system", actorId, { es: `Plan cancelado · cargo ${money(v.siCancela.cargo)} · se devuelven ${money(v.siCancela.app)} por la tarjeta${v.siCancela.tienda ? ` y ${money(v.siCancela.tienda)} en la tienda` : ""}`, en: `Plan cancelled · fee ${money(v.siCancela.cargo)} · ${money(v.siCancela.app)} back to the card${v.siCancela.tienda ? ` and ${money(v.siCancela.tienda)} at the store` : ""}` });
    await alGuardar?.(c);
    return { ok: true, cargo: v.siCancela.cargo };
  });
  if (!r.ok) return r;
  const dev = await reembolsarPlan(x.op, quien);
  // Lo abonado menos el cargo: por la tarjeta vuelve lo cobrado en la app menos el cargo; el resto lo devuelve la tienda.
  const v = (await planDe(x.op, quien))!, tienda = Math.max(0, v.pagado - r.cargo - dev.objetivo);
  const av = await import("./avisos"), msg: Bi = { es: `Te devuelven ${money(dev.devuelto)} a tu tarjeta${tienda ? ` y la tienda te devuelve ${money(tienda)}` : ""} (lo abonado menos ${v.cargo} %).`, en: `You get back what you paid minus ${v.cargo}%: ${money(dev.devuelto)} to your card${tienda ? ` and ${money(tienda)} from the store` : ""}.` };
  if (!r.cargo) { msg.es = msg.es.replace(`menos ${v.cargo} %`, "completo"); msg.en = msg.en.replace(`what you paid minus ${v.cargo}%`, "everything you paid"); }
  // Lo que todavía no volvió a la tarjeta se dice aparte: lo que está en disputa lo decide el banco; lo demás se sigue mandando solo (repararPlanes).
  const camino = Math.max(0, dev.objetivo - dev.devuelto - dev.disputa);
  if (!dev.devuelto && (dev.disputa || camino)) { msg.es = tienda ? `La tienda te devuelve ${money(tienda)}.` : ""; msg.en = tienda ? `The store gives you back ${money(tienda)}.` : ""; }
  if (dev.disputa) { msg.es += ` Los ${money(dev.disputa)} que reclamaste a tu banco los decide tu banco.`; msg.en += ` The ${money(dev.disputa)} you disputed with your bank is decided by your bank.`; }
  if (camino) { msg.es += ` Faltan ${money(camino)}: la devolución se sigue mandando sola.`; msg.en += ` ${money(camino)} is still pending: we keep sending the refund automatically.`; }
  msg.es = msg.es.trim(); msg.en = msg.en.trim();
  await av.avisar(x.uid, "lay_cancelado", { negocio: x.bname, devuelto: msg }, hrefC(x));
  await av.avisarNegocio(x.biz, "biz_apartado", { cliente: x.cliente ?? { es: "Cliente", en: "Customer" }, que: por === "user" ? { es: `canceló su plan · ${tienda ? `devuélvele ${money(tienda)} de lo que pagó en la tienda` : "vuelve al estante"}`, en: `canceled their plan · ${tienda ? `give them back the ${money(tienda)} they paid at the store` : "it goes back on the shelf"}` } : { es: "plan cancelado · vuelve al estante", en: "plan canceled · it goes back on the shelf" } }, hrefN(x));
  return { ok: true, devuelto: dev.devuelto, tienda };
}
/* Devuelve por la tarjeta lo que toca de un plan cancelado (lo cobrado en la app menos lo que falte del cargo), del pago más
   nuevo al más viejo. Idempotente por pago: si una devolución falla, la reparación la vuelve a intentar. */
/* devuelto: todo lo que ya volvió a la tarjeta (también de antes). disputa: lo que tocaría de un pago en disputa, que no se manda. */
export async function reembolsarPlan(opId: string, quien: Acceso): Promise<{ objetivo: number; devuelto: number; disputa: number }> {
  const cob = await import("./cobros");
  const p = (await db().query<{ id: string; kept: number }>(
    `select lp.id::text, lp.fee_kept_cents as kept from layaway_plans lp where lp.operation_id = $1::bigint and lp.status = 'cancelled'`, [opId])).rows[0];
  if (!p) return { objetivo: 0, devuelto: 0, disputa: 0 };
  const P = (await qAcceso<{ id: string; amount: number; refunded: number; disputa: boolean }>(quien,
    `select id::text, amount_cents as amount, refunded_cents as refunded,
            exists (select 1 from disputes d where d.payment_id = payments.id and d.status in ('needs_response', 'under_review', 'lost', 'accepted')) as disputa from payments where operation_id = $1::bigint and kind in ('deposit', 'balance') and status in ('captured', 'partially_refunded', 'refunded') order by payments.id desc`, [opId])).rows;
  // El cargo se toma primero de lo cobrado en la app; lo que sobre del cargo sale de lo pagado en la tienda.
  const cobrado = P.reduce((s, x) => s + x.amount, 0), objetivo = Math.max(0, cobrado - p.kept);
  let devuelto = P.reduce((s, x) => s + x.refunded, 0), falta = objetivo - devuelto, disputa = 0;
  for (const x of P) {
    if (falta <= 0) break;
    if (x.disputa) continue; // Decisión DE · con una disputa abierta (o perdida) ese dinero lo decide el banco: nunca dos veces
    const n = Math.min(falta, x.amount - x.refunded);
    if (n <= 0) continue;
    const r = await cob.devolverPago({ paymentId: x.id, centavos: n, por: "policy", actorId: null, motivo: "Plan cancelado: lo abonado menos el cargo", idem: `lay-cx-${p.id}-${x.id}` });
    if (r.ok) { falta -= n; devuelto += n; }
  }
  // Lo que falta y está en un pago en disputa.
  disputa = Math.min(Math.max(0, objetivo - devuelto), P.reduce((s, x) => s + (x.disputa ? x.amount - x.refunded : 0), 0));
  return { objetivo, devuelto, disputa };
}

/* ── El barrido (idempotente): aviso 2 días antes, atrasado al pasar la fecha ── */
export async function barrerPlanes(f: { negocio?: string; userId?: string; numero?: string }): Promise<void> {
  const W = f.numero ? "o.number = $1" : f.negocio ? "o.business_id = $1" : f.userId ? "o.user_id = $1" : "true", A = f.numero ? [f.numero] : f.negocio ? [f.negocio] : f.userId ? [f.userId] : [];
  // Decisión DE · Con la tienda ida, el calendario espera: lo que falta se corre una semana antes de vencer (con su mismo orden), sin atraso ni aviso.
  // Primero los planes con un pago cerca; después, una vez por tienda, si se fue.
  await db().query(`with cerca as materialized (select lp.id, o.business_id from layaway_plans lp join operations o on o.id = lp.operation_id
                                where ($1::text is null or o.number = $1) and ($2::text is null or o.business_id = $2) and ($3::uuid is null or o.user_id = $3)
                                  and lp.status in ('active', 'late')
                                  and exists (select 1 from layaway_payments z where z.plan_id = lp.id and z.status = 'due' and z.seq >= 1 and z.due_at < now() + interval '3 days')),
                       tiendas as materialized (select distinct business_id from cerca),
                       idas as materialized (select business_id from tiendas where negocio_se_fue(business_id)),
                       p as (select id from cerca where business_id in (select business_id from idas) order by id limit 200),
                       m as (update layaway_payments y set due_at = y.due_at + interval '7 days' * ceil(greatest(extract(epoch from now() + interval '3 days' - n.primera), 1) / 604800.0), reminded_at = null
                               from (select z.plan_id, min(z.due_at) as primera from layaway_payments z join p on p.id = z.plan_id where z.status = 'due' and z.seq >= 1 group by z.plan_id) n
                              where y.plan_id = n.plan_id and y.status = 'due' and y.seq >= 1 and n.primera < now() + interval '3 days' returning y.plan_id, y.due_at)
                  update layaway_plans l set next_due_at = x.d, updated_at = now() from (select plan_id, min(due_at) as d from m group by plan_id) x where l.id = x.plan_id and l.status = 'active'`, [f.numero ?? null, f.negocio ?? null, f.userId ?? null]);
  const L = (await db().query<{ op: string; plan: string; seq: number; monto: number; vence: string; tarde: boolean }>(
    `with cerca as materialized (select o.id::text as op, lp.id::text as plan, lpp.plan_id, lpp.seq, lpp.amount_cents as monto, lpp.due_at as vence, lpp.due_at < now() as tarde, o.business_id
       from layaway_payments lpp join layaway_plans lp on lp.id = lpp.plan_id join operations o on o.id = lp.operation_id
      where ${W} and lp.status in ('active', 'late') and lpp.seq >= 1 and ((lpp.status = 'due' and lpp.due_at < now()) or (lpp.status = 'due' and lpp.reminded_at is null and lpp.due_at < now() + interval '2 days'))),
       tiendas as materialized (select distinct business_id from cerca),
       siguen as materialized (select business_id from tiendas where not negocio_se_fue(business_id))
     select op, plan, seq, monto, vence, tarde from cerca where business_id in (select business_id from siguen)
      order by vence, plan_id, seq limit 50`, A)).rows;
  const av = await import("./avisos");
  // 9t9 · Cada pago por su cuenta (lib/barrido-uno.ts): uno que falla no deja a los demás sin su aviso o su atraso.
  await (await import("./barrido-uno")).cadaUno("layaway", L, (y) => `${y.plan}#${y.seq}`, async (y) => {
    const x = await opDe("o.id = $1::bigint", [y.op]);
    if (!x) return;
    if (y.tarde) {
      const u = await tx(async (c) => {
        const k = await c.query(`update layaway_payments set status = 'late', late_noticed_at = now() where plan_id = $1::bigint and seq = $2 and status = 'due'`, [y.plan, y.seq]);
        if (!k.rowCount) return false;
        await recalcular(c, y.plan);
        await ev(c, y.op, "lay_late", "system", null, { es: `Pago ${y.seq} atrasado (${money(y.monto)})`, en: `Payment ${y.seq} late (${money(y.monto)})` });
        return true;
      });
      if (u) { await av.avisar(x.uid, "lay_atrasado", { negocio: x.bname, monto: money(y.monto) }, hrefC(x)); await av.avisarNegocio(x.biz, "biz_apartado", { cliente: x.cliente ?? { es: "Cliente", en: "Customer" }, que: { es: `se atrasó en su plan (${money(y.monto)})`, en: `fell behind on their plan (${money(y.monto)})` } }, hrefN(x)); }
    } else {
      const k = await db().query(`update layaway_payments set reminded_at = now() where plan_id = $1::bigint and seq = $2 and reminded_at is null`, [y.plan, y.seq]);
      if (k.rowCount) await av.avisar(x.uid, "lay_pronto", { negocio: x.bname, monto: money(y.monto), fecha: fechaL(y.vence) }, hrefC(x));
    }
  });
}

/* Lo que quedó a medias con el plan: abono retenido de un apartado confirmado → cobrar y empezar; pago retenido → cobrar;
   plan cancelado con devolución pendiente → devolver. */
export async function repararPlanes(negocio: string) {
  const L = (await qAcceso<{ op: string; pid: string; kind: string; ost: string }>({ negocio },
    `select o.id::text as op, p.id::text as pid, p.kind, o.status as ost from payments p join operations o on o.id = p.operation_id join layaway_plans lp on lp.operation_id = o.id
      where p.business_id = $1 and p.status = 'held' and p.kind in ('deposit', 'balance') and o.kind = 'hold'
      order by p.held_at nulls first, p.id limit 20`, [negocio])).rows;
  // 9t9 · Lo más viejo primero (antes sin orden) y cada uno por su cuenta (lib/barrido-uno.ts).
  const B = new (await import("./barrido-uno")).Fallos(`layaway.reparar ${negocio}`);
  await B.cada(L, (x) => `pago ${x.pid}`, async (x) => {
    if (x.kind === "balance") await liquidarCuota(x.pid, { negocio });
    else if (x.ost === "confirmed") await activarPlan(x.op, { negocio });
    // Sigue retenida: la alerta hold_stuck ya la tiene el equipo (soltarRetencion) y el próximo barrido la vuelve a soltar.
    else if (x.ost !== "pending") { const cob = await import("./cobros"); if ((await cob.soltarRetencion(x.op, cob.SWEEP)).e === "retenida") return; }
  });
  const C = (await qAcceso<{ op: string }>({ negocio },
    `select o.id::text as op from layaway_plans lp join operations o on o.id = lp.operation_id where o.business_id = $1 and lp.status = 'cancelled'
        and (select coalesce(sum(amount_cents - refunded_cents), 0) from payments p where p.operation_id = o.id and p.kind in ('deposit', 'balance') and p.status in ('captured', 'partially_refunded')) > lp.fee_kept_cents
      order by lp.updated_at, o.id limit 10`, [negocio])).rows;
  await B.cada(C, (x) => `op ${x.op}`, (x) => reembolsarPlan(x.op, { negocio }));

  B.fin();
}
