import "server-only";
import { qAcceso, txAcceso } from "./acceso-db";
import { auditar, type Staff } from "./admin";
import { devolverPago } from "./cobros";
import { motivoDinero, usd } from "./dinero-comun";
import { CARTERAS, type Cartera } from "./pagos/carteras";
import { esSuNegocio, esSuPersona } from "./su-persona";
import type { Tramo } from "./tramos-envio";
import { tramosTexto } from "./tramos-panel";

/* C-7 y C-4b (docs/diseno/plan/comida-parte-4.md, pantallas 14 a 16; 1510) · Comida desde el Super Admin: lo que un negocio tiene puesto en sus pedidos y entrega, lo que lleva un pedido (con qué cartera se pagó, si es
   para otra persona, su propina de después), quitar un ajuste mal puesto y devolver una propina. Los interruptores son los de siempre (Sistema › Interruptores).
   · De quien recibe por otra persona se dice que existe, nunca su nombre ni su teléfono. Las notas de los clientes son del negocio: aquí no salen.
   · Todo lo que cambia lleva motivo, queda en la auditoría y no se hace sobre lo de uno mismo. */
type Bi = { es: string; en: string };
type No = { ok: false; msg: Bi };
const no = (es: string, en: string): No => ({ ok: false, msg: { es, en } });

export type Comida360 = {
  flags: Record<string, boolean>; pro: boolean;
  recoge: boolean; lleva: boolean; tarjeta: boolean; propina: boolean;
  envio: { zona: number; fee: number; minimo: number; tramos: Tramo[] | null };
  tope: { pedidos: number | null; platos: number | null } | null;
  estaciones: { nombre: string; platos: number }[]; diaEmpieza: number;
  mes: { pedidos: number; otraPersona: number; propinas: { n: number; cents: number }; carteras: { k: Cartera; n: number }[] }; // los últimos 30 días
};
/* null = ese negocio no es de Comida, no está en sus ciudades o su rol no lo ve. */
export async function comida360(s: Staff, negocio: string): Promise<Comida360 | null> {
  if (!s.puede("neg", "ver")) return null;
  const b = (await qAcceso<Omit<Comida360, "mes">>({ equipo: s.id },
    `select (select json_object_agg(f.key, flag_en_ciudad(f.key, b.city_id)) from feature_flags f where f.key in ('comida.cobro_completo', 'comida.propina_recoger', 'comida.propina_despues', 'comida.otra_persona', 'comida.repetir', 'comida.tramos_envio', 'comida.estaciones', 'comida.ticket', 'comida.tope_franja',
              'comida.cierre', 'comida.informes', 'comida.clientes', 'pagos.apple_pay', 'pagos.google_pay', 'pagos.cash_app')) as flags,
            coalesce(k.plan = 'pro', false) as pro, coalesce(d.pickup, false) as recoge, coalesce(d.delivery, false) as lleva, coalesce(d.pay_card, false) as tarjeta, coalesce(d.ask_tip, false) as propina,
            json_build_object('zona', coalesce(d.zone_mi, 0)::float, 'fee', coalesce(d.fee_cents, 0), 'minimo', coalesce(d.min_order_cents, 0), 'tramos', d.tramos) as envio,
            (select json_build_object('pedidos', t.pedidos, 'platos', t.platos) from cocina_topes t where t.business_id = b.id and (t.pedidos is not null or t.platos is not null)) as tope,
            (select coalesce(json_agg(json_build_object('nombre', e.nombre, 'platos', (select count(*) from item_estacion x where x.estacion_id = e.id)) order by e.sort, e.id), '[]') from cocina_estaciones e where e.business_id = b.id and e.removed_at is null) as estaciones,
            coalesce(m.dia_empieza, 4)::int as "diaEmpieza"
       from businesses b left join business_stats_cache k on k.business_id = b.id left join delivery_settings d on d.business_id = b.id left join menu_settings m on m.business_id = b.id
      where b.id = $1 and b.category_id = 'NEG-FOOD' and (cardinality($2::text[]) = 0 or b.city_id = any($2::text[]))`, [negocio, s.ciudadesRol])).rows[0];
  if (!b) return null;
  const mes = (await qAcceso<{ pedidos: number; otra: number; pn: number; pc: number; car: { k: Cartera; n: number }[] }>({ equipo: s.id },
    `select (select count(*)::int from operations o where o.business_id = $1 and o.kind = 'order' and o.sent_at > now() - interval '30 days') as pedidos,
            (select count(*)::int from operation_recibe r join operations o on o.id = r.operation_id where o.business_id = $1 and o.kind = 'order' and o.sent_at > now() - interval '30 days') as otra,
            count(*) filter (where p.kind = 'tip')::int as pn, coalesce(sum(p.amount_cents - p.refunded_cents) filter (where p.kind = 'tip'), 0)::int as pc,
            (select coalesce(json_agg(json_build_object('k', z.k, 'n', z.n) order by z.n desc, z.k), '[]') from (select y.cartera as k, count(*)::int as n from payments y where y.business_id = $1 and y.cartera is not null and y.created_at > now() - interval '30 days' and y.status not in ('failed', 'released') group by 1) z) as car
       from payments p where p.business_id = $1 and p.created_at > now() - interval '30 days' and p.status in ('captured', 'partially_refunded', 'refunded')`, [negocio])).rows[0]!;
  return { ...b, mes: { pedidos: mes.pedidos, otraPersona: mes.otra, propinas: { n: mes.pn, cents: mes.pc }, carteras: mes.car } };
}

