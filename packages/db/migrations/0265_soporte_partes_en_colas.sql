-- 0265 · De quién es un caso de Soporte en Colas: las mismas partes que Super Admin › Soporte (2 dic, revisión de Fable de 326c626, S2; LAUNCH 9b
-- «Fusión 0260: lo que queda», (2); la DECISIÓN TOMADA de REVISION «Soporte de lo tuyo»). La 0260 dejó en caso_partes la rama 'support_case' con quien
-- abrió el caso y el negocio de su panel; Soporte (lib/soporte-equipo.ts › abrirAjeno) mira además la clienta de la operación ligada, el negocio de esa
-- operación y el de la ayuda ligada (PARTES_SOP). Con la 0260, el ticket de un caso sobre un pedido de su negocio no salía «suyo» en Colas: «Tomar»,
-- «Tomar siguiente», «Asignar a…» y quién se ofrece (equipoDeCola, caso_es_de) lo dejaban pasar. Aquí caso_partes se rehace ENTERA (la 0260 ya está
-- aplicada y no se edita) con esa rama ampliada; lo demás, letra por letra igual que en la 0260. caso_es_de la llama y no cambia.
-- Lo que esperan las lecturas y las escrituras: solo «create or replace function» (un instante; ningún candado de tabla).
-- compatible: la misma firma y la misma salida (cuentas, negocios, desconocido); la app anterior la llama igual y solo ve más partes en un caso de Soporte
-- (más casos «suyos»: lo más seguro). Sin «concurrently»; con el tope de migracionConTope.
-- Idempotente; nada se borra.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

create or replace function caso_partes(qid bigint, out cuentas uuid[], out negocios text[], out desconocido boolean) language plpgsql stable as $$
declare q record; x record; y record;
begin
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

commit;
