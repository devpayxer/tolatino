-- 1030 · Iglesias · Ig-7 · El aviso de velorio: lo que ve el público, «Quitar este aviso», lo que decide el equipo, el cierre y el borrado.
-- Todas corren como su dueño y con la ruta fija: el público nunca lee las tablas (velorio_publico devuelve solo lo que se ve, y nada si está escondido).
-- hidden_at: lo pone velorio_quitar (sin cuenta) o el equipo; solo velorio_decidir lo limpia, y sobre la última petición que esa persona vio.
-- Los avisos enviados se buscan por ref_id: su índice va en 1032 (concurrente, en su archivo).
-- compatible: solo funciones nuevas. Vuelta atrás: apagar iglesias_velorio; pueden quedarse. Idempotente.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

-- ── Lo que ve el público ──
create or replace function velorio_visible(p_id uuid) returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from wake_notices w where w.id = p_id and w.status in ('published', 'cancelled') and w.hidden_at is null
    and w.closes_on > fecha_en_ciudad(w.city_id, now()) and velorio_publicador(w.business_id) and flag_en_ciudad('iglesias_velorio', w.city_id))
$$;
create or replace function velorio_publico(p_id uuid) returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object('id', w.id, 'cancelado', w.status = 'cancelled', 'menor', w.is_minor, 'nombre', concat_ws(' ', w.first_name, w.last_name),
      'negocio', b.id, 'negocioNombre', b.name, 'ciudad', w.city_id, 'hoy', fecha_en_ciudad(w.city_id, now()),
      'foto', w.status = 'published' and w.photo_id is not null and w.photo_id = w.photo_ok_id,
      'comparteFoto', w.status = 'published' and w.share_photo and w.photo_id is not null and w.photo_id = w.photo_ok_id,
      'busca', w.status = 'published' and w.search_on and not w.is_minor,
      'servicios', case when w.status = 'cancelled' then '[]'::jsonb else coalesce((select jsonb_agg(jsonb_build_object('id', s.id::text, 'tipo', s.kind, 'dia', s.day, 'hora', to_char(s.at, 'HH24:MI'),
          'lugar', s.place, 'publico', s.public_kind,
          'direccion', case s.place when 'publico' then s.address when 'negocio' then case when not coalesce(b.works_from_home, false) then b.address end end,
          'lat', case when s.place = 'negocio' and not coalesce(b.works_from_home, false) then st_y(b.geo::geometry) end,
          'lng', case when s.place = 'negocio' and not coalesce(b.works_from_home, false) then st_x(b.geo::geometry) end,
          'zona', case when s.place = 'casa' then z.name end) order by s.day, s.at, s.id)
        from wake_services s left join zones z on z.city_id = s.city_id and z.id = s.zone_id where s.notice_id = w.id), '[]'::jsonb) end)
    from wake_notices w join businesses b on b.id = w.business_id where w.id = p_id and velorio_visible(w.id)
$$;
create or replace function velorio_lista(p_negocio text) returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(velorio_publico(x.id) order by x.published_at desc), '[]'::jsonb)
    from (select w.id, w.published_at from wake_notices w where w.business_id = p_negocio and w.status = 'published' and velorio_visible(w.id) order by w.published_at desc limit 50) x
$$;
-- La ficha del negocio pregunta solo si hay (nunca recibe un nombre).
create or replace function velorio_hay(p_negocio text) returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from wake_notices w where w.business_id = p_negocio and w.status = 'published' and velorio_visible(w.id))
$$;
create or replace function velorio_foto_publica(p_id uuid) returns text language sql stable security definer set search_path = public, pg_temp as $$
  select m.url from wake_notices w join media m on m.id = w.photo_id
   where w.id = p_id and w.status = 'published' and w.photo_id = w.photo_ok_id and m.owner_kind = 'wake' and m.status = 'visible' and velorio_visible(w.id)
$$;

-- ── Guardar (pide cuenta) ──
create or replace function velorio_guardar(p_id uuid, p_user uuid) returns boolean language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform acceso_exigir_persona(p_user, 'velorio_guardar');
  delete from wake_saves s where s.notice_id = p_id and s.user_id = p_user;
  if found then return false; end if;
  if not velorio_visible(p_id) then return null; end if;
  insert into wake_saves (notice_id, user_id, notified) select w.id, p_user, w.aviso_version from wake_notices w where w.id = p_id and w.status = 'published' on conflict do nothing;
  return found;
