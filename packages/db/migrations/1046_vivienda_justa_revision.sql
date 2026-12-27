-- 1046 · 23 dic · Bienes Raíces, Br-2 · Lo que pidió la segunda revisión (bienes-raices-completa.md §5 y §7):
--   · Un reporte «Creo que me discriminaron» cuenta como un caso del negocio del que habla: quien trabaja en To'Latino y además es de ese negocio no lo ve ni lo toca
--     (vivienda_reportado, vivienda_oculta_a, caso_partes).
--   · Mientras el reporte siga abierto no se vacía nada de él: ni el caso ni la cuenta de quien lo hizo (soporte_purgar_casos, vivienda_reporto, vivienda_retenida).
--   · Más textos por revisar: la respuesta a un comentario de Novedades, el rol y las especialidades de cada persona del equipo, y el nombre de un día especial.
--   · Una frase nueva vuelve a marcar TODOS los textos, también los que el repaso tiene en la mano: espera a que termine.
--
-- compatible: funciones con la misma forma y disparadores nuevos; la app anterior sigue igual.
-- Vuelta atrás: las funciones de 0455, 1041 y 1043. Repetible; nada se borra.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '2min';

create or replace function vivienda_reportado(p_case bigint) returns text language sql stable security definer set search_path = public, pg_temp as $$
  select h.business_id from housing_reports h where h.case_id = p_case
$$;
-- De qué negocios es una persona para no enseñarle un reporte: los suyos y también donde solo trabaja, sin acceso al panel (puede ser la persona señalada).
create or replace function vivienda_sus_negocios(p_staff uuid) returns text[] language sql stable security definer set search_path = public, pg_temp as $$
  select sus_negocios(p_staff) || array(select m.business_id from business_members m
    where m.user_id in (select x::uuid from unnest(sus_cuentas(cuenta_que_queda(p_staff))) x) and m.status in ('active', 'invited', 'requested'))
$$;
revoke execute on function vivienda_sus_negocios(uuid) from public;
grant execute on function vivienda_sus_negocios(uuid) to tolatino_app;
create or replace function vivienda_oculta_a(p_case bigint, p_staff uuid) returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from housing_reports h where h.case_id = p_case and h.business_id = any (coalesce((select vivienda_sus_negocios(p_staff)), '{}'::text[])))
$$;
create or replace function vivienda_reporto(p_user uuid) returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from support_cases c join housing_reports h on h.case_id = c.id where c.user_id = p_user and c.status not in ('resolved', 'merged'))
$$;
create or replace function vivienda_retenida(p_business text, p_user uuid) returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from housing_reports h join support_cases c on c.id = h.case_id where h.business_id = p_business and c.user_id = p_user and c.status not in ('resolved', 'merged'))
$$;
-- El tope de una persona: su caso abierto sobre ese negocio (uno a la vez) y cuántos reportes lleva hoy.
create or replace function vivienda_tope(p_user uuid, p_business text) returns table (num text, hoy int) language sql stable security definer set search_path = public, pg_temp as $$
  select max(c.number) filter (where h.business_id = p_business and c.status not in ('resolved', 'merged')), count(*) filter (where h.created_at > now() - interval '1 day')::int
    from housing_reports h join support_cases c on c.id = h.case_id where c.user_id = p_user
$$;
revoke execute on function vivienda_tope(uuid, text) from public;
grant execute on function vivienda_tope(uuid, text) to tolatino_app;
revoke execute on function vivienda_reportado(bigint), vivienda_oculta_a(bigint, uuid), vivienda_reporto(uuid), vivienda_retenida(text, uuid) from public;
grant execute on function vivienda_reportado(bigint), vivienda_oculta_a(bigint, uuid), vivienda_reporto(uuid), vivienda_retenida(text, uuid) to tolatino_app;

