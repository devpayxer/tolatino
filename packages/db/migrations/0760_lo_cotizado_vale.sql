-- 0760 · Seguridad · S-107 · Las citas de Auto y Hogar ya reservadas dicen lo mismo que las nuevas: lo que contestó el negocio, no el precio de lista (la cuenta es valeCita, en
--   apps/web/lib/oficios-texto.ts). Solo las que siguen vivas y todavía sin estimado; ninguna sube de precio sola y ningún cobro ni depósito cambia:
--   1) Con un solo precio contestado, menor o igual: ese es el total (y su línea). Mayor: el total de antes queda como «desde» y lo contestado como tope, y el negocio manda su estimado.
--   2) Con un rango: desde lo menor hasta lo mayor. Con los extras que eligió la persona en los dos lados.
--   3) «Desde» y «Se cotiza» en Auto, sin cotización: su precio queda abierto (details.desde), sin tocar el número.
--   4) Una que ya está «lista» solo puede bajar: queda en lo menor entre lo guardado y lo contestado, sin quedar abierta (ya no admite un estimado).
-- compatible: solo escribe datos que la app anterior ya lee (total_cents, details.desde); no crea ni cambia columnas. Vuelta atrás: la app anterior las muestra con «Desde» y su total;
--   el depósito y los cobros no se tocan. Repetible: la marca details.vale dice cuáles ya se miraron y solo recorre las de la lista.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

with viva as (
  select o.id, o.total_cents as total, o.status_detail as paso, o.details as d,
         case when jsonb_typeof(o.details->'pre') = 'object' and not (o.details->'pre' ? 'visita') and coalesce(o.details->>'k', '') not in ('diag', 'visita')
               and o.details#>>'{pre,lo}' ~ '^[1-9][0-9]{0,7}$' and o.details#>>'{pre,hi}' ~ '^[1-9][0-9]{0,7}$' then (o.details#>>'{pre,lo}')::int end as lo,
         case when o.details#>>'{pre,hi}' ~ '^[1-9][0-9]{0,7}$' then (o.details#>>'{pre,hi}')::int end as hi,
         coalesce((select sum((a->>'cents')::int) from jsonb_array_elements(case when jsonb_typeof(o.details->'adds') = 'array' then o.details->'adds' else '[]'::jsonb end) a where a->>'cents' ~ '^[0-9]{1,7}$'), 0)::int as x
    from operations o
   where o.kind = 'appointment' and o.status in ('pending', 'change_proposed', 'confirmed') and o.details->>'rubro' in ('auto', 'hogar')
     and not (o.details ? 'vale') and not (o.details ? 'desde') and not (o.details ? 'warr') and coalesce(o.details->>'gratis', '') <> 'true'
     and coalesce(o.status_detail, '') <> 'done' and not exists (select 1 from estimates e where e.operation_id = o.id)
     for update of o
), nuevo as (
  select id, d, x, total,
         case when lo is null then total
              when paso = 'ready' then least(total, lo + x)
              when hi > lo then lo + x
              else least(total, lo + x) end as t,
         case when paso = 'ready' then null
              when lo is null then case when d->>'rubro' = 'auto' and d->>'k' in ('desde', 'cotiza') then 0 end
              when hi > lo then hi + x
              when lo + x > total then lo + x end as h
    from viva
), lin as (
  update operation_lines l set unit_price_cents = n.t - n.x, line_total_cents = n.t - n.x, qty = 1
    from nuevo n where l.operation_id = n.id and l.item_id is not null and n.t is distinct from n.total and n.t > n.x
     and (select count(*) from operation_lines l2 where l2.operation_id = n.id and l2.item_id is not null) = 1
)
update operations o set subtotal_cents = n.t, total_cents = n.t,
       details = o.details || jsonb_build_object('vale', true) || case when n.h is null then '{}'::jsonb when n.h > n.t then jsonb_build_object('desde', true, 'hasta', n.h) else jsonb_build_object('desde', true) end
  from nuevo n where o.id = n.id;

commit;
