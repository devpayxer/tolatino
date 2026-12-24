-- 0850 · 23 dic · C-6, pieza 1 (docs/diseno/plan/c6-menu-y-alergias.md, reglas 1, 2 y 3). Lo que un plato lleva o es, dicho por el negocio: cada clave «si» o «no», y sin
-- clave = el negocio no lo ha dicho. Nunca se deduce un «no lleva».
--   · items.dietary: los nueve alérgenos de la ley federal por separado (leche, huevo, pescado, mariscos, nueces, mani, trigo, soya, sesamo) y gluten, vegano, vegetariano, halal, picante.
--   · dietary_ok(): solo esas claves, solo «si» o «no», y nada que se contradiga (vegano con leche; trigo «si» con gluten «no»).
--   · items_dietary (disparador): items.tags sigue vivo para la app de antes. Lo que ella marca pasa a dietary cuando dice UNA cosa; «mar» (pescado o mariscos) y «nuez» (maní o
--     nueces) no dicen cuál: se quedan en tags y sus claves, sin decir. Y lo que se dice en dietary se refleja en tags. Si una marca vieja contradice algo, gana «lleva»: se cae el
--     «es vegano / vegetariano / sin gluten», que queda sin decir.
-- El índice de los filtros va aparte (0851, concurrente).
-- compatible: columna nueva con valor de fábrica; la app anterior sigue escribiendo solo tags.
-- Vuelta atrás: drop trigger items_dietary on items; la columna puede quedarse. Nada se borra. Repetible.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '2min';

create or replace function dietary_ok(d jsonb) returns boolean language sql immutable parallel safe as $$
  select case when d is null or jsonb_typeof(d) <> 'object' then false else
    not exists (select 1 from jsonb_each(d) e where e.key not in ('leche', 'huevo', 'pescado', 'mariscos', 'nueces', 'mani', 'trigo', 'soya', 'sesamo', 'gluten', 'vegano', 'vegetariano', 'halal', 'picante')
                  or e.value not in ('"si"'::jsonb, '"no"'::jsonb))
    and not (coalesce(d->>'vegano', '') = 'si' and ('si' in (coalesce(d->>'leche', ''), coalesce(d->>'huevo', ''), coalesce(d->>'pescado', ''), coalesce(d->>'mariscos', '')) or coalesce(d->>'vegetariano', '') = 'no'))
    and not (coalesce(d->>'vegetariano', '') = 'si' and 'si' in (coalesce(d->>'pescado', ''), coalesce(d->>'mariscos', '')))
    and not (coalesce(d->>'trigo', '') = 'si' and coalesce(d->>'gluten', '') = 'no') end
$$;

alter table items add column if not exists dietary jsonb not null default '{}'::jsonb;

-- Quita el «es» que una marca de «lleva» contradice (hacia lo seguro). Con «mar» sin separar, tampoco se afirma vegano ni vegetariano.
create or replace function dietary_seguro(d jsonb, t text[]) returns jsonb language sql immutable parallel safe as $$
  select d
    - (case when d->>'vegano' = 'si' and ('mar' = any(t) or 'si' in (coalesce(d->>'leche', ''), coalesce(d->>'huevo', ''), coalesce(d->>'pescado', ''), coalesce(d->>'mariscos', '')) or d->>'vegetariano' = 'no') then 'vegano' else '' end)
    - (case when d->>'vegetariano' = 'si' and ('mar' = any(t) or 'si' in (coalesce(d->>'pescado', ''), coalesce(d->>'mariscos', ''))) then 'vegetariano' else '' end)
    - (case when d->>'gluten' = 'no' and d->>'trigo' = 'si' then 'gluten' else '' end)
$$;

create or replace function items_dietary() returns trigger language plpgsql as $$
declare
  m record;
  d jsonb := new.dietary;
  t text[] := coalesce(new.tags, '{}');
  antes text[] := '{}';
  de_tags boolean := tg_op = 'INSERT';
