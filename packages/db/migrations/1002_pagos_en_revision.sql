-- 1002 · 24 dic (decisión IY, segunda parte) · Seguridad · S-46 · Lo pagado que ya iba en camino cuando el equipo frena un negocio, y el anuncio suelto.
--   · payment_reviews: lo pagado que ya había empezado (un pedido en camino, un estimado pagado) espera la decisión del equipo con un plazo de 24 horas. La persona lee que lo
--     estamos revisando y para cuándo le contestamos; vencido el plazo, alerta de dinero. Una abierta por operación. La decide el equipo; nada se borra.
--   · business_members.pay_frozen_at y pay_frozen_by los cambian solo el equipo o el sistema, como la pausa de member_payout_accounts (0700).
--   · La causa «suspension» de un negocio suspendido por seguridad nace con el texto neutro que el dueño lee en Cobros; el motivo del equipo queda en la auditoría.
--   · Avisos: el pago en revisión, su respuesta, el anuncio que ya no está y lo pagado por él.
-- compatible: tabla, índice y plantillas nuevas, que la app anterior no lee; los disparadores no cambian lo que ella ya hace como equipo o sistema. Repetible. Nada se borra.
-- Vuelta atrás: drop trigger business_members_congelar_quien; businesses_pausa_pagos como en 0700; la tabla y las plantillas pueden quedarse.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

create table if not exists payment_reviews (
  id bigint generated always as identity primary key,
  operation_id bigint not null references operations(id),
  business_id text not null references businesses(id),
  city_id text not null references cities(id),
  member_id uuid references business_members(id),
  opened_at timestamptz not null default now(),
  due_at timestamptz not null check (due_at > opened_at),
  told_at timestamptz,
  alerted_at timestamptz,
  decided_at timestamptz check (decided_at >= opened_at),
  decision text check (decision in ('devuelto', 'banco', 'dejar', 'soltado')),
  decided_by uuid references users(id),
  reason text check (char_length(reason) <= 300),
  constraint payment_reviews_decidida check ((decided_at is null) = (decision is null))
);
create unique index if not exists payment_reviews_abierta_uq on payment_reviews (operation_id) where decided_at is null;
create index if not exists payment_reviews_operacion_idx on payment_reviews (operation_id, opened_at desc);
create index if not exists payment_reviews_negocio_idx on payment_reviews (business_id, opened_at desc);
create index if not exists payment_reviews_vence_idx on payment_reviews (due_at) where decided_at is null;
alter table payment_reviews enable row level security;
alter table payment_reviews force row level security;
drop policy if exists acceso on payment_reviews;
create policy acceso on payment_reviews to tolatino_app using ((select acceso_ve_todo())) with check ((select acceso_ve_todo()));

-- Decidida no se reabre ni cambia de operación; y no se borra.
create or replace function payment_reviews_fija() returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  if tg_op = 'DELETE' then
    if acceso_es_dueno() then return old; end if;
    raise exception 'payment_reviews: una revisión no se borra' using errcode = '42501';
  end if;
  if (new.operation_id, new.business_id, new.opened_at, new.due_at) is distinct from (old.operation_id, old.business_id, old.opened_at, old.due_at)
     or old.decided_at is not null and (new.decided_at, new.decision, new.decided_by, new.reason) is distinct from (old.decided_at, old.decision, old.decided_by, old.reason) then
    raise exception 'payment_reviews: una revisión se decide una vez';
  end if;
  return new;
end $$;
drop trigger if exists payment_reviews_fija on payment_reviews;
create trigger payment_reviews_fija before update or delete on payment_reviews for each row execute function payment_reviews_fija();

create index if not exists items_por_seguridad_idx on items (updated_at) where hidden_cause = 'seguridad';

