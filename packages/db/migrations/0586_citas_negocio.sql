-- 0586 · 23 dic · El negocio con una cita confirmada que no empezó (docs/diseno/plan/citas-dinero-salidas.md, reglas 8, 9 y 10).
--   · cita_camino_min: desde cuántos minutos antes de la hora se puede marcar «Voy en camino».
--   · Los avisos: al cliente, que cambió quién le atiende, que le proponen otra hora o que el negocio canceló; al negocio, que no aceptó la hora o no contestó.
--     Ninguno lleva la dirección ni el motivo escrito a mano: eso se ve en la cita. Los de Doctores son neutros (sin consultorio, servicio ni persona).
--   · La visita sin cargo (garantía) que no se dio por el negocio se puede volver a reservar (garantia_perdida).
-- El motor: apps/web/lib/citas-negocio.ts.
--
-- compatible: solo filas nuevas de configuración y de avisos; la app anterior no las lee.
-- Vuelta atrás: ninguna hace falta; las filas pueden quedarse.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

insert into config_keys (key, min, max, def, unit, section, label, help, sort) values
  ('cita_camino_min', 30, 360, 120, '{"es":"minutos","en":"minutes"}', 'hogar_auto', '{"es":"Visitas · cuándo se puede marcar «Voy en camino»","en":"Visits · when “On my way” can be marked"}',
    '{"es":"Minutos antes de la hora desde los que el negocio puede marcar que va en camino. Con el negocio en camino, cancelar cuenta como tarde.","en":"Minutes before the time from which the business can mark that it is on the way. Once it is, cancelling counts as late."}', 71)
on conflict (key) do nothing;

insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, sms_enlace, biz_pref, title, body) values
  ('cita_pasada', 'tx', 'cit', true, 'sin_push', true, false, 'cliente', false, null, '{"es":"Cambió quién te atiende","en":"Someone else will see you"}',
    '{"es":"{negocio}: {con} te atiende el {dia} a las {hora}. Tu hora no cambia.","en":"{negocio}: {con} will see you on {dia} at {hora}. Your time stays the same."}'),
  ('sal_cita_pasada', 'tx', 'cit', true, 'sin_push', true, true, 'cliente', false, null, '{"es":"Tu cita tiene un cambio","en":"Your appointment has a change"}',
    '{"es":"Cambió quién te atiende el {dia} a las {hora}. Tu hora no cambia. Detalles en la app.","en":"Someone else will see you on {dia} at {hora}. Your time stays the same. Details in the app."}'),
  ('cita_prop', 'tx', 'cit', true, 'sin_push', true, false, 'cliente', false, null, '{"es":"Te proponen otra hora","en":"Another time proposed"}',
    '{"es":"{negocio} te propone {alt} en lugar del {dia} a las {hora}. Contesta antes de las {hasta}; si no, tu cita sigue igual.","en":"{negocio} proposes {alt} instead of {dia} at {hora}. Reply before {hasta}; otherwise your booking stays the same."}'),
  ('sal_cita_prop', 'tx', 'cit', true, 'sin_push', true, true, 'cliente', false, null, '{"es":"Te proponen otra hora","en":"Another time proposed"}',
    '{"es":"Te proponen otra hora para tu cita del {dia}. Contesta en la app antes de las {hasta}; si no, sigue igual.","en":"Another time was proposed for your {dia} appointment. Reply in the app before {hasta}; otherwise it stays the same."}'),
  ('cita_biz_cx', 'tx', 'cit', true, 'sin_push', true, false, 'cliente', false, null, '{"es":"El negocio canceló tu cita","en":"The business cancelled your booking"}',
    '{"es":"{negocio} canceló tu cita del {dia} a las {hora}.{dinero} Ábrela para ver el motivo.","en":"{negocio} cancelled your {dia} booking at {hora}.{dinero} Open it to see the reason."}'),
  ('sal_cita_biz_cx', 'tx', 'cit', true, 'sin_push', true, true, 'cliente', false, null, '{"es":"Tu cita quedó cancelada","en":"Your appointment was cancelled"}',
    '{"es":"Cancelaron tu cita del {dia} a las {hora}. Detalles en la app.","en":"Your {dia} appointment at {hora} was cancelled. Details in the app."}'),
  ('biz_cita_prop_no', 'biz', null, true, 'sin_push', true, false, 'negocio', false, 'citas', '{"es":"No aceptó la otra hora","en":"New time declined"}',
    '{"es":"{cliente} no aceptó la hora que propusiste. Su cita sigue el {dia} a las {hora}.","en":"{cliente} declined the time you proposed. The booking stays on {dia} at {hora}."}'),
  ('biz_cita_prop_fin', 'biz', null, true, 'sin_push', true, false, 'negocio', false, 'citas', '{"es":"No contestó la otra hora","en":"No reply to the new time"}',
    '{"es":"{cliente} no contestó la hora que propusiste. Su cita sigue el {dia} a las {hora}.","en":"{cliente} did not reply to the time you proposed. The booking stays on {dia} at {hora}."}'),
  ('biz_sal_prop_no', 'biz', null, true, 'sin_push', true, true, 'negocio', false, 'citas', '{"es":"La cita sigue a su hora","en":"The appointment keeps its time"}',
    '{"es":"No se aceptó la hora que propusiste. La cita sigue el {dia} a las {hora}.","en":"The time you proposed was not accepted. The appointment stays on {dia} at {hora}."}')
on conflict (key) do nothing;

-- La visita sin cargo de una ayuda es una sola (0148). Si no se dio por el negocio (la canceló, la rechazó, no contestó, no llegó o no atendió), la persona puede reservar otra: la
-- solicitud pasa de esa visita a la nueva, nunca a ninguna. Si la canceló la persona, o si se dio, sigue usada.
create or replace function garantia_perdida(op bigint) returns boolean language sql stable set search_path = public, pg_temp as $$
  select exists (select 1 from operations o where o.id = op and o.kind = 'appointment'
    and (o.status = 'declined' or (o.status = 'expired' and o.confirmed_at is null)
         or (o.status = 'cancelled' and (o.cancelled_by in ('business', 'system') or o.cancel_reason in ('no_llego', 'no_atendio', 'alt_no')))))
$$;
grant execute on function garantia_perdida(bigint) to tolatino_app;

create or replace function help_requests_9n4() returns trigger language plpgsql as $$
begin
  if new.outside_refund = 'pending' and (tg_op = 'INSERT' or old.outside_refund is distinct from 'pending') then new.outside_pending_at := now(); end if;
  if tg_op = 'UPDATE' then
    if old.replacement_op_id is not null and new.replacement_op_id is distinct from old.replacement_op_id then raise exception 'help_requests: la reposición no se cambia'; end if;
    if old.warranty_op_id is not null and new.warranty_op_id is distinct from old.warranty_op_id
       and (new.warranty_op_id is null or not garantia_perdida(old.warranty_op_id)) then raise exception 'help_requests: la garantía no se cambia'; end if;
  end if;
  return new;
end $$;
commit;
