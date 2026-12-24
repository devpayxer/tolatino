-- 0829 · 24 dic · El cobro en efectivo que un repartidor sube tarde se guarda y lo decide una persona.
--   · delivery_assignments: quién tuvo cada pedido y entre qué horas. La llena un disparador al cambiar operations.driver_id (cualquier puerta, también las futuras); nadie la escribe a mano.
--   · delivery_late_steps: el «Entregado» de quien tuvo el pedido y ya no puede cerrarlo. Una fila por pedido y persona. La hora del teléfono se guarda y se muestra: ni admite ni rechaza.
--     Queda abierta hasta que alguien del negocio o del equipo decide: 'cobro' (ya cobró), 'no_cobro' o 'sin_efecto'. Nunca decide el propio repartidor.
--   · op_cobro_por_aclarar(pedido): ¿este pedido en curso espera esa decisión (o ya se cobró y se anotó aparte)? La preguntan todos los que asignan, ofrecen, cierran o cancelan.
--   · operations_cobro_abierto: mientras espera, el pedido no pasa a otro repartidor, no se cobra, no se cierra ni lo cancela el cliente, el negocio o el reloj. Quitar al repartidor, lo que
--     termina DoorDash, lo devuelto a la tienda y la cancelación del equipo siguen. Pista propia: 'cobro_abierto'.
--   · operations_prueba: el cierre que sale de esa decisión no pide además la foto o el código (solo cambia cuándo corre el disparador).
-- compatible: tablas, funciones y disparadores nuevos; la app anterior no crea filas de estas, así que nada le cambia. El check de money_alerts solo crece.
-- Vuelta atrás: quitar los disparadores operations_cobro_abierto, drive_deliveries_aclarar_cobro y operations_asignaciones, y volver a crear operations_prueba como en la 0177. Las tablas se quedan. Nada se borra. Repetible.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

-- ── (1) Quién lo tuvo ──
create table if not exists delivery_assignments (
  id           bigint generated always as identity primary key,
  operation_id bigint not null references operations (id),
  business_id  text not null references businesses (id),
  city_id      text not null references cities (id),
  driver_id    bigint not null references delivery_drivers (id),
  driver_user  uuid references users (id),
  from_at      timestamptz not null default now(),
  to_at        timestamptz,                                     -- null: lo tiene ahora
  constraint delivery_assignments_horas check (to_at is null or to_at >= from_at)
);
create unique index if not exists delivery_assignments_abierta on delivery_assignments (operation_id) where to_at is null;
create index if not exists delivery_assignments_pedido on delivery_assignments (operation_id, id desc);

create or replace function operations_asignaciones() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  update delivery_assignments a set to_at = greatest(clock_timestamp(), a.from_at) where a.operation_id = new.id and a.to_at is null;
  if new.driver_id is not null then
    insert into delivery_assignments (operation_id, business_id, city_id, driver_id, driver_user, from_at)
    select new.id, new.business_id, new.city_id, d.id, d.user_id, clock_timestamp() from delivery_drivers d where d.id = new.driver_id;
  end if;
  return null;
end $$;
drop trigger if exists operations_asignaciones_nueva on operations;
create trigger operations_asignaciones_nueva after insert on operations for each row
  when (new.kind in ('order', 'market_order') and new.driver_id is not null) execute function operations_asignaciones();
drop trigger if exists operations_asignaciones on operations;
create trigger operations_asignaciones after update of driver_id on operations for each row
  when (new.kind in ('order', 'market_order') and new.driver_id is distinct from old.driver_id) execute function operations_asignaciones();

-- Los que ya tienen repartidor hoy (en curso, o terminados hace menos de 72 horas): desde la última vez que se asignó.
drop trigger if exists delivery_assignments_antes on delivery_assignments;
insert into delivery_assignments (operation_id, business_id, city_id, driver_id, driver_user, from_at)
select o.id, o.business_id, o.city_id, d.id, d.user_id,
       least(now(), coalesce((select max(e.at) from operation_events e where e.operation_id = o.id and e.kind = 'driver_assigned'), o.confirmed_at, o.sent_at))
  from operations o join delivery_drivers d on d.id = o.driver_id
 where o.kind in ('order', 'market_order') and o.business_id is not null and (o.status = 'confirmed' or coalesce(o.done_at, o.cancelled_at) > now() - interval '72 hours')
   and not exists (select 1 from delivery_assignments a where a.operation_id = o.id);

