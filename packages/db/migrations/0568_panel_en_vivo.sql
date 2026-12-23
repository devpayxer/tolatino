-- 0568 · 23 dic (A-2, El panel se entera, reglas 1, 2, 3 y 9): la base avisa cuando algo del panel de un negocio entra o cambia.
--   · NOTIFY 'panel' con lo mínimo: «negocio|parte» (id del negocio y qué parte del panel). NUNCA nombres, montos, notas ni números: la pantalla vuelve a leer lo suyo
--     con sus permisos de siempre (lib/panel-vivo.ts, GET /api/panel/vivo). Guardián panelEnVivo.
--   · Partes: operations por su kind (order → pedidos, market_order → mercado, hold → apartados, appointment → citas, table → mesas, night → noche, party → fiestas,
--     private_event → privados, trip → viajes, enrollment → inscripciones, visit → visitas, rental → rentas, quote → solicitudes, shipment → envios); si además es un encargo
--     con fecha, también «encargos». Boletos, planes y mandaos no avisan: no se atienden desde Hoy.
--   · También avisan: la fecha de un encargo (operation_encargos), un cambio que pide el cliente o propone el negocio (change_proposals), la solicitud que llega o se
--     contesta (request_targets, service_requests), la herramienta que sale o vuelve (rentals) y quién lleva el pedido por DoorDash (drive_deliveries).
--   · Solo cuando cambia algo que el panel enseña (estado, detalle, etapa, horas, quién lo lleva o atiende, personas, total): el «when» se decide sin llamar a la función.
--   · Nunca tumba ni frena la escritura: cada disparador se traga su propio fallo, con el interruptor apagado no avisa, y si la cola de avisos de la base va por la mitad
--     se salta el aviso (una cola llena haría fallar el commit). Varios cambios iguales en una transacción son un solo aviso (lo junta Postgres).
--   · Interruptor panel.en_vivo (Sistema › Interruptores): nace apagado.
-- compatible: solo una clave nueva, funciones nuevas y disparadores AFTER; la app anterior no escucha el canal. Idempotente. Nada se borra.
-- Vuelta atrás: apagar panel.en_vivo.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

insert into feature_flags (key, enabled, scopable, note) values
  ('panel.en_vivo', false, false, 'A-2 · El panel del negocio se entera solo: lo que entra o cambia aparece sin recargar. Apagado: el panel queda como antes, y la base no avisa.')
on conflict (key) do nothing;

create or replace function panel_avisar(p_negocio text, p_parte text) returns void language plpgsql set search_path = public, pg_temp as $$
begin
  if p_negocio is null or p_parte is null then return; end if;
  if not exists (select 1 from feature_flags f where f.key = 'panel.en_vivo' and f.enabled) then return; end if;
  if pg_notification_queue_usage() > 0.5 then return; end if;
  perform pg_notify('panel', p_negocio || '|' || p_parte);
end $$;

create or replace function panel_parte(p_kind text) returns text language sql immutable as $$
  select case p_kind when 'order' then 'pedidos' when 'market_order' then 'mercado' when 'hold' then 'apartados' when 'appointment' then 'citas' when 'table' then 'mesas'
    when 'night' then 'noche' when 'party' then 'fiestas' when 'private_event' then 'privados' when 'trip' then 'viajes' when 'enrollment' then 'inscripciones'
    when 'visit' then 'visitas' when 'rental' then 'rentas' when 'quote' then 'solicitudes' when 'shipment' then 'envios' end $$;

-- Avisa la parte de una operación y, si es un encargo con fecha, también «encargos» (por la llave primaria).
create or replace function panel_avisar_op(p_op bigint, p_negocio text, p_kind text) returns void language plpgsql set search_path = public, pg_temp as $$
begin
  perform panel_avisar(p_negocio, panel_parte(p_kind));
  if p_kind in ('order', 'market_order', 'hold') and exists (select 1 from operation_encargos e where e.operation_id = p_op) then
    perform panel_avisar(p_negocio, 'encargos');
  end if;
end $$;

create or replace function operations_panel_vivo() returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  perform panel_avisar_op(new.id, new.business_id, new.kind);
  return null;
exception when others then
  raise warning 'panel en vivo: sin aviso (%)', sqlstate;
  return null;
end $$;

-- Lo que cuelga de una operación: se busca de qué negocio es por su llave primaria.
create or replace function operacion_hija_panel_vivo() returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  perform panel_avisar_op(o.id, o.business_id, o.kind) from operations o where o.id = new.operation_id;
  return null;
exception when others then
  raise warning 'panel en vivo: sin aviso (%)', sqlstate;
  return null;
end $$;

