-- 1031 · Iglesias · Ig-7 · La cola «velorio» del Super Admin, de quién es cada caso, el interruptor (apagado), Configuración y los avisos.
-- El caso lleva solo ids: el nombre y la foto se leen al abrirlo. caso_partes gana la rama 'wake_notice' (el negocio del aviso): quien es de ese negocio no
-- lo decide. El resto de la función es la de 0455, igual.
-- compatible: un valor más en tres checks y una rama más; la app anterior no abre casos de esta cola. Vuelta atrás: apagar iglesias_velorio. Idempotente.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

create or replace function pg_temp.ampliar_check(t regclass, nombre text, valores text[]) returns void language plpgsql as $$
declare d text; v text; nuevo text := '';
begin
  select pg_get_constraintdef(oid) into d from pg_constraint where conname = nombre and conrelid = t;
  if d is null then raise exception 'ampliar_check: no existe el check % de %', nombre, t; end if;
  foreach v in array valores loop
    if position(quote_literal(v) in d) = 0 then nuevo := nuevo || quote_literal(v) || '::text, '; end if;
  end loop;
  if nuevo = '' then return; end if;
  execute format('alter table %s drop constraint %I', t, nombre);
  execute format('alter table %s add constraint %I %s', t, nombre, replace(d, 'ARRAY[', 'ARRAY[' || nuevo));
end $$;

do $$ begin
  perform pg_temp.ampliar_check('queue_items', 'queue_items_queue_check', array['velorio']);
  perform pg_temp.ampliar_check('queue_items', 'queue_items_subject_kind_check', array['wake_notice']);
end $$;

with def(queue, roles) as (values ('velorio', '{admin,moderador,ciudad,lectura}'::text[]))
insert into queue_roles (queue, role, allowed)
select d.queue, r.key, r.key = any (d.roles) from def d, staff_roles r
on conflict (queue, role) do nothing;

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
      cuentas := cuentas || x.user_id || x.cliente; negocios := negocios || x.business_id || x.negocio_op || x.negocio_ayuda;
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
    when 'wake_notice' then -- (1031) el aviso de velorio: su negocio y quien anotó el permiso de la familia
      negocios := negocios || (select w.business_id from wake_notices w where w.id = uuid_o_nulo(q.subject_id));
      cuentas := cuentas || (select k.noted_by from wake_consents k where k.notice_id = uuid_o_nulo(q.subject_id));
    when 'listing' then null; -- la propiedad de un negocio (vivienda justa): su negocio es el del caso (q.business_id, arriba)
    else desconocido := true; -- falla cerrado: lo que no conoce no se da a nadie (guardián: una rama por cada subject_kind que se inserta)
  end case;
  cuentas := array(select distinct u from unnest(cuentas) u where u is not null);
  negocios := array(select distinct n from unnest(negocios) n where n is not null);
end $$;
revoke execute on function caso_partes(bigint) from public;
grant execute on function caso_partes(bigint) to tolatino_app;

-- ── El interruptor: nace apagado ──
insert into feature_flags (key, enabled, scopable, note) values
  ('iglesias_velorio', false, true, 'Ig-7 · Aviso de velorio (funerarias con licencia e iglesias verificadas). Apagado: no se publica ni se ve ninguno; quitar, cerrar y borrar siguen')
on conflict (key) do nothing;

-- ── Configuración ── velorio_permiso_meses es PROVISIONAL (12): el plazo lo decide el fundador.
insert into config_keys (key, min, max, def, unit, section, label, help, sort) values
  ('cola_sla_velorio', 1, 48, 4, '{"es":"horas","en":"hours"}', 'colas', '{"es":"Plazo · Avisos de velorio","en":"Deadline · Funeral notices"}', null, 1136),
  ('velorio_permiso_meses', 1, 84, 12, '{"es":"meses","en":"months"}', 'retencion', '{"es":"Aviso de velorio · permiso de la familia","en":"Funeral notice · the family’s permission"}',
    '{"es":"Valor provisional. Cuánto se guarda, después de cerrar un aviso, quién de la familia dio el permiso, su parentesco y la fecha. Solo lo ve el equipo.","en":"Provisional value. How long we keep, after a notice closes, which relative gave permission, how they are related and the date. Only the team sees it."}', 620),
  ('velorio_huella_dias', 1, 90, 30, '{"es":"días","en":"days"}', 'retencion', '{"es":"Aviso de velorio · huella de quien pidió quitarlo","en":"Funeral notice · fingerprint of who asked to remove it"}',
    '{"es":"La huella de la red (nunca la dirección) sirve para no contar dos veces la misma petición. Al vencer se borra.","en":"The network fingerprint (never the address) keeps one request from counting twice. It is deleted when it expires."}', 621),
  ('velorio_quitar_ip_h', 1, 50, 5, '{"es":"por hora","en":"per hour"}', 'fe_inm_autos', '{"es":"Quitar un aviso de velorio · desde una misma red","en":"Remove a funeral notice · from one network"}',
    '{"es":"Al pasarlo, la petición ya no esconde el aviso sola: entra en la cola urgente.","en":"Past this, a request no longer hides the notice by itself: it goes to the urgent queue."}', 622),
  ('velorio_quitar_aviso_h', 1, 100, 10, '{"es":"por hora","en":"per hour"}', 'fe_inm_autos', '{"es":"Quitar un aviso de velorio · un mismo aviso","en":"Remove a funeral notice · one notice"}', null, 623),
  ('velorio_quitar_total_h', 5, 2000, 200, '{"es":"por hora","en":"per hour"}', 'fe_inm_autos', '{"es":"Quitar un aviso de velorio · entre todos","en":"Remove a funeral notice · overall"}', null, 624)
on conflict (key) do nothing;

-- ── Los avisos a quien lo guardó ── Sin nombre, sin negocio y privados en la pantalla bloqueada.
insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, biz_pref, app, title, body) values
  ('velorio_cambio', 'tx', null, false, 'nunca', true, true, null, 'cliente', '{"es":"Cambió un aviso que guardaste","en":"A notice you saved has changed"}',
    '{"es":"Cambió la fecha, la hora o el lugar. Ábrelo antes de ir.","en":"The date, time or place changed. Open it before you go."}'),
  ('velorio_cancelado', 'tx', null, false, 'nunca', true, true, null, 'cliente', '{"es":"Se canceló un aviso que guardaste","en":"A notice you saved was canceled"}',
    '{"es":"Ábrelo para ver los detalles.","en":"Open it for details."}')
on conflict (key) do nothing;
commit;
