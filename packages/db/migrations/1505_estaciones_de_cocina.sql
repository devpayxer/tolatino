-- 1505 · 31 dic 2026 · C-4b (docs/diseno/plan/comida-parte-4.md, reglas E1 y E2). La pantalla de la cocina por estación (parrilla, fríos, barra…).
--   · cocina_estaciones: hasta 8 por negocio. Quitar una no borra nada: sus platos pasan a «General» (sin estación).
--   · item_estacion: a qué estación va cada plato. Sin fila, o con su estación quitada, va a General.
--   · operation_estaciones: qué estación terminó su parte de un pedido y quién lo tocó. El pedido está listo cuando lo dice una persona, nunca solo porque acabaron todas.
-- compatible: tablas nuevas; nadie más las lee. El interruptor nace apagado.
-- Vuelta atrás: apagar el interruptor. Nada se borra. Repetible.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

create table if not exists cocina_estaciones (
  id          bigint generated always as identity primary key,
  business_id text not null references businesses (id),
  city_id     text not null references cities (id),
  nombre      text not null constraint cocina_estaciones_nombre check (char_length(btrim(nombre)) between 2 and 24),
  sort        smallint not null default 0,
  created_at  timestamptz not null default now(),
  removed_at  timestamptz
);
create unique index if not exists cocina_estaciones_una on cocina_estaciones (business_id, lower(btrim(nombre))) where removed_at is null;
create index if not exists cocina_estaciones_ciudad on cocina_estaciones (city_id);
create table if not exists item_estacion (
  item_id     bigint primary key references items (id),
  business_id text not null references businesses (id),
  estacion_id bigint references cocina_estaciones (id),
  updated_at  timestamptz not null default now()
);
create index if not exists item_estacion_negocio on item_estacion (business_id);
create index if not exists item_estacion_estacion on item_estacion (estacion_id);
create table if not exists operation_estaciones (
  operation_id bigint not null references operations (id),
  estacion_id  bigint references cocina_estaciones (id), -- nulo = General
  hecha_at     timestamptz,
  hecha_por    uuid references users (id),
  updated_at   timestamptz not null default now()
);
create unique index if not exists operation_estaciones_una on operation_estaciones (operation_id, coalesce(estacion_id, 0));
create index if not exists operation_estaciones_estacion on operation_estaciones (estacion_id);
create index if not exists operation_estaciones_quien on operation_estaciones (hecha_por);

create or replace function cocina_estaciones_antes() returns trigger language plpgsql as $$
begin
  if tg_op = 'UPDATE' and new.business_id <> old.business_id then raise exception 'estación: no cambia de negocio' using errcode = '23514', hint = 'estacion_ajena'; end if;
  new.nombre := btrim(new.nombre);
  if new.removed_at is null and (tg_op = 'INSERT' or old.removed_at is not null) then
    perform pg_advisory_xact_lock(hashtextextended('estaciones:' || new.business_id, 0));
    if (select count(*) from cocina_estaciones where business_id = new.business_id and removed_at is null) >= 8 then raise exception 'estación: hasta 8' using errcode = '23514', hint = 'estacion_tope'; end if;
  end if;
  return new;
end $$;
drop trigger if exists cocina_estaciones_antes on cocina_estaciones;
create trigger cocina_estaciones_antes before insert or update on cocina_estaciones for each row execute function cocina_estaciones_antes();
create or replace function item_estacion_antes() returns trigger language plpgsql as $$
begin
  if not exists (select 1 from items i where i.id = new.item_id and i.business_id = new.business_id and i.module = 'menu')
     or new.estacion_id is not null and not exists (select 1 from cocina_estaciones e where e.id = new.estacion_id and e.business_id = new.business_id and e.removed_at is null) then
    raise exception 'estación: el plato y la estación son del mismo negocio' using errcode = '23514', hint = 'estacion_ajena'; end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists item_estacion_antes on item_estacion;
create trigger item_estacion_antes before insert or update on item_estacion for each row execute function item_estacion_antes();
create or replace function operation_estaciones_antes() returns trigger language plpgsql as $$
begin
  if not exists (select 1 from operations o where o.id = new.operation_id and o.kind = 'order' and o.status = 'confirmed'
                  and (new.estacion_id is null or exists (select 1 from cocina_estaciones e where e.id = new.estacion_id and e.business_id = o.business_id))) then
    raise exception 'estación: solo de un pedido en marcha de ese negocio' using errcode = '23514', hint = 'estacion_ajena'; end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists operation_estaciones_antes on operation_estaciones;
create trigger operation_estaciones_antes before insert or update of estacion_id, hecha_at on operation_estaciones for each row execute function operation_estaciones_antes();

insert into feature_flags (key, enabled, scopable, note) values
  ('comida.estaciones', false, true, 'C-4b · La cocina por estación y su pantalla final, para negocios de Comida con Pro. Por ciudad. Apagado, la cocina se ve entera, como siempre.'),
  ('comida.ticket', false, true, 'C-4b · El ticket impreso de un pedido (cocina y cliente). Para todos los planes. Por ciudad.')
on conflict (key) do nothing;

select tolatino_privilegios();
commit;
