-- 1323 · 24 dic · Analítica no cuenta como contrato una cita «de una vez» de Profesionales (1183), y lee las operaciones solo por operations_cifras (0808, 1300), que no sacaba esa marca.
--   Sale una columna más, «camino»: es una de dos palabras de una lista ('una_vez', o nada); no dice quién ni qué trámite.
-- compatible: una columna más al final de la vista. Vuelta atrás: puede quedarse.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

create or replace view operations_cifras as
  select o.id, o.kind, o.city_id, o.business_id, o.status, o.status_detail, o.mode, o.pay_mode, o.total_cents,
         o.sent_at, o.answer_from, o.answered_at, o.confirmed_at, o.cancelled_by, o.cancel_reason,
         o.details->>'rubro' as rubro, o.details->>'k' as k, o.details->>'item_id' as item_id, o.details->>'svcId' as svc_id,
         o.details->>'est_cents' as est_cents, o.details->>'como' as como, o.details->>'cobroMitad' as cobro_mitad,
         case when coalesce(o.details->'seguro'->>'kind', '') <> 'none' then o.details->'seguro'->>'acepta' end as seguro_acepta,
         (o.details ? 'mayoreo') as mayoreo,
         o.details->>'camino' as camino
    from operations o;

revoke insert, update, delete on operations_cifras from tolatino_app;
grant select on operations_cifras to tolatino_lectura;

commit;
