-- 1127 · Seguridad · S-84. La regla: un archivo está en su dirección pública mientras algo visible lo usa.
-- (1) archivo_se_ve(tipo, id): si eso que usa una foto se ve, con la condición de la app (negocio, artículo, persona del equipo, reseña, novedad, evento,
--     publicación, cuenta). Agotado, pausado, terminado y cerrado por temporada SÍ se ven. Un tipo sin regla, o una fila que no está: se ve (ante la duda,
--     nada se mueve).
-- (2) archivo_en_uso(clave de n/) → 'en_uso' | 'sobra' | 'no_tocar'. Cuentan todas las filas de media con esa dirección y las columnas que la guardan como
--     texto. 'no_tocar': sin fila viva, recién subida y todavía sin sitio, retenida (S-47), en la purga, u oculta por la revisión (su camino es otro).
-- (3) archivos_por_conciliar: la cola, por dueño (tipo e id) y no por archivo: un negocio entero es UNA fila y el barrido la recorre por tandas con su
--     cursor (apps/web/lib/archivo-publico.ts, tarea «archivos»). Cada dueño tiene UNA fila, que se vuelve a
--     abrir (gen sube). Lo que sale va antes que lo que vuelve. Nada se borra (estados).
-- (4) Los disparadores que la llenan: por fila y con «when (viejo is distinct from nuevo)» solo en las columnas que deciden si se ve o qué foto se usa. Una
--     escritura corriente no los dispara (PostgreSQL no admite tablas de transición con columnas, y «when» se mira sin llamar a la función).
-- compatible: tabla, funciones y disparadores nuevos; la app anterior no los usa y su cola espera.
-- Vuelta atrás: drop trigger archivo_al_cambiar_* en cada tabla; las funciones y la cola se pueden quedar.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '60s';

-- ════════════════════ (1) ¿Se ve? ════════════════════
create or replace function archivo_negocio_se_ve(p_id text) returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  -- «draft» todavía no se publicó: no se movió nunca y no se mueve.
  select coalesce((select b.status in ('active', 'temp_closed', 'draft') from businesses b where b.id = p_id), true)
$$;
create or replace function archivo_se_ve(p_tipo text, p_id text) returns boolean language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v boolean;
begin
  case p_tipo
    when 'business', 'logo' then return archivo_negocio_se_ve(p_id);
    when 'item' then select i.status = 'live' and i.removed_at is null and archivo_negocio_se_ve(i.business_id) into v from items i where i.id = entero_o_nulo(p_id);
    when 'member' then select m.status = 'active' and m.hidden_by_admin is null and archivo_negocio_se_ve(m.business_id) into v from business_members m where m.id = uuid_o_nulo(p_id);
    when 'review' then select r.status = 'visible' and archivo_negocio_se_ve(r.business_id) into v from reviews r where r.id = entero_o_nulo(p_id);
    when 'post' then select p.status <> 'removed' and p.hidden_at is null and archivo_negocio_se_ve(p.business_id) into v from business_posts p where p.id = entero_o_nulo(p_id);
    when 'event' then select e.status <> 'rejected' and e.hidden_at is null and archivo_negocio_se_ve(e.business_id) into v from events e where e.id = entero_o_nulo(p_id);
    when 'com_post' then select p.status = 'visible' into v from com_posts p where p.id = entero_o_nulo(p_id);
    -- Una suspensión con fecha termina sola (cuenta_estado): cuenta como visible.
    when 'cuenta' then select u.status in ('active', 'muted', 'suspended') into v from users u where u.id = uuid_o_nulo(p_id);
    -- La portada de una categoría la ve todo el mundo; las de destino privado (cita, ayuda, mensaje, viaje…) no usan n/: si queda una de antes, la mueve
    -- su propio barrido (lib/fotos-privadas.ts › barrerPrivadas), que también cambia las direcciones de operations.details.preFotos.
    when 'category', 'dm', 'chat', 'delivery', 'help', 'support', 'claim', 'appointment', 'estimate_line', 'request', 'line', 'trip' then return true;
    else return true;
  end case;
  return coalesce(v, true);
end $$;

-- ════════════════════ (2) ¿Está en uso? ════════════════════
create or replace function archivo_en_uso(p_clave text) returns text language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  u uuid := uuid_o_nulo(substring(p_clave from '^n/([0-9a-f-]{36})[.]jpg$'));
  dir text := '/medios/' || p_clave;
  m record; r record;
  hay boolean := false; se_ve boolean := false; con_sitio boolean := false; suelta_nueva boolean := false;
