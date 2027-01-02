-- 1516 · 1 ene 2027 · Comida, un reporte de salud sobre un pedido (docs/diseno/plan/comida-ayuda-motor.md, reglas S1 a S3).
--   · health_reports: alergia, malestar o algo en la comida. Va directo a una persona del equipo, con o sin otra ayuda abierta. El negocio no la lee: aquí no tiene paso.
--   · La cola «salud», siempre reservada (se abre con motivo), la primera de la lista, con su plazo y el aviso a quien lo mandó.
--   · caso_partes con el reclamo de un negocio (1515) y el reporte de salud. Es la de la 1377 entera más esas dos ramas. Quien la vuelva a escribir parte de esta.
--   · break_glass_puede con el reporte de salud: lo abre quien lleva esa cola.
-- compatible: tabla nueva y la misma firma; la app de antes no abre ninguno. Vuelta atrás: apagar comida.ayuda_por_plato (no se abren nuevos) y el cuerpo de la 1377. Repetible.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

create table if not exists health_reports (
  id          bigint generated always as identity primary key,
  operation_id bigint not null references operations (id),
  business_id text not null references businesses (id),
  city_id     text not null references cities (id),
  user_id     uuid references users (id),
  kind        text not null constraint health_reports_que check (kind in ('alergia', 'malestar', 'objeto')),
  body        text constraint health_reports_texto check (char_length(body) between 1 and 300),
  photo_id    uuid references media (id),
  created_at  timestamptz not null default now(),
  status      text not null default 'open' constraint health_reports_estado check (status in ('open', 'answered')),
  reply       text constraint health_reports_respuesta check (char_length(reply) between 1 and 500),
  answered_by uuid references users (id),
  answered_at timestamptz,
  constraint health_reports_contestado check ((status = 'answered') = (answered_by is not null) and (status = 'answered') = (answered_at is not null))
);
create unique index if not exists health_reports_uno on health_reports (operation_id) where status = 'open';
create index if not exists health_reports_pedido_idx on health_reports (operation_id);
create index if not exists health_reports_persona_idx on health_reports (user_id, created_at desc);
create index if not exists health_reports_negocio_idx on health_reports (business_id);
create index if not exists health_reports_ciudad_idx on health_reports (city_id, created_at desc);
create index if not exists health_reports_foto_idx on health_reports (photo_id) where photo_id is not null;
create index if not exists health_reports_quien_idx on health_reports (answered_by);

create or replace function health_reports_antes() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare o operations;
begin
  if tg_op = 'UPDATE' then
    if (to_jsonb(new) - 'user_id') = (to_jsonb(old) - 'user_id') and new.user_id is not null and fusion_en_curso(old.user_id, new.user_id) then return new; end if;
    if coalesce(current_setting('tl.purga', true), '') = 'si' and (to_jsonb(new) - 'body' - 'reply') = (to_jsonb(old) - 'body' - 'reply') and new.body is null and new.reply is null then return new; end if;
    -- Solo la contesta el equipo, una vez: nada la cierra sola.
    if old.status = 'open' and new.status = 'answered' and new.reply is not null and acceso_ve_todo() and (to_jsonb(new) - 'status' - 'reply' - 'answered_by' - 'answered_at') = (to_jsonb(old) - 'status' - 'reply' - 'answered_by' - 'answered_at') then return new; end if;
    raise exception 'salud: lo que se mandó no se cambia' using errcode = '23514', hint = 'salud_fijo';
  end if;
  select * into o from operations where id = new.operation_id;
  if o.id is null or o.kind <> 'order' or o.user_id is distinct from new.user_id or o.business_id <> new.business_id or o.city_id <> new.city_id or new.status <> 'open' or new.body is null then raise exception 'salud: no es de ese pedido' using errcode = '23514', hint = 'salud_ajeno'; end if;
  return new;
end $$;
drop trigger if exists health_reports_antes on health_reports;
create trigger health_reports_antes before insert or update on health_reports for each row execute function health_reports_antes();

alter table health_reports enable row level security;
alter table health_reports force row level security;
drop policy if exists acceso on health_reports;
create policy acceso on health_reports to tolatino_app using ((select acceso_ve_todo()) or user_id = (select acceso_usuario())) with check ((select acceso_ve_todo()) or user_id = (select acceso_usuario()));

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
  perform pg_temp.ampliar_check('queue_items', 'queue_items_queue_check', array['salud']);
  perform pg_temp.ampliar_check('queue_items', 'queue_items_subject_kind_check', array['health_report']);
  perform pg_temp.ampliar_check('break_glass', 'break_glass_target_kind_check', array['health_report']);
end $$;
-- Abrir un caso (la de la 1262 entera) y el de salud: solo un rol que lleva la cola «salud».
create or replace function break_glass_puede() returns trigger language plpgsql as $$
begin
  if not exists (
    select 1 from staff_members m join role_permissions p on p.role = m.role and p.allowed and p.action in ('editar', 'aprobar')
     where m.user_id = new.staff_id and m.status = 'active'
       and (new.target_kind <> 'health_report' or exists (select 1 from queue_roles r where r.queue = 'salud' and r.role = m.role and r.allowed))
       and p.section = any (case new.target_kind
         when 'help_request' then array['colas', 'sop'] when 'support_case' then array['sop', 'tx', 'colas'] when 'dispute' then array['colas'] when 'chat_thread' then array['colas']
         when 'compa_conversation' then array['compa'] when 'operation' then array['tx', 'colas'] when 'ticket' then array['evt'] when 'health_report' then array['colas'] else array[]::text[] end)) then
    raise exception 'break_glass: solo abre un caso quien puede actuar en el' using errcode = '42501';
  end if;
  return new;
