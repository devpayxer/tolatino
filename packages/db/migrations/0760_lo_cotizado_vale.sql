-- 0760 · Seguridad · S-107 · Las citas de Auto y Hogar ya reservadas dicen lo mismo que las nuevas: lo que contestó el negocio (la cuenta es valeCita, en
--   apps/web/lib/oficios-texto.ts). Solo las que siguen vivas y todavía sin estimado; ninguna sube de precio sola y ningún cobro ni depósito cambia:
--   1) Con un solo precio contestado, menor o igual: ese es el total (y su línea). Mayor: el total de antes queda como «desde» y lo contestado como tope, y el negocio manda su estimado.
--   2) Con un rango: desde lo menor hasta lo mayor. Con los extras y las opciones que eligió la persona en los dos lados; una opción que va por unidad deja el precio abierto.
--   3) «Desde» y «Se cotiza» en Auto, sin cotización: su precio queda abierto (details.desde), sin tocar el número.
--   4) Una en la que ya se trabaja, o que está «lista», solo puede bajar: queda en lo menor entre lo guardado y lo contestado, sin quedar abierta (ya no admite un estimado).
--   5) La visita de un presupuesto de Hogar («pres») cuesta la visita, no el trabajo: su total no se toca, y details.pre.visita lo dice como en las nuevas (el estimado se suma aparte).
--   6) details.k dice cómo se cobra esa cita (kDeCita): un precio contestado es un precio cerrado; uno abierto lleva estimado, aunque el servicio haya cambiado de forma después.
-- compatible: solo escribe datos que la app anterior ya lee (total_cents, details.desde, details.k); no crea ni cambia columnas. Vuelta atrás: la app anterior las muestra con «Desde» y su
--   total; el depósito y los cobros no se tocan. Repetible: la marca details.vale dice cuáles ya se miraron y solo recorre las de la lista.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

with viva as (
  select o.id, o.total_cents as total, coalesce(o.status_detail, '') in ('work', 'xtra', 'ready') as tarde, o.details as d, o.details->>'rubro' as rubro, coalesce(o.details->>'k', '') as k,
         jsonb_typeof(o.details->'pre') = 'object' and not (o.details->'pre' ? 'visita') as con_pre,
         case when o.details#>>'{pre,lo}' ~ '^[1-9][0-9]{0,7}$' and o.details#>>'{pre,hi}' ~ '^[1-9][0-9]{0,7}$' then (o.details#>>'{pre,lo}')::int end as lo0,
         case when o.details#>>'{pre,hi}' ~ '^[1-9][0-9]{0,7}$' then (o.details#>>'{pre,hi}')::int end as hi,
         coalesce((select sum((a->>'cents')::int) from jsonb_array_elements(case when jsonb_typeof(o.details->'adds') = 'array' then o.details->'adds' else '[]'::jsonb end) a where a->>'cents' ~ '^[0-9]{1,7}$'), 0)::int as x,
         coalesce((select sum((a->>'p')::int) from jsonb_array_elements(case when jsonb_typeof(o.details->'opts') = 'array' then o.details->'opts' else '[]'::jsonb end) a where a->>'p' ~ '^-?[0-9]{1,7}$'), 0)::int as op
    from operations o
   where o.kind = 'appointment' and o.status in ('pending', 'change_proposed', 'confirmed') and o.details->>'rubro' in ('auto', 'hogar')
     and not (o.details ? 'vale') and not (o.details ? 'desde') and not (o.details ? 'warr') and coalesce(o.details->>'gratis', '') <> 'true'
     and coalesce(o.status_detail, '') <> 'done' and not exists (select 1 from estimates e where e.operation_id = o.id)
     for update of o
), mira as (
  select v.*, v.con_pre and v.rubro = 'hogar' and v.k = 'pres' as visita,
         case when v.con_pre and v.k not in ('diag', 'visita') and not (v.rubro = 'hogar' and v.k = 'pres') then v.lo0 end as lo,
         v.op <> 0 and (v.d ? 'u' or v.lo0 + v.op <= 0) as falta
    from viva v
), suma as (
  select m.*, m.lo + m.x + case when m.falta then 0 else m.op end as c, m.hi + m.x + case when m.falta then 0 else m.op end as c2 from mira m
), nuevo as (
  select id, d, x, total, visita, rubro, k, lo,
         case when lo is null then total
              when hi > lo and not tarde then c
              else least(total, c) end as t,
         case when tarde then null
              when lo is null then case when rubro = 'auto' and k in ('desde', 'cotiza') then 0 end
              when falta then 0
              when hi > lo then c2
              when c > total then c end as h
    from suma
), lin as (
  update operation_lines l set unit_price_cents = n.t - n.x, line_total_cents = n.t - n.x, qty = 1
    from nuevo n where l.operation_id = n.id and l.item_id is not null and n.t is distinct from n.total and n.t > n.x
     and (select count(*) from operation_lines l2 where l2.operation_id = n.id and l2.item_id is not null) = 1
)
update operations o set subtotal_cents = n.t, total_cents = n.t,
       details = (case when n.visita then jsonb_set(o.details, '{pre,visita}', to_jsonb(greatest(0, n.total - n.x))) else o.details end) || jsonb_build_object('vale', true)
              || case when n.h is null then '{}'::jsonb when n.h > n.t then jsonb_build_object('desde', true, 'hasta', n.h) else jsonb_build_object('desde', true) end
              || case when n.lo is null then '{}'::jsonb when n.h is null then jsonb_build_object('k', 'fijo')
                      when n.rubro = 'auto' and n.k not in ('desde', 'cotiza') then jsonb_build_object('k', 'cotiza') when n.rubro = 'hogar' and n.k not in ('hora', 'area') then jsonb_build_object('k', 'area') else '{}'::jsonb end
  from nuevo n where o.id = n.id;

commit;
