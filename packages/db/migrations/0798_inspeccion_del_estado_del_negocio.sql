-- 0798 · 25 dic · DG (carril PAÍS) · La etiqueta de inspector (0792) es del estado del NEGOCIO, el de su dirección comprobada (estado_negocio, 0782), no el de su ciudad: es el que usan las demás reglas de
--   permisos. Un taller de un estado que figura en una ciudad de otro cumplía la regla equivocada: no salía con su etiqueta, o se le pedía donde no hace falta.
--   Es la 0792 con ese cambio y nada más (guardián inspeccionConEtiqueta lo compara). Al cambiar el estado de su dirección, la etiqueta se quita y se pide otra vez, como al cambiar de ciudad.
-- compatible: mientras el estado del negocio sea el de su ciudad (hoy, todos), da lo mismo. Vuelta atrás: esas funciones y disparadores de la 0792. Repetible.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

create or replace function inspeccion_al_dia(p_business text) returns void language plpgsql set search_path = public, pg_temp as $$
declare b record; quiere text; est text; l record; v_id bigint; sin_decir boolean := false; hasta date;
begin
  select x.id, x.status, x.city_id, x.category_id, x.subcategory_ids, (x.category_attrs->>'inspector_pide')::timestamptz as pide, 'inspector' = any (coalesce(x.filter_values, '{}')) as etiqueta, (x.category_attrs->'declarado'->>'inspector_pa')::boolean as declara, estado_negocio(x.id) as state
    into b from businesses x where x.id = p_business for no key update of x;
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

create or replace function inspeccion_de_regla() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform inspeccion_al_dia(b.id) from (select x.id from businesses x where x.category_id = 'NEG-AUTO' and (new.scope = 'US' or estado_negocio(x.id) = new.scope) order by x.id) b;
  return null;
end $$;

create or replace function inspeccion_otro_estado() returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  if coalesce(new.state, (select state from cities where id = new.city_id)) is distinct from coalesce(old.state, (select state from cities where id = old.city_id)) then new.filter_values := array_remove(new.filter_values, 'inspector'); end if;
  return new;
end $$;
drop trigger if exists inspeccion_otro_estado on businesses;
create trigger inspeccion_otro_estado before update of city_id, state on businesses for each row
  when ((new.city_id, new.state) is distinct from (old.city_id, old.state) and new.category_id = 'NEG-AUTO' and 'inspector' = any (new.filter_values)) execute function inspeccion_otro_estado();
drop trigger if exists inspeccion_negocio on businesses;
create trigger inspeccion_negocio after update on businesses for each row
  when ((new.category_id = 'NEG-AUTO' or old.category_id = 'NEG-AUTO') and (new.status, new.city_id, new.state, new.category_id, new.subcategory_ids, coalesce('inspector' = any (new.filter_values), false), new.category_attrs->'declarado'->'inspector_pa', new.category_attrs->'inspector_pide')
     is distinct from (old.status, old.city_id, old.state, old.category_id, old.subcategory_ids, coalesce('inspector' = any (old.filter_values), false), old.category_attrs->'declarado'->'inspector_pa', old.category_attrs->'inspector_pide')) execute function inspeccion_de_negocio();

revoke all on function inspeccion_al_dia(text), inspeccion_de_regla() from public;
select inspeccion_al_dia(b.id) from businesses b where b.category_id = 'NEG-AUTO' and b.state is not null;

select tolatino_privilegios();
commit;