end $$;
create or replace function velorio_guardados(p_user uuid) returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform acceso_exigir_persona(p_user, 'velorio_guardados');
  return (select coalesce(jsonb_agg(velorio_publico(x.notice_id) order by x.created_at desc), '[]'::jsonb)
    from (select s.notice_id, s.created_at from wake_saves s where s.user_id = p_user and velorio_visible(s.notice_id) order by s.created_at desc limit 50) x);
end $$;
-- A quién avisar: uno por versión y solo de lo que se ve. Se reclama con un update (dos barridos a la vez no lo mandan dos veces).
create or replace function velorio_por_avisar(p_n integer) returns table (notice_id uuid, user_id uuid, business_id text, antes integer, cancelado boolean)
  language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform acceso_exigir_sistema('velorio_por_avisar');
  return query
    with t as (select s.notice_id as n, s.user_id as u, s.notified as v from wake_saves s join wake_notices w on w.id = s.notice_id
                where w.aviso_version > s.notified and w.status in ('published', 'cancelled') and velorio_visible(w.id) order by s.created_at limit p_n for update of s skip locked)
    update wake_saves s set notified = w.aviso_version from t, wake_notices w where s.notice_id = t.n and s.user_id = t.u and w.id = t.n
    returning s.notice_id, s.user_id, w.business_id, t.v, w.status = 'cancelled';
end $$;

-- ── «Quitar este aviso», sin cuenta ──
-- Esconde al momento, también una petición nueva después de devolverlo. La repetida del mismo origen no cuenta. Pasado un tope (por IP, por aviso o entre
-- todos, por hora) no esconde, pero entra en la cola urgente: ninguna se pierde. p_huella es la huella de la red, nunca la IP; null = sin IP conocida.
create or replace function velorio_quitar(p_id uuid, p_motivo text, p_huella text) returns text language plpgsql security definer set search_path = public, pg_temp as $$
declare w wake_notices%rowtype; ult record; esconde boolean := true; marca text := coalesce(current_setting('tl.velorio', true), '');
begin
  perform acceso_exigir_sistema('velorio_quitar'); -- la pide lib/velorio.ts quitarVelorio en nombre de quien no tiene cuenta
  if p_motivo is null or p_motivo not in ('familia', 'error', 'privacidad', 'menor') then return 'motivo'; end if;
  select * into w from wake_notices n where n.id = p_id for update;
  if w.id is null or w.status not in ('published', 'cancelled') then return 'no'; end if;
  if p_huella is not null then
    select r.id, r.decision into ult from wake_removals r where r.notice_id = p_id and r.ip_hash = p_huella order by r.id desc limit 1;
    if ult.id is not null and ult.decision is null then return case when w.hidden_at is not null then 'ok' else 'cola' end; end if; -- 'ok' solo si de verdad no se ve
    if ult.id is not null then esconde := false; end if; -- el equipo ya decidió la suya: otra persona lo mira, urgente, sin volver a esconder sola
  end if;
  if esconde and (
       (select count(*) from wake_removals r where r.ip_hash is not distinct from p_huella and r.reason <> 'equipo' and r.created_at > now() - interval '1 hour') >= cfg_int('velorio_quitar_ip_h')
    or (select count(*) from wake_removals r where r.notice_id = p_id and r.reason <> 'equipo' and r.created_at > now() - interval '1 hour') >= cfg_int('velorio_quitar_aviso_h')
    or (select count(*) from wake_removals r where r.reason <> 'equipo' and r.created_at > now() - interval '1 hour') >= cfg_int('velorio_quitar_total_h')) then esconde := false; end if;
  -- Ya hay una en espera que no escondió: basta una para que el equipo la vea.
  if esconde or not exists (select 1 from wake_removals r where r.notice_id = p_id and r.decision is null and not r.hid) then
    insert into wake_removals (notice_id, city_id, reason, ip_hash, hid) values (p_id, w.city_id, p_motivo, p_huella, esconde);
  end if;
  if esconde and w.hidden_at is null then
    perform set_config('tl.velorio', '1', true);
    update wake_notices set hidden_at = now() where id = p_id;
    perform set_config('tl.velorio', marca, true);
  end if;
  insert into queue_items (queue, subject_kind, subject_id, business_id, city_id, priority) values ('velorio', 'wake_notice', p_id::text, w.business_id, w.city_id, 'alta')
    on conflict (queue, subject_kind, subject_id) where status = 'open' do update set priority = 'alta';
  return case when esconde or w.hidden_at is not null then 'ok' else 'cola' end;
