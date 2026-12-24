-- 1228 · 24 dic (carril Confianza, pieza 2) · La cola «Derechos de autor» (dmca) entera: el check de la cola y de sus dos tipos de caso (el aviso y la contranotificación),
-- quién la ve (solo Admin; se le puede dar a otro rol en Roles), sus plazos como dato, de quién es cada caso (caso_partes) y los avisos a quien lo publicó
-- (sin el nombre ni la obra: los ve en su cuenta, /cuenta/derechos, y así no quedan en claro). La reincidencia
-- es otro caso de la misma cola, sobre la persona («user») o el negocio («business»), que ya existían.
-- compatible: los checks solo SUMAN valores; caso_partes conserva la firma y todo lo de 1223, con dos ramas más; las claves y las plantillas son nuevas.
-- Vuelta atrás: caso_partes de 1223; delete de queue_roles (dmca), de las claves dmca_* y retener_derechos_meses y de las plantillas dmca_*/biz_dmca_*; los checks pueden
--   quedarse (más valores no estorban).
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
  perform pg_temp.ampliar_check('queue_items', 'queue_items_queue_check', array['dmca']);
  perform pg_temp.ampliar_check('queue_items', 'queue_items_subject_kind_check', array['dmca_notice', 'dmca_counter']);
end $$;

with def(queue, roles) as (values ('dmca', '{admin}'::text[]))
insert into queue_roles (queue, role, allowed)
select d.queue, r.key, r.key = any (d.roles) from def d, staff_roles r
on conflict (queue, role) do nothing;

insert into config_keys (key, min, max, def, unit, section, label, help, editable, bloqueo, edit_in, sort) values
  ('dmca_revisar_horas', 4, 168, 48, '{"es":"horas","en":"hours"}', 'colas', '{"es":"Plazo · Derechos de autor (dmca)","en":"Deadline · Copyright (dmca)"}', '{"es":"Cuánto tarda el equipo en decidir un aviso o una contranotificación.","en":"How long the team takes to decide a notice or a counter-notice."}', true, null, null, 1137),
  ('dmca_volver_min_dias', 10, 14, 10, '{"es":"días hábiles","en":"business days"}', 'colas', '{"es":"Derechos de autor · desde cuándo se vuelve a mostrar","en":"Copyright · when it can show again"}', '{"es":"Días hábiles desde que la contranotificación se pasa a quien avisó. Está por confirmar con el abogado.","en":"Business days from when the counter-notice is passed to the person who sent the notice. Pending confirmation with the lawyer."}', true, null, null, 1138),
  ('dmca_volver_max_dias', 10, 14, 14, '{"es":"días hábiles","en":"business days"}', 'colas', '{"es":"Derechos de autor · último día para volver a mostrarlo","en":"Copyright · last day to show it again"}', '{"es":"Días hábiles desde que la contranotificación se pasa a quien avisó. Ese día, sin demanda avisada, vuelve a mostrarse solo. Está por confirmar con el abogado.","en":"Business days from when the counter-notice is passed to the person who sent the notice. That day, with no lawsuit reported, it shows again on its own. Pending confirmation with the lawyer."}', true, null, null, 1139),
  ('dmca_contestar_dias', 14, 90, 30, '{"es":"días","en":"days"}', 'colas', '{"es":"Derechos de autor · días para contestar","en":"Copyright · days to answer"}', '{"es":"Desde que se ocultó. Sin contranotificación, el caso se cierra y lo ocultado se queda oculto.","en":"From when it was hidden. With no counter-notice, the case closes and what was hidden stays hidden."}', true, null, null, 1140),
  ('dmca_reincidencia_n', 2, 10, 3, '{"es":"avisos","en":"notices"}', 'colas', '{"es":"Derechos de autor · avisos para ofrecer cerrar la cuenta","en":"Copyright · notices before offering to close the account"}', '{"es":"Cosas distintas ocultas por avisos aceptados y no revertidos, sin una respuesta pendiente. Nunca se cierra solo: lo decide un Admin.","en":"Different things hidden by accepted notices not reverted, with no pending answer. It never closes on its own: an Admin decides."}', true, null, null, 1141),
  ('dmca_reincidencia_meses', 6, 36, 12, '{"es":"meses","en":"months"}', 'colas', '{"es":"Derechos de autor · en cuánto tiempo se cuentan","en":"Copyright · the time window they count in"}', '{"es":"Solo cuentan los avisos aceptados en este tiempo.","en":"Only notices accepted within this time count."}', true, null, null, 1142),
  ('retener_derechos_meses', 12, 84, 36, '{"es":"meses","en":"months"}', 'retencion', '{"es":"Derechos de autor · cuánto se guardan los datos de quien firma","en":"Copyright · how long signer details are kept"}', '{"es":"Desde que el caso se cierra. Después se vacían el nombre, la dirección, el teléfono, el correo, la firma y la obra. El plazo está por confirmar con el abogado.","en":"From when the case closes. After that, the name, address, phone, email, signature and work are cleared. The period is pending confirmation with the lawyer."}', true, null, null, 910)
