-- 1026 · 23 dic · Iglesias, Ig-6: las puertas del turno. El negocio NO lee aid_turns: pide por aid_turnos_hoy, aid_turno_llego, aid_turno_apuntar y aid_dia_poner, que comprueban a la
-- persona que firma la transacción (usuario:<uuid>, 0469), que sea miembro activo con su permiso, y contestan solo lo de HOY en la hora de la ciudad, sin decir de quién es.
--   · Al equipo de To'Latino lo rechazan todas: ni declarado como equipo ni con su propia cuenta.
--   · Una persona aparta con aid_turno_apartar: el cupo se cuenta con candado y un choque del índice se contesta «otro», sin que su detalle llegue a ningún registro.
--   · aid_turnos_barrer (barrido de cada minuto): cuenta el día que pasó, suelta lo que ya no se puede cumplir y borra lo de hace 7 días.
--   · Pedir borrar la cuenta (users.delete_at o su estado) borra turnos, ventaja y avisos en la misma sentencia, la pida quien la pida: users_turnos_fuera.
-- compatible: solo funciones nuevas y un disparador que no toca nada si la persona no tiene turnos; la app anterior no las llama. Vuelta atrás: drop trigger users_turnos_fuera on users.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

-- ── Quién pide ──
create or replace function aid_exigir_miembro(p_negocio text, p_miembro uuid, p_lista boolean) returns text language plpgsql stable security definer set search_path = public, pg_temp as $$
declare ciudad text;
begin
  if p_miembro is null or not (acceso_es_dueno() or coalesce(acceso_texto() = 'usuario:' || p_miembro::text, false)) then
    raise exception 'turnos: lo pide el propio miembro, declarado en esta transacción' using errcode = '42501';
  end if;
  if exists (select 1 from staff_members s where s.user_id = p_miembro and s.status = 'active') then raise exception 'turnos: el equipo de To''Latino no entra aquí' using errcode = '42501'; end if;
  -- Quién es del equipo hoy sale de equipo_hoy (1240; plpgsql la busca al correr, no al crearse).
  select b.city_id into ciudad from equipo_hoy e join businesses b on b.id = e.business_id
   where e.business_id = p_negocio and e.user_id = p_miembro and b.status = 'active' and b.category_id = 'NEG-FE'
     and case when p_lista then (select m.aid_list from business_members m where m.id = e.member_id) else equipo_hoy_puede(p_negocio, p_miembro, array['cat']) end limit 1;
  if ciudad is null or not flag_en_ciudad('iglesias.turnos', ciudad) then raise exception 'turnos: sin permiso' using errcode = '42501'; end if;
  return ciudad;
end $$;
create or replace function aid_exigir_persona(p_usuario uuid) returns void language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if p_usuario is null or not (acceso_es_dueno() or coalesce(acceso_texto() = 'usuario:' || p_usuario::text, false)) then
    raise exception 'turnos: lo pide la propia persona, declarada en esta transacción' using errcode = '42501';
  end if;
end $$;

-- ── El día y sus horas (sin personas) ──
create or replace function aid_inicio(p_ciudad text, p_fecha date, p_min integer) returns timestamptz language sql stable as $$
  select (p_fecha + make_interval(mins => p_min)) at time zone coalesce((select c.timezone from cities c where c.id = p_ciudad), 'America/New_York')
$$;
-- Ese día el lugar no da ayuda: no está activo, cerró unos días, está fuera de temporada, tiene un día especial cerrado (lo mismo que lib/dias-especiales.ts) o ya no ofrece despensa.
create or replace function aid_dia_sin_ayuda(p_negocio text, p_fecha date) returns boolean language sql stable as $$
  select not exists (
    select 1 from businesses b left join fe_settings s on s.business_id = b.id
     where b.id = p_negocio and b.status = 'active' and b.category_id = 'NEG-FE'
       and (b.temp_closed_until is null or b.temp_closed_until <= now() or p_fecha > fecha_en_ciudad(b.city_id, b.temp_closed_until))
       and not exists (select 1 from special_hours v where v.business_id = b.id and v.status = 'active' and v.kind <> 'season' and v.closed and p_fecha between v.date_from and v.date_to)
       and (not exists (select 1 from special_hours v where v.business_id = b.id and v.status = 'active' and v.kind = 'season')
         or exists (select 1 from special_hours v where v.business_id = b.id and v.status = 'active' and v.kind = 'season' and p_fecha between v.date_from and v.date_to))
       and ('despensa' = any (coalesce(s.help, '{}')) or s.kind_override = 'ayuda' or 'despensa' = any (b.filter_values)
         or exists (select 1 from subcategories sc where sc.id = any (b.subcategory_ids) and sc.business_type = 'ayuda')))
