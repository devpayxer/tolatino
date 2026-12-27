-- 1281 · 24 dic · C-11a · Tarjeta en garantía de una mesa (docs/diseno/plan/c11a-fila-y-garantia.md §2; EA, pregunta 4)
--   · Interruptor «mesa_garantia», apagado: NO encender sin el visto bueno del abogado. Apagado, nadie la ve, nadie la activa y nada se cobra (lo que quedó abierto se suelta).
--   · reservation_settings: el restaurante la activa, dice cuánto por persona (hasta $25) y desde cuántas personas.
--   · reservation_guarantees: una por reservación, con lo que el cliente leyó y aceptó (monto exacto, hasta cuándo cancela gratis, tarjeta). Un ajuste nuevo no la cambia. El monto nunca
--     sube. Sus estados los manda la base: active → released | due; due → disputed | released | charging; disputed → due | released; charging → charged | owed_back | failed | due | released;
--     charged → owed_back → refunded. Nada se borra.
--   · Lo que pasa con la reservación mueve su garantía AQUÍ, en la misma transacción y venga de donde venga (operations_mesa_garantia): solo «No llegaron» (marcado dentro de las 48 horas
--     de la hora) o cancelar una confirmada pasada su hora de cancelar gratis dejan el cargo pendiente, a 48 horas. Todo lo demás la suelta entera: la canceló el restaurante, cambió la
--     hora él, nunca se confirmó, vencieron los plazos o el cliente llegó.
--   · offsession_charges admite el cobro «mesa» (la misma intención, llave y barrido que el plan y la renta). El cobro entra al libro como uno más (payments, kind full).
--   · Los avisos que se deben quedan anotados con el cambio de estado (notice_owed): si el proceso se corta, el barrido los manda, una vez.
--   · La marca y los últimos 4 de la tarjeta no se copian aquí: los lee su dueño por tarjeta_resumen (0466).
-- Vuelta atrás: apagar mesa_garantia y esperar a que no quede ningún cobro «mesa» en camino (offsession_charges, pending): la app anterior los tomaría por una renovación. Con eso, la tabla
--   y las columnas pueden quedarse. Repetible.
-- compatible: una tabla nueva, tres columnas con su valor de fábrica (apagada) y un tipo más de cobro; apagada, la app anterior no encuentra nada suyo. Repetible.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

insert into feature_flags (key, enabled, scopable, note) values ('mesa_garantia', false, true, 'C-11a · Tarjeta en garantía de una mesa. Apagada: NO encender sin el visto bueno del abogado. Encendida, cada restaurante decide si la activa.') on conflict (key) do nothing;

alter table reservation_settings
  add column if not exists guarantee_on boolean not null default false,
  add column if not exists guarantee_cents integer not null default 1000,
  add column if not exists guarantee_from smallint not null default 6;
alter table reservation_settings drop constraint if exists reservation_settings_garantia;
alter table reservation_settings add constraint reservation_settings_garantia check (guarantee_cents between 100 and 2500 and guarantee_from between 1 and 20);

create table if not exists reservation_guarantees (
  operation_id     bigint primary key references operations (id),
  city_id          text references cities (id),
  business_id      text not null references businesses (id),
  user_id          uuid not null references users (id),
  per_person_cents integer not null check (per_person_cents between 100 and 2500),
  party_size       smallint not null check (party_size between 1 and 40),
  amount_cents     integer not null check (amount_cents > 0),
  cancel_free_h    smallint not null check (cancel_free_h between 0 and 72),
  free_until       timestamptz not null,
  pm               text not null check (pm ~ '^pm_[A-Za-z0-9_]{3,200}$'),
  terms            jsonb not null,                                   -- lo que leyó, en los dos idiomas
  status           text not null default 'active' check (status in ('active', 'due', 'disputed', 'charging', 'charged', 'failed', 'owed_back', 'refunded', 'released')),
  cause            text check (cause in ('noshow', 'late')),         -- por qué se debe
  reason           text check (reason ~ '^[a-z_]{2,40}$'),           -- por qué quedó en su estado
  due_at           timestamptz,                                      -- desde cuándo se puede cobrar
  forgiven_at      timestamptz,                                      -- perdonada mientras el cobro iba en camino: si sale, se devuelve
  decided_by       uuid references users (id),
  payment_id       bigint references payments (id),
  accepted_at      timestamptz not null default now(),
  status_at        timestamptz not null default now(),
  notice_owed      text check (notice_owed in ('due', 'disputed', 'charged', 'failed', 'released', 'refunded')),
  notice_from      text check (notice_from in ('active', 'due', 'disputed', 'charging', 'charged', 'owed_back')),
  check (amount_cents <= per_person_cents * party_size),
  check (status in ('active', 'released') or (cause is not null and due_at is not null)),
  check (status not in ('charged', 'owed_back', 'refunded') or payment_id is not null)
);
create index if not exists reservation_guarantees_abiertas on reservation_guarantees (status, status_at) where status in ('active', 'due', 'disputed', 'charging', 'owed_back');
create index if not exists reservation_guarantees_avisos on reservation_guarantees (status_at) where notice_owed is not null;
create index if not exists reservation_guarantees_tarjeta on reservation_guarantees (user_id, pm);
create index if not exists reservation_guarantees_negocio on reservation_guarantees (business_id, accepted_at desc);
create index if not exists reservation_guarantees_ciudad on reservation_guarantees (city_id, accepted_at desc);
create index if not exists reservation_guarantees_pago on reservation_guarantees (payment_id) where payment_id is not null;
create index if not exists reservation_guarantees_decidio on reservation_guarantees (decided_by) where decided_by is not null;

