-- 0714 · 24 dic (S-113) · Al unir dos cuentas de la misma persona. Qué pasa, qué se queda y qué lo impide: apps/web/lib/datos/al-unir.ts. Aquí, la base:
--   · cuenta_unida_no_recibe: una cuenta ya unida a otra no recibe un lugar, una sanción, un negocio ni un código nuevos. Lee la fila de la persona con candado: si la
--     unión está en curso, espera a que termine y ve cómo quedó. Lo que ya tenía se puede seguir cerrando (quitar, levantar, retirar).
--   · city_beta_invites: la invitación a la beta de una ciudad pasa a la cuenta que queda, solo dentro de esa unión (fusion_en_curso). Una quitada sigue quitada.
-- compatible: la app anterior solo escribe estas filas para cuentas que siguen abiertas. Vuelta atrás: quitar los disparadores, la función de 0139 y «no» en el mapa.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

-- tg_argv[0]: la columna de la persona. En un cambio solo se mira si cambia la persona o si la fila vuelve a estar viva.
create or replace function cuenta_unida_no_recibe() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare n jsonb := to_jsonb(new); v uuid := (n->>tg_argv[0])::uuid; a jsonb;
begin
  if v is null then return new; end if;
  if tg_op = 'UPDATE' then
    a := to_jsonb(old);
    if a->>tg_argv[0] is not distinct from n->>tg_argv[0]
       and not (coalesce(n->>'status', '') in ('active', 'invited') and n->>'status' is distinct from a->>'status') then return new; end if;
  end if;
  if (select u.status from users u where u.id = v for key share) = 'merged' then
    raise exception 'cuenta_unida: esa cuenta se unió con otra; se hace en la que quedó (%)', tg_table_name using errcode = '23514', hint = 'cuenta_unida';
  end if;
  return new;
end $$;
revoke execute on function cuenta_unida_no_recibe() from public;

do $$
declare x text[];
begin
  foreach x slice 1 in array array[
    ['driver_sanctions', 'user_id', ''], ['driver_profiles', 'user_id', ''], ['driver_documents', 'user_id', ''], ['driver_stripe_accounts', 'user_id', ''],
    ['delivery_drivers', 'user_id', ', status'], ['door_staff', 'user_id', ', status'], ['staff_members', 'user_id', ', status'], ['business_members', 'user_id', ', status'],
    ['beta_testers', 'user_id', ''], ['city_beta_invites', 'user_id', ''], ['promo_codes', 'promoter_user_id', ''], ['business_referrals', 'promoter_user_id', ''], ['businesses', 'owner_user_id', '']] loop
    execute format('drop trigger if exists %I on %I', x[1] || '_cuenta_unida', x[1]);
    execute format('create trigger %I before insert or update of %I%s on %I for each row execute function cuenta_unida_no_recibe(%L)', x[1] || '_cuenta_unida', x[2], x[3], x[1], x[2]);
  end loop;
end $$;

create or replace function city_beta_invites_reglas() returns trigger language plpgsql as $$
begin
  if tg_op = 'DELETE' then
    if coalesce(current_setting('tl.purga', true), '') = 'si' then return old; end if;
    raise exception 'una invitación no se borra: se quita (revoked_at)';
  end if;
  if new.city_id <> old.city_id or new.invited_by <> old.invited_by or new.created_at <> old.created_at or new.reason <> old.reason then
    raise exception 'de una invitación solo cambia que se quitó';
  end if;
  if new.user_id is distinct from old.user_id and not fusion_en_curso(old.user_id, new.user_id) then
    raise exception 'de una invitación no cambia la persona';
  end if;
  if old.revoked_at is not null and not fusion_en_curso(old.user_id, new.user_id) then
    raise exception 'una invitación quitada no vuelve: se invita otra vez';
  end if;
  if old.revoked_at is not null and (new.revoked_at is distinct from old.revoked_at or new.revoked_by is distinct from old.revoked_by) then
    raise exception 'una invitación quitada no vuelve: se invita otra vez';
  end if;
  return new;
end $$;

select tolatino_privilegios();
commit;
