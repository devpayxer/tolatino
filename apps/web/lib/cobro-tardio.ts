import "server-only";
import { qAcceso } from "./acceso-db";
import { YA_ERA_DE_OTRO } from "./de-quien-sql";
import { soloCobros } from "./aviso-dinero";
import type { PoolClient } from "pg";
import { auditar, type Staff } from "./admin";
import { cfgSql } from "./config";
import { db, tx } from "./db";
import { OPERACION_DELICADA, RESERVADO, rotuloReservado } from "./delicado-equipo";
import { usd } from "./dinero-comun";
import { avisarCierre, cerrarEntrega } from "./repartidor";
import { cambioSql, cuentaAparteSql, detPanel, efectivoMal, faltaDeSql, KIND_REPARTO, negocioDeSql, NO_COBRES, numVisible, repartirEfectivo } from "./reparto-comun";
import { esSuNegocio, esSuPersona } from "./su-persona";

/* 0829 · El cobro en efectivo que sube tarde. Un repartidor marca «Cobré · Entregado» sin señal y, cuando el paso llega, el pedido ya no es suyo, ya lo cerraron o se canceló.
   - Se guarda siempre (una declaración abierta por pedido y persona), si de verdad tuvo ese pedido (delivery_assignments, que llena la base). La hora del teléfono se guarda y se muestra; no decide.
   - Mientras está abierto, el pedido espera: no se asigna, no se ofrece, no se cobra ni se cierra (operations_cobro_abierto). Decidido, sigue su camino. Lo decide una persona: «ya cobró», «no cobró» o
     «sin efecto». Nunca el propio repartidor (ni una cuenta que se juntó con la suya) ni el reloj.
   - «Ya cobró» cierra el pedido con el MISMO cierre del repartidor (repartidor › cerrarEntrega) y pone el efectivo a su cuenta el día en que lo tuvo. Si el pedido no se puede tocar
     (otro ya cobró, se canceló, va por DoorDash, o lleva alcohol sin la identificación revisada), queda anotado aquí y sale en el corte igual. Si después no se entrega, el equipo recibe el
     caso para devolverle ese efectivo al cliente.
   - Si el pedido ya tiene efectivo de esa misma persona, lo que diga después lo CORRIGE: nunca se suma (reparto-comun › cuentaAparteSql).
   - El efectivo decidido entra en el corte del día en que se decide y queda por entregar hasta que el negocio lo marca (marcarRecibido). Si el cliente pagó dos veces, queda por
     devolver hasta que se marca (marcarDevuelto).
   - Sin contradicción (el panel lo cerró y su mismo repartidor dice que cobró el total) no hay nada que decidir: se anota en el pedido.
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
export const AVISO = { llego: "biz_cobro_tarde", recordar: "biz_cobro_tarde_sigue", decidido: "drv_cobro_decidido", quitado: "drv_quitado", noCobres: "drv_no_cobres" } as const;

/* ¿El repartidor que figura en el pedido (o) es la misma persona que declaró (l)? Con su cuenta o con una juntada, y aunque ya no esté en el equipo. */
const MISMO = `exists (select 1 from delivery_drivers dm where dm.id = o.driver_id and cuenta_que_queda(dm.user_id) = cuenta_que_queda(l.driver_user))`;

const DRIVE = `exists (select 1 from drive_deliveries dd where dd.operation_id = o.id and (not drive_estado_final(dd.status) or dd.picked_up_at is not null))`;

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
const GUARDADO_OTRO: Bi = { es: `${NO_COBRES.es} Lo que dijiste que cobraste quedó guardado.`, en: `${NO_COBRES.en} What you said you collected is saved.` };
const YA_DECIDIDO: Bi = { es: "Ese cobro ya se había decidido. Mira en tus cobros qué quedó.", en: "That payment had already been decided. Check your payments to see the result." };
const TOPE_DIA: Bi = { es: "Hoy ya mandaste muchos cobros de pedidos que no tienes. Este se queda en tu teléfono y se envía después; si es urgente, habla con el negocio.", en: "You already sent many payments for orders you don't have today. This one stays on your phone and will be sent later; if it is urgent, talk to the business." };
type Guardado = { ok: true; hecho?: undefined; id: string; nuevo: boolean; msg: Bi } | { ok: true; hecho: true } | { ok: false; msg?: Bi; espera?: true };
/* Con el pedido YA bloqueado por quien llama. hecho: es el mismo efectivo que esa persona ya dejó en el pedido, no hay nada que guardar. ok: false sin msg = nunca tuvo el pedido; con
   `espera`, pasó del tope del día y se puede enviar después. */
