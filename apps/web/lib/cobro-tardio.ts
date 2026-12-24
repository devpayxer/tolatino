import "server-only";
import type { PoolClient } from "pg";
import { auditar, type Staff } from "./admin";
import { cfgSql } from "./config";
import { db, tx } from "./db";
import { usd } from "./dinero-comun";
import { avisarCierre, cerrarEntrega } from "./repartidor";
import { detPanel, efectivoMal, KIND_REPARTO, numVisible, repartirEfectivo } from "./reparto-comun";
import { esSuNegocio, esSuPersona } from "./su-persona";

/* 0829 · El cobro en efectivo que sube tarde. Un repartidor marca «Cobré · Entregado» sin señal y, cuando el paso llega, el pedido ya no es suyo, ya lo cerraron o se canceló.
   - Se guarda siempre (una declaración abierta por pedido y persona), si de verdad tuvo ese pedido (delivery_assignments, que llena la base). La hora del teléfono se guarda y se muestra; no decide.
   - Mientras está abierto, el pedido espera: no se asigna, no se ofrece, no se cobra ni se cierra (operations_cobro_abierto). Decidido, sigue su camino. Lo decide una persona: «ya cobró», «no cobró» o
     «sin efecto». Nunca el propio repartidor (ni una cuenta que se juntó con la suya) ni el reloj.
   - «Ya cobró» cierra el pedido con el MISMO cierre del repartidor (repartidor › cerrarEntrega) y pone el efectivo a su cuenta el día en que lo tuvo. Si el pedido no se puede tocar
     (otro ya cobró, se canceló, va por DoorDash, o lleva alcohol sin la identificación revisada), queda anotado aquí y sale en el corte igual. Si después no se entrega, el equipo recibe el
     caso para devolverle ese efectivo al cliente.
   - Si el pedido ya tiene efectivo de esa misma persona, lo que diga después lo CORRIGE: nunca se suma (reparto-comun › cuentaAparteSql).
   - Los candados: el pedido, después la fila, después las ofertas. */
type Bi = { es: string; en: string };
type Q = Pick<PoolClient, "query">;
export type Decision = "cobro" | "no_cobro" | "sin_efecto";
/* cobros: tiene «Cobros» en ese panel (o es el dueño): sin eso lo ve y no lo decide. Del equipo se mira el permiso de dinero de su rol. */
export type Decisor = { negocio: string; userId: string; cobros: boolean } | { equipo: Staff };
type No = { ok: false; msg: Bi };
const no = (es: string, en: string): No => ({ ok: false, msg: { es, en } });
const ID = /^\d{1,18}$/;
const MOTIVO_MAX = 500, limpio = (t: unknown) => (typeof t === "string" ? t.replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, "").trim().slice(0, MOTIVO_MAX) : "");
/* Los avisos que salen de aquí, por su clave (notif_templates). Una clave sin plantilla todavía no manda nada y no rompe nada. */
export const AVISO = { llego: "biz_cobro_tarde", recordar: "biz_cobro_tarde_sigue", decidido: "drv_cobro_decidido", quitado: "drv_quitado" } as const;

/* ¿El repartidor que figura en el pedido (o) es la misma persona que declaró (l)? Con su cuenta o con una juntada, y aunque ya no esté en el equipo. */
const MISMO = `exists (select 1 from delivery_drivers dm where dm.id = o.driver_id and cuenta_que_queda(dm.user_id) = cuenta_que_queda(l.driver_user))`;

/* ── Guardar ── */
/* El pedido por su número, bloqueado, solo si esta persona lo tuvo alguna vez. */
export async function tomarSuyo(c: Q, userId: string, numero: string): Promise<string | null> {
  return (await c.query<{ id: string }>(
    `select o.id::text from operations o where o.number = $2 and o.kind in ${KIND_REPARTO}
        and exists (select 1 from delivery_assignments a where a.operation_id = o.id and cuenta_que_queda(a.driver_user) = cuenta_que_queda($1::uuid)) order by o.id desc limit 1 for update of o`, [userId, numero])).rows[0]?.id ?? null;
}
const horaDe = (h: unknown): string | null => { const t = typeof h === "string" && h.length <= 40 ? Date.parse(h) : NaN; return t > 0 && t < 4102444800000 ? new Date(t).toISOString() : null; };
const GUARDADO: Bi = { es: "Lo guardamos. Este pedido ya no era tuyo o ya estaba cerrado: el negocio aclara el cobro contigo.", en: "We saved it. This order was no longer yours or was already closed: the business will sort out the payment with you." };
const GUARDADO_PAGADO: Bi = { es: "Lo guardamos. Este pedido ya no era tuyo o ya estaba cerrado.", en: "We saved it. This order was no longer yours or was already closed." };
const TOPE_DIA: Bi = { es: "Hoy ya mandaste muchos cobros de pedidos que no tienes. Este se queda en tu teléfono y se envía después; si es urgente, habla con el negocio.", en: "You already sent many payments for orders you don't have today. This one stays on your phone and will be sent later; if it is urgent, talk to the business." };
type Guardado = { ok: true; hecho?: undefined; id: string; nuevo: boolean; msg: Bi } | { ok: true; hecho: true } | { ok: false; msg?: Bi; espera?: true };
/* Con el pedido YA bloqueado por quien llama. hecho: es el mismo efectivo que esa persona ya dejó en el pedido, no hay nada que guardar. ok: false sin msg = nunca tuvo el pedido; con
   `espera`, pasó del tope del día y se puede enviar después. */
