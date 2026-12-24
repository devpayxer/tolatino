-- 1167 · 23 dic · Al fusionar dos cuentas, lo vivo de la persona pasa con ella (hallazgo ADM-17).
--   · Lo que la app mueve (apps/web/lib/datos/fusionar.ts, LO_VIVO): los boletos que todavía entran, su transferencia en camino, su pase de Wallet, su apartado,
--     su RSVP, su lugar en las listas de espera y su cupón canjeado sin usar. Estos disparadores no dejaban cambiar de quién es la fila; ahora sí, SOLO dentro de esa fusión
--     (fusion_en_curso: de ESA cuenta a ESA otra) y SOLO si no cambia nada más de la fila (to_jsonb sin esa columna es igual). Lo comprado, su nombre, su estado y su uso no cambian; después la app sube la versión del QR (qr_ver): sale uno nuevo y el anterior ya no entra.
--   · cup_fusionar: los canjes solo los escriben las funciones cup_*; esta pasa los códigos vivos, salvo el que la cuenta que queda ya canjeó y el de un negocio suyo.
--   · mon_devolver y coin_entries_antes: las monedas de un canje que vence vuelven a la cuenta en que terminó la persona (la suya, si no se fusionó).
--   · notif_templates: «cuenta_fusionada», el aviso a la persona en la cuenta que queda.
--   · ticket_log: el paso «fusion», para que la historia del boleto diga por qué cambió de cuenta.
-- Lo demás de cada función es igual que en su definición anterior (0109, 0129, 0108, 0107, 0181 y 0103).
--
-- compatible: la versión anterior de la app no usa nada nuevo y todo lo que hacía sigue igual. Vuelta atrás: la app anterior deja estas filas donde estaban. Repetible.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

alter table ticket_log drop constraint if exists ticket_log_kind_check;
alter table ticket_log add constraint ticket_log_kind_check check (kind in ('emitido', 'reenviado', 'reemitido', 'anulado', 'cobro_fallido', 'transfer_enviado', 'transfer_cancelado', 'transfer_vencido', 'transferido', 'recibido', 'cancelado', 'devuelto', 'cortesia', 'cortesia_recibida', 'nombre', 'fusion')) not valid;
alter table ticket_log validate constraint ticket_log_kind_check;

create or replace function tickets_antes() returns trigger language plpgsql as $$
declare d event_dates; pm text;
begin
  if tg_op = 'DELETE' then raise exception 'un boleto no se borra: se anula o se devuelve (estados)'; end if;
  if tg_op = 'INSERT' then
    if new.code is null or new.code = '' then new.code := bol_codigo(); end if;
    select * into d from event_dates where id = new.event_date_id;
    if not found then raise exception 'esa fecha no existe'; end if;
    select pay_mode into pm from operations where id = new.operation_id;
    if new.kind = 'comp' and pm is distinct from 'none' then raise exception 'cortesia_sin_dinero: una cortesía va en una orden sin cobro'; end if;
    if new.kind = 'paid' and pm is distinct from 'app' then raise exception 'un boleto pagado va en una orden cobrada en la app'; end if;
    new.event_id := d.event_id; new.city_id := d.city_id; new.status := 'valid'; new.qr_ver := 1; new.replaced_by := null; new.void_reason := null;
    new.created_at := now(); new.updated_at := now();
    return new;
  end if;
  if (new.code, new.event_id, new.event_date_id, new.city_id, new.ticket_type_id, new.table_id, new.operation_id, new.admits, new.kind, new.price_cents, new.fee_cents, new.discount_cents, new.created_at, new.valid_days,
      new.comp_name, new.comp_phone_enc, new.comp_by)
     is distinct from (old.code, old.event_id, old.event_date_id, old.city_id, old.ticket_type_id, old.table_id, old.operation_id, old.admits, old.kind, old.price_cents, old.fee_cents, old.discount_cents, old.created_at, old.valid_days,
      old.comp_name, old.comp_phone_enc, old.comp_by) then
    raise exception 'lo comprado en un boleto no cambia';
  end if;
  if old.holder_user_id is not null and new.holder_user_id is not null and new.holder_user_id <> old.holder_user_id
     and not (fusion_en_curso(old.holder_user_id, new.holder_user_id) and (to_jsonb(new) - 'holder_user_id') = (to_jsonb(old) - 'holder_user_id')) then
    raise exception 'el dueño de un boleto no cambia: se transfiere (nace otro boleto)';
  end if;
  if new.status is distinct from old.status then
    if old.status in ('void', 'refunded', 'replaced') then raise exception 'un boleto anulado, devuelto o reemplazado no vuelve'; end if;
    if old.status = 'used' and new.status not in ('refunded', 'void') then raise exception 'un boleto usado solo se devuelve o se anula'; end if;
    if new.status = 'refunded' and old.kind = 'comp' then raise exception 'cortesia_sin_dinero: una cortesía no se devuelve, se anula'; end if;
  end if;
  if new.qr_ver < old.qr_ver then raise exception 'la versión del QR solo sube'; end if;
  new.updated_at := now();
  return new;