export async function guardarTarde(c: Q, x: { userId: string; op: string; efectivo?: number; hora?: string | null }): Promise<Guardado> {
  const a = (await c.query<{ id: string; uid: string; pay: string; total: number; ciudad: string; numero: string; anotado: number | null; mio: boolean; cerrado: boolean; otra: boolean; frena: boolean }>(
    `select a.id::text, a.driver_user::text as uid, o.pay_mode as pay, o.total_cents as total, o.city_id as ciudad, o.number as numero, case when o.status = 'done' and ${MISMO} then o.cash_collected_cents end as anotado, o.status = 'done' and ${MISMO} as mio,
            o.status = 'done' and o.cash_collected_cents is null and coalesce(o.status_detail, '') not in ('devuelto', 'dd_cliente', 'dd_perdido') and not ${DRIVE} as cerrado,
            exists (select 1 from delivery_late_steps s where s.operation_id = o.id and (s.status = 'open' or s.outcome = 'cobro') and cuenta_que_queda(s.driver_user) <> cuenta_que_queda(a.driver_user)) as otra,
            op_cobro_por_aclarar(o.id) as frena
       from delivery_assignments a join operations o on o.id = a.operation_id cross join lateral (select a.driver_user) l
      where a.operation_id = $1::bigint and cuenta_que_queda(a.driver_user) = cuenta_que_queda($2::uuid) order by a.to_at is null desc, a.id desc limit 1`, [x.op, x.userId])).rows[0];
  if (!a) return { ok: false };
  const efectivo = a.pay === "entrega", mal = efectivo ? efectivoMal(x.efectivo, a.total, usd) : null;
  if (mal) return { ok: false, msg: mal };
  const cents = efectivo ? Number(x.efectivo) : null, msg = !efectivo ? GUARDADO_PAGADO : a.frena && a.otra ? GUARDADO_OTRO : GUARDADO, hora = horaDe(x.hora);
  if (cents !== null && a.anotado === cents) return { ok: true, hecho: true };
  if (cents === null && a.mio) return { ok: true, hecho: true }; // ya estaba pagado y lo llevó él: no hay nada que aclarar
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
  // El panel lo cerró y su mismo repartidor dice que cobró el total: nadie dice otra cosa. Queda en el pedido, en el corte del día en que llega.
  if (!L.length && a.mio && a.cerrado && !a.otra && cents === a.total) {
    await c.query(`update operations set cash_collected_cents = $2::int, cash_collected_at = now(), updated_at = now() where id = $1::bigint and cash_collected_cents is null`, [x.op, cents]);
    await anota({ monto: cents, enElPedido: true, horaTelefono: hora });
    return { ok: true, hecho: true };
  }
  // Ya se decidió: lo mismo que ya había dicho no se guarda otra vez. Un monto nuevo sí, para que alguien lo mire; no vuelve a parar el pedido (lo pone la base).
  if (L.length && (cents === null || L.some((l) => [l.cash, l.otro, l.era].includes(cents)))) return { ok: true, id: L[0]!.id, nuevo: false, msg: YA_DECIDIDO };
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
  await (await import("./avisos")).avisarNegocio(x.biz, AVISO.llego, { num: x.num, repartidor: x.rep, monto: soloCobros(usd(x.otro ?? x.monto)) }, { href: `/panel/${x.biz}/hoy?det=${detPanel(x.num)}`, ref: ["order", x.num], unaVez: `cobro_tarde:${id}` }).catch(() => undefined);
  // Quien lo lleva ahora se entera de que no cobre otra vez.
  const y = (await db().query<{ uid: string; bname: string }>(`select d.user_id::text as uid, b.name as bname from delivery_late_steps l join operations o on o.id = l.operation_id join delivery_drivers d on d.id = o.driver_id and d.business_id = l.business_id join businesses b on b.id = l.business_id
      where l.id = $1::bigint and l.blocks and l.status = 'open' and o.status = 'confirmed' and d.user_id is not null and cuenta_que_queda(d.user_id) <> cuenta_que_queda(l.driver_user)`, [id])).rows[0];
  if (y) await (await import("./avisos")).avisar(y.uid, AVISO.noCobres, { num: x.num, negocio: y.bname }, { href: "/repartidor", ref: ["order", x.num], unaVez: `cobro_no_cobres:${id}` }).catch(() => undefined);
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
  /* yaDecidido: lo que ya se le dio por cobrado aparte de este pedido («ya cobró» lo cambia por el monto nuevo). porDevolver: el cliente pagó dos veces y falta devolvérselo. porEntregar: lo decidido que
     el repartidor todavía le debe al negocio. puedeMarcar: quien mira puede marcar las dos cosas. */
  yaDecidido: number | null; porDevolver: number | null; devuelto: number | null; devueltoAt: string | null; porEntregar: number | null; puedeMarcar: boolean;
  /* Se marcó más de lo que quedó al corregir el monto: se dice, no se resta de nada. */
  recibidoDeMas: number | null; devueltoDeMas: number | null;
};
const Z = (x: string) => `to_char(${x} at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')`;
/* Por pedido y persona cuenta lo ÚLTIMO decidido: una corrección, a más o a menos, sustituye a lo anterior. `hasta`: el corte de esa cuenta en el tiempo (hastaSql), para verla como estaba
   al decidirse una fila: el corte de un día no cambia porque después se decida otra cosa. Vacío: como está ahora. */
const misma = (a: string, b: string) => `cuenta_que_queda(${a}.driver_user) = cuenta_que_queda(${b}.driver_user)`;
const tras = (a: string, b: string) => `(${a}.resolved_at, ${a}.id) > (${b}.resolved_at, ${b}.id)`;
const hastaSql = (a: string, b: string) => ` and not ${tras(a, b)}`;
const ultimoCobroSql = (l = "l", hasta = "") => `not exists (select 1 from delivery_late_steps lu where lu.operation_id = ${l}.operation_id and lu.outcome = 'cobro' and ${misma("lu", l)} and ${tras("lu", l)}${hasta})`;
const primeroSql = (l: string) => `(select row(lf.resolved_at, lf.id) from delivery_late_steps lf where lf.operation_id = ${l}.operation_id and lf.outcome = 'cobro' and ${misma("lf", l)} order by lf.resolved_at, lf.id limit 1)`;
const sinEntregarSql = (o: string) => `(${o}.status = 'cancelled' or coalesce(${o}.status_detail, '') in ('devuelto', 'dd_perdido', 'dd_cliente'))`;
/* El cliente pagó dos veces: de lo que cobró esta persona, lo que pasa del total contando lo que cobraron las de antes. */
const sobraSql = (l: string, o: string, hasta = "", antes = "") => `(case when ${cuentaAparteSql(l, o)} and not ${sinEntregarSql(o)} then (
  select case when p.antes > 0 then greatest(0, least(${l}.settled_cents, p.antes + ${l}.settled_cents - ${o}.total_cents)) else 0 end
    from (select coalesce(${o}.cash_collected_cents, 0) + coalesce((select sum(lz.settled_cents) from delivery_late_steps lz where lz.operation_id = ${o}.id and not ${misma("lz", l)} and ${cuentaAparteSql("lz", o)}
            and ${ultimoCobroSql("lz", hasta)}${antes} and ${primeroSql("lz")} < ${primeroSql(l)}), 0) as antes) p) else 0 end)`;
