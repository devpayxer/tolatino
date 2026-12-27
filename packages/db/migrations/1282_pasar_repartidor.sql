-- 1282 · 24 dic · repartidor2-6 · Pasar un pedido que ya salió a otro repartidor (docs/diseno/plan/pasar-repartidor.md)
--   · Antes de recogerlo, el negocio cambia de repartidor cuando quiere. Después, el pedido lo tiene una persona en la mano: el negocio pide el cambio (a quién, por qué y dónde se
--     encuentran) y solo cambia de repartidor cuando el nuevo confirma que ya lo tiene. Hasta entonces sigue siendo del primero, que lo puede entregar.
--   · delivery_handoffs: una petición; a lo más una abierta por pedido. Decidida no cambia y nada se borra. El punto de encuentro se vacía al cerrarse: ya no hace falta.
--   · Si el pedido se entrega, se cancela o queda sin ese repartidor, la petición se cierra AQUÍ, en la misma transacción (operations_pase). A quien esperaba se le avisa después,
--     una vez (told): si el proceso se corta, lo manda el barrido.
-- Vuelta atrás: la app anterior no conoce la tabla y puede quedarse. Repetible.
-- compatible: una tabla nueva y sus avisos; la app anterior no los usa.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

create table if not exists delivery_handoffs (
  id           bigint generated always as identity primary key,
  operation_id bigint not null references operations (id),
  city_id      text not null references cities (id),
  business_id  text not null references businesses (id),
  from_driver  bigint references delivery_drivers (id),                -- null: lo tiene el negocio
  to_driver    bigint not null references delivery_drivers (id),
  reason       text not null check (reason in ('vehiculo', 'accidente', 'no_puede', 'ruta', 'negocio', 'otro')),
  meet         text check (char_length(meet) between 3 and 120),       -- dónde se encuentran; null: en el local, o ya cerrada
  status       text not null default 'open' check (status in ('open', 'accepted', 'declined', 'cancelled', 'expired')),
  requested_by uuid references users (id),
  expires_at   timestamptz not null,
  created_at   timestamptz not null default now(),
  decided_at   timestamptz,
  told         boolean not null default false,                         -- ya se avisó cómo terminó
  check (from_driver is distinct from to_driver),
  check ((status = 'open') = (decided_at is null)),
  check (status = 'open' or meet is null)
);
create unique index if not exists delivery_handoffs_abierta on delivery_handoffs (operation_id) where status = 'open';
create index if not exists delivery_handoffs_para on delivery_handoffs (to_driver) where status = 'open';
create index if not exists delivery_handoffs_vencen on delivery_handoffs (expires_at) where status = 'open';
create index if not exists delivery_handoffs_avisar on delivery_handoffs (decided_at) where status <> 'open' and not told;
create index if not exists delivery_handoffs_negocio on delivery_handoffs (business_id, created_at desc);

create or replace function delivery_handoffs_antes() returns trigger language plpgsql as $$
begin
  if tg_op = 'DELETE' then raise exception 'delivery_handoffs no se borra'; end if;
  if (new.operation_id, new.city_id, new.business_id, new.to_driver, new.reason, new.created_at, new.expires_at) is distinct from
     (old.operation_id, old.city_id, old.business_id, old.to_driver, old.reason, old.created_at, old.expires_at) or new.from_driver is distinct from old.from_driver then
    raise exception 'una petición de cambio solo cambia de estado';
  end if;
  if old.status <> 'open' and (new.status <> old.status or old.told and not new.told) then raise exception 'una petición de cambio decidida no cambia'; end if;
  if old.status = 'open' and new.status <> 'open' then new.decided_at := now(); new.meet := null; end if;
  return new;
end $$;
drop trigger if exists delivery_handoffs_antes on delivery_handoffs;
create trigger delivery_handoffs_antes before update or delete on delivery_handoffs for each row execute function delivery_handoffs_antes();

create or replace function operations_pase() returns trigger language plpgsql as $$
begin
  update delivery_handoffs set status = 'cancelled' where operation_id = new.id and status = 'open';
  return null;
end $$;
drop trigger if exists operations_pase on operations;
create trigger operations_pase after update of status, stage, driver_id on operations for each row
  when (new.kind in ('order', 'market_order') and (new.driver_id is distinct from old.driver_id or new.status <> 'confirmed' or new.stage = 'delivered'))
  execute function operations_pase();

insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, biz_pref, title, body) values
  ('drv_cambio', 'tx', null, false, 'nunca', true, false, 'cliente', null, '{"es":"Cambió quien lleva tu pedido","en":"Your order has a new driver"}', '{"es":"Tu pedido #{num} de {negocio} lo lleva ahora {repartidor}.","en":"{repartidor} is now bringing your order #{num} from {negocio}."}'),
  ('drv_quitado', 'biz', null, false, 'nunca', true, false, 'delivery', null, '{"es":"Este pedido ya no es tuyo","en":"This order is no longer yours"}', '{"es":"{negocio} te quitó el pedido #{num}. Si lo tienes contigo, habla con el negocio.","en":"{negocio} took order #{num} off your list. If you have it with you, talk to the business."}'),
  ('drv_pasar', 'biz', null, false, 'nunca', true, false, 'delivery', null, '{"es":"Te pasan un pedido","en":"An order is being handed to you"}', '{"es":"{negocio} te pasa el pedido #{num}. En la app dice dónde. Cuando lo tengas en la mano, confírmalo ahí.","en":"{negocio} is handing you order #{num}. The app shows where. Once you have it in your hands, confirm there."}'),
  ('drv_pasar_tu', 'biz', null, false, 'nunca', true, false, 'delivery', null, '{"es":"Pásale el pedido a otra persona","en":"Hand the order to someone else"}', '{"es":"Dale el pedido #{num} a {repartidor}. En la app dice dónde. Sigue siendo tuyo hasta que confirme que lo tiene.","en":"Give order #{num} to {repartidor}. The app shows where. It is still yours until they confirm they have it."}'),
  ('drv_pasado', 'biz', null, false, 'nunca', true, false, 'delivery', null, '{"es":"Ya no llevas este pedido","en":"You no longer have this order"}', '{"es":"{repartidor} confirmó que tiene el pedido #{num}. Gracias.","en":"{repartidor} confirmed they have order #{num}. Thank you."}'),
  ('drv_pasar_no', 'biz', null, false, 'nunca', true, false, 'delivery', null, '{"es":"Ya no hace falta el cambio","en":"The handover is off"}', '{"es":"El pedido #{num} de {negocio} ya no cambia de repartidor.","en":"Order #{num} from {negocio} is not changing drivers."}'),
  ('biz_pasar_ok', 'biz', null, false, 'nunca', true, false, 'negocio', 'pedidos', '{"es":"El pedido cambió de repartidor","en":"The order changed drivers"}', '{"es":"{repartidor} confirmó que tiene el pedido #{num}. Ya le avisamos al cliente.","en":"{repartidor} confirmed they have order #{num}. We told the customer."}'),
  ('biz_pasar_no', 'biz', null, false, 'nunca', true, false, 'negocio', 'pedidos', '{"es":"El pedido no cambió de repartidor","en":"The order did not change drivers"}', '{"es":"{repartidor} no recibió el pedido #{num}. Pásalo a otra persona o llámalos.","en":"{repartidor} did not take order #{num}. Hand it to someone else or call them."}')
on conflict (key) do nothing;
select tolatino_privilegios();
commit;