create or replace function business_members_congelar_quien() returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  if coalesce(acceso_es_dueno() or acceso_ve_todo(), false) then return new; end if;
  if tg_op = 'INSERT' then
    if new.pay_frozen_at is null and new.pay_frozen_by is null then return new; end if;
  elsif (new.pay_frozen_at, new.pay_frozen_by) is not distinct from (old.pay_frozen_at, old.pay_frozen_by) then return new;
  end if;
  raise exception 'acceso: los pagos de una persona del equipo los congelan y los sueltan solo el equipo de To''Latino o el sistema' using errcode = '42501';
end $$;
drop trigger if exists business_members_congelar_quien on business_members;
create trigger business_members_congelar_quien before insert or update on business_members for each row execute function business_members_congelar_quien();

-- Como en 0700, y con el texto neutro si es por seguridad. Uno ya suspendido que pasa a seguridad cambia de causa: la suya se cierra y nace otra con el texto neutro.
create or replace function businesses_pausa_pagos() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare neutro constant text := 'Los pagos están en pausa mientras To''Latino revisa la cuenta. Escribe a Soporte si tienes dudas.';
begin
  if new.status = 'suspended' then
    if new.hidden_cause = 'seguridad' and old.status = 'suspended' then
      update payout_holds set released_at = greatest(now(), held_at), released_by = new.status_by where business_id = new.id and cause = 'suspension' and released_at is null and reason is distinct from neutro;
    end if;
    insert into payout_holds (business_id, cause, reason, held_by) values (new.id, 'suspension', case when new.hidden_cause = 'seguridad' then neutro else left(new.status_reason, 500) end, new.status_by)
    on conflict (business_id, cause) where released_at is null do nothing;
  elsif new.status not in ('closed', 'merged') then
    update payout_holds set released_at = greatest(now(), held_at), released_by = new.status_by where business_id = new.id and cause = 'suspension' and released_at is null;
  end if;
  return null;
end $$;
revoke execute on function businesses_pausa_pagos() from public;
drop trigger if exists businesses_pausa_pagos on businesses;
create trigger businesses_pausa_pagos after update of status, hidden_cause on businesses for each row
  when (old.status is distinct from new.status or (new.status = 'suspended' and new.hidden_cause = 'seguridad' and old.hidden_cause is distinct from new.hidden_cause)) execute function businesses_pausa_pagos();

insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, biz_pref, title, body) values
  ('seg_pago_rev', 'tx', null, true, 'sin_push', true, false, 'cliente', null, '{"es":"Estamos revisando tu pago","en":"We are reviewing your payment"}',
    '{"es":"Estamos revisando tu pago de {numero}. Te contestamos antes de {cuando}.","en":"We are reviewing your payment for {numero}. We will answer you before {cuando}."}'),
  ('seg_pago_igual', 'tx', null, true, 'sin_push', true, false, 'cliente', null, '{"es":"Ya revisamos tu pago","en":"We reviewed your payment"}',
    '{"es":"Tu pago de {numero} se queda como está. Si algo salió mal, ábrelo en la app y pide ayuda.","en":"Your payment for {numero} stays as it is. If something went wrong, open it in the app and ask for help."}'),
  ('anuncio_fuera', 'tx', null, true, 'sin_push', true, false, 'cliente', null, '{"es":"Este anuncio ya no está disponible","en":"This listing is no longer available"}',
    '{"es":"{item}: este anuncio ya no está disponible. No envíes dinero por fuera de To''Latino.","en":"{item}: this listing is no longer available. Do not send money outside To''Latino."}'),
  ('seg_cx_anuncio', 'tx', null, true, 'sin_push', true, false, 'cliente', null, '{"es":"Se canceló lo que tenías","en":"What you had was cancelled"}',
    '{"es":"Lo que pediste en {negocio} ya no está disponible: {cosa} {numero} se canceló. No es culpa tuya. {dinero}","en":"What you asked for at {negocio} is no longer available: {cosa} {numero} was cancelled. It is not your fault. {dinero}"}')
on conflict (key) do nothing;

select tolatino_privilegios();
commit;