/* Lo de un pedido, para Transacciones. null = no es un pedido, no está en sus ciudades o su rol no ve dinero. */
export type PedidoComida = { cartera: { k: Cartera; n: string } | null; otraPersona: boolean; propinaPedido: number; despues: { pago: string; cents: number; devuelto: number; estado: string; at: string | null; repartidor: boolean } | null };
export async function pedidoComida(s: Staff, numero: string): Promise<PedidoComida | null> {
  if (!s.puede("tx", "ver") || !/^\d{1,12}$/.test(numero)) return null;
  const f = (await qAcceso<Omit<PedidoComida, "cartera"> & { car: Cartera | null }>({ equipo: s.id },
    `select (select p.cartera from payments p where p.operation_id = o.id and p.kind = 'full' order by p.id desc limit 1) as car, exists (select 1 from operation_recibe r where r.operation_id = o.id) as "otraPersona", o.tip_cents as "propinaPedido",
            (select json_build_object('pago', p.id::text, 'cents', p.amount_cents, 'devuelto', p.refunded_cents, 'estado', p.status, 'at', to_char(coalesce(p.captured_at, p.held_at) at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'), 'repartidor', o.driver_id is not null)
               from payments p where p.operation_id = o.id and p.kind = 'tip' and p.status not in ('released', 'failed') order by p.id desc limit 1) as despues
       from operations o where o.number = $1 and o.kind = 'order' and (cardinality($2::text[]) = 0 or o.city_id = any($2::text[]))`, [numero, s.ciudadesRol])).rows[0];
  if (!f) return null;
  const { car, ...x } = f;
  return { ...x, cartera: car ? { k: car, n: CARTERAS[car].n } : null };
}

