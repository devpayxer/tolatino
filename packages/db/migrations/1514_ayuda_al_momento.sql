-- 1514 · 1 ene 2027 · Comida, devolver al momento (docs/diseno/plan/comida-ayuda-motor.md, reglas B1 a B10).
--   · instant_refunds: qué se decidió con cada ayuda por plato, una fila por solicitud. «no»: la contesta el negocio, con la causa (solo la ve el equipo). Las demás siguen a su devolución.
--   · instant_blocks: a quién el equipo le quitó la devolución al momento, con las huellas de sus tarjetas, para que dure aunque cambie o borre la cuenta.
--   · refunds_al_momento: la solicitud sigue a su devolución pase lo que pase con ella (hecha, rechazada o dada por fallida días después): suma, resta o vuelve a abrirse.
-- compatible: tablas nuevas y un disparador que solo mira las devoluciones con la llave «aym-», que la app de antes no crea.
-- Vuelta atrás: apagar comida.devolver_al_momento. Lo que va en camino se termina. Repetible.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

create table if not exists instant_refunds (
  id          bigint generated always as identity primary key,
  help_id     bigint not null unique references help_requests (id),
  operation_id bigint not null references operations (id),
  payment_id  bigint references payments (id),
  refund_id   bigint unique references refunds (id),
  business_id text not null references businesses (id),
  user_id     uuid references users (id),
  city_id     text not null references cities (id),
  card_fingerprint text constraint instant_refunds_huella check (char_length(card_fingerprint) between 1 and 200),
  amount_cents integer not null constraint instant_refunds_monto check (amount_cents between 0 and 1000000),
  state       text not null constraint instant_refunds_estado check (state in ('no', 'pending', 'done', 'failed', 'fuera')),
  why         text constraint instant_refunds_causa check (char_length(why) between 1 and 60),
  claim_days  integer constraint instant_refunds_dias check (claim_days between 1 and 30),
  claim_until timestamptz,
  created_at  timestamptz not null default now(),
  done_at     timestamptz,
  constraint instant_refunds_no check ((state = 'no') = (why is not null) and (state = 'no') = (refund_id is null) and (state = 'no') = (claim_days is null)),
  constraint instant_refunds_si check (state = 'no' or (payment_id is not null and card_fingerprint is not null and amount_cents > 0)),
  constraint instant_refunds_reclamo check ((state = 'done') = (claim_until is not null))
);
create index if not exists instant_refunds_persona_idx on instant_refunds (user_id, created_at desc);
create index if not exists instant_refunds_tarjeta_idx on instant_refunds (card_fingerprint, created_at desc);
create index if not exists instant_refunds_negocio_idx on instant_refunds (business_id, created_at desc);
create index if not exists instant_refunds_ciudad_idx on instant_refunds (city_id, created_at desc);
create index if not exists instant_refunds_pedido_idx on instant_refunds (operation_id);
create index if not exists instant_refunds_cobro_idx on instant_refunds (payment_id);

create or replace function instant_refunds_antes() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare h help_requests; r refunds; p payments;
begin
  if tg_op = 'UPDATE' then
    if (to_jsonb(new) - 'user_id') = (to_jsonb(old) - 'user_id') and new.user_id is not null and fusion_en_curso(old.user_id, new.user_id) then return new; end if;
    if (to_jsonb(new) - 'state' - 'claim_until' - 'done_at') = (to_jsonb(old) - 'state' - 'claim_until' - 'done_at') and pg_trigger_depth() > 1
       and ((old.state = 'pending' and new.state in ('done', 'failed', 'fuera')) or (old.state = 'done' and new.state = 'failed')) then return new; end if;
    raise exception 'al momento: lo decidido no se cambia' using errcode = '23514', hint = 'momento_fijo';
  end if;
  select * into h from help_requests where id = new.help_id;
  if h.id is null or h.operation_id <> new.operation_id or h.business_id <> new.business_id or h.user_id is distinct from new.user_id or h.city_id <> new.city_id then raise exception 'al momento: no es de esa solicitud' using errcode = '23514', hint = 'momento_ajeno'; end if;
  if new.state = 'no' then return new; end if;
  select * into r from refunds where id = new.refund_id; select * into p from payments where id = new.payment_id;
  if new.state <> 'pending' or r.id is null or p.id is null or r.payment_id <> p.id or p.operation_id <> new.operation_id or p.user_id is distinct from new.user_id or r.amount_cents <> new.amount_cents or r.idem_key <> 'aym-' || new.help_id || '-p' || p.id
     or p.card_fingerprint is distinct from new.card_fingerprint then raise exception 'al momento: la devolución no es la de esa solicitud' using errcode = '23514', hint = 'momento_ajeno'; end if;
  return new;
end $$;
drop trigger if exists instant_refunds_antes on instant_refunds;
create trigger instant_refunds_antes before insert or update on instant_refunds for each row execute function instant_refunds_antes();

alter table instant_refunds enable row level security;
alter table instant_refunds force row level security;
drop policy if exists acceso on instant_refunds;
create policy acceso on instant_refunds to tolatino_app using ((select acceso_ve_todo())) with check ((select acceso_ve_todo()));

