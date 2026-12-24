-- 1144 · Una cuenta de cobro por dueño (24 dic) · Al cambiar de dueño, la cuenta de cobro del anterior deja de recibir cobros nuevos y queda guardada; el nuevo conecta la suya.
-- Mientras no la conecte, el negocio sigue a la vista y no cobra con tarjeta (lo mismo que un negocio que nunca conectó). Cada cobro recuerda la cuenta con la que se hizo
-- (payments.cuenta_cobro): sus devoluciones, renovaciones, extras y liquidaciones siguen con ella. Lo hace la base al cambiar businesses.owner_user_id: ningún camino se la salta.
-- compatible: el código anterior sigue leyendo stripe_accounts igual; columnas nuevas con valor por defecto o nulas. Se puede correr dos veces.
begin;
set local lock_timeout = '5s'; set local statement_timeout = '2min';

-- (1) De quién es la cuenta viva
alter table stripe_accounts add column if not exists owner_user_id uuid references users(id) on delete set null;
update stripe_accounts a set owner_user_id = b.owner_user_id from businesses b where b.id = a.business_id and a.owner_user_id is null and b.owner_user_id is not null;

-- (2) Las anteriores: solo las ven el equipo y el sistema (el dueño nuevo no ve la cuenta ni el banco del anterior)
create table if not exists stripe_accounts_past (
  id bigint generated always as identity primary key,
  business_id text not null references businesses(id),
  stripe_account_id text not null,
  owner_user_id uuid references users(id),
  status text not null,
  charges_enabled boolean not null,
  payouts_enabled boolean not null,
  requirements jsonb not null default '[]'::jsonb,
  bank_last4 text check (bank_last4 ~ '^[0-9]{4}$'),
  payouts_paused boolean not null,
  paused_reason text check (char_length(paused_reason) <= 300),
  paused_at timestamptz,
  paused_by uuid references users(id),
  payouts_sync_at timestamptz,
  simulated boolean not null,
  from_at timestamptz not null,
  until_at timestamptz not null default now(),
  restored_at timestamptz,
  updated_at timestamptz not null default now()
);
create unique index if not exists stripe_accounts_past_cuenta on stripe_accounts_past (stripe_account_id) where restored_at is null;
create index if not exists stripe_accounts_past_negocio on stripe_accounts_past (business_id, until_at desc);
create index if not exists stripe_accounts_past_sync on stripe_accounts_past (payouts_sync_at) where payouts_sync_at is not null;
comment on table stripe_accounts_past is 'Las cuentas de cobro que tuvo un negocio con dueños anteriores (hasta until_at). Lo cobrado en su tiempo sigue siendo de ellas. restored_at: volvió con su dueño. Nada se borra.';
alter table stripe_accounts_past enable row level security;
alter table stripe_accounts_past force row level security;
drop policy if exists acceso on stripe_accounts_past;
create policy acceso on stripe_accounts_past to tolatino_app using ((select acceso_ve_todo())) with check ((select acceso_ve_todo()));
create or replace function stripe_accounts_past_no_borra() returns trigger language plpgsql as $$ begin raise exception 'una cuenta de cobro anterior no se borra'; end $$;
drop trigger if exists stripe_accounts_past_no_borra on stripe_accounts_past;
create trigger stripe_accounts_past_no_borra before delete on stripe_accounts_past for each row execute function stripe_accounts_past_no_borra();

