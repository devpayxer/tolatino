-- 0692 · 23 dic (Seguridad · S-29) · Una foto que sostiene un cobro no cambia de dueño: la de una línea pesada o de un encargo ('line'), la de una línea de un
--   estimado ('estimate_line') y la del daño de una renta (rentals.damage_photo, que sigue siendo de quien la subió). Quitarla o borrarla del almacén sigue
--   igual: eso no cambia el dueño. Fusionar dos cuentas tampoco entra (de 'user' a 'user').
-- compatible: el código de antes solo pone fotos sin usar. Vuelta atrás: drop trigger media_foto_puesta on media; drop function media_foto_puesta(). Repetible.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

create or replace function media_foto_puesta() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if old.owner_kind in ('line', 'estimate_line') or exists (select 1 from rentals r where r.damage_photo = old.id) then
    raise exception 'foto: ya está puesta en otra cosa' using errcode = '23514', hint = 'foto_puesta';
  end if;
  return new;
end $$;
revoke execute on function media_foto_puesta() from public;
drop trigger if exists media_foto_puesta on media;
create trigger media_foto_puesta before update of owner_kind, owner_id on media for each row
  when (new.owner_kind is distinct from old.owner_kind or (old.owner_kind <> 'user' and new.owner_id is distinct from old.owner_id)) execute function media_foto_puesta();

select tolatino_privilegios();
commit;
