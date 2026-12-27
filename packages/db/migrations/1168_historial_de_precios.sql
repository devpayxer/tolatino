-- 1168 · 24 dic · Super Admin › Negocios › Precios. Cada cambio de precio de un servicio, un plato o un artículo queda anotado, lo haga quien lo haga (panel, equipo o
-- un proceso): el Super Admin enseña los que cambiaron diez veces o más de una vez, con el historial del servicio.
--   · item_price_log: solo inserción; `jump` = el cambio es de diez veces o más, arriba o abajo (la misma regla que lib/dinero-comun cambioGrande).
--   · La escribe un disparador de items: ninguna pantalla se la puede saltar. Un porcentaje (svc_kind «pct») no es un precio, y cambiar de clase no es cambiar de precio.
--   · Empieza hoy: lo de antes no se anotaba por servicio y no se inventa.
--
-- compatible: tabla nueva y un disparador que solo anota. Vuelta atrás: puede quedarse, o quitar el disparador items_anota_precio. Repetible.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

create table if not exists item_price_log (
  id          bigint generated always as identity primary key,
  item_id     bigint not null,
  business_id text not null references businesses (id),
  city_id     text not null references cities (id),
  was_cents   integer not null check (was_cents >= 0),
  now_cents   integer not null check (now_cents >= 0 and now_cents <> was_cents),
  jump        boolean generated always as (was_cents > 0 and (now_cents::bigint >= was_cents::bigint * 10 or now_cents::bigint * 10 <= was_cents)) stored,
  created_at  timestamptz not null default now()
);
create index if not exists item_price_log_saltos_idx on item_price_log (city_id, id desc) where jump;
create index if not exists item_price_log_item_idx on item_price_log (item_id, id desc);

create or replace function item_price_log_anota() returns trigger language plpgsql as $$
begin
  insert into item_price_log (item_id, business_id, city_id, was_cents, now_cents)
  select new.id, new.business_id, b.city_id, old.price_cents, new.price_cents from businesses b where b.id = new.business_id;
  return null;
end $$;
drop trigger if exists items_anota_precio on items;
create trigger items_anota_precio after update of price_cents on items for each row
  when (old.price_cents is distinct from new.price_cents and old.price_cents >= 0 and new.price_cents >= 0 and old.svc_kind is not distinct from new.svc_kind and new.svc_kind is distinct from 'pct')
  execute function item_price_log_anota();

create or replace function item_price_log_solo_insercion() returns trigger language plpgsql as $$
begin
  raise exception 'item_price_log es solo de inserción (nada se cambia ni se borra)';
end $$;
drop trigger if exists item_price_log_no_cambia on item_price_log;
create trigger item_price_log_no_cambia before update or delete on item_price_log for each row execute function item_price_log_solo_insercion();
drop trigger if exists item_price_log_sin_truncate on item_price_log;
create trigger item_price_log_sin_truncate before truncate on item_price_log for each statement execute function item_price_log_solo_insercion();
select tolatino_privilegios();
commit;
