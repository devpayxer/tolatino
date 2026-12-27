-- 0853 · 23 dic · C-6, pieza 5 (docs/diseno/plan/c6-menu-y-alergias.md, regla 10). Combos: un plato del menú con huecos, y en cada hueco los platos que se pueden elegir.
--   · combo_slots: los huecos de un plato (nombre, obligatorio, de cuántos a cuántos). combo_slot_items: qué platos, cuánto suma cada uno (centavos) y cuántas veces se repite.
--   · combo_articulo_mal(), combo_mal() y combo_parte_mal(): LA regla, en un solo sitio. Dicen por qué algo no puede ser combo o parte (null = puede): otro negocio, no es del menú, quitado,
--     alcohol o 21+, por encargo, por libra, otro combo dentro, otra clase de impuesto. Los disparadores la exigen al guardar y lib/combos.ts la lee EN VIVO al enseñar y al vender.
--   · Lo que cambia después (el dueño hace 21+ una parte, o le cambia la clase de impuesto) no tumba ese guardado: la app de hoy sigue igual y el combo deja de venderse hasta que lo arregle.
--   · combo_clase(): la clase de impuesto (la suya o la de su plantilla), nunca el porcentaje: dos clases pueden coincidir en un estado y no en otro. Lo de antes, sin clase, se separa en
--     «exento de siempre» y «con el impuesto de la ciudad»: tampoco se mezclan.
--   · Dos cambios a la vez no se cuelan: los combos de un negocio van de uno en uno (candado) y la parte se bloquea mientras se mira.
--   · Interruptor menu_completo, apagado: sale solo en Super Admin › Sistema › Flags.
-- compatible: dos tablas y funciones nuevas; ningún disparador en items. La app anterior no las lee ni las escribe.
-- Vuelta atrás: apagar menu_completo; las tablas pueden quedarse. Nada se borra. Repetible.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

insert into feature_flags (key, enabled, scopable, note) values
  ('menu_completo', false, false, 'C-6 · Opciones en dos pasos, cantidad por opción, combos, medias libras y lo que el cliente pide al hacer su plato. Apagado: NO encender hasta que el pedido los sepa cobrar (pieza 9 de C-6).')
on conflict (key) do nothing;

create table if not exists combo_slots (
  id          bigint generated always as identity primary key,
  item_id     bigint not null references items (id),
  business_id text not null references businesses (id),
  name        jsonb not null constraint combo_slots_nombre check (char_length(name->>'es') between 1 and 40 and char_length(coalesce(name->>'en', '')) <= 40),
  position    smallint not null default 0,
  required    boolean not null default true,
  min_pick    smallint not null default 1,
  max_pick    smallint not null default 1,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  removed_at  timestamptz,
  constraint combo_slots_cuantos check (max_pick between 1 and 20 and case when required then min_pick between 1 and max_pick else min_pick = 0 end)
);
create index if not exists combo_slots_item_idx on combo_slots (item_id, position) where removed_at is null;
create index if not exists combo_slots_biz_idx on combo_slots (business_id) where removed_at is null;

create table if not exists combo_slot_items (
  id          bigint generated always as identity primary key,
  slot_id     bigint not null references combo_slots (id),
  item_id     bigint not null references items (id),
  extra_cents integer not null default 0 constraint combo_slot_items_extra check (extra_cents between 0 and 100000),
  max_times   smallint not null default 1 constraint combo_slot_items_veces check (max_times between 1 and 20),
  position    smallint not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  removed_at  timestamptz
);
create unique index if not exists combo_slot_items_uno on combo_slot_items (slot_id, item_id) where removed_at is null;
create index if not exists combo_slot_items_item_idx on combo_slot_items (item_id) where removed_at is null;

create or replace function combo_clase(p_item bigint) returns text language sql stable as $$
  select coalesce(i.tax_class, t.tax_class, case when i.tax_pct = 0 then 'antes:exento' else 'antes:ciudad' end)
    from items i left join service_templates t on t.id = i.template_id where i.id = p_item
$$;

