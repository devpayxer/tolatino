-- 0243 · 3-D Secure en los demás cobros fuera de sesión con la tarjeta guardada (LAUNCH 9q, 29 nov: «3-D Secure en los demás cobros fuera de sesión con
-- cobrarFuera (un día más, los días tarde de una renta, el plan del Hogar)»). Hasta hoy el banco que pedía autenticar uno de esos cobros contaba como un
-- «no» («Tu banco pide una verificación extra. Prueba con otra tarjeta»). Ahora siguen el camino del cobro de la renta al recogerla (0229): la
-- verificación queda a nombre de quien paga y el cobro espera en camino hasta que la confirme o venza (lib/cobro-fuera.ts › terminarCobro con `verif`):
--   · «Un día más» (el cliente lo toca en la app): la hoja del banco se abre ahí mismo (en sesión); payment_actions kind 'renta' con su operación, base
--     «<llave de la intención>-cobro», como el cobro de la renta al recoger (nada nuevo en la base).
--   · Los días tarde de una renta sin depósito (el negocio toca «La devolvió»; el cliente no está): el aviso renta_verify_tarde con el enlace a la hoja
--     (/pago/verificar?pi=…), una vez por verificación; kind 'renta' con su operación, como arriba.
--   · El cobro del mes del plan del Hogar (el barrido; nadie está): el aviso plan_verify con el enlace; kind 'plan' (nuevo) con la operación del plan.
--     Al confirmarla, el mes queda cobrado por el mismo cierre; si vence, cuenta como un «no» del banco (reintento a los 2 y 4 días; al tercero, pausa).
-- (1) payment_actions.kind acepta 'plan', y una de plan siempre lleva su operación (como 'renta': payment_actions_renta_op, 0228).
-- (2) Las plantillas renta_verify_tarde, plan_verify y plan_sin_verificar (cliente, como renta_verify: SMS si no hay push). plan_sin_verificar dice lo que
--     pasó cuando el cobro del mes no se confirmó (no «tu banco rechazó», como plan_fallo) y lo que sigue ({sigue}: el día del reintento o la pausa).
-- Idempotente; nada se borra.
-- compatible: el check de kind solo amplía lo permitido (la app anterior escribe en_sesion, renovacion y renta, que siguen valiendo), el check nuevo solo mira 'plan' (que la app anterior nunca escribe) y las plantillas son nuevas (la app anterior no las usa).
begin;
set local lock_timeout = '5s';
set local statement_timeout = '60s';
alter table payment_actions drop constraint if exists payment_actions_kind_check;
alter table payment_actions add constraint payment_actions_kind_check check (kind in ('en_sesion', 'renovacion', 'renta', 'plan'));
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'payment_actions_plan_op') then
    alter table payment_actions add constraint payment_actions_plan_op check (kind <> 'plan' or operation_id is not null) not valid;
  end if;
end $$;
alter table payment_actions validate constraint payment_actions_plan_op;
insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, biz_pref, title, body) values
  ('renta_verify_tarde', 'tx', null, true, 'sin_push', true, false, 'cliente', null, '{"es": "Tu banco pide confirmar el cobro de los días tarde", "en": "Your bank asks you to confirm the late-days charge"}',
   '{"es": "Devolviste {articulo} después del día de devolver: {negocio} cobra {monto} por los días tarde y tu banco pide que confirmes que eres tú. Ábrelo y confírmalo en las próximas {horas} horas; si no, no se cobra nada y se arregla en el local.", "en": "You returned {articulo} after the return day: {negocio} charges {monto} for the late days and your bank asks you to confirm it is you. Open it and confirm within the next {horas} hours; otherwise nothing is charged and it is settled in person."}'),
  ('plan_verify', 'tx', null, true, 'sin_push', true, false, 'cliente', null, '{"es": "Tu banco pide confirmar el cobro de tu plan", "en": "Your bank asks you to confirm your plan charge"}',
   '{"es": "Para cobrar {monto} de {plan}, tu banco pide que confirmes que eres tú. Ábrelo y confírmalo en las próximas {horas} horas; si no, no se cobra nada y te avisamos lo que sigue con tu plan.", "en": "To charge {monto} for {plan}, your bank asks you to confirm it is you. Open it and confirm within the next {horas} hours; otherwise nothing is charged and we let you know what happens next with your plan."}'),
  ('plan_sin_verificar', 'tx', null, true, 'sin_push', true, false, 'cliente', null, '{"es": "No se confirmó el cobro de tu plan", "en": "Your plan charge was not confirmed"}',
   '{"es": "El cobro de {plan} no se confirmó con tu banco: no se cobró nada. {sigue}", "en": "The {plan} charge was not confirmed with your bank: nothing was charged. {sigue}"}')
on conflict (key) do nothing;
commit;
