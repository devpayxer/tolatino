-- 1225 · 24 dic · El Compa no lee lo que se escribió antes de cambiar a qué se dedica el negocio (docs/diseno/plan/carril-confianza.md; datos personales).
-- Donde El Compa no entra en los mensajes (Doctores, abogados: apps/web/lib/compa/interruptores.ts), el cliente escribió con esa protección. Si el negocio pasa a otra categoría o
-- deja una de sus subcategorías de Profesionales, los mensajes de antes no van después al proveedor de IA. La base anota el momento; las dos lecturas de lib/compa/conversacion.ts lo respetan.
-- compatible: una columna nula y un disparador nuevos; la app anterior no los mira.
-- Vuelta atrás: drop trigger businesses_compa_mensajes_desde on businesses. La columna se queda.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

alter table businesses add column if not exists compa_mensajes_desde timestamptz;

create or replace function businesses_compa_mensajes_desde() returns trigger language plpgsql as $$
begin
  if new.category_id is distinct from old.category_id
     or (old.category_id = 'NEG-PRO' and (cardinality(old.subcategory_ids) = 0 or not old.subcategory_ids <@ new.subcategory_ids) and new.subcategory_ids is distinct from old.subcategory_ids) then
    new.compa_mensajes_desde := now();
  end if;
  return new;
end $$;
drop trigger if exists businesses_compa_mensajes_desde on businesses;
create trigger businesses_compa_mensajes_desde before update of category_id, subcategory_ids on businesses for each row execute function businesses_compa_mensajes_desde();

select tolatino_privilegios();
commit;