$$;
-- Las horas de turno de una fecha, cuántos caben en cada una y a qué minuto termina.
create or replace function aid_horas(p_negocio text, p_fecha date) returns table (hora integer, caben integer, hasta integer) language sql stable as $$
  select g, max(s.per_hour * s.slot_min / 60)::integer, max(g + s.slot_min)::integer
    from aid_slots s join aid_times t on t.id = s.aid_time_id and t.removed_at is null and t.what = 'despensa' cross join lateral generate_series(t.start_min::integer, (t.end_min - s.slot_min)::integer, s.slot_min::integer) g
   where s.business_id = p_negocio and s.active and t.dow = extract(dow from p_fecha) and not aid_dia_sin_ayuda(p_negocio, p_fecha)
     and not exists (select 1 from aid_day_state d where d.business_id = p_negocio and d.on_date = p_fecha and d.state <> 'abierto' and g >= d.from_min)
     and not exists (select 1 from fe_settings f where f.business_id = p_negocio and f.out_today_on = p_fecha)
   group by g
$$;
-- Cuántos ocupan una hora: quien llegó, quien tiene su turno vivo, hasta 20 minutos después de empezar (regla 3: por la hora, sin esperar al barrido), y a quien apuntaron en la puerta con
-- la hora ya empezada: está ahí, y ocupa hasta que termina.
create or replace function aid_tomados(p_negocio text, p_ciudad text, p_fecha date, p_hora integer) returns integer language sql stable security definer set search_path = public, pg_temp as $$
  select count(*)::integer from aid_turns t where t.business_id = p_negocio and t.on_date = p_fecha and t.at_min = p_hora
     and (t.status = 'llego' or (t.status = 'vivo' and now() < aid_inicio(p_ciudad, p_fecha, p_hora) + interval '20 minutes')
       or (t.status in ('vivo', 'vencido') and t.created_at >= aid_inicio(p_ciudad, p_fecha, p_hora)))
$$;
-- «Quedan N»: solo el número. De hoy a 7 días; las horas que no han empezado o, para quien apunta en la puerta, también la que está en curso.
create or replace function aid_cupos(p_negocio text, p_fecha date, p_en_curso boolean default false) returns table (hora integer, quedan integer) language sql stable security definer set search_path = public, pg_temp as $$
  select h.hora, greatest(0, h.caben - aid_tomados(b.id, b.city_id, p_fecha, h.hora))
    from businesses b cross join lateral aid_horas(b.id, p_fecha) h
   where b.id = p_negocio and flag_en_ciudad('iglesias.turnos', b.city_id) and p_fecha between hoy_en_ciudad(b.city_id) and hoy_en_ciudad(b.city_id) + 7
     and (now() < aid_inicio(b.city_id, p_fecha, h.hora) or (p_en_curso and now() < aid_inicio(b.city_id, p_fecha, h.hasta)))
   order by h.hora
$$;