end $$;

create or replace function ticket_transfers_antes() returns trigger language plpgsql as $$
begin
  if tg_op = 'DELETE' then raise exception 'una transferencia no se borra (estados)'; end if;
  if tg_op = 'INSERT' then
    new.status := 'pending'; new.new_ticket_id := null; new.claimed_by := null; new.claimed_at := null; new.ended_at := null; new.created_at := now();
    return new;
  end if;
  if (new.kind, new.ticket_id, new.operation_id, new.event_date_id, new.city_id, new.from_user_id, new.to_phone_enc, new.to_phone_hash, new.to_last2, new.claim_hash, new.expires_at, new.created_at)
     is distinct from (old.kind, old.ticket_id, old.operation_id, old.event_date_id, old.city_id, old.from_user_id, old.to_phone_enc, old.to_phone_hash, old.to_last2, old.claim_hash, old.expires_at, old.created_at)
     and not (fusion_en_curso(old.from_user_id, new.from_user_id) and (to_jsonb(new) - 'from_user_id') = (to_jsonb(old) - 'from_user_id')) then
    raise exception 'de una transferencia solo cambia su estado';
  end if;
  if new.status is distinct from old.status and old.status <> 'pending' then raise exception 'esa transferencia ya terminó'; end if;
  if new.status = 'claimed' and old.status = 'pending' and old.expires_at <= now() then raise exception 'esa transferencia ya venció'; end if;
  return new;
end $$;

create or replace function ticket_passes_antes() returns trigger language plpgsql as $$
begin
  if tg_op = 'DELETE' then raise exception 'un pase no se borra: se anula'; end if;
  if tg_op = 'INSERT' then
    new.version := 1; new.google_synced_version := 0; new.voided_at := null; new.void_reason := null; new.created_at := now(); new.updated_at := now();
    select t.city_id into new.city_id from tickets t where t.id = new.ticket_id;
    if not exists (select 1 from tickets t join event_dates d on d.id = t.event_date_id join events e on e.id = t.event_id
                    where t.id = new.ticket_id and t.holder_user_id = new.issued_to and t.status in ('valid', 'used')
                      and d.status = 'scheduled' and e.status not in ('cancelled', 'rejected') and d.ends_at > now()) then
      raise exception 'pase: solo para un boleto vivo de quien lo tiene';
    end if;
    return new;
  end if;
  if (new.ticket_id, new.city_id, new.platform, new.serial, new.issued_to, new.created_at, new.pass_type_id, new.google_class_id, new.google_object_id)
     is distinct from (old.ticket_id, old.city_id, old.platform, old.serial, old.issued_to, old.created_at, old.pass_type_id, old.google_class_id, old.google_object_id)
     and not (fusion_en_curso(old.issued_to, new.issued_to) and (to_jsonb(new) - 'issued_to') = (to_jsonb(old) - 'issued_to')) then
    raise exception 'pase: lo emitido no cambia';
  end if;
  if (new.version, new.voided_at, new.void_reason) is distinct from (old.version, old.voided_at, old.void_reason) and coalesce(current_setting('tl.pase', true), '') <> 'si' then
    raise exception 'pase: la versión y el estado los lleva la base (pase_tocar)';
  end if;
  if new.version < old.version then raise exception 'pase: la versión solo sube'; end if;
  if old.voided_at is not null and new.voided_at is null then raise exception 'pase: un pase anulado no vuelve'; end if;
  if new.token_gen < old.token_gen then raise exception 'pase: la generación del token solo sube'; end if;
  return new;
