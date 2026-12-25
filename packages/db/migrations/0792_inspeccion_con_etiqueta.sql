-- 0792 · 24 dic (permisos) · La inspección del estado y la de emisiones solo se venden con la etiqueta de inspector verificada, estado por estado.
--   Usa el motor de permisos que ya hay (0532, 0533 y 0690): los ocho sugeridos oficiales de «Inspección y emisiones» piden la clase `inspeccion_estado` y todo lector que ya mira el
--   permiso los oculta y los rechaza. No cambia permiso_vigente, articulo_permitido ni CONTROL_OK.
--   · Con qué se cumple: `inspector_estatal`, que es la etiqueta «Inspector autorizado por el estado» que el negocio declara y el equipo verifica (filter_values), o
--     `inspeccion_sin_programa`, en un estado donde se comprobó que no hay ni inspección ni emisiones. La regla 'US' pide la etiqueta en todo estado sin comprobar: es lo más seguro. Solo
--     Kansas entra sin programa (su Department of Revenue, Division of Vehicles, lo dice). Otro estado se agrega en Super Admin › Catálogo › Permisos por estado.
--   · Esas dos filas de `licenses` son una copia de la etiqueta: solo las escribe inspeccion_al_dia (la base), cuando cambian la etiqueta, lo declarado, la ciudad, los servicios o la regla.
--     La app no puede darlas por buenas. Nada se borra: la que deja de aplicar queda retirada. Las citas que ya existen no se tocan.
--   · Una inspección escrita a mano queda ligada al sugerido «Inspección estatal», y lo que vino de otro sugerido no se puede volver una: así ninguna queda fuera de la regla. Cuenta el servicio
--     que la incluye (por su nombre o por una de sus opciones) y todo lo que el taller guarda con el tipo «Inspección del estado», se llame como se llame. Lo que se llama parecido y es otra cosa
--     (antes de comprar, DOT de camiones, flotas, frenos, varios puntos, arreglos para pasarla) no entra.
--   · Lo que ya estaba: lo escrito a mano se liga; lo que vino de otro sugerido o iba como extra pasa a ser un servicio aparte, y el taller lo ve en su panel con lo que falta.
--   · En la cola del equipo sale el taller que la declaró (su licencia, por verificar) y también el que la ofrece sin haberla declarado (su negocio).
--   · Ninguna licencia queda sin fecha (1235 y 1236): estas dos llevan la de volver a comprobarla, a 12 meses en su ciudad (`recomprobar`). La etiqueta la comprueba otra vez el equipo:
--     al pasar esa fecha la inspección deja de salir. «Sin programa» no es un documento: la renueva el barrido (lib/licencias.ts) mientras la regla de ese estado siga encendida.
--
-- compatible: una columna con valor por defecto, dos licencias, dos reglas y disparadores; ninguna función existente cambia. La app anterior oculta lo mismo y dice «falta el permiso».
-- Vuelta atrás: `update service_templates set control = 'normal', license_need = null, control_reason = null where license_need = 'inspeccion_estado'` y quitar los disparadores que empiezan por `inspeccion_`.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

alter table licenses add column if not exists recomprobar boolean not null default false; -- la misma de la 1236, que va después en una base nueva
insert into license_kinds (key, category_id, title, can, cannot, issuer, registry_site, registry_url, number_label, sort, local_issuer) values
  ('inspector_estatal', 'NEG-AUTO', '{"es":"Inspector autorizado por el estado","en":"State-authorized inspector"}', '{"es":"Hacer la inspección del estado y la de emisiones.","en":"Do the state inspection and the emissions test."}', null,
   '{"es":"La autoridad de vehículos de tu estado","en":"Your state’s vehicle authority"}', 'usa.gov', 'https://www.usa.gov/state-motor-vehicle-services', '#', 30, false),
  ('inspeccion_sin_programa', 'NEG-AUTO', '{"es":"El estado no tiene programa de inspección","en":"The state has no inspection program"}', '{"es":"No se pide etiqueta en ese estado.","en":"No label is needed in that state."}', null,
   '{"es":"La autoridad de vehículos de tu estado","en":"Your state’s vehicle authority"}', 'usa.gov', 'https://www.usa.gov/state-motor-vehicle-services', '#', 31, false)
on conflict (key) do nothing;
delete from license_kind_categories where kind in ('inspector_estatal', 'inspeccion_sin_programa');

