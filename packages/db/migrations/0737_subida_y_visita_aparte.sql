-- 0737 · 24 dic · Dos cosas de las citas de Auto y Hogar (dinero).
--   · El aviso al cliente cuando el negocio vuelve a subir, hasta lo aprobado, el precio final que antes había bajado (lib/estimados.ts, ajustarFinal). Uno por cambio, con el
--     total de antes y el de ahora, por el mismo canal que el de la rebaja (0732).
--   · citas_visita_aparte (cita, aprobado, cobrado): la parte de la visita (o del diagnóstico) que lo aprobado no cubre y que se paga igual, porque la visita es lo mínimo (0733): con lo
--     aprobado y con lo final. La misma cuenta de cita_total_final, con cita_descuento. Sin nada aprobado, sin fila. La usa la Analítica, que no lee los estimados: la vista da solo esos dos
--     números, como operations_cifras (0808), y no una función que corra como su dueño, que la lectura no ejecuta (Seguridad · S-01).
--
-- compatible: solo añade una plantilla de aviso y una vista; la app anterior no las usa. Vuelta atrás: pueden quedarse. Repetible.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, sms_enlace, biz_pref, title, body) values
  ('est_sube', 'tx', 'cit', true, 'sin_push', true, false, 'cliente', false, null, '{"es":"Subió tu precio final","en":"Your final price went up"}',
    '{"es":"{negocio} lo había bajado y ahora tu total pasa de {antes} a {total}. Sigue sin pasar de lo que aprobaste.","en":"{negocio} had lowered it and now your total goes from {antes} to {total}. It is still no more than what you approved."}')
on conflict (key) do nothing;

create or replace view citas_visita_aparte as
  select e.operation_id, e.credit_cents - cita_descuento(e.credit_cents, l.ap, true, e.visit_min) as aprobado, e.credit_cents - cita_descuento(e.credit_cents, l.fin, true, e.visit_min) as cobrado
    from estimates e
   cross join lateral (select coalesce(sum(x.line_total_cents), 0)::bigint as ap, coalesce(sum(coalesce(x.final_cents, x.line_total_cents)), 0)::bigint as fin, coalesce(bool_or(not x.is_extra), false) as aprobo
                         from estimate_lines x where x.operation_id = e.operation_id and x.decision = 'ok' and (x.is_extra or x.estimate_id = e.id)) l
   where e.status = 'answered' and l.aprobo and not exists (select 1 from estimates m where m.operation_id = e.operation_id and m.status = 'answered' and m.version > e.version);
revoke insert, update, delete on citas_visita_aparte from tolatino_app;
grant select on citas_visita_aparte to tolatino_lectura;

commit;