create or replace function delivery_assignments_antes() returns trigger language plpgsql as $$
begin
  if tg_op = 'DELETE' then raise exception 'delivery_assignments no se borra'; end if;
  if tg_op = 'INSERT' then
    if pg_trigger_depth() < 2 then raise exception 'delivery_assignments la llena el pedido al cambiar de repartidor'; end if;
    return new;
  end if;
  if (to_jsonb(new) - 'to_at' - 'business_id' - 'city_id') <> (to_jsonb(old) - 'to_at' - 'business_id' - 'city_id') or old.to_at is not null and new.to_at is distinct from old.to_at
     or new.to_at is distinct from old.to_at and pg_trigger_depth() < 2 then
    raise exception 'una asignación solo se termina, y una vez';
  end if;
  return new;
end $$;
create trigger delivery_assignments_antes before insert or update or delete on delivery_assignments for each row execute function delivery_assignments_antes();

-- ── (2) Lo que subió tarde ──
create table if not exists delivery_late_steps (
  id            bigint generated always as identity primary key,
  operation_id  bigint not null references operations (id),
  business_id   text not null references businesses (id),
  city_id       text not null references cities (id),
  assignment_id bigint not null references delivery_assignments (id),
  driver_id     bigint not null references delivery_drivers (id),
  driver_user   uuid not null references users (id),
  cash_cents    integer check (cash_cents >= 0),                -- lo que dijo que le dieron, en total; null: el pedido ya estaba pagado
  other_cents   integer check (other_cents >= 0),               -- después dijo otro monto (el último)
  phone_at      timestamptz,                                    -- la hora que dice su teléfono: se muestra, no decide
  received_at   timestamptz not null default now(),
  blocks        boolean not null default false,                 -- mientras esté abierta, el pedido espera
  status        text not null default 'open' check (status in ('open', 'resolved')),
  outcome       text check (outcome in ('cobro', 'no_cobro', 'sin_efecto')),
  in_order      boolean,                                        -- 'cobro': quedó en el pedido (true) o anotado aquí, sin tocarlo (false)
  settled_cents integer check (settled_cents >= 0),             -- 'cobro': el monto que se dio por cobrado (uno de los que dijo)
  cash_at       timestamptz,                                    -- 'cobro': el día de ese efectivo, dentro del tiempo en que tuvo el pedido
  reason        text check (char_length(reason) between 3 and 500),
  resolved_by   uuid references users (id),
  resolved_as   text check (resolved_as in ('member', 'admin')),
  resolved_at   timestamptz,
  disputed_at   timestamptz,                                    -- el repartidor no está de acuerdo: lo decide el equipo
  dispute_note  text check (char_length(dispute_note) <= 500),
  warned_at     timestamptz,
  team_at       timestamptz,
  alert_at      timestamptz,
  incident_id   bigint references delivery_incidents (id),      -- su caso en la cola del equipo
  constraint delivery_late_steps_una unique (operation_id, driver_user),
  constraint delivery_late_steps_decidida check ((status = 'resolved') = (outcome is not null) and (outcome is null) = (resolved_at is null) and (outcome is null) = (resolved_by is null) and (outcome is null) = (resolved_as is null)),
  constraint delivery_late_steps_cobro check (coalesce(outcome = 'cobro', false) = (in_order is not null) and (in_order is null) = (cash_at is null) and (in_order is null) = (settled_cents is null)),
  constraint delivery_late_steps_motivo check (outcome is null or outcome = 'cobro' or reason is not null)
);
create index if not exists delivery_late_steps_abiertas on delivery_late_steps (received_at, id) where status = 'open';
create index if not exists delivery_late_steps_negocio on delivery_late_steps (business_id, id desc);
create index if not exists delivery_late_steps_persona on delivery_late_steps (driver_user, id desc);
create index if not exists delivery_late_steps_aparte on delivery_late_steps (driver_id, cash_at) where outcome = 'cobro' and not in_order;

