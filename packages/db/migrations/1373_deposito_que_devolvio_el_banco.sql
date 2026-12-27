-- 1373 · Seguridad · S-133 (24 dic) · Lo que el banco ya le devolvió a la persona de su depósito no se descuenta de una cita que no terminó.
--   · cita_banco(cita): del depósito cobrado, lo que el banco devolvió por una disputa perdida o aceptada (cobro_al_banco, 0617). Abierta, hasta ahora; terminada, lo que quedó anotado al
--     terminar (details.depBanco). De cada cobro, nunca más de lo que le queda sin devolver. Con la disputa abierta o ganada, 0. Lee payments y disputes como su dueño y devuelve solo ese número; quien la llama ya comprobó que la cita es suya.
--   · cita_deposito: igual que en la 0582, menos eso. La usan cita_total_final (el piso de lo que no es Auto ni Hogar), cita_en_persona, cita_por_pagar y la app (lib/estimados.ts).
--   · operations_dep_banco: al terminar una cita (también con «No llegó»), la base anota details.depBanco, la cierre la versión de la app que la cierre. Lo que el banco decida después no cambia lo que se pagó.
--   · Una cita ya terminada no se toca: no lleva depBanco y su cuenta sigue igual.
--
-- compatible: la app anterior no lee nada nuevo; mientras corre, en una cita abierta con la disputa perdida su pantalla puede enseñar todavía el depósito, y al cerrar vale la cuenta de la base.
--   No recalcula ninguna fila. Repetible.
-- Vuelta atrás: volver a crear cita_deposito como en la 0582 y quitar el disparador; cita_banco puede quedarse.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

create or replace function cita_banco(p_op bigint) returns integer language sql stable security definer set search_path = public, pg_temp as $$
  select (case when o.status in ('pending', 'change_proposed', 'confirmed') then coalesce((select sum(least(cobro_al_banco(p.id), greatest(0, p.amount_cents - p.refunded_cents))) from payments p
                  where p.operation_id = o.id and p.kind = 'deposit' and p.status in ('captured', 'partially_refunded', 'refunded')), 0)
               when o.status = 'done' then coalesce((o.details->>'depBanco')::int, 0) else 0 end)::integer
    from operations o where o.id = p_op and o.kind = 'appointment'
$$;

create or replace function cita_deposito(p_op bigint) returns integer language sql stable security definer set search_path = public, pg_temp as $$
  select greatest(0, coalesce(sum(p.amount_cents - case when o.done_at is null then p.refunded_cents
             else coalesce((o.details->>'depDev')::int, (select sum(r.amount_cents) from refunds r where r.payment_id = p.id and r.status = 'done' and r.done_at < o.done_at), 0) end), 0)
             - coalesce(cita_banco(p_op), 0))::integer
    from operations o join payments p on p.operation_id = o.id and p.kind = 'deposit' and p.status in ('captured', 'partially_refunded', 'refunded')
   where o.id = p_op and o.kind = 'appointment'
$$;

create or replace function operations_dep_banco() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare v integer;
begin
  v := cita_banco(new.id); -- la fila guardada sigue abierta: es lo devuelto hasta ahora
  if v > 0 then new.details := coalesce(new.details, '{}'::jsonb) || jsonb_build_object('depBanco', v); end if;
  return new;
end $$;
create or replace trigger operations_dep_banco before update of status on operations for each row
  when (new.kind = 'appointment' and new.status = 'done' and old.status is distinct from 'done')
  execute function operations_dep_banco();

revoke execute on function cita_banco(bigint), cita_deposito(bigint), operations_dep_banco() from public;
grant execute on function cita_banco(bigint), cita_deposito(bigint) to tolatino_app;
select tolatino_privilegios();
commit;
