-- 0451 · Seguridad · S-08 (9al-13, constancia RAMP del alcohol) · La foto de una constancia que ya no vale no se guarda sin plazo, y el tope de subidas por
-- persona y hora vive en la ventana compartida (rate_counters, 0133).
-- (1) driver_alcohol_certs.purged_at: cuándo salió su archivo del almacén. Una constancia retirada (withdrawn: el negocio, el equipo o la renovación),
--     rechazada o vencida (expired) guarda su archivo alcohol_ramp_retener() (30 días) desde que dejó de valer (ended_at; la rechazada, reviewed_at) y
--     después el barrido (lib/alcohol-ramp.ts › purgarRamp) lo borra del almacén y la fila queda con purged_at: su estado, fechas y quién la decidió se
--     quedan (nada se borra de la base). 30 días: lo justo para que el equipo conteste una duda sobre la decisión o el negocio suba la buena; la que está
--     en revisión o aprobada nunca se toca.
-- (2) driver_alcohol_certs_antes (la de 0443, igual salvo dos cosas): una fila no nace purgada, y la ÚNICA escritura nueva es poner purged_at una vez, en
--     una constancia que ya no vale y sin tocar nada más. El resto de la regla es la misma letra por letra.
-- (3) alcohol_ramp_por_purgar(n, vistos) y alcohol_ramp_purgada(id): solo el sistema (el barrido declarado); la segunda vuelve a mirar el plazo y el estado
--     con la fila tomada y deja su renglón de auditoría en la misma transacción (sin la llave del archivo). Índice parcial del barrido: solo las que
--     esperan su purga (pocas).
-- (3b) alcohol_ramp_vencer(n): solo el sistema. La aprobada cuya fecha pasó (expires_on antes de la fecha de su ciudad) pasa a «expired» (approved →
--     expired, la transición que 0443 ya admite; ended_at = ahora): desde ahí corre su plazo de 30 días. Ya no valía (repartidor_puede_alcohol mira la
--     fecha); el panel la sigue diciendo «vencida». Por el índice driver_alcohol_certs_vencen (0443), en tandas.
-- (4) topes_purgar (la de 0133, igual salvo el plazo): las ventanas de 'ramp_subir' (una hora: el tope de constancias por persona y hora) se guardan
--     70 minutos; las demás, como siempre (10 minutos; errores_descartados, 25 horas). Sin esto el barrido de cada minuto vaciaba la ventana de la hora.
-- compatible: una columna nueva con valor de fábrica nulo, funciones nuevas y dos funciones reemplazadas con la misma firma y el mismo contrato; la app
-- anterior no escribe purged_at ni llama a las nuevas, y lee y escribe igual. Volver atrás: nada se borra; la columna queda.
begin;
set local lock_timeout = '5s';

alter table driver_alcohol_certs add column if not exists purged_at timestamptz;

create or replace function alcohol_ramp_retener() returns interval language sql immutable as $$ select interval '30 days' $$;

create or replace function driver_alcohol_certs_antes() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not (acceso_es_dueno() or coalesce(current_setting('tl.alc_ramp', true), '') = '1') then
    raise exception 'alcohol: la constancia RAMP se escribe solo con sus funciones / only through its functions' using errcode = '42501';
  end if;
  if tg_op = 'DELETE' then raise exception 'alcohol: la constancia RAMP no se borra / is never deleted' using errcode = 'check_violation'; end if;
  if tg_op = 'INSERT' then
    new.created_at := now();
    if new.status <> 'review' or new.reviewed_by is not null or new.ended_at is not null or new.purged_at is not null then
      raise exception 'alcohol: la constancia RAMP entra en revisión / starts under review' using errcode = 'check_violation';
    end if;
    select b.city_id into new.city_id from businesses b where b.id = new.business_id;
    if not exists (select 1 from delivery_drivers d where d.id = new.driver_id and d.business_id = new.business_id and d.user_id = new.user_id and d.kind = 'fixed') then
      raise exception 'alcohol: la constancia es de un repartidor de ESE negocio / of a driver of that business' using errcode = 'check_violation';
    end if;
    return new;
  end if;
  -- Seguridad · S-08 · La purga del archivo: solo poner purged_at una vez, en una constancia que ya no vale, sin tocar nada más.
  if old.purged_at is null and new.purged_at is not null then
    if (to_jsonb(new) - 'purged_at') <> (to_jsonb(old) - 'purged_at') or old.status not in ('rejected', 'withdrawn', 'expired') then
      raise exception 'alcohol: solo se purga el archivo de una constancia que ya no vale / only a certificate no longer valid is purged' using errcode = 'check_violation';
    end if;
    new.purged_at := now();
    return new;
  end if;
  if (to_jsonb(new) - array['status', 'reject_code', 'reviewed_by', 'reviewed_at', 'ended_at', 'ended_by']) <> (to_jsonb(old) - array['status', 'reject_code', 'reviewed_by', 'reviewed_at', 'ended_at', 'ended_by'])
     or not ((old.status = 'review' and new.status in ('approved', 'rejected', 'withdrawn')) or (old.status = 'approved' and new.status in ('withdrawn', 'expired'))) then
    raise exception 'alcohol: la constancia RAMP solo cambia de estado (% → %) / only its status changes', old.status, new.status using errcode = 'check_violation';
  end if;
  -- Quién la retiró queda escrito (el negocio o el equipo); la que vence sola, sin persona.
  if new.status = 'withdrawn' and new.ended_by is null then
    raise exception 'alcohol: la constancia retirada dice quién la retiró / a withdrawn certificate records who' using errcode = 'check_violation';
  end if;
  if new.status in ('withdrawn', 'expired') then new.ended_at := now(); else new.ended_by := null; end if;
  return new;