create or replace function reservation_guarantees_antes() returns trigger language plpgsql as $$
begin
  if tg_op = 'DELETE' then raise exception 'mesa_garantia: no se borra (estados)'; end if;
  if tg_op = 'INSERT' then
    if new.status <> 'active' or new.cause is not null or new.payment_id is not null then raise exception 'mesa_garantia: nace activa y sin deber nada'; end if;
    if not exists (select 1 from operations o where o.id = new.operation_id and o.kind = 'table' and o.business_id = new.business_id and o.user_id = new.user_id and o.status in ('pending', 'confirmed')) then
      raise exception 'mesa_garantia: no es de esa reservación';
    end if;
    return new;
  end if;
  if (new.operation_id, new.city_id, new.business_id, new.user_id, new.per_person_cents, new.cancel_free_h, new.pm, new.terms, new.accepted_at)
     is distinct from (old.operation_id, old.city_id, old.business_id, old.user_id, old.per_person_cents, old.cancel_free_h, old.pm, old.terms, old.accepted_at) then
    raise exception 'mesa_garantia: lo que el cliente aceptó no cambia';
  end if;
  if new.amount_cents > old.amount_cents then raise exception 'mesa_garantia: el monto nunca sube'; end if;
  if (new.amount_cents, new.party_size, new.free_until) is distinct from (old.amount_cents, old.party_size, old.free_until) and (old.status <> 'active' or new.status <> 'active') then
    raise exception 'mesa_garantia: con el cargo en curso el monto y el plazo no cambian';
  end if;
  if old.payment_id is not null and new.payment_id is distinct from old.payment_id then raise exception 'mesa_garantia: un solo cobro por reservación'; end if;
  if old.cause is not null and new.cause is distinct from old.cause then raise exception 'mesa_garantia: la causa no cambia'; end if;
  if old.forgiven_at is not null and new.forgiven_at is distinct from old.forgiven_at then raise exception 'mesa_garantia: perdonada una vez'; end if;
  if new.status is distinct from old.status then
    if not (case old.status
      when 'active' then new.status in ('released', 'due')
      when 'due' then new.status in ('disputed', 'released', 'charging')
      when 'disputed' then new.status in ('due', 'released')
      when 'charging' then new.status in ('charged', 'owed_back', 'failed', 'due', 'released')
      when 'charged' then new.status = 'owed_back'
      when 'owed_back' then new.status = 'refunded'
      else false end) then raise exception 'mesa_garantia_estado: % no pasa a %', old.status, new.status; end if;
    -- Nadie cobra antes de las 48 horas que se le dijeron, ni sin que su aviso haya salido, ni lo que ya se perdonó.
    if new.status = 'charging' and (new.due_at > now() or new.forgiven_at is not null or new.notice_owed is not null) then raise exception 'mesa_garantia: todavía no se puede cobrar'; end if;
    if new.status = 'charged' and new.forgiven_at is not null then raise exception 'mesa_garantia: se perdonó: lo cobrado se devuelve'; end if;
    new.status_at := now();
    -- El aviso que se debe. Soltarla sin que se debiera nada no avisa; volver a deberse (lo decidió el equipo, o Stripe nunca recibió el cobro) tampoco: el cliente lee el cobro.
    new.notice_from := old.status;
    new.notice_owed := case
      when new.status = 'due' and old.status <> 'active' then null
      when new.status = 'released' and old.status = 'active' then null
      when new.status = 'refunded' and new.reason = 'devuelta_aparte' then null -- la devolvió el equipo o el banco: su aviso ya salió por ahí
      when new.status in ('due', 'disputed', 'charged', 'failed', 'released', 'refunded') then new.status
      else null end;
  end if;
  return new;
