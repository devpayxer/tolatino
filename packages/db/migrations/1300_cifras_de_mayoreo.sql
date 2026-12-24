-- 1300 · operations_cifras: una cifra más, si la operación es de mayoreo (sí o no). Analítica › Mercados y Tiendas la descuenta: un lote de mayoreo
-- no es una compra de mostrador. La clave de «details» no sale; solo si está. Va al final porque «create or replace view» solo agrega al final.
-- La lista cerrada la cuida el guardián cifrasDeOperaciones. Idempotente. compatible: solo agrega; la app anterior no la nombra.
-- Vuelta atrás: ninguna hace falta (una columna que nadie lee).
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

create or replace view operations_cifras as
  select o.id, o.kind, o.city_id, o.business_id, o.status, o.status_detail, o.mode, o.pay_mode, o.total_cents,
         o.sent_at, o.answer_from, o.answered_at, o.confirmed_at, o.cancelled_by, o.cancel_reason,
         o.details->>'rubro' as rubro, o.details->>'k' as k, o.details->>'item_id' as item_id, o.details->>'svcId' as svc_id,
         o.details->>'est_cents' as est_cents, o.details->>'como' as como, o.details->>'cobroMitad' as cobro_mitad,
         case when coalesce(o.details->'seguro'->>'kind', '') <> 'none' then o.details->'seguro'->>'acepta' end as seguro_acepta,
         (o.details ? 'mayoreo') as mayoreo
    from operations o;

commit;
