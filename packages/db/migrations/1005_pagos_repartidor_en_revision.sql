-- Seguridad · S-114 · Los pagos de un repartidor se revisan cuando la sanción es grave, y cada pago se vuelve a mirar antes de mandarse.
-- · driver_sanctions.grave: baneo, o suspensión por seguridad o fraude. Una suspensión leve no toca sus pagos.
-- · driver_pay_holds: la revisión, una por sanción grave, con su fecha tope (7 días). La abre la base en la misma transacción; la cierra el equipo, con su nota. Su saldo no cambia.
-- · driver_pago_freno: por qué no sale hoy un pago suyo (pausa, revisión o un cobro en disputa), o nada.
-- compatible: columnas y tablas nuevas; la app anterior no las lee.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

alter table driver_sanctions add column if not exists grave boolean not null default false;
CREATE OR REPLACE FUNCTION public.driver_sanctions_antes()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
begin
  if tg_op = 'DELETE' then raise exception 'driver_sanctions no se borra'; end if;
  if old.lifted_at is not null then raise exception 'una sanción levantada no cambia'; end if;
  if new.user_id <> old.user_id or new.kind <> old.kind or new.until is distinct from old.until or new.reason <> old.reason or new.by_user <> old.by_user or new.at <> old.at or new.grave <> old.grave then
    raise exception 'una sanción solo se levanta';
  end if;
  if new.lifted_at is null or new.lifted_by is null then raise exception 'levantar pide quién y cuándo'; end if;
  if new.lifted_by = old.by_user and old.kind = 'baneo' then raise exception 'otra persona levanta un baneo'; end if;
  return new;
end $function$;

create table if not exists driver_pay_holds (
  id           bigint generated always as identity primary key,
  user_id      uuid not null references users (id),
  city_id      text references cities (id),
  sanction_id  bigint not null unique references driver_sanctions (id),
  created_at   timestamptz not null default now(),
  review_by    timestamptz not null default now() + interval '7 days',
  released_at  timestamptz,
  released_by  uuid references users (id),
  release_note text check (char_length(btrim(release_note)) between 3 and 500),
  constraint driver_pay_holds_cierre check ((released_at is null) = (released_by is null) and (released_at is null) = (release_note is null))
);
create index if not exists driver_pay_holds_abiertas on driver_pay_holds (user_id) where released_at is null;

create or replace function driver_pay_holds_antes() returns trigger language plpgsql as $$
begin
  if tg_op = 'DELETE' then raise exception 'driver_pay_holds: nada se borra (estados)'; end if;
  if old.released_at is not null then raise exception 'driver_pay_holds: una revisión cerrada no cambia'; end if;
  if (new.user_id, new.city_id, new.sanction_id, new.created_at, new.review_by) is distinct from (old.user_id, old.city_id, old.sanction_id, old.created_at, old.review_by) then
    raise exception 'driver_pay_holds: una revisión solo se cierra';
  end if;
  return new;
end $$;
drop trigger if exists driver_pay_holds_antes on driver_pay_holds;
create trigger driver_pay_holds_antes before update or delete on driver_pay_holds for each row execute function driver_pay_holds_antes();

-- El baneo siempre es grave; un aviso, nunca.
create or replace function driver_sanctions_grave() returns trigger language plpgsql as $$
begin
  new.grave := case new.kind when 'baneo' then true when 'aviso' then false else new.grave end;
  return new;
end $$;
drop trigger if exists driver_sanctions_grave on driver_sanctions;
create trigger driver_sanctions_grave before insert on driver_sanctions for each row execute function driver_sanctions_grave();

-- La sanción grave abre la revisión en su misma transacción. Con la cuenta de pagos tomada: espera al pago que en ese momento se está decidiendo mandar.
create or replace function driver_sanctions_revision() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform 1 from driver_stripe_accounts a where a.user_id = new.user_id for update;
  -- Quien no cobra por To'Latino (sin cuenta de pagos, sin saldo y sin un pago por salir) no tiene nada que revisar.
  if not exists (select 1 from driver_stripe_accounts a where a.user_id = new.user_id) and not exists (select 1 from driver_balances b where b.user_id = new.user_id and b.balance_cents > 0)
     and not exists (select 1 from driver_payouts p where p.user_id = new.user_id and p.status = 'created') then return null; end if;
  insert into driver_pay_holds (user_id, city_id, sanction_id) values (new.user_id, new.city_id, new.id) on conflict (sanction_id) do nothing;
  return null;
