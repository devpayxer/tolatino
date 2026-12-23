-- 0733 · 23 dic · Decisión IP: en Auto y Hogar se paga lo mayor entre la visita (o el diagnóstico) y lo aprobado. El descuento de la visita es, como máximo, lo aprobado.
--   · estimates.visit_min: con qué regla se aprobó. Por defecto, la de antes; solo la pone la app nueva al aprobar (lib/estimados.ts › decidirEstimado).
--     Lo ya aprobado se queda como se aprobó, con sus extras y con lo final; lo que apruebe la app anterior mientras corre esto, también.
--   · cita_descuento: lo que se descuenta de la visita. La misma cuenta que lib/cuenta-cita.ts (guardián minimoLaVisita: las dos dan lo mismo).
--   · cita_total_final: igual que en la 0587, con ese descuento.
--
-- compatible: columna con valor fijo que la app anterior no lee, y con la marca en falso la cuenta es la de la 0587. No recalcula ninguna cita. Repetible.
-- Vuelta atrás: volver a crear cita_total_final como en la 0587 solo si no hay ningún estimado con la marca; la columna y la función pueden quedarse.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

alter table estimates add column if not exists visit_min boolean not null default false;

create or replace function cita_descuento(p_visita integer, p_lineas bigint, p_aprobo boolean, p_minimo boolean) returns integer language sql immutable parallel safe set search_path = public, pg_temp as $$
  select (case when not p_aprobo then 0 when p_minimo then least(p_visita, greatest(0, p_lineas)) else p_visita end)::integer
$$;

create or replace function cita_total_final(p_op bigint) returns table (total integer, tax integer) language sql stable set search_path = public, pg_temp as $$
  with e as (select x.id, x.base_cents, x.credit_cents, x.visit_min from estimates x where x.operation_id = p_op and x.status <> 'superseded' order by x.version desc limit 1),
       l as (select coalesce(sum(coalesce(x.final_cents, x.line_total_cents)), 0) as fin, coalesce(bool_or(not x.is_extra), false) as aprobo,
                    coalesce(sum(case when x.line_total_cents > 0 then round(x.tax_cents::numeric * coalesce(x.final_cents, x.line_total_cents) / x.line_total_cents) else 0 end), 0) as imp
               from estimate_lines x where x.operation_id = p_op and x.decision = 'ok' and (x.is_extra or x.estimate_id = (select e.id from e))),
       b as (select greatest(coalesce(e.base_cents, o.subtotal_cents) - cita_descuento(coalesce(e.credit_cents, 0), l.fin, l.aprobo, coalesce(e.visit_min, false)) + l.fin,
                             case when coalesce(o.details->>'rubro', '') in ('auto', 'hogar') then 0 else cita_deposito(o.id) end)::integer as bruto, l.imp::integer as imp
               from operations o cross join l left join e on true where o.id = p_op),
       r as (select coalesce(sum(h.agreed_cents), 0)::integer as rebaja from help_requests h where h.operation_id = p_op and h.agreed_state in ('agreed', 'applied'))
  select greatest(0, b.bruto - r.rebaja)::integer,
         (case when r.rebaja > 0 and b.bruto > 0 then round(b.imp::numeric * greatest(0, b.bruto - r.rebaja) / b.bruto) else b.imp end)::integer
    from b cross join r
$$;

grant execute on function cita_descuento(integer, bigint, boolean, boolean), cita_total_final(bigint) to tolatino_app;
commit;
