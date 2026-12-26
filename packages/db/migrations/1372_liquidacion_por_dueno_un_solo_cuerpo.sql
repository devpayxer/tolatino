-- 1372 · 24 dic · La liquidación de un evento, un solo cuerpo. La 1267 (quién paga cada devolución de un boleto y qué fecha cuenta como cancelada) y la 1247 (cada venta es de quien era el
-- dueño al hacerse) escribían la misma cuenta por separado: el total salía de una y lo que se paga a cada dueño, de la otra. Desde aquí la cuenta vive solo en evt_tramo_calc, con las dos
-- reglas, y evt_liq_calc es la misma sin tramo. Cada orden cae en un tramo y solo en uno: las partes suman siempre la fecha entera, y en cada una bruto = comisión + devuelto + disputado + neto.
-- Va después de la 1267, la 1332 y la 1333. Quien cambie esta cuenta, la cambia aquí o en una posterior, y en evt_tramo_calc (guardián liquidacionUnaSola).
-- compatible: mismas firmas; sin cambio de dueño da lo mismo que la 1267, y sin devoluciones pagadas por To'Latino, lo mismo que la 1247. Repetible.
-- Vuelta atrás: volver a crear evt_tramo_calc como en la 1247 y evt_liq_calc como en la 1267.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

create or replace function evt_tramo_calc(fid bigint, p_tramo bigint, out gross int, out fee int, out refunded int, out disputed int, out base int,
                                        out abiertas int, out pendientes int, out retenidos int, out vivos_cx int)
language sql stable security definer set search_path = public, pg_temp as $$
  with p as (
    select p.id, p.amount_cents as amt, p.fee_cents as fc, p.status, o.id as op, p.seq,
           exists (select 1 from event_dates d where d.id = fid and d.status = 'cancelled') as cx
      from operations o join payments p on p.operation_id = o.id and p.kind = 'full' and p.transfer_group is not null
     where o.kind = 'tickets' and (o.details->>'event_date_id')::bigint = fid and (p_tramo is null or evt_tramo(o.business_id, o.sent_at) = p_tramo)
  ), viva as (
    select r.id, r.payment_id, r.amount_cents, r.keep_transfer, r.lines_of from refunds r join p on p.id = r.payment_id
     where (r.status in ('pending', 'done') or (r.status = 'failed' and r.outside_at is not null))
  ), linea as (
    select l.refund_id, l.operation_id, greatest(0, coalesce(t.price_cents, n.line_total_cents, 0) - l.fee_kept_cents) as venta, l.fee_waived_cents as cede
      from ticket_refund_lines l join p on p.op = l.operation_id left join tickets t on t.id = l.ticket_id left join operation_lines n on n.id = l.line_id
     where p.seq = (select min(z.seq) from p z where z.op = p.op)
  ), x as (
    select p.amt, p.fc, p.cx and p.seq > (select min(z.seq) from p z where z.op = p.op) as sobra,
           coalesce((select sum(l.venta) from linea l join refunds r on r.id = l.refund_id
                      where r.payment_id = p.id and exists (select 1 from viva v where v.id = r.id or v.lines_of = r.id)), 0) as boletos,
           coalesce((select sum(v.amount_cents) from viva v where v.payment_id = p.id and not v.keep_transfer and v.lines_of is null
                        and not exists (select 1 from ticket_refund_lines l where l.refund_id = v.id)), 0) as sueltas,
           coalesce((select sum(v.amount_cents) from viva v where v.payment_id = p.id and v.keep_transfer), 0) as nuestro,
           coalesce((select sum(l.venta) from linea l where l.operation_id = p.op and l.refund_id is null), 0) as sin_saldo,
           coalesce((select sum(l.fee_waived_cents) from ticket_refund_lines l join refunds r on r.id = l.refund_id
                      where l.operation_id = p.op and r.status in ('pending', 'done')), 0)
           + coalesce((select sum(l.fee_waived_cents) from ticket_refund_lines l join refunds r on r.id = l.refund_id
                      where l.operation_id = p.op and r.status = 'failed'
                        and (r.outside_at is not null
                             or exists (select 1 from refunds y where y.lines_of = r.id and (y.status in ('pending', 'done') or (y.status = 'failed' and y.outside_at is not null))))), 0)
           + coalesce((select sum(l.cede) from linea l where l.operation_id = p.op and l.refund_id is null), 0) as waived,
           coalesce((select sum(d.amount_cents) from disputes d where d.payment_id = p.id and d.status in ('lost', 'accepted')), 0) as lost
      from p where p.status in ('captured', 'partially_refunded', 'refunded')
  ), w as (
    select x.*, least(amt, boletos + sueltas) as dev0 from x
  ), z as (
    -- Una disputa perdida se lleva el cobro: la cortesía que hubo antes no se convierte en dinero del organizador.
    select w.*, least(case when lost > 0 then lost + nuestro else 0 end, amt - dev0) as lost2 from w
  ), y as (
    select amt, lost2, dev0 + least(case when sobra then amt else sin_saldo end, amt - dev0 - lost2) as dev, fc, waived, lost from z
  ), f as (
    select amt, dev, lost2, case when lost > 0 then 0 else least(greatest(0, fc - waived), greatest(0, amt - dev)) end as fee2 from y
  )
  select coalesce(sum(amt), 0)::int, coalesce(sum(fee2), 0)::int, coalesce(sum(dev), 0)::int, coalesce(sum(lost2), 0)::int,
         coalesce(sum(greatest(0, amt - dev - lost2 - fee2)), 0)::int,
         (select count(*)::int from disputes d join p on p.id = d.payment_id where d.status in ('needs_response', 'under_review')),
         (select count(*)::int from refunds r join p on p.id = r.payment_id where r.status = 'pending'),
         (select count(*)::int from p where p.status = 'held'),
         (select count(*)::int from tickets t join operations o on o.id = t.operation_id join event_dates d on d.id = t.event_date_id join events e on e.id = d.event_id
           where t.event_date_id = fid and t.kind = 'paid' and t.status in ('valid', 'used') and d.status = 'cancelled' and (p_tramo is null or evt_tramo(o.business_id, o.sent_at) = p_tramo))
    from f
$$;

create or replace function evt_liq_calc(fid bigint, out gross int, out fee int, out refunded int, out disputed int, out base int,
                                        out abiertas int, out pendientes int, out retenidos int, out vivos_cx int)
language sql stable security definer set search_path = public, pg_temp as $$
  select * from evt_tramo_calc(fid, null::bigint)
$$;
revoke execute on function evt_liq_calc(bigint), evt_tramo_calc(bigint, bigint) from public;
grant execute on function evt_liq_calc(bigint), evt_tramo_calc(bigint, bigint) to tolatino_app;
select tolatino_privilegios();
commit;
