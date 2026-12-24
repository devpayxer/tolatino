-- 0755 · 23 dic · Hogar H-2, pieza 1: de qué subcategoría es cada solicitud de Hogar. Amplía los dos disparadores de la 0512, que solo miraban Auto.
--   · Presupuesto a hasta 3 (pq) y pre-estimado (pre) de Hogar: la del servicio pedido (form.origen; en un pre-estimado de la app anterior, el del destino).
--   · Una urgencia de Hogar se queda sin subcategoría: va a varios oficios. Auto queda exactamente igual.
-- Lo que ya existe no se rellena: sus servicios no estaban clasificados y esas solicitudes se siguen por su destino.
-- compatible: dos funciones reemplazadas; la app anterior no lee la columna en Hogar. Vuelta atrás: las de la 0512. Repetible.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

create or replace function service_requests_subcategoria() returns trigger language plpgsql as $$
begin
  new.subcategory_id := null; -- la decide la base, nunca lo que llega en el insert
  if new.rubro in ('auto', 'hogar') and coalesce(new.form->>'origen', '') ~ '^\d{1,18}$' then new.subcategory_id := item_subcategoria((new.form->>'origen')::bigint);
  elsif new.rubro = 'auto' and new.mode = 'em' then new.subcategory_id := em_auto_subcategoria(new.form->>'ek');
  end if;
  return new;
end $$;

create or replace function request_targets_subcategoria() returns trigger language plpgsql as $$
begin
  if new.item_id is not null then
    update service_requests set subcategory_id = item_subcategoria(new.item_id)
     where id = new.request_id and mode = 'pre' and rubro in ('auto', 'hogar') and subcategory_id is null;
  end if;
  return new;
end $$;
commit;
