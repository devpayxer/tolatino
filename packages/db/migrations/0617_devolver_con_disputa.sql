-- 0617 · Seguridad · S-98 (24 dic) · Un cobro que el banco tiene en disputa, o que ya devolvió.
--   · cobro_en_disputa: hay una abierta (también la que llegó sin su cobro, por la operación o el intento). cobro_al_banco: lo que el banco ya le devolvió a quien pagó (perdida o aceptada).
--   · cobro_queda y cobro_tope_equipo descuentan lo del banco. cita_sobra no: quien la manda ya lo descuenta (lib/deposito-sobra.ts), y así se cuenta una vez.
--   · refunds_tope: con el cobro tomado, la base no deja anotar una devolución con la disputa abierta, ni más de lo que queda después del banco. La app lo dice antes, con palabras (lib/cobros.ts).
--   · tramo_* y leg_charge_refunds_disputa: lo mismo para el cobro de un envío o un viaje (leg_charges).
-- compatible: la app anterior sigue igual; lo que ya no se puede anotar recibe el error de la base, como hasta hoy con un importe de más.
-- Vuelta atrás: volver a crear cobro_queda, cobro_tope_equipo y cita_sobra como en la 0612 y refunds_tope como estaba; quitar el disparador leg_charge_refunds_disputa; las funciones nuevas pueden quedarse.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

create or replace function cobro_en_disputa(p_pago bigint) returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from disputes d where d.payment_id = p.id and d.status in ('needs_response', 'under_review'))
      or exists (select 1 from disputes d where d.payment_id is null and d.operation_id = p.operation_id and d.status in ('needs_response', 'under_review'))
      or exists (select 1 from disputes d where d.payment_id is null and d.leg_charge_id is null and d.payment_intent = p.stripe_payment_intent and d.status in ('needs_response', 'under_review'))
    from payments p where p.id = p_pago
$$;
create or replace function cobro_al_banco(p_pago bigint) returns integer language sql stable security definer set search_path = public, pg_temp as $$
  select least(p.amount_cents, coalesce((select sum(d.amount_cents) from disputes d where d.payment_id = p.id and d.status in ('lost', 'accepted')), 0))::integer from payments p where p.id = p_pago
$$;

create or replace function cobro_queda(p_pago bigint) returns integer language sql stable security definer set search_path = public, pg_temp as $$
  select greatest(0, p.amount_cents - cobro_devuelto(p.id) - cobro_al_banco(p.id))::integer from payments p where p.id = p_pago
$$;
create or replace function cobro_tope_equipo(p_pago bigint) returns integer language sql stable security definer set search_path = public, pg_temp as $$
  select case when cobro_en_duda(p.id) = 'mano' then greatest(0, p.amount_cents - greatest(p.refunded_cents, coalesce((select sum(r.amount_cents) from refunds r where r.payment_id = p.id and r.status in ('done', 'pending')), 0)) - cobro_al_banco(p.id))
              else cobro_queda(p.id) end::integer from payments p where p.id = p_pago
$$;
create or replace function cita_sobra(p_op bigint, p_total integer) returns integer language sql stable security definer set search_path = public, pg_temp as $$
  select case when bool_or(cobro_en_duda(p.id) is not null) then null
              else greatest(0, greatest(0, coalesce(sum(greatest(0, p.amount_cents - cobro_devuelto(p.id))), 0) - p_total)
                     - (select coalesce(sum(case when h.agreed_state = 'agreed' then h.agreed_cents
                                                    else greatest(0, coalesce(h.agreed_due_cents, 0) - coalesce((select sum(r.amount_cents) from refunds r join payments q on q.id = r.payment_id
                                                           where q.operation_id = p_op and r.status <> 'failed' and split_part(r.idem_key, '-p', 1) = 'ayr-' || h.id), 0)) end), 0)
                          from help_requests h where h.operation_id = p_op and h.agreed_state in ('agreed', 'applied'))) end::integer
    from payments p where p.operation_id = p_op and p.kind in ('deposit', 'estimate', 'extra') and p.status in ('captured', 'partially_refunded', 'refunded')
$$;