create or replace function request_targets_panel_vivo() returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  perform panel_avisar(new.business_id, 'solicitudes');
  return null;
exception when others then
  raise warning 'panel en vivo: sin aviso (%)', sqlstate;
  return null;
end $$;

-- La solicitud cambió (la tomó otro, venció, la canceló el cliente): se enteran los negocios que la recibieron.
create or replace function service_requests_panel_vivo() returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  perform panel_avisar(t.business_id, 'solicitudes') from request_targets t where t.request_id = new.id;
  return null;
exception when others then
  raise warning 'panel en vivo: sin aviso (%)', sqlstate;
  return null;
end $$;

drop trigger if exists operations_panel_vivo_nueva on operations;
create trigger operations_panel_vivo_nueva after insert on operations for each row
  when (new.business_id is not null and new.kind not in ('tickets', 'plan', 'mandao')) execute function operations_panel_vivo();
drop trigger if exists operations_panel_vivo_cambia on operations;
create trigger operations_panel_vivo_cambia after update on operations for each row
  when (new.business_id is not null and new.kind not in ('tickets', 'plan', 'mandao') and (
    old.status is distinct from new.status or old.status_detail is distinct from new.status_detail or old.stage is distinct from new.stage
    or old.scheduled_at is distinct from new.scheduled_at or old.ready_at is distinct from new.ready_at or old.respond_by is distinct from new.respond_by
    or old.driver_id is distinct from new.driver_id or old.member_id is distinct from new.member_id or old.party_size is distinct from new.party_size
    or old.total_cents is distinct from new.total_cents or old.mode is distinct from new.mode
    or old.details->'ext' is distinct from new.details->'ext' or old.details->'rep_nadie' is distinct from new.details->'rep_nadie'
    or old.details->'late' is distinct from new.details->'late' or old.details->'eta_n' is distinct from new.details->'eta_n'))
  execute function operations_panel_vivo();

drop trigger if exists operation_encargos_panel_vivo_nuevo on operation_encargos;
create trigger operation_encargos_panel_vivo_nuevo after insert on operation_encargos for each row execute function operacion_hija_panel_vivo();
drop trigger if exists operation_encargos_panel_vivo_cambia on operation_encargos;
create trigger operation_encargos_panel_vivo_cambia after update on operation_encargos for each row
  when (old.fecha is distinct from new.fecha or old.prep_from is distinct from new.prep_from or old.cancel_until is distinct from new.cancel_until or old.modo is distinct from new.modo)
  execute function operacion_hija_panel_vivo();

drop trigger if exists change_proposals_panel_vivo_nueva on change_proposals;
create trigger change_proposals_panel_vivo_nueva after insert on change_proposals for each row execute function operacion_hija_panel_vivo();
drop trigger if exists change_proposals_panel_vivo_cambia on change_proposals;
create trigger change_proposals_panel_vivo_cambia after update on change_proposals for each row
  when (old.status is distinct from new.status) execute function operacion_hija_panel_vivo();

drop trigger if exists drive_deliveries_panel_vivo_nueva on drive_deliveries;
create trigger drive_deliveries_panel_vivo_nueva after insert on drive_deliveries for each row execute function operacion_hija_panel_vivo();
drop trigger if exists drive_deliveries_panel_vivo_cambia on drive_deliveries;
create trigger drive_deliveries_panel_vivo_cambia after update on drive_deliveries for each row
  when (old.status is distinct from new.status or old.dasher_name is distinct from new.dasher_name) execute function operacion_hija_panel_vivo();

drop trigger if exists rentals_panel_vivo_nueva on rentals;
create trigger rentals_panel_vivo_nueva after insert on rentals for each row execute function operacion_hija_panel_vivo();
drop trigger if exists rentals_panel_vivo_cambia on rentals;
create trigger rentals_panel_vivo_cambia after update on rentals for each row
  when (old.status is distinct from new.status or old.due_on is distinct from new.due_on or old.damage_status is distinct from new.damage_status or old.card_failed is distinct from new.card_failed)
  execute function operacion_hija_panel_vivo();

drop trigger if exists request_targets_panel_vivo_nuevo on request_targets;
create trigger request_targets_panel_vivo_nuevo after insert on request_targets for each row execute function request_targets_panel_vivo();
drop trigger if exists request_targets_panel_vivo_cambia on request_targets;
create trigger request_targets_panel_vivo_cambia after update on request_targets for each row
  when (old.status is distinct from new.status) execute function request_targets_panel_vivo();
drop trigger if exists service_requests_panel_vivo_cambia on service_requests;
create trigger service_requests_panel_vivo_cambia after update on service_requests for each row
  when (old.status is distinct from new.status) execute function service_requests_panel_vivo();

select tolatino_privilegios();

commit;