-- Lo que impide a un plato estar en un combo, sea el combo o una parte.
create or replace function combo_articulo_mal(p_item bigint) returns text language sql stable as $$
  select nullif(coalesce((select case
      when i.removed_at is not null then 'quitado'
      when i.module <> 'menu' then 'modulo'
      when i.age_min > 0 or i.alcohol_class is not null or coalesce(i.restricted, '') in ('alcohol', 'tabaco') then 'alcohol'
      when exists (select 1 from item_encargo e where e.item_id = i.id and e.enabled) then 'encargo'
      when i.unit = 'lb' then 'libra'
      else 'bien' end from items i where i.id = p_item), 'quitado'), 'bien')
$$;
create or replace function combo_mal(p_combo bigint) returns text language sql stable as $$
  select coalesce(combo_articulo_mal(p_combo), case when exists (
    select 1 from combo_slot_items x join combo_slots s on s.id = x.slot_id join items k on k.id = s.item_id
     where x.item_id = p_combo and x.removed_at is null and s.removed_at is null and k.removed_at is null) then 'anidado' end)
$$;
create or replace function combo_parte_mal(p_combo bigint, p_parte bigint) returns text language sql stable as $$
  select coalesce(
    case when (select business_id from items where id = p_combo) is distinct from (select business_id from items where id = p_parte) then 'negocio' end,
    combo_articulo_mal(p_parte),
    case when p_combo = p_parte or exists (select 1 from combo_slots s where s.item_id = p_parte and s.removed_at is null) then 'anidado' end,
    case when combo_clase(p_combo) is distinct from combo_clase(p_parte) then 'impuesto' end)
$$;

create or replace function combo_slots_antes() returns trigger language plpgsql as $$
declare mal text;
begin
  if tg_op = 'UPDATE' and (new.item_id <> old.item_id or (old.removed_at is not null and new.removed_at is null)) then
    raise exception 'un hueco no cambia de combo ni vuelve después de quitarlo' using errcode = '23514', constraint = 'combo_slots_fijo';
  end if;
  select i.business_id into new.business_id from items i where i.id = new.item_id;
  if new.business_id is null then raise exception 'ese plato no existe' using errcode = '23514', constraint = 'combo_quitado'; end if;
  perform pg_advisory_xact_lock(hashtextextended('combos:' || new.business_id, 0));
  if tg_op = 'UPDATE' or new.removed_at is not null then return new; end if;
  perform 1 from items i where i.id = new.item_id for share;
  mal := combo_mal(new.item_id);
  if mal is not null then raise exception 'ese plato no puede ser un combo: %', mal using errcode = '23514', constraint = 'combo_' || mal; end if;
  return new;
end $$;
drop trigger if exists combo_slots_antes on combo_slots;
create trigger combo_slots_antes before insert or update on combo_slots for each row execute function combo_slots_antes();

create or replace function combo_slot_items_antes() returns trigger language plpgsql as $$
declare
  k record;
  mal text;
begin
  select s.item_id, s.business_id into k from combo_slots s where s.id = new.slot_id;
  if k.item_id is null then raise exception 'ese hueco no existe' using errcode = '23514', constraint = 'combo_slots_fijo'; end if;
  perform pg_advisory_xact_lock(hashtextextended('combos:' || k.business_id, 0));
  if new.removed_at is not null then return new; end if;
  -- Con el candado puesto: si el hueco se quitó o el plato cambió mientras se esperaba, aquí ya se ve.
  if not exists (select 1 from combo_slots s where s.id = new.slot_id and s.removed_at is null) then
    raise exception 'ese hueco ya se quitó' using errcode = '23514', constraint = 'combo_slots_fijo';
  end if;
  perform 1 from items i where i.id in (k.item_id, new.item_id) order by i.id for share;
  mal := coalesce(combo_mal(k.item_id), combo_parte_mal(k.item_id, new.item_id));
  if mal is not null then raise exception 'ese plato no puede ir en este combo: %', mal using errcode = '23514', constraint = 'combo_' || mal; end if;
  return new;
end $$;
drop trigger if exists combo_slot_items_antes on combo_slot_items;
create trigger combo_slot_items_antes before insert or update on combo_slot_items for each row execute function combo_slot_items_antes();

select tolatino_privilegios();

commit;
