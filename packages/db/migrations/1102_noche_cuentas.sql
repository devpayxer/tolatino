-- 1102 · Vida Nocturna (docs/diseno/plan/noche-completa.md · No-1): la mesa con depósito que nadie marcó se pregunta a los dos antes de decidir de quién es el
-- dinero (decisión 1), lo que se les dice, el cover de cualquier noche y el plazo en Configuración. Los estados son details y status_detail de operations
-- (por_aclarar, nadie_dijo, en_ayuda): ni una tabla ni una columna nueva. Repetible.
-- compatible: plantillas y una clave que la app anterior no lee. En los minutos entre esta migración y la app nueva, biz_noche_alt_ok (al local) puede salir con «{dinero}»
-- escrito, como pasó con 0222; noche_cover sigue valiendo con lo que manda la de antes. Vuelta atrás: ninguna, pueden quedarse.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

insert into config_keys (key, min, max, def, unit, section, label, help, editable, bloqueo, edit_in, sort) values
  ('noche_aclarar_h', 24, 120, 48, '{"es":"h","en":"h"}', 'noche',
    '{"es":"Mesa sin marcar: horas para que el cliente y el local digan si llegaron","en":"Unmarked table: hours for the customer and the venue to say whether they arrived"}',
    '{"es":"Solo mesas con depósito. Si callan los dos, el depósito vuelve al cliente; si dicen cosas distintas, lo decide el equipo. Un cambio solo toca las noches que se cierren después.","en":"Only tables with a deposit. If both stay silent, the deposit goes back to the customer; if they disagree, the team decides. A change only affects nights that close afterwards."}',
    true, null, null, 54)
on conflict (key) do update set min = excluded.min, max = excluded.max, def = excluded.def, unit = excluded.unit, section = excluded.section, label = excluded.label,
  help = excluded.help, editable = excluded.editable, bloqueo = excluded.bloqueo, edit_in = excluded.edit_in, sort = excluded.sort;

insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, biz_pref, title, body) values
  ('noche_duda', 'tx', 'cit', true, 'sin_push', true, true, 'cliente', null, '{"es":"¿Fuiste a tu reserva?","en":"Did you make it to your booking?"}',
    '{"es":"{negocio} no marcó si llegaste a tu reserva para {noche}. Dinos si fuiste: tienes {horas} horas. Si ninguno de los dos contesta, pedimos la devolución de tu depósito.","en":"{negocio} did not mark whether you made it to your booking for {noche}. Tell us if you went: you have {horas} hours. If neither of you answers, we request the refund of your deposit."}'),
  ('noche_duda_fin', 'tx', 'cit', true, 'sin_push', true, true, 'cliente', null, '{"es":"Tu reserva se cerró","en":"Your booking was closed"}',
    '{"es":"Tu reserva para {noche} en {negocio} se cerró: {que}.{dinero} Si no fue así, abre tu reserva y pide ayuda.","en":"Your booking for {noche} at {negocio} was closed: {que}.{dinero} If that is not right, open your booking and ask for help."}'),
  ('noche_duda_nadie', 'tx', 'cit', true, 'sin_push', true, true, 'cliente', null, '{"es":"Tu reserva se cerró","en":"Your booking was closed"}',
    '{"es":"Nadie dijo cómo terminó tu reserva para {noche} en {negocio}. {dinero}","en":"Nobody said how your booking for {noche} at {negocio} ended. {dinero}"}'),
  ('noche_duda_ayuda', 'tx', 'cit', true, 'sin_push', true, true, 'cliente', null, '{"es":"Revisamos tu reserva","en":"We are reviewing your booking"}',
    '{"es":"Tu respuesta y la de {negocio} sobre tu reserva para {noche} no aclaran lo que pasó. El equipo de To''Latino lo revisa; tu depósito sigue como está hasta entonces.","en":"Your answer and the one from {negocio} about your booking for {noche} do not settle what happened. The To''Latino team is reviewing it; your deposit stays as it is until then."}'),
  ('biz_noche_duda', 'biz', null, false, 'nunca', true, true, 'negocio', 'reservas', '{"es":"Una mesa quedó sin marcar","en":"A table was left unmarked"}',
    '{"es":"No marcaste si {cliente} llegó a su {servicio} para {noche}. Dilo en {horas} horas. Si ninguno de los dos contesta, su depósito vuelve al cliente.","en":"You did not mark whether {cliente} arrived for their {servicio} for {noche}. Say it within {horas} hours. If neither of you answers, the deposit goes back to the customer."}'),
  ('biz_noche_duda_fin', 'biz', null, false, 'nunca', true, true, 'negocio', 'reservas', '{"es":"La mesa sin marcar se cerró","en":"The unmarked table was closed"}',
    '{"es":"{servicio} de {cliente} para {noche}: {que}. El depósito cobrado se queda contigo.","en":"{servicio} of {cliente} for {noche}: {que}. You keep the deposit that was charged."}'),
  ('biz_noche_duda_nadie', 'biz', null, false, 'nunca', true, true, 'negocio', 'reservas', '{"es":"La mesa sin marcar se cerró","en":"The unmarked table was closed"}',
    '{"es":"Nadie dijo si {cliente} llegó a su {servicio} para {noche}.{dinero}","en":"Nobody said whether {cliente} arrived for their {servicio} for {noche}.{dinero}"}'),
  ('biz_noche_duda_ayuda', 'biz', null, false, 'nunca', true, true, 'negocio', 'reservas', '{"es":"Revisamos una mesa","en":"We are reviewing a table"}',
    '{"es":"No está claro si {cliente} llegó a su {servicio} para {noche}. El equipo de To''Latino lo revisa; el depósito sigue como está hasta entonces.","en":"It is not clear whether {cliente} arrived for their {servicio} for {noche}. The To''Latino team is reviewing it; the deposit stays as it is until then."}')
on conflict (key) do nothing;

-- Solo si nadie los cambió a mano (como 0222): lo que editó el Super Admin manda.
-- El cover sube también para otra noche, o a partir de cierta hora: el texto ya no dice «Esta noche».
update notif_templates set body = '{"es":"El cover de {negocio} para {noche} ahora es {cover}. Lo que ya mandaste no cambia: {puerta}","en":"The cover at {negocio} for {noche} is now {cover}. What you already sent does not change: {puerta}"}'::jsonb, updated_at = now()
 where key = 'noche_cover'
   and body->>'es' = 'Esta noche el cover de {negocio} es {cover}. Lo que ya mandaste no cambia: {puerta}'
   and body->>'en' = 'Tonight {negocio}''s cover is {cover}. What you already sent does not change: {puerta}';
-- Al aceptar la otra hora, el local también sabe si el depósito se cobró de verdad.
update notif_templates set body = '{"es":"{cliente} aceptó las {hora}. Mesa confirmada.{dinero}","en":"{cliente} accepted {hora}. Table confirmed.{dinero}"}'::jsonb, updated_at = now()
 where key = 'biz_noche_alt_ok'
   and body->>'es' = '{cliente} aceptó las {hora}. Mesa confirmada.'
   and body->>'en' = '{cliente} accepted {hora}. Table confirmed.';

commit;
