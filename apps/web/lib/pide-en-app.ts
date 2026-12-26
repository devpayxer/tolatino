import "server-only";
import { db } from "./db";
import { sinEnvioMerc } from "./lugar-pedido";
import { mercRecibe } from "./merc-publico";
import { pasarela } from "./pagos/pasarela";
import { formasDePedido } from "./pedir";
import { PLATO_VIVO } from "./visible-publico";

/* A-2 · S8 (regla 13) · De una lista, qué negocios reciben pedidos en la app, ahora o a otra hora: la tarjeta solo dice «Ordenar» a esos. UNA consulta
   para toda la lista (nunca una por tarjeta) y las mismas reglas que deciden en la ficha: Comida, formasDePedido (lib/pedir.ts, la de calcEstado) con su
   Menú encendido, algún plato a la vista y el cupo del mes si es Free; Mercados, mercRecibe (lib/merc-publico.ts, la de la ficha). Una pausa o la hora no
   cuentan: vuelve a pedir solo. */
type Fila = { id: string; cat: string; pro: boolean; mods: string[]; off: Record<string, unknown>; fv: string[]; pickup: boolean | null; delivery: boolean | null;
  pay_cash_pickup: boolean; pay_cash_delivery: boolean; pay_card: boolean; who: string; cuenta: string | null; cupo: boolean; punto: boolean; platos: boolean };

export async function recibenPedidos(ids: string[]): Promise<Set<string>> {
  if (!ids.length) return new Set();
  const r = await db().query<Fila>(
    `select b.id, b.category_id as cat, coalesce(s.plan, 'free') = 'pro' as pro, b.modules_on as mods, coalesce(b.modules_off, '{}'::jsonb) as off, coalesce(b.filter_values, '{}') as fv,
            ds.pickup, ds.delivery and b.geo_publico is not null as delivery, coalesce(ds.pay_cash_pickup, true) as pay_cash_pickup, coalesce(ds.pay_cash_delivery, false) as pay_cash_delivery,
            coalesce(ds.pay_card, false) as pay_card, coalesce(ds.who, 'team') as who,
            case when coalesce(ds.pay_card, false) then (select a.cuenta from negocio_cuenta_cobro(b.id) a where a.cobra limit 1) end as cuenta,
            coalesce(s.plan, 'free') = 'pro' or cfg_int('free_ops_cap') > (select count(*) from operations o where o.business_id = b.id and o.kind <> 'table'
              and o.free_quota_month = to_char(now() at time zone ci.timezone, 'YYYY-MM') and (b.category_id <> 'NEG-MERC' or o.kind <> 'market_order' or o.confirmed_at is not null)) as cupo, b.geo is not null as punto,
            b.category_id = 'NEG-FOOD' and exists (select 1 from items i where i.business_id = b.id and ${PLATO_VIVO("i")}) as platos
       from businesses b join cities ci on ci.id = b.city_id left join business_stats_cache s on s.business_id = b.id left join delivery_settings ds on ds.business_id = b.id
      where b.id = any($1::text[]) and b.status = 'active'`, [ids]);
  return new Set(r.rows.filter((b) => {
    const env = b.delivery ?? b.fv.includes("envio");
    if (b.cat === "NEG-MERC") return !b.off.menu && mercRecibe({ cupo: b.cupo, pk: b.pickup ?? b.fv.includes("pickup"),
      env: env && !sinEnvioMerc({ delivery: env, tarjeta: b.pay_card && !!pasarela.cuentaUsable(b.cuenta), punto: b.punto }), mods: b.mods, off: b.off });
    if (b.cat !== "NEG-FOOD" || !b.mods.includes("menu") || !!b.off.menu || !b.cupo || !b.platos) return false;
    const f = formasDePedido({ pickup: b.pickup ?? true, delivery: b.delivery ?? false, pay_cash_pickup: b.pay_cash_pickup, pay_cash_delivery: b.pay_cash_delivery,
      pay_card: b.pay_card && !!pasarela.cuentaUsable(b.cuenta), who: b.who, mods: b.mods, off: b.off });
    return !f.ordOff;
  }).map((b) => b.id));
}