-- (2b) Quién era el dueño y hasta cuándo, tenga o no cuenta: los boletos de una fecha son de quien era el dueño cuando terminó.
create table if not exists business_owner_changes (
  id bigint generated always as identity primary key,
  business_id text not null references businesses(id),
  from_owner uuid not null references users(id),
  to_owner uuid not null references users(id),
  at timestamptz not null default now()
);
create index if not exists business_owner_changes_negocio on business_owner_changes (business_id, at desc);
comment on table business_owner_changes is 'Cada cambio de dueño de un negocio (lo escribe la base; solo inserción). Con esto se sabe de quién son los boletos de una fecha ya terminada.';
alter table business_owner_changes enable row level security;
alter table business_owner_changes force row level security;
drop policy if exists acceso on business_owner_changes;
create policy acceso on business_owner_changes to tolatino_app using ((select acceso_ve_todo())) with check ((select acceso_ve_todo()));
create or replace function business_owner_changes_fija() returns trigger language plpgsql as $$ begin raise exception 'el historial de dueños es solo de inserción'; end $$;
drop trigger if exists business_owner_changes_fija on business_owner_changes;
create trigger business_owner_changes_fija before update or delete on business_owner_changes for each row execute function business_owner_changes_fija();
create or replace function negocio_cambio_de_dueno(p_negocio text) returns timestamptz language sql stable security definer set search_path = public, pg_temp as $$
  select max(o.at) from business_owner_changes o where o.business_id = p_negocio
$$;
-- ¿Esta cuenta es de un dueño anterior de este negocio? (sí o no: no dice de quién)
create or replace function cuenta_de_dueno_anterior(p_negocio text, p_cuenta text) returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from stripe_accounts_past p where p.business_id = p_negocio and p.stripe_account_id = p_cuenta and p.restored_at is null)
$$;
-- ¿Puede cobrar esta cuenta de un negocio (la de hoy o una anterior)?
create or replace function cuenta_cobra(p_cuenta text) returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from stripe_accounts a where a.stripe_account_id = p_cuenta and a.charges_enabled) or exists (select 1 from stripe_accounts_past p where p.stripe_account_id = p_cuenta and p.restored_at is null and p.charges_enabled)
$$;

