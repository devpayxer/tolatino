-- 1501 · 30 dic 2026 · C-7a (docs/diseno/plan/comida-parte-4.md, reglas P1 a P5). La propina al recoger y la de después.
--   · comida.propina_recoger: al pedir para recoger, con tarjeta, se puede dejar propina (los mismos porcentajes; nada marcado). Es del negocio y va en operations.tip_cents, como la de siempre.
--   · comida.propina_despues: una por pedido, ya entregado o recogido y pagado con tarjeta en la app. Es otro cobro del mismo pedido (payments.kind 'tip', que existe desde 0034): sin comisión ni cargo.
--     La base exige lo que no puede fallar: el pedido es suyo, está hecho, se pagó en la app, no pasó el plazo, el monto cabe y no hay otra viva. Una sola viva: el índice de 1503. Con DoorDash ya lo prohíbe 0423.
-- compatible: dos interruptores apagados, un número de Configuración y un disparador sobre una clase de cobro que hoy nadie escribe.
-- Vuelta atrás: apagar los interruptores. Las propinas ya cobradas siguen como cualquier cobro. Nada se borra. Repetible.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '2min';

create or replace function payments_propina_despues() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare o operations;
begin
  if tg_op = 'UPDATE' then
    if new.kind is distinct from old.kind or new.operation_id <> old.operation_id then raise exception 'propina: un cobro no cambia de clase ni de pedido' using errcode = '23514', hint = 'propina_forma'; end if;
    return new;
  end if;
  select * into o from operations where id = new.operation_id;
  -- C-8a · La propina de un evento con comida tiene sus propias reglas (payments_propina_catering, 1492). Solo pasa si esas reglas están puestas y encendidas.
  if o.kind = 'private_event' and exists (select 1 from pg_trigger t where t.tgrelid = 'public.payments'::regclass and t.tgname = 'payments_propina_catering' and t.tgenabled in ('O', 'A')) then
    if catering_de(o.id) then return new; end if;
  end if;
  if o.id is null or o.kind <> 'order' or o.user_id <> new.user_id or o.business_id <> new.business_id then raise exception 'propina: ese pedido no es de quien la deja' using errcode = '23514', hint = 'propina_ajena'; end if;
  if new.fee_cents <> 0 or coalesce(new.service_cents, 0) <> 0 then raise exception 'propina: va entera, sin comisión ni cargo' using errcode = '23514', hint = 'propina_forma'; end if;
  if new.amount_cents not between 100 and 10000 then raise exception 'propina: de $1 a $100' using errcode = '23514', hint = 'propina_monto'; end if;
  if o.status <> 'done' or o.pay_mode <> 'app' or o.done_at is null or not exists (select 1 from payments p where p.operation_id = o.id and p.kind = 'full' and p.status in ('captured', 'partially_refunded')) then
    raise exception 'propina: solo de un pedido hecho y pagado en la app' using errcode = '23514', hint = 'propina_no_toca'; end if;
  if clock_timestamp() > o.done_at + make_interval(days => cfg_int('propina_despues_dias')) then raise exception 'propina: ya pasó el plazo' using errcode = '23514', hint = 'propina_tarde'; end if;
  if not flag_en_ciudad('comida.propina_despues', o.city_id) then raise exception 'propina: apagada en esta ciudad' using errcode = '23514', hint = 'propina_no_toca'; end if;
  return new;
end $$;
-- Va después de payments_sin_propina_drive (la base los corre por nombre): con DoorDash el motivo es ese.
drop trigger if exists payments_propina_despues on payments;
drop trigger if exists payments_tip_despues on payments;
create trigger payments_tip_despues before insert or update of kind, operation_id on payments for each row when (new.kind = 'tip') execute function payments_propina_despues();
revoke execute on function payments_propina_despues() from public;

insert into feature_flags (key, enabled, scopable, note) values
  ('comida.propina_recoger', false, true, 'C-7a · Propina con tarjeta al pedir para recoger, sin nada marcado. Es del negocio, sin comisión. Por ciudad.'),
  ('comida.propina_despues', false, true, 'C-7a · Dejar propina después de recibir o recoger un pedido pagado en la app. Una por pedido, sin comisión. Por ciudad. Apagarlo solo deja de ofrecerla.')
on conflict (key) do nothing;
insert into config_keys (key, min, max, def, unit, section, label, help, sort) values
  ('propina_despues_dias', 1, 14, 7, '{"es":"días","en":"days"}', 'negocios', '{"es":"Propina después · hasta cuántos días","en":"Tip afterwards · how many days"}',
    '{"es":"Cuántos días después de recibir o recoger un pedido de Comida se puede dejar propina.","en":"How many days after a food order is received or picked up a tip can be left."}', 65)
on conflict (key) do nothing;

insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, sms_enlace, biz_pref, sms_promo, body_plazo, biz_parte, biz_suyo, title, body)
select v.key, v.grp, null, false, 'nunca', true, t.push_private, t.app, t.sms_enlace, t.biz_pref, t.sms_promo, null, t.biz_parte, t.biz_suyo, v.title::jsonb, v.body::jsonb
  from (values
    ('biz_propina', 'biz', 'biz_enc_cx', '{"es":"Te dejaron propina","en":"You got a tip"}', '{"es":"{cliente} dejó {monto} por el pedido #{num}.{rep}","en":"{cliente} left {monto} for order #{num}.{rep}"}'),
    ('drv_propina', 'tx', 'drv_cx', '{"es":"Te dejaron propina","en":"You got a tip"}', '{"es":"{monto} por el pedido #{num} de {negocio}. Es tuya: te la paga el negocio.","en":"{monto} for order #{num} from {negocio}. It’s yours: the business pays you."}'),
    ('propina_no', 'tx', 'enc_cx', '{"es":"Tu propina no se cobró","en":"Your tip was not charged"}', '{"es":"El banco no dejó cobrar los {monto} para {negocio}. No se te cobró nada.","en":"The bank did not allow the {monto} for {negocio}. You weren’t charged."}')
  ) v (key, grp, base, title, body) join notif_templates t on t.key = v.base
on conflict (key) do nothing;

select tolatino_privilegios();
commit;