-- ── La persona ──
create or replace function aid_turno_apartar(p_usuario uuid, p_negocio text, p_fecha date, p_hora integer, p_apodo text, p_personas integer) returns text language plpgsql security definer set search_path = public, pg_temp as $$
declare ciudad text; apodo text := btrim(regexp_replace(coalesce(p_apodo, ''), '\s+', ' ', 'g')); n integer; u record;
begin
  perform acceso_exigir_persona(p_usuario, 'aid_turno_apartar');
  perform aid_exigir_persona(p_usuario);
  select b.city_id into ciudad from businesses b where b.id = p_negocio and b.status = 'active';
  if ciudad is null or not flag_en_ciudad('iglesias.turnos', ciudad) then return 'apagado'; end if;
  if char_length(apodo) not between 2 and 20 or apodo ~ '[0-9@/:]' then return 'apodo'; end if;
  if p_personas is null or p_personas not between 1 and 12 then return 'personas'; end if;
  if p_fecha is null or p_hora is null or p_fecha not between hoy_en_ciudad(ciudad) and hoy_en_ciudad(ciudad) + 7 then return 'fecha'; end if;
  -- Con la fila de la cuenta tomada: si a la vez pide borrarla, o espera a este turno (y lo borra) o este ya la ve borrándose.
  select x.phone is not null and x.phone_verified_at is not null as tel, cuenta_estado(x.status, x.status_until) = 'active' and x.delete_at is null as viva into u from users x where x.id = p_usuario for share;
  if u.viva is not true then return 'cuenta'; end if;
  if not u.tel then return 'telefono'; end if;
  perform pg_advisory_xact_lock(hashtextextended('aid:' || p_negocio || ':' || p_fecha::text, 0));
  if now() >= aid_inicio(ciudad, p_fecha, p_hora) or clock_timestamp() >= aid_inicio(ciudad, p_fecha, p_hora) then return 'empezo'; end if;
  select h.caben into n from aid_horas(p_negocio, p_fecha) h where h.hora = p_hora;
  if n is null then return 'cerrado'; end if;
  update aid_turns t set status = 'vencido', updated_at = now() where t.user_id = p_usuario and t.status = 'vivo' and now() >= aid_inicio(t.city_id, t.on_date, t.at_min) + interval '20 minutes';
  if exists (select 1 from aid_turns t where t.user_id = p_usuario and t.status = 'vivo') then return 'otro'; end if;
  -- El próximo día después de cerrar o de «se acabó»: 24 horas en que eligen primero quienes perdieron su turno.
  if exists (select 1 from aid_day_state d where d.business_id = p_negocio and d.priority_until > now() and d.on_date < p_fecha
              and not exists (select 1 from generate_series(d.on_date + 1, p_fecha - 1, interval '1 day') x where exists (select 1 from aid_horas(p_negocio, x::date))))
     and not exists (select 1 from aid_turn_again a where a.user_id = p_usuario and a.business_id = p_negocio and a.priority_until > now()) then return 'ventaja'; end if;
  if aid_tomados(p_negocio, ciudad, p_fecha, p_hora) >= n then return 'lleno'; end if;
  begin
    insert into aid_turns (business_id, city_id, on_date, at_min, user_id, nick, people, purge_at) values (p_negocio, ciudad, p_fecha, p_hora, p_usuario, apodo, p_personas, p_fecha + 7);
  exception when unique_violation then return 'otro'; end;
  return 'ok';
end $$;
create or replace function aid_turno_cancelar(p_usuario uuid, p_turno uuid) returns boolean language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform acceso_exigir_persona(p_usuario, 'aid_turno_cancelar');
  perform aid_exigir_persona(p_usuario);
  update aid_turns set status = 'cancelado', updated_at = now() where id = p_turno and user_id = p_usuario and status = 'vivo'
     and now() < aid_inicio(city_id, on_date, at_min) + interval '20 minutes';   -- uno que ya pasó se queda como está: cuenta en su día
  return found;
end $$;