create table if not exists instant_blocks (
  id         bigint generated always as identity primary key,
  user_id    uuid not null references users (id),
  city_id    text not null references cities (id),
  cards      text[] not null default '{}',
  reason     text not null constraint instant_blocks_motivo check (char_length(btrim(reason)) between 5 and 300),
  created_by uuid not null references users (id),
  created_at timestamptz not null default now(),
  lifted_by  uuid references users (id),
  lifted_at  timestamptz,
  lifted_reason text constraint instant_blocks_motivo_fin check (char_length(btrim(lifted_reason)) between 5 and 300),
  constraint instant_blocks_fin check ((lifted_at is null) = (lifted_by is null) and (lifted_at is null) = (lifted_reason is null))
);
create unique index if not exists instant_blocks_uno on instant_blocks (user_id) where lifted_at is null;
create index if not exists instant_blocks_tarjetas on instant_blocks using gin (cards) where lifted_at is null;
create index if not exists instant_blocks_persona on instant_blocks (user_id);
create index if not exists instant_blocks_ciudad on instant_blocks (city_id);
create index if not exists instant_blocks_quien on instant_blocks (created_by);
create index if not exists instant_blocks_quien_fin on instant_blocks (lifted_by);

create or replace function instant_blocks_antes() returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  if old.lifted_at is null and new.lifted_at is not null and (to_jsonb(new) - 'lifted_at' - 'lifted_by' - 'lifted_reason') = (to_jsonb(old) - 'lifted_at' - 'lifted_by' - 'lifted_reason') then return new; end if;
  raise exception 'al momento: el bloqueo no se cambia, se levanta' using errcode = '23514', hint = 'momento_bloqueo';
end $$;
drop trigger if exists instant_blocks_antes on instant_blocks;
create trigger instant_blocks_antes before update on instant_blocks for each row execute function instant_blocks_antes();

alter table instant_blocks enable row level security;
alter table instant_blocks force row level security;
drop policy if exists acceso on instant_blocks;
create policy acceso on instant_blocks to tolatino_app using ((select acceso_ve_todo())) with check ((select acceso_ve_todo()));

-- La solicitud sigue a su devolución. Quien cierra o da por fallida una devolución ya tomó la solicitud antes que el cobro (cobros › bloquearCaso).
create or replace function refunds_al_momento() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare x instant_refunds; h help_requests; s text; antes boolean; ahora boolean;
begin
  select * into x from instant_refunds where refund_id = new.id;
  if x.id is null then return null; end if;
  s := case when new.status = 'done' then 'done' when new.status = 'failed' then 'failed' when new.manual_at is not null then 'fuera' else 'pending' end;
  if s = x.state then return null; end if;
  select * into h from help_requests where id = x.help_id for update;
  update instant_refunds set state = s, done_at = case when s in ('done', 'fuera') then now() else done_at end, claim_until = case when s = 'done' then now() + make_interval(days => claim_days) end where id = x.id;
  antes := x.state in ('done', 'fuera'); ahora := s in ('done', 'fuera');
  if ahora and not antes then update help_requests set refunded_cents = refunded_cents + x.amount_cents, updated_at = now() where id = h.id; end if;
  if antes and not ahora then update help_requests set refunded_cents = greatest(0, refunded_cents - x.amount_cents), updated_at = now() where id = h.id; end if;
  -- No se hizo: la contesta el negocio, con plazo nuevo. Si la venta es de un dueño anterior, el equipo. Lo que ya pasó al equipo o se cerró se queda ahí.
  if s = 'failed' and h.status = 'answered' and h.reply_by is null then
    if operacion_de_dueno_anterior(h.business_id, h.operation_id) then
      update help_requests set status = 'escalated', escalated_at = now(), escalated_by = 'system', reply = null, reply_at = null, solved = null, solved_at = null, updated_at = now() where id = h.id;
      insert into queue_items (queue, subject_kind, subject_id, business_id, city_id, priority) values ('sop', 'help_request', h.id::text, h.business_id, h.city_id, 'normal') on conflict do nothing;
    else
      update help_requests set status = 'open', respond_by = plazo_ayuda(h.business_id, now()), reply = null, reply_at = null, solved = null, solved_at = null, updated_at = now() where id = h.id;
    end if;
  end if;
  return null;
end $$;
drop trigger if exists refunds_al_momento on refunds;
create trigger refunds_al_momento after update of status, manual_at on refunds for each row when (new.idem_key like 'aym-%') execute function refunds_al_momento();

insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, sms_enlace, biz_pref, sms_promo, body_plazo, biz_parte, biz_suyo, title, body)
select v.key, v.grp, null, false, 'nunca', true, t.push_private, t.app, t.sms_enlace, t.biz_pref, t.sms_promo, null, t.biz_parte, t.biz_suyo, v.title::jsonb, v.body::jsonb
  from (values
    ('biz_ayuda_momento', 'biz', 'biz_help', '{"es":"Una devolución al momento","en":"An instant refund"}', '{"es":"{cliente} recibió {monto} por el pedido #{num}.{dinero}","en":"{cliente} got {monto} for order #{num}.{dinero}"}'),
    ('biz_ayuda_vuelve', 'biz', 'biz_help', '{"es":"Te toca contestar una ayuda","en":"A help request needs your reply"}', '{"es":"El banco no aceptó la devolución del pedido #{num}. Contéstale a {cliente} en {horas}.","en":"The bank did not accept the refund for order #{num}. Reply to {cliente} within {horas}."}')
  ) v(key, grp, base, title, body) join notif_templates t on t.key = v.base
on conflict (key) do nothing;

revoke execute on function instant_refunds_antes(), refunds_al_momento() from public;
select tolatino_privilegios();
commit;
