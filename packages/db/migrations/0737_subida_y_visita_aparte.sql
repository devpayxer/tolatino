-- 0737 · 24 dic · Dos cosas de las citas de Auto y Hogar (dinero).
--   · El aviso al cliente cuando el negocio vuelve a subir, hasta lo aprobado, el precio final que antes había bajado (lib/estimados.ts, ajustarFinal). Uno por cambio, con el
--     total de antes y el de ahora, por el mismo canal que el de la rebaja (0732).
--   · cita_visita_aparte(cita, final): la parte de la visita (o del diagnóstico) que lo aprobado no cubre y que se paga igual, porque la visita es lo mínimo (0733). Con lo aprobado, o con lo
--     final. La misma cuenta de cita_total_final, con cita_descuento. Sin nada aprobado, 0. La usa la Analítica, que no lee los estimados: la función corre como su dueño y da solo ese número.
--
-- compatible: solo añade una plantilla de aviso y una función; la app anterior no las usa. Vuelta atrás: pueden quedarse. Repetible.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, sms_enlace, biz_pref, title, body) values
  ('est_sube', 'tx', 'cit', true, 'sin_push', true, false, 'cliente', false, null, '{"es":"Subió tu precio final","en":"Your final price went up"}',
    '{"es":"{negocio} lo había bajado y ahora tu total pasa de {antes} a {total}. Sigue sin pasar de lo que aprobaste.","en":"{negocio} had lowered it and now your total goes from {antes} to {total}. It is still no more than what you approved."}')
on conflict (key) do nothing;

create or replace function cita_visita_aparte(p_op bigint, p_final boolean) returns integer language sql stable security definer set search_path = public, pg_temp as $$
  with e as (select x.id, x.credit_cents, x.visit_min from estimates x where x.operation_id = p_op and x.status = 'answered' order by x.version desc limit 1),
       l as (select coalesce(sum(case when p_final then coalesce(x.final_cents, x.line_total_cents) else x.line_total_cents end), 0)::bigint as n, coalesce(bool_or(not x.is_extra), false) as aprobo
               from estimate_lines x where x.operation_id = p_op and x.decision = 'ok' and (x.is_extra or x.estimate_id = (select e.id from e)))
  select coalesce((select e.credit_cents - cita_descuento(e.credit_cents, l.n, true, e.visit_min) from e cross join l where l.aprobo), 0)::integer
$$;
revoke execute on function cita_visita_aparte(bigint, boolean) from public;
grant execute on function cita_visita_aparte(bigint, boolean) to tolatino_app;
do $$ begin if exists (select 1 from pg_roles where rolname = 'tolatino_lectura') then grant execute on function cita_visita_aparte(bigint, boolean) to tolatino_lectura; end if; end $$;

commit;