begin
  if u is null then return 'no_tocar'; end if;
  for m in select x.id, x.owner_kind, x.owner_id, x.status, x.rev_llave, x.created_at, x.url, x.purged_at from media x where x.id = u
           union all
           select x.id, x.owner_kind, x.owner_id, x.status, x.rev_llave, x.created_at, x.url, x.purged_at from media x where x.url = dir and x.url like '/medios/%' and strpos(x.url, x.id::text) = 0
  loop
    if retencion_viva(m.id) or retencion_espera(m.id) then return 'no_tocar'; end if;
    continue when m.purged_at is not null or m.url <> dir;
    if m.rev_llave is not null then return 'no_tocar'; end if;
    hay := true;
    if m.status = 'review' then se_ve := true;            -- espera la moderación: vuelve a visible sin pasar por el almacén
    elsif m.status <> 'visible' then con_sitio := true;   -- quitada
    elsif m.owner_kind = 'user' then                      -- subida, sin sitio propio: deciden las columnas de abajo
      suelta_nueva := suelta_nueva or m.created_at > now() - make_interval(mins => cfg_int('huerfanas_margen_min'));
    else
      con_sitio := true;
      se_ve := se_ve or archivo_se_ve(m.owner_kind, m.owner_id);
    end if;
  end loop;
  if not hay then return 'no_tocar'; end if;
  if exists (select 1 from media_deletions d where d.url = dir and d.done_at is null) then return 'no_tocar'; end if;
  if se_ve then return 'en_uso'; end if;
  for r in select 'item' as tipo, i.id::text as id from items i where i.photos @> array[dir]
           union all select 'member', b.id::text from business_members b where b.photo_url = dir
           union all select 'logo', b.id from businesses b where b.logo_url = dir
           union all select 'cuenta', x.id::text from users x where x.photo_url = dir
  loop
    if archivo_se_ve(r.tipo, r.id) then return 'en_uso'; end if;
    con_sitio := true;
  end loop;
  if exists (select 1 from city_official_accounts o join media x on x.id = o.photo_media_id where x.url = dir)
     or exists (select 1 from rentals n where n.damage_photo = u) then return 'en_uso'; end if;
  if suelta_nueva and not con_sitio then return 'no_tocar'; end if;
  return 'sobra';
end $$;

-- ════════════════════ (3) La cola ════════════════════
create table if not exists archivos_por_conciliar (
  id         bigint generated always as identity primary key,
  tipo       text not null check (tipo in ('foto', 'negocio', 'item', 'member', 'review', 'post', 'event', 'com_post', 'cuenta')),
  dueno      text not null check (char_length(dueno) between 1 and 120),
  sentido    text not null check (sentido in ('vuelve', 'sale')),
  estado     text not null default 'pendiente' check (estado in ('pendiente', 'hecha')),
  cursor     text,                                      -- la última clave ya mirada de este dueño
  vistos     int not null default 0,
  fallos     int not null default 0,                    -- los de la pasada en curso: con alguno, al terminar empieza otra
  intentos   int not null default 0,
  proxima    timestamptz not null default now(),
  gen        int not null default 1,                    -- sube cada vez que se vuelve a pedir: quien la tenía tomada no la cierra
  creada_at  timestamptz not null default now(),
  hecha_at   timestamptz,
  check ((estado = 'hecha') = (hecha_at is not null))
);
create unique index if not exists archivos_por_conciliar_uq on archivos_por_conciliar (tipo, dueno);
create index if not exists archivos_por_conciliar_cola_idx on archivos_por_conciliar (sentido, proxima, id) where estado = 'pendiente';
create or replace function archivos_por_conciliar_sin_borrar() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  raise exception 'archivos_por_conciliar no se borra (estados)';
end $$;
drop trigger if exists archivos_por_conciliar_sin_borrar on archivos_por_conciliar;
create trigger archivos_por_conciliar_sin_borrar before delete on archivos_por_conciliar for each row execute function archivos_por_conciliar_sin_borrar();
alter table archivos_por_conciliar enable row level security;
alter table archivos_por_conciliar force row level security;
drop policy if exists acceso on archivos_por_conciliar;
create policy acceso on archivos_por_conciliar to tolatino_app using ((select acceso_ve_todo())) with check ((select acceso_ve_todo()));