end $$;

create index if not exists driver_alcohol_certs_por_purgar on driver_alcohol_certs ((coalesce(ended_at, reviewed_at, created_at)), id)
  where purged_at is null and status in ('rejected', 'withdrawn', 'expired');

-- Las que esperan su purga (la más vieja primero), sin las ya vistas en esta vuelta del barrido.
create or replace function alcohol_ramp_por_purgar(p_n integer, p_vistos bigint[]) returns table (id bigint, object_key text)
  language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform acceso_exigir_sistema('alcohol_ramp_por_purgar'); -- el barrido
  return query
    select r.id, r.object_key from driver_alcohol_certs r
     where r.purged_at is null and r.status in ('rejected', 'withdrawn', 'expired')
       and coalesce(r.ended_at, r.reviewed_at, r.created_at) < now() - alcohol_ramp_retener()
       and not (r.id = any(coalesce(p_vistos, '{}')))
     order by coalesce(r.ended_at, r.reviewed_at, r.created_at), r.id
     limit least(greatest(coalesce(p_n, 200), 1), 200);
end $$;

-- La aprobada que ya venció pasa a «expired» (la tanda, la que venció antes primero).
create or replace function alcohol_ramp_vencer(p_n integer) returns integer
  language plpgsql security definer set search_path = public, pg_temp as $$
declare n integer;
begin
  perform acceso_exigir_sistema('alcohol_ramp_vencer'); -- el barrido
  perform set_config('tl.alc_ramp', '1', true);
  with v as (select r.id from driver_alcohol_certs r
              where r.status = 'approved' and r.expires_on <= (now() at time zone 'UTC')::date + 1 and r.expires_on < fecha_en_ciudad(r.city_id, now())
              order by r.expires_on, r.id limit least(greatest(coalesce(p_n, 200), 1), 200) for update skip locked),
       x as (update driver_alcohol_certs r set status = 'expired' from v where r.id = v.id returning 1)
  select count(*) into n from x;
  perform set_config('tl.alc_ramp', '0', true);
  return n;
end $$;

-- El archivo ya salió del almacén: la fila queda purgada (con el plazo y el estado vueltos a mirar, con la fila tomada) y su renglón de auditoría.
create or replace function alcohol_ramp_purgada(p_cert bigint) returns boolean
  language plpgsql security definer set search_path = public, pg_temp as $$
declare r driver_alcohol_certs;
begin
  perform acceso_exigir_sistema('alcohol_ramp_purgada'); -- el barrido
  select * into r from driver_alcohol_certs where id = p_cert for update;
  if r.id is null or r.purged_at is not null or r.status not in ('rejected', 'withdrawn', 'expired')
     or coalesce(r.ended_at, r.reviewed_at, r.created_at) >= now() - alcohol_ramp_retener() then
    return false;
  end if;
  perform set_config('tl.alc_ramp', '1', true);
  update driver_alcohol_certs set purged_at = now() where id = r.id;
  perform set_config('tl.alc_ramp', '0', true);
  insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, before, after)
    values ('system', null, 'repartidor.ramp.purgar', 'user', r.user_id::text, r.city_id, null,
            jsonb_build_object('archivo', 'borrado del almacén', 'estado', r.status, 'ref', jsonb_build_object('constancia', r.id, 'negocio', r.business_id)));
  return true;
end $$;

create or replace function topes_purgar() returns integer language plpgsql as $$
declare n integer;
begin
  with x as (delete from rate_counters where scope not in ('corte', 'corte_fallas')
                and window_start < clock_timestamp() - case when scope = 'errores_descartados' then interval '25 hours'
                                                            when scope = 'ramp_subir' then interval '70 minutes' else interval '10 minutes' end returning 1)
  select count(*) into n from x;
  return n;
end $$;

-- El disparador no lo ejecuta nadie a mano; lo que llama el barrido, solo la app (y el dueño).
revoke execute on function driver_alcohol_certs_antes() from public;
revoke execute on function alcohol_ramp_vencer(integer), alcohol_ramp_por_purgar(integer, bigint[]), alcohol_ramp_purgada(bigint) from public;
grant execute on function alcohol_ramp_vencer(integer), alcohol_ramp_por_purgar(integer, bigint[]), alcohol_ramp_purgada(bigint) to tolatino_app;

select tolatino_privilegios();

commit;
