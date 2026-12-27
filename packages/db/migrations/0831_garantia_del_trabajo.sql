-- 0831 · 23 dic · Hogar H-3: la garantía del trabajo, escrita (cuánto dura, qué cubre y qué no), y la que se queda con cada cita.
--   · work_warranties: una general por negocio (subcategory_id nulo) y una por subcategoría, que manda sobre la general. 0 meses = «sin garantía», dicho a propósito.
--   · operation_warranties: la copia de la que se veía AL RESERVAR. Solo inserción: cambiar la garantía después no toca lo ya pedido.
--   · El disparador lee details->>'svcId' (lo ponen la reserva, la urgencia y la visita de un plan). Nunca impide guardar la cita: con cualquier error, la cita entra sin garantía.
--     Una visita de regreso (details.warr) no estrena garantía: sigue la del trabajo original.
-- compatible: tablas nuevas y un disparador que no cambia la cita.
-- Vuelta atrás: drop trigger operations_garantia on operations; las tablas pueden quedarse.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

create table if not exists work_warranties (
  id              bigint generated always as identity primary key,
  business_id     text not null references businesses (id),
  city_id         text not null references cities (id),
  subcategory_id  text references subcategories (id),
  months          smallint not null check (months in (0, 1, 3, 6, 12, 24, 36, 60, 120)),
  covers          text[] not null default '{}' check (covers <@ array['mano_obra', 'materiales', 'equipo', 'ajustes']),
  excludes        text[] not null default '{}' check (excludes <@ array['mal_uso', 'desgaste', 'otros', 'clima', 'del_cliente']),
  status          text not null default 'on' check (status in ('on', 'withdrawn')),
  updated_by      uuid references users (id),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  constraint work_warranties_dice_que_cubre check (case when months = 0 then cardinality(covers) = 0 and cardinality(excludes) = 0 else cardinality(covers) > 0 end)
);
create unique index if not exists work_warranties_una on work_warranties (business_id, coalesce(subcategory_id, '')) where status = 'on';
revoke delete on work_warranties from tolatino_app;

create table if not exists operation_warranties (
  operation_id    bigint primary key references operations (id),
  business_id     text not null references businesses (id),
  city_id         text not null references cities (id),
  subcategory_id  text references subcategories (id),
  months          smallint not null check (months > 0),
  covers          text[] not null,
  excludes        text[] not null default '{}',
  created_at      timestamptz not null default now()
);
create index if not exists operation_warranties_negocio_idx on operation_warranties (business_id, operation_id desc);
drop trigger if exists operation_warranties_solo_insercion on operation_warranties;
create trigger operation_warranties_solo_insercion before update or delete on operation_warranties for each row execute function reparto_solo_insercion();

-- La garantía que da hoy un negocio por un trabajo de esa subcategoría: la de la subcategoría y, si no hay, la general.
create or replace function garantia_del_trabajo(p_negocio text, p_sub text) returns work_warranties language sql stable as $$
  select w from work_warranties w where w.business_id = p_negocio and w.status = 'on' and (w.subcategory_id is null or w.subcategory_id = p_sub)
   order by w.subcategory_id nulls last limit 1
$$;

create or replace function operations_garantia() returns trigger language plpgsql set search_path = public, pg_temp as $$
declare sub text; w work_warranties;
begin
  begin
    select item_subcategoria(i.id) into sub from items i where i.id = entero_o_nulo(new.details->>'svcId') and i.business_id = new.business_id;
    w := garantia_del_trabajo(new.business_id, sub);
    if w.id is not null and w.months > 0 then
      insert into operation_warranties (operation_id, business_id, city_id, subcategory_id, months, covers, excludes)
      values (new.id, new.business_id, new.city_id, sub, w.months, w.covers, w.excludes) on conflict do nothing;
    end if;
  exception when others then
    raise warning 'garantía de la cita %: %', new.id, sqlerrm; -- la cita se guarda igual
  end;
  return null;
end $$;
drop trigger if exists operations_garantia on operations;
create trigger operations_garantia after insert on operations for each row
  when (new.kind = 'appointment' and new.details->>'rubro' = 'hogar' and new.details->'warr' is null)
  execute function operations_garantia();

select tolatino_privilegios();
commit;
