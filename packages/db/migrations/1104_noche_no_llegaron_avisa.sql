-- 1104 · Vida Nocturna (S-83 · KB): si el local contesta «No llegaron» por una mesa que nadie marcó, el cliente recibe un aviso con su depósito y su plazo completo para contestar.
-- Sin interruptor en Avisos (pref null): calla y pierde el depósito, así que no se puede apagar. Repetible.
-- compatible: una plantilla que la app anterior no usa y dos textos; los de noche_duda y Configuración valen con lo que ella manda.
-- Vuelta atrás: ninguna, pueden quedarse.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, biz_pref, title, body) values
  ('noche_duda_no', 'tx', null, true, 'sin_push', true, true, 'cliente', null, '{"es":"El local dice que no llegaste","en":"The venue says you did not arrive"}',
    '{"es":"{negocio} dice que no llegaste a tu reserva para {noche}, a las {hora}. {dinero} ¿Estuviste? Abre tu reserva y toca «Sí estuve».","en":"{negocio} says you did not arrive for your booking for {noche}, at {hora}. {dinero} Were you there? Open your booking and tap “I was there”."}')
on conflict (key) do nothing;

-- Solo si nadie los cambió a mano: lo que editó el Super Admin manda.
update notif_templates set body = '{"es":"{negocio} no marcó si llegaste a tu reserva para {noche}. Dinos si fuiste: tienes {horas} horas. Si el local dice que no llegaste, te avisamos y tienes otras {horas} horas para contestar. Si ninguno de los dos contesta, pedimos que tu depósito vuelva a ti.","en":"{negocio} did not mark whether you made it to your booking for {noche}. Tell us if you went: you have {horas} hours. If the venue says you did not arrive, we let you know and you have another {horas} hours to answer. If neither of you answers, we request that your deposit go back to you."}'::jsonb, updated_at = now()
 where key = 'noche_duda'
   and body->>'es' = '{negocio} no marcó si llegaste a tu reserva para {noche}. Dinos si fuiste: tienes {horas} horas. Si contesta solo uno, vale lo que diga; si ninguno de los dos contesta, pedimos que tu depósito vuelva a ti.'
   and body->>'en' = '{negocio} did not mark whether you made it to your booking for {noche}. Tell us if you went: you have {horas} hours. If only one of you answers, that answer counts; if neither of you answers, we request that your deposit go back to you.';
update notif_templates set body = '{"es":"No marcaste si {cliente} llegó a su {servicio} para {noche}. Dilo en {horas} horas. Si dices que no llegaron, el cliente tiene otras {horas} horas para contestar; si ninguno de los dos contesta, su depósito vuelve al cliente.","en":"You did not mark whether {cliente} arrived for their {servicio} for {noche}. Say it within {horas} hours. If you say they did not arrive, the customer has another {horas} hours to answer; if neither of you answers, the deposit goes back to the customer."}'::jsonb, updated_at = now()
 where key = 'biz_noche_duda'
   and body->>'es' = 'No marcaste si {cliente} llegó a su {servicio} para {noche}. Dilo en {horas} horas. Si contesta solo uno, vale lo que diga; si ninguno de los dos contesta, su depósito vuelve al cliente.'
   and body->>'en' = 'You did not mark whether {cliente} arrived for their {servicio} for {noche}. Say it within {horas} hours. If only one of you answers, that answer counts; if neither of you answers, the deposit goes back to the customer.';

update config_keys set help = '{"es":"Solo mesas con depósito. Si el local dice que no llegaron y el cliente no ha contestado, el cliente tiene otro plazo igual desde que el aviso le llega. Si callan los dos, el depósito vuelve al cliente; si dicen cosas distintas, lo decide el equipo. Un cambio solo toca los plazos que empiecen después.","en":"Only tables with a deposit. If the venue says they did not arrive and the customer has not answered, the customer gets another equal period once the notice reaches them. If both stay silent, the deposit goes back to the customer; if they disagree, the team decides. A change only affects periods that start afterwards."}'::jsonb
 where key = 'noche_aclarar_h';
commit;
