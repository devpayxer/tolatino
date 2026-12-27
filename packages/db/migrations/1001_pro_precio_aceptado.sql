-- 1001 · El precio de Pro que aceptó quien lo paga (24 dic, decisión del fundador). Se renueva a ese precio; una subida se avisa 30 días antes y vale desde el ciclo
-- siguiente, con salida libre; una bajada se aplica sola.
--   · price_cents: lo aceptado por período de su ciclo (el mes, o el año entero). Vacío = todavía no aceptó ninguno (prueba sin tarjeta, cortesía).
--   · price_next_cents / price_next_from: la subida ya avisada y desde cuándo puede cobrarse. Las dos o ninguna.
-- Lo escribe solo lib/suscripcion.ts (guardián proPrecioAceptado). Idempotente.
begin;
set local lock_timeout = '10s';
do $$ begin
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'subscriptions' and column_name = 'price_next_cents') then
    alter table subscriptions alter column price_cents drop default, alter column price_cents drop not null,
      add column price_next_cents integer, add column price_next_from timestamptz,
      add constraint subscriptions_price_next_check check ((price_next_cents is null) = (price_next_from is null) and price_next_cents > 0) not valid;
    alter table subscriptions validate constraint subscriptions_price_next_check;
    -- Hasta hoy hubo un solo precio (14.99 al mes, 149.90 al año): es el que aceptó quien ya puso su tarjeta.
    update subscriptions set price_cents = case when card_pm is null then null when cycle = 'year' then 14990 else 1499 end;
  end if;
end $$;
insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, title, body) values
  ('pro_sube', 'biz', null, true, 'sin_push', true, false, 'negocio', '{"es":"Cambia el precio de tu plan","en":"Your plan price is changing"}',
   '{"es":"El Pro de {negocio} pasa de {antes} a {monto} {ciclo}, desde el cobro del {dia}. Hasta ese día pagas lo mismo. Si no quieres seguir, pasa a Free antes en Cobros y plan: no se cobra más y nada se borra.","en":"{negocio} Pro goes from {antes} to {monto} {ciclo}, starting with the {dia} charge. Until then you pay the same. If you do not want to continue, switch to Free before that in Payouts and plan: no more charges and nothing is deleted."}')
on conflict (key) do nothing;
-- KF (24 dic) · Los avisos del plan también se abren en la app: informan y llevan a Tu plan, sin ofrecer la compra. Los que el equipo ya editó no se tocan.
update notif_templates set body = '{"es":"A {negocio} le quedan 10 días de la prueba Pro. Al terminar, si no elegiste seguir, pasa a Free sin cobrarte y nada se borra.","en":"{negocio} has 10 days left of the Pro trial. When it ends, unless you chose to keep it, it moves to Free with no charge and nothing is deleted."}' where key = 'pro_d20' and edited_by is null;
update notif_templates set body = '{"es":"{negocio} pasó a Free. Tu contenido Pro está guardado: nada se borró.","en":"{negocio} is now Free. Your Pro content is saved: nothing was deleted."}' where key = 'pro_free' and edited_by is null;
update notif_templates set body = '{"es":"No pudimos cobrar el plan de {negocio}. Intento {n} de 3. Míralo en Cobros y plan.","en":"We could not charge the {negocio} plan. Try {n} of 3. See it in Payouts and plan."}' where key = 'pro_failed' and edited_by is null;
update notif_templates set body = '{"es":"Hoy es el último día de la prueba Pro de {negocio}. Si no elegiste seguir, mañana pasa a Free sin cobrarte; nada se borra.","en":"Today is the last day of the {negocio} Pro trial. Unless you chose to keep it, it moves to Free tomorrow with no charge; nothing is deleted."}' where key = 'pro_ultimo' and edited_by is null;
update notif_templates set body = '{"es":"Tu prueba Pro de {negocio} termina el {dia}. Si no elegiste seguir, pasa a Free sin cobrarte y nada se borra.","en":"Your {negocio} Pro trial ends {dia}. Unless you chose to keep it, it moves to Free with no charge and nothing is deleted."}' where key = 'pro_d25' and edited_by is null;
commit;