end $$;
drop trigger if exists driver_sanctions_revision on driver_sanctions;
create trigger driver_sanctions_revision after insert on driver_sanctions for each row when (new.grave) execute function driver_sanctions_revision();
revoke execute on function driver_sanctions_revision() from public;

-- Con la revisión abierta no nace un pago (corre después de driver_payouts_antes: el mismo pago pedido otra vez no llega aquí).
create or replace function driver_payouts_revision() returns trigger language plpgsql as $$
begin
  if exists (select 1 from driver_pay_holds h where h.user_id = new.user_id and h.released_at is null) then
    raise exception 'driver_payouts: los pagos de % están en revisión', new.user_id;
  end if;
  return new;
end $$;
drop trigger if exists driver_payouts_revision on driver_payouts;
create trigger driver_payouts_revision before insert on driver_payouts for each row execute function driver_payouts_revision();

create or replace function driver_pago_freno(u uuid) returns text language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform acceso_exigir_lectura(u, 'driver_pago_freno');
  return case
    when exists (select 1 from driver_stripe_accounts a where a.user_id = u and a.payouts_paused) then 'pausa'
    when exists (select 1 from driver_pay_holds h where h.user_id = u and h.released_at is null) then 'revision'
    -- Lo que ya se apartó para sus pagos no está en su saldo: si lo retenido no cabe en lo que queda, un pago por salir lleva dinero en disputa.
    when driver_saldo(u) < driver_retenido(u) then 'disputa' end;
end $$;
revoke execute on function driver_pago_freno(uuid) from public;
grant execute on function driver_pago_freno(uuid) to tolatino_app;

-- La pantalla dice lo mismo que la base (0274, con la revisión).
CREATE OR REPLACE FUNCTION public.driver_cobro_ahora(u uuid)
 RETURNS TABLE(razon text, monto integer, cargo integer, disponible bigint, minimo integer)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare a driver_stripe_accounts; r delivery_rates; tz text; hoy integer; disp bigint; m bigint; m2 bigint;
begin
  perform acceso_exigir_lectura(u, 'driver_cobro_ahora');
  disp := driver_disponible(u); disponible := disp; monto := null; cargo := null; minimo := null; razon := null;
  if not repartidor_dinero_on(u) or not flag_para('repartidor.cobrar_ahora', u) then razon := 'apagado'; return next; return; end if;
  select * into a from driver_stripe_accounts x where x.user_id = u;
  if a.user_id is null or a.status <> 'enabled' or not a.payouts_enabled then razon := 'sin_cuenta'; return next; return; end if;
  if a.payouts_paused then razon := 'pausa'; return next; return; end if;
  if exists (select 1 from driver_pay_holds h where h.user_id = u and h.released_at is null) then razon := 'revision'; return next; return; end if;
  if not a.instant_enabled then razon := 'sin_instante'; return next; return; end if;
  r := reparto_tarifa_vigente(a.city_id);
  if r.id is null then razon := 'sin_tarifa'; return next; return; end if;
  minimo := r.cashout_min_cents;
  select c.timezone into tz from cities c where c.id = a.city_id;
  select count(*) into hoy from driver_payouts x where x.user_id = u and x.kind = 'instant' and x.status not in ('failed', 'reversed')
     and (x.created_at at time zone coalesce(tz, 'America/New_York'))::date = (now() at time zone coalesce(tz, 'America/New_York'))::date;
  if hoy >= r.cashout_per_day then razon := 'veces'; return next; return; end if;
  -- Lo máximo con monto + cargo <= disponible: en el tramo fijo (hasta el umbral) y en el del porcentaje (después); el cargo no sube parejo, se prueba cada tramo.
  m := least(r.cashout_threshold_cents::bigint, disp - r.cashout_fixed_cents);
  m2 := floor(disp::numeric * 10000 / (10000 + r.cashout_bp));
  while m2 > r.cashout_threshold_cents and m2 + ceil(m2::numeric * r.cashout_bp / 10000) > disp loop m2 := m2 - 1; end loop;
  if m2 > r.cashout_threshold_cents then m := greatest(coalesce(m, 0), m2); end if;
  if m is null or m < 1 then razon := 'sin_saldo'; return next; return; end if;
  if m < r.cashout_min_cents then razon := 'minimo'; return next; return; end if;
  monto := m::integer; cargo := driver_cobro_cargo(r, monto);
  return next;