end $$;
insert into queue_roles (queue, role, allowed) select 'salud', r.key, r.key = any ('{admin,soporte}'::text[]) from staff_roles r on conflict (queue, role) do nothing;
insert into config_keys (key, min, max, def, unit, section, label, help, sort) values
  ('cola_sla_salud', 1, 72, 2, '{"es":"horas","en":"hours"}', 'colas', '{"es":"Plazo · Salud con un pedido (salud)","en":"Deadline · Health with an order (salud)"}', null, 1139)
on conflict (key) do nothing;
-- El nombre y el texto no dicen de qué se trata: los lee también quien tenga el teléfono a la vista, y la lista de Envíos.
insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, sms_enlace, biz_pref, sms_promo, body_plazo, biz_parte, biz_suyo, title, body)
select v.key, t.grp, t.pref, t.sms, t.sms_mode, t.push, t.push_private, t.app, t.sms_enlace, t.biz_pref, t.sms_promo, null, t.biz_parte, t.biz_suyo, v.title::jsonb, v.body::jsonb
  from (values ('help_equipo', 'tx', '{"es":"Te contestamos","en":"We replied"}', '{"es":"El equipo de To''Latino te contestó sobre tu pedido #{num}.","en":"The To''Latino team replied about your order #{num}."}')) v (key, grp, title, body)
  join notif_templates t on t.key = 'help_reply'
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
      cuentas := cuentas || x.subieron; negocios := negocios || retencion_negocios(uuid_o_nulo(q.subject_id)); -- (1129) y de qué negocios: quien es de uno no lo abre ni lo toma
      -- (1130) Un papel o una constancia: también la persona de quien es, y el negocio que la subió.
      select * into y from retencion_papel_partes(uuid_o_nulo(q.subject_id));
      cuentas := cuentas || y.cuentas; negocios := negocios || y.negocios;
    when 'wake_notice' then -- (1031) el aviso de velorio: su negocio y quien anotó el permiso de la familia
      negocios := negocios || (select w.business_id from wake_notices w where w.id = uuid_o_nulo(q.subject_id));
      cuentas := cuentas || (select k.noted_by from wake_consents k where k.notice_id = uuid_o_nulo(q.subject_id));
    when 'baneo_revision' then -- (1344) KR: la cuenta borrada y quienes pusieron el baneo (todos los de ese número): su persona no lo ve ni lo decide
      select array_agg(uuid_o_nulo(s.target_id)) || array_agg(s.by_staff) as quienes into x from baneo_casos(entero_o_nulo(q.subject_id)) c join sanctions s on s.id = c;
      cuentas := cuentas || x.quienes;
    when 'listing' then null; -- la propiedad de un negocio (vivienda justa): su negocio es el del caso (q.business_id, arriba)
    when 'plan_month' then
      -- (1272) Un mes de un plan del Hogar en revisión: la persona del plan y su negocio.
      select s.user_id, s.business_id into x from plan_months m join plan_subscriptions s on s.id = m.plan_id where m.id = entero_o_nulo(q.subject_id);
      cuentas := cuentas || x.user_id; negocios := negocios || x.business_id;
    when 'refund_claim' then
      -- (1515) El reclamo de un negocio por una devolución al momento: la persona del pedido, quien reclamó y su negocio.
      select o.user_id as cliente, k.created_by, k.business_id into x from refund_claims k join operations o on o.id = k.operation_id where k.id = entero_o_nulo(q.subject_id);
      cuentas := cuentas || x.cliente || x.created_by; negocios := negocios || x.business_id;
    when 'health_report' then
      -- (1516) Un reporte de salud sobre un pedido: quien lo mandó y el negocio del pedido.
      select h.user_id, h.business_id into x from health_reports h where h.id = entero_o_nulo(q.subject_id);
      cuentas := cuentas || x.user_id; negocios := negocios || x.business_id;
    else desconocido := true; -- falla cerrado: lo que no conoce no se da a nadie (guardián: una rama por cada subject_kind que se inserta)
  end case;
  cuentas := array(select distinct u from unnest(cuentas) u where u is not null);
  negocios := array(select distinct n from unnest(negocios) n where n is not null);
end $$;
revoke execute on function caso_partes(bigint) from public;
grant execute on function caso_partes(bigint) to tolatino_app;
revoke execute on function health_reports_antes() from public;
-- La foto de un reporte de salud no sirve para otra cosa (así no la ve el negocio). Solo dice si lo es.
create or replace function foto_de_salud(foto uuid) returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from health_reports h where h.photo_id = foto)
$$;
revoke execute on function foto_de_salud(uuid) from public;
grant execute on function foto_de_salud(uuid) to tolatino_app;
select tolatino_privilegios();
commit;
