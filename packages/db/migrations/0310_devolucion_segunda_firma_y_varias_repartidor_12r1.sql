-- 0310 · Encargo 9w-12r1. Solo expande; nada se borra (estados).
-- (A) LAUNCH «Devolución de tramo grande sin tope con segunda firma (9w-12p2)» · «Cancelar y devolver» y «Devolver al cliente» del equipo no pedían a nadie
--     más por grande que fuera la devolución. Ahora lo devuelto por el equipo de un mismo envío (todos sus tramos y cobros) SIN segunda firma no pasa de
--     Configuración › Repartidor › reparto_devolucion_firma_cents ($150 de fábrica; decisión 9w-12r1, en REVISION). Lo que lo pase nace «por aprobar»
--     (status 'awaiting'): la base lo decide al insertarla (con el candado del envío: dos a la vez no lo pasan), y también vuelve «por aprobar» las de la MISMA
--     transacción y de la misma persona que todavía no se mandaron (un «Cancelar y devolver» de varios cobros espera entero, no a medias). Hasta que otra
--     persona del equipo la apruebe no se toca Stripe (nada la manda: el barrido y quien llama solo mandan 'pending'). La aprueba ('pending') o la rechaza
--     ('rejected', con nota) OTRA persona: nunca quien la pidió (por persona: cuenta_que_queda), ni quien pidió el envío, ni quien lo lleva o lo cobró, ni
--     quien pagó, ni alguien de su negocio, y solo del equipo activo. Es el patrón de la segunda firma de los ajustes (0292: driver_adjust_requests), aquí
--     sobre la misma fila de la devolución (second_by / second_at / second_note), que es la que se manda. Una rechazada no cuenta en lo devuelto.
-- (B) LAUNCH «Con "varias" en Stripe y una ya hecha, la reversión o devolución del dinero del repartidor queda retenida sin salida (9w-12p2)» · «Elegir cuál
--     vale» (gateway_reviews, 0204) también para la devolución de un tramo (leg_charge_refunds) y la reversión de un pago fallido (driver_payout_reversals):
--     solo «vale» (devuelven dinero: lo que salió de más no se deshace con otra; queda en la auditoría), una vez por intención. Y la base: con la última
--     consulta anotada en «varios», una de las dos se cierra como hecha SOLO con el id que eligió una persona del equipo (dinero_varios_solo_con_revision).
-- compatible: columnas, estados y una clave nuevas; la app anterior no inserta 'awaiting' (lo pone la base) y sus montos de uso normal quedan por debajo del
-- umbral; si alguna nace «por aprobar», la app anterior la ve «en camino» y el barrido no la manda (solo 'pending'). gateway_reviews acepta dos tablas más.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '5min';

-- ════════════════════ (A) La segunda firma de una devolución grande ════════════════════
insert into config_keys (key, min, max, def, unit, section, label, help, editable, bloqueo, edit_in, sort) values
  ('reparto_devolucion_firma_cents', 0, 1000000, 15000, '{"es":"centavos","en":"cents"}', 'repartidor', '{"es":"Envíos y Mandao · devolución sin segunda firma, por envío","en":"Deliveries and errands · refund without a second signature, per delivery"}',
    '{"es":"Cuánto puede devolver el equipo de un mismo envío (todos sus tramos) sin que lo apruebe otra persona. Lo que pase de aquí espera a que otra persona del equipo la apruebe; hasta entonces no sale nada. 0 = toda devolución pide la aprobación de otra persona.","en":"How much the team can refund from one delivery (all its legs) without another person approving it. Anything above this waits for another team member to approve it; nothing goes out until then. 0 = every refund needs another person''s approval."}',
    false, '{"es":"Fijo en $150 por envío (9w-12r1): es el tope de lo que una sola persona devuelve sin segunda firma, así que no se cambia desde la pantalla; solo con una migración aprobada por el fundador.","en":"Fixed at $150 per delivery (9w-12r1): it caps what one person refunds without a second signature, so it is not changed from the screen; only with a migration the founder approves."}'::jsonb, null, 1134)
on conflict (key) do nothing;
-- (Revisión de Sonnet de 9ffce28e) El umbral NO se edita desde Configuración: quien lo subiera devolvería sin segunda firma. Decisión 9w-12r1 (en REVISION):
-- fijo, solo por migración (el patrón de las claves fijas: editable = false con su porqué, como pagos_banco_dia y repartidor_pago_dia).
update config_keys set editable = false, bloqueo = '{"es":"Fijo en $150 por envío (9w-12r1): es el tope de lo que una sola persona devuelve sin segunda firma, así que no se cambia desde la pantalla; solo con una migración aprobada por el fundador.","en":"Fixed at $150 per delivery (9w-12r1): it caps what one person refunds without a second signature, so it is not changed from the screen; only with a migration the founder approves."}'::jsonb
 where key = 'reparto_devolucion_firma_cents';

