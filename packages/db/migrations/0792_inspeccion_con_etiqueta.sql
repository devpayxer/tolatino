-- 0792 · 24 dic (permisos) · La inspección del estado y la de emisiones solo se venden con la etiqueta de inspector verificada, estado por estado.
--   Usa el motor de permisos que ya hay (0532, 0533 y 0690): los ocho sugeridos oficiales de «Inspección y emisiones» piden la clase `inspeccion_estado` y todo lector que ya mira el
--   permiso los oculta y los rechaza. No cambia permiso_vigente, articulo_permitido ni CONTROL_OK.
--   · Con qué se cumple: `inspector_estatal`, que es la etiqueta «Inspector autorizado por el estado» que el negocio declara y el equipo verifica (filter_values), o
--     `inspeccion_sin_programa`, en un estado donde se comprobó que no hay ni inspección ni emisiones. La regla 'US' pide la etiqueta en todo estado sin comprobar: es lo más seguro. Solo
--     Kansas entra sin programa (su Department of Revenue, Division of Vehicles, lo dice). Otro estado se agrega en Super Admin › Catálogo › Permisos por estado.
--   · Esas dos filas de `licenses` son una copia de la etiqueta: solo las escribe inspeccion_al_dia (la base), cuando cambian la etiqueta, lo declarado, la ciudad, los servicios o la regla.
--     La app no puede darlas por buenas. Nada se borra: la que deja de aplicar queda retirada. Las citas que ya existen no se tocan.
--   · Una inspección escrita a mano queda ligada al sugerido «Inspección estatal», y lo que vino de otro sugerido no se puede volver una: así ninguna queda fuera de la regla. Lo que se llama
--     parecido y es otra cosa (antes de comprar, DOT de camiones, flotas, frenos, varios puntos) no entra.
--   · license_kinds.no_vence: la que no lleva fecha de vencimiento (la etiqueta la quita el equipo).
--
-- compatible: una columna con valor por defecto, dos licencias, dos reglas y disparadores; ninguna función existente cambia. La app anterior oculta lo mismo y dice «falta el permiso».
-- Vuelta atrás: `update service_templates set control = 'normal', license_need = null, control_reason = null where license_need = 'inspeccion_estado'` y quitar los disparadores que empiezan por `inspeccion_`.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

alter table license_kinds add column if not exists no_vence boolean not null default false;
insert into license_kinds (key, category_id, title, can, cannot, issuer, registry_site, registry_url, number_label, sort, local_issuer, no_vence) values
  ('inspector_estatal', 'NEG-AUTO', '{"es":"Inspector autorizado por el estado","en":"State-authorized inspector"}', '{"es":"Hacer la inspección del estado y la de emisiones.","en":"Do the state inspection and the emissions test."}', null,
   '{"es":"La autoridad de vehículos de tu estado","en":"Your state’s vehicle authority"}', 'usa.gov', 'https://www.usa.gov/state-motor-vehicle-services', '#', 30, false, true),
  ('inspeccion_sin_programa', 'NEG-AUTO', '{"es":"El estado no tiene programa de inspección","en":"The state has no inspection program"}', '{"es":"No se pide etiqueta en ese estado.","en":"No label is needed in that state."}', null,
   '{"es":"La autoridad de vehículos de tu estado","en":"Your state’s vehicle authority"}', 'usa.gov', 'https://www.usa.gov/state-motor-vehicle-services', '#', 31, false, true)
on conflict (key) do nothing;
delete from license_kind_categories where kind in ('inspector_estatal', 'inspeccion_sin_programa');

alter table license_rules drop constraint if exists license_rules_inspeccion_check;
alter table license_rules add constraint license_rules_inspeccion_check check (
  (license_class = 'inspeccion_estado') = (kind in ('inspector_estatal', 'inspeccion_sin_programa')) and not (kind = 'inspeccion_sin_programa' and scope = 'US'));
insert into license_rules (license_class, scope, kind) values ('inspeccion_estado', 'US', 'inspector_estatal'), ('inspeccion_estado', 'KS', 'inspeccion_sin_programa') on conflict do nothing;