/* Lo que hay que devolverle al cliente por el PEDIDO, menos lo que ya se le devolvió. Va en la última decisión aparte del pedido; en las demás, 0. Menos que cero: se le devolvió de más.
   Lo que no se entregó lo devuelve el equipo (quedaSinEntregarSql). */
const devolverSql = (l = "l", o = "o") => `(case when ${l}.outcome = 'cobro' and not ${sinEntregarSql(o)} and ${l}.id = (select lv.id from delivery_late_steps lv where lv.operation_id = ${o}.id and ${cuentaAparteSql("lv", o)} order by lv.resolved_at desc, lv.id desc limit 1)
  then (select sum(${sobraSql("lw", o)}) from delivery_late_steps lw where lw.operation_id = ${o}.id and ${cuentaAparteSql("lw", o)} and ${ultimoCobroSql("lw")})
     - (select coalesce(sum(lr.returned_cents), 0) from delivery_late_steps lr where lr.operation_id = ${o}.id) else 0 end)::int`;
/* Lo del negocio en lo anotado aparte: la cuenta de siempre, salvo que haya que devolvérselo al cliente (eso no es propina de nadie). */
const aparteNegocioSql = (l: string, o: string, hasta = "", antes = "") => `greatest(${negocioDeSql(`${l}.settled_cents`, o)}, ${sobraSql(l, o, hasta, antes)})`;
const enPedidoSql = (l: string, o: string) => `(${negocioDeSql(`${l}.settled_cents`, o)} - case when ${l}.was_cents is null then 0 else ${negocioDeSql(`${l}.was_cents`, o)} end)`;
/* Lo que esa decisión movió en el corte de su día: el monto o, si corrige, la diferencia con la anterior (también si baja). */
const mueveSql = (l = "l", o = "o") => `(case when ${l}.in_order then ${enPedidoSql(l, o)}
  else ${aparteNegocioSql(l, o, hastaSql("lu", l), hastaSql("lz", l))} - coalesce((select ${aparteNegocioSql("la", o, hastaSql("lu", "la"), hastaSql("lz", "la"))} from delivery_late_steps la where la.operation_id = ${o}.id and la.outcome = 'cobro' and not la.in_order and ${misma("la", l)} and ${tras(l, "la")}
    order by la.resolved_at desc, la.id desc limit 1), 0) end)::int`;
/* Lo que esa persona le entregó al negocio de este pedido, marcado. */
const entregadoSql = (l = "l") => `(select coalesce(sum(lh.handed_cents), 0) from delivery_late_steps lh where lh.operation_id = ${l}.operation_id and ${misma("lh", l)})::int`;
/* Lo que esa persona le debe al negocio por este pedido, con lo último decidido y menos lo ya entregado. Va en su última decisión; en las demás, 0. Menos que cero: entregó de más. */
const debeSql = (l = "l", o = "o") => `(case when ${l}.outcome = 'cobro' and (${l}.in_order or ${cuentaAparteSql(l, o)}) and ${ultimoCobroSql(l)} then
  case when ${l}.in_order then (select sum(${enPedidoSql("li", o)}) from delivery_late_steps li where li.operation_id = ${o}.id and li.outcome = 'cobro' and li.in_order and ${misma("li", l)}) else ${aparteNegocioSql(l, o)} end - ${entregadoSql(l)} else 0 end)::int`;
/* Cobrado aparte y el pedido no se entregó: lo que falta devolverle de esa persona. Lo que el negocio ya le devolvió no se vuelve a pedir. */
const quedaSinEntregarSql = (l = "l") => `greatest(0, least(${l}.settled_cents - (select coalesce(sum(lr.returned_cents), 0) from delivery_late_steps lr where lr.operation_id = ${l}.operation_id and ${misma("lr", l)}),
  (select sum(lw.settled_cents) from delivery_late_steps lw where lw.operation_id = ${l}.operation_id and lw.outcome = 'cobro' and not lw.in_order and ${ultimoCobroSql("lw")}) - (select coalesce(sum(lr.returned_cents), 0) from delivery_late_steps lr where lr.operation_id = ${l}.operation_id)))::int`;
/* Lo que ya se le había dado por cobrado a esa persona de este pedido cuando se decidió esta fila (en el pedido o aparte): si esta queda en «no cobró», eso sigue. */
const SIGUE = `coalesce((select ls.settled_cents from delivery_late_steps ls where ls.operation_id = l.operation_id and ls.outcome = 'cobro' and ${misma("ls", "l")} and ${tras("l", "ls")} order by ls.resolved_at desc, ls.id desc limit 1),
  case when ${MISMO} and o.cash_collected_at <= l.received_at and not exists (select 1 from delivery_late_steps lp where lp.operation_id = l.operation_id and lp.in_order) then o.cash_collected_cents end)`;
const FALTO = `(case when l.in_order then ${faltaDeSql("l.settled_cents")} - case when l.was_cents is null then 0 else ${faltaDeSql("l.was_cents")} end else 0 end)::int`;
const EN_CORTE = `(l.outcome = 'cobro' and (l.in_order or ${cuentaAparteSql()}))`;
const CASO_SQL = `case when l.cash_cents is null then 'pagado' when o.status = 'cancelled' then 'cancelado'
  when o.status = 'done' then case when o.cash_collected_cents is not null and ${MISMO} then 'corrige' when o.cash_collected_cents is null and (o.driver_id is null or ${MISMO}) and coalesce(o.status_detail, '') not in ('devuelto', 'dd_cliente', 'dd_perdido') and not o.alcohol and not ${DRIVE} then 'sin_efectivo' else 'doble' end
  when o.status <> 'confirmed' then 'cancelado' when ${DRIVE} then 'doordash'
  when o.alcohol and (alcohol_entrega_motivo(o.id, 'delivery', l.driver_id, o.details) is not null or not repartidor_puede_alcohol(l.driver_user, l.business_id)) then 'alcohol' else 'espera' end`;
