-- 0599 · 23 dic · Hogar H-1b (docs/diseno/plan/plazo-del-negocio.md, regla 8) · Los avisos al negocio dicen hasta cuándo contesta, y uno al abrir lo que llegó mientras no contaba.
--   · notif_templates.body_plazo: el texto con «Contesta antes de {vence}». La app nueva lo usa cuando tiene la hora y nadie editó la plantilla; la anterior sigue con `body`
--     (y sus minutos): nunca enseña una llave sin rellenar.
--   · biz_cita_abrir y biz_sal_cita_abrir (neutro, sin vista previa en el teléfono): el aviso al abrir, uno por negocio y apertura (lib/citas-aviso-abrir.ts).
--
-- compatible: una columna que admite nulo y dos plantillas nuevas. Repetible.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

alter table notif_templates add column if not exists body_plazo jsonb;
comment on column notif_templates.body_plazo is 'Variante del texto con {vence} (hasta cuándo contesta el negocio). Solo si la plantilla no se editó.';

update notif_templates set body_plazo = '{"es":"{cliente} pide {servicio} el {dia} a las {hora}{con}. Contesta antes de {vence}.","en":"{cliente} requests {servicio} on {dia} at {hora}{con}. Reply before {vence}."}' where key = 'biz_cita';
update notif_templates set body_plazo = '{"es":"{cliente} pide cambiar su cita a {dia} a las {hora}. Contesta antes de {vence}.","en":"{cliente} asks to move the booking to {dia} at {hora}. Reply before {vence}."}' where key = 'biz_cita_chg';
update notif_templates set body_plazo = '{"es":"Nueva solicitud de cita para el {dia} a las {hora}. Contesta antes de {vence}.","en":"New visit request for {dia} at {hora}. Reply before {vence}."}' where key = 'biz_sal_cita';
update notif_templates set body_plazo = '{"es":"{cliente} pide una consulta el {dia} a las {hora}{con}. Contesta antes de {vence}.","en":"{cliente} requests a consultation on {dia} at {hora}{con}. Reply before {vence}."}' where key = 'biz_pro_cita';

insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, sms_enlace, biz_pref, title, body)
select 'biz_cita_abrir', grp, pref, sms, sms_mode, push, push_private, app, sms_enlace, biz_pref, '{"es":"Citas por contestar","en":"Bookings to answer"}',
       '{"es":"Tienes {cuantas} por contestar. La primera vence antes de {vence}.","en":"You have {cuantas} to answer. The first one expires before {vence}."}'
  from notif_templates where key = 'biz_cita'
on conflict (key) do nothing;
insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, sms_enlace, biz_pref, title, body)
select 'biz_sal_cita_abrir', grp, pref, sms, sms_mode, push, push_private, app, sms_enlace, biz_pref, '{"es":"Solicitudes por contestar","en":"Requests to answer"}',
       '{"es":"Tienes {cuantas} por contestar. La primera vence antes de {vence}.","en":"You have {cuantas} to answer. The first one expires before {vence}."}'
  from notif_templates where key = 'biz_sal_cita'
on conflict (key) do nothing;

commit;
