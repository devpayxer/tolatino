-- 0700 · 23 dic (decisión DE, «lo vivo», subida 2) · La pausa de los pagos al banco, por causa.
--   · payout_holds: por qué están en pausa los pagos de un negocio: 'equipo' (una persona del equipo, con su motivo) o 'suspension' (el negocio está suspendido). Una abierta por
--     negocio y causa. La pausa que se aplica es «hay alguna abierta»: quitar una no suelta lo que otra sostiene. Vale también para un negocio sin cuenta de cobro.
--   · Suspender la abre y salir de suspendido la cierra, en la misma transacción (businesses_pausa_pagos).
--   · La pausa llega a la cuenta del negocio y a las de sus sillas (member_payout_accounts.payouts_paused), con payouts_sync_at para que Stripe quede igual (lib/pagos-banco.ts). Una
--     cuenta que nace, o que cambia de negocio, toma la pausa del suyo.
--   · No toca cobros, capturas, devoluciones ni la cuenta de un repartidor independiente.
-- compatible: la app anterior sigue escribiendo stripe_accounts.payouts_paused: aquí se anota como la causa 'equipo'. La columna nueva de las sillas nace en false y ella no la lee.
-- Vuelta atrás: drop de los disparadores *_pausa*; las columnas y la tabla pueden quedarse. Idempotente. Nada se borra.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

create table if not exists payout_holds (
  id bigint generated always as identity primary key,
  business_id text not null references businesses(id) on delete cascade,
  cause text not null check (cause in ('equipo', 'suspension')),
  reason text check (char_length(reason) <= 500),
  held_by uuid references users(id),
  held_at timestamptz not null default now(),
  released_by uuid references users(id),
  released_at timestamptz check (released_at >= held_at)
);
create unique index if not exists payout_holds_abierta_uq on payout_holds (business_id, cause) where released_at is null;
create index if not exists payout_holds_negocio_idx on payout_holds (business_id, held_at desc);
alter table payout_holds enable row level security;
alter table payout_holds force row level security;
drop policy if exists acceso on payout_holds;
create policy acceso on payout_holds to tolatino_app using ((select acceso_ve_todo())) with check ((select acceso_ve_todo()));

alter table member_payout_accounts add column if not exists payouts_paused boolean not null default false;

-- La cuenta propia de una silla: su pausa la ponen y la quitan el equipo y el sistema, nunca quien la usa (como stripe_accounts_quien, 0467).
create or replace function member_payout_accounts_quien() returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  if coalesce(acceso_es_dueno() or acceso_ve_todo(), false) then return new; end if;
  if new.payouts_paused is distinct from old.payouts_paused then
    raise exception 'acceso: la pausa de los pagos la ponen y la quitan solo el equipo o el sistema' using errcode = '42501';
  end if;
  return new;
end $$;
drop trigger if exists member_payout_accounts_quien on member_payout_accounts;
create trigger member_payout_accounts_quien before update on member_payout_accounts for each row execute function member_payout_accounts_quien();

-- Las cuentas del negocio quedan como dicen sus causas. El candado va primero y en su propia sentencia: quien espera ve ya la causa que el otro abrió o cerró.
create or replace function payout_holds_aplicar() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare h payout_holds; p_negocio text := new.business_id;
begin
  perform pg_advisory_xact_lock(hashtextextended('pausa-pagos:' || p_negocio, 0));
  select * into h from payout_holds where business_id = p_negocio and released_at is null order by (cause = 'equipo') desc, id limit 1;
  -- El motivo, quién y cuándo son los de la causa que se aplica; la marca para Stripe, solo si cambia la pausa.
  update stripe_accounts set payouts_paused = h.id is not null, paused_reason = left(h.reason, 300), paused_at = h.held_at, paused_by = h.held_by,
         payouts_sync_at = case when payouts_paused is distinct from (h.id is not null) then now() else payouts_sync_at end, updated_at = now()
   where business_id = p_negocio and (payouts_paused, paused_reason, paused_at, paused_by) is distinct from (h.id is not null, left(h.reason, 300), h.held_at, h.held_by);
  update member_payout_accounts set payouts_paused = h.id is not null, payouts_sync_at = now(), updated_at = now()
   where business_id = p_negocio and payouts_paused is distinct from (h.id is not null);
  return null;
end $$;
drop trigger if exists payout_holds_aplicar on payout_holds;
create trigger payout_holds_aplicar after insert or update of released_at on payout_holds for each row execute function payout_holds_aplicar();

-- Una causa solo se cierra, una vez: ni se borra ni cambia de negocio, motivo, autor o fecha, y cerrada no se reabre (se abre otra). Borrar, solo con el negocio entero y con el dueño de la base.
create or replace function payout_holds_fija() returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  if tg_op = 'DELETE' then
    if acceso_es_dueno() then return old; end if;
    raise exception 'payout_holds: una causa no se borra' using errcode = '42501';
  end if;
  if old.released_at is not null and (new.released_at, new.released_by) is distinct from (old.released_at, old.released_by)
     or (new.business_id, new.cause, new.held_at, new.reason, new.held_by) is distinct from (old.business_id, old.cause, old.held_at, old.reason, old.held_by) then
    raise exception 'payout_holds: una causa solo se cierra, una vez';
  end if;
  return new;
