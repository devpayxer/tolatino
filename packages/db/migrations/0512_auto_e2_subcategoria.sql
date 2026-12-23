-- 0512 · 21 dic · Auto, mandato E (E-2, cambios 7, 12, 13 y 21 de la revisión de docs/diseno/plan/auto-e.md): de qué subcategoría es cada solicitud.
--   · service_requests.subcategory_id: la escribe la BASE al crear la solicitud (trigger antes de insertar), a partir del servicio de origen
--     (form.origen → items → su subcategoría o la de su plantilla) en pq, pz y tr; en una urgencia de Auto, del tipo de auxilio (form.ek, la misma
--     lista que EMER_AUTO de lib/solicitudes.ts); en un pre-estimado, del servicio de su destino (trigger al insertar el destino). Nula = «Sin
--     subcategoría» (la analítica y CatalogoSub la muestran como fila propia). Nadie la edita a mano. Se rellena lo que ya existe.
--   · item_subcategoria(item): la subcategoría de un servicio (la suya o la de su plantilla). La usan la analítica (citas por details.svcId),
--     Transacciones y este trigger: una sola regla.
--   · ana_auto_min (Configuración › Hogar y Auto): el mínimo de casos para que la Analítica muestre una cifra por subcategoría (regla 4 del plan).
-- Los índices van aparte, concurrentes (0513 por subcategoría, 0514 la vista «Sin respuesta» de la cola).
-- compatible: columna nueva que la app anterior no lee ni escribe (la llena la base); función, clave y lecturas nuevas. Vuelta atrás: la app anterior la ignora.
-- Nada se borra.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '5min';

alter table service_requests add column if not exists subcategory_id text;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'service_requests_subcategory_fk') then
    alter table service_requests add constraint service_requests_subcategory_fk foreign key (subcategory_id) references subcategories (id) not valid;
  end if;
end $$;

create or replace function item_subcategoria(i bigint) returns text language sql stable as $$
  select coalesce(x.subcategory_id, t.subcategory_id) from items x left join service_templates t on t.id = x.template_id where x.id = i
$$;

-- La urgencia de Auto: su tipo de auxilio dice la subcategoría (u:corr = auxilio en carretera; lo atiende también una de baterías, pero se cuenta en una).
create or replace function em_auto_subcategoria(ek text) returns text language sql immutable as $$
  select case ek when 'u:grua' then 'NEG-AUTO-34' when 'u:ponch' then 'NEG-AUTO-35' when 'u:gas' then 'NEG-AUTO-35' when 'u:corr' then 'NEG-AUTO-35'
                 when 'u:llave' then 'NEG-AUTO-33' end
$$;

create or replace function service_requests_subcategoria() returns trigger language plpgsql as $$
begin
  new.subcategory_id := null; -- la decide la base, nunca lo que llega en el insert
  if new.rubro = 'auto' then
    if coalesce(new.form->>'origen', '') ~ '^\d{1,18}$' then new.subcategory_id := item_subcategoria((new.form->>'origen')::bigint);
    elsif new.mode = 'em' then new.subcategory_id := em_auto_subcategoria(new.form->>'ek');
    end if;
  end if;
  return new;
end $$;
drop trigger if exists service_requests_subcategoria on service_requests;
create trigger service_requests_subcategoria before insert on service_requests for each row execute function service_requests_subcategoria();

-- El pre-estimado no lleva origen en form: su servicio es el del destino.
create or replace function request_targets_subcategoria() returns trigger language plpgsql as $$
begin
  if new.item_id is not null then
    update service_requests set subcategory_id = item_subcategoria(new.item_id)
     where id = new.request_id and mode = 'pre' and rubro = 'auto' and subcategory_id is null;
  end if;
  return new;
end $$;
drop trigger if exists request_targets_subcategoria on request_targets;
create trigger request_targets_subcategoria after insert on request_targets for each row execute function request_targets_subcategoria();

-- Lo que ya existe.
update service_requests r set subcategory_id = item_subcategoria((r.form->>'origen')::bigint)
 where r.rubro = 'auto' and r.subcategory_id is null and coalesce(r.form->>'origen', '') ~ '^\d{1,18}$';
update service_requests r set subcategory_id = em_auto_subcategoria(r.form->>'ek') where r.rubro = 'auto' and r.subcategory_id is null and r.mode = 'em';
update service_requests r set subcategory_id = (select item_subcategoria(t.item_id) from request_targets t where t.request_id = r.id and t.item_id is not null order by t.sort, t.id limit 1)
 where r.rubro = 'auto' and r.subcategory_id is null and r.mode = 'pre';

insert into config_keys (key, min, max, def, unit, section, label, help, editable, bloqueo, edit_in, sort) values
  ('ana_auto_min', 3, 50, 5, '{"es":"casos","en":"cases"}', 'hogar_auto', '{"es":"Analítica de Auto · mínimo de casos por cifra","en":"Auto analytics · minimum cases per figure"}',
    '{"es":"Una cifra por subcategoría con menos casos no se muestra (podría señalar a una persona). Tampoco la que permitiría deducirla.","en":"A per-subcategory figure with fewer cases is not shown (it could point to one person). Nor one that would let you work it out."}', true, null, null, 51)
on conflict (key) do nothing;

-- Lo que lee Analítica › Auto por subcategoría con el rol de solo lectura (packages/db/lectura.json; guardián lecturaSoloAnalitica): los nombres y
-- familias de las subcategorías y las plantillas; de los destinos, solo el negocio y la hora de la respuesta (nunca answered_by).
grant select on subcategories, subcategory_profiles, service_templates to tolatino_lectura;
grant select (request_id, business_id, answered_at) on request_targets to tolatino_lectura;

select tolatino_privilegios();
commit;