alter table license_rules drop constraint if exists license_rules_inspeccion_check;
alter table license_rules add constraint license_rules_inspeccion_check check (
  (license_class = 'inspeccion_estado') = (kind in ('inspector_estatal', 'inspeccion_sin_programa')) and not (kind = 'inspeccion_sin_programa' and scope = 'US'));
-- Un estado con fila propia es un estado comprobado: Pensilvania la pide (su autoridad de vehículos certifica los talleres) y Kansas no tiene programa. Los demás van por la de 'US'.
insert into license_rules (license_class, scope, kind) values ('inspeccion_estado', 'US', 'inspector_estatal'), ('inspeccion_estado', 'PA', 'inspector_estatal'), ('inspeccion_estado', 'KS', 'inspeccion_sin_programa') on conflict do nothing;

update service_templates set control = 'permiso', license_need = 'inspeccion_estado',
       control_reason = '{"es":"La inspección del estado y la de emisiones solo las hace un taller autorizado por su estado; se resuelve con la etiqueta de inspector que verifica To’Latino.","en":"Only a shop authorized by its state can do the state inspection and the emissions test; it is solved with the inspector label verified by To’Latino."}'
 where subcategory_id = 'NEG-AUTO-36' and svc_kind = 'insp' and (control, license_need) is distinct from ('permiso', 'inspeccion_estado');

-- ¿Es una inspección del estado o de emisiones? Todo lo que lleva el tipo «inspección» y, en los demás, los nombres que lo dicen, solos o junto a otra cosa. Primero se quita lo que solo la
-- nombra: lo que se hace para pasarla, lo de antes de la inspección, lo que dice que no la es y las piezas del sistema de emisiones.
create or replace function es_inspeccion_estado(p_kind text, p_es text, p_en text) returns boolean language sql immutable set search_path = public, pg_temp as $$
  with z as (select btrim(regexp_replace(lower(translate(coalesce(p_es, ''), 'áéíóúüÁÉÍÓÚÜ', 'aeiouuaeiouu')), '\s+', ' ', 'g')) as es, btrim(regexp_replace(lower(coalesce(p_en, '')), '\s+', ' ', 'g')) as en),
  n as (select
    btrim(regexp_replace(regexp_replace(regexp_replace(z.es,
      '\mpas(ar|e|a|o) (la |tu |su )?(re-?)?inspeccion(es)?( (estatal|anual|del estado|de emisiones|de seguridad))*|\mpre-?inspeccion(es)?( (estatal|anual|del estado|de emisiones))*', ' ', 'g'),
      '\mno (es|incluye|reemplaza|sustituye|cuenta como)( (la|una|tu))?( inspeccion)?( (estatal|del estado|anual|oficial|de emisiones|de seguridad))*', ' ', 'g'),
      '\m(sistemas?|reparacion|arreglos?|diag\w*|piezas|valvulas?|sensor(es)?) de (las )?emisiones', ' ', 'g')) as es,
    btrim(regexp_replace(regexp_replace(regexp_replace(z.en,
      '\mpass(es|ing)? (the |your |a )?((state|annual|emissions?|safety) )*(re-?)?inspections?|\mpre-?((state|annual) )?inspections?', ' ', 'g'),
      '\m(not|doesn.t include|doesn.t replace)( (include|replace))?( (the|a|an|your))?( (state|annual|official|emissions?|safety))* inspections?', ' ', 'g'),
      '\memissions? (systems?|repairs?|controls?|parts|sensors?|diag\w*)', ' ', 'g')) as en from z)
  select coalesce(p_kind, '') = 'insp'
      -- La dice del estado, con ese nombre.
      or n.es ~ ('\m(inspeccion|revision)(es)?\M.{0,30}\m(estatal(es)?|pa|pennsylvania|pensilvania|del estado(?! (del|general|actual|mecanico)\M| de (los|las|la|el|tus?|sus?|un|una|frenos|llantas|gomas|baterias?|motor|suspension|carros?|autos?|vehiculos?)\M))\M')
      or n.es ~ '\mestatal(es)?\M.{0,15}\m(re-?)?inspeccion'
      or n.en ~ '\m(state|pa|pennsylvania)( (?!of\M)[a-z]+){0,3} (re-?)?inspections?\M' or n.en ~ '\minspections? \(?(state|pa|pennsylvania)\M'
      or not (n.es ~ '\m(comprar|compra|dot|flotas?)\M' or n.en ~ '\m(purchase|buying|dot|fleets?)\M') and (
      -- La de emisiones.
         n.es ~ '\minspeccion(es)?\M.{0,25}\memision(es)?\M|\memisiones\M.{0,15}\minspeccion'
      or n.es ~ '\m(pruebas?|examen|test|control|revision|chequeo) de (las )?(emisiones|smog)\M' or n.es ~ '^(prueba|examen|test|control) de gases( de escape)?$'
      or n.es ~ '(^|[+/,&(] ?|\my )(las )?(emisiones|smog)( (test|check))?\)?$'
      or n.en ~ '\minspections?\M.{0,20}\memissions?\M|\memissions?\M.{0,20}\minspections?\M' or n.en ~ '\m(emissions?|smog)( and safety)? (test(s|ing)?|checks?|certificat\w+)\M' or n.en ~ '(^|[+/,&(] ?|\mand )(emissions?|smog)\)?$'
      -- La que termina en calcomanía, la anual y la de seguridad, dichas así a secas.
      or n.es ~ '\minspeccion(es)?\M.{0,20}\m(sticker|calcomania)s?\M|\m(sticker|calcomania|etiqueta)s? (de|para) (la )?(inspeccion|emisiones|pa)\M'
      or n.en ~ '\minspections?( and| with|,| ?\+| ?&)? (a )?stickers?\M'
      or n.es ~ '\m(re-?)?inspeccion(es)? (anual(es)?|de seguridad|obligatoria|oficial)( (anual|obligatoria|oficial))?( (del?|de tu|de su|para) (el )?(carros?|autos?|vehiculos?|motos?))?( ?[+/,&(.-]| (y|e|con|\d+)\M|$)'
      or n.en ~ '(^|[+/,&(] ?|\mand )((annual|yearly|safety|official) )+((vehicle|car|auto|motorcycle) )?inspections?( ?[+/,&(.-]| (and|with|\d+)\M|$)')
    from n
