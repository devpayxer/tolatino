-- 0591 · 23 dic · Hogar H-1b, pieza 2 (docs/diseno/plan/hogar-1b.md, P2; decisión DE) · El aviso al cliente que tiene algo vivo con un negocio que dejó de dar servicio
-- (lib/negocio-se-fue.ts). Uno por negocio, sin decir por qué. No cancela, no cobra y no devuelve nada. Sin SMS. Dos versiones: con el nombre y, para Doctores y las
-- inscripciones reservadas (consejería, oración), neutra: sin el nombre del lugar y sin texto en la pantalla bloqueada.
--
-- compatible: solo añade dos plantillas de aviso; la app anterior no las usa. Vuelta atrás: puede quedarse. Repetible.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, sms_enlace, biz_pref, title, body) values
  ('negocio_se_fue', 'tx', null, false, 'nunca', true, false, 'cliente', false, null, '{"es":"Sobre lo tuyo con {negocio}","en":"About what you have with {negocio}"}',
    '{"es":"{negocio} no está recibiendo nada nuevo por ahora. Lo que ya te aceptó sigue igual. Si prefieres no esperar, abre lo tuyo y míralo ahí: te dice qué puedes hacer.","en":"{negocio} is not taking anything new right now. What it already accepted stays the same. If you would rather not wait, open what is yours and check there: it tells you what you can do."}'),
  ('sal_negocio_se_fue', 'tx', null, false, 'nunca', true, true, 'cliente', false, null, '{"es":"Sobre algo que tienes en curso","en":"About something you have in progress"}',
    '{"es":"Quien te atiende no está recibiendo nada nuevo por ahora. Lo que ya te aceptó sigue igual. Detalles en la app.","en":"The place you booked with is not taking anything new right now. What it already accepted stays the same. Details in the app."}')
on conflict (key) do nothing;

commit;