update service_templates set control = 'permiso', license_need = 'inspeccion_estado',
       control_reason = '{"es":"La inspección del estado y la de emisiones solo las hace un taller autorizado por su estado; se resuelve con la etiqueta de inspector que verifica To’Latino.","en":"Only a shop authorized by its state can do the state inspection and the emissions test; it is solved with the inspector label verified by To’Latino."}'
 where subcategory_id = 'NEG-AUTO-36' and svc_kind = 'insp' and (control, license_need) is distinct from ('permiso', 'inspeccion_estado');

-- ¿Este nombre es el de una inspección del estado o de emisiones? Solo nombres claros, o una inspección con el tipo «inspección» que elige el taller.
create or replace function es_inspeccion_estado(p_kind text, p_es text, p_en text) returns boolean language sql immutable set search_path = public, pg_temp as $$
  with n as (select btrim(regexp_replace(lower(translate(coalesce(p_es, ''), 'áéíóúüÁÉÍÓÚÜ', 'aeiouuaeiouu')), '\s+', ' ', 'g')) as es, btrim(regexp_replace(lower(coalesce(p_en, '')), '\s+', ' ', 'g')) as en)
  select not (n.es ~ '\m(comprar|compra|dot|flotas?)\M' or n.es ~ '^pre-?inspeccion' or n.en ~ '\m(purchase|buying|dot|fleets?)\M' or n.en ~ '^pre-?inspection')
     and ((coalesce(p_kind, '') = 'insp' and (n.es ~ '(inspecci|emision|smog|calcomania|sticker)' or n.en ~ '(inspection|emission|smog|sticker)') and n.es !~ '^revision')
       or n.es ~ '^(la |nueva )?revision(es)?\M.*\m(estatal(es)?|del estado|de (las )?emisiones)\M'
       or n.es ~ '^(la |nueva |sticker de |calcomania de |etiqueta de )?(re-?)?inspeccion(es)?\M.*(\m(estatal(es)?|del estado|pa|pennsylvania|pensilvania)\M|(\my|\mcon|\+|/) ?(las )?emisiones\M)'
       or n.es ~ '^(pruebas?|examen|test|inspeccion|control) de (las )?(emisiones|gases|smog)\M' or n.es ~ '^(emisiones|smog)( test| check)?$'
       or n.en ~ '^(annual |new |re-?)?((pa|pennsylvania) )?(state|pa|pennsylvania)( vehicle| safety| auto)* (re-?)?inspections?\M' or n.en ~ '^(emissions?|smog)( and safety)?( test(ing)?| inspections?| checks?)?$')
    from n
$$;

-- La licencia de ESTE negocio al día con su etiqueta. Bloquea primero el negocio: dos cambios a la vez no se cruzan.
-- Corre con los permisos de quien la llama: los disparadores (de la base) sí pueden escribir esas filas; llamada desde fuera, no.
create or replace function inspeccion_al_dia(p_business text) returns void language plpgsql set search_path = public, pg_temp as $$
declare b record; quiere text; est text; l record; v_id bigint;
begin
  select x.id, x.city_id, x.category_id, x.subcategory_ids, 'inspector' = any (coalesce(x.filter_values, '{}')) as etiqueta, (x.category_attrs->'declarado'->>'inspector_pa')::boolean as declara, c.state
    into b from businesses x join cities c on c.id = x.city_id where x.id = p_business for no key update of x;
  if not found then return; end if;
  if b.category_id = 'NEG-AUTO' and (exists (select 1 from items i join service_templates t on t.id = i.template_id where i.business_id = b.id and i.removed_at is null and t.license_need = 'inspeccion_estado')
      or exists (select 1 from service_templates t where t.license_need = 'inspeccion_estado' and t.subcategory_id = any (coalesce(b.subcategory_ids, '{}')))) then
    if exists (select 1 from license_rules r where r.license_class = 'inspeccion_estado' and r.scope = b.state and r.kind = 'inspeccion_sin_programa' and r.status = 'on') then quiere := 'inspeccion_sin_programa'; est := 'valid';
    elsif b.etiqueta and coalesce(b.declara, true) then quiere := 'inspector_estatal'; est := 'valid';
    elsif b.declara then quiere := 'inspector_estatal'; est := 'review'; end if;
  end if;
  -- Lo que ya no aplica se retira, y su aviso en la cola se cierra.
  for l in update licenses set status = 'withdrawn', updated_at = now() where business_id = b.id and member_id is null and kind in ('inspector_estatal', 'inspeccion_sin_programa') and status <> 'withdrawn'
      and (quiere is null or kind <> quiere) returning id loop
    update queue_items set status = 'decided', decision = 'withdrawn', reason = 'Ya no la pide o no la declara', decided_at = now() where queue = 'lic' and subject_kind = 'license' and subject_id = l.id::text and status = 'open';
  end loop;
  if quiere is null then return; end if;
  select id, status, state into l from licenses where business_id = b.id and member_id is null and kind = quiere order by (status <> 'withdrawn') desc, id desc limit 1 for update;
  if not found then
    insert into licenses (business_id, kind, title, can, issuer, registry_url, status, city_id, source, state, verified_at, checked_at)
      select b.id, k.key, k.title, '[]', k.issuer->>'es', k.registry_url, est, b.city_id, 'panel', b.state, case when est = 'valid' then now() end, case when est = 'valid' then now() end from license_kinds k where k.key = quiere
      returning id into v_id;
  else
    v_id := l.id;
    -- Lo que el equipo ya buscó y no encontró no vuelve solo a la cola: el negocio lo quita y lo declara otra vez.
    if l.status = 'not_found' and est = 'review' then return; end if;
    if l.status is distinct from est or l.state is distinct from b.state then
      update licenses set status = est, city_id = b.city_id, state = b.state, biz_reason = null, status_reason = null, updated_at = now(),
             verified_at = case when est = 'valid' then now() end, checked_at = case when est = 'valid' then now() else checked_at end where id = v_id;
    end if;
  end if;
  if est = 'review' then insert into queue_items (queue, subject_kind, subject_id, business_id, city_id) values ('lic', 'license', v_id::text, b.id, b.city_id) on conflict do nothing;
  else update queue_items set status = 'decided', decision = 'valid', reason = 'La etiqueta quedó verificada', decided_at = now() where queue = 'lic' and subject_kind = 'license' and subject_id = v_id::text and status = 'open'; end if;
