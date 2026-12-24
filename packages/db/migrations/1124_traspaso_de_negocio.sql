-- 1124 · 23 dic (decisión DE, plan cta2 parte B) · El traspaso de un negocio, con dos confirmaciones y la aprobación de un Admin.
--   · negocio_traspasos: quién lo da, el teléfono invitado (cifrado, su huella y los 4 últimos), la huella del código del enlace, quién lo aceptó y su cambio sensible.
--     Estados: offered → accepted → applied; salidas declined · canceled · expired · rejected. Uno vivo por negocio. Lo terminado no se reabre y suelta el teléfono. Nada se borra.
--   · otp_codes admite el propósito 'biz_transfer' (su propio código: no sirve para nada más).
--   · payout_holds admite la causa 'traspaso': los envíos al banco esperan a que el nuevo dueño confirme la cuenta de cobro. La pausa sigue siendo «hay una causa abierta» (0700), y esta causa no toca las sillas.
--   · gateway_refunds admite la devolución que sale sola: lo cobrado a quien ya no manda en el negocio (sin review_id).
--   · caso_partes: quien pidió pasar el negocio (payload.de) también es parte del caso.
--   · Plantillas de los avisos, en ES y EN.
-- compatible: la app anterior no escribe ni lee nada de esto; las listas de valores solo crecen y caso_partes devuelve lo mismo cuando el pedido no trae `de`.
-- Vuelta atrás: la app anterior funciona con todo puesto. Para quitarlo: drop trigger users_traspaso_prioridad on users, caso_partes de 0455, payout_holds_aplicar y cuenta_nace_con_pausa de 0700, y drop table negocio_traspasos; los valores nuevos de las listas pueden quedarse. Idempotente.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

create table if not exists negocio_traspasos (
  id                bigint generated always as identity primary key,
  business_id       text not null references businesses (id),
  city_id           text not null references cities (id),
  from_user         uuid not null references users (id),
  to_user           uuid references users (id),                       -- quien aceptó (antes de aceptar no se sabe)
  to_phone_enc      bytea,
  to_phone_hash     text check (to_phone_hash ~ '^[a-f0-9]{64}$'),
  to_phone_last4    text check (to_phone_last4 ~ '^\d{4}$'),
  code_hash         text check (code_hash ~ '^[a-f0-9]{64}$'),        -- la huella del código del enlace; el código no se guarda
  status            text not null default 'offered' check (status in ('offered', 'accepted', 'applied', 'declined', 'canceled', 'expired', 'rejected')),
  change_id         text references sensitive_changes (id),
  owner_notified_at timestamptz,                                      -- desde aquí corren las 72 h
  expires_at        timestamptz not null default now() + interval '7 days',
  created_at        timestamptz not null default now(),
  accepted_at       timestamptz,
  ended_at          timestamptz,
  end_reason        text check (char_length(end_reason) <= 60),
  constraint negocio_traspasos_otra_persona check (to_user is distinct from from_user),
  constraint negocio_traspasos_ofrecido check (status <> 'offered' or (to_phone_enc is not null and to_phone_hash is not null and code_hash is not null and to_user is null and change_id is null)),
  constraint negocio_traspasos_aceptado check (status not in ('accepted', 'applied') or (to_user is not null and change_id is not null and accepted_at is not null)),
  constraint negocio_traspasos_terminado check ((status in ('offered', 'accepted')) = (ended_at is null))
);
create unique index if not exists negocio_traspasos_vivo_uq on negocio_traspasos (business_id) where status in ('offered', 'accepted');
create unique index if not exists negocio_traspasos_codigo_uq on negocio_traspasos (code_hash) where code_hash is not null;
create unique index if not exists negocio_traspasos_cambio_uq on negocio_traspasos (change_id) where change_id is not null;
create index if not exists negocio_traspasos_negocio_idx on negocio_traspasos (business_id, id desc);
create index if not exists negocio_traspasos_de_idx on negocio_traspasos (from_user);
create index if not exists negocio_traspasos_a_idx on negocio_traspasos (to_user) where to_user is not null;
create index if not exists negocio_traspasos_ciudad_idx on negocio_traspasos (city_id, id desc);
alter table negocio_traspasos enable row level security;
alter table negocio_traspasos force row level security;
drop policy if exists acceso on negocio_traspasos;
create policy acceso on negocio_traspasos to tolatino_app using ((select acceso_ve_todo())) with check ((select acceso_ve_todo()));