-- Las claves (maestras de n/) que usa un dueño, después de p_desde: una página.
create or replace function archivos_del_dueno(p_tipo text, p_dueno text, p_desde text, p_max int) returns table (clave text) language sql stable security definer set search_path = public, pg_temp as $$
  with arts as (select i.id, i.photos from items i where (p_tipo = 'item' and i.id = entero_o_nulo(p_dueno)) or (p_tipo = 'negocio' and i.business_id = p_dueno)),
  duenos as (
    select k, p_dueno as id from unnest(case when p_tipo = 'negocio' then array['business', 'logo'] when p_tipo in ('foto', 'cuenta') then '{}'::text[] else array[p_tipo] end) k
    union all select 'item', a.id::text from arts a where p_tipo = 'negocio'
    union all select 'member', m.id::text from business_members m where p_tipo = 'negocio' and m.business_id = p_dueno
    union all select 'review', r.id::text from reviews r where p_tipo = 'negocio' and r.business_id = p_dueno
    union all select 'post', p.id::text from business_posts p where p_tipo = 'negocio' and p.business_id = p_dueno
    union all select 'event', e.id::text from events e where p_tipo = 'negocio' and e.business_id = p_dueno),
  urls as (
    select m.url from media m where p_tipo = 'foto' and m.id = uuid_o_nulo(p_dueno)
    union all select m.url from duenos d join media m on m.owner_kind = d.k and m.owner_id = d.id
    union all select f from arts a cross join unnest(a.photos) f
    union all select b.logo_url from businesses b where p_tipo = 'negocio' and b.id = p_dueno
    union all select m.photo_url from business_members m where (p_tipo = 'member' and m.id = uuid_o_nulo(p_dueno)) or (p_tipo = 'negocio' and m.business_id = p_dueno)
    union all select u.photo_url from users u where p_tipo = 'cuenta' and u.id = uuid_o_nulo(p_dueno))
  select c from (select distinct substring(url from '^/medios/(n/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}[.]jpg)$') collate "C" as c from urls) x
   where c is not null and (p_desde is null or c > p_desde collate "C") order by c limit greatest(1, least(p_max, 500))
$$;

-- ════════════════════ (4) Quién la llena ════════════════════
create or replace function archivo_al_cambiar() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare tipo_ text := tg_argv[0]; viejas text[] := '{}'; nuevas text[] := '{}'; ve boolean;
begin
  if tg_table_name = 'media' then
    if new.url not like '/medios/n/%' then return null; end if;
    ve := new.status = 'visible' and archivo_se_ve(new.owner_kind, new.owner_id);
  else
    ve := archivo_se_ve(case tipo_ when 'negocio' then 'business' else tipo_ end, new.id::text);
  end if;
  if tg_table_name = 'items' then
    nuevas := new.photos; if tg_op = 'UPDATE' then viejas := old.photos; end if;
  elsif tg_table_name = 'businesses' then
    nuevas := array[new.logo_url]; if tg_op = 'UPDATE' then viejas := array[old.logo_url]; end if;
  elsif tg_table_name in ('business_members', 'users') then
    nuevas := array[new.photo_url]; if tg_op = 'UPDATE' then viejas := array[old.photo_url]; end if;
  end if;
  -- Un artículo, una persona o una cuenta sin fotos nuestras no encola nada.
  if tg_table_name in ('items', 'business_members', 'users') and not exists (select 1 from unnest(nuevas || viejas) x where x like '/medios/n/%') then return null; end if;
  -- Deshacer lo que uno acaba de borrar es cosa de segundos: una publicación sale un minuto después. La foto que dejó de estar puesta va por su cuenta.
  -- Siempre en el mismo orden (tipo, dueno): dos que piden las mismas filas a la vez se esperan, no se cruzan.
  insert into archivos_por_conciliar (tipo, dueno, sentido, proxima)
    select z.tipo, z.dueno, z.sentido, z.proxima from (
    select tipo_ as tipo, new.id::text as dueno, case when ve then 'vuelve' else 'sale' end as sentido, now() + case when tipo_ = 'com_post' and not ve then interval '1 minute' else interval '0' end as proxima
    union all
    select 'foto', f, 'sale', now() from (select distinct substring(x from '^/medios/n/([0-9a-f-]{36})[.]jpg$') as f from unnest(viejas) x where not (x = any (array_remove(nuevas, null)))) y where f is not null) z
    order by z.tipo, z.dueno
  on conflict (tipo, dueno)
  do update set estado = 'pendiente', hecha_at = null, sentido = excluded.sentido, cursor = null, vistos = 0, fallos = 0, intentos = 0, proxima = excluded.proxima, gen = archivos_por_conciliar.gen + 1;
  return null;
