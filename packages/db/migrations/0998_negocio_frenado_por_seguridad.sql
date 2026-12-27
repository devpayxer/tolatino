-- 0998 · 24 dic (decisiones IS e IY) · Seguridad · S-46 · Cuando el equipo oculta, suspende o cierra un negocio por seguridad.
--   · payout_holds admite la causa 'seguridad': sus pagos al banco quedan en pausa en la misma transacción y solo la cierra una decisión del equipo con motivo (volver a
--     mostrar el negocio no la cierra). Lo que el dueño lee en Cobros es un texto neutro; el motivo del equipo queda en la auditoría.
--   · negocio_se_fue: uno oculto por seguridad cuenta como ido: no cobra cuotas, planes ni renovaciones. Oculto por otra cosa, no.
--   · Una persona del equipo quitada por seguridad: business_members.pay_frozen_at congela SU cuenta de cobro, si la tiene o cuando la conecte. Vale también para otra fila de la misma persona en ese negocio (si sale y la vuelven a invitar). Restaurar el negocio no la suelta.
--   · cup_frenar: los códigos canjeados y sin usar de un negocio frenado vuelven a monedas, con el mismo asiento inverso que al vencer. De otro negocio, nada.
--   · Avisos: al cliente, que se canceló y qué pasa con su dinero, sin decir por qué; al negocio, que no se ve y que sus pagos están en pausa.
-- compatible: la causa nueva y las plantillas no las lee la app anterior; negocio_se_fue solo cambia para lo oculto con causa 'seguridad'. Repetible. Nada se borra.
-- Vuelta atrás: negocio_se_fue como en 0555; lo demás puede quedarse.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

alter table payout_holds drop constraint if exists payout_holds_cause_check;
alter table payout_holds add constraint payout_holds_cause_check check (cause in ('equipo', 'suspension', 'seguridad'));

alter table business_members add column if not exists pay_frozen_at timestamptz;
alter table business_members add column if not exists pay_frozen_by uuid references users(id);

-- Como en 0700, y además la silla con los pagos de su persona congelados sigue en pausa aunque el negocio ya no tenga ninguna causa.
create or replace function silla_congelada(p_member uuid) returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from business_members m join business_members z on z.business_id = m.business_id and z.pay_frozen_at is not null
                  and (z.id = m.id or z.user_id = m.user_id or z.phone = m.phone) where m.id = p_member) $$;
revoke execute on function silla_congelada(uuid) from public;
create or replace function payout_holds_aplicar() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare h payout_holds; p_negocio text := new.business_id;
begin
  perform pg_advisory_xact_lock(hashtextextended('pausa-pagos:' || p_negocio, 0));
  select * into h from payout_holds where business_id = p_negocio and released_at is null order by (cause = 'equipo') desc, (cause = 'seguridad') desc, id limit 1;
  update stripe_accounts set payouts_paused = h.id is not null, paused_reason = left(h.reason, 300), paused_at = h.held_at, paused_by = h.held_by,
         payouts_sync_at = case when payouts_paused is distinct from (h.id is not null) then now() else payouts_sync_at end, updated_at = now()
   where business_id = p_negocio and (payouts_paused, paused_reason, paused_at, paused_by) is distinct from (h.id is not null, left(h.reason, 300), h.held_at, h.held_by);
  update member_payout_accounts a set payouts_paused = z.p, payouts_sync_at = now(), updated_at = now()
    from (select m.id, h.id is not null or silla_congelada(m.id) as p from business_members m where m.business_id = p_negocio) z
   where a.business_id = p_negocio and a.member_id = z.id and a.payouts_paused is distinct from z.p;
  return null;
end $$;
create or replace function cuenta_nace_con_pausa() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare p boolean; h payout_holds;
begin
  perform pg_advisory_xact_lock(hashtextextended('pausa-pagos:' || new.business_id, 0));
  select * into h from payout_holds x where x.business_id = new.business_id and x.released_at is null order by (x.cause = 'equipo') desc, (x.cause = 'seguridad') desc, x.id limit 1;
  p := h.id is not null or silla_congelada((to_jsonb(new)->>'member_id')::uuid);
  if h.id is not null and tg_table_name = 'stripe_accounts' then new.paused_reason := left(h.reason, 300); new.paused_at := h.held_at; new.paused_by := h.held_by; end if;
  if p and not new.payouts_paused then new.payouts_paused := true; new.payouts_sync_at := now();
  elsif not p and new.payouts_paused and tg_op = 'UPDATE' then new.payouts_paused := false; new.payouts_sync_at := now(); end if;
  return new;
