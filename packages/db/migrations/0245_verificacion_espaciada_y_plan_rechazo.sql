-- 0245 · Lo que dejó la revisión de los cobros fuera de sesión de 0243 (LAUNCH 9q, 29 nov: «Cobros fuera de sesión 0243: lo que dejó la revisión de Fable»
-- y «plan_fallo dice "lo intentamos otra vez en 2 días" también al tercer rechazo»).
-- (1) payment_actions.stripe_checked_at · La última vez que un barrido le preguntó a Stripe por una verificación de quien no está (los días tarde de una renta
--     y el mes del plan del Hogar: viven horas, VERIFICAR_FUERA_MIN) y seguía esperando al banco. Antes se le preguntaba en cada vuelta de cada barrido (~720
--     consultas por verificación de días tarde y el doble por una de plan, en serie); ahora una vez cada MIRAR_BANCO_MIN (lib/cobro-fuera.ts): sin la marca,
--     cuenta desde que nació. La hoja, el webhook y el vencimiento no la miran (la pasan a verificada o ya venció). Nula = nadie la miró después de nacer.
--     El disparador payment_actions_antes no la lista entre lo que no cambia: se puede anotar.
-- (2) La plantilla plan_rechazo (cliente, como plan_fallo: SMS si no hay push) · El «no» del banco al cobro del mes dice lo que pasó y lo que sigue
--     ({sigue}: el día del reintento, o que el plan quedó en pausa y qué hacer), como plan_sin_verificar (0243). plan_fallo decía «lo intentamos otra vez
--     en 2 días» también al tercer rechazo, cuando el plan queda en pausa sin reintento. plan_fallo se queda como estaba (la app anterior la sigue usando).
-- Idempotente; nada se borra.
-- compatible: una columna nueva y nula que la app anterior no lee ni escribe (sus INSERT y UPDATE de payment_actions siguen valiendo igual) y una plantilla nueva que la app anterior no usa (plan_fallo, la suya, no cambia).
begin;
set local lock_timeout = '5s';
set local statement_timeout = '60s';
alter table payment_actions add column if not exists stripe_checked_at timestamptz;
insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, biz_pref, title, body) values
  ('plan_rechazo', 'tx', null, true, 'sin_push', true, false, 'cliente', null, '{"es": "No se pudo cobrar tu plan", "en": "Your plan charge did not go through"}',
   '{"es": "Tu banco rechazó el cobro de {plan}: no se cobró nada. {sigue}", "en": "Your bank declined the {plan} charge: nothing was charged. {sigue}"}')
on conflict (key) do nothing;
commit;