end $$;

create or replace function ticket_holds_antes() returns trigger language plpgsql as $$
begin
  if tg_op = 'DELETE' then raise exception 'un apartado no se borra: vence, se suelta o se convierte'; end if;
  if tg_op = 'UPDATE' then
    if (new.user_id, new.event_id, new.event_date_id, new.lines, new.code_id, new.subtotal_cents, new.discount_cents, new.total_cents, new.created_at)
       is distinct from (old.user_id, old.event_id, old.event_date_id, old.lines, old.code_id, old.subtotal_cents, old.discount_cents, old.total_cents, old.created_at)
       and not (fusion_en_curso(old.user_id, new.user_id) and (to_jsonb(new) - 'user_id') = (to_jsonb(old) - 'user_id')) then
      raise exception 'lo apartado y su precio no cambian';
    end if;
    -- Un apartado convertido o soltado no vuelve; uno vencido vuelve solo si se aparta otra vez al pagar (con su existencia).
    if old.status in ('converted', 'released') and new.status is distinct from old.status then raise exception 'ese apartado ya terminó'; end if;
    if old.status = 'expired' and new.status not in ('expired', 'held') then raise exception 'un apartado vencido solo vuelve a apartarse'; end if;
  end if;
  new.updated_at := now();
  return new;
end $$;

create or replace function rsvps_antes() returns trigger language plpgsql as $$
declare d event_dates; e events; ab text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; i int; antes int := 0;
begin
  if tg_op = 'DELETE' then raise exception 'un RSVP no se borra: se cancela'; end if;
  if tg_op = 'UPDATE' then
    if (new.event_date_id, new.event_id, new.city_id, new.user_id, new.door_code, new.created_at) is distinct from (old.event_date_id, old.event_id, old.city_id, old.user_id, old.door_code, old.created_at)
       and not (fusion_en_curso(old.user_id, new.user_id) and (to_jsonb(new) - 'user_id') = (to_jsonb(old) - 'user_id')) then
      raise exception 'de un RSVP solo cambian las personas y el estado';
    end if;
    if old.status <> 'going' and new.status is distinct from old.status and not (old.status = 'expired' and new.status = 'attended') then
      raise exception 'un RSVP cancelado o vencido no vuelve: se hace uno nuevo';
    end if;
    if old.status <> 'going' and new.party <> old.party then raise exception 'solo cambian las personas de un RSVP vivo'; end if;
    if new.status = 'cancelled' and old.status <> 'cancelled' then new.cancelled_at := now(); end if;
    new.updated_at := now();
    if not (new.status = 'going' and (old.status <> 'going' or new.party > old.party)) then return new; end if;
    antes := case when old.status = 'going' then old.party else 0 end;
  end if;
  -- Un lugar nuevo o más personas: la fecha bloqueada; el evento se lee con «for share» (nadie cambia el cupo mientras se cuenta).
  select * into d from event_dates where id = new.event_date_id for update;
  if not found then raise exception 'esa fecha no existe'; end if;
  select * into e from events where id = d.event_id for share;
  if tg_op = 'INSERT' then
    new.status := 'going'; new.event_id := d.event_id; new.city_id := d.city_id;
    new.hold_until := d.doors_at + make_interval(mins => cfg_int('rsvp_guarda_min'));
    new.created_at := now(); new.updated_at := now(); new.cancelled_at := null; new.reminded_at := null; new.doors_notified_at := null;
    if new.door_code is null or new.door_code !~ '^[A-HJ-NP-Z2-9]{6}$' then
      new.door_code := '';
      for i in 1..6 loop new.door_code := new.door_code || substr(ab, 1 + floor(random() * length(ab))::int, 1); end loop;
    end if;
  end if;
  if not d.listable then raise exception 'evt_no_rsvp: este evento no recibe RSVP'; end if;
  if e.entry <> 'rsvp' then raise exception 'evt_no_rsvp: este evento no lleva RSVP (entrada libre sin lista o con boletos)'; end if;
  if e.status <> 'live' then raise exception 'evt_no_rsvp: el organizador pausó este evento'; end if;
  if now() >= d.doors_at + make_interval(mins => cfg_int('rsvp_guarda_min')) then raise exception 'evt_rsvp_cerrado: el RSVP de esta fecha ya cerró'; end if;
  if new.party > e.party_max then raise exception 'evt_rsvp_personas: hasta % personas por RSVP', e.party_max; end if;
  if e.rsvp_capacity > 0 and d.rsvp_n - antes + new.party > e.rsvp_capacity then raise exception 'evt_cupo_lleno: quedan % lugares', greatest(0, e.rsvp_capacity - d.rsvp_n + antes); end if;
  return new;