end $$;
drop trigger if exists reservation_guarantees_antes on reservation_guarantees;
create trigger reservation_guarantees_antes before insert or update or delete on reservation_guarantees for each row execute function reservation_guarantees_antes();

create or replace function mesa_garantia_sigue() returns trigger language plpgsql as $$
declare
  g reservation_guarantees%rowtype;
begin
  select * into g from reservation_guarantees where operation_id = new.id for update;
  if not found then return null; end if;
  if g.status = 'active' then
    if not flag_en_ciudad('mesa_garantia', g.city_id) then
      update reservation_guarantees set status = 'released', reason = 'apagada' where operation_id = new.id; -- To'Latino la apagó: nadie llega a deber nada
    elsif new.status = 'cancelled' then
      -- Solo si cancela el cliente una confirmada, pasada su hora de cancelar gratis y sin que el restaurante le tenga propuesta otra hora.
      if new.cancelled_by = 'user' and old.status = 'confirmed' and old.status_detail is null and now() > g.free_until
         and not exists (select 1 from change_proposals p where p.operation_id = new.id and p.side = 'business' and p.status = 'open') then
        update reservation_guarantees set status = 'due', cause = 'late', reason = 'cancelo_tarde', due_at = now() + interval '48 hours' where operation_id = new.id;
      else
        update reservation_guarantees set status = 'released', reason = case new.cancelled_by when 'user' then 'a_tiempo' when 'business' then 'cancelo_negocio' else 'cancelada' end where operation_id = new.id;
      end if;
    elsif new.status in ('declined', 'expired') then
      update reservation_guarantees set status = 'released', reason = 'no_confirmada' where operation_id = new.id;
    elsif new.status = 'done' and new.status_detail = 'noshow' then
      if old.status = 'confirmed' and old.status_detail is null and now() between new.scheduled_at and new.scheduled_at + interval '48 hours' then
        update reservation_guarantees set status = 'due', cause = 'noshow', reason = 'no_llego', due_at = now() + interval '48 hours' where operation_id = new.id;
      else
        update reservation_guarantees set status = 'released', reason = 'marcada_tarde' where operation_id = new.id;
      end if;
    elsif new.status = 'done' then
      update reservation_guarantees set status = 'released', reason = 'vino' where operation_id = new.id;
    elsif new.status = 'confirmed' and old.status = 'change_proposed' then
      update reservation_guarantees set status = 'released', reason = 'cambio_negocio' where operation_id = new.id;
    elsif new.status = 'confirmed' and old.status = 'pending' then
      -- Al confirmarla tiene al menos 30 minutos para cancelar gratis.
      update reservation_guarantees set free_until = greatest(free_until, now() + interval '30 minutes') where operation_id = new.id;
    elsif (new.scheduled_at, new.party_size) is distinct from (old.scheduled_at, old.party_size) then
      -- Un cambio que pidió el cliente: el monto nunca sube; el plazo se mueve con la hora nueva solo si todavía podía cancelar gratis.
      update reservation_guarantees set party_size = coalesce(new.party_size, g.party_size), amount_cents = least(g.amount_cents, g.per_person_cents * coalesce(new.party_size, g.party_size)),
             free_until = case when now() <= g.free_until then greatest(new.scheduled_at - make_interval(hours => g.cancel_free_h), now() + interval '30 minutes') else g.free_until end
       where operation_id = new.id;
    end if;
  elsif g.cause = 'noshow' and old.status_detail = 'noshow' and new.status_detail is distinct from 'noshow' then
    -- «Sí vinieron»: antes de cobrarse se suelta; ya cobrada, se debe entera; en camino, si sale se devuelve.
    if g.status in ('due', 'disputed') then update reservation_guarantees set status = 'released', reason = 'si_vino' where operation_id = new.id;
    elsif g.status = 'charging' and g.forgiven_at is null then update reservation_guarantees set forgiven_at = now(), reason = 'si_vino' where operation_id = new.id;
    elsif g.status = 'charged' then update reservation_guarantees set status = 'owed_back', reason = 'si_vino' where operation_id = new.id;
    end if;
  end if;
  return null;
end $$;
drop trigger if exists operations_mesa_garantia on operations;
create trigger operations_mesa_garantia after update of status, status_detail, scheduled_at, party_size on operations
  for each row when (new.kind = 'table' and (new.status, new.status_detail, new.scheduled_at, new.party_size) is distinct from (old.status, old.status_detail, old.scheduled_at, old.party_size))
  execute function mesa_garantia_sigue();

do $$
declare
  tipo_nuevo constant text := 'mesa';
  de_hoy text; ampliada text;
