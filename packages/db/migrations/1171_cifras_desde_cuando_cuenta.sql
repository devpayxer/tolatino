-- 24 dic · La vista de una operación en cifras (0808) dice también desde cuándo empezó a contar el plazo del negocio (answer_from): con ella el Super Admin mide lo que
-- tardó en contestar con el local abierto, igual que el panel, sin leer la operación entera. Solo añade una columna al final; quien ya lee la vista no cambia.
-- Vuelta atrás: ninguna hace falta (una columna de más en una vista).
begin;
set local lock_timeout = '5s';
-- La 0808 ya nace con la columna en una base nueva: aquí solo entra en una que la tenía sin ella.
do $$ begin
 if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'operations_cifras' and column_name = 'answer_from') then
create or replace view operations_cifras as
  select o.id, o.kind, o.city_id, o.business_id, o.status, o.status_detail, o.mode, o.pay_mode, o.total_cents,
         o.sent_at, o.answered_at, o.confirmed_at, o.cancelled_by, o.cancel_reason,
         o.details->>'rubro' as rubro, o.details->>'k' as k, o.details->>'item_id' as item_id, o.details->>'svcId' as svc_id,
         o.details->>'est_cents' as est_cents, o.details->>'como' as como, o.details->>'cobroMitad' as cobro_mitad,
         case when coalesce(o.details->'seguro'->>'kind', '') <> 'none' then o.details->'seguro'->>'acepta' end as seguro_acepta,
         o.answer_from
    from operations o;
 end if;
end $$;
commit;
