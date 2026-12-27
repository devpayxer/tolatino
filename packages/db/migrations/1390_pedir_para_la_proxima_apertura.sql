-- 1390 · 26 dic (F-1, KZ) · Pedir para la próxima apertura: la base. Plan: docs/diseno/plan/fogon-f1.md. El motor es apps/web/lib/apertura.ts.
--   · operation_encargos.clase: 'encargo' (de fábrica, todo lo de antes) o 'apertura' (un pedido normal para otro día). No cambia nunca. Cada clase cuenta su propio tope.
--   · apertura_settings: del negocio: cuándo recibe (apagado, próxima apertura, 7 o 14 días), hasta cuándo se pide antes de abrir, y sus topes por día y por media hora.
--   · operation_apartados: lo que un pedido para otro día aparta del inventario. Vuelve UNA vez, en la misma transacción que cierra el pedido, lo cierre quien lo cierre (disparador).
--   · Interruptor por ciudad comida.proxima_apertura y el techo de días en Configuración.
-- compatible: la app anterior no escribe ninguna 'apertura' y lee los encargos igual. Repetible. Nada se borra.
-- Vuelta atrás: apagar comida.proxima_apertura y dejar terminar los vivos.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

alter table operation_encargos add column if not exists clase text not null default 'encargo';
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'operation_encargos_clase_ok') then
    alter table operation_encargos add constraint operation_encargos_clase_ok check (clase in ('encargo', 'apertura') and not (mayoreo and clase <> 'encargo'));
  end if;
end $$;

create table if not exists apertura_settings (
  business_id text primary key references businesses(id),
  city_id     text not null references cities(id),
  dias        smallint not null default 0 check (dias in (0, 1, 7, 14)),                                   -- 0 apagado · 1 solo la próxima apertura
  cierre_min  integer not null default 0 check (cierre_min in (0, 120, 240, 720, 1440, 2880, 4320)),        -- cuánto antes de abrir se deja de pedir
  cap_dia     smallint check (cap_dia between 1 and 500),
  cap_media   smallint check (cap_media between 1 and 100),
  updated_by  uuid references users(id),
  updated_at  timestamptz not null default now()
);

create table if not exists operation_apartados (
  operation_id bigint not null references operations(id),
  item_id      bigint not null references items(id),
  business_id  text not null references businesses(id),
  city_id      text not null references cities(id),
  fecha        date not null,
  modo         text not null check (modo in ('qty', 'day')),
  cant         integer not null check (cant > 0),
  vuelto_at    timestamptz,
  created_at   timestamptz not null default now(),
  primary key (operation_id, item_id)
);
create index if not exists operation_apartados_dia_idx on operation_apartados (item_id, fecha) where vuelto_at is null and modo = 'day';

-- ── Cuántos lleva un día (cada clase, los suyos) y una media hora ──
create or replace function encargos_del_dia(p_negocio text, p_fecha date) returns integer language sql volatile as $$
  select count(*)::int from operation_encargos e join operations o on o.id = e.operation_id
   where e.business_id = p_negocio and e.fecha = p_fecha and e.clase = 'encargo'
     and (o.status in ('change_proposed', 'confirmed', 'done') or o.status = 'pending' and (o.respond_by is null or o.respond_by > clock_timestamp())) $$;
create or replace function aperturas_del_dia(p_negocio text, p_fecha date, p_hora timestamptz default null) returns integer language sql volatile as $$
  select count(*)::int from operation_encargos e join operations o on o.id = e.operation_id
   where e.business_id = p_negocio and e.fecha = p_fecha and e.clase = 'apertura' and (p_hora is null or o.scheduled_at = p_hora)
     and (o.status in ('change_proposed', 'confirmed', 'done') or o.status = 'pending' and (o.respond_by is null or o.respond_by > clock_timestamp())) $$;

