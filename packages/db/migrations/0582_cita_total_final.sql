-- 0582 · 22 dic · El total final de una cita y cómo se pagó en persona (D4 y D5 de docs/diseno/plan/citas-dinero-salidas.md; dinero).
--   · cita_total_final(cita): la ÚNICA cuenta del total final y su impuesto. Es la del estimado (lib/estimados.ts dineroDe): lo reservado que cuenta, menos lo que se descuenta
--     si el cliente aprobó algo, más cada línea aprobada en lo final. El impuesto de una línea que bajó baja en la misma proporción. Sin estimado, lo reservado.
--     Nunca menos que el depósito cobrado: lo que se queda el negocio cuando no se aprueba nada, o se aprueba menos (el mismo piso que Belleza, finalMalo).
--     La usan cerrarCita (apps/web/lib/cita-cierre.ts), que lo escribe al cerrar, y la corrección de abajo. subtotal_cents no se toca: es la base del estimado.
--   · cita_deposito(cita): el depósito cobrado, menos lo devuelto hasta el cierre (abierta, hasta ahora). Lo devuelto antes de cerrar queda en details.depDev, que pone cerrarCita: una
--     devolución hecha en Stripe no deja fila en refunds. Lee payments (con RLS) como su dueño y devuelve solo ese número. Solo la app la puede llamar.
--   · cita_en_persona(cita): lo que queda por pagarle al negocio fuera de la app en una cita ya cerrada: el total menos lo que se cobró (o se está cobrando) con tarjeta en la app.
--     Una devolución de después del cierre no lo sube. Lee payments (con RLS) como su dueño y devuelve
--     solo ese número; quien la llama ya comprobó que la cita es suya. Solo la app la puede llamar.
--   · operations.local_paid y local_paid_at: cómo dijo el negocio que le pagaron. Es un dato, no un cobro: no crea pagos ni comisión. Quién lo marcó queda en operation_events.
--   · Corrige las citas de Auto y Hogar ya terminadas (nunca «no había nadie»): su total seguía siendo el de la reserva.
--
-- compatible: dos columnas nulas y dos funciones nuevas; la app anterior no las lee. El total corregido lo lee igual que antes. Una cita que la app anterior cierre mientras cambia la
--   versión queda con el total de la reserva: volver a correr el update de abajo la corrige (repetirlo no cambia nada más).
-- Vuelta atrás: total_cents = subtotal_cents y tax_cents = 0 en las citas de Auto y Hogar terminadas (al reservar, el total es el subtotal). Las columnas y las funciones pueden quedarse.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '2min';

create or replace function cita_deposito(p_op bigint) returns integer language sql stable security definer set search_path = public, pg_temp as $$
  select greatest(0, coalesce(sum(p.amount_cents - case when o.done_at is null then p.refunded_cents
             else coalesce((o.details->>'depDev')::int, (select sum(r.amount_cents) from refunds r where r.payment_id = p.id and r.status = 'done' and r.done_at < o.done_at), 0) end), 0))::integer
    from operations o join payments p on p.operation_id = o.id and p.kind = 'deposit' and p.status in ('captured', 'partially_refunded', 'refunded')
   where o.id = p_op and o.kind = 'appointment'
$$;

create or replace function cita_total_final(p_op bigint) returns table (total integer, tax integer) language sql stable set search_path = public, pg_temp as $$
  with e as (select x.id, x.base_cents, x.credit_cents from estimates x where x.operation_id = p_op and x.status <> 'superseded' order by x.version desc limit 1),
       l as (select coalesce(sum(coalesce(x.final_cents, x.line_total_cents)), 0) as fin, coalesce(bool_or(not x.is_extra), false) as aprobo,
                    coalesce(sum(case when x.line_total_cents > 0 then round(x.tax_cents::numeric * coalesce(x.final_cents, x.line_total_cents) / x.line_total_cents) else 0 end), 0) as imp
               from estimate_lines x where x.operation_id = p_op and x.decision = 'ok' and (x.is_extra or x.estimate_id = (select e.id from e)))
  select greatest(coalesce(e.base_cents, o.subtotal_cents) - case when l.aprobo then coalesce(e.credit_cents, 0) else 0 end + l.fin, cita_deposito(o.id))::integer, l.imp::integer
    from operations o cross join l left join e on true where o.id = p_op
$$;

create or replace function cita_en_persona(p_op bigint) returns integer language sql stable security definer set search_path = public, pg_temp as $$
  select greatest(0, o.total_cents - cita_deposito(o.id) - coalesce((
      select sum(case when p.kind in ('estimate', 'extra') and p.status in ('captured', 'partially_refunded', 'refunded') then p.amount_cents
                      when p.kind in ('estimate', 'extra') and p.status = 'held' then coalesce(p.capture_target_cents, 0)
                      else 0 end)
        from payments p where p.operation_id = o.id), 0))::integer
    from operations o where o.id = p_op and o.kind = 'appointment' and o.status = 'done' and o.status_detail = 'done'
$$;

revoke execute on function cita_deposito(bigint) from public;
grant execute on function cita_deposito(bigint) to tolatino_app;
revoke execute on function cita_en_persona(bigint) from public;
grant execute on function cita_en_persona(bigint) to tolatino_app;

update operations o
   set total_cents = t.total, tax_cents = t.tax, updated_at = now(),
       details = case when o.details->>'desde' = 'true' then jsonb_set(o.details, '{desde}', 'false'::jsonb) else o.details end
  from (select x.id, f.total, f.tax from operations x cross join lateral cita_total_final(x.id) f
         where x.kind = 'appointment' and x.status = 'done' and x.status_detail = 'done' and x.details->>'rubro' in ('auto', 'hogar')) t
 where o.id = t.id and (o.total_cents <> t.total or o.tax_cents <> t.tax or o.details->>'desde' = 'true');

-- Al final, justo antes del commit: el candado de la tabla dura lo mínimo. «not valid» basta: las columnas nacen vacías y toda fila que se escriba se comprueba.
alter table operations add column if not exists local_paid text;
alter table operations add column if not exists local_paid_at timestamptz;
alter table operations drop constraint if exists operations_local_paid_check;
alter table operations add constraint operations_local_paid_check check (
  (local_paid is null) = (local_paid_at is null)
  and (local_paid is null or (local_paid in ('cash', 'card', 'other', 'unpaid') and kind = 'appointment'))) not valid;

commit;