end $$;
create or replace function business_members_congela() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('pausa-pagos:' || new.business_id, 0));
  update member_payout_accounts a set payouts_paused = z.p, payouts_sync_at = now(), updated_at = now()
    from (select m.id, silla_congelada(m.id) or exists (select 1 from payout_holds h where h.business_id = new.business_id and h.released_at is null) as p from business_members m where m.business_id = new.business_id) z
   where a.business_id = new.business_id and a.member_id = z.id and a.payouts_paused is distinct from z.p;
  return null;
end $$;
revoke execute on function business_members_congela() from public;
revoke execute on function payout_holds_aplicar() from public;
revoke execute on function cuenta_nace_con_pausa() from public;
drop trigger if exists business_members_congela on business_members;
create trigger business_members_congela after update of pay_frozen_at on business_members for each row when (old.pay_frozen_at is distinct from new.pay_frozen_at) execute function business_members_congela();

create or replace function negocio_se_fue(p_negocio text) returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (
    select 1 from businesses b where b.id = p_negocio
       and (b.status in ('suspended', 'closed', 'merged') or (b.status = 'hidden' and b.hidden_cause = 'seguridad')
         or (not exists (select 1 from business_members m where m.business_id = b.id and m.kind = 'owner' and m.status = 'active' and m.user_id is not null and persona_recibe(m.user_id))
             and exists (select 1 from business_members m join users u on u.id = m.user_id
                          where m.business_id = b.id and m.kind = 'owner' and not persona_recibe(u.id)
                            and (m.status = 'active' or m.status = 'removed' and m.removed_at >= u.delete_at - interval '30 days'))))) $$;

create or replace function cup_frenar(p_negocio text) returns table (persona uuid, codigo text, cupon bigint, monedas integer) language plpgsql set search_path = public, pg_temp as $$
declare x record; n int; dev bigint; prev text;
begin
  if not exists (select 1 from businesses b where b.id = p_negocio and b.status in ('hidden', 'suspended', 'closed') and b.hidden_cause = 'seguridad') then return; end if;
  for x in select r.id, r.user_id, r.code, r.coupon_id, r.coin_entry_id from coupon_redemptions r where r.business_id = p_negocio and r.status = 'issued' order by r.id limit 2000 for update skip locked loop
    n := mon_devolver(x.coin_entry_id, 'vencido');
    select id into dev from coin_entries where reverses_id = x.coin_entry_id;
    prev := cup_entrar();
    update coupon_redemptions set status = 'expired', expired_at = now(), return_entry_id = dev where coupon_redemptions.id = x.id;
    perform cup_salir(prev);
    if n > 0 then persona := x.user_id; codigo := x.code; cupon := x.coupon_id; monedas := n; return next; end if;
  end loop;
end $$;
revoke execute on function cup_frenar(text) from public;
grant execute on function cup_frenar(text) to tolatino_app;

-- Con los pagos congelados por seguridad no se fusiona ni cambia de dueño: primero el equipo decide qué pasa con ese dinero.
create or replace function pagos_congelados(p_negocio text) returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from payout_holds h where h.business_id = p_negocio and h.cause = 'seguridad' and h.released_at is null)
      or exists (select 1 from event_organizers o where o.business_id = p_negocio and o.pay_frozen_at is not null)
      or exists (select 1 from business_members m where m.business_id = p_negocio and m.pay_frozen_at is not null) $$;
revoke execute on function negocio_se_fue(text) from public;
grant execute on function negocio_se_fue(text) to tolatino_app;
revoke execute on function pagos_congelados(text) from public;
grant execute on function pagos_congelados(text) to tolatino_app;

insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, biz_pref, title, body) values
  ('seg_cx', 'tx', null, true, 'sin_push', true, false, 'cliente', null, '{"es":"Se canceló lo que tenías","en":"What you had was cancelled"}',
    '{"es":"{negocio} ya no está disponible en To''Latino: {cosa} {numero} se canceló. No es culpa tuya. {dinero}","en":"{negocio} is no longer available on To''Latino: {cosa} {numero} was cancelled. It is not your fault. {dinero}"}'),
  ('sal_seg_cx', 'tx', null, true, 'sin_push', true, true, 'cliente', null, '{"es":"Algo que tenías se canceló","en":"Something you had was cancelled"}',
    '{"es":"Se canceló y no es culpa tuya. Por favor no vayas. Mira los detalles y tu dinero en la app.","en":"It was cancelled and it is not your fault. Please do not go. See the details and your money in the app."}'),
  ('seg_cx_persona', 'tx', null, true, 'sin_push', true, false, 'cliente', null, '{"es":"Se canceló lo que tenías","en":"What you had was cancelled"}',
    '{"es":"La persona que te iba a atender en {negocio} ya no está disponible: {cosa} {numero} se canceló. No es culpa tuya. {dinero}","en":"The person who was going to see you at {negocio} is no longer available: {cosa} {numero} was cancelled. It is not your fault. {dinero}"}'),
  ('biz_seg_persona', 'biz', null, true, 'sin_push', true, false, 'negocio', null, '{"es":"Una persona de tu equipo ya no sale en tu página","en":"Someone on your team no longer shows on your page"}',
    '{"es":"{persona} no sale en la página de {negocio}. {motivo} Sus citas por hacer se cancelaron y a esos clientes les vuelve su dinero. Si tiene su propia cuenta de cobro, sus pagos están en pausa mientras lo revisamos.","en":"{persona} no longer shows on the {negocio} page. {motivo} Their upcoming appointments were cancelled and those customers get their money back. If they have their own payout account, its payouts are paused while we review it."}'),
  ('seg_persona_pagos', 'tx', null, true, 'sin_push', true, false, 'cliente', null, '{"es":"Tus pagos están en revisión","en":"Your payouts are under review"}',
    '{"es":"Los pagos de tu cuenta de cobro en {negocio} están en pausa mientras los revisamos. Si tienes dudas, escríbele a Soporte.","en":"Payouts to your account at {negocio} are on hold while we review them. If you have questions, contact Support."}'),
  ('seg_monedas', 'tx', null, false, 'nunca', true, false, 'cliente', null, '{"es":"Te devolvimos tus monedas","en":"Your coins are back"}',
    '{"es":"{negocio} ya no está disponible en To''Latino, así que tu código {codigo} no se puede usar. Te devolvimos {n} monedas.","en":"{negocio} is no longer available on To''Latino, so your code {codigo} cannot be used. We returned {n} coins."}'),
  ('biz_seg_frenado', 'biz', null, true, 'sin_push', true, false, 'negocio', null, '{"es":"Tu página no se ve por ahora","en":"Your page is not showing right now"}',
    '{"es":"{negocio} no se ve en To''Latino. {motivo} Lo que estaba por hacerse se canceló y a tus clientes les vuelve su dinero. Tus pagos al banco están en pausa mientras lo revisamos. Si crees que es un error, escribe a Soporte.","en":"{negocio} is not showing on To''Latino. {motivo} What was still to come was cancelled and your customers get their money back. Your bank payouts are paused while we review it. If you think it is a mistake, contact Support."}'),
  ('biz_seg_persona_sueltos', 'biz', null, false, 'nunca', true, false, 'negocio', null, '{"es":"Terminamos una revisión de tu equipo","en":"We finished a review of your team"}',
    '{"es":"Los pagos de la persona de tu equipo de {negocio} que estaban en pausa vuelven a salir en su día.","en":"The payouts of the {negocio} team member that were on hold go out on their day again."}'),
  ('biz_seg_sueltos', 'biz', null, false, 'nunca', true, false, 'negocio', null, '{"es":"Tus pagos siguen su curso","en":"Your payouts are back on"}',
    '{"es":"Terminamos de revisar los pagos de {negocio}: vuelven a salir a tu banco en su día.","en":"We finished reviewing the payouts of {negocio}: they go to your bank again on their day."}')
on conflict (key) do nothing;

select tolatino_privilegios();
commit;
