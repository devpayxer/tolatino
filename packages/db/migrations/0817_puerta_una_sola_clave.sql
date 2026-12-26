-- 23 dic (EVT-12) · Una puerta es UNA, la abra quien la abra: «Principal» y «Main» son la misma, con su mismo aforo y su misma cuenta. El teléfono mandaba el
-- texto del idioma y la base contaba por ese texto: con «Principal» llena, el portero con la app en inglés seguía dejando entrar por «Main».
-- door_name guarda desde ahora la CLAVE de la puerta: para las cuatro que sugiere la app, la que da puerta_clave (Principal · VIP · Terraza · Lateral, en
-- cualquiera de los dos idiomas y con cualquier mayúscula); para una puerta con nombre propio, ese nombre. La misma cuenta en lib/puerta-comun.ts › puertaClave.
-- Compatible con la app anterior: aunque mande «Main», la base lo guarda con su clave (triggers). Idempotente. ticket_scans no se toca (es solo inserción):
-- sus correcciones buscan el contador por la clave. Volver atrás: quitar los dos triggers y puerta_clave; lo ya sumado queda bien sumado.
-- compatible: la app anterior sigue mandando el texto del idioma y la base lo guarda con su clave; ticket_scan_fixes_despues hace lo mismo que antes, buscando el contador por esa clave.
begin;

create or replace function puerta_clave(p text) returns text language sql immutable parallel safe as $$
  with n as (select btrim(regexp_replace(coalesce(p, ''), '\s+', ' ', 'g')) as x)
  select case lower(x) when 'principal' then 'Principal' when 'main' then 'Principal' when 'vip' then 'VIP' when 'terraza' then 'Terraza' when 'terrace' then 'Terraza'
                       when 'lateral' then 'Lateral' when 'side' then 'Lateral' else x end from n