alter table leg_charge_refunds add column if not exists second_by uuid references users (id);
alter table leg_charge_refunds add column if not exists second_at timestamptz;
alter table leg_charge_refunds add column if not exists second_note text check (second_note is null or char_length(btrim(second_note)) between 3 and 300);
alter table leg_charge_refunds drop constraint if exists leg_charge_refunds_status_check;
alter table leg_charge_refunds add constraint leg_charge_refunds_status_check check (status in ('awaiting', 'pending', 'done', 'failed', 'rejected'));
-- Por aprobar: sin segunda persona. Rechazada: con quién, cuándo y la nota. Las demás: con su segunda persona (aprobada) o sin ella (no la necesitó).
alter table leg_charge_refunds drop constraint if exists leg_charge_refunds_firma;
alter table leg_charge_refunds add constraint leg_charge_refunds_firma check (case status
  when 'awaiting' then second_by is null and second_at is null and second_note is null
  when 'rejected' then second_by is not null and second_at is not null and second_note is not null
  else (second_by is null) = (second_at is null) end);
create index if not exists leg_charge_refunds_por_firmar on leg_charge_refunds (id) where status = 'awaiting';
create index if not exists leg_charge_refunds_firmadas on leg_charge_refunds (status, id) where second_by is not null;

-- El envío de un cobro (su operación); un cobro sin tramo cuenta solo.
create or replace function leg_charge_operacion(p_charge bigint) returns bigint language sql stable as $$
  select l.operation_id from leg_charges c join delivery_legs l on l.id = c.leg_id where c.id = p_charge
$$;
-- Lo devuelto (o en camino) por el equipo de ese envío SIN segunda firma: lo que mide el umbral.
create or replace function devolucion_sin_firma(p_op bigint, p_charge bigint) returns bigint language sql stable as $$
  select coalesce(sum(r.amount_cents), 0)::bigint from leg_charge_refunds r join leg_charges c on c.id = r.charge_id left join delivery_legs l on l.id = c.leg_id
   where r.status in ('pending', 'done') and r.second_by is null and (case when p_op is null then c.id = p_charge else l.operation_id = p_op end)
$$;
-- ¿Puede esta cuenta poner la segunda firma de esta devolución? Del equipo activo y con la ciudad de la devolución en su rol (sin ciudades: todas); ni su
-- persona (quien la pidió, quien pidió el envío, quien lo lleva, a quien se le cobró o quien pagó: cuenta_que_queda, como esSuPersona) ni alguien de su
-- negocio (es_su_negocio, 0260): el del envío ni el del repartidor que lo lleva. La miran el trigger y la app (para mostrar).
create or replace function devolucion_firma_puede(p_refund bigint, p_staff uuid) returns boolean language sql stable as $$
  select coalesce((
    select exists (select 1 from staff_members m where m.user_id = p_staff and m.status = 'active' and (cardinality(coalesce(m.cities, '{}'::text[])) = 0 or r.city_id = any(m.cities)))
       and not (cuenta_que_queda(p_staff) = any (array(select cuenta_que_queda(x) from unnest(array[r.created_by, sh.requested_by, d.user_id, c.driver_user, c.payer_user]) x where x is not null)))
       and not coalesce(es_su_negocio(p_staff, array_remove(array[sh.business_id, d.business_id], null)), false)
      from leg_charge_refunds r join leg_charges c on c.id = r.charge_id
      left join delivery_legs l on l.id = c.leg_id left join shipments sh on sh.operation_id = l.operation_id
      left join delivery_drivers d on d.id = l.driver_id and (d.business_id is not null or d.kind = 'independent')
     where r.id = p_refund), false)
$$;