end $$;

-- ── Lo que decide el equipo ──
-- El candado del aviso se toma ANTES que el del caso, en el mismo orden que quitar, editar y cerrar.
create or replace function velorio_candado(p_id uuid) returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin perform 1 from wake_notices w where w.id = p_id for update; end $$;
-- Devuelve 'ok' (no queda nada por ver: el caso se cierra), 'sigue' (queda algo), 'cambio' (ya no es lo que vio) o 'cerrado'.
create or replace function velorio_decidir(p_staff uuid, p_id uuid, p_que text, p_version integer, p_peticion bigint) returns text language plpgsql security definer set search_path = public, pg_temp as $$
declare w wake_notices%rowtype; ult bigint; sigue boolean; marca text := coalesce(current_setting('tl.velorio', true), '');
begin
  perform acceso_exigir_equipo(p_staff, 'velorio_decidir');
  if p_que is null or p_que not in ('aprobar', 'rechazar_foto', 'esconder', 'devolver', 'quitar') then raise exception 'velorio: decisión desconocida' using errcode = '23514'; end if;
  select * into w from wake_notices n where n.id = p_id for update;
  if w.id is null or w.status not in ('published', 'cancelled') then return 'cerrado'; end if;
  if es_su_negocio(p_staff, array[w.business_id]) then raise exception 'velorio: quien es del negocio no decide sus avisos' using errcode = '42501', hint = 'vel_suyo'; end if;
  if w.version is distinct from p_version then return 'cambio'; end if;
  select max(r.id) into ult from wake_removals r where r.notice_id = p_id;
  if p_que in ('esconder', 'devolver', 'quitar') and ult is distinct from p_peticion then return 'cambio'; end if;
  if p_que in ('devolver', 'quitar') and ult is null then return 'cambio'; end if;
  perform set_config('tl.velorio', '1', true);
  if p_que = 'aprobar' then update wake_notices set ok_version = version, photo_ok_id = photo_id where id = p_id;
  elsif p_que = 'rechazar_foto' then
    update wake_notices set photo_id = null where id = p_id;                       -- sube la versión…
    update wake_notices set ok_version = version where id = p_id;                  -- …y es la que esta persona acaba de revisar
  -- Esconder y quitar no dan nada por revisado: si se devuelve con un nombre o una foto que nadie aprobó, vuelve a la cola.
  elsif p_que = 'esconder' then
    insert into wake_removals (notice_id, city_id, reason, hid, decision, decided_at) values (p_id, w.city_id, 'equipo', true, 'quitar', now());
    update wake_removals set decision = 'quitar', decided_at = now() where notice_id = p_id and decision is null;
    update wake_notices set hidden_at = coalesce(hidden_at, now()) where id = p_id;
  elsif p_que = 'devolver' then
    update wake_removals set decision = 'devolver', decided_at = now() where notice_id = p_id and decision is null;
    update wake_notices set hidden_at = null where id = p_id;
    -- La foto que nadie aprobó sigue sin verse: el aviso vuelve a la cola para decidirla.
    update wake_notices set ok_version = least(ok_version, version - 1) where id = p_id and photo_id is distinct from photo_ok_id and photo_id is not null;
  else
    update wake_removals set decision = 'quitar', decided_at = now() where notice_id = p_id and decision is null;
    update wake_notices set hidden_at = coalesce(hidden_at, now()) where id = p_id;
  end if;
  perform set_config('tl.velorio', marca, true);
  sigue := exists (select 1 from wake_removals r where r.notice_id = p_id and r.decision is null)
    or exists (select 1 from wake_notices n where n.id = p_id and n.status in ('published', 'cancelled') and n.hidden_at is null and n.ok_version < n.version);
  -- Desde Negocios 360° puede no haber caso abierto: si queda algo por ver, se abre.
  if sigue then
    insert into queue_items (queue, subject_kind, subject_id, business_id, city_id, priority) values ('velorio', 'wake_notice', p_id::text, w.business_id, w.city_id, 'normal')
      on conflict (queue, subject_kind, subject_id) where status = 'open' do nothing;
  end if;
  return case when sigue then 'sigue' else 'ok' end;
