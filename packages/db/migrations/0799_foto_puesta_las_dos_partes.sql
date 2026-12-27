-- 0799 · 25 dic · La función que no deja cambiar de dueño una foto ya puesta la definían dos migraciones, cada una con lo suyo: la 0693 suma la foto de «Ya la devolví» de una renta y la 0767, la de
--   «No pude entrar» de una cita. Aquí van las dos. El disparador no cambia (0692).
-- compatible: la app anterior solo pone fotos sin usar. Vuelta atrás: volver a crear la función de la 0767 (sin la foto de la renta). Repetible.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

create or replace function media_foto_puesta() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if old.owner_kind in ('line', 'estimate_line') or exists (select 1 from rentals r where r.damage_photo = old.id or r.said_photo = old.id) or foto_de_un_puesto(old.id)
    or exists (select 1 from operations o where o.details ? 'ausencia' and o.details #>> '{ausencia,foto}' = old.id::text) then
    raise exception 'foto: ya está puesta en otra cosa' using errcode = '23514', hint = 'foto_puesta';
  end if;
  return new;
end $$;
revoke execute on function media_foto_puesta() from public;

select tolatino_privilegios();
commit;
