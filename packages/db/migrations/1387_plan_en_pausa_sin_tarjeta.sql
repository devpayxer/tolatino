-- 1387 · 25 dic · Un plan del Hogar cuya tarjeta ya no está guardada queda en pausa al tercer intento: ese día también se entera el negocio (se quitan sus visitas sin pagar).
-- A la persona se lo dice plan_sin_tarjeta con lo que sigue (lib/planes.ts › falloPlan); al negocio le faltaba su aviso, porque biz_plan_sin_tarjeta dice que no tiene que hacer nada.
-- compatible: la app anterior no usa esta plantilla. Vuelta atrás: puede quedarse. Repetible. Nada se borra.
begin;
set local lock_timeout = '5s';
insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, biz_pref, title, body) values
  ('biz_plan_sin_tarjeta_pausa', 'tx', null, true, 'sin_push', true, false, 'negocio', null, '{"es":"Un plan quedó en pausa","en":"A plan was paused"}',
    '{"es":"El plan de {cliente} ({plan}) quedó en pausa: tres veces no se pudo cobrar porque no tiene una tarjeta que sirva. Se quitaron sus visitas sin pagar. Sigue cuando elija otra tarjeta.","en":"The plan for {cliente} ({plan}) was paused: it could not be charged three times because it has no working card. Its unpaid visits were removed. It continues when they choose another card."}')
on conflict (key) do nothing;
commit;