$$;
-- Lo mismo de un servicio entero: su tipo, su nombre o una de sus opciones.
create or replace function inspeccion_en_servicio(p_kind text, p_name jsonb, p_opts jsonb) returns boolean language sql immutable set search_path = public, pg_temp as $$
  select es_inspeccion_estado(p_kind, p_name->>'es', p_name->>'en') or exists (
    select 1 from jsonb_array_elements(case when jsonb_typeof(p_opts) = 'array' then p_opts else '[]' end) g, jsonb_array_elements(case when jsonb_typeof(g->'o') = 'array' then g->'o' else '[]' end) o
     where es_inspeccion_estado(null, o->'n'->>'es', o->'n'->>'en'))
$$;
create or replace function inspeccion_en_extras(p_attrs jsonb) returns boolean language sql immutable set search_path = public, pg_temp as $$
  select exists (select 1 from jsonb_array_elements(case when jsonb_typeof(p_attrs->'x') = 'array' then p_attrs->'x' else '[]' end) x where es_inspeccion_estado(null, x->'n'->>'es', x->'n'->>'en'))
$$;

-- La licencia de ESTE negocio al día con su etiqueta. Bloquea primero el negocio: dos cambios a la vez no se cruzan.
-- Corre con los permisos de quien la llama: los disparadores (de la base) sí pueden escribir esas filas; llamada desde fuera, no.
create or replace function inspeccion_al_dia(p_business text) returns void language plpgsql set search_path = public, pg_temp as $$
declare b record; quiere text; est text; l record; v_id bigint; sin_decir boolean := false; hasta date;
begin
  select x.id, x.status, x.city_id, x.category_id, x.subcategory_ids, (x.category_attrs->>'inspector_pide')::timestamptz as pide, 'inspector' = any (coalesce(x.filter_values, '{}')) as etiqueta, (x.category_attrs->'declarado'->>'inspector_pa')::boolean as declara, c.state
    into b from businesses x join cities c on c.id = x.city_id where x.id = p_business for no key update of x;
  if not found then return; end if;
  if b.category_id = 'NEG-AUTO' and (exists (select 1 from items i join service_templates t on t.id = i.template_id where i.business_id = b.id and i.removed_at is null and t.license_need = 'inspeccion_estado')
      or exists (select 1 from service_templates t where t.license_need = 'inspeccion_estado' and t.subcategory_id = any (coalesce(b.subcategory_ids, '{}')))) then
    if exists (select 1 from license_rules r where r.license_class = 'inspeccion_estado' and r.scope = b.state and r.kind = 'inspeccion_sin_programa' and r.status = 'on') then quiere := 'inspeccion_sin_programa'; est := 'valid';
    elsif b.etiqueta and coalesce(b.declara, true) then quiere := 'inspector_estatal'; est := 'valid';
    elsif b.declara then quiere := 'inspector_estatal'; est := 'review';
    -- La ofrece y no la ha declarado: no sale, y el equipo lo sabe.
    else sin_decir := b.status = 'active' and exists (select 1 from items i join service_templates t on t.id = i.template_id where i.business_id = b.id and i.removed_at is null and t.license_need = 'inspeccion_estado'); end if;
  end if;
  if sin_decir then
    -- El que alguien del equipo ya cerró no vuelve solo.
    insert into queue_items (queue, subject_kind, subject_id, business_id, city_id) select 'lic', 'business', b.id, b.id, b.city_id
      where not exists (select 1 from queue_items q where q.queue = 'lic' and q.subject_kind = 'business' and q.subject_id = b.id and q.decided_by is not null) on conflict do nothing;
  else update queue_items set status = 'decided', decision = 'withdrawn', reason = 'Ya la declaró o ya no la ofrece', decided_at = now() where queue = 'lic' and subject_kind = 'business' and subject_id = b.id and status = 'open'; end if;
  -- Lo que ya no aplica se retira, y su aviso en la cola se cierra. La etiqueta de inspector se va con su licencia: si vuelve a declararla o a ofrecerla, la comprueba otra vez el equipo.
  for l in update licenses set status = 'withdrawn', updated_at = now() where business_id = b.id and member_id is null and kind in ('inspector_estatal', 'inspeccion_sin_programa') and status <> 'withdrawn'
      and (quiere is null or kind <> quiere) returning id, kind loop
    if l.kind = 'inspector_estatal' then update businesses set filter_values = array_remove(filter_values, 'inspector'), updated_at = now() where id = b.id and 'inspector' = any (filter_values); end if;
    update queue_items set status = 'decided', decision = 'withdrawn', reason = 'Ya no la pide o no la declara', decided_at = now() where queue = 'lic' and subject_kind = 'license' and subject_id = l.id::text and status = 'open';
  end loop;
  if quiere is null then return; end if;
  hasta := case when est = 'valid' then (fecha_en_ciudad(b.city_id, now()) + interval '12 months')::date end; -- cuándo se vuelve a comprobar
  select id, status, state, checked_at into l from licenses where business_id = b.id and member_id is null and kind = quiere order by (status <> 'withdrawn') desc, id desc limit 1 for update;
  if not found then
    insert into licenses (business_id, kind, title, can, issuer, registry_url, status, city_id, source, state, verified_at, checked_at, expires_on, recomprobar, next_review)
      select b.id, k.key, k.title, '[]', k.issuer->>'es', k.registry_url, est, b.city_id, 'panel', b.state, case when est = 'valid' then now() end, case when est = 'valid' then now() end, hasta, hasta is not null, hasta from license_kinds k where k.key = quiere
      returning id into v_id;
  else
    v_id := l.id;
    -- Lo que el equipo ya buscó y no encontró no vuelve solo a la cola: vuelve cuando el negocio lo declara otra vez, después de esa respuesta.
    if l.status = 'not_found' and est = 'review' and coalesce(b.pide <= coalesce(l.checked_at, '-infinity'), true) then return; end if;
    -- Verificada y con su fecha pasada se queda como está: solo el equipo la vuelve a dar por buena.
    if l.status is distinct from est or l.state is distinct from b.state then
      update licenses set status = est, city_id = b.city_id, state = b.state, biz_reason = null, status_reason = null, updated_at = now(),
             verified_at = case when est = 'valid' then now() end, checked_at = case when est = 'valid' then now() else checked_at end,
             expires_on = hasta, recomprobar = hasta is not null, next_review = hasta where id = v_id;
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
  if inspeccion_en_extras(new.svc_attrs) then
    raise exception 'La inspección del estado va como un servicio aparte, no como extra.' using errcode = 'check_violation', hint = 'inspeccion_aparte';
  end if;
  if not inspeccion_en_servicio(new.svc_kind, new.name, new.svc_opts) then return new; end if;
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
create trigger inspeccion_ligar_cambio before update of name, svc_kind, svc_attrs, svc_opts, template_id, module on items for each row
  when (new.module = 'svc' and (new.name, new.svc_kind, new.svc_attrs->'x', new.svc_opts, new.template_id, new.module) is distinct from (old.name, old.svc_kind, old.svc_attrs->'x', old.svc_opts, old.template_id, old.module)) execute function inspeccion_ligar();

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
  when ((new.category_id = 'NEG-AUTO' or old.category_id = 'NEG-AUTO') and (new.status, new.city_id, new.category_id, new.subcategory_ids, coalesce('inspector' = any (new.filter_values), false), new.category_attrs->'declarado'->'inspector_pa', new.category_attrs->'inspector_pide')
     is distinct from (old.status, old.city_id, old.category_id, old.subcategory_ids, coalesce('inspector' = any (old.filter_values), false), old.category_attrs->'declarado'->'inspector_pa', old.category_attrs->'inspector_pide')) execute function inspeccion_de_negocio();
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

