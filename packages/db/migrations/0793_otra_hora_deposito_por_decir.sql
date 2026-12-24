-- 0793 · 24 dic (dinero) · Aceptar la hora que propuso el negocio confirma la cita y cobra su depósito: también queda por decir qué pasó con ese cobro (0790, apps/web/lib/cita-deposito.ts).
--   La marca entra con el mismo cambio de estado, por cualquier puerta; la dice el barrido: si se cobró, una vez; si ya no se puede, una vez a la persona y una al negocio.
-- compatible: la app anterior no lee la marca. Repetible. Vuelta atrás: drop trigger cita_otra_hora_deposito on operations.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';
create or replace function cita_otra_hora_deposito() returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  new.details := coalesce(new.details, '{}'::jsonb) || '{"depPorDecir":"espera"}'::jsonb;
  return new;
end $$;
drop trigger if exists cita_otra_hora_deposito on operations;
create trigger cita_otra_hora_deposito before update of status on operations for each row
  when (new.kind = 'appointment' and old.status = 'change_proposed' and new.status = 'confirmed' and coalesce(new.deposit_cents, 0) > 0) execute function cita_otra_hora_deposito();
select tolatino_privilegios();
commit;
