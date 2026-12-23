-- 0591 · 23 dic · Hogar H-1b, pieza 2 (docs/diseno/plan/hogar-1b.md, P2; decisión DE) · El aviso al cliente que tiene algo vivo con un negocio que dejó de dar servicio
-- (lib/negocio-se-fue.ts). Uno por negocio, sin decir por qué. No cancela, no cobra y no devuelve nada.
--
-- compatible: solo añade una plantilla de aviso; la app anterior no la usa. Vuelta atrás: puede quedarse. Repetible.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, sms_enlace, biz_pref, title, body) values
  ('negocio_se_fue', 'tx', null, false, 'sin_push', true, false, 'cliente', false, null, '{"es":"Sobre lo tuyo con {negocio}","en":"About what you have with {negocio}"}',
    '{"es":"{negocio} no está recibiendo nada nuevo por ahora. Lo que ya te aceptó sigue igual. Si prefieres no esperar, ábrelo: ahí puedes cancelarlo o pedir ayuda.","en":"{negocio} is not taking anything new right now. What it already accepted stays the same. If you would rather not wait, open it: you can cancel it or ask for help there."}')
on conflict (key) do nothing;

commit;