/* Quitarle al negocio un ajuste mal puesto: vuelve a lo de fábrica (un solo precio de envío; sin tope). Lo ya pedido no cambia y el negocio puede volver a ponerlo. */
const QUE = {
  tramos: { es: "Tu envío por distancia. Vuelve a tu precio único", en: "Your delivery by distance. Back to your single price" },
  tope: { es: "El tope de tu cocina cada 15 minutos", en: "Your kitchen’s limit every 15 minutes" },
} as const;
export async function quitarAjusteComida(s: Staff, x: { negocio: string; que: string; motivo: unknown }): Promise<{ ok: true } | No> {
  if (!s.puede("neg", "retirar")) return no("Tu rol no cambia lo de un negocio.", "Your role does not change a business’s settings.");
  const que = x.que === "tramos" || x.que === "tope" ? x.que : null, m = motivoDinero(x.motivo, { min: 3, max: 200 });
  if (!que) return no("Ese ajuste no existe.", "That setting does not exist.");
  if (!m.ok) return m;
  const r = await txAcceso({ equipo: s.id }, async (c): Promise<{ ok: true } | No> => {
    const b = (await c.query<{ city: string; tramos: Tramo[] | null; pedidos: number | null; platos: number | null }>(`select b.city_id as city, d.tramos, t.pedidos::int, t.platos::int from businesses b left join delivery_settings d on d.business_id = b.id left join cocina_topes t on t.business_id = b.id
        where b.id = $1 and b.category_id = 'NEG-FOOD' and (cardinality($2::text[]) = 0 or b.city_id = any($2::text[])) for update of b`, [x.negocio, s.ciudadesRol])).rows[0];
    if (!b) return no("Ese negocio no existe o no es de tus ciudades.", "That business does not exist or is not in your cities.");
    if (await esSuNegocio(c, s.id, x.negocio)) return no("Es un negocio tuyo: lo hace otra persona del equipo.", "It’s a business of yours: another team member does it.");
    if (que === "tramos" ? !b.tramos?.length : !b.pedidos && !b.platos) return no("Ese negocio no lo tiene puesto.", "That business does not have it set.");
    await c.query(que === "tramos" ? `update delivery_settings set tramos = null, updated_at = now() where business_id = $1` : `update cocina_topes set pedidos = null, platos = null, updated_at = now() where business_id = $1`, [x.negocio]);
    await auditar(c, { actor: s.id, action: "comida.quitar_ajuste", targetKind: "business", targetId: x.negocio, city: b.city, before: que === "tramos" ? { envio: tramosTexto(b.tramos) } : { "pedidos cada 15 min": b.pedidos, "platos cada 15 min": b.platos }, after: { quitado: que }, reason: m.m });
    return { ok: true };
  });
  if (!r.ok) return r;
  await (await import("./avisos")).avisarNegocio(x.negocio, "biz_ajuste_equipo", { ajuste: QUE[que].es, ajuste_en: QUE[que].en, motivo: m.m }, { href: `/panel/${x.negocio}/negocio` });
  return { ok: true };
}

/* Devolver la propina que alguien dejó después (entera: es un regalo aparte del pedido). El pedido no se toca. */
export async function devolverPropinaEquipo(s: Staff, x: { numero: string; motivo: unknown; clave: string }): Promise<{ ok: true; cents: number } | No> {
  if (!s.puede("tx", "aprobar")) return no("Tu rol no devuelve dinero.", "Your role does not refund money.");
  const m = motivoDinero(x.motivo, { max: 200 });
  if (!m.ok) return m;
  if (!/^\d{1,12}$/.test(String(x.numero)) || !/^[0-9a-f-]{36}$/.test(String(x.clave))) return no("Ese pedido no existe.", "That order does not exist.");
  const p = (await qAcceso<{ id: string; n: number; dev: number; city: string; op: string; negocio: string; quien: string | null; disputa: boolean }>({ equipo: s.id },
    `select p.id::text, p.amount_cents as n, p.refunded_cents as dev, o.city_id as city, o.id::text as op, o.business_id as negocio, o.user_id::text as quien, cobro_en_disputa(p.id) as disputa
       from operations o join payments p on p.operation_id = o.id and p.kind = 'tip' and p.status in ('captured', 'partially_refunded') where o.number = $1 and o.kind = 'order' and (cardinality($2::text[]) = 0 or o.city_id = any($2::text[]))`, [String(x.numero), s.ciudadesRol])).rows[0];
  if (!p) return no("Ese pedido no tiene una propina de después por devolver.", "That order has no later tip to refund.");
  if (await esSuPersona((await import("./db")).db(), s.id, p.quien)) return no("Ese dinero es para tu cuenta: la devolución la hace otra persona del equipo.", "That money goes to your account: another team member makes the refund.");
  if (await esSuNegocio((await import("./db")).db(), s.id, p.negocio)) return no("Ese dinero es de un negocio tuyo: lo decide otra persona del equipo.", "That money belongs to a business of yours: another team member decides.");
  if (p.disputa) return no("El banco tiene una disputa de este cobro: no se devuelve desde aquí.", "The bank has a dispute on this charge: it is not refunded from here.");
  const cents = p.n - p.dev;
  const r = await devolverPago({ paymentId: p.id, centavos: cents, por: "admin", actorId: s.id, motivo: m.m, idem: `adm-${x.clave}`, visto: { devuelto: p.dev } },
    (c, y) => auditar(c, { actor: s.id, action: "transacciones.devolver_propina", targetKind: "operation", targetId: p.op, city: p.city, after: { pedido: `#${x.numero}`, propina: usd(y.centavos), pago: y.pago }, reason: m.m }));
  return r.ok ? { ok: true, cents } : { ok: false, msg: r.msg };
}
