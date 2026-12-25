-- Seguridad · S-114 · El cargo de «Cobrar ahora» que hicimos esperar vuelve solo si el dinero no salió, y eso lo exige la base:
-- · sin transferencia anotada; y
-- · si alguna vez se intentó mandar, con la última consulta a la pasarela (gateway_checks) en «no_hallado», hecha una hora o más después del último toque al pago
--   (cada intento toca su fila: updated_at): nada que estuviera en vuelo llega después.
-- compatible: no cambia tablas. La app anterior sigue devolviendo el cargo del que nunca se intentó mandar; en los demás la base lo deja sin devolver, sin error (su pago
-- espera y su alerta sale igual).
begin;
set local lock_timeout = '5s';
create or replace function driver_cargo_puede_volver(pago bigint) returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce((select p.transfer_id is null and (p.sent_at is null or coalesce((
      select g.result = 'no_hallado' and g.at >= p.updated_at + interval '1 hour' from gateway_checks g
       where g.subject_kind = 'driver_payouts' and g.subject_id = p.id order by g.at desc, g.id desc limit 1), false))
    from driver_payouts p where p.id = pago), false)
$$;
revoke execute on function driver_cargo_puede_volver(bigint) from public;
grant execute on function driver_cargo_puede_volver(bigint) to tolatino_app;

-- 1350, con esa condición.
create or replace function driver_payouts_cargo_vuelve() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if tg_when = 'AFTER' then
    perform set_config('tl.pago_repartidor', '1', true);
    insert into driver_ledger (user_id, city_id, kind, amount_cents, payout_id, idempotency_key) values (new.user_id, new.city_id, 'cashout_fee_back', new.fee_cents, new.id, 'cargo-vuelve:' || new.id);
    perform set_config('tl.pago_repartidor', '', true);
    return null;
  end if;
  if tg_op = 'INSERT' then new.fee_waived_at := null; return new; end if;
  if new.fee_waived_at is distinct from old.fee_waived_at then
    if old.fee_waived_at is not null or old.status <> 'created' or new.status <> 'created' then raise exception 'driver_payouts: el cargo vuelve una vez, antes de que el pago salga'; end if;
    -- Solo el que hicimos esperar nosotros: sus pagos en pausa o en revisión ahora mismo.
    if not exists (select 1 from driver_stripe_accounts a where a.user_id = new.user_id and a.payouts_paused)
       and not exists (select 1 from driver_pay_holds h where h.user_id = new.user_id and h.released_at is null) then raise exception 'driver_payouts: el cargo solo vuelve si sus pagos están en pausa o en revisión'; end if;
    -- (1383) y solo si el dinero no salió: la fila guardada todavía es la de antes.
    if not driver_cargo_puede_volver(old.id) or new.transfer_id is not null then new.fee_waived_at := null; return new; end if;
    new.fee_waived_at := now();
  end if;
  return new;
end $$;
revoke execute on function driver_payouts_cargo_vuelve() from public;
select tolatino_privilegios();
commit;
