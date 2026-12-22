-- 0572 · 22 dic · CA-7a, porción C (C-b1; docs/diseno/plan/ca7a-c.md, reglas 10 a 15; dinero). El impuesto sale de la clase del artículo y del lugar:
--   · tax_class_rules: una tasa por clase (las de la 0571) para un estado o para una ciudad, desde una fecha, con su motivo, quién la puso y su fuente. La de la ciudad es
--     el total de ese lugar (estado más local) y gana a la del estado. Solo inserción: un cambio es una regla nueva. No toca tax_rules (0166: taller, hogar, autos y evento privado).
--   · tasa_articulo_o_nula(artículo, ciudad): la única cuenta de la tasa. La clase efectiva es la del artículo o, si no tiene, la de su plantilla.
--       sin clase y sin plantilla de plato o producto → igual que la 0540 (exento 0; si no, la tasa de la ciudad)
--       plantilla de plato o producto (menu, shop) sin clase → nula (en duda: no se vende)
--       exento → 0 · con clase → la regla vigente de la ciudad; si no hay, la de su estado; si no hay, nula
--     Nula es «sin tasa», nunca 0. Es para las lecturas de pantalla: un artículo sin tasa no tumba la carta.
--   · tasa_articulo(artículo, ciudad): la misma firma y el mismo error de la 0540 (P0001, hint sin_tasa) donde la otra da nula. Es la que cobra.
--   · operation_lines.tax_pct: de dos decimales a sin tope de escala, con un check de hasta tres (hay lugares con 8.875 %). Quitar la precisión no reescribe la tabla.
--   · cities.tax_rate (la tasa de lo que no tiene clase): lo mismo, de cuatro a cinco decimales en tanto por uno (0.08875), para que tampoco se recorte ahí. Hoy no cambia ningún valor.
--     items.tax_pct se queda: solo dice si un artículo sin clase está exento (0) o no.
--   · Aquí no se siembra ninguna regla: ninguna tasa entra sin su fuente oficial comprobada. Hasta entonces, un artículo con clase (salvo exento) queda sin tasa.
--
-- compatible: tabla y función nuevas; tasa_articulo da lo mismo que hoy para todo artículo sin clase y sin plantilla de plato o producto (hoy, todos); la columna acepta lo que la
--   app anterior escribe (hasta dos decimales) y la lee como número.
-- contraer: operation_lines.tax_pct (numeric(5, 2)) y cities.tax_rate (numeric(5, 4)) pasan a numeric (más ancho, sin reescribir): todo lo que la app anterior escribe y lee sigue valiendo.
-- Vuelta atrás: la app anterior sigue funcionando con todo esto puesto. La definición vieja de tasa_articulo está en la 0540. Nada se borra. Repetible.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '2min';

create table if not exists tax_class_rules (
  id             bigint generated always as identity primary key,
  state          text check (state ~ '^[A-Z]{2}$'),
  city_id        text references cities (id),
  tax_class      text not null check (tax_class in ('ropa', 'comida_preparada', 'comida_casa', 'bebida_azucarada', 'general', 'exento')),
  rate_pct       numeric(6, 3) not null check (rate_pct between 0 and 20),
  effective_from timestamptz not null default now(),
  reason         text not null check (char_length(reason) between 3 and 300),
  source         text check (source ~ '^https://[^[:space:]]+$' and char_length(source) <= 300),
  created_by     uuid references users (id),
  created_at     timestamptz not null default now(),
  constraint tax_class_rules_un_ambito check (num_nonnulls(state, city_id) = 1),
  constraint tax_class_rules_exento_cero check (tax_class <> 'exento' or rate_pct = 0),
  -- Quien la puso o, si la trae una migración, de dónde salió.
  constraint tax_class_rules_con_origen check (num_nonnulls(created_by, source) >= 1)
);
create index if not exists tax_class_rules_ciudad on tax_class_rules (city_id, tax_class, effective_from desc, id desc) where city_id is not null;
create index if not exists tax_class_rules_estado on tax_class_rules (state, tax_class, effective_from desc, id desc) where state is not null;

create or replace function tax_class_rules_no_cambia() returns trigger language plpgsql as $$
begin
  raise exception 'tax_class_rules es solo de inserción: para cambiar una tasa se programa una regla nueva desde una fecha';
end $$;
drop trigger if exists tax_class_rules_no_cambia on tax_class_rules;
create trigger tax_class_rules_no_cambia before update or delete on tax_class_rules for each row execute function tax_class_rules_no_cambia();

create or replace function tasa_articulo_o_nula(p_item bigint, p_city text) returns numeric language sql stable as $$
  select case
      when e.clase is null and p.module in ('menu', 'shop') then null
      when e.clase is null then case when i.tax_pct = 0 then 0::numeric else round(c.tax_rate * 100, 3) end
      when e.clase = 'exento' then 0::numeric
      else coalesce(
        (select r.rate_pct from tax_class_rules r where r.city_id = c.id and r.tax_class = e.clase and r.effective_from <= now() order by r.effective_from desc, r.id desc limit 1),
        (select r.rate_pct from tax_class_rules r where r.state = c.state and r.tax_class = e.clase and r.effective_from <= now() order by r.effective_from desc, r.id desc limit 1))
    end
    from items i join cities c on c.id = p_city left join service_templates p on p.id = i.template_id
    cross join lateral (select coalesce(i.tax_class, p.tax_class) as clase) e
   where i.id = p_item
$$;

create or replace function tasa_articulo(p_item bigint, p_city text) returns numeric language plpgsql stable as $$
declare t numeric := tasa_articulo_o_nula(p_item, p_city);
begin
  if t is null then raise exception 'tasa_articulo: sin tasa de impuesto para el artículo % en la ciudad %', p_item, p_city using hint = 'sin_tasa'; end if;
  return t;
end $$;
grant execute on function tasa_articulo(bigint, text), tasa_articulo_o_nula(bigint, text) to tolatino_app;

do $$ begin
  if (select atttypmod from pg_attribute where attrelid = 'operation_lines'::regclass and attname = 'tax_pct') <> -1 then
    alter table operation_lines alter column tax_pct type numeric;
  end if;
  if not exists (select 1 from pg_constraint where conrelid = 'operation_lines'::regclass and conname = 'operation_lines_tax_pct_tres') then
    alter table operation_lines add constraint operation_lines_tax_pct_tres check (tax_pct between 0 and 100 and tax_pct = round(tax_pct, 3)) not valid;
    alter table operation_lines validate constraint operation_lines_tax_pct_tres;
  end if;
  if (select atttypmod from pg_attribute where attrelid = 'cities'::regclass and attname = 'tax_rate') <> -1 then
    alter table cities alter column tax_rate type numeric;
  end if;
  if not exists (select 1 from pg_constraint where conrelid = 'cities'::regclass and conname = 'cities_tax_rate_cinco') then
    alter table cities add constraint cities_tax_rate_cinco check (tax_rate between 0 and 1 and tax_rate = round(tax_rate, 5)) not valid;
    alter table cities validate constraint cities_tax_rate_cinco;
  end if;
end $$;

-- Tabla y funciones nuevas: los privilegios mínimos de la app al día (guardián rolesMinimoPrivilegio).
select tolatino_privilegios();

commit;