create or replace function caso_partes(qid bigint, out cuentas uuid[], out negocios text[], out desconocido boolean) language plpgsql stable security definer set search_path = public, pg_temp as $$
declare q record; x record; y record;
begin
  perform acceso_exigir_ve_todo('caso_partes'); -- Colas: la persona del equipo declarada (o el sistema)
  cuentas := '{}'; negocios := '{}'; desconocido := false;
  select id, subject_kind, subject_id, business_id into q from queue_items where id = qid;
  if not found then return; end if;
  if q.business_id is not null then negocios := negocios || q.business_id; end if;
  case q.subject_kind
    when 'user' then cuentas := cuentas || uuid_o_nulo(q.subject_id);
    when 'business' then negocios := negocios || q.subject_id;
    when 'appeal' then
      select a.user_id, a.sanctioned_by, a.target_kind, a.target_id into x from appeals a where a.id = entero_o_nulo(q.subject_id);
      cuentas := cuentas || x.user_id || x.sanctioned_by;
      -- El negocio de lo apelado: el organizador bloqueado, el evento, la foto de un negocio, la sanción a un negocio, lo que recomienda una publicación.
      negocios := negocios || case x.target_kind
        when 'evt_org' then x.target_id
        when 'event' then (select e.business_id from events e where e.id = entero_o_nulo(x.target_id))
        when 'media' then (select md.owner_id from media md where md.id = uuid_o_nulo(x.target_id) and md.owner_kind = 'business')
        when 'sanction' then (select sa.target_id from sanctions sa where sa.id = entero_o_nulo(x.target_id) and sa.target_kind = 'business')
        when 'com_post' then (select p.business_id from com_posts p where p.id = entero_o_nulo(x.target_id))
        when 'com_comment' then (select cm.business_id from com_comments cm where cm.id = entero_o_nulo(x.target_id))
        else null end;
    when 'sensitive_change' then
      select s.target_kind, s.target_id, s.payload into x from sensitive_changes s where s.id = q.subject_id;
      if x.target_kind = 'user' then cuentas := cuentas || uuid_o_nulo(x.target_id) || uuid_o_nulo(x.payload->>'into');
      elsif x.target_kind = 'business' then
        negocios := negocios || x.target_id || (x.payload->>'dup');
        cuentas := cuentas || uuid_o_nulo(x.payload->>'to') || (select b.owner_user_id from businesses b where b.id = x.target_id);
      end if;
    when 'claim' then
      select cl.user_id, cl.business_id into x from claims cl where cl.id = q.subject_id;
      cuentas := cuentas || x.user_id; negocios := negocios || x.business_id;
    when 'help_request' then
      select h.user_id, o.user_id as cliente, h.business_id into x from help_requests h left join operations o on o.id = h.operation_id where h.id = entero_o_nulo(q.subject_id);
      cuentas := cuentas || x.user_id || x.cliente; negocios := negocios || x.business_id;
    when 'review' then
      select r.user_id, r.business_id into x from reviews r where r.id = entero_o_nulo(q.subject_id);
      cuentas := cuentas || x.user_id; negocios := negocios || x.business_id;
    when 'com_post' then
      select p.author_user_id, p.business_id into x from com_posts p where p.id = entero_o_nulo(q.subject_id);
      cuentas := cuentas || x.author_user_id; negocios := negocios || x.business_id;
    when 'com_comment' then
      select m.author_user_id, m.business_id into x from com_comments m where m.id = entero_o_nulo(q.subject_id);
      cuentas := cuentas || x.author_user_id; negocios := negocios || x.business_id;
    when 'media' then
      select md.id, md.owner_kind, md.owner_id, md.uploaded_by into x from media md where md.id = uuid_o_nulo(q.subject_id);
      cuentas := cuentas || x.uploaded_by || case when x.owner_kind = 'user' then uuid_o_nulo(x.owner_id) end;
      negocios := negocios || case when x.owner_kind = 'business' then x.owner_id end;
      -- La foto de un mensaje (su conversación: el cliente y el negocio), la de un mensaje entre vecinos (las dos personas) o la de una publicación.
      if x.owner_kind = 'chat' then
        select t.user_id, t.business_id into y from chat_messages m join chat_threads t on t.id = m.thread_id where m.media_id = x.id limit 1;
        cuentas := cuentas || y.user_id; negocios := negocios || y.business_id;
      elsif x.owner_kind = 'dm' then
        select t.a_user_id, t.b_user_id into y from dm_messages m join dm_threads t on t.id = m.thread_id where m.media_id = x.id limit 1;
        cuentas := cuentas || y.a_user_id || y.b_user_id;
      elsif x.owner_kind = 'com_post' then
        select p.author_user_id, p.business_id into y from com_posts p where p.id = entero_o_nulo(x.owner_id);
        cuentas := cuentas || y.author_user_id; negocios := negocios || y.business_id;
      end if;
    when 'business_video' then
      select v.business_id, v.uploaded_by into x from business_videos v where v.id = entero_o_nulo(q.subject_id);
      cuentas := cuentas || x.uploaded_by; negocios := negocios || x.business_id;
    when 'chat_thread' then
      select t.user_id, t.business_id into x from chat_threads t where t.id = entero_o_nulo(q.subject_id);
      cuentas := cuentas || x.user_id; negocios := negocios || x.business_id;
    when 'dm_thread' then
      select t.a_user_id, t.b_user_id into x from dm_threads t where t.id = entero_o_nulo(q.subject_id);
      cuentas := cuentas || x.a_user_id || x.b_user_id;
    when 'dispute' then
      select p.user_id, o.user_id as cliente, d.business_id into x from disputes d left join payments p on p.id = d.payment_id
        left join operations o on o.id = coalesce(d.operation_id, p.operation_id) where d.id = entero_o_nulo(q.subject_id);
      cuentas := cuentas || x.user_id || x.cliente; negocios := negocios || x.business_id;
    when 'rental' then
      select r.user_id, o.user_id as cliente, r.business_id into x from rentals r left join operations o on o.id = r.operation_id where r.id = entero_o_nulo(q.subject_id);
      cuentas := cuentas || x.user_id || x.cliente; negocios := negocios || x.business_id;
    when 'support_case' then
      -- (0265) Las mismas partes que Soporte (lib/soporte-equipo.ts › PARTES_SOP): quien lo abrió y la clienta de la operación ligada; el negocio del
      -- panel, el de la operación ligada y el de la ayuda ligada.
      select k.user_id, o.user_id as cliente, k.business_id, o.business_id as negocio_op, h.business_id as negocio_ayuda into x
        from support_cases k left join operations o on o.id = k.operation_id left join help_requests h on h.id = k.help_request_id
       where k.id = entero_o_nulo(q.subject_id);
      cuentas := cuentas || x.user_id || x.cliente; negocios := negocios || x.business_id || x.negocio_op || x.negocio_ayuda || vivienda_reportado(entero_o_nulo(q.subject_id)); -- (1046) y el del que habla un reporte de vivienda
    when 'delivery_incident' then
      select i.driver_user, i.business_id into x from delivery_incidents i where i.id = entero_o_nulo(q.subject_id);
      cuentas := cuentas || x.driver_user; negocios := negocios || x.business_id;
    when 'drive_delivery' then
      -- (0436) La liberación a dos firmas de una entrega de DoorDash: la clienta del pedido y el negocio de la entrega (las dos firmas ya no pueden ser suyas).
      select o.user_id as cliente, d.business_id into x from drive_deliveries d join operations o on o.id = d.operation_id where d.id = entero_o_nulo(q.subject_id);
      cuentas := cuentas || x.cliente; negocios := negocios || x.business_id;
    when 'recommendation' then
      select r.by_user_id, r.business_id into x from recommendations r where r.id = entero_o_nulo(q.subject_id);
      cuentas := cuentas || x.by_user_id; negocios := negocios || x.business_id;
    when 'event' then negocios := negocios || (select e.business_id from events e where e.id = entero_o_nulo(q.subject_id));
    when 'event_settlement' then negocios := negocios || (select s.business_id from event_settlements s where s.id = entero_o_nulo(q.subject_id));
    when 'verification_request' then negocios := negocios || (select v.business_id from verification_requests v where v.id = entero_o_nulo(q.subject_id));
    when 'license' then negocios := negocios || (select l.business_id from licenses l where l.id = entero_o_nulo(q.subject_id));
    when 'listing' then null; -- la propiedad de un negocio (vivienda justa): su negocio es el del caso (q.business_id, arriba)
    else desconocido := true; -- falla cerrado: lo que no conoce no se da a nadie (guardián: una rama por cada subject_kind que se inserta)
  end case;
  cuentas := array(select distinct u from unnest(cuentas) u where u is not null);
  negocios := array(select distinct n from unnest(negocios) n where n is not null);
