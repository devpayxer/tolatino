-- 0461 · Seguridad · S-11 (el botón «Llamar») · Solo expande; nada se borra (estados).
-- «Llamar» se dibuja solo si el servidor va a dejar llamar. Además de lo que ya decide la base (interruptor, entrega activa, tope del mes, par válido), el
-- servidor mira que el teléfono de la otra parte sea un destino de EE. UU. validado (lib/destino-eeuu.ts, la misma lista que la orden de puentear). Estas dos
-- funciones solo dicen cuál es el teléfono de la otra parte de ESE tramo o ESE pedido (el de una persona con cuenta, verificado; el público del negocio; el de
-- la otra persona del envío, cifrado) para que lib/llamada-puente.ts (el único lugar que abre un teléfono) conteste sí o no: el número no vuelve a nadie.
-- Una por tramo y una por pedido, con la misma regla que llamada_destino (0306) pero sin exigir una llamada ya tomada.
-- compatible: dos funciones nuevas con nombre propio; la app anterior no las llama y todo lo demás queda igual. Volver atrás: nada se borra.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

create or replace function llamada_destino_tramo(p_leg bigint, p_role text) returns table (tel text, enc bytea) language sql stable as $$
  select case p_role
           when 'driver' then (select u.phone from delivery_drivers d join users u on u.id = d.user_id where d.id = l.driver_id and d.kind in ('fixed', 'independent') and u.phone_verified_at is not null)
           when 'requester' then (select u.phone from users u where u.id = s.requested_by and u.phone_verified_at is not null)
           when 'business' then (select b.phone from businesses b where b.id = s.business_id) end,
         case when p_role in ('counterpart', 'origin') then
           (select p.phone_enc from shipment_parties p where p.id in (l.pickup_party_id, l.dropoff_party_id) and p.role = p_role limit 1) end
    from delivery_legs l left join shipments s on s.operation_id = l.operation_id
   where l.id = p_leg
$$;

create or replace function llamada_destino_pedido(p_order bigint, p_role text) returns text language sql stable as $$
  select case p_role
           when 'driver' then (select u.phone from delivery_drivers d join users u on u.id = d.user_id where d.id = o.driver_id and d.kind in ('fixed', 'independent') and u.phone_verified_at is not null)
           when 'customer' then (select u.phone from users u where u.id = o.user_id and u.phone_verified_at is not null) end
    from operations o
   where o.id = p_order and o.kind in ('order', 'market_order') and coalesce(o.mode, 'pickup') = 'delivery'
$$;

revoke execute on function llamada_destino_tramo(bigint, text) from public;
revoke execute on function llamada_destino_pedido(bigint, text) from public;
grant execute on function llamada_destino_tramo(bigint, text), llamada_destino_pedido(bigint, text) to tolatino_app;

commit;
