-- 1515 · 1 ene 2027 · Comida, el negocio reclama una devolución al momento (docs/diseno/plan/comida-ayuda-motor.md, reglas C1 a C6).
--   · refund_claims: un reclamo por devolución, dentro de su plazo. Lo decide el equipo: la paga el negocio, la pone To'Latino o fue DoorDash.
--   · refund_claim_payouts: lo que se le manda al negocio cuando gana, una vez (solo inserción). refund_claim_payout_sends: cada envío y su resultado (solo inserción).
--   · instant_refunds_reclamo: si la devolución se da por fallida, el reclamo sin decidir se cierra solo: no hay nada que reclamar.
--   · La cola «reclamo», su plazo y el aviso al negocio. De quién es el caso lo dice caso_partes (1516).
-- compatible: tablas nuevas que la app de antes no lee. Vuelta atrás: nada que apagar; sin devoluciones al momento no hay reclamos. Repetible.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

create table if not exists refund_claims (
  id          bigint generated always as identity primary key,
  instant_id  bigint not null unique references instant_refunds (id),
  refund_id   bigint not null unique references refunds (id),
  operation_id bigint not null references operations (id),
  business_id text not null references businesses (id),
  city_id     text not null references cities (id),
  reason      text not null constraint refund_claims_motivo check (char_length(btrim(reason)) between 5 and 500),
  by_staff    boolean not null default false,
  created_by  uuid not null references users (id),
  created_at  timestamptz not null default now(),
  status      text not null default 'open' constraint refund_claims_estado check (status in ('open', 'decided', 'void')),
  outcome     text constraint refund_claims_salida check (outcome in ('business', 'tolatino', 'doordash')),
  reply       text constraint refund_claims_respuesta check (char_length(btrim(reply)) between 5 and 500),
  cost_cents  integer constraint refund_claims_costo check (cost_cents between 0 and 1000000),
  decided_by  uuid references users (id),
  decided_at  timestamptz,
  constraint refund_claims_decidido check ((status = 'decided') = (outcome is not null) and (status = 'decided') = (reply is not null) and (status = 'decided') = (decided_by is not null)
    and (status = 'decided') = (decided_at is not null) and (coalesce(outcome, 'business') <> 'business') = (cost_cents is not null))
);
create index if not exists refund_claims_negocio_idx on refund_claims (business_id, created_at desc);
create index if not exists refund_claims_ciudad_idx on refund_claims (city_id, created_at desc);
create index if not exists refund_claims_pedido_idx on refund_claims (operation_id);
create index if not exists refund_claims_quien_idx on refund_claims (created_by);
create index if not exists refund_claims_decide_idx on refund_claims (decided_by);

create or replace function refund_claims_antes() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare i instant_refunds;
begin
  if tg_op = 'UPDATE' then
    if old.status = 'open' and new.status in ('decided', 'void') and (to_jsonb(new) - 'status' - 'outcome' - 'reply' - 'cost_cents' - 'decided_by' - 'decided_at') = (to_jsonb(old) - 'status' - 'outcome' - 'reply' - 'cost_cents' - 'decided_by' - 'decided_at') then return new; end if;
    raise exception 'reclamo: lo decidido no se cambia' using errcode = '23514', hint = 'reclamo_fijo';
  end if;
  select * into i from instant_refunds where id = new.instant_id for update;
  if i.id is null or i.refund_id is distinct from new.refund_id or i.operation_id <> new.operation_id or i.business_id <> new.business_id or i.city_id <> new.city_id or new.status <> 'open' then raise exception 'reclamo: no es de esa devolución' using errcode = '23514', hint = 'reclamo_ajeno'; end if;
  if i.state <> 'done' or i.claim_until <= now() then raise exception 'reclamo: fuera de plazo' using errcode = '23514', hint = 'reclamo_plazo'; end if;
  return new;
end $$;
drop trigger if exists refund_claims_antes on refund_claims;
create trigger refund_claims_antes before insert or update on refund_claims for each row execute function refund_claims_antes();