end $$;
drop trigger if exists payout_holds_fija on payout_holds;
create trigger payout_holds_fija before update or delete on payout_holds for each row execute function payout_holds_fija();

-- Suspender y dejar de estarlo.
create or replace function businesses_pausa_pagos() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.status = 'suspended' then
    insert into payout_holds (business_id, cause, reason, held_by) values (new.id, 'suspension', left(new.status_reason, 500), new.status_by)
    on conflict (business_id, cause) where released_at is null do nothing;
  elsif new.status not in ('closed', 'merged') then
    update payout_holds set released_at = greatest(now(), held_at), released_by = new.status_by where business_id = new.id and cause = 'suspension' and released_at is null;
  end if;
  return null;
end $$;
drop trigger if exists businesses_pausa_pagos on businesses;
create trigger businesses_pausa_pagos after update of status on businesses for each row when (old.status is distinct from new.status) execute function businesses_pausa_pagos();

-- La pausa escrita directo en la cuenta (la app anterior, durante el cambio de versión) es la causa 'equipo'. La que escribe payout_holds_aplicar llega aquí desde otro disparador.
create or replace function stripe_accounts_pausa_directa() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if pg_trigger_depth() > 1 then return null; end if;
  -- La que nace en pausa por una causa abierta ya la tiene anotada (cuenta_nace_con_pausa).
  if tg_op = 'INSERT' and exists (select 1 from payout_holds h where h.business_id = new.business_id and h.released_at is null) then return null; end if;
  if new.payouts_paused then
    insert into payout_holds (business_id, cause, reason, held_by) values (new.business_id, 'equipo', new.paused_reason, new.paused_by)
    on conflict (business_id, cause) where released_at is null do nothing;
  else
    update payout_holds set released_at = greatest(now(), held_at) where business_id = new.business_id and cause = 'equipo' and released_at is null;
    update payout_holds set released_at = released_at where business_id = new.business_id and released_at is null; -- si queda otra causa abierta, la pausa vuelve a ponerse
  end if;
  return null;
end $$;
drop trigger if exists stripe_accounts_pausa_directa on stripe_accounts;
create trigger stripe_accounts_pausa_directa after update of payouts_paused on stripe_accounts for each row when (old.payouts_paused is distinct from new.payouts_paused) execute function stripe_accounts_pausa_directa();
drop trigger if exists stripe_accounts_pausa_al_nacer on stripe_accounts;
create trigger stripe_accounts_pausa_al_nacer after insert on stripe_accounts for each row when (new.payouts_paused) execute function stripe_accounts_pausa_directa();

-- Una cuenta que nace, o una silla que pasa a otro negocio, toma la pausa del suyo.
create or replace function cuenta_nace_con_pausa() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare p boolean; h payout_holds;
begin
  perform pg_advisory_xact_lock(hashtextextended('pausa-pagos:' || new.business_id, 0));
  select * into h from payout_holds x where x.business_id = new.business_id and x.released_at is null order by (x.cause = 'equipo') desc, x.id limit 1;
  p := h.id is not null;
  if p and tg_table_name = 'stripe_accounts' then new.paused_reason := left(h.reason, 300); new.paused_at := h.held_at; new.paused_by := h.held_by; end if;
  if p and not new.payouts_paused then new.payouts_paused := true; new.payouts_sync_at := now();
  elsif not p and new.payouts_paused and tg_op = 'UPDATE' then new.payouts_paused := false; new.payouts_sync_at := now(); end if;
  return new;
end $$;
drop trigger if exists stripe_accounts_nace_con_pausa on stripe_accounts;
create trigger stripe_accounts_nace_con_pausa before insert on stripe_accounts for each row execute function cuenta_nace_con_pausa();
drop trigger if exists member_payout_accounts_nace_con_pausa on member_payout_accounts;
create trigger member_payout_accounts_nace_con_pausa before insert or update of business_id on member_payout_accounts for each row execute function cuenta_nace_con_pausa();

-- Lo que ya estaba: las pausas del equipo y los negocios suspendidos.
insert into payout_holds (business_id, cause, reason, held_by, held_at)
  select a.business_id, 'equipo', a.paused_reason, a.paused_by, coalesce(a.paused_at, now()) from stripe_accounts a where a.payouts_paused
     and not exists (select 1 from payout_holds h where h.business_id = a.business_id)
  on conflict (business_id, cause) where released_at is null do nothing;
insert into payout_holds (business_id, cause, reason, held_by, held_at)
  select b.id, 'suspension', left(b.status_reason, 500), b.status_by, coalesce(b.status_at, now()) from businesses b where b.status = 'suspended'
  on conflict (business_id, cause) where released_at is null do nothing;

alter function payout_holds_fija() security definer set search_path = public, pg_temp;
revoke execute on function payout_holds_aplicar(), payout_holds_fija(), businesses_pausa_pagos(), stripe_accounts_pausa_directa(), cuenta_nace_con_pausa() from public;
select tolatino_privilegios();
commit;