-- ── El lugar: solo hoy, solo con el permiso de la lista ──
create or replace function aid_turnos_hoy(p_negocio text, p_miembro uuid, p_que text default 'lista') returns table (turno uuid, hora integer, apodo text, cuantos integer, estado text)
language plpgsql security definer set search_path = public, pg_temp as $$
declare ciudad text := aid_exigir_miembro(p_negocio, p_miembro, true);
begin
  perform acceso_exigir_persona(p_miembro, 'aid_turnos_hoy');
  insert into aid_turn_opens (business_id, city_id, user_id, what) values (p_negocio, ciudad, p_miembro, case when p_que = 'imprimir' then 'imprimir' else 'lista' end);
  -- Quien no ha llegado sale igual que siempre, aunque pasaran los 20 minutos: sin marca (regla 3).
  return query select t.id, t.at_min::integer, t.nick, t.people::integer, case when t.status = 'llego' then 'llego' else 'apartado' end
    from aid_turns t where t.business_id = p_negocio and t.on_date = hoy_en_ciudad(ciudad) and t.status in ('vivo', 'vencido', 'llego') order by t.at_min, t.created_at, t.id;
end $$;
create or replace function aid_turno_llego(p_negocio text, p_miembro uuid, p_turno uuid) returns text language plpgsql security definer set search_path = public, pg_temp as $$
declare ciudad text := aid_exigir_miembro(p_negocio, p_miembro, true); hoy date := hoy_en_ciudad(ciudad); quien uuid; vuelve date;
begin
  perform acceso_exigir_persona(p_miembro, 'aid_turno_llego');
  update aid_turns t set status = 'llego', updated_at = now() where t.id = p_turno and t.business_id = p_negocio and t.on_date = hoy and t.status in ('vivo', 'vencido') returning t.user_id into quien;
  if not found then return 'no'; end if;
  select case s.answers->>'freq' when 'semana' then hoy + 7 when 'quince' then hoy + 15 when 'mes' then least((hoy + interval '1 month')::date, hoy + 30) end into vuelve from fe_settings s where s.business_id = p_negocio;
  if quien is not null and vuelve is not null then
    insert into aid_turn_again (user_id, business_id, city_id, again_on) values (quien, p_negocio, ciudad, vuelve)
      on conflict (user_id, business_id) do update set again_on = excluded.again_on, made_at = now(), priority_until = case when aid_turn_again.priority_until > now() then aid_turn_again.priority_until end;
  end if;
  return 'ok';
end $$;
create or replace function aid_turno_apuntar(p_negocio text, p_miembro uuid, p_hora integer, p_apodo text, p_personas integer) returns text language plpgsql security definer set search_path = public, pg_temp as $$
declare ciudad text := aid_exigir_miembro(p_negocio, p_miembro, true); hoy date := hoy_en_ciudad(ciudad); apodo text := btrim(regexp_replace(coalesce(p_apodo, ''), '\s+', ' ', 'g')); n integer;
begin
  perform acceso_exigir_persona(p_miembro, 'aid_turno_apuntar');
  if char_length(apodo) not between 2 and 20 or apodo ~ '[0-9@/:]' then return 'apodo'; end if;
  if p_personas is null or p_personas not between 1 and 12 then return 'personas'; end if;
  perform pg_advisory_xact_lock(hashtextextended('aid:' || p_negocio || ':' || hoy::text, 0));
  select c.quedan into n from aid_cupos(p_negocio, hoy, true) c where c.hora = p_hora;
  if n is null then return 'cerrado'; end if;
  if n < 1 then return 'lleno'; end if;
  insert into aid_turns (business_id, city_id, on_date, at_min, user_id, nick, people, purge_at) values (p_negocio, ciudad, hoy, p_hora, null, apodo, p_personas, hoy + 7);
  return 'ok';
end $$;