$$;
-- El aforo guardado con los dos nombres es de una sola puerta: vale el menor (nunca deja entrar a más de lo que alguien puso).
create or replace function puerta_caps_clave(j jsonb) returns jsonb language sql immutable as $$
  select case when j is null or jsonb_typeof(j) <> 'object' or exists (select 1 from jsonb_each(j) e where jsonb_typeof(e.value) <> 'number') then j
              else coalesce((select jsonb_object_agg(k, v) from (select puerta_clave(e.key) as k, min((e.value #>> '{}')::numeric) as v from jsonb_each(j) e group by 1) z), '{}'::jsonb) end
$$;

create or replace function door_sessions_clave() returns trigger language plpgsql as $$
begin new.door_name := puerta_clave(new.door_name); return new; end $$;
drop trigger if exists door_sessions_a_clave on door_sessions;
create trigger door_sessions_a_clave before insert on door_sessions for each row execute function door_sessions_clave();
create or replace function events_caps_clave() returns trigger language plpgsql as $$
begin new.door_caps := puerta_caps_clave(new.door_caps); return new; end $$;
drop trigger if exists events_a_caps_clave on events;
create trigger events_a_caps_clave before insert or update of door_caps on events for each row execute function events_caps_clave();

-- La corrección de un escaneo viejo (guardado como «Main») mueve el contador de su puerta. Lo demás, igual que 0319.
create or replace function ticket_scan_fixes_despues() returns trigger language plpgsql as $$
declare sc ticket_scans; p record; dd int; df int; dp int; dr int; dx int;
begin
  select * into sc from ticket_scans where id = new.scan_id;
  select x.result, x.resolution, x.admits_n, x.first_n into p from ticket_scan_fixes x where x.scan_id = new.scan_id and x.id < new.id order by x.id desc limit 1;
  if not found then select sc.result, sc.resolution, sc.admits_n, sc.first_n into p; end if;
  perform 1 from event_dates where id = sc.event_date_id for no key update;   -- orden único: la fecha, después el contador de la puerta y el de la hora
  dd := (case when new.resolution = 'accepted' then case when sc.direction = 'in' then new.admits_n else -new.admits_n end else 0 end)
      - (case when p.resolution = 'accepted' then case when sc.direction = 'in' then p.admits_n else -p.admits_n end else 0 end);
  df := new.first_n - p.first_n;
  dp := (case when new.resolution = 'duplicate' or new.result = 'already_used' then 1 else 0 end) - (case when p.resolution = 'duplicate' or p.result = 'already_used' then 1 else 0 end);
  dr := (case when new.resolution = 'rejected' then 1 else 0 end) - (case when p.resolution = 'rejected' then 1 else 0 end);
  dx := case when sc.direction = 'out' then (case when new.resolution = 'accepted' then new.admits_n else 0 end) - (case when p.resolution = 'accepted' then p.admits_n else 0 end) else 0 end;
  update door_counts set inside_n = greatest(0, inside_n + dd), entered_n = greatest(0, entered_n + df), dup_n = greatest(0, dup_n + dp), rejected_n = greatest(0, rejected_n + dr)
   where event_date_id = sc.event_date_id and door_name = puerta_clave(sc.door_name);
  update door_counts_hourly set entered_n = greatest(0, entered_n + df), exited_n = greatest(0, exited_n + dx), dup_n = greatest(0, dup_n + dp), rejected_n = greatest(0, rejected_n + dr)
   where event_date_id = sc.event_date_id and door_name = puerta_clave(sc.door_name) and hour_at = date_trunc('hour', coalesce(sc.at_eff, sc.at_server));
  if dd <> 0 or df <> 0 then
    perform set_config('tl.evt_derivado', 'si', true);
    update event_dates set inside_n = greatest(0, inside_n + dd), entered_n = greatest(0, entered_n + df) where id = sc.event_date_id;
    perform set_config('tl.evt_derivado', '', true);
  end if;
  perform pg_notify('puerta', sc.event_date_id::text);
  return null;
end $$;

-- ── Lo ya guardado: se suma a su puerta. Los cuidadores de estas tablas («los contadores no se borran», «de una sesión solo cambia el cierre») se quitan y se vuelven a poner iguales, en esta misma transacción. ──
drop trigger if exists door_counts_antes on door_counts;
drop trigger if exists door_counts_hourly_antes on door_counts_hourly;
with viejos as (delete from door_counts where door_name <> puerta_clave(door_name) returning *)
insert into door_counts as k (event_date_id, door_name, city_id, inside_n, entered_n, scans_n, rejected_n, dup_n)
select event_date_id, puerta_clave(door_name), min(city_id), sum(inside_n), sum(entered_n), sum(scans_n), sum(rejected_n), sum(dup_n) from viejos group by 1, 2
on conflict (event_date_id, door_name) do update set inside_n = k.inside_n + excluded.inside_n, entered_n = k.entered_n + excluded.entered_n, scans_n = k.scans_n + excluded.scans_n,
   rejected_n = k.rejected_n + excluded.rejected_n, dup_n = k.dup_n + excluded.dup_n, updated_at = now();
with viejos as (delete from door_counts_hourly where door_name <> puerta_clave(door_name) returning *)
insert into door_counts_hourly as h (event_date_id, door_name, hour_at, city_id, entered_n, exited_n, rejected_n, dup_n, scans_n)
select event_date_id, puerta_clave(door_name), hour_at, min(city_id), sum(entered_n), sum(exited_n), sum(rejected_n), sum(dup_n), sum(scans_n) from viejos group by 1, 2, 3
on conflict (event_date_id, door_name, hour_at) do update set entered_n = h.entered_n + excluded.entered_n, exited_n = h.exited_n + excluded.exited_n, rejected_n = h.rejected_n + excluded.rejected_n,
   dup_n = h.dup_n + excluded.dup_n, scans_n = h.scans_n + excluded.scans_n, updated_at = now();
create trigger door_counts_antes before insert or delete or update on door_counts for each row execute function door_counts_antes();
create trigger door_counts_hourly_antes before insert or delete or update on door_counts_hourly for each row execute function door_counts_hourly_antes();
drop trigger if exists door_sessions_antes on door_sessions;
update door_sessions set door_name = puerta_clave(door_name) where door_name <> puerta_clave(door_name);
create trigger door_sessions_antes before insert or delete or update on door_sessions for each row execute function door_sessions_antes();
update events set door_caps = puerta_caps_clave(door_caps) where door_caps <> puerta_caps_clave(door_caps);

select tolatino_privilegios();
commit;
