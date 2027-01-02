-- 1519 · 2 ene · De quién es lo que ya terminó: de quien tenía el negocio cuando terminó. Lo que sigue vivo, de quien lo tiene hoy.
-- compatible: dos funciones nuevas que el código de antes no llama. Repetible. Vuelta atrás: el código de antes y `drop function operacion_cerrada_por_otro(bigint), antes_del_dueno(text, timestamptz)`.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

-- ¿Ese momento es de otra persona que tuvo el negocio? Sin fecha, no; sin saber quién lo tenía, sí.
create or replace function antes_del_dueno(p_negocio text, p_at timestamptz) returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select p_at is not null and negocio_tuvo_otro_dueno(p_negocio) and coalesce(negocio_dueno_al(p_negocio, p_at) <> negocio_dueno_al(p_negocio, now()), true)
$$;
-- Una operación terminada con otra persona al frente. Sigue siendo de quien está hoy: la que espera algo suyo (una renta con algo por decidir, una mesa por aclarar), el boleto de una fecha que no
-- ha pasado (hay que recibir a esa gente) y las citas de un consultorio (la historia del paciente se queda con el consultorio).
create or replace function operacion_cerrada_por_otro(p_op bigint) returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select case when o.kind = 'tickets' then antes_del_dueno(o.business_id, (select max(d.ends_at) from tickets t join event_dates d on d.id = t.event_date_id where t.operation_id = o.id))
              else o.status in ('done', 'cancelled', 'declined', 'expired') and coalesce(o.status_detail, '') <> 'por_aclarar' and not (o.kind = 'appointment' and coalesce(o.details->>'rubro', '') = 'salud')
                   and antes_del_dueno(o.business_id, coalesce(o.done_at, o.cancelled_at, case when o.status_detail = 'sinmarcar' then o.scheduled_at end, o.answered_at, o.respond_by, o.sent_at))
                   and not exists (select 1 from rentals r where r.operation_id = o.id and (coalesce(r.late_status in ('asked', 'disputed'), false) or coalesce(r.damage_status in ('asked', 'disputed'), false) or coalesce(r.gap_cents > 0 and r.gap_decided_cents is null, false)
                                      or (r.settle_cents is null and (coalesce(r.late_status = 'accepted', false) or coalesce(r.gap_decided_cents, 0) > 0 or coalesce(r.damage_status = 'accepted', false))))) end
    from operations o where o.id = p_op
$$;
revoke execute on function antes_del_dueno(text, timestamptz) from public;
revoke execute on function operacion_cerrada_por_otro(bigint) from public;
grant execute on function antes_del_dueno(text, timestamptz) to tolatino_app;
grant execute on function operacion_cerrada_por_otro(bigint) to tolatino_app;
select tolatino_privilegios();
commit;
