-- 1021 · 23 dic · Iglesias, Ig-2 (docs/diseno/plan/iglesias-completa.md; decisión GV). Precios de verdad, y la app sigue sin cobrar nada en Iglesias:
--   · dos formas nuevas en items.svc_attrs.fe, siempre como «fijo», sin depósito y pagadas allá: 'pcaja' (precio de caja) SOLO en una tienda religiosa o botánica, y
--     'pieza' (urna, copia de un certificado) SOLO en una funeraria. La base (items_fe_forma) mira tres cosas, venga la fila de donde venga:
--     el negocio, la subcategoría del ítem y la de su sugerido. El nombre NO lo mira: que «Bautizo» escrito a mano no lleve precio lo decide la app (nombreSacro, lib/fe-comun.ts).
--   · si un negocio deja de ser tienda o funeraria, lo que tenía con esas formas deja de venderse (negocio_fe_formas, fe_tipo_formas).
--   · lo sugerido de tienda y botánica (0539) pasa de «total de funeraria» a precio de caja, y las cosas sueltas de la funeraria, a pieza.
--   · fe_settings.prices_on: el día de la lista de precios que puso la funeraria. fe_settings.rep_countries: a qué países repatría y en cuántos días
--     ([{p, a, b}]); nace vacío: nadie inventa días. rep_days (un solo país, con valor de fábrica) queda sin leer.
-- compatible: agrega columnas con valor de fábrica, amplía un check y cambia de forma plantillas de una categoría apagada, que la app anterior deja de sugerir. De lo que ya
--   existe solo cambia lo agregado de esos sugeridos que sigue SIN precio: no sale en ninguna página (CON_PRECIO_CATALOGO), tampoco en la de la app anterior, que en su panel
--   lo llamaría «gratis» hasta terminar el cambio de versión. Lo que una tienda tiene como «donativo» NO se toca: la app nueva lo enseña como precio de caja al leerlo
--   (cajaAlLeer, lib/fe-comun.ts) y pasa a serlo cuando el dueño lo guarda.
-- Vuelta atrás de la app sola: un precio de caja o una pieza ya guardados saldrían con su precio pero sin decir «se paga allá»; antes de volver, apágalos:
--   update items set sell = false where svc_attrs->>'fe' in ('pcaja', 'pieza'). De la base: soltar los disparadores y las columnas. Repetible; nada se borra.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '2min';

alter table fe_settings add column if not exists prices_on date;
alter table fe_settings add column if not exists rep_countries jsonb not null default '[]'::jsonb;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'fe_settings_paises_ok') then
    alter table fe_settings add constraint fe_settings_paises_ok check (case when jsonb_typeof(rep_countries) = 'array' then jsonb_array_length(rep_countries) <= 21 else false end);
  end if;
end $$;

-- ¿Este negocio es de la familia que puede usar la forma? Por sus subcategorías o por el tipo que le puso el Super Admin.
create or replace function fe_forma_cabe(negocio text, forma text) returns boolean language sql stable as $$
  select exists (
    select 1 from businesses b left join fe_settings s on s.business_id = b.id
     where b.id = negocio and b.category_id = 'NEG-FE'
       and case forma when 'pcaja' then 'tienda' when 'pieza' then 'fun' end
           in (select s.kind_override union all select sc.business_type from subcategories sc where sc.id = any(b.subcategory_ids) and sc.category_id = 'NEG-FE'))
$$;

-- De qué tipo es lo que se ofrece: su subcategoría y la de su sugerido. Si una de las dos no es tienda ni funeraria (un sacramento, una ayuda), manda esa.
create or replace function fe_tipo_de(sub text, plantilla bigint) returns text language sql stable as $$
  select sc.business_type from subcategories sc
   where sc.id = sub or sc.id = (select t.subcategory_id from service_templates t where t.id = plantilla)
   order by coalesce(sc.business_type in ('tienda', 'fun'), false), (sc.id = sub) desc nulls last limit 1
$$;
create or replace function fe_tipo_item(negocio text, item bigint) returns text language sql stable as $$
  select fe_tipo_de(i.subcategory_id, i.template_id) from items i where i.id = item and i.business_id = negocio
$$;
-- La forma cabe si el negocio es de la familia y la subcategoría del ítem y la de su sugerido, si las tiene, también. Lo escrito a mano, sin subcategoría, aquí cabe: su nombre lo mira la app.
create or replace function fe_item_cabe(negocio text, forma text, sub text, plantilla bigint) returns boolean language sql stable as $$
  select fe_forma_cabe(negocio, forma) and not exists (
    select 1 from subcategories sc where (sc.id = sub or sc.id = (select t.subcategory_id from service_templates t where t.id = plantilla))
       and sc.business_type is distinct from case forma when 'pcaja' then 'tienda' when 'pieza' then 'fun' end)
