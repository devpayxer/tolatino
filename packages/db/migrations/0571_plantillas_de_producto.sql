-- 0571 · 22 dic · CA-7a, porción C (C-0b; docs/diseno/plan/ca7a-c.md, reglas 3, 5, 8, 9, 10 y 11; permisos). Un plato o producto sugerido lleva lo que la app hace cumplir,
-- en columnas con las mismas palabras que items, para que la fila del negocio lo copie tal cual:
--   · service_templates: ebt, in_store_only, restricted ('tabaco' o 'alcohol', como items.restricted) y alcohol_class (0439). La edad ya es age_min (0535).
--     Con edad, un producto se vende solo en la tienda o es alcohol con su clase; tabaco: siempre 21 y solo en la tienda; EBT: solo Mercados, por libra o unidad, sin edad.
--     Un servicio en la tienda (shop_kind 'serv') nace siempre «solo en la tienda».
--   · tax_class: la clase de impuesto (no la tasa). En duda queda nula y la propuesta va en tax_class_guess. items.tax_class: la del artículo; nace vacía y nadie la llena
--     aquí: a lo publicado no se le pone clase (regla 14).
--   · hold_reason {es, en}: por qué un sugerido entra apagado aunque su control sea normal (se cotiza, una barra con varias clases de alcohol). Con motivo no se enciende.
--   · items_de_su_plantilla: una fila que salió de un producto sugerido no queda con menos edad, ni fuera de la tienda, ni con EBT si su plantilla no lo lleva. Se corrige
--     hacia lo seguro, no se rechaza: una pestaña o una app antigua que no manda el campo guarda igual. El alcohol sin clasificar se queda en la tienda. Un servicio no: su edad es de su subcategoría (0600).
--   · items: el tabaco es siempre 21 y solo en la tienda (items_tabaco_en_tienda). item_variants.label: de 8 a 16 letras («Recién nacido»).
--
-- compatible: columnas nuevas nulas o con valor de fábrica, checks que cumplen todas las filas de hoy (ninguna plantilla es un producto con edad; el tabaco que hubiera se corrige antes) y un
--   disparador que solo actúa en filas ligadas a un plato o producto sugerido: hoy no hay ninguna lista de ellos encendida. La app anterior no escribe nada de esto.
-- contraer: item_variants_label_check se reemplaza por una más ancha (1 a 16); la app anterior escribe hasta 8.
-- Vuelta atrás: drop trigger items_de_su_plantilla on items y service_templates_serv_en_tienda on service_templates; las columnas y los checks pueden quedarse. La talla vuelve a 8
--   solo si ninguna pasa de ahí. Nada se borra. Repetible.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '2min';

alter table service_templates add column if not exists ebt boolean not null default false;
alter table service_templates add column if not exists in_store_only boolean not null default false;
alter table service_templates add column if not exists restricted text;
alter table service_templates add column if not exists alcohol_class text;
alter table service_templates add column if not exists tax_class text;
alter table service_templates add column if not exists tax_class_guess text;
alter table service_templates add column if not exists hold_reason jsonb;
alter table items add column if not exists tax_class text;

-- El panel de antes deja marcar «tabaco o vape» en «¿DoorDash lo puede llevar?» sin tocar la edad ni la tienda. Se corrige hacia lo seguro: lo que ya está (antes del
-- check, para que una fila así no detenga el despliegue) y lo que siga mandando la app anterior mientras cambia de versión.
update items set age_min = 21, in_store_only = true, ebt = false, updated_at = now() where restricted = 'tabaco' and (age_min <> 21 or not in_store_only or ebt);
create or replace function items_tabaco_seguro() returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  new.age_min := 21; new.in_store_only := true; new.ebt := false;
  return new;
end $$;
drop trigger if exists items_tabaco_seguro on items;
create trigger items_tabaco_seguro before insert or update of restricted, age_min, in_store_only, ebt on items
  for each row when (new.restricted = 'tabaco') execute function items_tabaco_seguro();

do $$
declare
  x record;
  clases text := $c$('ropa', 'comida_preparada', 'comida_casa', 'bebida_azucarada', 'general', 'exento')$c$;