-- 0269 › leg_charge_refunds_antes con cuatro cambios: (a) lo devuelto no cuenta las rechazadas; (b) al nacer, si lo devuelto sin firma del envío más esta pasa
-- del umbral, nace 'awaiting' (y las de la misma transacción y persona, sin mandar, pasan a 'awaiting'); (c) 'awaiting' → 'pending' (aprobada) o 'rejected'
-- solo con la segunda firma de otra persona (devolucion_firma_puede) y nota; (d) la firma no cambia después.
create or replace function leg_charge_refunds_antes() returns trigger language plpgsql as $$
declare c leg_charges; ya bigint; op bigint; sin bigint;
begin
  if tg_op = 'DELETE' then raise exception 'leg_charge_refunds: nada se borra (estados)'; end if;
  if tg_op = 'INSERT' then
    -- La misma devolución pedida otra vez (la misma llave): no es otra; la fila no se escribe y quien pidió lee la que quedó.
    if exists (select 1 from leg_charge_refunds x where x.idem_key = new.idem_key) then return null; end if;
    -- (b) Primero el candado del envío (siempre envío → cobro: dos devoluciones de cobros distintos del mismo envío no se cruzan) y después el cobro,
    -- tomado: dos devoluciones a la vez no pasan de lo cobrado ni del umbral.
    op := leg_charge_operacion(new.charge_id);
    perform pg_advisory_xact_lock(hashtextextended('devolucion-envio:' || coalesce(op::text, 'c' || new.charge_id::text), 0));
    select * into c from leg_charges x where x.id = new.charge_id for update;
    if c.id is null or c.status not in ('captured', 'partially_refunded') then raise exception 'leg_charge_refunds: el cobro % no está cobrado', new.charge_id; end if;
    select coalesce(sum(r.amount_cents), 0) into ya from leg_charge_refunds r where r.charge_id = c.id and r.status not in ('failed', 'rejected');
    if ya + new.amount_cents > c.amount_cents then raise exception 'leg_charge_refunds: no se devuelve más de lo cobrado (% + % > %)', ya, new.amount_cents, c.amount_cents; end if;
    if new.status <> 'pending' or new.stripe_refund_id is not null or new.attempts <> 0 or new.manual_at is not null
       or new.second_by is not null or new.second_at is not null or new.second_note is not null then raise exception 'leg_charge_refunds: una devolución nace pendiente'; end if;
    new.city_id := c.city_id; new.created_at := now(); new.sent_at := null; new.last_sent_at := null; new.gateway_ref := null; new.key_from := null; new.key_n := 0;
    -- (b) El umbral, con el candado del envío ya tomado arriba.
    sin := devolucion_sin_firma(op, c.id);
    if sin + new.amount_cents > cfg_int('reparto_devolucion_firma_cents') then
      new.status := 'awaiting';
      update leg_charge_refunds r set status = 'awaiting'
       where r.status = 'pending' and r.created_at = now() and r.created_by is not distinct from new.created_by and r.sent_at is null and r.attempts = 0 and r.second_by is null
         and r.manual_at is null and r.charge_id in (select k.id from leg_charges k left join delivery_legs l on l.id = k.leg_id where case when op is null then k.id = c.id else l.operation_id = op end);
    end if;
    return new;
  end if;
  if (new.charge_id, new.city_id, new.amount_cents, new.reason, new.idem_key, new.created_by, new.created_at) is distinct from
     (old.charge_id, old.city_id, old.amount_cents, old.reason, old.idem_key, old.created_by, old.created_at) then
    raise exception 'leg_charge_refunds: de una devolución solo cambian su estado, su id de Stripe, su envío y sus intentos';
  end if;
  -- (c)(d) La segunda firma: solo al decidir una por aprobar, una vez.
  if (new.second_by, new.second_at, new.second_note) is distinct from (old.second_by, old.second_at, old.second_note)
     and not (old.status = 'awaiting' and new.status in ('pending', 'rejected')) then
    raise exception 'leg_charge_refunds: la segunda firma se pone una vez, al aprobar o rechazar';
  end if;
  if old.status = 'awaiting' and new.status <> 'awaiting' then
    if new.status not in ('pending', 'rejected') then raise exception 'leg_charge_refunds: una devolución por aprobar se aprueba o se rechaza'; end if;
    if new.second_by is null or new.second_note is null then raise exception 'leg_charge_refunds_firma: falta quién la aprueba y la nota'; end if;
    if not devolucion_firma_puede(old.id, new.second_by) then raise exception 'leg_charge_refunds_firma: la aprueba otra persona del equipo (ni quien la pidió ni alguien del envío)'; end if;
    if (new.stripe_refund_id, new.sent_at, new.gateway_ref, new.attempts, new.manual_at) is distinct from (old.stripe_refund_id, old.sent_at, old.gateway_ref, old.attempts, old.manual_at) then
      raise exception 'leg_charge_refunds: una por aprobar no se manda';
    end if;
    new.second_at := now();
    return new;
  end if;
  if old.status = 'awaiting' then
    if (new.stripe_refund_id, new.sent_at, new.last_sent_at, new.gateway_ref, new.attempts, new.manual_at, new.key_from, new.key_n)
       is distinct from (old.stripe_refund_id, old.sent_at, old.last_sent_at, old.gateway_ref, old.attempts, old.manual_at, old.key_from, old.key_n) then
      raise exception 'leg_charge_refunds: una por aprobar no se manda';
    end if;
    return new;
  end if;
  if old.status = 'pending' and new.status = 'awaiting' then
    -- Solo la base, al nacer otra de la misma transacción que pasa el umbral: sin mandar, sin firma, de esta transacción.
    if old.created_at <> now() or old.sent_at is not null or old.attempts <> 0 or old.second_by is not null or old.manual_at is not null then
      raise exception 'leg_charge_refunds: de % no se pasa a %', old.status, new.status;
    end if;
    return new;
  end if;
  if old.stripe_refund_id is not null and new.stripe_refund_id is distinct from old.stripe_refund_id then raise exception 'leg_charge_refunds: el id de Stripe se escribe una vez'; end if;
  if old.gateway_ref is not null and new.gateway_ref is distinct from old.gateway_ref then raise exception 'leg_charge_refunds: gateway_ref se anota una vez'; end if;
  if new.gateway_ref is not null and new.gateway_ref <> ('leg_charge_refunds:' || new.id) then raise exception 'leg_charge_refunds: gateway_ref es el de esta fila'; end if;
  if (new.sent_at, new.gateway_ref) is distinct from (old.sent_at, old.gateway_ref) and old.status <> 'pending' then raise exception 'leg_charge_refunds: solo en camino se anota que se manda'; end if;
  if (new.key_from, new.key_n) is distinct from (old.key_from, old.key_n) and (old.status <> 'pending' or old.manual_at is not null or old.sent_at is null
      or new.key_from is null or new.key_n <> old.key_n + 1 or new.key_from < coalesce(old.key_from, old.created_at) + interval '23 hours') then
    raise exception 'leg_charge_refunds: la llave vuelve a valer una vez por ventana, en camino y ya mandada';
  end if;
  if old.manual_at is not null and new.manual_at is distinct from old.manual_at then raise exception 'leg_charge_refunds: «a mano» se anota una vez'; end if;
  if new.status <> old.status and not (old.status = 'pending' and new.status in ('done', 'failed')) then raise exception 'leg_charge_refunds: de % no se pasa a %', old.status, new.status; end if;
  if new.status = 'done' and old.status <> 'done' then new.done_at := now(); end if;
  return new;