export async function guardarTarde(c: Q, x: { userId: string; op: string; efectivo?: number; hora?: string | null }): Promise<Guardado> {
  const a = (await c.query<{ id: string; uid: string; pay: string; total: number; ciudad: string; numero: string; anotado: number | null }>(
    `select a.id::text, a.driver_user::text as uid, o.pay_mode as pay, o.total_cents as total, o.city_id as ciudad, o.number as numero, case when o.status = 'done' and ${MISMO} then o.cash_collected_cents end as anotado
       from delivery_assignments a join operations o on o.id = a.operation_id cross join lateral (select a.driver_user) l
      where a.operation_id = $1::bigint and cuenta_que_queda(a.driver_user) = cuenta_que_queda($2::uuid) order by a.to_at is null desc, a.id desc limit 1`, [x.op, x.userId])).rows[0];
  if (!a) return { ok: false };
  const efectivo = a.pay === "entrega", mal = efectivo ? efectivoMal(x.efectivo, a.total, usd) : null;
  if (mal) return { ok: false, msg: mal };
  const cents = efectivo ? Number(x.efectivo) : null, msg = efectivo ? GUARDADO : GUARDADO_PAGADO, hora = horaDe(x.hora);
  if (cents !== null && a.anotado === cents) return { ok: true, hecho: true };
  const anota = (que: Record<string, unknown>) => c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, after) values ('user', $1, 'repartidor.cobro_tarde', 'operation', $2, $3, $4::jsonb)`,
    [x.userId, x.op, a.ciudad, JSON.stringify({ pedido: numVisible(a.numero), ...que })]);
  const tope = async () => (await c.query<{ x: boolean }>(`select coalesce(sum(1 + l.changes), 0) >= ${cfgSql("cobro_tarde_dia")} as x from delivery_late_steps l where l.driver_user = any (sus_cuentas(cuenta_que_queda($1::uuid))::uuid[]) and greatest(l.received_at, l.changed_at) > now() - interval '24 hours'`, [x.userId])).rows[0]!.x;
  // Lo que ya dijo de este pedido, con esta cuenta o con una juntada: una sola declaración abierta.
  const L = (await c.query<{ id: string; status: string; cash: number | null; otro: number | null; era: number | null }>(
    `select l.id::text, l.status, l.cash_cents as cash, l.other_cents as otro, l.was_cents as era from delivery_late_steps l where l.operation_id = $1::bigint and cuenta_que_queda(l.driver_user) = cuenta_que_queda($2::uuid) order by l.id desc for update`, [x.op, x.userId])).rows;
  const y = L.find((l) => l.status === "open");
  if (y) {
    // El mismo paso no crea otra; si ahora dice otro monto, queda al lado del primero y no se avisa otra vez.
    if (cents === null || cents === y.cash || cents === y.otro) return { ok: true, id: y.id, nuevo: false, msg };
    if (await tope()) return { ok: false, msg: TOPE_DIA, espera: true };
    await c.query(`update delivery_late_steps set other_cents = $2::int, changes = changes + 1, changed_at = now() where id = $1::bigint`, [y.id, cents]);
    await anota({ cobro: y.id, antes: y.otro ?? y.cash, otroMonto: cents });
    return { ok: true, id: y.id, nuevo: false, msg };
  }
  // Ya se decidió: no se abre otra, salvo que corrija el efectivo que dejó en el pedido con un monto que todavía no había dicho.
  if (L.length && (a.anotado === null || L.some((l) => [l.cash, l.otro, l.era].includes(cents)))) return { ok: true, id: L[0]!.id, nuevo: false, msg };
  if (await tope()) return { ok: false, msg: TOPE_DIA, espera: true };
  const n = (await c.query<{ id: string; reloj: boolean }>(`insert into delivery_late_steps (operation_id, business_id, city_id, assignment_id, driver_id, driver_user, cash_cents, phone_at)
      select a.operation_id, a.business_id, a.city_id, a.id, a.driver_id, a.driver_user, $2::int, $3::timestamptz from delivery_assignments a where a.id = $1::bigint returning id::text, clock_ok as reloj`, [a.id, cents, hora])).rows[0]!;
  // Nadie lo puede tomar mientras se aclara: la oferta que estuviera abierta se cierra.
  await c.query(`update delivery_offers f set status = 'cancelled' where f.operation_id = $1::bigint and f.leg_id is null and f.status = 'open' and op_cobro_por_aclarar($1::bigint)`, [x.op]);
  // Y si se lo iban a pasar a otra persona, ese cambio también se cierra: el pedido se queda con quien lo tenga ahora. A los dos se lo dice el barrido de los pases.
  await c.query(`update delivery_handoffs h set status = 'cancelled' where h.operation_id = $1::bigint and h.status = 'open' and op_cobro_por_aclarar($1::bigint)`, [x.op]);
  await anota({ cobro: n.id, monto: cents, ...(a.anotado !== null ? { corrige: a.anotado } : {}), ...(n.reloj ? {} : { horaTelefono: hora, horaCambiada: true }) });
  return { ok: true, id: n.id, nuevo: true, msg };
}
/* Después de guardar: el negocio se entera en el momento. */
export async function avisarTarde(id: string, nuevo: boolean): Promise<void> {
  if (!nuevo) return;
  const x = (await db().query<{ biz: string; num: string; rep: string; monto: number | null; otro: number | null }>(
    `select l.business_id as biz, o.number as num, d.display_name as rep, l.cash_cents as monto, l.other_cents as otro from delivery_late_steps l join operations o on o.id = l.operation_id join delivery_drivers d on d.id = l.driver_id where l.id = $1::bigint`, [id])).rows[0];
  if (!x || x.monto === null) return;
  await (await import("./avisos")).avisarNegocio(x.biz, AVISO.llego, { num: x.num, repartidor: x.rep, monto: usd(x.otro ?? x.monto) }, { href: `/panel/${x.biz}/hoy?det=${detPanel(x.num)}`, ref: ["order", x.num], unaVez: `cobro_tarde:${id}` }).catch(() => undefined);
}

/* ── Ver ── */
/* Qué pasa con el pedido: 'espera' (en curso: «ya cobró» lo cierra) · 'sin_efectivo' (cerrado sin anotar efectivo: se le anota) · 'corrige' (el pedido ya
   tiene efectivo suyo con otro monto: «ya cobró» lo cambia por el que se elija) · 'doble' (ya se cobró a nombre de otro) · 'cancelado' · 'doordash' · 'alcohol' (sin la identificación revisada) · 'pagado' (no era en efectivo). Solo los tres primeros tocan el pedido. */
export type Caso = "espera" | "sin_efectivo" | "corrige" | "doble" | "cancelado" | "doordash" | "alcohol" | "pagado";
export type CobroTardio = {
  id: string; numero: string; negocio: { id: string; nombre: string }; repartidor: { nombre: string; enEquipo: boolean };
  monto: number | null; otroMonto: number | null; total: number; propina: number; caso: Caso; detiene: boolean;
  horaTelefono: string | null; horaDudosa: boolean; tuvoDesde: string; tuvoHasta: string | null; llego: string;
  estado: "abierto" | "decidido"; decision: Decision | null; montoDecidido: number | null; motivo: string | null; decidioEquipo: boolean; decididoAt: string | null;
  desacuerdo: string | null; notaRepartidor: string | null;
  /* anotado: el efectivo que el pedido ya tiene. loLleva: quién lo lleva ahora, si es otro («ya cobró» se lo quita y lo cierra). */
  anotado: number | null; loLleva: string | null;
  /* Lo que ESTA persona puede decidir; vacío con `porque` si no puede. El servidor lo vuelve a comprobar al decidir. */
  puede: Decision[]; porque: Bi | null;
};
const Z = (x: string) => `to_char(${x} at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')`;
const DRIVE = `exists (select 1 from drive_deliveries dd where dd.operation_id = o.id and (not drive_estado_final(dd.status) or dd.picked_up_at is not null))`;
const CASO_SQL = `case when l.cash_cents is null then 'pagado' when o.status = 'cancelled' then 'cancelado'
  when o.status = 'done' then case when o.cash_collected_cents is not null and ${MISMO} then 'corrige' when o.cash_collected_cents is null and (o.driver_id is null or ${MISMO}) and coalesce(o.status_detail, '') not in ('devuelto', 'dd_cliente', 'dd_perdido') and not o.alcohol and not ${DRIVE} then 'sin_efectivo' else 'doble' end
  when o.status <> 'confirmed' then 'cancelado' when ${DRIVE} then 'doordash'
  when o.alcohol and (alcohol_entrega_motivo(o.id, 'delivery', l.driver_id, o.details) is not null or not repartidor_puede_alcohol(l.driver_user, l.business_id)) then 'alcohol' else 'espera' end`;
type Fila = { id: string; op: string; numero: string; biz: string; bname: string; ciudad: string; did: string; uid: string; rep: string; activo: boolean; monto: number | null; otro: number | null; total: number; tip: number; caso: Caso; detiene: boolean;
  tel: string | null; dudosa: boolean; desde: string; hasta: string | null; llego: string; status: "open" | "resolved"; outcome: Decision | null; settled: number | null; reason: string | null; como: string | null; dec: string | null; disp: string | null; nota: string | null;
  cuando: string; actual: string | null; merc: boolean; inc: string | null; uids: string[]; anotado: number | null; anotadoAt: string | null; lleva: string | null };
const FILA_SQL = `select l.id::text, l.operation_id::text as op, o.number as numero, l.business_id as biz, b.name as bname, l.city_id as ciudad, l.driver_id::text as did, l.driver_user::text as uid, d.display_name as rep, d.status = 'active' as activo,
    l.cash_cents as monto, l.other_cents as otro, o.total_cents as total, o.tip_cents as tip, ${CASO_SQL} as caso, l.status = 'open' and l.blocks and o.status = 'confirmed' as detiene, ${Z("l.phone_at")} as tel,
    not l.clock_ok as dudosa, ${Z("a.from_at")} as desde, ${Z("a.to_at")} as hasta, ${Z("l.received_at")} as llego,
    l.status, l.outcome, l.settled_cents as settled, l.reason, l.resolved_as as como, ${Z("l.resolved_at")} as dec, ${Z("l.disputed_at")} as disp, l.dispute_note as nota,
    case when l.clock_ok then greatest(a.from_at, least(l.phone_at, l.received_at)) else l.received_at end::text as cuando,
    o.cash_collected_cents as anotado, o.cash_collected_at::text as "anotadoAt", (select dx.display_name from delivery_drivers dx where dx.id = o.driver_id and dx.id <> l.driver_id and o.status = 'confirmed') as lleva, o.driver_id::text as actual, o.kind = 'market_order' as merc, l.incident_id::text as inc,
    array(select x.driver_user::text from delivery_late_steps x where x.operation_id = l.operation_id) as uids
  from delivery_late_steps l join delivery_assignments a on a.id = l.assignment_id join operations o on o.id = l.operation_id join businesses b on b.id = l.business_id join delivery_drivers d on d.id = l.driver_id`;
const PROPIO: Bi = { es: "Este cobro es tuyo o de una cuenta tuya: lo decide otra persona.", en: "This payment is yours or from an account of yours: someone else has to decide it." };
const AL_EQUIPO: Bi = { es: "El repartidor no está de acuerdo: lo decide el equipo de To'Latino.", en: "The driver disagrees: the To'Latino team decides it." };
const ALCOHOL: Bi = { es: "Este pedido lleva alcohol y no consta que se revisó la identificación: si cobró, lo decide el equipo de To'Latino.", en: "This order has alcohol and there is no record of the ID check: if they collected, the To'Latino team decides it." };
const SIN_COBROS: Bi = { es: "Decidir un cobro mueve dinero: lo hace el dueño o quien tiene «Cobros».", en: "Deciding a cash payment moves money: the owner or someone with “Payouts” does it." };
const SIN_DINERO: Bi = { es: "Tu rol no decide sobre dinero.", en: "Your role doesn't decide on money." };
const SU_NEGOCIO: Bi = { es: "Este negocio es tuyo o de una cuenta tuya: lo decide otra persona del equipo.", en: "This business is yours or from an account of yours: another team member decides it." };
/* Lo que puede decidir quien pregunta: una sola regla para la pantalla y para la decisión. */
async function puedeDecidir(c: Q, f: Fila, q: Decisor): Promise<{ puede: Decision[]; porque: Bi | null }> {
  if (f.status !== "open") return { puede: [], porque: null };
  const equipo = "equipo" in q, quien = equipo ? q.equipo.id : q.userId;
  if (equipo ? !q.equipo.puede("tx", "aprobar") : !q.cobros) return { puede: [], porque: equipo ? SIN_DINERO : SIN_COBROS };
  if (await esSuPersona(c, quien, ...f.uids)) return { puede: [], porque: PROPIO };
  if (equipo) { if (await esSuNegocio(c, quien, f.biz)) return { puede: [], porque: SU_NEGOCIO }; }
  if (!equipo && f.disp) return { puede: [], porque: AL_EQUIPO };
  if (f.monto === null) return { puede: ["sin_efecto"], porque: null };
  if (!equipo && f.caso === "alcohol") return { puede: ["no_cobro", "sin_efecto"], porque: ALCOHOL };
  return { puede: ["cobro", "no_cobro", "sin_efecto"], porque: null };
}
const vista = (f: Fila, p: { puede: Decision[]; porque: Bi | null }): CobroTardio => ({
  id: f.id, numero: f.numero, negocio: { id: f.biz, nombre: f.bname }, repartidor: { nombre: f.rep, enEquipo: f.activo }, monto: f.monto, otroMonto: f.otro, total: f.total, propina: f.tip, caso: f.caso, detiene: f.detiene,
  horaTelefono: f.tel, horaDudosa: f.dudosa, tuvoDesde: f.desde, tuvoHasta: f.hasta, llego: f.llego, estado: f.status === "open" ? "abierto" : "decidido", decision: f.outcome, montoDecidido: f.settled, motivo: f.reason, decidioEquipo: f.como === "admin", decididoAt: f.dec,
  desacuerdo: f.disp, notaRepartidor: f.nota, anotado: f.anotado, loLleva: f.lleva, ...p });
export const POR_PAGINA = 30;
/* El panel ve lo de SU negocio; el equipo, lo de las ciudades de su rol. Los abiertos (el más viejo primero) o los ya decididos (el último primero). Por cursor. */
export async function listarCobros(q: Decisor, o: { decididos?: boolean; numero?: string | null; antes?: string | null } = {}): Promise<{ filas: CobroTardio[]; mas: string | null }> {
  const equipo = "equipo" in q, cur = o.antes && ID.test(o.antes) ? o.antes : null;
  const L = (await db().query<Fila>(`${FILA_SQL} where ($1::text is null or l.business_id = $1) and (cardinality($2::text[]) = 0 or l.city_id = any($2::text[])) and l.status = $3 and ($4::text is null or o.number = $4)
      and ($5::bigint is null or case when $3 = 'open' then l.id > $5::bigint else l.id < $5::bigint end) order by case when $3 = 'open' then l.id else -l.id end limit ${POR_PAGINA + 1}`,
    [equipo ? null : q.negocio, equipo ? q.equipo.cities : [], o.decididos ? "resolved" : "open", o.numero ?? null, cur])).rows;
  const filas: CobroTardio[] = [];
  for (const f of L.slice(0, POR_PAGINA)) filas.push(vista(f, await puedeDecidir(db(), f, q)));
  return { filas, mas: L.length > POR_PAGINA ? filas[filas.length - 1]!.id : null };
}

/* ── Decidir ── */
/* `monto`: el que vio quien decide y da por cobrado (el declarado o, si el repartidor dijo otro después, ese). */
export async function resolverCobro(q: Decisor, id: string, decision: Decision, x: { motivo?: string; monto?: number | null } = {}): Promise<{ ok: true; ya?: true; cerro?: true } | No> {
  if (!ID.test(String(id)) || !["cobro", "no_cobro", "sin_efecto"].includes(decision)) return no("Ese cobro no existe.", "That payment does not exist.");
  const motivo = limpio(x.motivo), equipo = "equipo" in q, quien = equipo ? q.equipo.id : q.userId;
  if (decision !== "cobro" && motivo.length < 3) return no("Escribe por qué: lo ve el repartidor.", "Write why: the driver sees it.");
  type Hecho = { ok: true; f: Fila; cerro: boolean; falta: number; otro: string | null } | { ok: true; ya: true } | No;
  const r = await tx(async (c): Promise<Hecho> => {
    const op = (await c.query<{ op: string }>(`select operation_id::text as op from delivery_late_steps where id = $1::bigint and ($2::text is null or business_id = $2) and (cardinality($3::text[]) = 0 or city_id = any($3::text[]))`,
      [id, equipo ? null : q.negocio, equipo ? q.equipo.cities : []])).rows[0]?.op;
    if (!op) return no("Ese cobro no existe.", "That payment does not exist.");
    // El pedido, después la fila; y lo que dicen, en otra consulta con los dos tomados.
    await c.query(`select 1 from operations where id = $1::bigint for update`, [op]);
    await c.query(`select 1 from delivery_late_steps where id = $1::bigint for update`, [id]);
    const f = (await c.query<Fila>(`${FILA_SQL} where l.id = $1::bigint`, [id])).rows[0]!;
    if (f.status !== "open") return f.outcome === decision ? { ok: true, ya: true } : no("Otra persona ya lo decidió. Actualiza la pantalla.", "Someone else already decided it. Refresh the screen.");
    const p = await puedeDecidir(c, f, q);
    if (!p.puede.includes(decision)) return { ok: false, msg: p.porque ?? { es: "Este pedido no se cobraba en efectivo.", en: "This order was not paid in cash." } };
    const monto = decision === "cobro" ? Number(x.monto ?? f.monto) : null;
    if (monto !== null && (x.monto == null && f.otro !== null || monto !== f.monto && monto !== f.otro)) return no("El repartidor dijo otro monto. Revisa cuánto cobró y confirma otra vez.", "The driver stated a different amount. Check how much they collected and confirm again.");
    const corrige = decision === "cobro" && f.caso === "corrige", toca = corrige || decision === "cobro" && (f.caso === "espera" || f.caso === "sin_efectivo");
    await c.query(`update delivery_late_steps set status = 'resolved', outcome = $2, reason = $3, resolved_by = $4::uuid, resolved_as = $5, resolved_at = now(), in_order = $6::boolean, settled_cents = $7::int, cash_at = $8::timestamptz, was_cents = $9::int where id = $1::bigint`,
      [id, decision, motivo || null, quien, equipo ? "admin" : "member", decision === "cobro" ? toca : null, monto, decision === "cobro" ? (corrige ? f.anotadoAt ?? f.cuando : f.cuando) : null, corrige ? f.anotado : null]);
    const ef = monto === null ? null : repartirEfectivo(monto, f.total, f.tip);
    if (corrige) {
      // El mismo efectivo, bien contado: sustituye al anterior, con su repartidor y su día.
      await c.query(`update operations set cash_collected_cents = $2::int, updated_at = now() where id = $1::bigint`, [f.op, monto]);
    } else if (toca && f.caso === "espera") {
      // El pedido vuelve a su nombre y se cierra como lo habría cerrado él; el día del efectivo es el de cuando lo tuvo, no el de la decisión.
      await c.query(`update operations set driver_id = $2::bigint, updated_at = now() where id = $1::bigint and driver_id is distinct from $2::bigint`, [f.op, f.did]);
      await cerrarEntrega(c, { id: f.op }, monto, ef, (nota) => c.query(`insert into operation_events (operation_id, kind, actor, actor_id, note) values ($1::bigint, 'delivered', $4, $2, $3::jsonb)`,
        [f.op, quien, JSON.stringify({ es: `Lo cerró ${equipo ? "el equipo de To'Latino" : "el negocio"} · ${f.rep} ${nota.es.replace(/^Entregado · /, "")}`, en: `Closed by ${equipo ? "the To'Latino team" : "the business"} · ${f.rep} ${nota.en.replace(/^Delivered · /, "")}` }), equipo ? "admin" : "member"]));
      await c.query(`update operations set done_at = $2::timestamptz, cash_collected_at = $2::timestamptz where id = $1::bigint`, [f.op, f.cuando]);
      await c.query(`update delivery_offers set status = 'cancelled' where operation_id = $1::bigint and leg_id is null and status = 'open'`, [f.op]);
    } else if (toca) {
      await c.query(`update operations set driver_id = $2::bigint, cash_collected_cents = $3::int, cash_collected_at = $4::timestamptz, updated_at = now() where id = $1::bigint`, [f.op, f.did, monto, f.cuando]);
    }
    if (f.inc) {
      await c.query(`update delivery_incidents set status = 'resolved', resolution = $2, resolved_by = $3::uuid, resolved_at = now() where id = $1::bigint and status = 'open'`, [f.inc, `Decidido: ${QUE[decision]}`, quien]);
      await c.query(`update queue_items set status = 'decided', decision = 'resuelta', reason = $2, decided_by = $3::uuid, decided_at = now() where queue = 'entrega' and subject_kind = 'delivery_incident' and subject_id = $1 and status = 'open'`, [f.inc, `Decidido: ${QUE[decision]}`, quien]);
    }
    const antes = { pedido: numVisible(f.numero), caso: f.caso, dijo: f.monto, otroMonto: f.otro, anotado: f.anotado }, despues = { cobro: id, decision, monto, enElPedido: toca, repartidor: f.uid, ...(monto !== null && f.dudosa && !corrige ? { horaCambiada: true, horaTelefono: f.tel } : {}) };
    if (equipo) await auditar(c, { actor: quien, action: "pedido.cobro_tarde", targetKind: "operation", targetId: f.op, city: f.ciudad, before: antes, after: despues, reason: motivo || null });
    else await c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, before, after, reason) values ('user', $1, 'pedido.cobro_tarde', 'operation', $2, $3, $4::jsonb, $5::jsonb, $6)`, [quien, f.op, f.ciudad, JSON.stringify(antes), JSON.stringify(despues), motivo || null]);
    const otro = toca && f.actual && f.actual !== f.did ? (await c.query<{ uid: string | null }>(`select user_id::text as uid from delivery_drivers where id = $1::bigint and business_id = $2`, [f.actual, f.biz])).rows[0]?.uid ?? null : null;
    return { ok: true, f, cerro: toca && f.caso === "espera", falta: toca ? ef?.falta ?? 0 : 0, otro };
  });
  if (!r.ok) return r;
  if ("ya" in r) return { ok: true, ya: true };
  const { f } = r, A = await import("./avisos"), ref: [string, string] = ["order", f.numero], falto = r.falta ? { negocio: f.biz, falta: r.falta } : null;
  if (decision === "cobro") await porDevolver(f.id); // ya estaba cancelado: ese efectivo es del cliente
  if (r.cerro) await avisarCierre(f.op, f.numero, f.merc, falto);
  else if (falto) await A.avisarNegocio(f.biz, "biz_dlv_falta", { num: f.numero, monto: usd(falto.falta) }, { href: `/panel/${f.biz}/hoy?det=${detPanel(f.numero)}`, ref }).catch(() => undefined);
  await (await import("./dinero-alertas")).cerrarAlertaSola("cash_late_stuck", `cobro:${f.id}`, { es: "Cerrada sola: ya se decidió.", en: "Closed by itself: it was decided." }).catch(() => undefined);
  if (f.monto !== null) await A.avisar(f.uid, AVISO.decidido, { num: f.numero, negocio: f.bname, que: QUE_REP[decision], motivo: motivo || "—" }, { href: "/repartidor", ref, unaVez: `cobro_decidido:${f.id}:${f.disp ? 2 : 1}` }).catch(() => undefined);
  if (r.otro) await A.avisar(r.otro, AVISO.quitado, { num: f.numero, negocio: f.bname }, { href: "/repartidor", ref }).catch(() => undefined);
  return { ok: true, ...(r.cerro ? { cerro: true as const } : {}) };
}
const QUE: Record<Decision, string> = { cobro: "ya cobró", no_cobro: "no cobró", sin_efecto: "sin efecto" };
const QUE_REP: Record<Decision, Bi> = { cobro: { es: "quedó como cobrado por ti", en: "it was recorded as collected by you" }, no_cobro: { es: "dicen que no lo cobraste", en: "they say you did not collect it" }, sin_efecto: { es: "quedó sin efecto", en: "it was set aside" } };

/* ── El repartidor ── */
export type MiCobroTarde = { id: string; numero: string; negocio: string; monto: number | null; llego: string; estado: "abierto" | "decidido"; decision: Decision | null; motivo: string | null; desacuerdo: boolean; puedeNoEstarDeAcuerdo: boolean };
export async function misCobrosTarde(userId: string): Promise<MiCobroTarde[]> {
  return (await db().query<MiCobroTarde>(`select l.id::text, o.number as numero, b.name as negocio, coalesce(l.settled_cents, l.other_cents, l.cash_cents) as monto, ${Z("l.received_at")} as llego, case l.status when 'open' then 'abierto' else 'decidido' end as estado, l.outcome as decision, l.reason as motivo,
      l.disputed_at is not null as desacuerdo, l.outcome in ('no_cobro', 'sin_efecto') and l.disputed_at is null and l.cash_cents is not null as "puedeNoEstarDeAcuerdo"
      from delivery_late_steps l join operations o on o.id = l.operation_id join businesses b on b.id = l.business_id
     where l.driver_user = any (sus_cuentas(cuenta_que_queda($1::uuid))::uuid[]) and (l.status = 'open' or l.resolved_at > now() - interval '14 days') order by l.id desc limit 30`, [userId])).rows;
}
/* «No estoy de acuerdo»: una vez, de lo que no se le dio por cobrado. Vuelve a abrirse para el equipo de To'Latino; no vuelve a parar el pedido. */
export async function noDeAcuerdo(userId: string, id: string, nota: string): Promise<{ ok: true } | No> {
  if (!ID.test(String(id))) return no("Ese cobro no existe.", "That payment does not exist.");
  const n = limpio(nota), r = await tx(async (c): Promise<{ ok: true; inc: string | null } | No> => {
    // El pedido primero y la fila después, como al decidir.
    await c.query(`select 1 from operations where id = (select operation_id from delivery_late_steps where id = $1::bigint) for update`, [id]);
    const l = (await c.query<{ op: string; status: string; outcome: Decision | null; disp: boolean; cash: number | null; mio: boolean; ciudad: string }>(
      `select operation_id::text as op, status, outcome, disputed_at is not null as disp, cash_cents as cash, cuenta_que_queda(driver_user) = cuenta_que_queda($2::uuid) as mio, city_id as ciudad from delivery_late_steps where id = $1::bigint for update`, [id, userId])).rows[0];
    if (!l?.mio) return no("Ese cobro no existe.", "That payment does not exist.");
    if (l.disp) return { ok: true, inc: null };
    if (l.status !== "resolved" || l.outcome === "cobro" || l.cash === null) return no("Este cobro todavía no se decide o ya está a tu nombre.", "This payment has not been decided yet or is already under your name.");
    if ((await c.query(`select 1 from delivery_late_steps l where l.operation_id = $1::bigint and l.status = 'open' and cuenta_que_queda(l.driver_user) = cuenta_que_queda($2::uuid)`, [l.op, userId])).rowCount) return no("Ya tienes otro cobro de este pedido por aclarar.", "You already have another payment on this order being sorted out.");
    await c.query(`update delivery_late_steps set status = 'open', outcome = null, reason = null, resolved_by = null, resolved_as = null, resolved_at = null, disputed_at = now(), dispute_note = $2, alert_at = null, team_at = now() where id = $1::bigint`, [id, n || null]);
    const inc = await alEquipo(c, id);
    await c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, after, reason) values ('user', $1, 'repartidor.cobro_desacuerdo', 'operation', $2, $3, $4::jsonb, $5)`, [userId, l.op, l.ciudad, JSON.stringify({ cobro: id, era: l.outcome }), n || null]);
    return { ok: true, inc };
  });
  if (r.ok && r.inc) await (await import("./repartidor-admin")).incidenciaACola(r.inc, true).catch(() => undefined);
  return r.ok ? { ok: true } : r;
}

