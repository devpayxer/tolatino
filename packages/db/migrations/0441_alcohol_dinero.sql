-- 0441 · 9al-3 (decisión BQ, plan docs/diseno/plan/alcohol.md §3.4 y §5): el cobro de un pedido con alcohol sale A NOMBRE DEL NEGOCIO con licencia.
-- Stripe: el PaymentIntent con cargo destino de siempre (transfer_data.destination + application_fee_amount) lleva ADEMÁS on_behalf_of = la misma cuenta
-- conectada del negocio: el negocio queda como vendedor de registro (su nombre en el estado de cuenta del cliente, el cargo se liquida como suyo). Lo demás
-- (sin alcohol) sigue idéntico: sin on_behalf_of. Lo manda lib/pagos/pasarela.ts (retener, cobrarFuera) con `aNombreDe`; lo decide lib/cobros.ts.
--
-- (1) operations.alcohol: el pedido trae alguna línea con alcohol, congelado al crear. La MISMA definición que 0440 (9al-2, edad e ID; la escribe y la
--     congela ese encargo): aquí solo «if not exists» para que esta migración se sostenga sola. Sin 9al-5 nadie la enciende: todo pedido queda en false.
-- (2) payments.stripe_on_behalf_of (el on_behalf_of de Stripe; con «stripe_» como las demás columnas de Stripe del cobro, y como ellas nunca sale en
--     «Descargar mis datos»: NUNCA_SE_EXPORTA): la cuenta conectada a cuyo nombre salió el cobro; null en todo lo demás (lo de siempre). Formato acct_….
-- (3) sim_intents.on_behalf_of: el simulador del sandbox lo guarda igual que Stripe (guardián simuladorAislado; e2e de dinero con alcohol).
-- (4) payments_alcohol_obo (disparador diferido, al confirmar; relee la fila como quedó): un cobro de una operación con alcohol EXIGE stripe_on_behalf_of; el
--     primero = la cuenta de cobro del negocio de la operación (stripe_accounts), y todo cobro posterior del mismo pedido (extra por peso, renovación,
--     cobro fuera de sesión) = el del primero (un pedido no cambia de vendedor a mitad). Una operación SIN alcohol exige null: no se cambia quién vende lo
--     demás sin decisión del fundador. Diferido porque la renovación (lib/renovar-retencion.ts › cerrarNueva) inserta la fila nueva por el flujo de su
--     renta o estimado y, en la misma transacción, le pone el vendedor heredado de la vieja.
-- (5) operations_alcohol_vendedor: una operación que ya tiene cobros no cambia de «con alcohol» a «sin alcohol» ni al revés (sería cambiar de vendedor).
-- compatible: columnas nuevas (null / false); la app anterior inserta cobros sin nombrar stripe_on_behalf_of en operaciones sin alcohol (todas): pasan.
-- Volver atrás: drop trigger payments_alcohol_obo on payments; drop trigger operations_alcohol_vendedor on operations; las columnas quedan (nadie más las lee).
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

-- ════════════════════ (1) La operación sabe si lleva alcohol ════════════════════
alter table operations add column if not exists alcohol boolean not null default false;

-- ════════════════════ (2) El vendedor de registro del cobro ════════════════════
alter table payments add column if not exists stripe_on_behalf_of text;
alter table payments drop constraint if exists payments_on_behalf_of_formato;
alter table payments add constraint payments_on_behalf_of_formato check (stripe_on_behalf_of ~ '^acct_[A-Za-z0-9_-]{1,200}$') not valid;
alter table payments validate constraint payments_on_behalf_of_formato;

-- ════════════════════ (3) El simulador lo guarda como Stripe ════════════════════
alter table sim_intents add column if not exists on_behalf_of text;
alter table sim_intents drop constraint if exists sim_intents_on_behalf_of_formato;
alter table sim_intents add constraint sim_intents_on_behalf_of_formato check (on_behalf_of ~ '^acct_[A-Za-z0-9_-]{1,200}$') not valid;
alter table sim_intents validate constraint sim_intents_on_behalf_of_formato;

