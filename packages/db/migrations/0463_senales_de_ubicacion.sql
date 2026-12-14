-- 0463 · Seguridad · S-10. Las señales de ubicación de una entrega y la prueba que piden.
-- (1) delivery_location_signals: los HECHOS que el servidor ve en las posiciones de una entrega (lib/ubicacion-senales.ts): un salto de lugar a una
--     velocidad que no es posible, una velocidad declarada fuera de rango, una precisión declarada que no cuadra (mala, en cero o siempre la misma
--     moviéndose) y la marca de ubicación simulada que manda el sistema del teléfono (Android). SOLO inserción. NO guarda posición: solo la clase, cuántas
--     lecturas y la medida (m/s o metros), así que no hay nada que purgar. Una señal no castiga: abre UNA incidencia «ubicacion» para el equipo (Super
--     Admin › Repartidores y Colas, como la del código del cliente) y pide la prueba de entrega del repartidor para cerrar.
-- (2) operations_prueba: un pedido con repartidor y con señales de ESE repartidor no se cierra («done») sin SU prueba (la foto o el código del cliente),
--     pida o no prueba el negocio; el pago sale al cerrarse. Lo demás, igual que 0443. Los Mandaos (delivery_legs) ya exigen siempre su prueba al
--     entregar (código en mano o foto en la puerta, delivery_legs_antes, 0286).
-- compatible: tabla y función nuevas; un tipo más de incidencia; la app anterior no las usa.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '5min';

create table if not exists delivery_location_signals (
  id            bigint generated always as identity primary key,
  operation_id  bigint not null references operations (id),
  leg_id        bigint references delivery_legs (id),
  rider_user_id uuid not null references users (id),
  city_id       text not null references cities (id),
  kind          text not null check (kind in ('salto', 'velocidad', 'precision', 'simulada')),
  n             integer not null default 1 check (n between 1 and 1000),
  valor         real check (valor is null or (valor >= 0 and valor <= 100000)),
  source        text not null check (source in ('app', 'web', 'punto')),
  at            timestamptz not null default now()
);
create index if not exists delivery_location_signals_entrega on delivery_location_signals (operation_id, rider_user_id);
drop trigger if exists delivery_location_signals_inmutable on delivery_location_signals;
create trigger delivery_location_signals_inmutable before update or delete on delivery_location_signals for each row execute function envio_solo_insercion();
drop trigger if exists delivery_location_signals_sin_truncate on delivery_location_signals;
create trigger delivery_location_signals_sin_truncate before truncate on delivery_location_signals for each statement execute function envio_solo_insercion();

-- Un tipo más de incidencia del repartidor: «ubicacion».
alter table delivery_incidents drop constraint if exists delivery_incidents_kind_check;
alter table delivery_incidents add constraint delivery_incidents_kind_check check (kind in ('accidente', 'codigo', 'reclamo', 'otro', 'ubicacion'));

-- Anotar las señales de una entrega. p_senales: [{"k": clase, "n": lecturas, "v": medida}]. La llama la persona de la entrega (declarada en la transacción:
-- lib/ubicacion-senales.ts › anotarSenales con qAcceso usuario:<ella>), el equipo o el sistema (acceso_exigir_persona), y solo anota si p_rider es quien
-- lleva ESA entrega: el repartidor del tramo p_leg (que debe ser de p_op) o, sin tramo, el del pedido (operations.driver_id); si no, null.
-- Una misma entrega, persona y clase no se anota más de una vez por minuto, y hasta 100 filas por entrega y persona: primero sin candado (lo barato) y otra
-- vez con la entrega bloqueada. Abre la incidencia «ubicacion» de esa entrega (una abierta por operación y tipo) y devuelve su id SOLO si la abrió ahora
-- (para mandarla a la cola); si no, null.
create or replace function ubicacion_anotar(p_op bigint, p_leg bigint, p_rider uuid, p_source text, p_senales jsonb) returns bigint
  language plpgsql security definer set search_path = public, pg_temp as $$
