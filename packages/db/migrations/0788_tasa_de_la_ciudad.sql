-- 0788 · 23 dic · Carril PAÍS (DG; docs/diseno/plan/todo-el-pais.md §9; dinero). La tasa de una ciudad es de su estado, también donde no pasa por tasa_articulo:
--   · ciudad_da_tasa(negocio): ¿está en el estado de su ciudad? La preguntan los cuatro cobros que leen tax_rules (evento privado, estimados, total del carro y citas del panel).
--     Si no, no hay tasa y no se cobra: tax_rules es por ciudad y en enteros (6.625 % no cabe); la de otro estado llega con su propio dato.
--   · private_event_quotes_antes: la de 0114 (con su dueño de 0471), que ahora lo pregunta antes de calcular.
--   · businesses_mismo_estado: el candado. No se admite un negocio en un estado distinto del de su ciudad, lo escriba quien lo escriba, mientras falte algo de la lista del plan (§10).
--     Se quita en otra migración, cuando la lista esté vacía; no es un interruptor.
--
-- compatible: función y disparador nuevos; la cambiada da lo mismo mientras el negocio esté en el estado de su ciudad (hoy, todos). Los que ya estén escritos no se tocan.
-- Vuelta atrás: private_event_quotes_antes a la 0114 + 0471 y quitar el disparador. Repetible.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

create or replace function ciudad_da_tasa(p_business text) returns boolean language sql stable as $$
  select coalesce(b.state, c.state) = c.state from businesses b join cities c on c.id = b.city_id where b.id = p_business
$$;
grant execute on function ciudad_da_tasa(text) to tolatino_app;

create or replace function private_event_quotes_antes() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare o record; l jsonb; q int; u int; sub bigint := 0; ls jsonb := '[]'::jsonb; bp int; paid int; pct int; ph int; pp int;
begin
  if tg_op <> 'INSERT' then raise exception 'private_event_quotes es solo de inserción'; end if;
  select id, kind, business_id, city_id, status, status_detail into o from operations where id = new.operation_id for update;
  if o.id is null or o.kind <> 'private_event' then raise exception 'evp: la propuesta es de una solicitud de evento privado'; end if;
  new.business_id := o.business_id; new.city_id := o.city_id;
  if new.kind in ('quote', 'alt') and o.status not in ('pending', 'change_proposed') then raise exception 'evp: esta solicitud ya no recibe propuestas'; end if;
  if new.kind = 'change' and not (o.status = 'confirmed' and o.status_detail in ('change_req', 'change_quote')) then raise exception 'evp: un cambio solo responde a un cambio pedido'; end if;
  if new.starts_at <= now() then raise exception 'evp: la fecha ya pasó'; end if;
  new.version := coalesce((select max(version) from private_event_quotes where operation_id = new.operation_id), 0) + 1;
  if new.version > cfg_int('evp_propuestas_max') then raise exception 'evp: ya mandaste el máximo de propuestas'; end if;
  -- Cada línea: cantidad × precio unitario; lo calcula la base (nunca un total escrito).
  for l in select x from jsonb_array_elements(new.lines) x loop
    q := case when (l->>'q') ~ '^\d{1,3}$' then (l->>'q')::int else -1 end;
    u := case when (l->>'unit') ~ '^\d{1,7}$' then (l->>'unit')::int else -1 end;
    if q < 1 or q > 500 or u < 0 or u > 1000000 then raise exception 'evp: línea con cantidad o precio fuera de rango'; end if;
    if char_length(coalesce(l->'l'->>'es', '')) not between 2 and 80 or char_length(coalesce(l->'l'->>'en', '')) > 80 then raise exception 'evp: cada línea lleva su nombre'; end if;
    sub := sub + q::bigint * u;
    ls := ls || jsonb_build_object('l', jsonb_build_object('es', l->'l'->>'es', 'en', coalesce(nullif(l->'l'->>'en', ''), l->'l'->>'es')), 'q', q, 'unit', u, 'cents', q * u,
                                   'k', case when (l->>'k') ~ '^[a-z0-9_]{1,16}$' then l->>'k' else 'otro' end);
  end loop;
  if sub > 9000000 then raise exception 'evp: el total pasa del máximo'; end if;
  new.lines := ls;
  new.subtotal_cents := sub;
  -- 0788 · La tasa de la ciudad vale solo si el negocio está en el estado de su ciudad.
  if not ciudad_da_tasa(o.business_id) then raise exception 'evp: sin tasa de su estado'; end if;
  bp := coalesce((select t.parts_bp from tax_rules t where t.city_id = o.city_id and t.category_id = 'NEG-FOOD' and t.effective_from <= now() order by t.effective_from desc, t.id desc limit 1), 0);
  new.tax_bp := bp;
  new.tax_cents := round(sub * bp / 10000.0);
  new.total_cents := new.subtotal_cents + new.tax_cents;
  new.valid_until := least(now() + make_interval(hours => cfg_int('evp_propuesta_h')), new.starts_at);
  if new.kind = 'change' then
    -- Un cambio de un evento confirmado: el depósito es el que ya se pagó (no se cobra otra vez) y el plazo de cancelar es el acordado.
    select q2.cancel_h, q2.deposit_pct into ph, pp from private_event_acceptances a join private_event_quotes q2 on q2.id = a.quote_id
     where a.operation_id = new.operation_id order by a.id desc limit 1;
    paid := coalesce((select p.amount_cents from payments p where p.operation_id = new.operation_id and p.kind = 'deposit' and p.status in ('captured', 'partially_refunded', 'held') limit 1), 0);
    if new.total_cents < paid then raise exception 'evp: el nuevo total no puede ser menor que el depósito ya pagado'; end if;
    new.deposit_pct := coalesce(pp, 0); new.deposit_cents := paid; new.cancel_h := coalesce(ph, cfg_int('evp_cancelar_h'));
  else
    select deposit_pct into pct from private_event_settings where business_id = o.business_id;
    new.deposit_pct := coalesce(pct, cfg_int('evp_deposito_pct'));
    new.deposit_cents := greatest(100, round(new.total_cents * new.deposit_pct / 100.0));
    if new.deposit_cents > new.total_cents then new.deposit_cents := new.total_cents; end if;
    new.cancel_h := cfg_int('evp_cancelar_h');
  end if;
  new.created_at := now();
  return new;
end $$;

revoke execute on function private_event_quotes_antes() from public;

create or replace function businesses_mismo_estado() returns trigger language plpgsql as $$
begin
  if tg_op = 'UPDATE' and new.state is not distinct from old.state and new.city_id = old.city_id then return new; end if;
  if new.state is distinct from (select c.state from cities c where c.id = new.city_id) then
    raise exception 'negocio: su dirección está en otro estado que su ciudad' using hint = 'otro_estado';
  end if;
  return new;
end $$;
drop trigger if exists businesses_mismo_estado on businesses;
create trigger businesses_mismo_estado before insert or update of state, city_id on businesses for each row when (new.state is not null) execute function businesses_mismo_estado();

select tolatino_privilegios();

commit;