end $$;

create or replace function waitlist_antes() returns trigger language plpgsql as $$
begin
  if tg_op = 'DELETE' then raise exception 'la lista de espera no se borra (estados)'; end if;
  if tg_op = 'INSERT' then new.status := 'waiting'; new.hold_id := null; new.offered_at := null; new.offer_expires_at := null; new.created_at := now(); new.updated_at := now(); return new; end if;
  -- El lugar en la fila es la hora en que se anotó: nadie lo cambia.
  if (new.event_date_id, new.event_id, new.city_id, new.user_id, new.party, new.created_at) is distinct from (old.event_date_id, old.event_id, old.city_id, old.user_id, old.party, old.created_at)
     and not (fusion_en_curso(old.user_id, new.user_id) and (to_jsonb(new) - 'user_id') = (to_jsonb(old) - 'user_id')) then
    raise exception 'el lugar en la lista de espera no cambia';
  end if;
  if new.status is distinct from old.status then
    if old.status in ('converted', 'left', 'expired') then raise exception 'ese lugar en la lista ya terminó'; end if;
    if old.status = 'waiting' and new.status not in ('offered', 'left') then raise exception 'de la fila solo se pasa a una oferta o se sale'; end if;
    if old.status = 'offered' and new.status not in ('converted', 'expired', 'left') then raise exception 'una oferta se compra, vence o se suelta'; end if;
  end if;
  new.updated_at := now();
  return new;
end $$;

create or replace function reservation_waitlist_antes() returns trigger language plpgsql as $$
begin
  if tg_op = 'DELETE' then
    if coalesce(current_setting('tl.purga', true), '') = 'si' then return old; end if;
    raise exception 'reservation_waitlist no se borra: cambia su estado';
  end if;
  if (new.user_id <> old.user_id and not (fusion_en_curso(old.user_id, new.user_id) and (to_jsonb(new) - 'user_id') = (to_jsonb(old) - 'user_id'))) or new.business_id <> old.business_id or new.starts_at <> old.starts_at or new.party_size <> old.party_size or new.city_id <> old.city_id then
    raise exception 'reservation_waitlist: la persona, el restaurante, la hora y las personas no cambian';
  end if;
  if old.status in ('taken', 'left', 'expired') and new.status <> old.status then raise exception 'reservation_waitlist: % es final', old.status; end if;
  if old.status = 'offered' and new.status = 'waiting' then raise exception 'reservation_waitlist: una mesa ofrecida no vuelve a la fila'; end if;
  return new;
end $$;