create or replace function delivery_late_steps_antes() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare a delivery_assignments; o record;
begin
  if tg_op = 'DELETE' then raise exception 'delivery_late_steps no se borra'; end if;
  if tg_op = 'INSERT' then
    -- Solo de quien tuvo ese pedido; lo demás lo pone la base.
    select * into a from delivery_assignments x where x.id = new.assignment_id and x.operation_id = new.operation_id;
    if a.id is null or a.driver_user is null then raise exception 'cobro tardío: esa persona no tuvo el pedido' using errcode = '23514', hint = 'cobro_ajeno'; end if;
    select x.status, x.pay_mode into o from operations x where x.id = new.operation_id;
    new.business_id := a.business_id; new.city_id := a.city_id; new.driver_id := a.driver_id; new.driver_user := a.driver_user;
    new.received_at := now();
    new.blocks := coalesce(o.status = 'confirmed' and o.pay_mode = 'entrega' and new.cash_cents is not null and (a.to_at is null or a.to_at > now() - interval '72 hours'), false);
    if new.status <> 'open' or num_nonnulls(new.outcome, new.in_order, new.reason, new.resolved_by, new.resolved_as, new.resolved_at, new.disputed_at, new.cash_at, new.settled_cents) > 0 then raise exception 'cobro tardío: nace abierto'; end if;
    return new;
  end if;
  if (to_jsonb(new) - array['other_cents', 'blocks', 'status', 'outcome', 'in_order', 'settled_cents', 'cash_at', 'reason', 'resolved_by', 'resolved_as', 'resolved_at', 'disputed_at', 'dispute_note', 'warned_at', 'team_at', 'alert_at', 'incident_id', 'business_id', 'city_id'])
     <> (to_jsonb(old) - array['other_cents', 'blocks', 'status', 'outcome', 'in_order', 'settled_cents', 'cash_at', 'reason', 'resolved_by', 'resolved_as', 'resolved_at', 'disputed_at', 'dispute_note', 'warned_at', 'team_at', 'alert_at', 'incident_id', 'business_id', 'city_id']) then
    raise exception 'cobro tardío: lo que dijo el repartidor no se cambia';
  end if;
  if old.status = 'open' and new.status = 'resolved' then
    if new.disputed_at is distinct from old.disputed_at or new.blocks is distinct from old.blocks then raise exception 'cobro tardío: decidir no cambia nada más'; end if;
    if old.disputed_at is not null and new.resolved_as <> 'admin' then raise exception 'cobro tardío: lo decide el equipo' using errcode = '23514', hint = 'cobro_equipo'; end if;
    -- Nadie decide lo suyo: ni con su cuenta ni con una que se juntó con la suya, y tampoco quien declaró otro cobro del mismo pedido.
    if exists (select 1 from delivery_late_steps x where x.operation_id = new.operation_id and cuenta_que_queda(x.driver_user) = cuenta_que_queda(new.resolved_by)) then
      raise exception 'cobro tardío: no lo decide el repartidor' using errcode = '23514', hint = 'cobro_propio';
    end if;
    if new.outcome = 'cobro' and (new.settled_cents is null or new.settled_cents is distinct from new.cash_cents and new.settled_cents is distinct from new.other_cents) then
      raise exception 'cobro tardío: el monto es uno de los que dijo el repartidor' using errcode = '23514', hint = 'cobro_monto';
    end if;
    new.resolved_at := now();
    return new;
  end if;
  if old.status = 'resolved' and new.status = 'open' then
    -- «No estoy de acuerdo»: una vez, de lo que no se le dio por cobrado. No vuelve a parar el pedido.
    if old.outcome = 'cobro' or old.disputed_at is not null or new.disputed_at is null then raise exception 'cobro tardío: lo decidido ya no cambia'; end if;
    new.blocks := false;
    return new;
  end if;
  if (to_jsonb(new) - array['other_cents', 'warned_at', 'team_at', 'alert_at', 'incident_id', 'business_id', 'city_id']) <> (to_jsonb(old) - array['other_cents', 'warned_at', 'team_at', 'alert_at', 'incident_id', 'business_id', 'city_id']) then
    raise exception 'cobro tardío: lo decidido ya no cambia';
  end if;
  return new;
end $$;
drop trigger if exists delivery_late_steps_antes on delivery_late_steps;
create trigger delivery_late_steps_antes before insert or update or delete on delivery_late_steps for each row execute function delivery_late_steps_antes();

