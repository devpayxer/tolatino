-- 0864 · 24 dic (S-89, docs/diseno/plan/s89-pedido-que-no-queda-listo.md). El pedido o el encargo aceptado que llega a su hora sin estar listo, y el listo que nadie recoge.
--   · operation_delays: una fila por pedido, solo si se atrasa. La otra hora que propuso el negocio (hasta dos veces), si el cliente la aceptó, si dijo que espera, y cuándo se avisó
--     al negocio (sin ese aviso nada se cancela solo). No lleva nombres, teléfonos ni notas. La escribe lib/pedido-tarde.ts con el pedido tomado.
--   · Los plazos, en Configuración › Avisos. El que ya existía (pedido_tarde_min) sigue siendo el del aviso al cliente.
--   · help_requests admite el motivo «nolisto»; money_alerts, el tipo listo_stuck (nadie del negocio contesta: lo ve el equipo). Se amplían desde la definición que tenga la base.
--   · tasa_cancelacion_negocio cuenta también lo que se canceló porque no estaba listo o no salió: si no, dejar vencer un pedido saldría mejor que cancelarlo.
-- compatible: tabla, claves, avisos y valores nuevos (los de antes siguen valiendo) y una función con la misma forma; la app anterior no los usa. Idempotente. Nada se borra.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

create table if not exists operation_delays (
  operation_id bigint primary key references operations (id),
  business_id  text not null references businesses (id),
  city_id      text not null references cities (id),
  times        smallint not null default 0 check (times between 0 and 2),  -- cuántas veces propuso otra hora
  new_at       timestamptz,                                                -- la última que propuso
  proposed_at  timestamptz,
  proposed_by  uuid references users (id),                                 -- la persona del negocio
  accepted_at  timestamptz,                                                -- el cliente dijo que le sirve
  waits_at     timestamptz,                                                -- el cliente dijo que sigue esperando
  warned_at    timestamptz,                                                -- el último aviso al negocio de que ya pasó la hora
  tried_at     timestamptz,                                                -- el último intento de cancelarlo solo que no pudo
  created_at   timestamptz not null default now(),
  constraint operation_delays_propuesta check ((times = 0) = (new_at is null) and (new_at is null) = (proposed_at is null) and (new_at is null) = (proposed_by is null)),
  constraint operation_delays_hora check (new_at is null or new_at > proposed_at and new_at <= proposed_at + interval '36 hours'),
  constraint operation_delays_acepta check (accepted_at is null or new_at is not null and accepted_at >= proposed_at)
);
create index if not exists operation_delays_negocio_idx on operation_delays (business_id, warned_at);
-- El panel en vivo (0568) se entera de que uno va tarde, de la otra hora y de lo que contestó el cliente.
create or replace function operation_delays_panel() returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  if exists (select 1 from operation_encargos e where e.operation_id = new.operation_id) then perform panel_avisar(new.business_id, 'encargos');
  else perform panel_avisar(new.business_id, 'pedidos'); end if;
  return null;
end $$;
create or replace trigger operation_delays_panel_vivo after insert or update on operation_delays for each row execute function operation_delays_panel();