create or replace function refunds_tope() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare p payments; ya int; banco int;
begin
  if new.status <> 'pending' then return new; end if;
  select * into p from payments where id = new.payment_id for update;
  if not found then raise exception 'ese cobro no existe'; end if;
  if p.status not in ('captured', 'partially_refunded') then raise exception 'devolucion_sin_cobro: solo se devuelve lo que ya se cobró'; end if;
  -- El cobro ya está tomado: una disputa que entra a la vez (su fila toca el cobro) espera, o ya está aquí.
  if cobro_en_disputa(p.id) then raise exception 'devolucion_en_disputa: el banco tiene una disputa de este cobro'; end if;
  banco := cobro_al_banco(p.id);
  select coalesce(sum(amount_cents), 0) into ya from refunds where payment_id = new.payment_id and status in ('pending', 'done');
  if ya + new.amount_cents > p.amount_cents then raise exception 'devolucion_de_mas: % + % pasa de lo cobrado (%)', ya, new.amount_cents, p.amount_cents; end if;
  if ya + new.amount_cents > p.amount_cents - banco then raise exception 'devolucion_del_banco: % + % pasa de lo que queda después de lo que ya devolvió el banco (%)', ya, new.amount_cents, p.amount_cents - banco; end if;
  return new;
end $$;

-- El cobro de un envío o un viaje (leg_charges), con las mismas tres reglas.
create or replace function tramo_en_disputa(p_cobro bigint) returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from disputes d where d.leg_charge_id = c.id and d.status in ('needs_response', 'under_review'))
      or exists (select 1 from disputes d where d.leg_charge_id is null and d.payment_id is null and d.payment_intent = c.pi and d.status in ('needs_response', 'under_review'))
    from leg_charges c where c.id = p_cobro
$$;
create or replace function tramo_al_banco(p_cobro bigint) returns integer language sql stable security definer set search_path = public, pg_temp as $$
  select least(c.amount_cents, coalesce((select sum(d.amount_cents) from disputes d where d.leg_charge_id = c.id and d.status in ('lost', 'accepted')), 0))::integer from leg_charges c where c.id = p_cobro
$$;
create or replace function tramo_queda(p_cobro bigint) returns integer language sql stable security definer set search_path = public, pg_temp as $$
  select greatest(0, c.amount_cents - coalesce((select sum(r.amount_cents) from leg_charge_refunds r where r.charge_id = c.id and r.status not in ('failed', 'rejected')), 0) - tramo_al_banco(c.id))::integer
    from leg_charges c where c.id = p_cobro
$$;
-- Después de leg_charge_refunds_antes (por el nombre), que ya tomó el cobro.
create or replace function leg_charge_refunds_disputa() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if tramo_en_disputa(new.charge_id) then raise exception 'devolucion_en_disputa: el banco tiene una disputa de este cobro'; end if;
  if tramo_al_banco(new.charge_id) > 0 and new.amount_cents > tramo_queda(new.charge_id) then raise exception 'devolucion_del_banco: pasa de lo que queda después de lo que ya devolvió el banco'; end if;
  return new;
end $$;
drop trigger if exists leg_charge_refunds_disputa on leg_charge_refunds;
create trigger leg_charge_refunds_disputa before insert on leg_charge_refunds for each row execute function leg_charge_refunds_disputa();

revoke execute on function cobro_en_disputa(bigint), cobro_al_banco(bigint), cobro_queda(bigint), cobro_tope_equipo(bigint), cita_sobra(bigint, integer), refunds_tope(),
  tramo_en_disputa(bigint), tramo_al_banco(bigint), tramo_queda(bigint), leg_charge_refunds_disputa() from public;
grant execute on function cobro_en_disputa(bigint), cobro_al_banco(bigint), cobro_queda(bigint), cobro_tope_equipo(bigint), tramo_en_disputa(bigint), tramo_al_banco(bigint), tramo_queda(bigint) to tolatino_app;

insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, biz_pref, title, body) values
  ('alc_devuelto_banco', 'tx', null, true, 'sin_push', true, false, null, '{"es":"No se pudo entregar el alcohol","en":"The alcohol could not be delivered"}',
    '{"es":"No se pudo revisar la identificación al entregar tu pedido {num} de {negocio}, así que {donde}. {dinero}","en":"The ID could not be checked when handing over your order {num} from {negocio}, so {donde}. {dinero}"}')
on conflict (key) do nothing;
select tolatino_privilegios();
commit;
