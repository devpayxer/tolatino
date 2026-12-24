-- 0625 · 24 dic (S-104, POR-10 y BEL-10) · «No llegó» se puede contestar con «Sí fui», y el negocio lo deshace si se equivocó.
--   · help_requests: el motivo 'sifui'. · Configuración: cuánto tiene la persona para contestar y cuánto el negocio para deshacerlo.
--   · Avisos: lo que marcaron estuvo mal; el negocio no contestó; «No vino» de una visita. El de Doctores dice cuánto tiempo tiene (solo si el texto sigue siendo el de fábrica).
-- Idempotente. Volver atrás: la app anterior no usa nada de esto.
begin;
set local lock_timeout = '10s';
do $$
declare
  motivo_nuevo constant text := 'sifui';
  de_hoy text; ampliada text;
begin
  select pg_get_constraintdef(oid) into de_hoy from pg_constraint where conrelid = 'help_requests'::regclass and conname = 'help_requests_reason_check';
  if position(quote_literal(motivo_nuevo) in coalesce(de_hoy, '')) > 0 then return; end if;
  ampliada := regexp_replace(regexp_replace(de_hoy, '\s+NOT VALID$', ''), '^(CHECK \(\(reason = ANY \(ARRAY\[[^]]*)\]', '\1, ' || quote_literal(motivo_nuevo) || '::text]');
  if ampliada is null or position(quote_literal(motivo_nuevo) in ampliada) = 0 then raise exception 'help_requests_reason_check no tiene la forma esperada: %', coalesce(de_hoy, '(no existe)'); end if;
  alter table help_requests drop constraint help_requests_reason_check;
  execute format('alter table help_requests add constraint %I %s not valid', 'help_requests_reason_check', ampliada);
  alter table help_requests validate constraint help_requests_reason_check;
end $$;

insert into config_keys (key, min, max, def, unit, section, label, help, editable, bloqueo, edit_in, sort) values
  ('cita_nollego_resp_h', 12, 72, 24, '{"es":"horas","en":"hours"}', 'salud_pro', '{"es":"«No llegó»: horas para contestar «Sí fui»","en":"“No-show”: hours to reply “I was there”"}',
    '{"es":"Citas de todas las categorías. Desde que el negocio marca que no llegó, el cliente puede decir que sí fue. Hasta entonces el depósito queda detenido. Si lo dice y el negocio no contesta en su plazo, vuelve al cliente; si no están de acuerdo, decide el equipo.","en":"Bookings in every category. From when the business marks a no-show, the customer can say they came. Until then the deposit is on hold. If they say so and the business does not reply in time, it goes back to the customer; if they disagree, the team decides."}', true, null, null, 1625),
  ('cita_nollego_deshacer_min', 5, 60, 15, '{"es":"minutos","en":"minutes"}', 'salud_pro', '{"es":"«No llegó»: minutos para deshacerlo","en":"“No-show”: minutes to undo it"}',
    '{"es":"Si el negocio lo marcó por error, en estos minutos la cita vuelve a como estaba y se le avisa al cliente.","en":"If the business marked it by mistake, within these minutes the booking goes back to how it was and the customer is notified."}', true, null, null, 1626)
on conflict (key) do nothing;

insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, biz_pref, title, body) values
  ('cita_noshow_fix', 'tx', null, true, 'sin_push', true, false, 'cliente', null, '{"es":"Fue un error: tu cita sigue","en":"It was a mistake: your booking stands"}',
    '{"es":"{negocio} corrigió que no llegaste a tu cita del {dia} a las {hora}. Tu cita sigue en pie.","en":"{negocio} corrected the no-show on your {dia} booking at {hora}. Your booking still stands."}'),
  ('sal_cita_noshow_fix', 'tx', null, true, 'sin_push', true, true, 'cliente', null, '{"es":"Fue un error: tu cita sigue","en":"It was a mistake: your appointment stands"}',
    '{"es":"Corrigieron que no llegaste a tu cita del {dia} a las {hora}. Tu cita sigue en pie.","en":"The no-show on your {dia} appointment at {hora} was corrected. Your appointment still stands."}'),
  ('cita_sifui_ok', 'tx', null, true, 'sin_push', true, false, 'cliente', null, '{"es":"Vale lo que dijiste: sí fuiste","en":"Your word stands: you came"}',
    '{"es":"{negocio} no contestó sobre tu cita del {dia}: vale que sí fuiste.{dinero}","en":"{negocio} did not reply about your {dia} booking: it stands that you came.{dinero}"}'),
  ('sal_sifui_ok', 'tx', null, true, 'sin_push', true, true, 'cliente', null, '{"es":"Vale lo que dijiste: sí fuiste","en":"Your word stands: you came"}',
    '{"es":"No contestaron sobre tu cita del {dia}: vale que sí fuiste. Detalles en la app.","en":"They did not reply about your {dia} appointment: it stands that you came. Details in the app."}'),
  ('biz_cita_sifui_ok', 'biz', null, true, 'sin_push', true, false, 'negocio', 'citas', '{"es":"No contestaste «Sí fui»","en":"You did not answer “I was there”"}',
    '{"es":"{cliente} dijo que sí llegó a su cita {num} del {dia} y no contestaste a tiempo: vale lo que dijo.{dinero}","en":"{cliente} said they came to their {dia} booking {num} and you did not reply in time: their word stands.{dinero}"}'),
  ('biz_sal_sifui_ok', 'biz', null, true, 'sin_push', true, true, 'negocio', 'citas', '{"es":"No contestaste «Sí fui»","en":"You did not answer “I was there”"}',
    '{"es":"Sobre la cita {num} dijeron que sí llegaron y no contestaste a tiempo: vale lo que dijeron.","en":"For appointment {num} they said they came and you did not reply in time: their word stands."}'),
  ('vis_noshow', 'tx', null, false, 'nunca', true, false, 'cliente', null, '{"es":"Marcaron que no fuiste","en":"You were marked as a no-show"}',
    '{"es":"{negocio} marcó que no llegaste ({cuando}). No te cuesta nada. Si sí fuiste, dilo desde la Ayuda de tu visita.","en":"{negocio} marked that you did not come ({cuando}). It costs you nothing. If you did come, say so from Help in your visit."}')
on conflict (key) do nothing;
update notif_templates set body = '{"es":"Marcaron que no llegaste a tu cita del {dia} a las {hora}.{dinero}","en":"You were marked as a no-show for your {dia} appointment at {hora}.{dinero}"}'::jsonb
 where key = 'sal_cita_noshow' and body->>'es' = 'Marcaron que no llegaste a tu cita del {dia} a las {hora}. Si no fue así, escríbeles desde la app.';

select tolatino_privilegios();
commit;