insert into config_keys (key, min, max, def, unit, section, label, help, sort) values
  ('pedido_tarde_cancela_min', 15, 180, 30, '{"es":"minutos","en":"minutes"}', 'avisos', '{"es":"Pedido tarde · el cliente lo puede cancelar pasados","en":"Late order · client can cancel after"}',
    '{"es":"Desde la hora prometida. Si no está listo, o no ha salido, el cliente lo cancela y se le devuelve todo.","en":"From the promised time. If it is not ready, or has not left, the client can cancel it and is fully refunded."}', 966),
  ('pedido_tarde_equipo_min', 30, 480, 60, '{"es":"minutos","en":"minutes"}', 'avisos', '{"es":"Pedido tarde · lo ve el equipo pasados","en":"Late order · the team sees it after"}',
    '{"es":"Si el negocio no lo marca listo ni propone otra hora, sale una alerta en Transacciones.","en":"If the business does not mark it ready or suggest another time, an alert appears in Transactions."}', 967),
  ('pedido_tarde_auto_min', 60, 1440, 180, '{"es":"minutos","en":"minutes"}', 'avisos', '{"es":"Pedido tarde · se cancela solo pasados","en":"Late order · cancels by itself after"}',
    '{"es":"O cuando cierra el negocio, lo que pase primero. Se devuelve todo.","en":"Or when the business closes, whichever comes first. Everything is refunded."}', 968),
  ('encargo_tarde_min', 10, 240, 30, '{"es":"minutos","en":"minutes"}', 'avisos', '{"es":"Encargo tarde · avisar al cliente pasados","en":"Late special order · notify the client after"}',
    '{"es":"Desde su hora (con entrega, desde el final de su franja). Desde ahí el cliente también lo puede cancelar y se le devuelve todo.","en":"From its time (with delivery, from the end of its window). From then on the client can also cancel it and is fully refunded."}', 969),
  ('encargo_tarde_equipo_min', 60, 1440, 180, '{"es":"minutos","en":"minutes"}', 'avisos', '{"es":"Encargo tarde · lo ve el equipo pasados","en":"Late special order · the team sees it after"}',
    '{"es":"Si el negocio no lo marca listo ni propone otra hora, sale una alerta en Transacciones.","en":"If the business does not mark it ready or suggest another time, an alert appears in Transactions."}', 970),
  ('encargo_tarde_auto_h', 4, 72, 24, '{"es":"h","en":"h"}', 'avisos', '{"es":"Encargo tarde · se cancela solo pasadas","en":"Late special order · cancels by itself after"}',
    '{"es":"Si nadie contesta en ese tiempo, se cancela y se devuelve todo.","en":"If nobody answers in that time, it is cancelled and fully refunded."}', 971),
  ('sinrecoger_aviso_min', 15, 240, 30, '{"es":"minutos","en":"minutes"}', 'avisos', '{"es":"Listo y sin recoger · recordar al cliente pasados","en":"Ready and not picked up · remind the client after"}',
    '{"es":"Desde que está listo o desde su hora, lo que sea después. Desde ahí el negocio puede marcar «Nadie lo recogió».","en":"From when it is ready or from its time, whichever is later. From then on the business can mark “Nobody picked it up”."}', 972),
  ('sinrecoger_cierra_h', 3, 72, 24, '{"es":"h","en":"h"}', 'avisos', '{"es":"Listo y sin recoger · se cierra solo pasadas","en":"Ready and not picked up · closes by itself after"}',
    '{"es":"Lo pagado con tarjeta no se devuelve solo, porque la comida se preparó; el cliente puede pedir ayuda durante 7 días.","en":"What was paid by card is not refunded automatically, because the food was made; the client can ask for help for 7 days."}', 973)
on conflict (key) do nothing;

insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, biz_pref, sms_enlace, title, body) values
  ('biz_tarde', 'biz', null, true, 'sin_push', true, false, 'negocio', null, false, '{"es":"Un pedido ya debía estar listo","en":"An order should be ready by now"}',
    '{"es":"El pedido #{num} era para {hora}. Márcalo «Listo» o propón otra hora: si sigue así, el cliente podrá cancelarlo sin pagar nada.","en":"Order #{num} was for {hora}. Mark it “Ready” or suggest another time: if it stays like this, the client can cancel it and pay nothing."}'),
  ('ord_tardando', 'tx', 'ord', true, 'sin_push', true, false, 'cliente', null, true, '{"es":"Tu pedido se está tardando","en":"Your order is running late"}',
    '{"es":"Tu pedido #{num} en {negocio} {que}. Puedes seguir esperando; desde {desde} también puedes cancelarlo{dinero}.","en":"Your order #{num} at {negocio} {que}. You can keep waiting; from {desde} you can also cancel it{dinero}."}'),
  ('ord_otra_hora', 'tx', 'ord', true, 'sin_push', true, false, 'cliente', null, true, '{"es":"{negocio} te propone otra hora","en":"{negocio} suggests another time"}',
    '{"es":"Tu pedido #{num} {que}. Entra y dinos si te sirve; si no, lo cancelas{dinero}.","en":"Your order #{num} {que}. Open it and tell us if that works; if not, cancel it{dinero}."}'),
  ('biz_otra_hora_ok', 'biz', null, false, 'nunca', true, false, 'negocio', null, false, '{"es":"Aceptaron la otra hora","en":"The new time was accepted"}',
    '{"es":"El cliente del pedido #{num} dijo que sí le sirve: es para {hora}.","en":"The client of order #{num} said it works: it is for {hora}."}'),
  ('ord_cx_tarde', 'tx', null, true, 'sin_push', true, false, 'cliente', null, true, '{"es":"Tu pedido se canceló","en":"Your order was cancelled"}',
    '{"es":"El pedido #{num} de {negocio} se canceló: {motivo}.{dinero}","en":"Order #{num} from {negocio} was cancelled: {motivo}.{dinero}"}'),
  ('biz_cx_tarde', 'biz', null, true, 'sin_push', true, false, 'negocio', null, false, '{"es":"Se canceló un pedido que iba tarde","en":"A late order was cancelled"}',
    '{"es":"{quien} el pedido #{num}: {motivo}.{dinero} Ya no lo prepares ni lo mandes.","en":"{quien} order #{num}: {motivo}.{dinero} Do not prepare or send it."}'),
  ('ord_sin_recoger', 'tx', 'ord', true, 'sin_push', true, false, 'cliente', null, true, '{"es":"Tu pedido te espera","en":"Your order is waiting for you"}',
    '{"es":"Tu pedido #{num} en {negocio} está listo y nadie lo ha recogido. {que}","en":"Your order #{num} at {negocio} is ready and nobody has picked it up. {que}"}'),
  ('ord_no_recogido', 'tx', null, true, 'sin_push', true, false, 'cliente', null, true, '{"es":"Tu pedido se cerró sin recoger","en":"Your order was closed without pickup"}',
    '{"es":"Nadie recogió el pedido #{num} en {negocio}.{dinero} Si no estaba listo, ábrelo y pide ayuda: tienes 7 días.","en":"Nobody picked up order #{num} at {negocio}.{dinero} If it was not ready, open it and ask for help: you have 7 days."}'),
  ('ord_sin_respuesta', 'tx', 'ord', true, 'sin_push', true, false, 'cliente', null, false, '{"es":"{negocio} no contestó tu pedido","en":"{negocio} did not answer your order"}',
    '{"es":"El pedido #{num} se cerró porque el negocio no contestó a tiempo. No pagaste nada. Puedes pedir otra vez o buscar otro lugar.","en":"Order #{num} was closed because the business did not answer in time. You paid nothing. You can order again or find another place."}')