create table if not exists refund_claim_payouts (
  id          bigint generated always as identity primary key,
  claim_id    bigint not null unique references refund_claims (id),
  operation_id bigint not null references operations (id),
  business_id text not null references businesses (id),
  city_id     text not null references cities (id),
  account     text not null constraint refund_claim_payouts_cuenta check (char_length(account) between 6 and 200),
  amount_cents integer not null constraint refund_claim_payouts_monto check (amount_cents between 1 and 1000000),
  idem_key    text not null unique constraint refund_claim_payouts_llave check (char_length(idem_key) between 3 and 200),
  created_at  timestamptz not null default now()
);
create index if not exists refund_claim_payouts_negocio_idx on refund_claim_payouts (business_id, created_at desc);
create index if not exists refund_claim_payouts_ciudad_idx on refund_claim_payouts (city_id);
create index if not exists refund_claim_payouts_pedido_idx on refund_claim_payouts (operation_id);

create or replace function refund_claim_payouts_antes() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare k refund_claims;
begin
  select * into k from refund_claims where id = new.claim_id;
  if k.id is null or k.status <> 'decided' or k.outcome not in ('tolatino', 'doordash') or k.cost_cents <> new.amount_cents or k.operation_id <> new.operation_id or k.business_id <> new.business_id or k.city_id <> new.city_id or new.idem_key <> 'drive-reclamo-' || k.id
     or new.account is distinct from operacion_cuenta_cobro(k.operation_id) then raise exception 'reclamo: ese pago no es el de ese reclamo' using errcode = '23514', hint = 'reclamo_pago'; end if;
  return new;
end $$;
drop trigger if exists refund_claim_payouts_antes on refund_claim_payouts;
create trigger refund_claim_payouts_antes before insert on refund_claim_payouts for each row execute function refund_claim_payouts_antes();
drop trigger if exists refund_claim_payouts_inmutable on refund_claim_payouts;
create trigger refund_claim_payouts_inmutable before update or delete on refund_claim_payouts for each row execute function reparto_solo_insercion();

create table if not exists refund_claim_payout_sends (
  id         bigint generated always as identity primary key,
  payout_id  bigint not null references refund_claim_payouts (id),
  outcome    text not null constraint refund_claim_payout_sends_que check (outcome in ('sent', 'done', 'failed')),
  stripe_id  text constraint refund_claim_payout_sends_stripe check (char_length(stripe_id) between 3 and 200),
  code       text constraint refund_claim_payout_sends_codigo check (char_length(code) between 1 and 60),
  at         timestamptz not null default now(),
  constraint refund_claim_payout_sends_hecho check ((outcome = 'done') = (stripe_id is not null) and (outcome = 'failed') = (code is not null))
);
create index if not exists refund_claim_payout_sends_pago_idx on refund_claim_payout_sends (payout_id, id desc);
create unique index if not exists refund_claim_payout_sends_uno on refund_claim_payout_sends (payout_id) where outcome = 'done';
drop trigger if exists refund_claim_payout_sends_inmutable on refund_claim_payout_sends;
create trigger refund_claim_payout_sends_inmutable before update or delete on refund_claim_payout_sends for each row execute function reparto_solo_insercion();

-- Solo el equipo y el sistema las leen; el negocio, lo suyo por lib/ayuda-reclamo.ts. Quien pidió la ayuda, nunca.
alter table refund_claims enable row level security;
alter table refund_claims force row level security;
drop policy if exists acceso on refund_claims;
create policy acceso on refund_claims to tolatino_app using ((select acceso_ve_todo())) with check ((select acceso_ve_todo()));
alter table refund_claim_payouts enable row level security;
alter table refund_claim_payouts force row level security;
drop policy if exists acceso on refund_claim_payouts;
create policy acceso on refund_claim_payouts to tolatino_app using ((select acceso_ve_todo())) with check ((select acceso_ve_todo()));
alter table refund_claim_payout_sends enable row level security;
alter table refund_claim_payout_sends force row level security;
drop policy if exists acceso on refund_claim_payout_sends;
create policy acceso on refund_claim_payout_sends to tolatino_app using ((select acceso_ve_todo())) with check ((select acceso_ve_todo()));