end $$;

-- Los servicios: el escrito a mano se liga a su sugerido; el que vino de otro no se vuelve inspección.
create or replace function inspeccion_ligar() returns trigger language plpgsql set search_path = public, pg_temp as $$
declare v_tpl bigint;
begin
  if not exists (select 1 from businesses b where b.id = new.business_id and b.category_id = 'NEG-AUTO') then return new; end if;
  if exists (select 1 from jsonb_array_elements(case when jsonb_typeof(new.svc_attrs->'x') = 'array' then new.svc_attrs->'x' else '[]' end) x where es_inspeccion_estado(null, x->'n'->>'es', x->'n'->>'en')) then
    raise exception 'La inspección del estado va como un servicio aparte, no como extra.' using errcode = 'check_violation', hint = 'inspeccion_aparte';
  end if;
  if not es_inspeccion_estado(new.svc_kind, new.name->>'es', new.name->>'en') then return new; end if;
  if new.template_id is null then
    select t.id into v_tpl from service_templates t where t.subcategory_id = 'NEG-AUTO-36' and t.license_need = 'inspeccion_estado' order by t.sort, t.id limit 1;
    new.template_id := v_tpl;
  elsif not exists (select 1 from service_templates t where t.id = new.template_id and t.license_need = 'inspeccion_estado') then
    raise exception 'Un servicio que vino de otro sugerido no se vuelve una inspección del estado.' using errcode = 'check_violation', hint = 'inspeccion_aparte';
  end if;
  return new;
end $$;
drop trigger if exists inspeccion_ligar_nuevo on items;
create trigger inspeccion_ligar_nuevo before insert on items for each row when (new.module = 'svc') execute function inspeccion_ligar();
drop trigger if exists inspeccion_ligar_cambio on items;
create trigger inspeccion_ligar_cambio before update of name, svc_kind, svc_attrs, template_id, module on items for each row
  when (new.module = 'svc' and (new.name, new.svc_kind, new.svc_attrs->'x', new.template_id, new.module) is distinct from (old.name, old.svc_kind, old.svc_attrs->'x', old.template_id, old.module)) execute function inspeccion_ligar();

create or replace function inspeccion_de_items() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if exists (select 1 from service_templates t where t.id = new.template_id and t.license_need = 'inspeccion_estado') then perform inspeccion_al_dia(new.business_id); end if;
  return null;