end $$;

-- ── El cierre: final ──
-- Bloquea la fila y vuelve a mirar la fecha: si mientras tanto se añadió una, no cierra. Borra nombre, foto, lugares y guardados y vacía los avisos
-- enviados, aunque haya una petición sin resolver. Del permiso quedan familiar, parentesco y fecha, que el negocio ya no ve. Un borrador que
-- nunca se publicó no guarda nada.
create or replace function velorio_cerrar(p_id uuid) returns boolean language plpgsql security definer set search_path = public, pg_temp as $$
declare w wake_notices%rowtype; hoy date; marca text := coalesce(current_setting('tl.velorio', true), '');
begin
  perform acceso_exigir_sistema('velorio_cerrar');
  select * into w from wake_notices n where n.id = p_id and n.status <> 'closed' for update skip locked;
  if w.id is null then return false; end if;
  hoy := fecha_en_ciudad(w.city_id, now());
  if w.closes_on > hoy then return false; end if;
  perform set_config('tl.velorio', '1', true);
  if w.published_at is not null then
    insert into wake_consents_kept (notice_id, business_id, relative_name, relation, given_on, closed_on)
      select k.notice_id, k.business_id, k.relative_name, k.relation, k.given_on, hoy from wake_consents k where k.notice_id = p_id on conflict (notice_id) do nothing;
  end if;
  delete from wake_consents k where k.notice_id = p_id;
  delete from wake_services s where s.notice_id = p_id;
  delete from wake_saves s where s.notice_id = p_id;
  update notifications set title = '', body = '', href = null, ref_id = null where ref_kind = 'wake_notice' and ref_id = p_id::text;
  update wake_removals set ip_hash = null, decision = coalesce(decision, 'cierre'), decided_at = coalesce(decided_at, now()) where notice_id = p_id;
  update wake_notices set status = 'closed', closed_at = now(), first_name = null, last_name = null, photo_id = null, photo_ok_id = null, share_photo = false, search_on = false where id = p_id;
  update queue_items set status = 'decided', decision = 'cierre', decided_at = now() where queue = 'velorio' and subject_kind = 'wake_notice' and subject_id = p_id::text and status = 'open';
  perform set_config('tl.velorio', marca, true);
  return true;
end $$;
-- Lo que vence después: el permiso guardado (Configuración · velorio_permiso_meses) y la huella de la red de quien pidió quitarlo (velorio_huella_dias).
create or replace function velorio_olvidar() returns integer language plpgsql security definer set search_path = public, pg_temp as $$
declare n integer; t integer;
begin
  perform acceso_exigir_sistema('velorio_olvidar');
  with x as (delete from wake_consents_kept k where k.closed_on < (now() - make_interval(months => cfg_int('velorio_permiso_meses')))::date returning 1) select count(*) into n from x;
  with x as (update wake_removals set ip_hash = null where ip_hash is not null and created_at < now() - make_interval(days => cfg_int('velorio_huella_dias')) returning 1) select count(*) into t from x;
  return n + t;
end $$;

revoke execute on function velorio_visible(uuid), velorio_publico(uuid), velorio_lista(text), velorio_hay(text), velorio_foto_publica(uuid), velorio_guardar(uuid, uuid), velorio_guardados(uuid),
  velorio_por_avisar(integer), velorio_quitar(uuid, text, text), velorio_candado(uuid), velorio_decidir(uuid, uuid, text, integer, bigint), velorio_cerrar(uuid), velorio_olvidar() from public;
grant execute on function velorio_visible(uuid), velorio_publico(uuid), velorio_lista(text), velorio_hay(text), velorio_foto_publica(uuid), velorio_guardar(uuid, uuid), velorio_guardados(uuid),
  velorio_por_avisar(integer), velorio_quitar(uuid, text, text), velorio_candado(uuid), velorio_decidir(uuid, uuid, text, integer, bigint), velorio_cerrar(uuid), velorio_olvidar() to tolatino_app;
commit;
