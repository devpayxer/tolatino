-- 23 dic · Soporte devuelve el cobro repetido de unos boletos aunque esté en otra orden: la misma persona, la misma fecha del evento (la orden que se anuló y
-- Stripe cobró, o la compra hecha dos veces). Antes la base solo aceptaba el cobro de la orden ligada al caso (0117). Todo lo demás (el tope del rol, una decisión
-- a la vez por caso, solo lo cobrado) queda igual. Compatible con la app anterior: solo acepta un caso más. Idempotente. Vuelta atrás: la función de 0117.
-- compatible: solo acepta un caso más (el cobro repetido, de otra orden igual de la misma persona); todo lo que la app anterior ya pedía se decide igual.
begin;
create or replace function support_refunds_antes() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare c support_cases; p payments; rol text; tope integer; ya integer;
begin
  if tg_op = 'DELETE' then raise exception 'support_refunds es solo de inserción'; end if;
  if tg_op = 'UPDATE' then
    if old.status <> 'pending' or new.status = 'pending'
       or (new.case_id, new.payment_id, new.idem_key, new.amount_cents, new.staff_id, new.staff_role, new.cap_cents, new.created_at)
          is distinct from (old.case_id, old.payment_id, old.idem_key, old.amount_cents, old.staff_id, old.staff_role, old.cap_cents, old.created_at) then
      raise exception 'support_refunds es solo de inserción (pendiente → hecha o fallida, una vez)';
    end if;
    return new;
  end if;
  select * into c from support_cases where id = new.case_id for update;   -- una decisión a la vez por caso
  if not found then raise exception 'ese caso no existe'; end if;
  if c.status in ('resolved', 'merged') then raise exception 'devolucion_caso_cerrado: el caso ya se cerró'; end if;
  select * into p from payments where id = new.payment_id;
  -- 0819 · El cobro es de la operación del caso; o, con boletos, de otra orden de la MISMA persona para la MISMA fecha (el cobro repetido quedó en otra orden).
  if not found or c.operation_id is null or p.user_id <> c.user_id or (p.operation_id <> c.operation_id and not exists (
       select 1 from operations a join operations b on b.id = p.operation_id
        where a.id = c.operation_id and a.kind = 'tickets' and b.kind = 'tickets' and a.user_id = b.user_id and a.details->>'event_date_id' = b.details->>'event_date_id')) then
    raise exception 'devolucion_otro_cobro: ese cobro no es de la operación de este caso';
  end if;
  if p.status not in ('captured', 'partially_refunded') then raise exception 'devolucion_sin_cobro: solo se devuelve lo que ya se cobró'; end if;
  select role into rol from staff_members where user_id = new.staff_id and status = 'active';
  if rol is null then raise exception 'devolucion_sin_rol: solo el equipo devuelve'; end if;
  tope := soporte_tope_devolver(rol);
  new.staff_role := rol; new.cap_cents := tope; new.status := 'pending'; new.done_at := null; new.fail_reason := null;
  if tope is not null then
    select coalesce(sum(amount_cents), 0) into ya from support_refunds where case_id = new.case_id and status in ('pending', 'done');
    if ya + new.amount_cents > tope then raise exception 'devolucion_sobre_tope: % + % pasa del tope de su rol (%)', ya, new.amount_cents, tope; end if;
  end if;
  return new;
end $$;
alter function support_refunds_antes() security definer set search_path = public, pg_temp;
revoke execute on function support_refunds_antes() from public;
select tolatino_privilegios();
commit;