type Fila = { id: string; op: string; resv: boolean; numero: string; biz: string; bname: string; ciudad: string; did: string; uid: string; rep: string; activo: boolean; monto: number | null; otro: number | null; total: number; tip: number; caso: Caso; detiene: boolean;
  tel: string | null; dudosa: boolean; desde: string; hasta: string | null; llego: string; status: "open" | "resolved"; outcome: Decision | null; settled: number | null; reason: string | null; como: string | null; dec: string | null; disp: string | null; nota: string | null;
  cuando: string; actual: string | null; antes: number | null; dev: number; debe: number; entregado: number; recibido: boolean; devuelto: number | null; devueltoAt: string | null; merc: boolean; inc: string | null; uids: string[]; anotado: number | null; anotadoAt: string | null; lleva: string | null };
const FILA_SQL = `select l.id::text, l.operation_id::text as op, ${OPERACION_DELICADA("o")} as resv, o.number as numero, l.business_id as biz, b.name as bname, l.city_id as ciudad, l.driver_id::text as did, l.driver_user::text as uid, d.display_name as rep, d.status = 'active' as activo,
    l.cash_cents as monto, l.other_cents as otro, o.total_cents as total, o.tip_cents as tip, ${CASO_SQL} as caso, l.status = 'open' and l.blocks and o.status = 'confirmed' as detiene, ${Z("l.phone_at")} as tel,
    not l.clock_ok as dudosa, ${Z("a.from_at")} as desde, ${Z("a.to_at")} as hasta, ${Z("l.received_at")} as llego,
    l.status, l.outcome, l.settled_cents as settled, l.reason, l.resolved_as as como, ${Z("l.resolved_at")} as dec, ${Z("l.disputed_at")} as disp, l.dispute_note as nota,
    case when l.clock_ok then greatest(a.from_at, least(l.phone_at, l.received_at)) else l.received_at end::text as cuando,
    o.cash_collected_cents as anotado, o.cash_collected_at::text as "anotadoAt", (select dx.display_name from delivery_drivers dx where dx.id = o.driver_id and dx.id <> l.driver_id and o.status = 'confirmed') as lleva, o.driver_id::text as actual,
    (select case when x.outcome = 'cobro' and not x.in_order then x.settled_cents end from delivery_late_steps x where x.operation_id = l.operation_id and x.id <> l.id and x.outcome = 'cobro' and cuenta_que_queda(x.driver_user) = cuenta_que_queda(l.driver_user) order by x.resolved_at desc, x.id desc limit 1) as antes,
    ${devolverSql()} as dev, ${debeSql()} as debe, ${entregadoSql()} as entregado, l.handed_at is not null as recibido, l.returned_cents as devuelto, ${Z("l.returned_at")} as "devueltoAt", o.kind = 'market_order' as merc, l.incident_id::text as inc,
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
/* Marcar lo recibido y lo devuelto: el mismo permiso que decidir, y nunca quien declaró un cobro de ese pedido. */
async function puedeMarcar(c: Q, f: Fila, q: Decisor): Promise<Bi | null> {
  const equipo = "equipo" in q, quien = equipo ? q.equipo.id : q.userId;
  if (equipo ? !q.equipo.puede("tx", "aprobar") : !q.cobros) return equipo ? SIN_DINERO : SIN_COBROS;
  if (await esSuPersona(c, quien, ...f.uids)) return PROPIO;
  if (!equipo) return null;
  if (await esSuNegocio(c, quien, f.biz)) return SU_NEGOCIO;
  return null;
}
const vista = (f: Fila, p: { puede: Decision[]; porque: Bi | null; puedeMarcar: boolean }): CobroTardio => ({
  id: f.id, numero: f.numero, negocio: { id: f.biz, nombre: f.bname }, repartidor: { nombre: f.rep, enEquipo: f.activo }, monto: f.monto, otroMonto: f.otro, total: f.total, propina: f.tip, caso: f.caso, detiene: f.detiene,
  horaTelefono: f.tel, horaDudosa: f.dudosa, tuvoDesde: f.desde, tuvoHasta: f.hasta, llego: f.llego, estado: f.status === "open" ? "abierto" : "decidido", decision: f.outcome, montoDecidido: f.settled, motivo: f.reason, decidioEquipo: f.como === "admin", decididoAt: f.dec,
  desacuerdo: f.disp, notaRepartidor: f.nota, anotado: f.anotado, loLleva: f.lleva, yaDecidido: f.antes, porDevolver: f.dev > 0 ? f.dev : null, devuelto: f.devuelto, devueltoAt: f.devueltoAt, porEntregar: f.debe > 0 ? f.debe : null,
  recibidoDeMas: Math.min(f.entregado, -f.debe) > 0 ? Math.min(f.entregado, -f.debe) : null, devueltoDeMas: f.dev < 0 ? -f.dev : null, ...p });
/* Seguridad · S-99 · Al equipo, un pedido reservado le llega sin su número ni lo escrito; el negocio lo ve entero: es suyo. */
const alQueMira = async (f: Fila, q: Decisor): Promise<Fila> => ("equipo" in q && f.resv ? { ...f, numero: await rotuloReservado(), reason: f.reason && RESERVADO.es, nota: f.nota && RESERVADO.es } : f);
const verFila = async (f: Fila, q: Decisor): Promise<CobroTardio> => vista(await alQueMira(f, q), { ...(await puedeDecidir(db(), f, q)), puedeMarcar: f.outcome === "cobro" && (await puedeMarcar(db(), f, q)) === null });
export const POR_PAGINA = 30;
/* El panel ve lo de SU negocio; el equipo, lo de las ciudades de su rol. Los abiertos (el más viejo primero) o los ya decididos (el último primero). Por cursor. */
export async function listarCobros(q: Decisor, o: { decididos?: boolean; numero?: string | null; antes?: string | null } = {}): Promise<{ filas: CobroTardio[]; mas: string | null }> {
  const equipo = "equipo" in q, cur = o.antes && ID.test(o.antes) ? o.antes : null;
  const L = (await db().query<Fila>(`${FILA_SQL} where ($1::text is null or l.business_id = $1) and (cardinality($2::text[]) = 0 or l.city_id = any($2::text[])) and l.status = $3 and ($4::text is null or o.number = $4) and ($1::text is null or $3 = 'open' or not ${YA_ERA_DE_OTRO("o.id", "$1")})
      and ($5::bigint is null or case when $3 = 'open' then l.id > $5::bigint else l.id < $5::bigint end) order by case when $3 = 'open' then l.id else -l.id end limit ${POR_PAGINA + 1}`,
    [equipo ? null : q.negocio, equipo ? q.equipo.cities : [], o.decididos ? "resolved" : "open", o.numero ?? null, cur])).rows;
  const filas: CobroTardio[] = [];
  for (const f of L.slice(0, POR_PAGINA)) filas.push(await verFila(f, q));
  return { filas, mas: L.length > POR_PAGINA ? filas[filas.length - 1]!.id : null };
}
/* El cliente pagó dos veces y nadie marcó que se le devolvió: sale hasta que se marca, el más viejo primero. */
export async function listarPorDevolver(q: Decisor, o: { numero?: string | null; antes?: string | null } = {}): Promise<{ filas: CobroTardio[]; mas: string | null }> {
  const equipo = "equipo" in q, cur = o.antes && ID.test(o.antes) ? o.antes : null;
  const L = (await db().query<Fila>(`${FILA_SQL} where ($1::text is null or l.business_id = $1) and (cardinality($2::text[]) = 0 or l.city_id = any($2::text[])) and l.outcome = 'cobro' and not l.in_order and ${devolverSql()} > 0
      and ($3::text is null or o.number = $3) and ($4::bigint is null or l.id > $4::bigint) order by l.id limit ${POR_PAGINA + 1}`, [equipo ? null : q.negocio, equipo ? q.equipo.cities : [], o.numero ?? null, cur])).rows;
  const filas: CobroTardio[] = [];
  for (const f of L.slice(0, POR_PAGINA)) filas.push(await verFila(f, q));
  return { filas, mas: L.length > POR_PAGINA ? filas[filas.length - 1]!.id : null };
}

/* C-4b · El efectivo que cada repartidor dio al negocio entre dos días (los dos incluidos; el día empieza a la hora del negocio), para el cierre del día. La misma cuenta que «Repartidores › corte»
   (repartidor › corteDe): lo que quedó al entregar. Lo que decidió después una persona va aparte, el día en que se decidió (efectivoDecidido). */
export async function efectivoEntregado(negocio: string, x: { desde: string; hasta: string; tz: string; empieza: number }): Promise<{ id: string; nombre: string; c: number }[]> {
  return (await qAcceso<{ id: string; nombre: string; c: number }>({ negocio },
    `select d.id::text, d.display_name as nombre, sum(${negocioDeSql("k.dado")})::int as c from operations o join delivery_drivers d on d.id = o.driver_id
       left join lateral (select x.was_cents as era, true as hay from delivery_late_steps x where x.operation_id = o.id and x.outcome = 'cobro' and x.in_order order by x.resolved_at, x.id limit 1) pr on true
       cross join lateral (select case when pr.hay then pr.era else o.cash_collected_cents end as dado) k
      where o.business_id = $1 and o.kind = 'order' and not o.mayoreo and (not (select negocio_tuvo_otro_dueno($1)) or not operacion_de_dueno_anterior($1, o.id)) and k.dado is not null
        and o.cash_collected_at >= (($2::date + make_interval(hours => $5::int)) at time zone $4) and o.cash_collected_at < (($3::date + 1 + make_interval(hours => $5::int)) at time zone $4) group by 1, 2 order by 2`,
    [negocio, x.desde, x.hasta, x.tz, x.empieza])).rows;
}

/* ── El corte ── */
/* Lo decidido entra en el corte del día en que se decide (hora del negocio), con el día en que se cobró. Sin `dia`, el de hoy, y además lo de otros días que sigue por entregar.
   efectivo: lo que movió esa decisión (una corrección a menos resta). debe: lo que falta entregar del pedido con lo último decidido. deMas: lo entregado que sobra tras corregir. */
export type MovTarde = { cobro: string; numero: string; dia: string; decidido: string; efectivo: number; propina: number; enEsteCorte: boolean; porEntregar: boolean; recibido: boolean; debe: number; deMas: number };
/* `suyo`: solo lo de los pedidos del dueño de hoy (el cierre del día). */
export async function efectivoDecidido(negocio: string, dia: string | null, suyo = false): Promise<(MovTarde & { repartidor: string; falta: number })[]> {
  return (await db().query<MovTarde & { repartidor: string; falta: number }>(`select * from (
      select l.id::text as cobro, o.number as numero, case when l.in_order then o.driver_id else l.driver_id end::text as repartidor, to_char(l.cash_at at time zone c.timezone, 'YYYY-MM-DD') as dia, to_char(l.resolved_at at time zone c.timezone, 'YYYY-MM-DD') as decidido,
             m.e as efectivo, ${cambioSql()} - m.e as propina, ${FALTO} as falta, (l.resolved_at at time zone c.timezone)::date = coalesce($2::date, (now() at time zone c.timezone)::date) as "enEsteCorte", k.debe > 0 as "porEntregar", l.handed_at is not null as recibido, greatest(0, k.debe) as debe, greatest(0, least(${entregadoSql()}, -k.debe)) as "deMas"
        from delivery_late_steps l join operations o on o.id = l.operation_id join cities c on c.id = l.city_id cross join lateral (select ${mueveSql()} as e) m cross join lateral (select ${debeSql()} as debe) k
       where l.business_id = $1 and (not $3::boolean or (not (select negocio_tuvo_otro_dueno($1)) or not operacion_de_dueno_anterior($1, o.id))) and ${EN_CORTE} and ($2::date is null and (l.handed_at is null or l.resolved_at > now() - interval '2 days' or exists (select 1 from delivery_late_steps z where z.operation_id = l.operation_id and z.resolved_at > l.handed_at)) or l.resolved_at >= $2::date - interval '2 days' and l.resolved_at < $2::date + interval '3 days')) t
    where t."enEsteCorte" or $2::date is null and t."porEntregar" order by t.cobro::bigint`, [negocio, dia, suyo])).rows;
}
type Marca = { ok: true; ya?: true } | No;
const CAMBIO: No = no("Cambió mientras lo veías. Actualiza la pantalla.", "It changed while you were looking. Refresh the screen.");
async function marcar(q: Decisor, id: string, monto: number, que: "recibido" | "devuelto"): Promise<Marca> {
  if (!ID.test(String(id))) return no("Ese cobro no existe.", "That payment does not exist.");
  const equipo = "equipo" in q, quien = equipo ? q.equipo.id : q.userId;
  return tx(async (c): Promise<Marca> => {
    const op = (await c.query<{ op: string }>(`select operation_id::text as op from delivery_late_steps where id = $1::bigint and ($2::text is null or business_id = $2) and (cardinality($3::text[]) = 0 or city_id = any($3::text[]))`,
      [id, equipo ? null : q.negocio, equipo ? q.equipo.cities : []])).rows[0]?.op;
    if (!op) return no("Ese cobro no existe.", "That payment does not exist.");
    await c.query(`select 1 from operations where id = $1::bigint for update`, [op]);
    await c.query(`select 1 from delivery_late_steps where id = $1::bigint for update`, [id]);
    const f = (await c.query<Fila>(`${FILA_SQL} where l.id = $1::bigint`, [id])).rows[0]!, mal = await puedeMarcar(c, f, q);
    if (mal) return { ok: false, msg: mal };
    const hay = que === "recibido" ? f.debe : f.dev;
    if (hay <= 0 && (que === "recibido" ? f.recibido : f.devuelto !== null)) return { ok: true, ya: true };
    if (hay <= 0 || hay !== Number(monto)) return CAMBIO;
    await c.query(que === "recibido" ? `update delivery_late_steps set handed_at = now(), handed_by = $2::uuid, handed_cents = coalesce(handed_cents, 0) + $3::int where id = $1::bigint` : `update delivery_late_steps set returned_at = now(), returned_by = $2::uuid, returned_cents = coalesce(returned_cents, 0) + $3::int where id = $1::bigint`, [id, quien, hay]);
    const accion = `pedido.cobro_${que}`, despues = { cobro: id, pedido: numVisible(f.numero), monto: hay, repartidor: f.uid };
    if (equipo) await auditar(c, { actor: quien, action: accion, targetKind: "operation", targetId: f.op, city: f.ciudad, after: despues });
    else await c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, after) values ('user', $1, $2, 'operation', $3, $4, $5::jsonb)`, [quien, accion, f.op, f.ciudad, JSON.stringify(despues)]);
    return { ok: true };
  });
}
/* El repartidor ya entregó ese efectivo. `monto`: el que vio quien lo marca. */
export const marcarRecibido = (q: Decisor, id: string, monto: number): Promise<Marca> => marcar(q, id, monto, "recibido");
/* Al cliente ya se le devolvió en persona lo que pagó de más. */
export const marcarDevuelto = (q: Decisor, id: string, monto: number): Promise<Marca> => marcar(q, id, monto, "devuelto");

