-- 0960 · 23 dic · Noche: cuando el local cierra una mesa en la puerta, el cliente recibe un aviso con lo que pasó con su depósito y por dónde pedir ayuda.
--   {dinero} lo arma la app (lib/noche-reservas.ts › depositoAlCerrar) con lo que de verdad se cobró. El texto no dice qué tipo de lugar es
--   y en la pantalla bloqueada no se lee (push_private: habla de identificación y de dinero).
-- compatible: dos avisos nuevos que la app anterior no lee. Vuelta atrás: ninguna, pueden quedarse. Repetible.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';
insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, biz_pref, title, body) values
  ('noche_nollego', 'tx', 'cit', true, 'sin_push', true, true, 'cliente', null, '{"es":"Tu reserva se cerró","en":"Your booking was closed"}',
    '{"es":"{negocio} marcó que no llegaste a tu reserva para {noche}.{dinero} Si no fue así, abre tu reserva y pide ayuda.","en":"{negocio} marked that you did not make it to your booking for {noche}.{dinero} If that is not right, open your booking and ask for help."}'),
  ('noche_noid', 'tx', 'cit', true, 'sin_push', true, true, 'cliente', null, '{"es":"Tu reserva se cerró","en":"Your booking was closed"}',
    '{"es":"{negocio} marcó que no entraste a tu reserva para {noche} por falta de identificación.{dinero} Si no fue así, abre tu reserva y pide ayuda.","en":"{negocio} marked that you were not let in to your booking for {noche} because of missing ID.{dinero} If that is not right, open your booking and ask for help."}')
on conflict (key) do nothing;
commit;