end $$;

drop trigger if exists archivo_al_cambiar_u on businesses;
create trigger archivo_al_cambiar_u after update on businesses for each row when (old.status is distinct from new.status or old.logo_url is distinct from new.logo_url) execute function archivo_al_cambiar('negocio');
drop trigger if exists archivo_al_cambiar_u on items;
create trigger archivo_al_cambiar_u after update on items for each row
  when (old.status is distinct from new.status or old.removed_at is distinct from new.removed_at or old.photos is distinct from new.photos or old.business_id is distinct from new.business_id) execute function archivo_al_cambiar('item');
drop trigger if exists archivo_al_cambiar_i on items;
create trigger archivo_al_cambiar_i after insert on items for each row when (cardinality(new.photos) > 0) execute function archivo_al_cambiar('item');
drop trigger if exists archivo_al_cambiar_u on business_members;
create trigger archivo_al_cambiar_u after update on business_members for each row
  when ((old.photo_url is not null or new.photo_url is not null) and (old.status is distinct from new.status or old.hidden_by_admin is distinct from new.hidden_by_admin or old.photo_url is distinct from new.photo_url)) execute function archivo_al_cambiar('member');
drop trigger if exists archivo_al_cambiar_i on business_members;
create trigger archivo_al_cambiar_i after insert on business_members for each row when (new.photo_url is not null) execute function archivo_al_cambiar('member');
drop trigger if exists archivo_al_cambiar_u on users;
create trigger archivo_al_cambiar_u after update on users for each row
  when ((old.photo_url is not null or new.photo_url is not null) and (old.status is distinct from new.status or old.photo_url is distinct from new.photo_url)) execute function archivo_al_cambiar('cuenta');
drop trigger if exists archivo_al_cambiar_u on reviews;
create trigger archivo_al_cambiar_u after update on reviews for each row when (old.status is distinct from new.status) execute function archivo_al_cambiar('review');
drop trigger if exists archivo_al_cambiar_u on business_posts;
create trigger archivo_al_cambiar_u after update on business_posts for each row when (old.status is distinct from new.status or old.hidden_at is distinct from new.hidden_at) execute function archivo_al_cambiar('post');
drop trigger if exists archivo_al_cambiar_u on events;
create trigger archivo_al_cambiar_u after update on events for each row when (old.status is distinct from new.status or old.hidden_at is distinct from new.hidden_at) execute function archivo_al_cambiar('event');
drop trigger if exists archivo_al_cambiar_u on com_posts;
create trigger archivo_al_cambiar_u after update on com_posts for each row when (old.status is distinct from new.status) execute function archivo_al_cambiar('com_post');
-- La foto misma: cambia de sitio, se quita o vuelve; y una fila nueva que apunta al archivo de otra.
drop trigger if exists archivo_al_cambiar_u on media;
create trigger archivo_al_cambiar_u after update on media for each row
  when (new.purged_at is null and (old.status is distinct from new.status or old.owner_kind is distinct from new.owner_kind or old.owner_id is distinct from new.owner_id or old.url is distinct from new.url or old.rev_llave is distinct from new.rev_llave)) execute function archivo_al_cambiar('foto');
drop trigger if exists archivo_al_cambiar_i on media;
create trigger archivo_al_cambiar_i after insert on media for each row when (new.url like '/medios/n/%' and strpos(new.url, new.id::text) = 0) execute function archivo_al_cambiar('foto');

revoke execute on function archivo_negocio_se_ve(text), archivo_se_ve(text, text), archivo_en_uso(text), archivos_del_dueno(text, text, text, int), archivo_al_cambiar(), archivos_por_conciliar_sin_borrar() from public;
-- La app pregunta «¿se ve?» al leer una foto (lib/foto-se-ve.ts): la misma condición que decide dónde está su archivo.
grant execute on function archivo_negocio_se_ve(text), archivo_se_ve(text, text), archivo_en_uso(text), archivos_del_dueno(text, text, text, int) to tolatino_app;
select tolatino_privilegios();
commit;