begin
  for x in select * from (values
    ('service_templates', 'service_templates_restricted_ok', $c$restricted is null or restricted in ('alcohol', 'tabaco')$c$),
    -- Solo un plato o producto los lleva: un servicio tiene su propia edad y no lleva impuesto por clase.
    ('service_templates', 'service_templates_solo_producto', $c$module <> 'svc' or (not ebt and not in_store_only and restricted is null and alcohol_class is null and tax_class is null and tax_class_guess is null)$c$),
    -- Como items: 0 o 21, y con edad, en la tienda o alcohol con su clase (items_age_min_check, items_edad_en_tienda).
    ('service_templates', 'service_templates_edad_producto', $c$module = 'svc' or age_min = 0 or (age_min = 21 and (in_store_only or alcohol_class is not null))$c$),
    ('service_templates', 'service_templates_tabaco', $c$restricted is distinct from 'tabaco' or (age_min = 21 and in_store_only)$c$),
    -- Alcohol: 21 y una clase. Sin una sola clase (una barra) no se puede vender: solo entra con su motivo de espera.
    ('service_templates', 'service_templates_alcohol', $c$(alcohol_class is null or (alcohol_class in ('cerveza', 'vino', 'rtd', 'licor') and restricted is not distinct from 'alcohol'))
      and (restricted is distinct from 'alcohol' or (age_min = 21 and (alcohol_class is not null or hold_reason is not null)))$c$),
    ('service_templates', 'service_templates_ebt', $c$not ebt or (subcategory_id like 'NEG-MERC-%' and module = 'shop' and shop_kind is not null and shop_kind in ('peso', 'unid') and age_min = 0 and restricted is null)$c$),
    ('service_templates', 'service_templates_tax_class', 'tax_class is null or tax_class in ' || clases),
    ('service_templates', 'service_templates_tax_guess', 'tax_class_guess is null or tax_class_guess in ' || clases),
    ('service_templates', 'service_templates_en_espera', $c$hold_reason is null or (status = 'off' and jsonb_typeof(hold_reason) = 'object' and coalesce(char_length(hold_reason->>'es'), 0) between 5 and 400
      and coalesce(char_length(hold_reason->>'en'), 0) between 5 and 400 and (hold_reason - array['es', 'en']) = '{}'::jsonb)$c$),
    ('items', 'items_tax_class', 'tax_class is null or tax_class in ' || clases),
    ('items', 'items_tabaco_en_tienda', $c$restricted is distinct from 'tabaco' or (age_min = 21 and in_store_only)$c$)
  ) v(tabla, nombre, regla) loop
    if not exists (select 1 from pg_constraint where conrelid = x.tabla::regclass and conname = x.nombre) then
      execute format('alter table %I add constraint %I check (%s) not valid', x.tabla, x.nombre, x.regla);
      execute format('alter table %I validate constraint %I', x.tabla, x.nombre);
    end if;
  end loop;
end $$;

alter table item_variants drop constraint if exists item_variants_label_check;
alter table item_variants add constraint item_variants_label_check check (char_length(label) between 1 and 16) not valid;
alter table item_variants validate constraint item_variants_label_check;

create or replace function service_templates_serv_en_tienda() returns trigger language plpgsql as $$
begin
  new.in_store_only := true;
  return new;
end $$;
drop trigger if exists service_templates_serv_en_tienda on service_templates;
create trigger service_templates_serv_en_tienda before insert or update of shop_kind, in_store_only on service_templates
  for each row when (new.shop_kind = 'serv') execute function service_templates_serv_en_tienda();

create or replace function items_de_su_plantilla() returns trigger language plpgsql as $$
declare t record;
begin
  select p.age_min, p.in_store_only, p.restricted, p.ebt into t from service_templates p where p.id = new.template_id and p.module <> 'svc';
  if not found then return new; end if;
  new.age_min := greatest(new.age_min, t.age_min);
  -- El tabaco lo es siempre; el alcohol, salvo que ya diga otra cosa (su clase y sus mililitros los pone el editor de alcohol).
  if t.restricted = 'tabaco' or new.restricted is null then new.restricted := t.restricted; end if;
  new.in_store_only := new.in_store_only or t.in_store_only or (new.age_min > 0 and new.alcohol_class is null);
  new.ebt := new.ebt and t.ebt and new.age_min = 0;
  return new;
end $$;
drop trigger if exists items_de_su_plantilla on items;
create trigger items_de_su_plantilla before insert or update of template_id, age_min, in_store_only, ebt, restricted, alcohol_class on items
  for each row when (new.template_id is not null) execute function items_de_su_plantilla();

-- Funciones nuevas: los privilegios mínimos de la app al día (guardián rolesMinimoPrivilegio).
select tolatino_privilegios();

commit;
