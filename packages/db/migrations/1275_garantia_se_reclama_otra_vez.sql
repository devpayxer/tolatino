-- 1275 · 24 dic · HGR-4: la garantía viva se reclama otra vez sobre la misma solicitud (una por operación). La visita sin cargo ya usada se libera SOLO al
-- reabrir una solicitud cerrada, y queda anotada en first_version->>'visita'. Todo lo demás de 0586 sigue igual.
-- compatible: solo cambia una función de disparador, y solo para permitir un caso nuevo.
-- Vuelta atrás: volver a crear help_requests_9n4 como en 0586.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

create or replace function help_requests_9n4() returns trigger language plpgsql as $$
begin
  if new.outside_refund = 'pending' and (tg_op = 'INSERT' or old.outside_refund is distinct from 'pending') then new.outside_pending_at := now(); end if;
  if tg_op = 'UPDATE' then
    if old.replacement_op_id is not null and new.replacement_op_id is distinct from old.replacement_op_id then raise exception 'help_requests: la reposición no se cambia'; end if;
    if old.warranty_op_id is not null and new.warranty_op_id is distinct from old.warranty_op_id
       and (new.warranty_op_id is null or not garantia_perdida(old.warranty_op_id))
       and not (new.warranty_op_id is null and old.status = 'resolved' and new.status = 'open' and new.widened_at is distinct from old.widened_at
                and coalesce(new.first_version->>'visita' = old.warranty_op_id::text, false))
    then raise exception 'help_requests: la garantía no se cambia'; end if;
  end if;
  return new;
end $$;
commit;
