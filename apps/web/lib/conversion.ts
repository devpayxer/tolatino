import "server-only";
import { cfgSql } from "./config";
import { db } from "./db";

/* 23 dic · La conversión de una ficha, en un solo sitio: de las personas que vieron la página del negocio en `dias`, cuántas pidieron DESPUÉS de verla (pedido, cita,
   reserva…). Cuenta personas, no vistas ni pedidos: antes eran todos los pedidos entre todas las vistas (6 citas y 1 vista = 600 %). Así nunca pasa de 100 %.
   Quien la vio sin entrar y entró después en el mismo teléfono es una sola persona. No cuentan la gente del negocio, los cobros de un plan ni las cortesías.
   Con menos personas que el mínimo de Analítica (Configuración, ana_auto_min) no hay cifra: conv = null («Sin datos suficientes»). Prueba: admin-retirar-y-anular. */
export type Conversion = { vieron: number; pidieron: number; conv: number | null };
export async function conversionFicha(negocio: string, dias = 30): Promise<Conversion> {
  const r = (await db().query<{ vieron: number; pidieron: number; minimo: number }>(
    `with v as (select e.user_id, e.device, e.at from app_events e where e.name = 'ver_ficha' and e.ref = $1 and e.at > now() - make_interval(days => $2::int)
              and e.day >= (now() at time zone 'America/New_York')::date - $2::int),
          d as (select distinct on (device) device, user_id from v where device is not null and user_id is not null order by device, at desc),
          p as (select coalesce(v.user_id, d.user_id) as uid, case when coalesce(v.user_id, d.user_id) is null then v.device end as dev, min(v.at) as desde
                  from v left join d on d.device = v.device where coalesce(v.user_id, v.device) is not null group by 1, 2)
     select count(*)::int as vieron, ${cfgSql("ana_auto_min")} as minimo,
            count(*) filter (where exists (select 1 from operations o where o.business_id = $1 and o.user_id = p.uid and o.sent_at >= p.desde
                               and o.kind <> 'plan' and not (o.kind = 'tickets' and o.pay_mode = 'none')))::int as pidieron
       from p where not exists (select 1 from business_members m where m.business_id = $1 and m.user_id = p.uid and m.status = 'active')`, [negocio, dias])).rows[0]!;
  return { vieron: r.vieron, pidieron: r.pidieron, conv: r.vieron >= Math.max(1, r.minimo) ? Math.round((1000 * r.pidieron) / r.vieron) / 10 : null };
}
