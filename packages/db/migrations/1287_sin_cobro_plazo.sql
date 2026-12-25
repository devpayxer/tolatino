-- 1287 · 25 dic (dinero) · Un pedido de comida aceptado cuya tarjeta ya no se deja cobrar: cuánto se espera la otra tarjeta antes de que el negocio decida (esperar, cobrar en persona o
-- cancelar), y el motivo «sin_pago» con que lo cancela. Ese no cuenta en su tasa de cancelaciones: no fue cosa suya. Quién y cuándo puede usarlo lo decide el servidor (pedido-cancelar.ts).
-- compatible: una clave nueva, un valor más en una lista cerrada y la misma función con la misma forma; la app anterior no los usa. Repetible. Vuelta atrás: nada que deshacer.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';
insert into config_keys (key, min, max, def, unit, section, label, help, sort) values
  ('pedido_otra_tarjeta_min', 2, 60, 10, '{"es":"minutos","en":"minutes"}', 'avisos', '{"es":"Tarjeta que no se deja cobrar · esperar otra","en":"Card that cannot be charged · wait for another"}',
    '{"es":"Desde que se le avisa al cliente de un pedido de comida aceptado. Después el negocio decide: seguir esperando, cobrar en persona o cancelar sin que cuente en su tasa.","en":"From when the client of an accepted food order is told. After that the business decides: keep waiting, charge in person, or cancel without it counting in their rate."}', 977)
on conflict (key) do nothing;
alter table order_business_cancellations drop constraint if exists order_business_cancellations_reason_check;
alter table order_business_cancellations add constraint order_business_cancellations_reason_check check (reason in ('agotado', 'cierre', 'saturado', 'sin_reparto', 'fuera_zona', 'otro', 'sin_pago'));
create or replace function tasa_cancelacion_negocio(p_negocio text, p_dias int default 30)
returns table (aceptados int, cancelados int, tasa numeric) language sql stable as $$
  select count(*)::int as aceptados, count(*) filter (where z.cuenta)::int as cancelados,
         case when count(*) = 0 then 0::numeric else round(100.0 * count(*) filter (where z.cuenta) / count(*), 1) end as tasa
    from (select coalesce(x.id is not null and x.reason <> 'sin_pago', false) or coalesce(o.status = 'cancelled' and o.cancelled_by in ('user', 'system') and o.cancel_reason in ('sin_listo', 'sin_salir'), false) as cuenta
            from operations o left join order_business_cancellations x on x.operation_id = o.id
           where o.business_id = p_negocio and o.kind = 'order' and o.confirmed_at is not null
             and o.sent_at >= now() - make_interval(days => greatest(1, least(365, coalesce(p_dias, 30))))) z
$$;
commit;