create or replace function coupon_redemptions_guardia() returns trigger language plpgsql as $$
begin
  if tg_op = 'DELETE' then raise exception 'un canje no se borra'; end if;
  if coalesce(current_setting('tl.cupones', true), '') <> 'si' then raise exception 'los canjes solo los escriben sus funciones (cup_*)'; end if;
  if tg_op = 'UPDATE' then
    -- La fusión de cuentas (cup_fusionar): solo cambia de quién es un código que sigue vivo.
    if old.status = 'issued' and fusion_en_curso(old.user_id, new.user_id) and (to_jsonb(new) - 'user_id') = (to_jsonb(old) - 'user_id') then return new; end if;
    if (new.coupon_id, new.business_id, new.city_id, new.user_id, new.code, new.cost_coins, new.coin_entry_id, new.expires_at, new.created_at)
       is distinct from (old.coupon_id, old.business_id, old.city_id, old.user_id, old.code, old.cost_coins, old.coin_entry_id, old.expires_at, old.created_at) then
      raise exception 'un canje no cambia lo que se emitió';
    end if;
    if old.status <> 'issued' then raise exception 'un código usado o vencido no cambia'; end if;
    if new.status not in ('used', 'expired') then raise exception 'un código emitido solo pasa a usado o a vencido'; end if;
  end if;
  return new;
end $$;

create or replace function cup_fusionar(de uuid, a uuid) returns integer language plpgsql as $$
declare n integer; prev text;
begin
  if not fusion_en_curso(de, a) then raise exception 'cup_fusionar: solo dentro de la fusión de esas dos cuentas'; end if;
  prev := cup_entrar();
  with u as (update coupon_redemptions x set user_id = a
   where x.user_id = de and x.status = 'issued' and x.expires_at > now()
     and not exists (select 1 from coupon_redemptions y where y.coupon_id = x.coupon_id and y.user_id = a and y.status in ('issued', 'used'))
     and not exists (select 1 from business_members m where m.business_id = x.business_id and m.user_id = a and m.status = 'active')
    returning 1) select count(*)::int into n from u;
  perform cup_salir(prev);
  return n;
end $$;

create or replace function coin_entries_antes() returns trigger language plpgsql as $$
declare o coin_entries;
begin
  if coalesce(current_setting('tl.monedas', true), '') <> 'si' then raise exception 'el libro de monedas solo lo escriben sus funciones (mon_*)'; end if;
  if new.reason_key = 'devolucion' then
    select * into o from coin_entries where id = new.reverses_id;
    if o.id is null or o.reason_key <> 'canje' or new.user_id not in (o.user_id, cuenta_que_queda(o.user_id)) or new.delta <> -o.delta then raise exception 'una devolución es el inverso exacto de un canje'; end if;
  end if;
  return new;
end $$;

create or replace function mon_devolver(entrada bigint, porque text) returns integer language plpgsql as $$
declare e coin_entries; quien uuid;
begin
  select * into e from coin_entries where id = entrada;
  if e.id is null or e.reason_key <> 'canje' then raise exception 'solo se devuelve un canje'; end if;
  quien := cuenta_que_queda(e.user_id);
  perform pg_advisory_xact_lock(hashtextextended('mon:' || quien::text, 0));
  return case when mon_asentar(quien, -e.delta, 'devolucion', e.ref_kind, e.ref_id, e.id, null, coalesce(porque, 'vencido'), e.city_id) is null then 0 else -e.delta end;
end $$;
insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, title, body) values
  ('cuenta_fusionada', 'tx', null, false, 'nunca', true, true, 'cliente', '{"es":"Juntamos tus dos cuentas","en":"We merged your two accounts"}',
    '{"es":"Lo de tu otra cuenta ya está en esta; la otra ya no entra.{boletos} Tu tarjeta guardada no pasa: guárdala otra vez cuando la necesites.","en":"What was in your other account is now in this one; the other one can no longer sign in.{boletos} Your saved card does not move: save it again when you need it."}')
on conflict (key) do nothing;

commit;