end $$;

-- ════════════════════ (B) «Elegir cuál vale» para el dinero del repartidor ════════════════════
alter table gateway_reviews drop constraint if exists gateway_reviews_subject_kind_check;
alter table gateway_reviews add constraint gateway_reviews_subject_kind_check
  check (subject_kind in ('subscription_charges', 'offsession_charges', 'event_settlements', 'hold_renewals', 'refunds', 'event_settlement_reversals', 'gateway_refunds', 'sponsorship_refunds',
                          'leg_charge_refunds', 'driver_payout_reversals'));
alter table gateway_reviews drop constraint if exists gateway_reviews_devolucion_solo_vale;
alter table gateway_reviews add constraint gateway_reviews_devolucion_solo_vale
  check (subject_kind not in ('refunds', 'event_settlement_reversals', 'gateway_refunds', 'sponsorship_refunds', 'leg_charge_refunds', 'driver_payout_reversals') or decision = 'vale');

-- Con «varios» en la última consulta que contestó, la devolución de un tramo o la reversión de un pago se cierra como hecha SOLO con lo que eligió una persona
-- del equipo («Elegir cuál vale»: gateway_reviews, una vez). Ni el barrido ni un id que llegue de otro lado la cierran con otro.
create or replace function dinero_varios_solo_con_revision() returns trigger language plpgsql as $$
declare g gateway_checks; sid text;
begin
  if new.status <> 'done' or old.status = 'done' or new.manual_at is not null then return new; end if;
  select * into g from gateway_checks x where x.subject_kind = tg_table_name and x.subject_id = old.id and x.result <> 'sin_respuesta' order by x.at desc, x.id desc limit 1;
  if g.id is null or g.result <> 'varios' then return new; end if;
  sid := case tg_table_name when 'leg_charge_refunds' then to_jsonb(new)->>'stripe_refund_id' else to_jsonb(new)->>'stripe_reversal_id' end;
  if not exists (select 1 from gateway_reviews r where r.subject_kind = tg_table_name and r.subject_id = old.id and r.decision = 'vale' and r.stripe_id = sid) then
    raise exception 'dinero_varios_revision: Stripe tiene varias para %:%: se cierra con la que elige el equipo («Elegir cuál vale»)', tg_table_name, old.id;
  end if;
  return new;
end $$;
drop trigger if exists leg_charge_refunds_varios_revision on leg_charge_refunds;
create trigger leg_charge_refunds_varios_revision before update of status on leg_charge_refunds for each row execute function dinero_varios_solo_con_revision();
drop trigger if exists driver_payout_reversals_varios_revision on driver_payout_reversals;
create trigger driver_payout_reversals_varios_revision before update of status on driver_payout_reversals for each row execute function dinero_varios_solo_con_revision();

commit;