-- ── Cerrar el día, «se acabó» y volver a abrir ──
-- Suelta los turnos de una fecha desde una hora: con cuenta (se le avisa) y sin cuenta (no se le puede avisar; el panel lo dice). Pieza interna.
create or replace function aid_soltar(p_miembro uuid, p_negocio text, p_ciudad text, p_fecha date, p_desde integer, p_ventaja boolean) returns table (con_cuenta integer, sin_cuenta integer) language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform acceso_exigir_persona(p_miembro, 'aid_soltar');
  perform pg_advisory_xact_lock(hashtextextended('aid:' || p_negocio || ':' || p_fecha::text, 0));
  if p_ventaja then
    insert into aid_turn_again (user_id, business_id, city_id, priority_until)
      select distinct t.user_id, p_negocio, p_ciudad, now() + interval '24 hours' from aid_turns t where t.business_id = p_negocio and t.on_date = p_fecha and t.at_min >= p_desde and t.status = 'vivo' and t.user_id is not null
      on conflict (user_id, business_id) do update set priority_until = excluded.priority_until, made_at = now(), again_on = case when aid_turn_again.again_on <= (now() at time zone 'UTC')::date + 31 then aid_turn_again.again_on end;
  end if;
  return query with s as (update aid_turns t set status = 'cerrado', updated_at = now(), notice = case when t.user_id is not null then 'cambio' end, notice_at = null
                           where t.business_id = p_negocio and t.on_date = p_fecha and t.at_min >= p_desde and t.status = 'vivo' returning t.user_id)
    select count(s.user_id)::integer, (count(*) - count(s.user_id))::integer from s;
end $$;
create or replace function aid_dia_poner(p_negocio text, p_miembro uuid, p_fecha date, p_estado text) returns table (con_cuenta integer, sin_cuenta integer) language plpgsql security definer set search_path = public, pg_temp as $$
declare ciudad text := aid_exigir_miembro(p_negocio, p_miembro, false); hoy date := hoy_en_ciudad(ciudad); desde integer := 0; r record;
begin
  perform acceso_exigir_persona(p_miembro, 'aid_dia_poner');
  if p_estado not in ('cerrado', 'acabo', 'abierto') or p_fecha is null or p_fecha not between hoy and hoy + 7 or (p_estado = 'acabo' and p_fecha <> hoy) then raise exception 'turnos: ese día no se puede cambiar' using errcode = '22023'; end if;
  if p_estado = 'abierto' then
    update aid_day_state d set state = 'abierto', priority_until = null, updated_at = now() where d.business_id = p_negocio and d.on_date = p_fecha;
    return query select 0, 0; return;
  end if;
  -- Desde ahora: a quien ya le toca (su hora empezó) no se le cancela.
  if p_fecha = hoy then select (extract(hour from x) * 60 + extract(minute from x))::integer into desde from (select now() at time zone coalesce((select c.timezone from cities c where c.id = ciudad), 'America/New_York') as x) z; end if;
  select * into r from aid_soltar(p_miembro, p_negocio, ciudad, p_fecha, desde, true);
  insert into aid_day_state (business_id, city_id, on_date, state, from_min, priority_until) values (p_negocio, ciudad, p_fecha, p_estado, desde, case when r.con_cuenta > 0 then now() + interval '24 hours' end)
    on conflict (business_id, on_date) do update set state = excluded.state, from_min = case when aid_day_state.state = 'abierto' then excluded.from_min else least(aid_day_state.from_min, excluded.from_min) end,
      priority_until = coalesce(excluded.priority_until, aid_day_state.priority_until), updated_at = now();
  return query select r.con_cuenta, r.sin_cuenta;
end $$;
-- Quién del lugar abre la lista: lo decide el dueño, y también para él está apagado hasta que lo prenda.
create or replace function aid_lista_permiso(p_negocio text, p_dueno uuid, p_miembro_fila uuid, p_on boolean) returns boolean language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform acceso_exigir_persona(p_dueno, 'aid_lista_permiso');
  perform aid_exigir_miembro(p_negocio, p_dueno, false);
  if not exists (select 1 from business_members m where m.business_id = p_negocio and m.user_id = p_dueno and m.kind = 'owner' and m.status = 'active') then raise exception 'turnos: lo decide el dueño' using errcode = '42501'; end if;
  update business_members m set aid_list = coalesce(p_on, false) where m.id = p_miembro_fila and m.business_id = p_negocio and m.status = 'active' and m.user_id is not null and m.panel_off_at is null;
  return found;
end $$;