begin
  select pg_get_constraintdef(oid) into de_hoy from pg_constraint where conrelid = 'offsession_charges'::regclass and conname = 'offsession_charges_kind_check';
  if position(quote_literal(tipo_nuevo) in coalesce(de_hoy, '')) > 0 then return; end if;
  ampliada := regexp_replace(regexp_replace(de_hoy, '\s+NOT VALID$', ''), '^(CHECK \(\(kind = ANY \(ARRAY\[[^]]*)\]', '\1, ' || quote_literal(tipo_nuevo) || '::text]');
  if ampliada is null or position(quote_literal(tipo_nuevo) in ampliada) = 0 then raise exception 'offsession_charges_kind_check no tiene la forma esperada: %', coalesce(de_hoy, '(no existe)'); end if;
  alter table offsession_charges drop constraint offsession_charges_kind_check;
  execute format('alter table offsession_charges add constraint %I %s not valid', 'offsession_charges_kind_check', ampliada);
  alter table offsession_charges validate constraint offsession_charges_kind_check;
end $$;

insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, biz_pref, title, body) values
  ('mesa_gar_debe', 'tx', null, true, 'sin_push', true, false, 'cliente', null, '{"es":"Un cargo por tu mesa","en":"A charge for your table"}', '{"es":"{negocio}: {porque} Se cobrarán {monto} en tu tarjeta el {hasta}. Si no es así, dilo antes en tu reservación.","en":"{negocio}: {porque} {monto} will be charged to your card on {hasta}. If that is not right, say so in your reservation before then."}'),
  ('mesa_gar_cobrada', 'tx', null, false, 'nunca', true, false, 'cliente', null, '{"es":"Se cobró tu garantía","en":"Your guarantee was charged"}', '{"es":"{negocio}: se cobraron {monto} en tu tarjeta por tu mesa del {dia}. {porque}","en":"{negocio}: {monto} was charged to your card for your table on {dia}. {porque}"}'),
  ('mesa_gar_libre', 'tx', null, false, 'nunca', true, false, 'cliente', null, '{"es":"No se te cobra nada","en":"You are not charged"}', '{"es":"Tu mesa del {dia} en {negocio} queda sin cargo. Tu tarjeta ya no está en garantía.","en":"There is no charge for your table on {dia} at {negocio}. Your card is no longer held as a guarantee."}'),
  ('mesa_gar_devuelta', 'tx', null, false, 'nunca', true, false, 'cliente', null, '{"es":"Te devolvieron la garantía","en":"Your guarantee was refunded"}', '{"es":"{negocio}: se devolvieron {monto} a tu tarjeta por tu mesa del {dia}. Tu banco puede tardar unos días en mostrarlo.","en":"{negocio}: {monto} was refunded to your card for your table on {dia}. Your bank may take a few days to show it."}'),
  ('biz_mesa_gar_disputa', 'biz', null, false, 'nunca', true, false, 'negocio', 'reservas', '{"es":"Un cliente no está de acuerdo con el cargo","en":"A customer disagrees with the charge"}', '{"es":"{cliente} no está de acuerdo con el cargo de {monto} por la mesa {num}. No se cobra hasta que lo mire To’Latino. Si tiene razón, quita tú el cargo.","en":"{cliente} disagrees with the {monto} charge for table {num}. It is not charged until To’Latino reviews it. If they are right, remove the charge yourself."}'),
  ('biz_mesa_gar_cobrada', 'biz', null, false, 'nunca', true, false, 'negocio', 'reservas', '{"es":"Se cobró una garantía","en":"A guarantee was charged"}', '{"es":"Se cobraron {monto} a {cliente} por la mesa {num} del {dia}.","en":"{monto} was charged to {cliente} for table {num} on {dia}."}'),
  ('biz_mesa_gar_nopaso', 'biz', null, false, 'nunca', true, false, 'negocio', 'reservas', '{"es":"No se pudo cobrar una garantía","en":"A guarantee could not be charged"}', '{"es":"El banco rechazó el cargo de {monto} a {cliente} por la mesa {num} del {dia}. No se intenta otra vez.","en":"The bank declined the {monto} charge to {cliente} for table {num} on {dia}. It is not tried again."}'),
  ('biz_mesa_gar_libre', 'biz', null, false, 'nunca', true, false, 'negocio', 'reservas', '{"es":"Una garantía quedó sin cargo","en":"A guarantee was not charged"}', '{"es":"La mesa {num} del {dia} de {cliente} queda sin cargo. {porque}","en":"There is no charge for {cliente}’s table {num} on {dia}. {porque}"}')
on conflict (key) do nothing;
select tolatino_privilegios();
commit;
