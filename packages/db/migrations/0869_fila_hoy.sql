-- 0869 · C-11a (24 dic) · La fila de hoy: quien quiere mesa ahora, sin reservación, se anota desde su teléfono o lo anota el local en la puerta. Una sola lista por orden de llegada
-- (docs/diseno/plan/c11a-fila-y-garantia.md §1; Yelp Waitlist y OpenTable). Es de Pro y nace apagada.
--   · walkin_queue: una fila por grupo. De la app lleva su cuenta; de la puerta, solo el nombre que dijo (sin teléfono), que se borra a las 24 horas.
--     waiting → called (su mesa está lista) → coming (dijo «Voy») → seated. O sale: left (se quitó), removed (lo quitó el local) o closed (cerró el local). Nada se borra.
--   · reservation_settings: encendida, en pausa, minutos por grupo y el grupo más grande.
-- compatible: una tabla nueva y cuatro columnas con su valor de fábrica (apagada); la app anterior no las lee ni las escribe. Repetible.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

alter table reservation_settings
  add column if not exists queue_on boolean not null default false,
  add column if not exists queue_paused boolean not null default false,
  add column if not exists queue_group_min smallint not null default 10,
  add column if not exists queue_party_max smallint not null default 8;
alter table reservation_settings drop constraint if exists reservation_settings_fila;
alter table reservation_settings add constraint reservation_settings_fila check (queue_group_min in (5, 10, 15, 20, 30) and queue_party_max between 1 and 20);

create table if not exists walkin_queue (
  id           bigint generated always as identity primary key,
  city_id      text not null references cities (id),
  business_id  text not null references businesses (id),
  user_id      uuid references users (id),                  -- quien se anotó en la app; nulo = lo anotó el local
  guest_name   text check (char_length(guest_name) between 1 and 40),
  party_size   smallint not null check (party_size between 1 and 20),
  status       text not null default 'waiting' check (status in ('waiting', 'called', 'coming', 'seated', 'left', 'removed', 'closed')),
  joined_at    timestamptz not null default now(),
  called_at    timestamptz,
  call_until   timestamptz,                                 -- hasta cuándo le guardan la mesa
  answered_at  timestamptz,
  ended_at     timestamptz,
  added_by     uuid references users (id),
  check (user_id is null or guest_name is null)
);
create unique index if not exists walkin_queue_una_viva on walkin_queue (user_id) where user_id is not null and status in ('waiting', 'called', 'coming');
create index if not exists walkin_queue_vivas on walkin_queue (business_id, joined_at, id) where status in ('waiting', 'called', 'coming');
create index if not exists walkin_queue_persona on walkin_queue (user_id, id);
create index if not exists walkin_queue_nombres on walkin_queue (joined_at) where guest_name is not null;
create index if not exists walkin_queue_ciudad on walkin_queue (city_id, joined_at desc);
create index if not exists walkin_queue_anoto on walkin_queue (added_by) where added_by is not null;

create or replace function walkin_queue_antes() returns trigger language plpgsql as $$
begin
  if tg_op = 'DELETE' then
    if coalesce(current_setting('tl.purga', true), '') = 'si' then return old; end if;
    raise exception 'walkin_queue no se borra: cambia su estado';
  end if;
  if new.business_id <> old.business_id or new.city_id <> old.city_id or new.user_id is distinct from old.user_id or new.party_size <> old.party_size or new.joined_at <> old.joined_at then
    raise exception 'walkin_queue: el local, la persona, cuántos son y su lugar no cambian';
  end if;
  if old.status in ('seated', 'left', 'removed', 'closed') and new.status <> old.status then raise exception 'walkin_queue: % es final', old.status; end if;
  if new.status = 'waiting' and old.status <> 'waiting' then raise exception 'walkin_queue: a quien ya se llamó no vuelve a esperar'; end if;
  return new;
end $$;
drop trigger if exists walkin_queue_antes on walkin_queue;
create trigger walkin_queue_antes before update or delete on walkin_queue for each row execute function walkin_queue_antes();

insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, biz_pref, title, body) values
  ('fila_lista', 'crit', null, true, 'sin_push', true, false, 'cliente', null, '{"es":"Tu mesa está lista","en":"Your table is ready"}', '{"es":"Tu mesa en {negocio} está lista. Te la guardan {min} minutos: di si vas.","en":"Your table at {negocio} is ready. They hold it for {min} minutes: tell them if you are coming."}'),
  ('fila_fuera', 'crit', null, false, 'nunca', true, false, 'cliente', null, '{"es":"Saliste de la fila","en":"You are off the list"}', '{"es":"{negocio} te quitó de la fila de hoy. Si todavía quieres mesa, llama al restaurante o anótate otra vez.","en":"{negocio} took you off today''s list. If you still want a table, call the restaurant or join again."}'),
  ('fila_cerro', 'crit', null, false, 'nunca', true, false, 'cliente', null, '{"es":"La fila de hoy cerró","en":"Today''s list closed"}', '{"es":"{negocio} cerró por hoy y la fila terminó. Puedes reservar mesa para otro día.","en":"{negocio} closed for today and the list ended. You can book a table for another day."}')
on conflict (key) do nothing;
update notif_templates set sms_enlace = true where key = 'fila_lista' and not sms_enlace;
select tolatino_privilegios();
commit;