/* ── Decidir ── */
/* `monto`: el que vio quien decide y da por cobrado (el declarado o, si el repartidor dijo otro después, ese). */
export async function resolverCobro(q: Decisor, id: string, decision: Decision, x: { motivo?: string; monto?: number | null } = {}): Promise<{ ok: true; ya?: true; cerro?: true; devolver?: number } | No> {
  if (!ID.test(String(id)) || !["cobro", "no_cobro", "sin_efecto"].includes(decision)) return no("Ese cobro no existe.", "That payment does not exist.");
  const motivo = limpio(x.motivo), equipo = "equipo" in q, quien = equipo ? q.equipo.id : q.userId;
  if (decision !== "cobro" && motivo.length < 3) return no("Escribe por qué: lo ve el repartidor.", "Write why: the driver sees it.");
  type Hecho = { ok: true; f: Fila; cerro: boolean; falta: number; otro: string | null; dev: number; sigue: number | null } | { ok: true; ya: true } | No;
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
      [id, decision, motivo || null, quien, equipo ? "admin" : "member", decision === "cobro" ? toca : null, monto, decision === "cobro" ? (corrige ? f.anotadoAt ?? f.cuando : f.cuando) : null, decision !== "cobro" ? null : corrige ? f.anotado : toca ? null : f.antes]);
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
    // Si otro cobro del mismo pedido sigue en la cola del equipo sin caso propio, hereda este: no se cierra.
    const hereda = f.inc ? (await c.query(`update delivery_late_steps set incident_id = $3::bigint where id = (select x.id from delivery_late_steps x where x.operation_id = $1::bigint and x.id <> $2::bigint and x.status = 'open' and x.team_at is not null and x.incident_id is null order by x.id limit 1)`, [f.op, id, f.inc])).rowCount : 0;
    // Si en ese mismo caso está el dinero de otra persona que hay que devolverle al cliente, tampoco: lo cierra quien lo devuelva.
    const debeDevolver = f.inc && !hereda ? (await c.query(`update delivery_incidents i set note = jsonb_build_object('es', (i.note->>'es') || E'\\n' || $3, 'en', (i.note->>'en') || E'\\n' || $4) where i.id = $1::bigint and i.status = 'open'
      and exists (select 1 from delivery_late_steps x where x.operation_id = $2::bigint and x.refund_at >= i.created_at)`, [f.inc, f.op, `Decidido lo de ${f.rep}: ${QUE[decision]}. Sigue pendiente devolverle el otro dinero al cliente.`, `${f.rep}'s payment was decided: ${QUE_EN[decision]}. The other money still has to go back to the client.`])).rowCount : 0;
    if (f.inc && !hereda && !debeDevolver) {
      await c.query(`update delivery_incidents set status = 'resolved', resolution = $2, resolved_by = $3::uuid, resolved_at = now() where id = $1::bigint and status = 'open'`, [f.inc, `Decidido: ${QUE[decision]}`, quien]);
      await c.query(`update queue_items set status = 'decided', decision = 'resuelta', reason = $2, decided_by = $3::uuid, decided_at = now() where queue = 'entrega' and subject_kind = 'delivery_incident' and subject_id = $1 and status = 'open'`, [f.inc, `Decidido: ${QUE[decision]}`, quien]);
    }
    const antes = { pedido: numVisible(f.numero), caso: f.caso, dijo: f.monto, otroMonto: f.otro, anotado: f.anotado }, despues = { cobro: id, decision, monto, enElPedido: toca, repartidor: f.uid, ...(monto !== null && f.dudosa && !corrige ? { horaCambiada: true, horaTelefono: f.tel } : {}) };
    if (equipo) await auditar(c, { actor: quien, action: "pedido.cobro_tarde", targetKind: "operation", targetId: f.op, city: f.ciudad, before: antes, after: despues, reason: motivo || null });
    else await c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, before, after, reason) values ('user', $1, 'pedido.cobro_tarde', 'operation', $2, $3, $4::jsonb, $5::jsonb, $6)`, [quien, f.op, f.ciudad, JSON.stringify(antes), JSON.stringify(despues), motivo || null]);
    const otro = toca && f.actual && f.actual !== f.did ? (await c.query<{ uid: string | null }>(`select user_id::text as uid from delivery_drivers where id = $1::bigint and business_id = $2`, [f.actual, f.biz])).rows[0]?.uid ?? null : null;
    return { ok: true, f, cerro: toca && f.caso === "espera", falta: toca ? ef?.falta ?? 0 : 0, otro, dev: decision === "cobro" ? (await c.query<{ n: number }>(`select max(${devolverSql()}) as n from delivery_late_steps l join operations o on o.id = l.operation_id where l.operation_id = $1::bigint`, [f.op])).rows[0]!.n : 0,
      sigue: decision === "no_cobro" ? (await c.query<{ n: number | null }>(`select ${SIGUE} as n from delivery_late_steps l join operations o on o.id = l.operation_id where l.id = $1::bigint`, [id])).rows[0]!.n : null };
  });
  if (!r.ok) return r;
  if ("ya" in r) return { ok: true, ya: true };
  const { f } = r, A = await import("./avisos"), ref: [string, string] = ["order", f.numero], falto = r.falta ? { negocio: f.biz, falta: r.falta } : null;
  if (decision === "cobro") await porDevolver(f.id); // ya estaba cancelado: ese efectivo es del cliente
  if (r.cerro) await avisarCierre(f.op, f.numero, f.merc, falto);
  else if (falto) await A.avisarNegocio(f.biz, "biz_dlv_falta", { num: f.numero, monto: soloCobros(usd(falto.falta), { es: "billetes", en: "some cash" }) }, { href: `/panel/${f.biz}/hoy?det=${detPanel(f.numero)}`, ref }).catch(() => undefined);
  await (await import("./dinero-alertas")).cerrarAlertaSola("cash_late_stuck", `cobro:${f.id}`, { es: "Cerrada sola: ya se decidió.", en: "Closed by itself: it was decided." }).catch(() => undefined);
  if (f.monto !== null) await A.avisar(f.uid, AVISO.decidido, { num: f.numero, negocio: f.bname, que: r.sigue ? { es: `los ${usd(f.otro ?? f.monto)} que dijiste después no cuentan; sigue lo ya decidido, ${usd(r.sigue)}`, en: `the ${usd(f.otro ?? f.monto)} you reported later does not count; what was already decided stands, ${usd(r.sigue)}` } : QUE_REP[decision], motivo: motivo || "—" }, { href: "/repartidor", ref, unaVez: `cobro_decidido:${f.id}:${f.disp ? 2 : 1}` }).catch(() => undefined);
  if (r.otro) await A.avisar(r.otro, AVISO.quitado, { num: f.numero, negocio: f.bname }, { href: "/repartidor", ref }).catch(() => undefined);
  return { ok: true, ...(r.cerro ? { cerro: true as const } : {}), ...(r.dev > 0 ? { devolver: r.dev } : {}) };
}
const QUE: Record<Decision, string> = { cobro: "ya cobró", no_cobro: "no cobró", sin_efecto: "sin efecto" };
const QUE_EN: Record<Decision, string> = { cobro: "collected", no_cobro: "did not collect", sin_efecto: "set aside" };
const QUE_REP: Record<Decision, Bi> = { cobro: { es: "quedó como cobrado por ti", en: "it was recorded as collected by you" }, no_cobro: { es: "dicen que no lo cobraste", en: "they say you did not collect it" }, sin_efecto: { es: "quedó sin efecto", en: "it was set aside" } };

/* ── El repartidor ── */
export type MiCobroTarde = { id: string; numero: string; negocio: string; monto: number | null; llego: string; estado: "abierto" | "decidido"; decision: Decision | null; motivo: string | null; desacuerdo: boolean; puedeNoEstarDeAcuerdo: boolean;
  /* «No cobró» sobre un monto nuevo: lo que ya estaba decidido sigue, y es esto. */
  sigue: number | null };
export async function misCobrosTarde(userId: string): Promise<MiCobroTarde[]> {
  return (await db().query<MiCobroTarde>(`select l.id::text, o.number as numero, b.name as negocio, coalesce(l.settled_cents, l.other_cents, l.cash_cents) as monto, ${Z("l.received_at")} as llego, case l.status when 'open' then 'abierto' else 'decidido' end as estado, l.outcome as decision, l.reason as motivo,
      l.disputed_at is not null as desacuerdo, l.outcome in ('no_cobro', 'sin_efecto') and l.disputed_at is null and l.cash_cents is not null as "puedeNoEstarDeAcuerdo", case when l.outcome = 'no_cobro' then ${SIGUE} end as sigue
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

