-- 0767 · 24 dic · La foto de «No pude entrar» (operations.details.ausencia.foto, lib/no-pude-entrar.ts) tampoco cambia de dueño: sostiene un depósito en revisión y el cliente la ve en su cita.
--   La función es la de la 0692 con esa condición de más; llega a la cita por operations_ausencia_foto_idx (0766). El disparador no cambia.
-- compatible: la app anterior solo pone fotos sin usar. Vuelta atrás: volver a crear la función de la 0692. Repetible.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

create or replace function media_foto_puesta() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if old.owner_kind in ('line', 'estimate_line') or exists (select 1 from rentals r where r.damage_photo = old.id) or foto_de_un_puesto(old.id)
    or exists (select 1 from operations o where o.details ? 'ausencia' and o.details #>> '{ausencia,foto}' = old.id::text) then
    raise exception 'foto: ya está puesta en otra cosa' using errcode = '23514', hint = 'foto_puesta';
  end if;
  return new;
end $$;
revoke execute on function media_foto_puesta() from public;

select tolatino_privilegios();
commit;
