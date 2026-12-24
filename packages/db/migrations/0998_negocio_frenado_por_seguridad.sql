-- 0998 · 24 dic (decisiones IS e IY) · Seguridad · S-46 · Cuando el equipo oculta, suspende o cierra un negocio por seguridad.
--   · payout_holds admite la causa 'seguridad': sus pagos al banco quedan en pausa en la misma transacción y solo la cierra una decisión del equipo con motivo (volver a
--     mostrar el negocio no la cierra). Lo que el dueño lee en Cobros es un texto neutro; el motivo del equipo queda en la auditoría.
--   · negocio_se_fue: uno oculto por seguridad cuenta como ido: no cobra cuotas, planes ni renovaciones. Oculto por otra cosa, no.
--   · Avisos: al cliente, que se canceló y qué pasa con su dinero, sin decir por qué; al negocio, que no se ve y que sus pagos están en pausa.
-- compatible: la causa nueva y las plantillas no las lee la app anterior; negocio_se_fue solo cambia para lo oculto con causa 'seguridad'. Repetible. Nada se borra.
-- Vuelta atrás: negocio_se_fue como en 0555; lo demás puede quedarse.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

alter table payout_holds drop constraint if exists payout_holds_cause_check;
alter table payout_holds add constraint payout_holds_cause_check check (cause in ('equipo', 'suspension', 'seguridad'));

create or replace function negocio_se_fue(p_negocio text) returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (
    select 1 from businesses b where b.id = p_negocio
       and (b.status in ('suspended', 'closed', 'merged') or (b.status = 'hidden' and b.hidden_cause = 'seguridad')
         or (not exists (select 1 from business_members m where m.business_id = b.id and m.kind = 'owner' and m.status = 'active' and m.user_id is not null and persona_recibe(m.user_id))
             and exists (select 1 from business_members m join users u on u.id = m.user_id
                          where m.business_id = b.id and m.kind = 'owner' and not persona_recibe(u.id)
                            and (m.status = 'active' or m.status = 'removed' and m.removed_at >= u.delete_at - interval '30 days'))))) $$;

insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, biz_pref, title, body) values
  ('seg_cx', 'tx', null, true, 'sin_push', true, false, 'cliente', null, '{"es":"Se canceló lo que tenías","en":"What you had was cancelled"}',
    '{"es":"{negocio} ya no está disponible en To''Latino: {cosa} {numero} se canceló. No es culpa tuya. {dinero}","en":"{negocio} is no longer available on To''Latino: {cosa} {numero} was cancelled. It is not your fault. {dinero}"}'),
  ('sal_seg_cx', 'tx', null, true, 'sin_push', true, true, 'cliente', null, '{"es":"Algo que tenías se canceló","en":"Something you had was cancelled"}',
    '{"es":"Se canceló y no es culpa tuya. Por favor no vayas. Mira los detalles y tu dinero en la app.","en":"It was cancelled and it is not your fault. Please do not go. See the details and your money in the app."}'),
  ('biz_seg_frenado', 'biz', null, true, 'sin_push', true, false, 'negocio', null, '{"es":"Tu página no se ve por ahora","en":"Your page is not showing right now"}',
    '{"es":"{negocio} no se ve en To''Latino. {motivo} Lo que estaba por hacerse se canceló y a tus clientes les vuelve su dinero. Tus pagos al banco están en pausa mientras lo revisamos. Si crees que es un error, escribe a Soporte.","en":"{negocio} is not showing on To''Latino. {motivo} What was still to come was cancelled and your customers get their money back. Your bank payouts are paused while we review it. If you think it is a mistake, contact Support."}'),
  ('biz_seg_sueltos', 'biz', null, false, 'nunca', true, false, 'negocio', null, '{"es":"Tus pagos siguen su curso","en":"Your payouts are back on"}',
    '{"es":"Terminamos de revisar los pagos de {negocio}: vuelven a salir a tu banco en su día.","en":"We finished reviewing the payouts of {negocio}: they go to your bank again on their day."}')
on conflict (key) do nothing;

select tolatino_privilegios();
commit;