-- (3) Cambiar de dueño: la cuenta viva pasa a las anteriores; si quien llega ya tuvo la suya en este negocio, vuelve la suya.
create or replace function negocio_cambia_cuenta() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare a stripe_accounts; v stripe_accounts_past;
begin
  if new.owner_user_id is null or new.owner_user_id is not distinct from old.owner_user_id then return null; end if;
  if old.owner_user_id is not null and cuenta_que_queda(old.owner_user_id) <> cuenta_que_queda(new.owner_user_id) then
    insert into business_owner_changes (business_id, from_owner, to_owner) values (new.id, old.owner_user_id, new.owner_user_id);
  end if;
  select * into a from stripe_accounts where business_id = new.id for update;
  if found then
    -- La misma persona (también si juntó sus dos cuentas de To'Latino) sigue con la suya. Una cuenta de la que no se sabe el dueño no es de quien llega: se guarda.
    if cuenta_que_queda(a.owner_user_id) = cuenta_que_queda(new.owner_user_id) then
      update stripe_accounts set owner_user_id = new.owner_user_id where business_id = new.id;
      return null;
    end if;
    insert into stripe_accounts_past (business_id, stripe_account_id, owner_user_id, status, charges_enabled, payouts_enabled, requirements, bank_last4, payouts_paused, paused_reason, paused_at, paused_by, payouts_sync_at, simulated, from_at)
    values (a.business_id, a.stripe_account_id, a.owner_user_id, a.status, a.charges_enabled, a.payouts_enabled, a.requirements, a.bank_last4, a.payouts_paused, a.paused_reason, a.paused_at, a.paused_by, a.payouts_sync_at, a.simulated, a.created_at);
    delete from stripe_accounts where business_id = new.id;
  end if;
  update stripe_accounts_past set restored_at = now(), updated_at = now() where id = (select p.id from stripe_accounts_past p where p.business_id = new.id and cuenta_que_queda(p.owner_user_id) = cuenta_que_queda(new.owner_user_id) and p.restored_at is null order by p.until_at desc, p.id desc limit 1) returning * into v;
  if v.id is not null then
    insert into stripe_accounts (business_id, stripe_account_id, owner_user_id, status, charges_enabled, payouts_enabled, requirements, bank_last4, payouts_paused, paused_reason, paused_at, paused_by, payouts_sync_at, simulated)
    values (v.business_id, v.stripe_account_id, new.owner_user_id, v.status, v.charges_enabled, v.payouts_enabled, v.requirements, v.bank_last4, v.payouts_paused, v.paused_reason, v.paused_at, v.paused_by, v.payouts_sync_at, v.simulated);
  end if;
  return null;
end $$;
drop trigger if exists negocio_cambia_cuenta on businesses;
create trigger negocio_cambia_cuenta after update of owner_user_id on businesses for each row execute function negocio_cambia_cuenta();

-- (4) La cuenta nueva: de su dueño de hoy, y si el equipo tenía en pausa los pagos del negocio, nace en pausa (cambiar de dueño no la quita).
create or replace function stripe_accounts_nace() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare p stripe_accounts_past;
begin
  if new.owner_user_id is null then select b.owner_user_id into new.owner_user_id from businesses b where b.id = new.business_id; end if;
  select * into p from stripe_accounts_past x where x.business_id = new.business_id order by x.until_at desc, x.id desc limit 1;
  if found and p.payouts_paused and p.restored_at is null and not new.payouts_paused then
    new.payouts_paused := true; new.paused_reason := 'En revisión tras el cambio de dueño'; new.paused_at := now(); new.payouts_sync_at := now();
  end if;
  return new;
end $$;
drop trigger if exists stripe_accounts_nace on stripe_accounts;
create trigger stripe_accounts_nace before insert on stripe_accounts for each row execute function stripe_accounts_nace();

-- La clave con la que se crea la cuenta en la pasarela: la primera, el negocio; después de un cambio, otra por dueño (la pasarela devolvería la del anterior).
create or replace function cuenta_cobro_clave(p_negocio text) returns table (clave text, dueno uuid, anterior boolean) language sql stable security definer set search_path = public, pg_temp as $$
  select b.id || case when h.n > 0 then '-' || left(md5(b.id || ':' || coalesce(b.owner_user_id::text, '') || ':' || h.n), 10) else '' end, b.owner_user_id, h.n > 0
    from businesses b cross join lateral (select count(*)::int as n from stripe_accounts_past p where p.business_id = b.id) h where b.id = p_negocio
$$;

-- El aviso de «falta tu cuenta» y lo derivado se rehacen también al quitarse la cuenta.
create or replace function cuenta_rehace_tarjeta() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if tg_op = 'UPDATE' and new.charges_enabled is not distinct from old.charges_enabled then return null; end if;
  update insc_settings set derived_on = null where business_id = coalesce(new.business_id, old.business_id);
  return null;
end $$;
drop trigger if exists cuenta_rehace_tarjeta on stripe_accounts;
create trigger cuenta_rehace_tarjeta after insert or delete or update of charges_enabled on stripe_accounts for each row execute function cuenta_rehace_tarjeta();

-- (5) Cada cobro recuerda su cuenta
alter table card_attempts add column if not exists destination text check (destination ~ '^acct_[A-Za-z0-9_-]{1,200}$');
create index if not exists card_attempts_pi_idx on card_attempts (payment_intent) where payment_intent is not null;
create index if not exists offsession_charges_pi_idx on offsession_charges (stripe_pi) where stripe_pi is not null;
-- payments.cuenta_cobro se añade al final (tabla grande) y la 1145 la llena y la cuida.

-- (6) Eventos: la fecha que terminó con el dueño anterior se le liquida a él; la que termina después, al nuevo.
create or replace function evt_liq_cuenta(fid bigint) returns table (stripe_account_id text, payouts_enabled boolean, payouts_paused boolean) language sql stable security definer set search_path = public, pg_temp as $$
  with d as (select e.business_id as biz, x.ends_at from event_dates x join events e on e.id = x.event_id where x.id = fid),
       h as (select o.from_owner as uid from business_owner_changes o, d where o.business_id = d.biz and o.at >= d.ends_at order by o.at, o.id limit 1),
       k as (select a.stripe_account_id, a.payouts_enabled, a.payouts_paused, 0 as n, a.created_at as t from d join stripe_accounts a on a.business_id = d.biz
              where not exists (select 1 from h) or cuenta_que_queda(a.owner_user_id) = (select cuenta_que_queda(h.uid) from h)
             union all
             select p.stripe_account_id, p.payouts_enabled, p.payouts_paused, 1, p.until_at from d join stripe_accounts_past p on p.business_id = d.biz join h on cuenta_que_queda(p.owner_user_id) = cuenta_que_queda(h.uid) where p.restored_at is null)
  select k.stripe_account_id, k.payouts_enabled, k.payouts_paused from k order by k.n, k.t desc limit 1
$$;
-- ¿El dinero de esta fecha es del dueño de hoy? El panel solo enseña esas; el equipo, todas.
create or replace function evt_liq_de_hoy(fid bigint) returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce((select cuenta_que_queda(o.from_owner) = cuenta_que_queda(b.owner_user_id) from event_dates x join events e on e.id = x.event_id join businesses b on b.id = e.business_id
                     join business_owner_changes o on o.business_id = b.id and o.at >= x.ends_at where x.id = fid order by o.at, o.id limit 1), true)
$$;
-- Lo que debe un organizador es de SU cuenta: el nuevo no paga lo del anterior, ni al revés.
create or replace function evt_liq_deuda_de(biz text, acct text, sin bigint default null) returns integer language sql stable security definer set search_path = public, pg_temp as $$
  select greatest(0,
    coalesce((select sum(s.base_cents - (evt_liq_calc(s.event_date_id)).base) - sum(s.carry_cents) from event_settlements s where s.business_id = biz and s.destination = acct and s.status in ('paying', 'paid', 'reversed') and s.id is distinct from sin), 0)
    - coalesce((select sum(r.amount_cents) from event_settlement_reversals r join event_settlements s on s.id = r.settlement_id where r.business_id = biz and s.destination = acct), 0))::int
$$;
-- La confianza de Confianza (payout_cleared_at) y los pagos hechos son de la cuenta que los ganó.
create or replace function evt_liq_retener_nuevo(eid bigint, biz text) returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  with k as (select (select c.stripe_account_id from event_dates d cross join lateral evt_liq_cuenta(d.id) c where d.event_id = eid order by d.ends_at desc, d.id desc limit 1) as cuenta,
                    negocio_cambio_de_dueno(biz) as cambio)
  select not exists (select 1 from event_organizers o, k where o.business_id = biz and o.payout_cleared_at is not null
                        and (k.cambio is null or o.payout_cleared_at > k.cambio or not exists (select 1 from stripe_accounts a where a.business_id = biz and a.stripe_account_id = k.cuenta)))
     and not exists (select 1 from event_settlements s, k where s.business_id = biz and s.event_id <> eid and s.status in ('paying', 'paid', 'reversed') and s.net_cents > 0 and (k.cambio is null or s.destination = k.cuenta))
     and coalesce((select sum(p.amount_cents) from payments p where p.transfer_group = 'evt-' || eid and p.status in ('captured', 'partially_refunded', 'refunded')), 0) > cfg_int('evt_retener_nuevo_cents')
$$;
create or replace function event_settlements_antes() returns trigger language plpgsql security definer set search_path = public, pg_temp
as $$
declare d event_dates; e events; tz text; k record; a record; deuda int;
begin
  if tg_op = 'DELETE' then raise exception 'una liquidación no se borra (estados)'; end if;
  if tg_op = 'INSERT' then
    select * into d from event_dates where id = new.event_date_id;
    if not found then raise exception 'esa fecha no existe'; end if;
    select * into e from events where id = d.event_id;
    select timezone into tz from cities where id = d.city_id;
    new.event_id := d.event_id; new.business_id := e.business_id; new.city_id := d.city_id;
    new.pay_on := evt_pago_dia(evt_noche_de(d.ends_at, tz));
    new.idem_key := 'evt-liq-' || new.event_date_id;
    new.status := 'pending'; new.hold_kind := null; new.hold_note := null; new.held_at := null; new.held_by := null;
    new.released_at := null; new.released_by := null; new.release_note := null;
    new.gross_cents := 0; new.fee_cents := 0; new.refunded_cents := 0; new.disputed_cents := 0; new.base_cents := 0; new.carry_cents := 0; new.net_cents := 0;
    new.destination := null; new.transfer_id := null; new.attempts := 0; new.last_error := null; new.paying_at := null; new.paid_at := null;
    new.created_at := now(); new.updated_at := now();
    return new;
  end if;
  if (new.event_date_id, new.event_id, new.business_id, new.city_id, new.idem_key, new.created_at) is distinct from (old.event_date_id, old.event_id, old.business_id, old.city_id, old.idem_key, old.created_at) then
    raise exception 'de una liquidación no cambia de qué fecha es';
  end if;
  new.updated_at := now();
  -- 0318 · En camino SIN haberse mandado nunca (sent_at y transferencia nulos) y con cobros del otro lado que la cuenta que recibe: vuelve a retenida por
  -- «modo» (lib/evt-liquidacion › pagarUna, en su transacción con su auditoría). Lo calculado se suelta: se calcula otra vez al volver a pagarse.
  if old.status = 'paying' and new.status = 'held' and new.hold_kind = 'modo' then
    if old.sent_at is not null or old.transfer_id is not null then raise exception 'evt_liq_estado: una liquidación ya mandada no vuelve a retenida'; end if;
    if not evt_liq_otro_lado(old.event_date_id, old.destination) then raise exception 'evt_liq_estado: solo vuelve a retenida si sus cobros son del otro lado que la cuenta'; end if;
    new.gross_cents := 0; new.fee_cents := 0; new.refunded_cents := 0; new.disputed_cents := 0; new.base_cents := 0; new.carry_cents := 0; new.net_cents := 0;
    new.destination := null; new.paying_at := null; new.paid_at := null; new.transfer_id := null; new.pay_on := old.pay_on;
    new.held_at := now(); new.held_by := null;
    return new;
  end if;
  -- Ya en camino o pagada: lo calculado no cambia (los reintentos van con la misma llave y el mismo monto).
  if old.status in ('paying', 'paid', 'reversed') then
    if (new.gross_cents, new.fee_cents, new.refunded_cents, new.disputed_cents, new.base_cents, new.carry_cents, new.net_cents, new.destination, new.pay_on, new.paying_at)
       is distinct from (old.gross_cents, old.fee_cents, old.refunded_cents, old.disputed_cents, old.base_cents, old.carry_cents, old.net_cents, old.destination, old.pay_on, old.paying_at) then
      raise exception 'evt_liq_fija: lo que se transfiere ya quedó fijo';
    end if;
    if old.transfer_id is not null and new.transfer_id is distinct from old.transfer_id then raise exception 'evt_liq_fija: la transferencia ya quedó'; end if;
    if new.status is distinct from old.status and not ((old.status = 'paying' and new.status = 'paid') or (old.status = 'paid' and new.status = 'reversed')) then
      raise exception 'evt_liq_estado: % no pasa a %', old.status, new.status;
    end if;
    return new;
  end if;
  -- Pendiente o retenida: solo cambia el estado (y su motivo); los montos se escriben al pagar.
  if new.status is distinct from old.status and not ((old.status = 'pending' and new.status in ('held', 'paying')) or (old.status = 'held' and new.status = 'pending')) then
    raise exception 'evt_liq_estado: % no pasa a %', old.status, new.status;
  end if;
  if new.status <> 'paying' then
    new.gross_cents := old.gross_cents; new.fee_cents := old.fee_cents; new.refunded_cents := old.refunded_cents; new.disputed_cents := old.disputed_cents;
    new.base_cents := old.base_cents; new.carry_cents := old.carry_cents; new.net_cents := old.net_cents; new.destination := old.destination; new.pay_on := old.pay_on;
    new.paying_at := null; new.paid_at := null; new.transfer_id := null;
    return new;
  end if;
  -- → 'paying': todo lo que la regla pide, en la base.
  select * into d from event_dates where id = new.event_date_id;
  select * into e from events where id = d.event_id;
  select timezone into tz from cities where id = d.city_id;
  new.pay_on := old.pay_on;
  if d.ends_at > now() then raise exception 'evt_liq_antes: la fecha todavía no termina'; end if;
  if (now() at time zone tz)::date < old.pay_on then raise exception 'evt_liq_antes: se paga el % (el día de pago después de la fecha)', old.pay_on; end if;
  select * into k from evt_liq_calc(new.event_date_id);
  if k.abiertas > 0 then raise exception 'evt_liq_disputa: hay una disputa abierta en esta fecha'; end if;
  if k.pendientes > 0 then raise exception 'evt_liq_devolucion: hay devoluciones pendientes en esta fecha'; end if;
  if k.retenidos > 0 then raise exception 'evt_liq_cobro: hay cobros a medias en esta fecha'; end if;
  if k.vivos_cx > 0 then raise exception 'evt_liq_cancelada: la fecha se canceló y todavía hay boletos sin devolver'; end if;
  if evt_liq_retener_nuevo(new.event_id, new.business_id) then raise exception 'evt_liq_nuevo: primer evento de un organizador nuevo sobre el tope: lo revisa Confianza'; end if;
  -- 1144 · La cuenta de quien era el dueño cuando terminó la fecha (la viva, salvo que el negocio haya cambiado de dueño después).
  select * into a from evt_liq_cuenta(new.event_date_id);
  if not found or a.stripe_account_id is null or not a.payouts_enabled or a.payouts_paused then raise exception 'evt_liq_cuenta: la cuenta de cobro no recibe pagos'; end if;
  if evt_liq_otro_lado(new.event_date_id, a.stripe_account_id) then raise exception 'evt_liq_modo: los cobros de esta fecha son del otro lado que la cuenta de cobro'; end if;
  -- El candado de las liquidaciones del negocio: dos a la vez no descuentan la misma deuda.
  perform pg_advisory_xact_lock(hashtext('evt-liq:' || new.business_id));
  deuda := evt_liq_deuda_de(new.business_id, a.stripe_account_id, new.id);
  new.gross_cents := k.gross; new.fee_cents := k.fee; new.refunded_cents := k.refunded; new.disputed_cents := k.disputed; new.base_cents := k.base;
  new.carry_cents := least(k.base, deuda); new.net_cents := k.base - least(k.base, deuda);
  new.destination := a.stripe_account_id; new.paying_at := now(); new.hold_kind := null; new.hold_note := null; new.transfer_id := null; new.paid_at := null;
  return new;
end $$;

revoke execute on function negocio_cambia_cuenta(), stripe_accounts_nace(), cuenta_rehace_tarjeta(), event_settlements_antes(), stripe_accounts_past_no_borra(), business_owner_changes_fija() from public;
revoke execute on function cuenta_cobro_clave(text), negocio_cambio_de_dueno(text), cuenta_de_dueno_anterior(text, text), cuenta_cobra(text), evt_liq_de_hoy(bigint), evt_liq_cuenta(bigint), evt_liq_deuda_de(text, text, bigint), evt_liq_retener_nuevo(bigint, text) from public;
grant execute on function cuenta_cobro_clave(text), negocio_cambio_de_dueno(text), cuenta_de_dueno_anterior(text, text), cuenta_cobra(text), evt_liq_de_hoy(bigint), evt_liq_cuenta(bigint), evt_liq_deuda_de(text, text, bigint), evt_liq_retener_nuevo(bigint, text) to tolatino_app;
select tolatino_privilegios();
alter table payments add column if not exists cuenta_cobro text;
commit;
