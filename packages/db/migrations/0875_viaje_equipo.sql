-- 0875 · 23 dic · Transporte TR-1 (regla 12 de docs/diseno/plan/transporte-tr1-dinero-salidas.md). Los avisos de cuando el equipo cancela o cierra un viaje.
-- El motor: apps/web/lib/admin-viajes.ts.
-- compatible: solo filas nuevas en notif_templates; la app anterior no las lee.
-- Vuelta atrás: ninguna hace falta; las filas se quedan sin uso.
begin;
set local lock_timeout = '3s';
set local statement_timeout = '30s';
insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, sms_enlace, biz_pref, title, body) values
  ('viaje_equipo_cx', 'tx', 'cit', true, 'sin_push', true, false, 'cliente', false, null, '{"es":"Cancelamos tu reserva","en":"We cancelled your booking"}',
    '{"es":"El equipo de To''Latino canceló tu reserva del {dia} a las {hora} con {negocio}: {motivo}. {dinero}","en":"The To''Latino team cancelled your {dia} booking at {hora} with {negocio}: {motivo}. {dinero}"}'),
  ('biz_viaje_equipo_cx', 'biz', null, true, 'sin_push', true, false, 'negocio', false, 'citas', '{"es":"El equipo canceló un viaje","en":"The team cancelled a trip"}',
    '{"es":"El equipo de To''Latino canceló el viaje de {cliente} del {dia} a las {hora}: {motivo}.{dinero}","en":"The To''Latino team cancelled the {dia} trip with {cliente} at {hora}: {motivo}.{dinero}"}'),
  ('viaje_equipo_fin', 'tx', 'cit', false, 'sin_push', true, false, 'cliente', false, null, '{"es":"Tu viaje se cerró","en":"Your trip closed"}',
    '{"es":"El equipo de To''Latino marcó como terminado tu viaje del {dia} con {negocio}: {motivo}. Si algo no salió bien, tienes 7 días para pedir ayuda desde el viaje.","en":"The To''Latino team marked your {dia} trip with {negocio} as finished: {motivo}. If something went wrong, you have 7 days to ask for help from the trip."}')
on conflict (key) do nothing;
commit;
