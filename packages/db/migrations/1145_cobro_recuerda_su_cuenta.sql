-- 1145 · Cada cobro recuerda la cuenta de cobro con la que se hizo (24 dic, con la 1144): la pone la base al nacer y no cambia. Sus devoluciones, renovaciones y extras siguen con ella.
-- compatible: el código anterior no lee la columna; el disparador la llena para él. Se puede correr dos veces.
begin;
set local lock_timeout = '5s'; set local statement_timeout = '5min';
create or replace function payments_cuenta() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if tg_op = 'UPDATE' then
    if old.cuenta_cobro is not null then new.cuenta_cobro := old.cuenta_cobro; end if;
    return new;
  end if;
  if new.cuenta_cobro is not null or new.method <> 'card' or new.transfer_group is not null or new.stripe_payment_intent is null then return new; end if;
  new.cuenta_cobro := coalesce(
    (select p.cuenta_cobro from payments p where p.id = new.renewed_from),
    (select c.destination from card_attempts c where c.payment_intent = new.stripe_payment_intent and c.destination is not null order by c.id desc limit 1),
    (select o.destination from offsession_charges o where o.stripe_pi = new.stripe_payment_intent order by o.id desc limit 1),
    operacion_cuenta_cobro(new.operation_id),
    (select a.stripe_account_id from stripe_accounts a where a.business_id = new.business_id),
    (select h.stripe_account_id from stripe_accounts_past h where h.business_id = new.business_id order by h.until_at desc, h.id desc limit 1));
  return new;
end $$;
drop trigger if exists payments_cuenta on payments;
create trigger payments_cuenta before insert or update of cuenta_cobro on payments for each row execute function payments_cuenta();
-- La de una operación: la de su primer cobro con tarjeta (extras, días tarde, lo que DoorDash devuelve). Nula: no tiene, o la cobró la cuenta propia de una silla.
create or replace function operacion_cuenta_cobro(p_op bigint) returns text language sql stable security definer set search_path = public, pg_temp as $$
  select p.cuenta_cobro from payments p where p.operation_id = p_op and (exists (select 1 from stripe_accounts a where a.stripe_account_id = p.cuenta_cobro) or exists (select 1 from stripe_accounts_past h where h.stripe_account_id = p.cuenta_cobro)) order by p.id limit 1
$$;
-- Lo de antes: la cuenta viva es la única que el negocio ha tenido.
update payments p set cuenta_cobro = a.stripe_account_id from stripe_accounts a where a.business_id = p.business_id and p.cuenta_cobro is null and p.method = 'card' and p.transfer_group is null and p.stripe_payment_intent is not null;
comment on column payments.cuenta_cobro is 'La cuenta de cobro que recibió este cobro. No cambia. Nula: efectivo, o boletos (los cobra la plataforma y se liquidan aparte).';
revoke execute on function payments_cuenta(), operacion_cuenta_cobro(bigint) from public;
grant execute on function operacion_cuenta_cobro(bigint) to tolatino_app;
select tolatino_privilegios();
commit;
