-- 23 dic · Devolver un boleto desde el equipo: quién lo paga. Una «cortesía» la paga To'Latino: el dinero vuelve a la persona, el boleto vale y al organizador no se
-- le descuenta nada. refunds.keep_transfer (0423: «la paga To'Latino») vale también en un cobro de boletos, solo si la pide el equipo, y el libro del organizador
-- (evt_liq_calc) ya no la resta. Si después esos boletos se devuelven o se anulan (el evento se canceló), su venta entera sale del organizador.
-- Con lo que ya había (sin cortesías), evt_liq_calc da lo mismo que en 0266; lo de Drive, igual que 0432. Compatible con la app anterior (nunca puso keep_transfer en boletos). Idempotente.
-- compatible: la app anterior nunca puso keep_transfer en un cobro de boletos: para ella refunds_conserva_drive y evt_liq_calc contestan lo mismo que antes.
begin;

create or replace function refunds_conserva_drive() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.keep_transfer and exists (select 1 from payments p join operations o on o.id = p.operation_id where p.id = new.payment_id and o.kind = 'tickets' and p.transfer_group is not null) then
    if new.initiated_by <> 'admin' or new.actor_id is null then
      raise exception 'boletos: la devolución que paga To''Latino la pide una persona del equipo' using errcode = '23514', hint = 'boletos_cortesia';
    end if;
    return new;
  end if;
  if new.keep_transfer and not exists (select 1 from payments p join drive_recoveries r on r.operation_id = p.operation_id and r.kind = 'reverse' where p.id = new.payment_id) then
    raise exception 'drive: una devolución que no toca lo del negocio solo va después del recobro de DoorDash' using errcode = '23514', hint = 'drive_conserva';
  end if;
  if not new.keep_transfer and exists (select 1 from payments p join drive_recoveries r on r.operation_id = p.operation_id and r.kind = 'reverse' where p.id = new.payment_id)
     and not exists (select 1 from drive_closures k join payments p on p.operation_id = k.operation_id
                      where p.id = new.payment_id and not k.keep_transfer and k.customer_refund_cents > 0 and new.idem_key = 'drive-dev-' || k.delivery_id || '-p' || p.id)
     and exists (select 1 from payments p where p.id = new.payment_id and p.transfer_group is null) then
    raise exception 'drive: después del recobro de DoorDash, la devolución al cliente la paga To''Latino y lo del negocio va aparte' using errcode = '23514', hint = 'drive_conserva';
  end if;
  return new;
end $$;

-- Unos boletos que se anulan cuando a su cobro ya no le quedaba nada por devolver (una cortesía por todo, algo devuelto desde Stripe, una disputa): su línea queda
-- sin devolución y en $0. Es la constancia de que esa venta se deshizo: el organizador no cobra por ellos. La app anterior nunca las escribe y no las ve (une por refund_id).
alter table ticket_refund_lines alter column refund_id drop not null;
alter table ticket_refund_lines drop constraint if exists ticket_refund_lines_sin_saldo;
alter table ticket_refund_lines add constraint ticket_refund_lines_sin_saldo check (refund_id is not null or (amount_cents = 0 and fee_kept_cents = 0)) not valid;
alter table ticket_refund_lines validate constraint ticket_refund_lines_sin_saldo;

-- El libro del organizador. Lo que se le resta no es «lo que volvió a la tarjeta» sino lo que se deshizo de SU venta: el precio de cada boleto o extra devuelto (menos el
-- cargo que se quedó To'Latino) y las devoluciones sin boletos que paga él. La cortesía (keep_transfer) no entra; si después esos boletos se devuelven o se anulan, su
-- precio entero sale de aquí, vuelva por donde vuelva el dinero: de una fecha cancelada el organizador recibe $0. Con una disputa perdida, de esa orden tampoco cobra.
create or replace function evt_liq_calc(fid bigint, out gross int, out fee int, out refunded int, out disputed int, out base int,
                                        out abiertas int, out pendientes int, out retenidos int, out vivos_cx int)
language sql stable security definer set search_path = public, pg_temp as $$
  with p as (
    select p.id, p.amount_cents as amt, p.fee_cents as fc, p.status, o.id as op, p.seq,
           exists (select 1 from event_dates d join events e on e.id = d.event_id where d.id = fid and (d.status = 'cancelled' or e.status = 'cancelled')) as cx
      from operations o join payments p on p.operation_id = o.id and p.kind = 'full' and p.transfer_group is not null
     where o.kind = 'tickets' and (o.details->>'event_date_id')::bigint = fid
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
         (select count(*)::int from tickets t join event_dates d on d.id = t.event_date_id join events e on e.id = d.event_id
           where t.event_date_id = fid and t.kind = 'paid' and t.status in ('valid', 'used') and (d.status = 'cancelled' or e.status = 'cancelled'))
    from f
$$;

-- Los avisos de lo que hizo el equipo: la persona y el organizador leen lo mismo ({que} lo arma lib/boletos-devolucion-equipo.ts, una sola función).
revoke execute on function refunds_conserva_drive() from public;
revoke execute on function evt_liq_calc(bigint) from public;
insert into notif_templates (key, grp, pref, sms, title, body) values
  ('bol_dev_equipo', 'tx', null, false, '{"es":"Tu devolución de {evento}","en":"Your refund for {evento}"}', '{"es":"{que} {dinero}","en":"{que} {dinero}"}'),
  ('evt_dev_equipo', 'biz', null, false, '{"es":"Devolución en la orden {num}","en":"Refund on order {num}"}', '{"es":"{evento}: {que}","en":"{evento}: {que}"}')
on conflict (key) do update set title = excluded.title, body = excluded.body where notif_templates.edited_by is null;

select tolatino_privilegios();
commit;