/* El cobro abierto que este caso de la cola espera: mientras no se decida, el caso no se cierra (repartidor-admin › resolverIncidencia). */
export async function cobroDeIncidencias(c: Q, ids: string[]): Promise<Map<string, string>> {
  return new Map((await c.query<{ i: string; l: string }>(`select i.id::text as i, min(l.id)::text as l from delivery_incidents i join delivery_late_steps l on l.operation_id = i.operation_id
      where i.id = any($1::bigint[]) and i.status = 'open' and i.kind = 'otro' and l.status = 'open' and l.team_at is not null group by i.id`, [ids])).rows.map((x) => [x.i, x.l]));
}

/* ── El plazo ── */
/* Su caso en la cola «entrega» del equipo. Si el pedido ya tenía una incidencia abierta de ese tipo, se agrega a su nota (y ese caso no se cierra al decidir). */
async function alEquipo(c: Q, id: string, que: "decidir" | "devolver" = "decidir"): Promise<string | null> {
  const x = (await c.query<{ id: string; nueva: boolean }>(
    `insert into delivery_incidents (operation_id, driver_user, driver_id, business_id, city_id, kind, note)
     select l.operation_id, l.driver_user, l.driver_id, l.business_id, l.city_id, 'otro', case when $2 = 'devolver' and ${CORRIGE_CASO} then jsonb_build_object(
         'es', 'Pedido ' || o.number || ': se corrigió ese cobro. Falta devolverle al cliente $' || to_char(${quedaSinEntregarSql()} / 100.0, 'FM999990.00') || ' por esa persona: es lo que falta, y sustituye a lo que decía antes.',
         'en', 'Order ' || o.number || ': that payment was corrected. The client still has to get back $' || to_char(${quedaSinEntregarSql()} / 100.0, 'FM999990.00') || ' for that person: that is what is left, and it replaces the earlier amount.') else jsonb_build_object(
         'es', 'Pedido ' || o.number || ': el repartidor dice que cobró $' || to_char(case when $2 = 'devolver' then ${quedaSinEntregarSql()} else coalesce(l.other_cents, l.cash_cents) end / 100.0, 'FM999990.00') || case when $2 = 'devolver' then ' en efectivo y el pedido no se entregó. Hay que devolverle ese dinero al cliente.' else ' en efectivo y falta decidirlo' || case when l.disputed_at is not null then ' (no está de acuerdo con el negocio)' else '' end || '.' end,
         'en', 'Order ' || o.number || ': the driver says they collected $' || to_char(case when $2 = 'devolver' then ${quedaSinEntregarSql()} else coalesce(l.other_cents, l.cash_cents) end / 100.0, 'FM999990.00') || case when $2 = 'devolver' then ' in cash and the order was not delivered. That money has to go back to the client.' else ' in cash and it still needs a decision' || case when l.disputed_at is not null then ' (they disagree with the business)' else '' end || '.' end) end
       from delivery_late_steps l join operations o on o.id = l.operation_id where l.id = $1::bigint and (l.status = 'open') = ($2 = 'decidir')
     on conflict (operation_id, kind) where operation_id is not null and status = 'open' do update
       set note = delivery_incidents.note || jsonb_build_object('es', coalesce(delivery_incidents.note->>'es' || E'\\n', '') || (excluded.note->>'es'), 'en', coalesce(delivery_incidents.note->>'en' || E'\\n', '') || (excluded.note->>'en'))
     returning id::text, xmax = 0 as nueva`, [id, que])).rows[0];
  if (x?.nueva && que === "decidir") await c.query(`update delivery_late_steps set incident_id = $2::bigint where id = $1::bigint`, [id, x.id]);
  return x?.id ?? null;
}
/* «Ya cobró», y el pedido no se entregó (se canceló, volvió a la tienda o se perdió): el equipo recibe el caso para devolverle ese efectivo al cliente. Una vez por
   persona, con lo último decidido y sin lo que ya se le devolvió; si después se corrige el monto, el caso dice cuánto es ahora. */