-- ── El sistema ──
-- Los avisos de turno de una persona (o de antes de una fecha), con su cola de envío. Lo que se está mandando en ese instante se vacía y sale en la siguiente vuelta. Pieza interna: sin permisos propios
-- (corre con los de la función que la llama) y la app no la puede ejecutar.
create or replace function aid_avisos_fuera(p_usuario uuid, p_antes timestamptz) returns integer language plpgsql set search_path = public, pg_temp as $$
declare v bigint[]; n integer;
begin
  if p_usuario is null and p_antes is null then return 0; end if;
  select array_agg(x.id) into v from (select n0.id from notifications n0 where n0.tpl in ('turno_hora', 'turno_cambio') and (p_usuario is null or n0.user_id = p_usuario) and (p_antes is null or n0.created_at < p_antes)
     order by n0.created_at limit 2000 for update) x;
  if v is null then return 0; end if;
  update notifications set title = '', body = '', href = null where id = any (v) and (title <> '' or body <> '');
  select array_agg(x) into v from unnest(v) x where not exists (select 1 from push_outbox o where o.notification_id = x and o.status = 'enviando');
  if v is null then return 0; end if;
  perform set_config('tl.turno', 'si', true);
  delete from push_deliveries where notification_id = any (v);
  delete from push_outbox where notification_id = any (v);
  with x as (delete from notifications where id = any (v) returning 1) select count(*) into n from x;
  perform set_config('tl.turno', '', true);
  return n;
end $$;
create or replace function users_turnos_fuera() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  delete from aid_turns where user_id = new.id;
  delete from aid_turn_again where user_id = new.id;
  perform aid_avisos_fuera(new.id, null);
  return null;
end $$;
drop trigger if exists users_turnos_fuera on users;
create trigger users_turnos_fuera after update of delete_at, status on users for each row
  when ((new.delete_at is not null and old.delete_at is null) or (new.status in ('deleted_pending', 'deleted') and old.status is distinct from new.status)) execute function users_turnos_fuera();

-- Fusionar dos cuentas: con dos turnos vivos queda el más próximo y el otro se cancela (y se le dice). La fecha y la ventaja, la mayor de las dos.
create or replace function aid_turnos_fusionar(p_desde uuid, p_hacia uuid) returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform acceso_exigir_sistema('aid_turnos_fusionar');
  update aid_turns t set status = 'vencido', updated_at = now() where t.user_id in (p_desde, p_hacia) and t.status = 'vivo' and now() >= aid_inicio(t.city_id, t.on_date, t.at_min) + interval '20 minutes';
  update aid_turns t set status = 'cancelado', notice = 'cambio', notice_at = null, updated_at = now() where t.user_id in (p_desde, p_hacia) and t.status = 'vivo'
     and t.id <> (select x.id from aid_turns x where x.user_id in (p_desde, p_hacia) and x.status = 'vivo' order by aid_inicio(x.city_id, x.on_date, x.at_min), x.created_at, x.id limit 1);
  update aid_turns set user_id = p_hacia, updated_at = now() where user_id = p_desde;
  insert into aid_turn_again (user_id, business_id, city_id, again_on, priority_until, made_at) select p_hacia, a.business_id, a.city_id, a.again_on, a.priority_until, a.made_at from aid_turn_again a where a.user_id = p_desde
    on conflict (user_id, business_id) do update set again_on = greatest(aid_turn_again.again_on, excluded.again_on), priority_until = greatest(aid_turn_again.priority_until, excluded.priority_until), made_at = greatest(aid_turn_again.made_at, excluded.made_at);
  delete from aid_turn_again where user_id = p_desde;
  perform aid_avisos_fuera(p_desde, null);
end $$;