on conflict (key) do nothing;

create or replace function tasa_cancelacion_negocio(p_negocio text, p_dias int default 30)
returns table (aceptados int, cancelados int, tasa numeric) language sql stable as $$
  select count(*)::int as aceptados, count(*) filter (where z.cuenta)::int as cancelados,
         case when count(*) = 0 then 0::numeric else round(100.0 * count(*) filter (where z.cuenta) / count(*), 1) end as tasa
    from (select x.id is not null or coalesce(o.status = 'cancelled' and o.cancelled_by in ('user', 'system') and o.cancel_reason in ('sin_listo', 'sin_salir'), false) as cuenta
            from operations o left join order_business_cancellations x on x.operation_id = o.id
           where o.business_id = p_negocio and o.kind = 'order' and o.confirmed_at is not null
             and o.sent_at >= now() - make_interval(days => greatest(1, least(365, coalesce(p_dias, 30))))) z
$$;

do $$
declare
  tipo_nuevo constant text := 'listo_stuck';
  de_hoy text; ampliada text;
begin
  select pg_get_constraintdef(oid) into de_hoy from pg_constraint where conrelid = 'money_alerts'::regclass and conname = 'money_alerts_kind_check';
  if position(quote_literal(tipo_nuevo) in coalesce(de_hoy, '')) > 0 then return; end if;
  ampliada := regexp_replace(regexp_replace(de_hoy, '\s+NOT VALID$', ''), '^(CHECK \(\(kind = ANY \(ARRAY\[[^]]*)\]', '\1, ' || quote_literal(tipo_nuevo) || '::text]');
  if ampliada is null or position(quote_literal(tipo_nuevo) in ampliada) = 0 then raise exception 'money_alerts_kind_check no tiene la forma esperada: %', coalesce(de_hoy, '(no existe)'); end if;
  alter table money_alerts drop constraint money_alerts_kind_check;
  execute format('alter table money_alerts add constraint %I %s not valid', 'money_alerts_kind_check', ampliada);
  alter table money_alerts validate constraint money_alerts_kind_check;
end $$;
do $$
declare
  motivo_nuevo constant text := 'nolisto';
  de_hoy text; ampliada text;
begin
  select pg_get_constraintdef(oid) into de_hoy from pg_constraint where conrelid = 'help_requests'::regclass and conname = 'help_requests_reason_check';
  if position(quote_literal(motivo_nuevo) in coalesce(de_hoy, '')) > 0 then return; end if;
  ampliada := regexp_replace(regexp_replace(de_hoy, '\s+NOT VALID$', ''), '^(CHECK \(\(reason = ANY \(ARRAY\[[^]]*)\]', '\1, ' || quote_literal(motivo_nuevo) || '::text]');
  if ampliada is null or position(quote_literal(motivo_nuevo) in ampliada) = 0 then raise exception 'help_requests_reason_check no tiene la forma esperada: %', coalesce(de_hoy, '(no existe)'); end if;
  alter table help_requests drop constraint help_requests_reason_check;
  execute format('alter table help_requests add constraint %I %s not valid', 'help_requests_reason_check', ampliada);
  alter table help_requests validate constraint help_requests_reason_check;
end $$;

select tolatino_privilegios();
commit;