end $function$;

alter function driver_cobro_ahora(uuid) security definer set search_path = public, pg_temp;
revoke execute on function driver_cobro_ahora(uuid) from public;
grant execute on function driver_cobro_ahora(uuid) to tolatino_app;

CREATE OR REPLACE FUNCTION public.dinero_alerta_retiene(k text, sujeto text)
 RETURNS boolean
 LANGUAGE sql
 STABLE
AS $function$
  select case
    when k in ('transfer_reversal_stuck', 'gateway_review') and sujeto ~ '^driver_payout_reversals:[0-9]{1,18}$'
      then exists (select 1 from driver_payout_reversals z where z.id = split_part(sujeto, ':', 2)::bigint and z.manual_at is null and z.status in ('pending', 'failed'))
    -- 1005 · Los pagos de un repartidor en espera: mientras su revisión siga abierta o un pago suyo espere, la alerta no se marca resuelta a secas.
    when k = 'driver_hold' and sujeto ~ '^repartidor(-vencida)?:[0-9a-f-]{36}$'
      then exists (select 1 from driver_pay_holds h where h.user_id = split_part(sujeto, ':', 2)::uuid and h.released_at is null)
        or exists (select 1 from driver_payouts p where p.user_id = split_part(sujeto, ':', 2)::uuid and p.status = 'created')
    else false end
$function$;

do $$
declare
  tipo_nuevo constant text := 'driver_hold';
  de_hoy text; ampliada text;
begin
  select pg_get_constraintdef(oid) into de_hoy from pg_constraint where conrelid = 'money_alerts'::regclass and conname = 'money_alerts_kind_check';
  if position(quote_literal(tipo_nuevo) in coalesce(de_hoy, '')) > 0 then return; end if;
  ampliada := regexp_replace(regexp_replace(de_hoy, '\s+NOT VALID$', ''), '^(CHECK \(\(kind = ANY \(ARRAY\[[^]]*)\]', '\1, ' || quote_literal(tipo_nuevo) || '::text]');
  if ampliada is null or position(quote_literal(tipo_nuevo) in ampliada) = 0 then raise exception 'money_alerts_kind_check no tiene la forma esperada: %', coalesce(de_hoy, '(no existe)'); end if;
  alter table money_alerts drop constraint money_alerts_kind_check;
  execute format('alter table money_alerts add constraint %I %s not valid', 'money_alerts_kind_check', ampliada);
  alter table money_alerts validate constraint money_alerts_kind_check;
end $$;

insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, sms_enlace, biz_pref, title, body) values
  ('drv_pago_revision', 'tx', null, true, 'sin_push', true, true, 'delivery', false, null, '{"es":"Revisamos tus pagos","en":"We are reviewing your payouts"}', '{"es":"Tus pagos esperan mientras el equipo los revisa, como máximo hasta el {fecha}. Lo que trabajaste se te paga siempre: nada se pierde. ¿Dudas? Escríbenos desde Ayuda.","en":"Your payouts are on hold while the team reviews them, until {fecha_en} at the latest. What you worked is always paid: nothing is lost. Questions? Write to us from Help."}'),
  ('drv_pago_revisado', 'tx', null, true, 'sin_push', true, true, 'delivery', false, null, '{"es":"Tus pagos siguen","en":"Your payouts are back on"}', '{"es":"Terminamos de revisar tus pagos. Lo que esperaba sale ahora y lo demás, en tu próximo pago.","en":"We finished reviewing your payouts. What was waiting goes out now and the rest goes in your next payout."}')
on conflict (key) do nothing;
select tolatino_privilegios();
commit;