-- Los avisos por salir: cada uno lo toma una sola vuelta. «Cambió» se reintenta a los 5 minutos si no se confirmó (aid_aviso_hecho); el de la hora, dos horas antes, una sola vez.
create or replace function aid_avisos_tomar() returns table (turno uuid, usuario uuid, que text, hora integer) language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform acceso_exigir_sistema('aid_avisos_tomar');
  return query update aid_turns t set notice_at = now() where t.id in (select x.id from aid_turns x where x.notice is not null and (x.notice_at is null or x.notice_at < now() - interval '5 minutes') order by x.notice_at nulls first limit 200 for update skip locked)
    returning t.id, t.user_id, 'cambio'::text, t.at_min::integer;
  return query update aid_turns t set reminded_at = now() where t.id in (select x.id from aid_turns x where x.status = 'vivo' and x.user_id is not null and x.reminded_at is null
      and x.on_date between (now() at time zone 'UTC')::date - 1 and (now() at time zone 'UTC')::date + 1
      and now() < aid_inicio(x.city_id, x.on_date, x.at_min) and now() >= aid_inicio(x.city_id, x.on_date, x.at_min) - interval '2 hours' and x.created_at < aid_inicio(x.city_id, x.on_date, x.at_min) - interval '2 hours'
      limit 200 for update skip locked)
    returning t.id, t.user_id, 'hora'::text, t.at_min::integer;
end $$;
create or replace function aid_aviso_hecho(p_turno uuid) returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform acceso_exigir_sistema('aid_aviso_hecho');
  update aid_turns set notice = null, notice_at = null where id = p_turno and notice is not null;
end $$;

create or replace function aid_turnos_barrer() returns integer language plpgsql security definer set search_path = public, pg_temp as $$
declare r record; n integer := 0; k integer;
begin
  perform acceso_exigir_sistema('aid_turnos_barrer');
  -- (1) Lo que ya no se puede cumplir: el lugar cerró, quitó ese día de ayuda o su página dice «Se acabó por hoy».
  for r in select t.business_id, t.city_id, t.on_date, t.at_min from aid_turns t left join fe_settings s on s.business_id = t.business_id
            where t.status = 'vivo' and now() < aid_inicio(t.city_id, t.on_date, t.at_min)
              and (coalesce(s.out_today_on = t.on_date, false) or aid_dia_sin_ayuda(t.business_id, t.on_date)
                or not exists (select 1 from aid_times a where a.business_id = t.business_id and a.what = 'despensa' and a.removed_at is null and a.dow = extract(dow from t.on_date) and t.at_min >= a.start_min and t.at_min < a.end_min))
            group by 1, 2, 3, 4 order by 1, 3, 4 limit 500
  loop
    perform pg_advisory_xact_lock(hashtextextended('aid:' || r.business_id || ':' || r.on_date::text, 0));
    -- La misma ventaja que al cerrar desde Turnos: 24 horas en que eligen primero el próximo día. El día no queda cerrado por esto (lo manda su página): solo lleva la ventaja.
    insert into aid_turn_again (user_id, business_id, city_id, priority_until) select distinct t.user_id, t.business_id, t.city_id, now() + interval '24 hours' from aid_turns t
      where t.business_id = r.business_id and t.on_date = r.on_date and t.at_min = r.at_min and t.status = 'vivo' and t.user_id is not null
      on conflict (user_id, business_id) do update set priority_until = excluded.priority_until, made_at = now();
    insert into aid_day_state (business_id, city_id, on_date, state, priority_until) select r.business_id, r.city_id, r.on_date, 'abierto', now() + interval '24 hours'
      where exists (select 1 from aid_turns t where t.business_id = r.business_id and t.on_date = r.on_date and t.at_min = r.at_min and t.status = 'vivo' and t.user_id is not null)
      on conflict (business_id, on_date) do update set priority_until = excluded.priority_until, updated_at = now();
    update aid_turns t set status = 'cerrado', updated_at = now(), notice = case when t.user_id is not null then 'cambio' end, notice_at = null
     where t.business_id = r.business_id and t.on_date = r.on_date and t.at_min = r.at_min and t.status = 'vivo';
  end loop;
  -- (2) El conteo del día que pasó, antes de borrar nada. De 1 a 4 se guarda sin el número; 0 es 0.
  insert into aid_turn_counts (business_id, city_id, on_date, n)
    select t.business_id, t.city_id, t.on_date, case when count(*) >= 5 then count(*)::integer end from aid_turns t where t.status in ('vivo', 'vencido', 'llego') and t.on_date < hoy_en_ciudad(t.city_id) group by 1, 2, 3
    on conflict (business_id, on_date) do nothing;
  insert into aid_turn_counts (business_id, city_id, on_date, n)
    select distinct s.business_id, s.city_id, hoy_en_ciudad(s.city_id) - 1, 0 from aid_slots s
     where s.active and flag_en_ciudad('iglesias.turnos', s.city_id) and s.created_at < aid_inicio(s.city_id, hoy_en_ciudad(s.city_id), 0) - interval '1 day'
       and not exists (select 1 from aid_turn_counts c where c.business_id = s.business_id and c.on_date = hoy_en_ciudad(s.city_id) - 1) and exists (select 1 from aid_horas(s.business_id, hoy_en_ciudad(s.city_id) - 1))
    on conflict (business_id, on_date) do nothing;
  -- (3) A los 7 días, fuera (y lo de una cuenta que se está borrando, por si vuelve con una copia restaurada).
  with x as (delete from aid_turns t where t.purge_at <= hoy_en_ciudad(t.city_id) returning 1) select count(*) into n from x;
  with x as (delete from aid_turns t using users u where u.id = t.user_id and (u.delete_at is not null or u.status in ('deleted_pending', 'deleted')) returning 1) select count(*) into k from x;
  n := n + k;
  update aid_turn_again a set again_on = case when a.again_on > hoy_en_ciudad(a.city_id) then a.again_on end, priority_until = case when a.priority_until > now() then a.priority_until end
   where (a.again_on <= hoy_en_ciudad(a.city_id) and a.priority_until > now()) or (a.priority_until <= now() and a.again_on > hoy_en_ciudad(a.city_id));
  delete from aid_turn_again a where coalesce(a.again_on <= hoy_en_ciudad(a.city_id), true) and coalesce(a.priority_until <= now(), true);
  delete from aid_turn_again a using users u where u.id = a.user_id and (u.delete_at is not null or u.status in ('deleted_pending', 'deleted'));
  -- Un aviso sale el día del turno o antes: a los 7 días de escrito ya no hace falta.
  perform aid_avisos_fuera(null, now() - interval '7 days');
  for r in select distinct x.user_id from notifications x join users u on u.id = x.user_id where x.tpl in ('turno_hora', 'turno_cambio') and (u.delete_at is not null or u.status in ('deleted_pending', 'deleted')) limit 200
  loop perform aid_avisos_fuera(r.user_id, null); end loop;
  return n;