on conflict (key) do nothing;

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
        cuentas := cuentas || uuid_o_nulo(x.payload->>'to') || uuid_o_nulo(x.payload->>'de') || (select b.owner_user_id from businesses b where b.id = x.target_id); -- (1124) y quien lo pidió pasar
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
    -- (1223) La propiedad reportada: el negocio que la publica (además del que lleva el caso).
    when 'property' then negocios := negocios || (select i.business_id from items i where i.id = entero_o_nulo(q.subject_id));
    -- (1228) Derechos de autor: de quién es lo señalado (persona o negocio, también lo que está dentro de su página) y, en la contranotificación, quien la firma.
    when 'dmca_notice' then
      cuentas := cuentas || array(select i.user_id from dmca_items i where i.notice_id = entero_o_nulo(q.subject_id) and i.user_id is not null);
      negocios := negocios || array(select i.business_id from dmca_items i where i.notice_id = entero_o_nulo(q.subject_id) and i.business_id is not null);
    when 'dmca_counter' then
      cuentas := cuentas || (select k.user_id from dmca_counters k where k.id = entero_o_nulo(q.subject_id))
        || array(select i.user_id from dmca_items i join dmca_counters k on k.notice_id = i.notice_id where k.id = entero_o_nulo(q.subject_id) and i.user_id is not null);
      negocios := negocios || array(select i.business_id from dmca_items i join dmca_counters k on k.notice_id = i.notice_id where k.id = entero_o_nulo(q.subject_id) and i.business_id is not null);
    when 'retencion_legal' then -- (1123) S-47: de quién es lo retenido (todas las cuentas que subieron ese contenido): su persona no lo decide
      select array_agg(distinct o.quien_subio) as subieron into x from retencion_legal r
        join retencion_legal o on o.id = r.id or (o.sha256 = r.sha256 and o.estado <> 'levantada') where r.id = uuid_o_nulo(q.subject_id);
      cuentas := cuentas || x.subieron;
    when 'listing' then null; -- la propiedad de un negocio (vivienda justa): su negocio es el del caso (q.business_id, arriba)
    else desconocido := true; -- falla cerrado: lo que no conoce no se da a nadie (guardián: una rama por cada subject_kind que se inserta)
  end case;
  cuentas := array(select distinct u from unnest(cuentas) u where u is not null);
  negocios := array(select distinct n from unnest(negocios) n where n is not null);
end $$;

-- Como en 0455 y 1223: corre como el dueño, así que solo la app la ejecuta.
revoke execute on function caso_partes(bigint) from public;
grant execute on function caso_partes(bigint) to tolatino_app;

insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, biz_pref, app, title, body) values
  ('dmca_oculto', 'mod', null, false, 'nunca', true, true, null, 'cliente', '{"es":"Ocultamos algo tuyo por un aviso de derechos de autor","en":"We hid something of yours over a copyright notice"}',
    '{"es":"Aviso {numero}: alguien dice que usa una obra suya. Mira quién lo mandó y qué obra es; si es un error, puedes contestar.","en":"Notice {numero}: someone says it uses a work of theirs. See who sent it and which work it is; if it is a mistake, you can answer."}'),
  ('biz_dmca_oculto', 'biz', null, false, 'nunca', true, false, null, 'negocio', '{"es":"Ocultamos algo de {negocio} por un aviso de derechos de autor","en":"We hid something from {negocio} over a copyright notice"}',
    '{"es":"Aviso {numero}: alguien dice que usa una obra suya. Mira quién lo mandó y qué obra es; si es un error, el dueño o quien edita la página puede contestar.","en":"Notice {numero}: someone says it uses a work of theirs. See who sent it and which work it is; if it is a mistake, the owner or whoever edits the page can answer."}'),
  ('dmca_visible', 'mod', null, false, 'nunca', true, true, null, 'cliente', '{"es":"Lo tuyo se ve otra vez","en":"Your content shows again"}',
    '{"es":"Se cerró el aviso de derechos de autor {numero}: volvimos a mostrar lo que ocultamos.","en":"Copyright notice {numero} was closed: what we hid shows again."}'),
  ('biz_dmca_visible', 'biz', null, false, 'nunca', true, false, null, 'negocio', '{"es":"Lo de {negocio} se ve otra vez","en":"{negocio}’s content shows again"}',
    '{"es":"Se cerró el aviso de derechos de autor {numero}: volvimos a mostrar lo que ocultamos.","en":"Copyright notice {numero} was closed: what we hid shows again."}'),
  ('dmca_sigue', 'mod', null, false, 'nunca', true, true, null, 'cliente', '{"es":"El aviso ya no lo retiene, pero sigue oculto","en":"The notice no longer holds it, but it stays hidden"}',
    '{"es":"Aviso de derechos de autor {numero}: algo tuyo sigue oculto por otra causa. Mírala en Mi cuenta › Moderación.","en":"Copyright notice {numero}: something of yours stays hidden for another reason. See it in My account › Moderation."}'),
  ('biz_dmca_sigue', 'biz', null, false, 'nunca', true, false, null, 'negocio', '{"es":"Algo de {negocio} sigue oculto","en":"Something from {negocio} stays hidden"}',
    '{"es":"El aviso de derechos de autor {numero} ya no lo retiene, pero sigue oculto por otra causa. Mírala en tu panel.","en":"Copyright notice {numero} no longer holds it, but it stays hidden for another reason. See it in your panel."}'),
  ('dmca_contra_pasada', 'mod', null, false, 'nunca', true, true, null, 'cliente', '{"es":"Pasamos tu respuesta","en":"We passed on your answer"}',
    '{"es":"Aviso {numero}: si no nos avisan de una demanda, vuelve a mostrarse a más tardar el {dia}.","en":"Notice {numero}: if we are not told about a lawsuit, it shows again by {dia}."}'),
  ('dmca_contra_falta', 'mod', null, false, 'nunca', true, true, null, 'cliente', '{"es":"A tu respuesta le falta algo","en":"Your answer is missing something"}',
    '{"es":"Aviso {numero}: {motivo} Puedes mandarla otra vez.","en":"Notice {numero}: {motivo} You can send it again."}'),
  ('dmca_contra_no', 'mod', null, false, 'nunca', true, true, null, 'cliente', '{"es":"Tu respuesta no procede","en":"Your answer was not accepted"}',
    '{"es":"Aviso {numero}: {motivo}","en":"Notice {numero}: {motivo}"}'),
  ('dmca_plazo', 'mod', null, false, 'nunca', true, true, null, 'cliente', '{"es":"Derechos de autor · {numero}","en":"Copyright · {numero}"}',
    '{"es":"El aviso {numero}: {que}","en":"Notice {numero}: {que}"}'),
  ('dmca_contra_demanda', 'mod', null, false, 'nunca', true, true, null, 'cliente', '{"es":"Nos avisaron de una demanda","en":"We were told about a lawsuit"}',
    '{"es":"Aviso {numero}: mientras siga, lo que ocultamos no vuelve a mostrarse.","en":"Notice {numero}: while it lasts, what we hid will not show again."}')
on conflict (key) do nothing;

select tolatino_privilegios();
commit;