-- Lo que ya está. Lo que iba como extra, y el servicio que vino de otro sugerido y es una inspección, pasan a ser un servicio propio ligado a la regla: el taller lo ve en su panel con lo que
-- falta, y al verificarse su etiqueta se vende. El de antes queda retirado (sus citas y su historia siguen). El que era un extra nace sin publicar: su precio era el de un extra.
do $$
declare i record; x jsonb; limpio jsonb; es boolean; v_tpl bigint := (select t.id from service_templates t where t.subcategory_id = 'NEG-AUTO-36' and t.license_need = 'inspeccion_estado' order by t.sort, t.id limit 1);
begin
  if v_tpl is null then return; end if;
  for i in select z.*, t.license_need as pide from items z join businesses b on b.id = z.business_id left join service_templates t on t.id = z.template_id
            where b.category_id = 'NEG-AUTO' and z.module = 'svc' and z.removed_at is null
              and (inspeccion_en_extras(z.svc_attrs) or (z.template_id is not null and t.license_need is distinct from 'inspeccion_estado' and inspeccion_en_servicio(z.svc_kind, z.name, z.svc_opts))) order by z.id for update of z loop
    limpio := i.svc_attrs;
    if inspeccion_en_extras(i.svc_attrs) then
      select coalesce(jsonb_agg(e order by o) filter (where not es_inspeccion_estado(null, e->'n'->>'es', e->'n'->>'en')), '[]') into x from jsonb_array_elements(i.svc_attrs->'x') with ordinality y(e, o);
      limpio := jsonb_set(i.svc_attrs, '{x}', x);
      insert into items (business_id, module, section_id, name, price_cents, svc_kind, duration_min, svc_attrs, sell, status, sort, template_id)
        select i.business_id, 'svc', i.section_id, e->'n', greatest(coalesce((e->>'p')::int, 0), 0), 'insp', greatest(coalesce((e->>'m')::int, 0), 15), case when i.svc_attrs ? 'w' then jsonb_build_object('w', i.svc_attrs->'w') else '{}' end, false, 'live', i.sort, v_tpl
          from jsonb_array_elements(i.svc_attrs->'x') e where es_inspeccion_estado(null, e->'n'->>'es', e->'n'->>'en');
    end if;
    es := i.template_id is not null and i.pide is distinct from 'inspeccion_estado' and inspeccion_en_servicio(i.svc_kind, i.name, i.svc_opts);
    if es then
      insert into items (business_id, module, section_id, name, descr, price_cents, price_from, photos, svc_kind, duration_min, buffer_min, svc_attrs, svc_opts, sell, status, hidden_reason, sort, is_free, template_id)
        values (i.business_id, 'svc', i.section_id, i.name, i.descr, i.price_cents, i.price_from, i.photos, i.svc_kind, i.duration_min, i.buffer_min, limpio, i.svc_opts, i.sell, i.status, i.hidden_reason, i.sort, i.is_free, v_tpl);
      update items set removed_at = now(), sell = false, updated_at = now() where id = i.id;
    else update items set svc_attrs = limpio, updated_at = now() where id = i.id; end if;
  end loop;
end $$;
update items i set template_id = (select t.id from service_templates t where t.subcategory_id = 'NEG-AUTO-36' and t.license_need = 'inspeccion_estado' order by t.sort, t.id limit 1)
  from businesses b where b.id = i.business_id and b.category_id = 'NEG-AUTO' and i.module = 'svc' and i.template_id is null and i.removed_at is null and inspeccion_en_servicio(i.svc_kind, i.name, i.svc_opts);
select inspeccion_al_dia(b.id) from businesses b where b.category_id = 'NEG-AUTO';

select tolatino_privilegios();
commit;