end $$;

-- ── Quién las llama ── (las piezas internas, nadie: solo las funciones de aquí)
revoke execute on function aid_exigir_miembro(text, uuid, boolean), aid_exigir_persona(uuid), aid_tomados(text, text, date, integer), aid_soltar(uuid, text, text, date, integer, boolean), aid_avisos_fuera(uuid, timestamptz), users_turnos_fuera() from public;
revoke execute on function aid_cupos(text, date, boolean), aid_turno_apartar(uuid, text, date, integer, text, integer), aid_turno_cancelar(uuid, uuid), aid_turnos_hoy(text, uuid, text), aid_turno_llego(text, uuid, uuid),
  aid_turno_apuntar(text, uuid, integer, text, integer), aid_dia_poner(text, uuid, date, text), aid_lista_permiso(text, uuid, uuid, boolean), aid_turnos_fusionar(uuid, uuid), aid_avisos_tomar(), aid_aviso_hecho(uuid), aid_turnos_barrer() from public;
grant execute on function aid_cupos(text, date, boolean), aid_turno_apartar(uuid, text, date, integer, text, integer), aid_turno_cancelar(uuid, uuid), aid_turnos_hoy(text, uuid, text), aid_turno_llego(text, uuid, uuid),
  aid_turno_apuntar(text, uuid, integer, text, integer), aid_dia_poner(text, uuid, date, text), aid_lista_permiso(text, uuid, uuid, boolean), aid_turnos_fusionar(uuid, uuid), aid_avisos_tomar(), aid_aviso_hecho(uuid), aid_turnos_barrer() to tolatino_app;

select tolatino_privilegios();
commit;