create or replace function instant_refunds_reclamo() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare k bigint;
begin
  update refund_claims set status = 'void' where instant_id = new.id and status = 'open' returning id into k;
  if k is not null then update queue_items set status = 'decided', decision = 'sin_devolucion', reason = 'El banco no completó la devolución: no hay nada que reclamar.', decided_at = now() where subject_kind = 'refund_claim' and subject_id = k::text and status = 'open'; end if;
  return null;
end $$;
drop trigger if exists instant_refunds_reclamo on instant_refunds;
create trigger instant_refunds_reclamo after update of state on instant_refunds for each row when (new.state = 'failed' and old.state = 'done') execute function instant_refunds_reclamo();

create or replace function pg_temp.ampliar_check(t regclass, nombre text, valores text[]) returns void language plpgsql as $$
declare d text; v text; nuevo text := '';
begin
  select pg_get_constraintdef(oid) into d from pg_constraint where conname = nombre and conrelid = t;
  if d is null then raise exception 'ampliar_check: no existe el check % de %', nombre, t; end if;
  foreach v in array valores loop
    if position(quote_literal(v) in d) = 0 then nuevo := nuevo || quote_literal(v) || '::text, '; end if;
  end loop;
  if nuevo = '' then return; end if;
  execute format('alter table %s drop constraint %I', t, nombre);
  execute format('alter table %s add constraint %I %s', t, nombre, replace(d, 'ARRAY[', 'ARRAY[' || nuevo));
end $$;
do $$ begin
  perform pg_temp.ampliar_check('queue_items', 'queue_items_queue_check', array['reclamo']);
  perform pg_temp.ampliar_check('queue_items', 'queue_items_subject_kind_check', array['refund_claim']);
end $$;
insert into queue_roles (queue, role, allowed) select 'reclamo', r.key, r.key = any ('{admin,finanzas,lectura}'::text[]) from staff_roles r on conflict (queue, role) do nothing;
insert into config_keys (key, min, max, def, unit, section, label, help, sort) values
  ('cola_sla_reclamo', 1, 240, 24, '{"es":"horas","en":"hours"}', 'colas', '{"es":"Plazo · Reclamos de negocios (reclamo)","en":"Deadline · Business disputes (reclamo)"}', null, 1138)
on conflict (key) do nothing;
insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, sms_enlace, biz_pref, sms_promo, body_plazo, biz_parte, biz_suyo, title, body)
select v.key, v.grp, null, false, 'nunca', true, t.push_private, t.app, t.sms_enlace, t.biz_pref, t.sms_promo, null, t.biz_parte, t.biz_suyo, v.title::jsonb, v.body::jsonb
  from (values ('biz_reclamo', 'biz', '{"es":"Contestamos tu reclamo","en":"We answered your dispute"}', '{"es":"Ya puedes ver la respuesta sobre el pedido #{num}.{dinero}","en":"You can now see the answer about order #{num}.{dinero}"}')) v (key, grp, title, body)
  join notif_templates t on t.key = 'biz_help'
on conflict (key) do nothing;

-- De qué pedido es un reclamo, para saber si su alerta se tapa al equipo (lib/delicado-equipo.ts). Solo el número interno.
create or replace function operacion_del_reclamo(reclamo bigint) returns bigint language sql stable security definer set search_path = public, pg_temp as $$
  select k.operation_id from refund_claims k where k.id = reclamo
$$;

revoke execute on function operacion_del_reclamo(bigint) from public;
grant execute on function operacion_del_reclamo(bigint) to tolatino_app;
revoke execute on function refund_claims_antes(), refund_claim_payouts_antes(), instant_refunds_reclamo() from public;
select tolatino_privilegios();
commit;