$$;

create or replace function items_fe_forma() returns trigger language plpgsql as $$
begin
  -- Guardar igual una fila (o apagarla) no se revisa: así lo que ya no cabe se puede ocultar. Encenderla sí.
  if tg_op = 'UPDATE' and (old.sell or not new.sell) and (new.svc_attrs->>'fe', new.svc_kind, new.business_id, new.deposit_cents, new.is_extra, new.subcategory_id, new.template_id)
     is not distinct from (old.svc_attrs->>'fe', old.svc_kind, old.business_id, old.deposit_cents, old.is_extra, old.subcategory_id, old.template_id) then return new; end if;
  if new.svc_kind is distinct from 'fijo' or coalesce(new.deposit_cents, 0) <> 0 or new.is_extra or not fe_item_cabe(new.business_id, new.svc_attrs->>'fe', new.subcategory_id, new.template_id) then
    raise exception 'La forma % no va en este negocio (ítem de %)', new.svc_attrs->>'fe', new.business_id using errcode = 'check_violation';
  end if;
  return new;
end $$;

-- Lo que ya no cabe deja de venderse (no se borra: el dueño lo vuelve a encender si cabe otra vez). También lo quitado: si se repone, vuelve apagado.
create or replace function fe_formas_al_dia(negocio text) returns void language sql as $$
  update items i set sell = false, updated_at = now()
   where i.business_id = negocio and i.sell and i.svc_attrs->>'fe' in ('pcaja', 'pieza') and not fe_item_cabe(negocio, i.svc_attrs->>'fe', i.subcategory_id, i.template_id)
$$;
create or replace function negocio_fe_formas() returns trigger language plpgsql as $$ begin perform fe_formas_al_dia(new.id); return null; end $$;
create or replace function fe_tipo_formas() returns trigger language plpgsql as $$ begin perform fe_formas_al_dia(new.business_id); return null; end $$;

alter table service_templates drop constraint if exists service_templates_form_ok;
alter table service_templates add constraint service_templates_form_ok check (form is null or form in ('gratis', 'don', 'tot', 'curso', 'pcaja', 'pieza')) not valid;
alter table service_templates validate constraint service_templates_form_ok;

update service_templates set form = 'pcaja' where subcategory_id in ('NEG-FE-42', 'NEG-FE-43') and svc_kind = 'fijo' and form = 'tot';
update service_templates set form = 'pieza' where subcategory_id in ('NEG-FE-29', 'NEG-FE-30', 'NEG-FE-31', 'NEG-FE-32', 'NEG-FE-33') and svc_kind = 'fijo' and form = 'tot'
  and key in ('ataud', 'urna', 'copias_del_certificado_de_defuncion', 'arreglos_de_flores', 'recordatorios_impresos', 'libro_de_condolencias', 'video_homenaje_con_fotos', 'limusina_para_la_familia', 'transmision_en_vivo_del_servicio');
-- Lo que un negocio ya había agregado de esos sugeridos y no ha podido poner a la venta (sin precio).
update items i set svc_attrs = i.svc_attrs || jsonb_build_object('fe', t.form), updated_at = now() from service_templates t
 where t.id = i.template_id and t.form in ('pcaja', 'pieza') and i.svc_kind = 'fijo' and i.svc_attrs->>'fe' = 'tot' and i.price_cents = 0 and not i.is_free and not i.is_extra and coalesce(i.deposit_cents, 0) = 0
   and fe_item_cabe(i.business_id, t.form, i.subcategory_id, i.template_id);
drop trigger if exists items_fe_forma on items;
create trigger items_fe_forma before insert or update of svc_attrs, svc_kind, business_id, deposit_cents, is_extra, subcategory_id, template_id, sell on items
  for each row when (new.svc_attrs->>'fe' in ('pcaja', 'pieza')) execute function items_fe_forma();
drop trigger if exists negocio_fe_formas on businesses;
create trigger negocio_fe_formas after update of subcategory_ids, category_id on businesses
  for each row when (old.category_id = 'NEG-FE' and (old.subcategory_ids is distinct from new.subcategory_ids or old.category_id is distinct from new.category_id)) execute function negocio_fe_formas();
drop trigger if exists fe_tipo_formas on fe_settings;
create trigger fe_tipo_formas after update of kind_override on fe_settings
  for each row when (old.kind_override is distinct from new.kind_override) execute function fe_tipo_formas();

-- La tarjeta de cada lugar se rehace en el próximo barrido (la funeraria ya no promete días que nadie puso).
update fe_settings set derived_on = null;

select tolatino_privilegios();
commit;