declare o operations; s jsonb; k text; nuevas integer := 0; inc bigint; num text; drv bigint; quien uuid; leg_op bigint; es text[] := '{}'; en text[] := '{}';
begin
  perform acceso_exigir_persona(p_rider, 'ubicacion_anotar');
  if p_op is null or p_rider is null or p_source not in ('app', 'web', 'punto') or jsonb_typeof(p_senales) is distinct from 'array' then return null; end if;
  -- Lo barato, sin candado: el tope por entrega y «una por minuto» de todas las clases pedidas.
  if (select count(*) from delivery_location_signals x where x.operation_id = p_op and x.rider_user_id = p_rider) >= 100 then return null; end if;
  if not exists (select 1 from jsonb_array_elements(p_senales) e
                  where e->>'k' in ('salto', 'velocidad', 'precision', 'simulada')
                    and not exists (select 1 from delivery_location_signals x where x.operation_id = p_op and x.rider_user_id = p_rider and x.kind = e->>'k' and x.at > now() - interval '1 minute')) then
    return null;
  end if;
  select * into o from operations where id = p_op for update;
  if not found then return null; end if;
  -- Solo la persona que lleva ESTA entrega.
  if p_leg is not null then
    select l.operation_id, dd.user_id into leg_op, quien from delivery_legs l
      left join delivery_drivers dd on dd.id = l.driver_id and (dd.business_id is not null or dd.kind = 'independent') where l.id = p_leg;
    if leg_op is distinct from p_op then return null; end if;
  else
    select dd.user_id into quien from delivery_drivers dd where dd.id = o.driver_id and (dd.business_id is not null or dd.kind = 'independent');
  end if;
  if quien is null or not (quien is not distinct from p_rider) then return null; end if;
  -- Otra vez, con la entrega bloqueada.
  if (select count(*) from delivery_location_signals x where x.operation_id = p_op and x.rider_user_id = p_rider) >= 100 then return null; end if;
  for s in select * from jsonb_array_elements(p_senales) limit 4 loop
    k := s->>'k';
    if k not in ('salto', 'velocidad', 'precision', 'simulada') then continue; end if;
    if exists (select 1 from delivery_location_signals x where x.operation_id = p_op and x.rider_user_id = p_rider and x.kind = k and x.at > now() - interval '1 minute') then continue; end if;
    insert into delivery_location_signals (operation_id, leg_id, rider_user_id, city_id, kind, n, valor, source)
    values (p_op, p_leg, p_rider, o.city_id, k, least(greatest(coalesce((s->>'n')::integer, 1), 1), 1000),
            case when (s->>'v') ~ '^[0-9]+(\.[0-9]+)?$' then least((s->>'v')::real, 100000) end, p_source);
    nuevas := nuevas + 1;
    es := es || case k when 'salto' then 'salto de lugar' when 'velocidad' then 'velocidad' when 'precision' then 'precisión' else 'ubicación simulada' end;
    en := en || case k when 'salto' then 'location jump' when 'velocidad' then 'speed' when 'precision' then 'accuracy' else 'simulated location' end;
  end loop;
  if nuevas = 0 then return null; end if;
  drv := coalesce((select l.driver_id from delivery_legs l where l.id = p_leg), o.driver_id);
  num := o.number;
  insert into delivery_incidents (operation_id, driver_user, driver_id, business_id, city_id, kind, note)
  values (p_op, p_rider, drv, o.business_id, o.city_id, 'ubicacion',
          jsonb_build_object('es', 'Señales de ubicación que no cuadran en la entrega ' || num || ' (' || array_to_string(es, ', ') || '). Para cerrarla se pide la foto o el código del cliente. Revisa la prueba y el recorrido.',
                             'en', 'Location signals that do not add up on delivery ' || num || ' (' || array_to_string(en, ', ') || '). Closing it requires the photo or the customer code. Review the proof and the route.'))
  on conflict (operation_id, kind) where operation_id is not null and status = 'open' do nothing
  returning id into inc;
  return inc;
end $$;

-- ¿Esta entrega tiene señales de ESTA persona? (lo leen el cierre y la pantalla del repartidor).
create or replace function ubicacion_con_senales(p_op bigint, p_rider uuid) returns boolean language sql stable as $$
  select exists (select 1 from delivery_location_signals x where x.operation_id = p_op and x.rider_user_id = p_rider)
$$;

-- La prueba al cerrar (0443 + las señales de ubicación).
create or replace function operations_prueba() returns trigger language plpgsql as $$
begin
  if new.alcohol and new.status_detail is not distinct from 'devuelto' and coalesce(new.stage, '') not in ('delivered', 'picked_up') then
    return new;
  end if;
  if new.kind = 'order' and coalesce(new.mode, 'pickup') = 'delivery' and new.driver_id is not null and new.status = 'done' and old.status is distinct from 'done'
     and coalesce((select s.proof from delivery_settings s where s.business_id = new.business_id), false)
     and not exists (select 1 from delivery_proofs p where p.operation_id = new.id) then
    raise exception 'entrega sin prueba' using errcode = 'P0001', hint = 'sin_prueba';
  end if;
  -- El mercado con repartidor: siempre la prueba del repartidor que lo lleva (foto o el código del cliente); nunca la del panel.
  if new.kind = 'market_order' and coalesce(new.mode, 'pickup') = 'delivery' and new.driver_id is not null and new.status = 'done' and old.status is distinct from 'done'
     and not exists (select 1 from delivery_proofs p where p.operation_id = new.id and p.kind in ('foto', 'codigo') and p.driver_id = new.driver_id) then
    raise exception 'entrega del mercado sin la prueba del repartidor' using errcode = 'P0001', hint = 'sin_prueba_repartidor';
  end if;
  -- S-10 · Con señales de ubicación del repartidor que la lleva: su prueba (foto o el código del cliente), pida o no prueba el negocio.
  if new.kind in ('order', 'market_order') and coalesce(new.mode, 'pickup') = 'delivery' and new.driver_id is not null and new.status = 'done' and old.status is distinct from 'done'
     and ubicacion_con_senales(new.id, (select d.user_id from delivery_drivers d where d.id = new.driver_id and (d.business_id is not null or d.kind = 'independent')))
     and not exists (select 1 from delivery_proofs p where p.operation_id = new.id and p.kind in ('foto', 'codigo') and p.driver_id = new.driver_id) then
    raise exception 'entrega con señales de ubicación sin la prueba del repartidor' using errcode = 'P0001', hint = 'senales_sin_prueba';
  end if;
  return new;
end $$;

revoke execute on function ubicacion_anotar(bigint, bigint, uuid, text, jsonb) from public;
grant execute on function ubicacion_anotar(bigint, bigint, uuid, text, jsonb) to tolatino_app;

select tolatino_privilegios();

commit;