const CORRIGE_CASO = `exists (select 1 from delivery_late_steps y where y.operation_id = l.operation_id and y.id <> l.id and y.refund_at is not null and cuenta_que_queda(y.driver_user) = cuenta_que_queda(l.driver_user))`;
const POR_DEVOLVER = `l.outcome = 'cobro' and not l.in_order and l.refund_at is null and (o.status = 'cancelled' or o.status = 'done' and o.status_detail in ('devuelto', 'dd_perdido', 'dd_cliente'))
  and ${ultimoCobroSql()} and (${quedaSinEntregarSql()} > 0 or ${CORRIGE_CASO})`;
async function porDevolver(id: string): Promise<boolean> {
  const inc = await tx(async (c) => {
    await c.query(`select 1 from operations where id = (select operation_id from delivery_late_steps where id = $1::bigint) for update`, [id]);
    if (!(await c.query(`update delivery_late_steps l set refund_at = clock_timestamp() from operations o where o.id = l.operation_id and l.id = $1::bigint and ${POR_DEVOLVER}`, [id])).rowCount) return null;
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
    if ((await A.avisarNegocio(x.biz, AVISO.recordar, { num: x.num, repartidor: x.rep, monto: soloCobros(usd(x.monto)) }, { href: `/panel/${x.biz}/hoy?det=${detPanel(x.num)}`, ref: ["order", x.num], unaVez: `cobro_tarde_2h:${x.id}` })) === false) return;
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
