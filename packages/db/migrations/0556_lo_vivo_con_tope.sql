-- 0556 · 22 dic (decisión DE, «lo vivo», pieza 1a) · La cuenta borrada: a los 30 días sale todo menos los datos de la operación en curso, hasta que termine.
--   · vivo_tope_dias (Configuración › Retención, 90): días desde que se PIDE el borrado; al llegar sale igual y el equipo recibe un aviso.
--   · operacion_viva(op): solo lo aceptado (o lo que todavía se puede contestar), y cada rama con su tope. cuenta_con_vivo(u): alguna suya, o de sus
--     fusionadas. vivo_al_tope(u): cuántas seguían en curso al llegar al tope (para el aviso).
--   · purga_espera_vivo: con la marca de la purga (tl.purga), la fila de una operación viva no cambia; el barrido la repite. Como la 0493 y la 0552. El encargo
--     y el Mandao siguen con su propia regla y ahora también respetan el tope.
--   · plan_subscriptions.pause_reason: por qué está en pausa sin fecha ('negocio' o 'cuenta'). Se borra sola al salir de la pausa.
--     plan_subs_parado_negocio_idx: el barrido parte de los negocios con planes parados, no de cada plan.
--   · plan_cancelado_dev: el aviso de cancelar un plan con una visita pagada que no se dio ({dinero}: lo que pasó con la devolución).
-- compatible: columna nueva que la app anterior no lee. Su barrido solo reanuda con paused_until o account_wait_at, así que no despierta estos planes sola; pero en
--   ella «Reanudar» y «Cambiar la tarjeta» sí los activan y vuelven a cobrar, como antes de esta migración (riesgo aceptado de la vuelta atrás). La espera de la
--   purga vive en la base: vale también con la app anterior. Vuelta atrás: drop de los disparadores *_purga_vivo. Idempotente. Nada se borra.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

insert into config_keys (key, min, max, def, unit, section, label, help, editable, bloqueo, edit_in, sort) values
  ('vivo_tope_dias', 30, 180, 90, '{"es":"días","en":"days"}', 'retencion', '{"es":"Cuenta borrada · tope de espera por algo en curso","en":"Deleted account · longest wait for something in progress"}',
    '{"es":"Días desde que se pide el borrado. A los 30 sale todo menos los datos de una operación en curso, hasta que termine; al llegar a este tope salen igual y se avisa a los Admins.","en":"Days since deletion is requested. At 30 days everything goes except the data of an operation in progress, until it ends; at this limit it goes anyway and the Admins are told."}',
    true, null, null, 911)
on conflict (key) do nothing;

insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, biz_pref, title, body) values
  ('purga_vivo_tope', 'mod', null, false, 'nunca', true, true, 'cliente', null, '{"es":"Cuenta borrada con algo en curso","en":"Deleted account with something in progress"}',
    '{"es":"Llegó al tope de {dias} días con {n} sin terminar. Sus datos personales salen ahora: revisa cómo se cierra.","en":"It reached the {dias}-day limit with {n} unfinished. Its personal data goes now: check how to close it."}'),
  ('plan_cancelado_dev', 'tx', null, false, 'nunca', true, false, 'cliente', null, '{"es":"Plan cancelado","en":"Plan cancelled"}',
    '{"es":"Cancelaste {plan}: no se cobra más y la visita que ya habías pagado no se hace. {dinero}","en":"You cancelled {plan}: nothing else is charged and the visit you had already paid for will not happen. {dinero}"}')
on conflict (key) do nothing;

alter table plan_subscriptions add column if not exists pause_reason text;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'plan_subscriptions_pause_reason' and conrelid = 'plan_subscriptions'::regclass) then
    alter table plan_subscriptions add constraint plan_subscriptions_pause_reason check (pause_reason in ('negocio', 'cuenta')) not valid;
  end if;
end $$;
alter table plan_subscriptions validate constraint plan_subscriptions_pause_reason;
create index if not exists plan_subs_parado_negocio_idx on plan_subscriptions (business_id) where status = 'paused' and pause_reason = 'negocio';
create or replace function plan_subscriptions_pausa() returns trigger language plpgsql as $$
begin
  new.pause_reason := null;
  return new;
end $$;
drop trigger if exists plan_subscriptions_pausa on plan_subscriptions;
create trigger plan_subscriptions_pausa before update of status, pause_reason on plan_subscriptions for each row
  when (new.status <> 'paused' and new.pause_reason is not null) execute function plan_subscriptions_pausa();

-- El tope de una cuenta (la que queda, si se fusionó). Sin borrado pedido, nunca.
-- Una cuenta ya borrada del todo no espera a nada: el repaso (0489) limpia también lo suyo que siga abierto.
create or replace function vivo_tope_cumplido(p_user uuid) returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce((select u.purged_at is not null or u.delete_at - interval '30 days' + make_interval(days => cfg_int('vivo_tope_dias')) <= now() from users u where u.id = cuenta_que_queda(p_user)), false) $$;