-- Un traspaso solo avanza: no cambia de negocio ni de personas, lo terminado no se reabre y, al terminar, el teléfono completo sale de la fila.
create or replace function negocio_traspasos_fija() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if tg_op = 'DELETE' then raise exception 'negocio_traspasos: nada se borra'; end if;
  if (new.business_id, new.from_user, new.created_at) is distinct from (old.business_id, old.from_user, old.created_at)
     or old.to_user is not null and new.to_user is distinct from old.to_user or old.change_id is not null and new.change_id is distinct from old.change_id then
    raise exception 'negocio_traspasos: el negocio, las personas y el pedido no cambian';
  end if;
  if new.status is distinct from old.status and not (old.status = 'offered' and new.status in ('accepted', 'declined', 'canceled', 'expired')
     or old.status = 'accepted' and new.status in ('applied', 'canceled', 'rejected')) then
    raise exception 'negocio_traspasos: de % no se pasa a %', old.status, new.status;
  end if;
  if new.status not in ('offered', 'accepted') then new.to_phone_enc := null; new.to_phone_hash := null; new.code_hash := null; end if;
  return new;
end $$;
drop trigger if exists negocio_traspasos_fija on negocio_traspasos;
create trigger negocio_traspasos_fija before update or delete on negocio_traspasos for each row execute function negocio_traspasos_fija();

-- La cuenta de quien lo da pide borrarse (por el camino que sea) o se restaura: su caso en la cola sube o vuelve a su sitio. Un caso que alguien está decidiendo en ese momento
-- se salta (su orden ya no importa): así nunca espera a nadie.
create or replace function users_traspaso_prioridad() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  update queue_items set priority = case when new.delete_at is null then 'normal' else 'alta' end
   where id = any (array(select q.id from negocio_traspasos t join queue_items q on q.subject_kind = 'sensitive_change' and q.subject_id = t.change_id and q.status = 'open'
                          where t.from_user = new.id and t.status = 'accepted' for update of q skip locked));
  return null;
end $$;
drop trigger if exists users_traspaso_prioridad on users;
create trigger users_traspaso_prioridad after update of delete_at on users for each row when ((old.delete_at is null) is distinct from (new.delete_at is null)) execute function users_traspaso_prioridad();

alter table otp_codes drop constraint if exists otp_codes_purpose_check;
alter table otp_codes add constraint otp_codes_purpose_check check (purpose in ('login', 'phone_change', 'claim_call', 'account_delete', 'llavero', 'data_export', 'biz_transfer')) not valid;
alter table otp_codes validate constraint otp_codes_purpose_check;

alter table payout_holds drop constraint if exists payout_holds_cause_check;
alter table payout_holds add constraint payout_holds_cause_check check (cause in ('equipo', 'suspension', 'seguridad', 'traspaso')) not valid;
alter table payout_holds validate constraint payout_holds_cause_check;

-- La causa 'traspaso' es de la cuenta del negocio (falta que su nuevo dueño la confirme): las sillas, que cobran en su propia cuenta, no se pausan por ella. Lo demás, como en 0700.
create or replace function payout_holds_aplicar() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare h payout_holds; p_negocio text := new.business_id; silla boolean;
begin
  perform pg_advisory_xact_lock(hashtextextended('pausa-pagos:' || p_negocio, 0));
  select * into h from payout_holds where business_id = p_negocio and released_at is null order by (cause = 'equipo') desc, id limit 1;
  silla := exists (select 1 from payout_holds s where s.business_id = p_negocio and s.released_at is null and s.cause <> 'traspaso');
  update stripe_accounts set payouts_paused = h.id is not null, paused_reason = left(h.reason, 300), paused_at = h.held_at, paused_by = h.held_by, payouts_sync_at = now(), updated_at = now()
   where business_id = p_negocio and payouts_paused is distinct from (h.id is not null);
  update member_payout_accounts set payouts_paused = silla, payouts_sync_at = now(), updated_at = now()
   where business_id = p_negocio and payouts_paused is distinct from silla;
  return null;
end $$;
create or replace function cuenta_nace_con_pausa() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare p boolean;
begin
  perform pg_advisory_xact_lock(hashtextextended('pausa-pagos:' || new.business_id, 0));
  p := exists (select 1 from payout_holds h where h.business_id = new.business_id and h.released_at is null and (tg_table_name = 'stripe_accounts' or h.cause <> 'traspaso'));
  if p and not new.payouts_paused then new.payouts_paused := true; new.payouts_sync_at := now();
  elsif not p and new.payouts_paused and tg_op = 'UPDATE' then new.payouts_paused := false; new.payouts_sync_at := now(); end if;
  return new;
end $$;

revoke execute on function payout_holds_aplicar(), cuenta_nace_con_pausa() from public;

-- La devolución que sale sola: lo que Stripe cobró a quien ya no manda en el negocio no necesita la decisión de una persona (sin review_id). Solo de un cobro de Pro o de un patrocinio.
alter table gateway_refunds alter column review_id drop not null;
alter table gateway_refunds drop constraint if exists gateway_refunds_decidida_check;
alter table gateway_refunds add constraint gateway_refunds_decidida_check check (review_id is not null or (medio = 'refund' and subject_kind in ('subscription_charges', 'offsession_charges'))) not valid;
alter table gateway_refunds validate constraint gateway_refunds_decidida_check;
-- Lo que espera al banco o quedó confirmado sin aplicarse, por negocio (lib/suscripcion.ts), y los traspasos que el barrido vence.
create index if not exists payment_actions_renovacion_idx on payment_actions (business_id) where kind = 'renovacion' and status in ('pendiente', 'verificada');
create index if not exists negocio_traspasos_vence_idx on negocio_traspasos (expires_at) where status = 'offered';
create index if not exists negocio_traspasos_tel_idx on negocio_traspasos (to_phone_hash) where status = 'offered';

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

insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, title, body) values
  ('traspaso_codigo', 'crit', null, true, 'siempre', false, false, '{"es":"Código para pasar tu negocio","en":"Code to hand over your business"}', '{"es":"{codigo} es tu código para pasar {negocio}. No lo compartas con nadie. Vence en {min} minutos.","en":"{codigo} is your code to hand over {negocio}. Do not share it with anyone. It expires in {min} minutes."}'),
  ('traspaso_invitacion', 'crit', null, true, 'siempre', false, false, '{"es":"Te quieren pasar un negocio","en":"Someone wants to hand you a business"}', '{"es":"Alguien quiere pasarte un negocio en To''Latino. Entra con este teléfono antes de 7 días para verlo y decidir: {enlace}","en":"Someone wants to hand you a business on To''Latino. Sign in with this phone within 7 days to see it and decide: {enlace}"}'),
  ('traspaso_pedido', 'crit', null, true, 'siempre', true, false, '{"es":"Pediste pasar tu negocio","en":"You asked to hand over your business"}', '{"es":"Pediste pasar {negocio} al teléfono que termina en {l4}. Si no fuiste tú, cancélalo en To''Latino, en Ajustes.","en":"You asked to hand over {negocio} to the phone ending in {l4}. If it wasn''t you, cancel it on To''Latino, in Settings."}'),
  ('traspaso_aceptado', 'crit', null, true, 'siempre', true, false, '{"es":"Aceptaron tu negocio","en":"Your business was accepted"}', '{"es":"{persona} aceptó recibir {negocio}. El equipo de To''Latino lo revisa antes de aplicarlo. Hasta entonces puedes cancelarlo en Ajustes.","en":"{persona} accepted {negocio}. The To''Latino team reviews it before applying it. Until then you can cancel it in Settings."}'),
  ('traspaso_no_acepto', 'tx', null, false, 'nunca', true, false, '{"es":"No aceptaron tu negocio","en":"Your business was not accepted"}', '{"es":"No aceptaron recibir {negocio}. Sigue siendo tuyo.","en":"The handover of {negocio} was declined. It is still yours."}'),
  ('traspaso_cancelado', 'tx', null, false, 'nunca', true, false, '{"es":"Se canceló el traspaso","en":"The handover was canceled"}', '{"es":"El dueño de {negocio} canceló el traspaso. No tienes que hacer nada.","en":"The owner of {negocio} canceled the handover. You don''t need to do anything."}'),
  ('traspaso_rechazado', 'tx', null, false, 'nunca', true, false, '{"es":"No se aprobó el traspaso","en":"The handover was not approved"}', '{"es":"El equipo de To''Latino no aprobó el traspaso de {negocio}. El dueño sigue siendo el mismo. Motivo: {motivo}","en":"The To''Latino team did not approve the handover of {negocio}. The owner stays the same. Reason: {motivo}"}'),
  ('traspaso_cerrado', 'tx', null, false, 'nunca', true, false, '{"es":"El traspaso se cerró","en":"The handover was closed"}', '{"es":"El traspaso de {negocio} se cerró sin aplicarse, porque cambió su dueño o la cuenta de una de las dos personas. Si tienes dudas, escribe a Soporte.","en":"The handover of {negocio} was closed without being applied, because its owner or one of the two accounts changed. If you have questions, contact Support."}'),
  ('traspaso_aplicado', 'biz', null, false, 'nunca', true, false, '{"es":"Ya eres el dueño","en":"You are now the owner"}', '{"es":"{negocio} ya es tuyo. Revisa en Equipo quién entra al panel ({panel}) y en Puerta quién escanea ({puerta}).","en":"{negocio} is now yours. Check in Team who can open the dashboard ({panel}) and in Door who can scan ({puerta})."}'),
  ('traspaso_cuenta_cobro', 'biz', null, false, 'nunca', true, false, '{"es":"Confirma la cuenta de cobro","en":"Confirm the payout account"}', '{"es":"Los envíos al banco de {negocio} están en pausa hasta que confirmes que su cuenta de cobro es tuya.","en":"Bank payouts for {negocio} are on hold until you confirm that its payout account is yours."}')
on conflict (key) do nothing;

revoke execute on function negocio_traspasos_fija(), users_traspaso_prioridad(), caso_partes(bigint) from public;
select tolatino_privilegios();
commit;
