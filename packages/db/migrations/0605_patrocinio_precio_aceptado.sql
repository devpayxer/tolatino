-- 0605 · Seguridad · S-48 (23 dic) · La renovación sola de un patrocinio (de un negocio o de un evento) nunca cobra más de lo que aceptó quien la paga.
--   · renew_ok_cents: lo más que aceptó para la próxima renovación (vacío = lo que pagó, price_cents). Lo escribe solo quien paga, desde el panel.
--   · renew_avisado_cents: el precio del que ya se le avisó: un aviso por precio.
--   · patrocinio_aviso_subida_dias: cuántos días antes de terminar se avisa (Super Admin › Configuración › Crecimiento).
-- Idempotente.
begin;
set local lock_timeout = '10s';
alter table sponsorships add column if not exists renew_ok_cents integer, add column if not exists renew_avisado_cents integer;
alter table event_sponsorships add column if not exists renew_ok_cents integer, add column if not exists renew_avisado_cents integer;
do $$ declare t text; begin
  foreach t in array array['sponsorships', 'event_sponsorships'] loop
    if not exists (select 1 from pg_constraint where conname = t || '_renov_ok_check') then
      execute format('alter table %I add constraint %I check (renew_ok_cents > 0 and renew_avisado_cents > 0) not valid', t, t || '_renov_ok_check');
      execute format('alter table %I validate constraint %I', t, t || '_renov_ok_check');
    end if;
  end loop;
end $$;
insert into config_keys (key, min, max, def, unit, section, label, help, editable, bloqueo, edit_in, sort) values
  ('patrocinio_aviso_subida_dias', 1, 30, 5, '{"es":"días","en":"days"}', 'crecimiento', '{"es":"Patrocinados · con cuántos días se avisa que subió el precio","en":"Sponsored · days of notice when the price goes up"}',
    '{"es":"Si el precio sube y un patrocinio se renueva solo, se avisa a quien lo paga estos días antes de que termine. Sin su OK no se renueva ni se cobra. Vale para negocios y eventos.","en":"If the price goes up and a sponsorship renews on its own, whoever pays for it is notified this many days before it ends. Without their OK it does not renew and nothing is charged. Applies to businesses and events."}', true, null, null, 1024)
on conflict (key) do nothing;
insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, title, body) values
  ('biz_patrocinio_subio', 'biz', null, false, 'nunca', true, false, 'negocio', '{"es":"El patrocinio va a costar más","en":"Your sponsorship will cost more"}', '{"es":"Pagaste {total} por el patrocinio de {negocio} en {donde} y renovarlo cuesta {monto}. Acéptalo en tu panel antes del {hasta}. Sin tu OK termina ese día y no se cobra nada.","en":"You paid {total} for the {negocio} sponsorship in {donde} and renewing it costs {monto}. Accept it in your dashboard before {hasta}. Without your OK it ends that day and nothing is charged."}'),
  ('biz_patevt_subio', 'biz', null, false, 'nunca', true, false, 'negocio', '{"es":"El patrocinio de tu evento va a costar más","en":"Your event sponsorship will cost more"}', '{"es":"Pagaste {total} por el patrocinio de {evento} y renovarlo cuesta {monto}. Acéptalo en tu panel antes del {hasta}. Sin tu OK termina ese día y no se cobra nada.","en":"You paid {total} for the {evento} sponsorship and renewing it costs {monto}. Accept it in your dashboard before {hasta}. Without your OK it ends that day and nothing is charged."}')
on conflict (key) do nothing;
commit;