create or replace function operacion_en_curso(p_op bigint) returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce((select case
      -- Sin contestar: hasta su plazo para contestar.
      when o.confirmed_at is null and o.status in ('pending', 'change_proposed') then coalesce(o.respond_by > now(), false)
      when o.status not in ('confirmed', 'change_proposed') then false
      -- El plan del Hogar: mientras le quede una visita pagada.
      when o.kind = 'plan' then exists (select 1 from plan_subscriptions s where s.operation_id = o.id and s.status <> 'cancelled' and s.charges_ok > 0
                                           and s.next_visit_on >= (now() - interval '1 day')::date and s.next_visit_on < s.next_charge_on)
      -- Boletos: hasta 2 días después de su última fecha.
      when o.kind = 'tickets' then exists (select 1 from tickets t join event_dates d on d.event_id = t.event_id and (d.id = t.event_date_id or d.day_index = any (t.valid_days))
                                              where t.operation_id = o.id and t.status in ('valid', 'used') and d.ends_at + interval '2 days' > now())
      -- Renta: hasta 30 días después de devolverla o de cuando tocaba.
      when o.kind = 'rental' then exists (select 1 from rentals r where r.operation_id = o.id and r.status <> 'cancelled' and coalesce(r.back_at, r.due_on::timestamptz) + interval '30 days' > now())
      -- Plan de pagos de una tienda: hasta 30 días después del próximo pago.
      when o.kind = 'hold' and exists (select 1 from layaway_plans l where l.operation_id = o.id and l.next_due_at + interval '30 days' > now() and l.status in ('active', 'late')) then true
      -- Lo demás: hasta 30 días después de su fecha.
      else coalesce(o.scheduled_at, o.ready_at, o.confirmed_at, o.sent_at) + interval '30 days' > now() end
    from operations o where o.id = p_op), false) $$;

create or replace function operacion_viva(p_op bigint) returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select operacion_en_curso(p_op) and not coalesce((select vivo_tope_cumplido(o.user_id) from operations o where o.id = p_op), false) $$;

create or replace function cuenta_con_vivo(p_user uuid) returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from operations o where o.user_id = any (array(select f.id from fusionadas_en(p_user) f) || p_user)
                    and o.status in ('pending', 'change_proposed', 'confirmed') and operacion_viva(o.id))
      or not vivo_tope_cumplido(p_user) and exists (select 1 from tickets t where t.holder_user_id = p_user and t.status in ('valid', 'used') and operacion_viva(t.operation_id)) $$;

create or replace function vivo_al_tope(p_user uuid) returns integer language sql stable security definer set search_path = public, pg_temp as $$
  select case when vivo_tope_cumplido(p_user) then (select count(*)::int from operations o where o.user_id = any (array(select f.id from fusionadas_en(p_user) f) || p_user)
                    and o.status in ('pending', 'change_proposed', 'confirmed') and operacion_en_curso(o.id)) else 0 end $$;

-- El encargo (0551) y el envío (0286): su regla de siempre, y el tope de la cuenta.
create or replace function encargo_vivo(p_op bigint) returns boolean language sql stable as $$
  select exists (select 1 from operation_encargos e join operations o on o.id = e.operation_id
                  where e.operation_id = p_op and o.status in ('pending', 'change_proposed', 'confirmed') and e.fecha >= (now() - interval '30 days')::date
                    and not vivo_tope_cumplido(o.user_id)) $$;
create or replace function tramo_necesita_direccion(p_op bigint) returns boolean language sql stable as $$
  select exists (select 1 from delivery_legs l where l.operation_id = p_op
                   and (l.status in ('searching', 'offered', 'accepted', 'at_pickup', 'picked_up', 'at_dropoff', 'returning')
                        or (l.status = 'scheduled' and l.seq = 1 and l.quote_id is not null)))
     and not exists (select 1 from operations o where o.id = p_op and vivo_tope_cumplido(o.user_id)) $$;

-- La fila de una operación viva espera (null: no cambia). Llegan como argumentos la columna que la une a su operación y, si la fila es de una persona, la
-- suya: un boleto que otro compró espera hasta el tope de quien lo tiene.
create or replace function purga_espera_vivo() returns trigger language plpgsql as $$
begin
  if tg_nargs > 1 and vivo_tope_cumplido((to_jsonb(old)->>tg_argv[1])::uuid) then return new; end if;
  if operacion_viva((to_jsonb(old)->>tg_argv[0])::bigint) then return null; end if;
  return new;
end $$;
do $$
declare x record;
begin
  for x in select * from (values ('operations', '''id'''), ('operation_lines', '''operation_id'''), ('operation_events', '''operation_id'''), ('op_private', '''operation_id'''),
                                 ('delivery_messages', '''operation_id'''), ('plan_subscriptions', '''operation_id'''), ('tickets', '''operation_id'', ''holder_user_id''')) as v (tabla, args) loop
    execute format('drop trigger if exists %I on %I', x.tabla || '_purga_vivo', x.tabla);
    execute format('create trigger %I before update on %I for each row when (current_setting(''tl.purga'', true) = ''si'') execute function purga_espera_vivo(%s)', x.tabla || '_purga_vivo', x.tabla, x.args);
  end loop;
end $$;

revoke execute on function vivo_tope_cumplido(uuid), operacion_en_curso(bigint), operacion_viva(bigint), cuenta_con_vivo(uuid), vivo_al_tope(uuid) from public;
grant execute on function vivo_tope_cumplido(uuid), operacion_en_curso(bigint), operacion_viva(bigint), cuenta_con_vivo(uuid), vivo_al_tope(uuid) to tolatino_app;
select tolatino_privilegios();
commit;