end $$;
revoke execute on function caso_partes(bigint) from public;
grant execute on function caso_partes(bigint) to tolatino_app;

create or replace function soporte_purgar_casos(ids bigint[]) returns integer language plpgsql security definer set search_path = public, pg_temp as $$
declare n integer;
begin
  perform acceso_exigir_ve_todo('soporte_purgar_casos'); -- la purga de la cuenta o la retención (sistema), o el equipo
  -- (1046) Un reporte de vivienda abierto no se vacía hasta cerrarlo; la pasada siguiente lo toma.
  ids := array(select x from unnest(ids) x where not exists (select 1 from housing_reports h join support_cases k on k.id = h.case_id where h.case_id = x and k.status not in ('resolved', 'merged')));
  if coalesce(cardinality(ids), 0) = 0 then return 0; end if;
  update support_messages set body = null, purged_at = now() where case_id = any (ids) and purged_at is null;
  update compa_drafts set summary = null, draft = null, next_step = null, purged_at = now() where case_id = any (ids) and purged_at is null;
  update support_case_logs set body = '{}'::jsonb, purged_at = now() where case_id = any (ids) and purged_at is null;
  with p as (update support_cases set summary = null, device = null, purged_at = now() where id = any (ids) and purged_at is null returning 1) select count(*) into n from p;
  return n;
