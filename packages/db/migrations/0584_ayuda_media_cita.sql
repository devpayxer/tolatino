-- 0584 · 22 dic · Ayuda a media cita y «No me atendieron» (S4 de docs/diseno/plan/citas-dinero-salidas.md, subida B; dinero).
--   · help_requests: dos motivos nuevos («Dejaron el trabajo a medias», «No me atendieron»); la ampliación después de cerrar (widened_at y first_version, la solicitud como estaba:
--     una vez, nada se borra) y la rebaja acordada con la cita abierta (agreed_*): acordada → aplicada al cerrar, o cancelada si la cita no se dio.
--   · cita_total_final: el total final ya trae la rebaja acordada, con el impuesto en la misma proporción. Es la única cuenta (la de 0582, con el mismo piso antes de rebajar).
--   · Si la cita se cancela o no se da, lo acordado se cancela solo, lo haga quien lo haga: manda la regla de la cancelación.
--   · cita_noatendio_min (Configuración) y los avisos de la cita que se cancela porque no atendieron.
--
-- compatible: columnas nulas y un disparador que solo toca solicitudes con algo acordado; la app anterior no las lee ni las escribe, y sin acuerdo el total da lo mismo que antes.
-- Vuelta atrás: volver a crear cita_total_final como en 0582 y quitar el disparador; las columnas pueden quedarse.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '2min';

alter table help_requests drop constraint if exists help_requests_reason_check;
alter table help_requests add constraint help_requests_reason_check check (reason = any (array['falta', 'equivocado', 'frio', 'danado', 'tarde', 'nollego', 'pago', 'otro',
  'cobro', 'quien', 'quedo', 'espera', 'dep', 'win', 'more', 'bad', 'dmg', 'who', 'igual', 'dano', 'piezas', 'seguro', 'noseg', 'interp', 'trato', 'ley', 'nohizo', 'fecha', 'contesta',
  'peso', 'falto', 'fresco', 'sust', 'caja', 'apa', 'talla', 'cambio', 'nocomo', 'inseguro', 'equipaje', 'cover', 'lista', 'mesa', 'minimo', 'cert', 'horario', 'ensena', 'lic',
  'cuidado', 'salir', 'equipo', 'idioma', 'ver', 'mudar', 'fotos', 'precio', 'titulo', 'doble', 'monto', 'sinbol', 'medias', 'noatendio']));

alter table help_requests add column if not exists widened_at timestamptz;
alter table help_requests add column if not exists first_version jsonb;
alter table help_requests add column if not exists agreed_cents integer;
alter table help_requests add column if not exists agreed_state text;
alter table help_requests add column if not exists agreed_at timestamptz;
alter table help_requests add column if not exists agreed_due_cents integer;
alter table help_requests drop constraint if exists help_requests_ampliada_check;
alter table help_requests add constraint help_requests_ampliada_check check (first_version is null or widened_at is not null);
alter table help_requests drop constraint if exists help_requests_acuerdo_check;
alter table help_requests add constraint help_requests_acuerdo_check check (
  (agreed_state is null) = (agreed_cents is null) and (agreed_state is null) = (agreed_at is null)
  and (agreed_state is null or (agreed_state in ('agreed', 'applied', 'cancelled') and agreed_cents between 1 and 1000000))
  and (agreed_due_cents is null or (agreed_state = 'applied' and agreed_due_cents between 0 and agreed_cents)));
-- El plazo del negocio cuenta desde que se pidió o, si se amplió, desde entonces.
create index if not exists help_requests_plazo_idx on help_requests ((coalesce(widened_at, created_at))) where status = 'open';
-- Lo que revisa el barrido: lo acordado que falta aplicar o devolver.
create index if not exists help_requests_acuerdo_idx on help_requests (operation_id) where agreed_state = 'agreed' or agreed_due_cents > 0;