create or replace function operation_encargos_antes() returns trigger language plpgsql as $$
declare o operations; tope int; media int; zona text;
begin
  if tg_op = 'DELETE' then raise exception 'operation_encargos: nada se borra'; end if;
  if tg_op = 'UPDATE' then
    if (new.operation_id, new.fecha, new.prep_from, new.cancel_until, new.modo, new.cobro_pct, new.clase) is distinct from (old.operation_id, old.fecha, old.prep_from, old.cancel_until, old.modo, old.cobro_pct, old.clase) then
      raise exception 'operation_encargos: la fecha, el modo, la clase y los plazos del encargo no cambian';
    end if;
    return new;
  end if;
  select * into o from operations where id = new.operation_id;
  if o.id is null or o.business_id is null then raise exception 'operation_encargos: el encargo es de una operación de un negocio' using hint = 'encargo_forma'; end if;
  if new.modo is distinct from coalesce(o.mode, 'pickup') then raise exception 'operation_encargos: el modo del encargo es el de su operación' using hint = 'encargo_forma'; end if;
  if o.alcohol then raise exception 'encargo: el alcohol nunca es por encargo' using hint = 'encargo_alcohol'; end if;
  new.business_id := o.business_id; new.city_id := o.city_id;
  perform encargo_candado(new.business_id, new.fecha);
  if new.clase = 'apertura' then
    select timezone into zona from cities where id = new.city_id;
    -- Nace esperando respuesta (nunca aceptado solo), con su día de verdad, y contesta antes de que la retención se acabe.
    if o.kind <> 'order' or o.status <> 'pending' or o.scheduled_at is null or (o.scheduled_at at time zone zona)::date <> new.fecha or new.fecha <= (now() at time zone zona)::date then
      raise exception 'operation_encargos: un pedido para otro día nace por contestar y en su fecha' using hint = 'encargo_forma';
    end if;
    if o.respond_by is null or o.respond_by > least(new.prep_from, cita_tope_envio(now())) then
      raise exception 'operation_encargos: el plazo pasa de la preparación o de lo que dura la retención' using hint = 'encargo_forma';
    end if;
    select s.cap_dia, s.cap_media into tope, media from apertura_settings s where s.business_id = new.business_id and s.dias > 0;
    if not found then raise exception 'operation_encargos: el negocio no recibe pedidos para otro día' using hint = 'apertura_apagada'; end if;
    if tope is not null and aperturas_del_dia(new.business_id, new.fecha) >= tope then
      raise exception 'operation_encargos: ese día ya no tiene cupo' using hint = 'encargo_lleno';
    end if;
    if media is not null and aperturas_del_dia(new.business_id, new.fecha, o.scheduled_at) >= media then
      raise exception 'operation_encargos: esa hora ya no tiene cupo' using hint = 'encargo_lleno';
    end if;
    return new;
  end if;
  select s.cap_dia into tope from encargo_settings s where s.business_id = new.business_id;
  if tope is not null and encargos_del_dia(new.business_id, new.fecha) >= tope then
    raise exception 'operation_encargos: ese día ya no tiene cupo' using hint = 'encargo_lleno';
  end if;
  return new;
end $$;

-- ── El inventario de un pedido para otro día ──
-- Lo apartado del inventario del día de un producto para una fecha.
create or replace function apartado_del_dia(p_item bigint, p_fecha date) returns integer language sql stable as $$
  select coalesce(sum(cant), 0)::int from operation_apartados where item_id = p_item and fecha = p_fecha and modo = 'day' and vuelto_at is null $$;
-- Aparta, con el producto tomado hasta el commit: el fijo baja ya; el del día se cuenta contra el de su fecha y no toca el de hoy.
create or replace function apartar_para_otro_dia(p_op bigint, p_item bigint, p_cant integer) returns void language plpgsql as $$
declare i items; e operation_encargos;
begin
  select * into e from operation_encargos where operation_id = p_op and clase = 'apertura';
  if not found then raise exception 'apartar: no es un pedido para otro día' using hint = 'encargo_forma'; end if;
  select * into i from items where id = p_item and business_id = e.business_id for update;
  if not found then raise exception 'apartar: el producto no es de ese negocio' using hint = 'encargo_forma'; end if;
  if i.stock_mode = 'none' then return; end if;
  if (case when i.stock_mode = 'day' then i.stock_par - apartado_del_dia(p_item, e.fecha) else i.stock_left end) < p_cant then
    raise exception 'apartar: no alcanza' using hint = 'apartado_agotado';
  end if;
  insert into operation_apartados (operation_id, item_id, business_id, city_id, fecha, modo, cant) values (p_op, p_item, e.business_id, e.city_id, e.fecha, i.stock_mode, p_cant);
  if i.stock_mode = 'qty' then update items set stock_left = stock_left - p_cant, updated_at = now() where id = p_item; end if;
end $$;
-- Vuelve una vez, en la transacción que cierra el pedido: cancelar, rechazar, vencer, la tarjeta que no se dejó cobrar o el negocio frenado.
create or replace function operations_apartado_vuelve() returns trigger language plpgsql as $$
begin
  perform 1 from items where id in (select item_id from operation_apartados where operation_id = new.id and vuelto_at is null) order by id for update;
  with v as (update operation_apartados set vuelto_at = now() where operation_id = new.id and vuelto_at is null returning item_id, cant, modo, fecha)
  update items i set stock_left = least(9999, i.stock_left + v.cant), updated_at = now() from v
   where i.id = v.item_id and i.stock_mode = v.modo and (v.modo = 'qty' or i.stock_day = v.fecha);
  return null;
end $$;
drop trigger if exists operations_apartado_vuelve on operations;
create trigger operations_apartado_vuelve after update of status on operations for each row
  when (new.kind = 'order' and new.status in ('cancelled', 'declined', 'expired') and old.status is distinct from new.status) execute function operations_apartado_vuelve();

insert into feature_flags (key, enabled, scopable, note) values
  ('comida.proxima_apertura', legal_entorno() = 'pruebas', true, 'F-1 · Pedir para la próxima apertura con el local cerrado: se retiene al enviar y se cobra cuando el negocio acepta. Por ciudad. Apagarlo solo deja de ofrecerlo; los vivos siguen su curso.')
on conflict (key) do nothing;
insert into config_keys (key, min, max, def, unit, section, label, help, sort) values
  ('apertura_dias_max', 1, 14, 14, '{"es":"días","en":"days"}', 'negocios', '{"es":"Pedidos para otro día · hasta cuántos días adelante","en":"Orders for another day · how many days ahead"}',
    '{"es":"El techo para todos los negocios de Comida. Cada negocio elige la próxima apertura, 7 o 14 días sin pasar de este.","en":"The ceiling for every food business. Each one chooses its next opening, 7 or 14 days, up to this one."}', 64)
on conflict (key) do nothing;

select tolatino_privilegios();
commit;
