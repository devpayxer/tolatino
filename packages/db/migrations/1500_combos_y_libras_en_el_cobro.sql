-- 1500 · 30 dic 2026 · C-6, piezas 9 y 10 (docs/diseno/plan/comida-parte-4.md, reglas C1 y C2). Cobrar combos, opciones en dos pasos, cantidad por opción y medias libras.
--   · Interruptor comida.cobro_completo, por ciudad y apagado. Con menu_completo encendido el panel los arma; con este, además, se piden. Apagarlo no toca los pedidos ya hechos.
--   · inventario_de_pedido: lo que un pedido descontó de cada producto. La línea (las libras, hacia arriba: media libra gasta una del contador) y cada parte de un combo, que viaja en las
--     opciones de su línea con el id del plato (p). Es la única cuenta para devolverlo: la usan lib/pedidos.ts › devolver y el disparador de los camiones.
-- compatible: una función nueva, una fila de interruptor y el mismo disparador de 1433 con el mismo resultado para los pedidos de hoy (sin p ni lb).
-- Vuelta atrás: apagar comida.cobro_completo. Nada se borra. Repetible.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '2min';

create or replace function inventario_de_pedido(p_op bigint) returns table (item_id bigint, cant integer) language sql stable set search_path = public, pg_temp as $$
  select z.item, sum(z.n)::int from (
    select l.item_id as item, case when l.lb is null then l.qty else ceil(l.lb)::int end as n from operation_lines l where l.operation_id = p_op and l.item_id is not null
    union all
    select (x.o ->> 'p')::bigint, l.qty from operation_lines l cross join lateral jsonb_array_elements(case when jsonb_typeof(l.options) = 'array' then l.options else '[]'::jsonb end) x(o)
     where l.operation_id = p_op and jsonb_typeof(x.o) = 'object' and x.o ->> 'p' ~ '^[1-9][0-9]{0,17}$') z group by z.item $$;

create or replace function camion_inventario_vuelve() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if coalesce(new.cancel_reason, '') = 'no_recogido' then return null; end if; -- ya se cocinó
  if not exists (select 1 from camion_pedidos q join camion_paradas p on p.id = q.parada_id where q.operation_id = new.id and p.dia = (new.sent_at at time zone zona_ciudad(p.city_id) - interval '6 hours')::date) then return null; end if;
  perform 1 from items where id in (select v.item_id from inventario_de_pedido(new.id) v) order by id for no key update;
  update items i set stock_left = least(9999, i.stock_left + l.cant), updated_at = now()
    from inventario_de_pedido(new.id) l
   where i.id = l.item_id and i.business_id = new.business_id and (i.stock_mode = 'qty' or i.stock_mode = 'day' and i.stock_day = (new.sent_at at time zone zona_ciudad(new.city_id) - interval '6 hours')::date);
  return null;
end $$;
revoke execute on function camion_inventario_vuelve() from public;

insert into feature_flags (key, enabled, scopable, note) values
  ('comida.cobro_completo', false, true, 'C-6 · Pedir y pagar combos, opciones en dos pasos, cantidad por opción y medias libras. Por ciudad; pide además menu_completo. Apagarlo solo deja de venderlos: los pedidos hechos siguen su curso.')
on conflict (key) do nothing;

select tolatino_privilegios();
commit;