begin
  if tg_op = 'UPDATE' then
    antes := coalesce(old.tags, '{}');
    de_tags := new.dietary is not distinct from old.dietary and new.tags is distinct from old.tags;
  end if;
  if de_tags then
    for m in select * from (values ('lac', 'leche', 'si'), ('hue', 'huevo', 'si'), ('pica', 'picante', 'si'), ('veg', 'vegetariano', 'si'), ('sg', 'gluten', 'no')) v(tag, clave, valor) loop
      if m.tag = any(t) and not m.tag = any(antes) and (tg_op = 'UPDATE' or not d ? m.clave) then d := d || jsonb_build_object(m.clave, m.valor);
      elsif m.tag = any(antes) and not m.tag = any(t) and d->>m.clave = m.valor then d := d - m.clave; end if;
    end loop;
    if 'veg' = any(antes) and not 'veg' = any(t) and d->>'vegano' = 'si' then d := d - 'vegano'; end if;  -- quien quita «vegetariano» tampoco afirma «vegano»
    if 'mar' = any(antes) and not 'mar' = any(t) then
      if d->>'pescado' = 'si' then d := d - 'pescado'; end if;
      if d->>'mariscos' = 'si' then d := d - 'mariscos'; end if;
    end if;
    if 'nuez' = any(antes) and not 'nuez' = any(t) then
      if d->>'nueces' = 'si' then d := d - 'nueces'; end if;
      if d->>'mani' = 'si' then d := d - 'mani'; end if;
    end if;
    -- Lo que ya venía contradicho en dietary no se arregla callado: lo rechaza el check, y al dueño se le dice qué choca.
    if dietary_ok(new.dietary) then d := dietary_seguro(d, t); end if;
  end if;
  new.dietary := d;
  -- tags, para quien todavía las lee. «mar» y «nuez» viejas se quedan hasta que el negocio diga cuál, o que ninguna.
  new.tags := array(select v.tag from (values
      ('pica', d->>'picante' = 'si'), ('veg', d->>'vegetariano' = 'si' or d->>'vegano' = 'si'), ('sg', d->>'gluten' = 'no'), ('lac', d->>'leche' = 'si'), ('hue', d->>'huevo' = 'si'),
      ('mar', d->>'pescado' = 'si' or d->>'mariscos' = 'si' or ('mar' = any(t) and not (coalesce(d->>'pescado', '') = 'no' and coalesce(d->>'mariscos', '') = 'no'))),
      ('nuez', d->>'nueces' = 'si' or d->>'mani' = 'si' or ('nuez' = any(t) and not (coalesce(d->>'nueces', '') = 'no' and coalesce(d->>'mani', '') = 'no')))) v(tag, va) where v.va);
  -- «Pescado o mariscos» sin separar es que lleva uno de los dos.
  if 'mar' = any(new.tags) and (d->>'vegano' = 'si' or d->>'vegetariano' = 'si') then
    raise exception 'dieta: vegano o vegetariano con «pescado o mariscos» sin separar' using errcode = '23514', constraint = 'items_dietary_ok';
  end if;
  return new;
end $$;
drop trigger if exists items_dietary on items;
create trigger items_dietary before insert or update of tags, dietary on items for each row execute function items_dietary();

-- Lo ya marcado, una vez: como si la app de antes lo marcara ahora. Sin tocar updated_at (nadie lo editó).
update items set dietary = dietary_seguro(
    case when 'lac' = any(tags) then '{"leche":"si"}'::jsonb else '{}'::jsonb end || case when 'hue' = any(tags) then '{"huevo":"si"}'::jsonb else '{}'::jsonb end
    || case when 'pica' = any(tags) then '{"picante":"si"}'::jsonb else '{}'::jsonb end || case when 'veg' = any(tags) then '{"vegetariano":"si"}'::jsonb else '{}'::jsonb end
    || case when 'sg' = any(tags) then '{"gluten":"no"}'::jsonb else '{}'::jsonb end, tags)
  where dietary = '{}'::jsonb and tags && array['lac', 'hue', 'pica', 'veg', 'sg'];

do $$ begin
  if not exists (select 1 from pg_constraint where conrelid = 'items'::regclass and conname = 'items_dietary_ok') then
    alter table items add constraint items_dietary_ok check (dietary_ok(dietary)) not valid;
    alter table items validate constraint items_dietary_ok;
  end if;
end $$;

select tolatino_privilegios();

commit;
