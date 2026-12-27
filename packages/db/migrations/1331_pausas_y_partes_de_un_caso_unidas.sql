-- 1331 · 24 dic · Lo que dos entregas redefinieron cada una por su lado, con las dos partes:
--   · payout_holds_aplicar, cuenta_nace_con_pausa y business_members_congela: la causa 'seguridad' y la silla congelada (0998) con la causa 'traspaso' (1124), que es de la cuenta
--     del negocio y no pausa las sillas.
--   · caso_partes: la 1228 (propiedad reportada y derechos de autor) con los negocios de un video retenido (1129) y las personas de un papel retenido (1130).
-- compatible: mismas firmas y mismas respuestas. Vuelta atrás: los cuerpos de la 1124, la 1130 y la 1228. Repetible.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

create or replace function payout_holds_aplicar() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare h payout_holds; p_negocio text := new.business_id; silla boolean;
begin
  perform pg_advisory_xact_lock(hashtextextended('pausa-pagos:' || p_negocio, 0));
  select * into h from payout_holds where business_id = p_negocio and released_at is null order by (cause = 'equipo') desc, (cause = 'seguridad') desc, id limit 1;
  silla := exists (select 1 from payout_holds s where s.business_id = p_negocio and s.released_at is null and s.cause <> 'traspaso');
  update stripe_accounts set payouts_paused = h.id is not null, paused_reason = left(h.reason, 300), paused_at = h.held_at, paused_by = h.held_by,
         payouts_sync_at = case when payouts_paused is distinct from (h.id is not null) then now() else payouts_sync_at end, updated_at = now()
   where business_id = p_negocio and (payouts_paused, paused_reason, paused_at, paused_by) is distinct from (h.id is not null, left(h.reason, 300), h.held_at, h.held_by);
  update member_payout_accounts a set payouts_paused = z.p, payouts_sync_at = now(), updated_at = now()
    from (select m.id, silla or silla_congelada(m.id) as p from business_members m where m.business_id = p_negocio) z
   where a.business_id = p_negocio and a.member_id = z.id and a.payouts_paused is distinct from z.p;
  return null;
end $$;
create or replace function cuenta_nace_con_pausa() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare p boolean; h payout_holds;
begin
  perform pg_advisory_xact_lock(hashtextextended('pausa-pagos:' || new.business_id, 0));
  select * into h from payout_holds x where x.business_id = new.business_id and x.released_at is null order by (x.cause = 'equipo') desc, (x.cause = 'seguridad') desc, x.id limit 1;
  p := exists (select 1 from payout_holds s where s.business_id = new.business_id and s.released_at is null and (tg_table_name = 'stripe_accounts' or s.cause <> 'traspaso')) or silla_congelada((to_jsonb(new)->>'member_id')::uuid);
  if h.id is not null and tg_table_name = 'stripe_accounts' then new.paused_reason := left(h.reason, 300); new.paused_at := h.held_at; new.paused_by := h.held_by; end if;
  if p and not new.payouts_paused then new.payouts_paused := true; new.payouts_sync_at := now();
  elsif not p and new.payouts_paused and tg_op = 'UPDATE' then new.payouts_paused := false; new.payouts_sync_at := now(); end if;
  return new;
end $$;
create or replace function business_members_congela() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('pausa-pagos:' || new.business_id, 0));
  update member_payout_accounts a set payouts_paused = z.p, payouts_sync_at = now(), updated_at = now()
    from (select m.id, silla_congelada(m.id) or exists (select 1 from payout_holds h where h.business_id = new.business_id and h.released_at is null and h.cause <> 'traspaso') as p from business_members m where m.business_id = new.business_id) z
   where a.business_id = new.business_id and a.member_id = z.id and a.payouts_paused is distinct from z.p;
  return null;
end $$;
revoke execute on function payout_holds_aplicar(), cuenta_nace_con_pausa(), business_members_congela() from public;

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
      cuentas := cuentas || x.subieron; negocios := negocios || retencion_negocios(uuid_o_nulo(q.subject_id)); -- (1129) y de qué negocios: quien es de uno no lo abre ni lo toma
      -- (1130) Un papel o una constancia: también la persona de quien es, y el negocio que la subió.
      select * into y from retencion_papel_partes(uuid_o_nulo(q.subject_id));
      cuentas := cuentas || y.cuentas; negocios := negocios || y.negocios;
    when 'listing' then null; -- la propiedad de un negocio (vivienda justa): su negocio es el del caso (q.business_id, arriba)
    else desconocido := true; -- falla cerrado: lo que no conoce no se da a nadie (guardián: una rama por cada subject_kind que se inserta)
  end case;
  cuentas := array(select distinct u from unnest(cuentas) u where u is not null);
  negocios := array(select distinct n from unnest(negocios) n where n is not null);
end $$;
revoke execute on function caso_partes(bigint) from public;

commit;