end $$;
drop trigger if exists inspeccion_items_nuevo on items;
create trigger inspeccion_items_nuevo after insert on items for each row when (new.template_id is not null and new.module = 'svc') execute function inspeccion_de_items();
drop trigger if exists inspeccion_items_cambio on items;
create trigger inspeccion_items_cambio after update of template_id, removed_at on items for each row
  when (new.template_id is not null and new.module = 'svc' and (new.template_id, new.removed_at is null) is distinct from (old.template_id, old.removed_at is null)) execute function inspeccion_de_items();

-- El negocio: la etiqueta es del estado donde se comprobó; al pasar a otro se quita y se pide otra vez.
create or replace function inspeccion_otro_estado() returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  if (select state from cities where id = new.city_id) is distinct from (select state from cities where id = old.city_id) then new.filter_values := array_remove(new.filter_values, 'inspector'); end if;
  return new;
end $$;
drop trigger if exists inspeccion_otro_estado on businesses;
create trigger inspeccion_otro_estado before update of city_id on businesses for each row
  when (new.city_id is distinct from old.city_id and new.category_id = 'NEG-AUTO' and 'inspector' = any (new.filter_values)) execute function inspeccion_otro_estado();
create or replace function inspeccion_de_negocio() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$ begin perform inspeccion_al_dia(new.id); return null; end $$;
drop trigger if exists inspeccion_negocio on businesses;
create trigger inspeccion_negocio after update on businesses for each row
  when ((new.category_id = 'NEG-AUTO' or old.category_id = 'NEG-AUTO') and (new.city_id, new.category_id, new.subcategory_ids, coalesce('inspector' = any (new.filter_values), false), new.category_attrs->'declarado'->'inspector_pa')
     is distinct from (old.city_id, old.category_id, old.subcategory_ids, coalesce('inspector' = any (old.filter_values), false), old.category_attrs->'declarado'->'inspector_pa')) execute function inspeccion_de_negocio();
drop trigger if exists inspeccion_negocio_nuevo on businesses;
create trigger inspeccion_negocio_nuevo after insert on businesses for each row when (new.category_id = 'NEG-AUTO') execute function inspeccion_de_negocio();

-- La regla: al encenderla, apagarla o agregar un estado, se ponen al día los talleres de ese estado.
create or replace function inspeccion_de_regla() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform inspeccion_al_dia(b.id) from (select x.id from businesses x join cities c on c.id = x.city_id where x.category_id = 'NEG-AUTO' and (new.scope = 'US' or c.state = new.scope) order by x.id) b;
  return null;
end $$;
drop trigger if exists inspeccion_regla on license_rules;
create trigger inspeccion_regla after insert or update on license_rules for each row when (new.license_class = 'inspeccion_estado') execute function inspeccion_de_regla();

-- Las dos filas las pone solo la base. La app puede decir «no aparece», nunca darla por buena, crearla ni cambiarla de negocio.
create or replace function inspeccion_solo_la_base() returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  if pg_has_role(current_user, (select c.relowner from pg_class c where c.oid = 'licenses'::regclass), 'member') then return new; end if;
  if tg_op = 'UPDATE' and old.kind = new.kind and old.business_id = new.business_id and old.member_id is not distinct from new.member_id and new.status in (old.status, 'not_found') then return new; end if;
  raise exception 'Esta licencia sale de la etiqueta que verifica el equipo.' using errcode = 'check_violation', hint = 'inspeccion_etiqueta';
end $$;
drop trigger if exists inspeccion_solo_la_base on licenses;
create trigger inspeccion_solo_la_base before insert or update on licenses for each row when (new.kind in ('inspector_estatal', 'inspeccion_sin_programa')) execute function inspeccion_solo_la_base();

revoke all on function inspeccion_al_dia(text), inspeccion_de_items(), inspeccion_de_negocio(), inspeccion_de_regla() from public;

-- Lo que ya está: las inspecciones escritas a mano se ligan y cada taller queda al día.
update items i set template_id = (select t.id from service_templates t where t.subcategory_id = 'NEG-AUTO-36' and t.license_need = 'inspeccion_estado' order by t.sort, t.id limit 1)
  from businesses b where b.id = i.business_id and b.category_id = 'NEG-AUTO' and i.module = 'svc' and i.template_id is null and es_inspeccion_estado(i.svc_kind, i.name->>'es', i.name->>'en');
select inspeccion_al_dia(b.id) from businesses b where b.category_id = 'NEG-AUTO';

select tolatino_privilegios();
commit;