/* ── El plazo ── */
/* Su caso en la cola «entrega» del equipo. Si el pedido ya tenía una incidencia abierta de ese tipo, se agrega a su nota (y ese caso no se cierra al decidir). */
async function alEquipo(c: Q, id: string, que: "decidir" | "devolver" = "decidir"): Promise<string | null> {
  const x = (await c.query<{ id: string; nueva: boolean }>(
    `insert into delivery_incidents (operation_id, driver_user, driver_id, business_id, city_id, kind, note)
     select l.operation_id, l.driver_user, l.driver_id, l.business_id, l.city_id, 'otro', jsonb_build_object(
         'es', 'Pedido ' || o.number || ': el repartidor dice que cobró $' || to_char(coalesce(l.other_cents, l.cash_cents) / 100.0, 'FM999990.00') || case when $2 = 'devolver' then ' en efectivo y el pedido no se entregó. Hay que devolverle ese dinero al cliente.' else ' en efectivo y falta decidirlo' || case when l.disputed_at is not null then ' (no está de acuerdo con el negocio)' else '' end || '.' end,
         'en', 'Order ' || o.number || ': the driver says they collected $' || to_char(coalesce(l.other_cents, l.cash_cents) / 100.0, 'FM999990.00') || case when $2 = 'devolver' then ' in cash and the order was not delivered. That money has to go back to the client.' else ' in cash and it still needs a decision' || case when l.disputed_at is not null then ' (they disagree with the business)' else '' end || '.' end)
       from delivery_late_steps l join operations o on o.id = l.operation_id where l.id = $1::bigint and (l.status = 'open') = ($2 = 'decidir')
     on conflict (operation_id, kind) where operation_id is not null and status = 'open' do update
       set note = delivery_incidents.note || jsonb_build_object('es', coalesce(delivery_incidents.note->>'es' || E'\\n', '') || (excluded.note->>'es'), 'en', coalesce(delivery_incidents.note->>'en' || E'\\n', '') || (excluded.note->>'en'))
     returning id::text, xmax = 0 as nueva`, [id, que])).rows[0];
  if (x?.nueva && que === "decidir") await c.query(`update delivery_late_steps set incident_id = $2::bigint where id = $1::bigint`, [id, x.id]);
  return x?.id ?? null;
}
/* «Ya cobró», y el pedido no se entregó (se canceló, volvió a la tienda o se perdió): el equipo recibe el caso para devolverle ese efectivo al cliente. Una vez. */
const POR_DEVOLVER = `l.outcome = 'cobro' and not l.in_order and l.refund_at is null and (o.status = 'cancelled' or o.status = 'done' and o.status_detail in ('devuelto', 'dd_perdido', 'dd_cliente'))`;
async function porDevolver(id: string): Promise<boolean> {
  const inc = await tx(async (c) => {
    await c.query(`select 1 from operations where id = (select operation_id from delivery_late_steps where id = $1::bigint) for update`, [id]);
    if (!(await c.query(`update delivery_late_steps l set refund_at = now() from operations o where o.id = l.operation_id and l.id = $1::bigint and ${POR_DEVOLVER}`, [id])).rowCount) return null;
    return alEquipo(c, id, "devolver");
  });
  if (inc) await (await import("./repartidor-admin")).incidenciaACola(inc, true).catch(() => undefined);
  return !!inc;
}
/* Barrido: a las 2 horas se le recuerda al negocio, a las 24 pasa a la cola del equipo y a las 72 sale la alerta. Cada cosa una vez. Nunca decide: es dinero. */
export async function barrerCobrosTarde(): Promise<number> {
  const U = await import("./barrido-uno"), B = new U.Fallos("cobroTardio"), A = await import("./avisos");
  let n = 0;
  const TOCA = `l.status = 'open' and l.cash_cents is not null`;
  if (!(await A.plantillaFalta(AVISO.recordar))) await B.uno("recordar", () => U.porTandas(B, 100, async (vistos) => (await db().query<{ id: string; biz: string; num: string; rep: string; monto: number }>(
    `select l.id::text, l.business_id as biz, o.number as num, d.display_name as rep, coalesce(l.other_cents, l.cash_cents) as monto from delivery_late_steps l join operations o on o.id = l.operation_id join delivery_drivers d on d.id = l.driver_id
      where ${TOCA} and l.disputed_at is null and l.warned_at is null and l.received_at <= now() - interval '2 hours' and not (l.id = any($1::bigint[])) order by l.received_at, l.id limit 100`, [vistos])).rows, (x) => x.id, async (x) => {
    if ((await A.avisarNegocio(x.biz, AVISO.recordar, { num: x.num, repartidor: x.rep, monto: usd(x.monto) }, { href: `/panel/${x.biz}/hoy?det=${detPanel(x.num)}`, ref: ["order", x.num], unaVez: `cobro_tarde_2h:${x.id}` })) === false) return;
    await db().query(`update delivery_late_steps set warned_at = now() where id = $1::bigint and warned_at is null`, [x.id]); n++;
  }));
  await B.uno("equipo", () => U.porTandas(B, 100, async (vistos) => (await db().query<{ id: string }>(
    `select l.id::text from delivery_late_steps l where ${TOCA} and l.team_at is null and l.received_at <= now() - interval '24 hours' and not (l.id = any($1::bigint[])) order by l.received_at, l.id limit 100`, [vistos])).rows, (x) => x.id, async (x) => {
    const inc = await tx(async (c) => {
      await c.query(`select 1 from operations where id = (select operation_id from delivery_late_steps where id = $1::bigint) for update`, [x.id]);
      if (!(await c.query(`update delivery_late_steps set team_at = now() where id = $1::bigint and team_at is null and status = 'open'`, [x.id])).rowCount) return null;
      return alEquipo(c, x.id);
    });
    if (inc) { await (await import("./repartidor-admin")).incidenciaACola(inc); n++; }
  }));
  await B.uno("alerta", () => U.porTandas(B, 100, async (vistos) => (await db().query<{ id: string; biz: string; bname: string; ciudad: string; num: string; rep: string; monto: number }>(
    `select l.id::text, l.business_id as biz, b.name as bname, l.city_id as ciudad, o.number as num, d.display_name as rep, coalesce(l.other_cents, l.cash_cents) as monto
       from delivery_late_steps l join operations o on o.id = l.operation_id join delivery_drivers d on d.id = l.driver_id join businesses b on b.id = l.business_id
      where ${TOCA} and l.alert_at is null and coalesce(l.disputed_at, l.received_at) <= now() - interval '72 hours' and not (l.id = any($1::bigint[])) order by l.received_at, l.id limit 100`, [vistos])).rows, (x) => x.id, async (x) => {
    await (await import("./dinero-alertas")).alertar("cash_late_stuck", `cobro:${x.id}`, { monto: x.monto, negocio: x.biz, ciudad: x.ciudad, detalle: {
      es: `${x.rep} dice que cobró ${usd(x.monto)} en efectivo del pedido ${numVisible(x.num)} de ${x.bname} y nadie lo ha decidido en tres días`, en: `${x.rep} says they collected ${usd(x.monto)} cash for ${x.bname}'s order ${numVisible(x.num)} and nobody has decided it in three days` } });
    await db().query(`update delivery_late_steps set alert_at = now() where id = $1::bigint and alert_at is null`, [x.id]); n++;
  }));
  await B.uno("devolver", () => U.porTandas(B, 100, async (vistos) => (await db().query<{ id: string }>(
    `select l.id::text from delivery_late_steps l join operations o on o.id = l.operation_id where ${POR_DEVOLVER} and not (l.id = any($1::bigint[])) order by l.id limit 100`, [vistos])).rows, (x) => x.id, async (x) => { if (await porDevolver(x.id)) n++; }));
  B.fin();
  return n;
}