-- ── (3) Las preguntas ── Volátiles a propósito: quien esperó el candado del pedido ve lo que se guardó mientras esperaba.
create or replace function op_cobro_por_aclarar(p_op bigint) returns boolean language sql volatile security definer set search_path = public, pg_temp as $$
  select exists (select 1 from delivery_late_steps s join operations o on o.id = s.operation_id
                  where s.operation_id = p_op and o.status = 'confirmed' and (s.status = 'open' and s.blocks or s.outcome = 'cobro' and not s.in_order)) $$;
-- ¿Ya se decidió que ESTE repartidor cobró este pedido, para cerrarlo a su nombre?
create or replace function op_cobro_aclarado(p_op bigint, p_driver bigint) returns boolean language sql volatile security definer set search_path = public, pg_temp as $$
  select exists (select 1 from delivery_late_steps s where s.operation_id = p_op and s.driver_id = p_driver and s.outcome = 'cobro' and s.in_order) $$;
revoke execute on function op_cobro_por_aclarar(bigint), op_cobro_aclarado(bigint, bigint) from public;
revoke execute on function operations_asignaciones(), delivery_late_steps_antes() from public;
grant execute on function op_cobro_por_aclarar(bigint), op_cobro_aclarado(bigint, bigint) to tolatino_app;

-- ── (4) Mientras espera ──
create or replace function operations_cobro_abierto() returns trigger language plpgsql as $$
begin
  if not op_cobro_por_aclarar(new.id) then return new; end if;
  -- El cierre que sale de la decisión.
  if new.driver_id is not null and op_cobro_aclarado(new.id, new.driver_id) then return new; end if;
  if new.driver_id is not null and new.driver_id is distinct from old.driver_id then
    raise exception 'cobro por aclarar: el pedido no pasa a otro repartidor' using errcode = '23514', hint = 'cobro_abierto';
  end if;
  if new.cash_collected_cents is not null and new.cash_collected_cents is distinct from old.cash_collected_cents then
    raise exception 'cobro por aclarar: no se cobra otra vez' using errcode = '23514', hint = 'cobro_abierto';
  end if;
  if new.status is distinct from old.status then
    if new.status = 'cancelled' and new.cancelled_by is not distinct from 'admin' then return new; end if;
    if new.status = 'done' and (coalesce(new.status_detail, '') in ('devuelto', 'dd_cliente', 'dd_perdido')
       or new.driver_id is null and exists (select 1 from drive_deliveries d where d.operation_id = new.id and (d.status = 'delivered' or d.picked_up_at is not null))) then return new; end if;
    raise exception 'cobro por aclarar: el pedido no se cierra ni se cancela' using errcode = '23514', hint = 'cobro_abierto';
  end if;
  return new;
end $$;
drop trigger if exists operations_cobro_abierto on operations;
create trigger operations_cobro_abierto before update of driver_id, status, cash_collected_cents on operations for each row
  when (new.kind in ('order', 'market_order') and old.status = 'confirmed'
        and (new.driver_id is distinct from old.driver_id or new.status is distinct from old.status or new.cash_collected_cents is distinct from old.cash_collected_cents))
  execute function operations_cobro_abierto();

-- Tampoco se pide DoorDash. (El nombre lo pone antes que drive_deliveries_antes: contesta con su pista.)
create or replace function drive_deliveries_cobro_abierto() returns trigger language plpgsql as $$
begin
  if op_cobro_por_aclarar(new.operation_id) then raise exception 'cobro por aclarar: no se pide DoorDash' using errcode = '23514', hint = 'cobro_abierto'; end if;
  return new;
end $$;
drop trigger if exists drive_deliveries_aclarar_cobro on drive_deliveries;
create trigger drive_deliveries_aclarar_cobro before insert on drive_deliveries for each row execute function drive_deliveries_cobro_abierto();

-- La prueba al cerrar (operations_prueba, 0177 y 0463: la función no cambia): el cierre que decidió una persona no la pide otra vez.
drop trigger if exists operations_prueba on operations;
create trigger operations_prueba before update of status on operations for each row
  when (new.status = 'done' and (new.driver_id is null or not op_cobro_aclarado(new.id, new.driver_id))) execute function operations_prueba();

-- ── (5) La alerta del equipo de dinero a las 72 horas ── Se amplía desde la definición que tenga la base.
do $$
declare
  tipo_nuevo constant text := 'cash_late_stuck';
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

select tolatino_privilegios();
commit;
