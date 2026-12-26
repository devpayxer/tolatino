-- 23 dic · Devolver un boleto desde el equipo: quién lo paga. Una «cortesía» la paga To'Latino: el dinero vuelve a la persona, el boleto vale y al organizador no se
-- le descuenta nada. refunds.keep_transfer (0423: «la paga To'Latino») vale también en un cobro de boletos, solo si la pide el equipo, y el libro del organizador
-- (evt_tramo_calc, 1372) ya no la resta. Si después esos boletos se devuelven o se anulan (el evento se canceló), su venta entera sale del organizador.
-- Con lo que ya había (sin cortesías), la cuenta da lo mismo que en 0266; lo de Drive, igual que 0432. Compatible con la app anterior (nunca puso keep_transfer en boletos). Idempotente.
-- compatible: la app anterior nunca puso keep_transfer en un cobro de boletos: para ella refunds_conserva_drive contesta lo mismo que antes.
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

-- El libro del organizador (la cuenta que ya no resta lo que paga To'Latino) vive en la 1372: evt_tramo_calc y, sin tramo, evt_liq_calc.

-- Los avisos de lo que hizo el equipo: la persona y el organizador leen lo mismo ({que} lo arma lib/boletos-devolucion-equipo.ts, una sola función).
revoke execute on function refunds_conserva_drive() from public;
insert into notif_templates (key, grp, pref, sms, title, body) values
  ('bol_dev_equipo', 'tx', null, false, '{"es":"Tu devolución de {evento}","en":"Your refund for {evento}"}', '{"es":"{que} {dinero}","en":"{que} {dinero}"}'),
  ('evt_dev_equipo', 'biz', null, false, '{"es":"Devolución en la orden {num}","en":"Refund on order {num}"}', '{"es":"{evento}: {que}","en":"{evento}: {que}"}')
on conflict (key) do update set title = excluded.title, body = excluded.body where notif_templates.edited_by is null;

select tolatino_privilegios();
commit;
