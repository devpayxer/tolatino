-- 0433 · BX (fundador, 12 dic): «El negocio puede cancelar un pedido ya aceptado, con motivo». Como DoorDash Merchant (Issue with order › cancelar con
-- motivo: ITEM_OUT_OF_STOCK, STORE_CLOSED, KITCHEN_BUSY, OTHER; la tasa de cancelaciones evitables en Operations Quality), Uber Eats Manager (motivo
-- obligatorio: out of items, kitchen closed, restaurant too busy, other con texto) y Grubhub (cancelar seguido pausa al restaurante).
-- (1) order_business_cancellations: UNA fila por pedido cancelado por su negocio después de aceptarlo (la llave única de la operación es el candado de «dos
--     toques no cancelan dos veces»). Solo inserción (trigger): el motivo (lista cerrada), el texto corto de «otro», en qué estado estaba, si tenía DoorDash
--     vivo o repartidor propio, quién lo hizo y la ciudad (city_id en todo). La lee el Super Admin (el motivo de cada una) y la tasa.
-- (2) tasa_cancelacion_negocio(negocio, días): DERIVADA, nunca editable: de los pedidos de Comida aceptados del negocio en la ventana (por
--     operations_biz_idx: business_id, sent_at), cuántos canceló el negocio (por la llave única de (1)). Para la lista de la ciudad, las cancelaciones de la
--     ventana salen por order_business_cancellations_ciudad_idx (city_id, created_at) y la tasa se calcula solo para esos negocios.
-- (3) Los avisos: ord_cx_neg al cliente (campana, push y SMS de respaldo; con {motivo} — el de la LISTA: el texto libre de «otro» nunca va por SMS ni
--     push, sale «Otro motivo» y el texto solo dentro de la app, en su pedido — y {dinero}: lo que de verdad pasó con su dinero,
--     lib/devolucion-cancelar.ts › dineroAlCancelar) y drv_ord_cx al repartidor propio que lo tenía asignado (app del repartidor).
-- compatible: tabla, función y plantillas nuevas: la app anterior no las lee ni las escribe; operations solo se referencia (sin columnas ni restricciones nuevas).
-- Volver atrás: nada que deshacer para la app anterior (no las usa). Nada se borra.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

create table if not exists order_business_cancellations (
  id            bigint generated always as identity primary key,
  operation_id  bigint not null unique references operations (id),
  business_id   text not null references businesses (id),
  city_id       text not null references cities (id),
  reason        text not null check (reason in ('agotado', 'cierre', 'saturado', 'sin_reparto', 'fuera_zona', 'otro')),
  reason_text   text check (reason_text is null or char_length(reason_text) between 3 and 120),
  stage         text check (stage in ('accepted', 'preparing', 'ready')),
  had_drive     boolean not null default false,
  had_driver    boolean not null default false,
  actor_id      uuid not null references users (id),
  created_at    timestamptz not null default now(),
  check ((reason = 'otro') = (reason_text is not null))
);
create index if not exists order_business_cancellations_negocio_idx on order_business_cancellations (business_id, created_at desc);
create index if not exists order_business_cancellations_ciudad_idx on order_business_cancellations (city_id, created_at desc);

create or replace function order_business_cancellations_inmutable() returns trigger language plpgsql as $$
begin
  raise exception 'order_business_cancellations es solo de inserción (% no permitido)', tg_op;
end $$;
drop trigger if exists order_business_cancellations_no_cambia on order_business_cancellations;
create trigger order_business_cancellations_no_cambia before update or delete on order_business_cancellations for each row execute function order_business_cancellations_inmutable();
drop trigger if exists order_business_cancellations_sin_truncate on order_business_cancellations;
create trigger order_business_cancellations_sin_truncate before truncate on order_business_cancellations for each statement execute function order_business_cancellations_inmutable();

-- La tasa: derivada (se calcula al leer, nunca se guarda ni se edita).
create or replace function tasa_cancelacion_negocio(p_negocio text, p_dias int default 30)
returns table (aceptados int, cancelados int, tasa numeric) language sql stable as $$
  select count(*)::int as aceptados, count(x.id)::int as cancelados,
         case when count(*) = 0 then 0::numeric else round(100.0 * count(x.id) / count(*), 1) end as tasa
    from operations o left join order_business_cancellations x on x.operation_id = o.id
   where o.business_id = p_negocio and o.kind = 'order' and o.confirmed_at is not null
     and o.sent_at >= now() - make_interval(days => greatest(1, least(365, coalesce(p_dias, 30))))
$$;

insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, biz_pref, title, body) values
  ('ord_cx_neg', 'tx', null, true, 'sin_push', true, false, 'cliente', null, '{"es":"{negocio} canceló tu pedido","en":"{negocio} cancelled your order"}',
    '{"es":"{negocio} canceló tu pedido #{num}: {motivo}.{dinero}","en":"{negocio} cancelled your order #{num}: {motivo}.{dinero}"}'),
  ('drv_ord_cx', 'tx', null, false, 'nunca', true, false, 'delivery', null, '{"es":"Pedido cancelado","en":"Order cancelled"}',
    '{"es":"{negocio} canceló el pedido #{num}. Ya no tienes que llevarlo.","en":"{negocio} cancelled order #{num}. You no longer need to deliver it."}')
on conflict (key) do nothing;

select tolatino_privilegios();

commit;
