-- 0711 · 24 dic (MER-0b). DoorDash con el carrito y el pedido de un mercado: el peso, y lo que queda en el pedido.
--   · drive_peso_max_lb (Sistema › Configuración): lo más que pesa un pedido que va por DoorDash. 50 lb es el tope por artículo que publica DoorDash (Marketplace, inventory feed FAQ); la guía de
--     Drive no da otro. Solo se suma lo que va por peso: lo que se vende por unidad no tiene peso guardado.
--   · drive_prohibido_peso(lb): el motivo «peso», o nada.
--   · drive_prohibido_op: mira lo que QUEDA en el pedido (sin lo que no hubo, con lo aceptado en su lugar) y, en un mercado, el valor de esas líneas y su peso.
-- compatible: mismo nombre y misma forma de respuesta; en Comida nada cambia (sus líneas no tienen peso ni se quitan). La app anterior no conoce el motivo «peso» y lo dice como negocio no apto. Idempotente.
-- Volver atrás: repetir la función drive_prohibido_op de 0424.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

insert into config_keys (key, min, max, def, unit, section, label, help, editable, bloqueo, edit_in, sort) values
  ('drive_peso_max_lb', 10, 50, 50, '{"es":"libras","en":"pounds"}', 'dinero', '{"es":"DoorDash · peso máximo de un pedido","en":"DoorDash · maximum order weight"}',
    '{"es":"Un pedido de mercado que pese más no se ofrece ni se manda por DoorDash. Se suma lo que va por peso.","en":"A market order that weighs more is not offered or sent through DoorDash. By-weight items are added up."}',
    true, null, null, 959)
on conflict (key) do nothing;

create or replace function drive_prohibido_peso(p_lb numeric) returns jsonb language sql stable as $$
  select case when coalesce(p_lb, 0) > cfg_int('drive_peso_max_lb') then jsonb_build_object('motivo', 'peso', 'clase', null, 'es', null, 'en', null, 'max', cfg_int('drive_peso_max_lb')) end
$$;

create or replace function drive_prohibido_op(p_op bigint) returns jsonb language plpgsql stable as $$
declare o operations; sp operation_drive_splits; f record; vmax integer; mmax integer; q record;
begin
  select * into o from operations where id = p_op;
  if o.id is null then return jsonb_build_object('motivo', 'categoria', 'clase', null, 'es', null, 'en', null); end if;
  select * into sp from operation_drive_splits where operation_id = o.id;
  if sp.operation_id is not null then
    if sp.limits_rule_id is not null then
      select r.order_max_cents, r.max_miles into vmax, mmax from drive_city_rules r where r.id = sp.limits_rule_id;
    else
      select * into f from drive_limites(null::text); vmax := f.pedido_max; mmax := f.millas_max;
    end if;
  end if;
  select coalesce(array_agg(l.item_id) filter (where l.item_id is not null), '{}') as ids, coalesce(sum(coalesce(l.final_cents, l.line_total_cents)), 0)::integer as sub,
         sum(coalesce(l.weight_final, l.weight_est)) as lb into q
    from operation_lines l where l.operation_id = o.id and l.status is distinct from 'out';
  return coalesce(drive_prohibido(o.business_id, case when o.kind = 'market_order' then q.sub else o.subtotal_cents end,
      case when (o.details->'to'->>'mi') ~ '^[0-9]+(\.[0-9]+)?$' then (o.details->'to'->>'mi')::numeric end, q.ids, vmax, mmax),
    case when o.kind = 'market_order' then drive_prohibido_peso(q.lb) end);
end $$;

select tolatino_privilegios();
commit;