create or replace function cita_total_final(p_op bigint) returns table (total integer, tax integer) language sql stable set search_path = public, pg_temp as $$
  with e as (select x.id, x.base_cents, x.credit_cents from estimates x where x.operation_id = p_op and x.status <> 'superseded' order by x.version desc limit 1),
       l as (select coalesce(sum(coalesce(x.final_cents, x.line_total_cents)), 0) as fin, coalesce(bool_or(not x.is_extra), false) as aprobo,
                    coalesce(sum(case when x.line_total_cents > 0 then round(x.tax_cents::numeric * coalesce(x.final_cents, x.line_total_cents) / x.line_total_cents) else 0 end), 0) as imp
               from estimate_lines x where x.operation_id = p_op and x.decision = 'ok' and (x.is_extra or x.estimate_id = (select e.id from e))),
       b as (select greatest(coalesce(e.base_cents, o.subtotal_cents) - case when l.aprobo then coalesce(e.credit_cents, 0) else 0 end + l.fin, cita_deposito(o.id))::integer as bruto, l.imp::integer as imp
               from operations o cross join l left join e on true where o.id = p_op),
       r as (select coalesce(sum(h.agreed_cents), 0)::integer as rebaja from help_requests h where h.operation_id = p_op and h.agreed_state in ('agreed', 'applied'))
  select greatest(0, b.bruto - r.rebaja)::integer,
         (case when r.rebaja > 0 and b.bruto > 0 then round(b.imp::numeric * greatest(0, b.bruto - r.rebaja) / b.bruto) else b.imp end)::integer
    from b cross join r
$$;

create or replace function help_requests_acuerdo_cancela() returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  update help_requests set agreed_state = 'cancelled', updated_at = now() where operation_id = new.id and agreed_state = 'agreed';
  return null;
end $$;
drop trigger if exists operations_acuerdo_cancela on operations;
create trigger operations_acuerdo_cancela after update of status, status_detail on operations for each row
  when (new.kind = 'appointment' and (new.status in ('cancelled', 'declined', 'expired') or new.status_detail = 'noshow')
        and (old.status is distinct from new.status or old.status_detail is distinct from new.status_detail))
  execute function help_requests_acuerdo_cancela();

insert into config_keys (key, min, max, def, unit, section, label, help, sort) values
  ('cita_noatendio_min', 10, 120, 30, '{"es":"minutos","en":"minutes"}', 'salud_pro', '{"es":"«No me atendieron»: se puede decir después de","en":"“They did not see me”: can be said after"}',
    '{"es":"Citas en el local (Auto, Belleza, Doctores y Profesionales). Pasados estos minutos de la hora sin que el negocio la empiece, el cliente puede pedir ayuda. Si el negocio no contesta en su plazo, la cita se cancela y se devuelve lo pagado.","en":"Bookings at the business (Auto, Beauty, Doctors and Professionals). Once these minutes pass after the time and the business has not started, the client can ask for help. If the business does not reply in time, the booking is cancelled and what was paid is refunded."}', 45)
on conflict (key) do nothing;

insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, biz_pref, title, body) values
  ('cita_noatendio', 'tx', 'cit', true, 'sin_push', true, false, 'cliente', null, '{"es":"Tu cita quedó cancelada","en":"Your booking was cancelled"}',
    '{"es":"No te atendieron en {negocio} el {dia} a las {hora}: la cita quedó cancelada.{dinero}","en":"{negocio} did not see you on {dia} at {hora}: the booking was cancelled.{dinero}"}'),
  ('sal_cita_noatendio', 'tx', 'cit', true, 'sin_push', true, true, 'cliente', null, '{"es":"Tu cita quedó cancelada","en":"Your appointment was cancelled"}',
    '{"es":"La cita del {dia} a las {hora} quedó cancelada porque no te atendieron. Detalles en la app.","en":"Your {dia} appointment at {hora} was cancelled because you were not seen. Details in the app."}'),
  ('biz_cita_noatendio', 'biz', null, true, 'sin_push', true, false, 'negocio', 'citas', '{"es":"Una cita quedó cancelada","en":"A booking was cancelled"}',
    '{"es":"{cliente} dijo que no le atendieron el {dia} a las {hora}: la cita {num} quedó cancelada.{dinero}","en":"{cliente} said they were not seen on {dia} at {hora}: booking {num} was cancelled.{dinero}"}'),
  ('biz_sal_noatendio', 'biz', null, true, 'sin_push', true, true, 'negocio', 'citas', '{"es":"Una cita quedó cancelada","en":"An appointment was cancelled"}',
    '{"es":"La cita {num} quedó cancelada: dijeron que no se atendió a su hora.","en":"Appointment {num} was cancelled: we were told it did not take place at its time."}')
on conflict (key) do nothing;

select tolatino_privilegios();
commit;
