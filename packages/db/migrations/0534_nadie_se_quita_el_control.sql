-- 0534 · 22 dic · CA-7a, porción P (docs/diseno/plan/ca7a.md, P2; permisos). El control se lee de la plantilla y de la subcategoría de cada artículo: quitárselas o cambiarlas
-- era quitarse el control. items_origen_fijo no deja que la app cambie ni vacíe items.template_id ni items.subcategory_id una vez puestas (de vacío a una sí). Es la red
-- de lo que ya rechazan oficioGuardar y la copia de platoDuplicar.
--   · Fusionar y Separar una subcategoría (0484) sí la cambian: corren con tolatino.catalogo_mueve = 'on', que solo vale dentro de esas dos funciones.
--   · Quien es dueño de la tabla (migraciones, semilla) puede corregir un dato, como con el candado de platform_config (0442).
--
-- compatible: un disparador que solo corre cuando cambia una de las dos columnas ya puestas. La app anterior solo la cambia si el dueño toca otra especialidad en un servicio
--   propio que ya tenía una: esa petición se rechaza mientras cambia la versión.
-- Vuelta atrás: drop trigger items_origen_fijo on items; alter function catalogo_fusionar(text, text, uuid, text) reset tolatino.catalogo_mueve, y lo mismo en
--   catalogo_separar(text, uuid, text). Nada se borra.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

create or replace function items_origen_fijo() returns trigger language plpgsql as $$
begin
  if new.template_id is not distinct from old.template_id and current_setting('tolatino.catalogo_mueve', true) = 'on' then return new; end if;
  if pg_has_role(current_user, (select c.relowner from pg_class c where c.oid = 'items'::regclass), 'member') then return new; end if;
  raise exception 'Un artículo no cambia de plantilla ni de subcategoría una vez puestas.' using errcode = 'check_violation', hint = 'origen_fijo';
end $$;
drop trigger if exists items_origen_fijo on items;
create trigger items_origen_fijo before update of template_id, subcategory_id on items for each row
  when ((old.template_id is not null and new.template_id is distinct from old.template_id) or (old.subcategory_id is not null and new.subcategory_id is distinct from old.subcategory_id))
  execute function items_origen_fijo();

alter function catalogo_fusionar(text, text, uuid, text) set tolatino.catalogo_mueve = 'on';
alter function catalogo_separar(text, uuid, text) set tolatino.catalogo_mueve = 'on';

-- Una función nueva: los privilegios mínimos de la app al día (guardián rolesMinimoPrivilegio).
select tolatino_privilegios();

commit;