end $$;
revoke execute on function soporte_purgar_casos(bigint[]) from public;
grant execute on function soporte_purgar_casos(bigint[]) to tolatino_app;

create or replace function vivienda_repasar_todo() returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  if new.active and (tg_op = 'INSERT' or not old.active) then update fair_housing_texts set checked_at = null, marked_at = now(); end if;
  return null;
end $$;

alter table fair_housing_texts drop constraint if exists fair_housing_texts_source_check;
alter table fair_housing_texts add constraint fair_housing_texts_source_check check (source in ('item', 'about', 'post', 'coupon', 'reply', 'bio', 'section', 'note', 'com', 'comment', 'special'));

drop trigger if exists business_members_vivienda on business_members;
create trigger business_members_vivienda after insert or update of bio, role, specialties, display_name, status on business_members for each row execute function vivienda_marcar('bio', 'business_id', 'id');
-- Una propiedad guarda parte de su texto aparte (otros pagos, papeles, contrato): cambiar solo eso también la marca.
drop trigger if exists property_listings_vivienda on property_listings;
create trigger property_listings_vivienda after insert or update of fees, papers, lease on property_listings for each row execute function vivienda_marcar('item', 'business_id', 'item_id');
drop trigger if exists special_hours_vivienda on special_hours;
create trigger special_hours_vivienda after insert or update of label, status on special_hours for each row execute function vivienda_marcar('special', 'business_id', 'id');
-- El comentario no lleva el negocio: sale de su publicación.
create or replace function vivienda_marcar_comentario() returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  insert into fair_housing_texts (source, source_id, business_id, city_id)
    select tg_argv[0], new.id::text, b.id, b.city_id from business_posts p join businesses b on b.id = p.business_id where p.id = new.post_id and b.category_id = 'NEG-INMUEBLE'
    on conflict (source, source_id) do update set checked_at = null, marked_at = now();
  return null;
end $$;
drop trigger if exists post_comments_vivienda on post_comments;
create trigger post_comments_vivienda after update of reply, status on post_comments for each row when (coalesce(new.reply, old.reply) is not null) execute function vivienda_marcar_comentario('comment');
drop trigger if exists com_posts_vivienda on com_posts;
create trigger com_posts_vivienda after insert or update of body, status on com_posts for each row
  when (new.body ~* '(cuarto|rec[aá]mara|habitaci[oó]n|apartamento|\mapto|\mapts?\M|\mcasa|\mrent|alquil|\mroom|bedroom|apartment|\mhouse|\mestudio|\mstudio|sublet)') execute function vivienda_marcar('com', 'business_id', 'id');

-- Lo ya publicado de esos sitios, por revisar.
insert into fair_housing_texts (source, source_id, business_id, city_id)
  select x.s, x.i, b.id, b.city_id from businesses b cross join lateral (
      select 'item' as s, l.item_id::text as i from property_listings l where l.business_id = b.id and jsonb_array_length(case when jsonb_typeof(l.fees) = 'array' then l.fees else '[]'::jsonb end) > 0
      union all select 'bio', m.id::text from business_members m where m.business_id = b.id and m.status = 'active'
      union all select 'special', h.id::text from special_hours h where h.business_id = b.id and h.status = 'active' and h.label is not null
      union all select 'comment', k.id::text from business_posts p join post_comments k on k.post_id = p.id where p.business_id = b.id and k.reply is not null) x
   where b.category_id = 'NEG-INMUEBLE'
on conflict (source, source_id) do update set checked_at = null, marked_at = now();
insert into fair_housing_texts (source, source_id, city_id)
  select 'com', p.id::text, p.city_id from com_posts p where p.status = 'visible' and p.body ~* '(cuarto|rec[aá]mara|habitaci[oó]n|apartamento|\mapto|\mapts?\M|\mcasa|\mrent|alquil|\mroom|bedroom|apartment|\mhouse|\mestudio|\mstudio|sublet)'
on conflict (source, source_id) do nothing;

select tolatino_privilegios();
commit;