-- ════════════════════ (4) Con alcohol, a nombre del negocio; sin alcohol, nunca ════════════════════
-- Corre como su dueño (security definer, ruta fija): payments y stripe_accounts tienen RLS y la regla se cumple aunque quien escribe no vea la
-- cuenta del negocio. Falla cerrado: lo que no puede comprobar lo rechaza (nunca un «return null» antes de comprobar).
create or replace function payments_alcohol_obo() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare p record; alc boolean; biz text; cuenta text; previa text;
begin
  -- La fila como quedó (diferido: al confirmar), no la del momento del insert. Un cobro nunca se borra (estados): si no está, se rechaza.
  select x.id, x.operation_id, x.business_id, x.stripe_on_behalf_of into p from payments x where x.id = new.id;
  if not found then
    raise exception 'payments_alcohol_obo: el cobro % no se encontró al confirmar', new.id using errcode = '23514', hint = 'obo_sin_fila';
  end if;
  select o.alcohol, o.business_id into alc, biz from operations o where o.id = p.operation_id;
  if not coalesce(alc, false) then
    if p.stripe_on_behalf_of is not null then
      raise exception 'payments_alcohol_obo: el cobro % es de la operación % sin alcohol y no puede salir a nombre de %', p.id, p.operation_id, p.stripe_on_behalf_of
        using errcode = '23514', hint = 'obo_sin_alcohol';
    end if;
    return null;
  end if;
  if p.stripe_on_behalf_of is null then
    raise exception 'payments_alcohol_obo: el cobro % es de la operación % con alcohol y tiene que salir a nombre del negocio', p.id, p.operation_id
      using errcode = '23514', hint = 'obo_falta';
  end if;
  if p.business_id is distinct from biz then
    raise exception 'payments_alcohol_obo: el cobro % no es del negocio de la operación %', p.id, p.operation_id using errcode = '23514', hint = 'obo_otro_negocio';
  end if;
  -- El vendedor del primer cobro del pedido manda en los demás; el primero, la cuenta de cobro del negocio.
  select x.stripe_on_behalf_of into previa from payments x where x.operation_id = p.operation_id and x.id < p.id and x.stripe_on_behalf_of is not null order by x.id limit 1;
  if previa is null then
    select a.stripe_account_id into cuenta from stripe_accounts a where a.business_id = biz;
    if p.stripe_on_behalf_of is distinct from cuenta then
      raise exception 'payments_alcohol_obo: el cobro % sale a nombre de % y la cuenta de cobro del negocio % es %', p.id, p.stripe_on_behalf_of, biz, coalesce(cuenta, '(ninguna)')
        using errcode = '23514', hint = 'obo_otra_cuenta';
    end if;
  elsif p.stripe_on_behalf_of <> previa then
    raise exception 'payments_alcohol_obo: el pedido % salió a nombre de % y el cobro % no puede cambiarlo a %', p.operation_id, previa, p.id, p.stripe_on_behalf_of
      using errcode = '23514', hint = 'obo_cambia';
  end if;
  return null;
end $$;
drop trigger if exists payments_alcohol_obo on payments;
create constraint trigger payments_alcohol_obo after insert or update of stripe_on_behalf_of, operation_id, business_id on payments
  deferrable initially deferred for each row execute function payments_alcohol_obo();

-- ════════════════════ (5) Con cobros, la operación no cambia de vendedor ════════════════════
create or replace function operations_alcohol_vendedor() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.alcohol is distinct from old.alcohol and exists (select 1 from payments p where p.operation_id = new.id) then
    raise exception 'operations_alcohol_vendedor: la operación % ya tiene cobros y no cambia de «con alcohol» (vendedor)', new.id using errcode = '23514', hint = 'obo_cambia';
  end if;
  return new;
end $$;
drop trigger if exists operations_alcohol_vendedor on operations;
create trigger operations_alcohol_vendedor before update of alcohol on operations for each row execute function operations_alcohol_vendedor();

-- Solo las disparan sus tablas: nadie las ejecuta suelto (security definer).
revoke execute on function payments_alcohol_obo(), operations_alcohol_vendedor() from public;

select tolatino_privilegios();

commit;
