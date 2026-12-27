-- 1433 · 27 dic (C-9, fila LM) · Camión y ambulante: el negocio publica las paradas de su semana, dice «Estoy aquí» y se le pide para recoger en una de ellas. Plan: docs/diseno/plan/comida-parte-2.md (T1 a T12). Motor: apps/web/lib/camion.ts.
--   · camion_paradas: el lugar, su punto, el día, las horas y cuántos pedidos caben cada 15 minutos. Son públicas, como el horario de un local. «Estoy aquí» usa el punto ya publicado: la ubicación del teléfono no se pide ni
--     se guarda, así que no hay recorrido (T5).
--   · camion_pedidos: la parada con la que se hizo cada pedido, copiada (quién pidió está en su operación, no se repite). Si la parada cambia de lugar, el pedido no cambia en silencio: la persona contesta, y sin respuesta todo vuelve (T3).
--   · Solo dentro de la ciudad del negocio (T6): por eso el impuesto de la ciudad es el del punto. Qué queda dentro sale de los pueblos y códigos postales de cada ciudad, nunca escrito a mano. Solo con el permiso de comida móvil al día (T7).
-- compatible: tablas, funciones y un interruptor nuevos, apagado; una clase más de pedido con fecha (más ancha: lo de antes sigue). Repetible. Nada se borra. Vuelta atrás: apagar comida.camion y dejar terminar las paradas con pedidos.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

create table if not exists camion_paradas (
  id           bigint generated always as identity primary key,
  business_id  text not null references businesses(id),
  city_id      text not null references cities(id),
  lugar        text not null check (char_length(btrim(lugar)) between 3 and 80),
  punto        geography(Point, 4326) not null,
  dia          date not null,
  desde        timestamptz not null,
  hasta        timestamptz not null,
  cupo         smallint not null default 4 check (cupo between 1 and 50), -- pedidos cada 15 minutos
  serie        uuid,                        -- se repite cada semana: la misma serie, otro día
  estado       text not null default 'publicada' check (estado in ('publicada', 'aqui', 'terminada', 'cancelada', 'no_llego')),
  vez          smallint not null default 0, -- cuántas veces cambió de lugar
  antes_lugar  text,                        -- el lugar de antes, para enseñar el cambio
  llego_at     timestamptz,                 -- tocó «Estoy aquí»: la hora, nunca una ubicación
  se_fue_at    timestamptz,
  pregunta_at  timestamptz,                 -- T8 · se le preguntó al negocio si ya llegó
  tarde_at     timestamptz,                 -- T8 · se dio por tarde (lo dijo el negocio, o no contestó): quien pidió cancela gratis
  motivo       text check (char_length(motivo) <= 200),
  cancelo_equipo boolean not null default false, -- la canceló el equipo de To'Latino
  creada_por   uuid references users(id),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  constraint camion_paradas_horas check (hasta >= desde + interval '1 hour' and hasta <= desde + interval '15 hours')
);
create unique index if not exists camion_paradas_serie_uno on camion_paradas (serie, dia) where serie is not null;
create index if not exists camion_paradas_negocio_idx on camion_paradas (business_id, desde);
create index if not exists camion_paradas_ciudad_idx on camion_paradas (city_id, dia) where estado in ('publicada', 'aqui');
create index if not exists camion_paradas_punto_gix on camion_paradas using gist (punto) where estado in ('publicada', 'aqui');
create index if not exists camion_paradas_vivas_idx on camion_paradas (desde) where estado in ('publicada', 'aqui');
-- Las que se repiten: el negocio la deja de repetir sin tocar las que ya publicó.
create table if not exists camion_series (
  id           uuid primary key default gen_random_uuid(),
  business_id  text not null references businesses(id),
  city_id      text not null references cities(id),
  lugar        text not null check (char_length(btrim(lugar)) between 3 and 80),
  punto        geography(Point, 4326) not null,
  dow          smallint not null check (dow between 0 and 6),
  desde_min    smallint not null check (desde_min between 0 and 1439),
  hasta_min    smallint not null check (hasta_min between desde_min + 60 and desde_min + 840), -- pasa de 1440 si cruza la medianoche
  cupo         smallint not null default 4 check (cupo between 1 and 50),
  activa       boolean not null default true,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index if not exists camion_series_negocio_idx on camion_series (business_id) where activa;
create index if not exists camion_series_ciudad_idx on camion_series (city_id) where activa;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'camion_paradas_serie_fkey') then alter table camion_paradas add constraint camion_paradas_serie_fkey foreign key (serie) references camion_series(id); end if;
end $$;
create table if not exists camion_pedidos (
  operation_id   bigint primary key references operations(id),
  parada_id      bigint not null references camion_paradas(id),
  business_id    text not null references businesses(id),
  city_id        text not null references cities(id),
  hora           timestamptz not null,
  lugar          text not null,             -- donde aceptó recoger
  vez            smallint not null,         -- el cambio de lugar que ya aceptó; menor que el de la parada = falta que conteste
  contesta_hasta timestamptz,
  contesto_at    timestamptz,
  created_at     timestamptz not null default now()
);
create index if not exists camion_pedidos_parada_idx on camion_pedidos (parada_id, hora);
create index if not exists camion_pedidos_ciudad_idx on camion_pedidos (city_id);
create index if not exists camion_pedidos_contesta_idx on camion_pedidos (contesta_hasta) where contesta_hasta is not null;

-- ── Lo que se pregunta en varios sitios ──
-- T6 · ¿Ese punto queda en la ciudad? Cerca de uno de sus pueblos (o de su centro) y, si se sabe, en su mismo estado: el impuesto es el de allí.
create or replace function camion_en_ciudad(p_ciudad text, p_punto geography) returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from cities c where c.id = p_ciudad and p_punto is not null
     and (st_dwithin(c.center, p_punto, cfg_int('camion_zona_mi') * 1609.344)
       or exists (select 1 from jsonb_array_elements(c.towns) t where st_dwithin(st_setsrid(st_makepoint((t->>'lng')::float8, (t->>'lat')::float8), 4326)::geography, p_punto, cfg_int('camion_zona_mi') * 1609.344)))
     and coalesce((select z.state from geo_zips z where st_dwithin(z.geom::geography, p_punto, 16093) order by z.geom <-> p_punto::geometry limit 1), c.state) = c.state) $$;
-- T7 · Su permiso de comida móvil (o de venta ambulante) está al día ese día.
create or replace function camion_permiso(p_negocio text, p_at timestamptz default now()) returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from licenses l where l.business_id = p_negocio and l.kind in ('comida_movil', 'comida_ambulante') and l.status = 'valid' and licencia_vale(l.id, p_at)) $$;
-- Es camión o vendedor ambulante, y la ciudad y el equipo lo tienen encendido. p_solo: es lo primero que es, no una segunda cosa de un local: entonces solo se le pide para una de sus paradas (T1).
create or replace function camion_encendido(p_negocio text) returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from businesses b where b.id = p_negocio and b.status = 'active' and b.category_id = 'NEG-FOOD' and b.subcategory_ids && array['NEG-FOOD-06', 'NEG-FOOD-07'] and not b.modules_off ? 'camion' and flag_en_ciudad('comida.camion', b.city_id)) $$;
create or replace function camion_solo_paradas(p_negocio text) returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select camion_encendido(p_negocio) and exists (select 1 from businesses b where b.id = p_negocio and b.subcategory_ids[1] in ('NEG-FOOD-06', 'NEG-FOOD-07')) and exists (select 1 from camion_paradas p where p.business_id = p_negocio) $$;
create or replace function camion_vivo(p_estado text) returns boolean language sql immutable as $$ select p_estado in ('pending', 'change_proposed', 'confirmed') $$;
-- Los pedidos de una parada a los que todavía se les debe la comida.
create or replace function camion_faltan(p_parada bigint) returns integer language sql stable security definer set search_path = public, pg_temp as $$
  select count(*)::int from camion_pedidos q join operations o on o.id = q.operation_id where q.parada_id = p_parada and camion_vivo(o.status) $$;
-- T12 · Irse antes de la hora publicada, por ciudad y con su propio interruptor. A quién se le devuelve lo dice esta línea y solo ella (la pantalla y el dinero leen lo mismo): a quien todavía no le toca, a quien
-- lleva menos de 30 minutos tarde, y a quien no contestó el cambio de lugar. Pasada la gracia vale «no lo recogió».
create or replace function camion_irse(p_parada bigint) returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce((select flag_en_ciudad('comida.camion_irse', p.city_id) from camion_paradas p where p.id = p_parada), false) $$;
create or replace function camion_le_toca(p_hora timestamptz, p_se_va timestamptz, p_acepto boolean) returns boolean language sql immutable as $$ select not p_acepto or p_hora + interval '30 minutes' > p_se_va $$;
-- Cuántos volverían si se fuera ahora: es lo que confirma quien toca «Irme».
create or replace function camion_vuelven(p_parada bigint) returns integer language sql volatile security definer set search_path = public, pg_temp as $$
  select count(*)::int from camion_pedidos q join camion_paradas p on p.id = q.parada_id join operations o on o.id = q.operation_id where q.parada_id = p_parada and camion_vivo(o.status) and camion_le_toca(q.hora, clock_timestamp(), q.vez >= p.vez) $$;
-- El camión de este pedido se fue antes de la hora que publicó.
create or replace function camion_ido(p_op bigint) returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from camion_pedidos q join camion_paradas p on p.id = q.parada_id where q.operation_id = p_op and p.estado = 'terminada' and p.se_fue_at < p.hasta) $$;
-- ¿Se puede pedir para ella? Hasta media hora antes de irse, con el permiso vigente ese día (si se lo quitan, deja de recibir) y, si es la de hoy, sin los pedidos en pausa. Lo que enseña la página y lo que exige el pedido salen de aquí.
create or replace function camion_recibe(p_parada bigint) returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce((select p.estado in ('publicada', 'aqui') and p.hasta - interval '30 minutes' > now() and camion_permiso(p.business_id, greatest(p.desde, now())) and camion_encendido(p.business_id)
     and not (p.dia <= (now() at time zone zona_ciudad(p.city_id))::date and exists (select 1 from menu_settings s where s.business_id = p.business_id and s.pause_until > now())) from camion_paradas p where p.id = p_parada), false) $$;
-- El lugar que la persona aceptó y hasta cuándo está el camión: para los avisos y los relojes, que leen el pedido sin ser de nadie. Solo el sitio publicado, nunca de quién es.
create or replace function camion_lugar(p_op bigint) returns text language sql stable security definer set search_path = public, pg_temp as $$ select q.lugar from camion_pedidos q where q.operation_id = p_op $$;
create or replace function camion_hasta(p_op bigint) returns timestamptz language sql stable security definer set search_path = public, pg_temp as $$ select p.hasta from camion_pedidos q join camion_paradas p on p.id = q.parada_id where q.operation_id = p_op $$;
create or replace function camion_de(p_op bigint) returns boolean language sql stable security definer set search_path = public, pg_temp as $$ select exists (select 1 from camion_pedidos q where q.operation_id = p_op) $$;
-- Todavía no se le puede contar tarde ni no recogido: el camión no ha llegado, o la persona está contestando un cambio de lugar, o su dinero viene de vuelta.
create or replace function camion_espera(p_op bigint) returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from camion_pedidos q join camion_paradas p on p.id = q.parada_id where q.operation_id = p_op and (p.estado not in ('aqui', 'terminada') or q.vez < p.vez or p.estado = 'terminada' and p.se_fue_at < p.hasta and camion_le_toca(q.hora, p.se_fue_at, true))) $$;
-- T2, T3 · Cancela gratis aunque ya haya pasado su plazo: el camión va tarde, o cambió de lugar y no le sirve.
create or replace function camion_cancela(p_op bigint) returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from camion_pedidos q join camion_paradas p on p.id = q.parada_id where q.operation_id = p_op and (p.estado = 'publicada' and p.tarde_at is not null or p.estado in ('publicada', 'aqui') and q.vez < p.vez)) $$;

-- ── La parada ──
create or replace function camion_paradas_antes() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare n businesses; z text; sis boolean := acceso_es_dueno() or acceso_texto() = 'sistema:camion'; mueve boolean;
begin
  if tg_op = 'DELETE' then raise exception 'camion_paradas: nada se borra (se cancela)'; end if;
  if tg_op = 'INSERT' then
    -- Una vez por negocio: dos paradas a la vez no se cruzan.
    select * into n from businesses where id = new.business_id for update;
    if n.id is null or n.status <> 'active' or n.category_id <> 'NEG-FOOD' or not n.subcategory_ids && array['NEG-FOOD-06', 'NEG-FOOD-07'] then raise exception 'camion: ese negocio no publica paradas' using hint = 'camion_negocio'; end if;
    new.city_id := n.city_id; z := zona_ciudad(n.city_id);
    if new.estado <> 'publicada' or new.vez <> 0 or num_nonnulls(new.llego_at, new.se_fue_at, new.pregunta_at, new.tarde_at, new.motivo, new.antes_lugar) > 0 then raise exception 'camion: una parada nace publicada y sin historia' using hint = 'camion_paso'; end if;
    if not flag_en_ciudad('comida.camion', n.city_id) or n.modules_off ? 'camion' then raise exception 'camion: está apagado' using hint = 'camion_apagado'; end if;
    if (new.desde at time zone z)::date <> new.dia then raise exception 'camion: la hora no es de ese día' using hint = 'camion_hora'; end if;
    if new.hasta < clock_timestamp() + interval '1 hour' or new.dia > (now() at time zone z)::date + 28 then raise exception 'camion: esa hora ya no se puede publicar' using hint = 'camion_hora'; end if;
    if not camion_permiso(n.id, new.desde) then raise exception 'camion: su permiso no está al día' using hint = 'camion_permiso'; end if;
    if new.serie is not null and not exists (select 1 from camion_series s where s.id = new.serie and s.business_id = n.id) then raise exception 'camion: esa serie no es suya' using hint = 'camion_paso'; end if;
    if exists (select 1 from camion_paradas p where p.business_id = n.id and p.estado in ('publicada', 'aqui') and p.desde < new.hasta and p.hasta > new.desde) then raise exception 'camion: a esa hora ya está en otra parada' using hint = 'camion_choca'; end if;
  else
    if (new.id, new.business_id, new.city_id, new.serie, new.dia, new.desde, new.hasta, new.creada_por, new.created_at) is distinct from (old.id, old.business_id, old.city_id, old.serie, old.dia, old.desde, old.hasta, old.creada_por, old.created_at) then
      raise exception 'camion: el día y las horas de una parada no cambian (se cancela y se publica otra)' using hint = 'camion_paso'; end if;
    mueve := new.lugar is distinct from old.lugar or not st_equals(new.punto::geometry, old.punto::geometry);
    -- T3 · De lugar cambia una vez cada vez, con su cuenta: los pedidos de adentro lo tienen que contestar (camion_mover).
    if mueve then
      if old.estado <> 'publicada' or new.estado <> old.estado or old.hasta <= clock_timestamp() + interval '30 minutes' or new.vez <> old.vez + 1 or new.vez > 3 then raise exception 'camion: ya no se puede cambiar de lugar' using hint = 'camion_paso'; end if;
      new.antes_lugar := old.lugar;
    elsif (new.vez, new.antes_lugar) is distinct from (old.vez, old.antes_lugar) then raise exception 'camion: el cambio de lugar lleva su cuenta' using hint = 'camion_paso'; end if;
    if new.estado is distinct from old.estado then
      if old.estado not in ('publicada', 'aqui') then raise exception 'camion: esa parada ya terminó' using hint = 'camion_paso'; end if;
      if new.estado = 'aqui' then
        if old.estado <> 'publicada' or clock_timestamp() < old.desde - interval '60 minutes' or clock_timestamp() >= old.hasta then raise exception 'camion: todavía no es la hora de esa parada' using hint = 'camion_hora'; end if;
        new.llego_at := clock_timestamp();
      elsif new.estado = 'terminada' then
        if old.estado <> 'aqui' then raise exception 'camion: no ha llegado' using hint = 'camion_paso'; end if;
        -- T12 · Irse antes con pedidos adentro: solo donde está encendido, que es donde a cada uno le pasa lo suyo (camion_le_toca).
        if clock_timestamp() < old.hasta and camion_faltan(old.id) > 0 and not camion_irse(old.id) then raise exception 'camion: faltan pedidos por recoger' using hint = 'camion_faltan'; end if;
        new.se_fue_at := least(clock_timestamp(), old.hasta);
      elsif new.estado = 'no_llego' then -- T9
        if not sis or old.estado <> 'publicada' or clock_timestamp() < old.hasta then raise exception 'camion: la parada no ha terminado' using hint = 'camion_paso'; end if;
      elsif new.estado = 'cancelada' then -- T4
        new.cancelo_equipo := acceso_texto() like 'equipo:%';
        if clock_timestamp() >= old.hasta or char_length(btrim(coalesce(new.motivo, ''))) < 3 then raise exception 'camion: para cancelar hace falta decir qué pasó' using hint = 'camion_motivo'; end if;
      else raise exception 'camion: de % no se pasa a %', old.estado, new.estado using hint = 'camion_paso'; end if;
    end if;
    if new.estado <> 'cancelada' and new.cancelo_equipo then raise exception 'camion: eso lo pone la base' using hint = 'camion_paso'; end if;
    if new.llego_at is distinct from old.llego_at and new.estado is not distinct from old.estado or new.se_fue_at is distinct from old.se_fue_at and new.estado is not distinct from old.estado or new.motivo is distinct from old.motivo and new.estado <> 'cancelada' then
      raise exception 'camion: la hora y el motivo van con su paso' using hint = 'camion_paso'; end if;
    if new.pregunta_at is distinct from old.pregunta_at and (not sis or old.pregunta_at is not null) or new.tarde_at is distinct from old.tarde_at and (old.tarde_at is not null or old.estado <> 'publicada') then raise exception 'camion: eso se dice una sola vez' using hint = 'camion_paso'; end if;
  end if;
  new.lugar := btrim(new.lugar); new.updated_at := clock_timestamp();
  if (tg_op = 'INSERT' or mueve) and not camion_en_ciudad(new.city_id, new.punto) then raise exception 'camion: ese lugar está fuera de su ciudad' using hint = 'camion_lejos'; end if;
  return new;
end $$;
drop trigger if exists camion_paradas_antes on camion_paradas;
create trigger camion_paradas_antes before insert or update or delete on camion_paradas for each row execute function camion_paradas_antes();

-- T3 · Cambia de lugar y, en la misma transacción, cada pedido de adentro queda esperando respuesta: hasta la hora de la parada, y nunca menos de 30 minutos. Lo hace la base, la mueva quien la mueva.
create or replace function camion_paradas_despues() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  update camion_pedidos q set contesta_hasta = greatest(new.desde, clock_timestamp() + interval '30 minutes'), contesto_at = null from operations o where o.id = q.operation_id and q.parada_id = new.id and camion_vivo(o.status);
  return null;
end $$;
drop trigger if exists camion_paradas_despues on camion_paradas;
create trigger camion_paradas_despues after update on camion_paradas for each row when (new.vez > old.vez) execute function camion_paradas_despues();
-- Con los permisos de quien la llama: la política «cambia» solo deja la de su negocio. Devuelve a cuántos hay que preguntarles.
create or replace function camion_mover(p_parada bigint, p_lugar text, p_punto geography) returns integer language plpgsql set search_path = public, pg_temp as $$
begin
  update camion_paradas set lugar = p_lugar, punto = p_punto, vez = vez + 1 where id = p_parada;
  if not found then raise exception 'camion: esa parada no existe' using hint = 'camion_paso'; end if;
  return camion_faltan(p_parada);
end $$;
-- «Sí, recojo ahí». Tarde ya no: ese pedido vuelve entero.
create or replace function camion_acepta(p_op bigint) returns boolean language plpgsql security definer set search_path = public, pg_temp as $$
declare q camion_pedidos; p camion_paradas;
begin
  perform acceso_exigir_persona((select o.user_id from operations o where o.id = p_op), 'camion_acepta');
  perform 1 from operations where id = p_op for update; -- quien acepta y el barrido que devuelve, uno tras otro
  select * into q from camion_pedidos where operation_id = p_op;
  if q.operation_id is null then return false; end if;
  select * into p from camion_paradas where id = q.parada_id for update; -- el mismo orden que camion_mover: la parada y después sus pedidos
  select * into q from camion_pedidos where operation_id = p_op for update;
  if q.vez = p.vez then return true; end if;
  if p.estado not in ('publicada', 'aqui') or q.contesta_hasta is null or q.contesta_hasta <= clock_timestamp() or not exists (select 1 from operations o where o.id = p_op and camion_vivo(o.status)) then return false; end if;
  update camion_pedidos set vez = p.vez, lugar = p.lugar, contesta_hasta = null, contesto_at = clock_timestamp() where operation_id = p_op;
  return true;
end $$;

-- ── El pedido de una parada ──
create or replace function camion_pedidos_antes() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare p camion_paradas; o operations;
begin
  if tg_op = 'DELETE' then raise exception 'camion_pedidos: nada se borra'; end if;
  if tg_op = 'UPDATE' then
    if (new.operation_id, new.parada_id, new.business_id, new.city_id, new.hora, new.created_at) is distinct from (old.operation_id, old.parada_id, old.business_id, old.city_id, old.hora, old.created_at) then raise exception 'camion: un pedido no cambia de parada ni de hora'; end if;
    return new;
  end if;
  select * into p from camion_paradas where id = new.parada_id for update; -- los que piden a la vez, y el que la cancela, uno tras otro
  select * into o from operations where id = new.operation_id;
  -- T1 · Para recoger, pagado en la app, de ese negocio y en una parada que todavía recibe.
  if p.id is null or o.id is null or o.kind <> 'order' or o.business_id <> p.business_id or coalesce(o.mode, 'pickup') <> 'pickup' or o.pay_mode is distinct from 'app' or o.status not in ('pending', 'confirmed') or o.scheduled_at is distinct from new.hora
     or not exists (select 1 from operation_encargos e where e.operation_id = o.id and e.clase = 'parada' and e.fecha = p.dia) then raise exception 'camion: el pedido no tiene su forma' using hint = 'encargo_forma'; end if;
  if p.estado not in ('publicada', 'aqui') or clock_timestamp() >= p.hasta - interval '30 minutes' or not camion_recibe(p.id)
    then raise exception 'camion: esa parada ya no recibe pedidos' using hint = 'camion_cerrada'; end if;
  -- La última hora deja los 30 minutos de gracia antes de irse.
  if new.hora < p.desde or new.hora > p.hasta - interval '30 minutes' or new.hora <= clock_timestamp() or extract(epoch from new.hora - p.desde)::bigint % 900 <> 0 then raise exception 'camion: esa hora no es de la parada' using hint = 'camion_hora'; end if;
  if camion_en_hora(p.id, new.hora) >= p.cupo then raise exception 'camion: esa hora se llenó' using hint = 'camion_lleno'; end if;
  new.business_id := p.business_id; new.city_id := p.city_id; new.lugar := p.lugar; new.vez := p.vez; new.contesta_hasta := null; new.contesto_at := null; new.created_at := now();
  insert into delivery_codes (operation_id, city_id, cliente, recogida) values (new.operation_id, new.city_id, codigo4(), codigo4()) on conflict (operation_id) do nothing; -- se recoge con código, como lo del Fogón
  return new;
end $$;
create or replace function camion_en_hora(p_parada bigint, p_hora timestamptz) returns integer language sql volatile security definer set search_path = public, pg_temp as $$
  select count(*)::int from camion_pedidos q join operations o on o.id = q.operation_id where q.parada_id = p_parada and q.hora = p_hora and (o.status in ('change_proposed', 'confirmed', 'done') or o.status = 'pending' and (o.respond_by is null or o.respond_by > clock_timestamp())) $$;
drop trigger if exists camion_pedidos_antes on camion_pedidos;
create trigger camion_pedidos_antes before insert or update or delete on camion_pedidos for each row execute function camion_pedidos_antes();
-- Un pedido de la clase «parada» nunca queda guardado sin su parada.
create or replace function camion_con_su_parada() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not exists (select 1 from camion_pedidos q where q.operation_id = new.operation_id) then raise exception 'camion: el pedido quedó sin su parada' using hint = 'encargo_forma'; end if;
  return null;
end $$;
drop trigger if exists operation_encargos_camion on operation_encargos;
create constraint trigger operation_encargos_camion after insert on operation_encargos deferrable initially deferred for each row when (new.clase = 'parada') execute function camion_con_su_parada();

-- Lo de hoy se descontó al pedir; si el pedido no sigue, vuelve al inventario (lo de otro día va por su apartado). «Hoy» es el día del local: hasta las 6 AM.
create or replace function camion_inventario_vuelve() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if coalesce(new.cancel_reason, '') = 'no_recogido' then return null; end if; -- ya se cocinó
  if not exists (select 1 from camion_pedidos q join camion_paradas p on p.id = q.parada_id where q.operation_id = new.id and p.dia = (new.sent_at at time zone zona_ciudad(p.city_id) - interval '6 hours')::date) then return null; end if;
  perform 1 from items where id in (select item_id from operation_lines where operation_id = new.id) order by id for no key update;
  update items i set stock_left = least(9999, i.stock_left + l.cant), updated_at = now()
    from (select item_id, sum(qty)::int as cant from operation_lines where operation_id = new.id and item_id is not null group by item_id) l
   where i.id = l.item_id and i.business_id = new.business_id and (i.stock_mode = 'qty' or i.stock_mode = 'day' and i.stock_day = (new.sent_at at time zone zona_ciudad(new.city_id) - interval '6 hours')::date);
  return null;
end $$;
drop trigger if exists operations_camion_vuelve on operations;
create trigger operations_camion_vuelve after update of status on operations for each row
  when (new.kind = 'order' and new.status in ('cancelled', 'declined', 'expired') and old.status is distinct from new.status) execute function camion_inventario_vuelve();

-- A quién se le devuelve todo, y por qué. Lo decide la base; el que devuelve es el camino de siempre (una llave por pedido), que se puede repetir.
create or replace function camion_por_devolver(p_lim integer default 200, p_op bigint default null) returns table (operation_id bigint, numero text, business_id text, parada_id bigint, por text) language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform acceso_exigir_sistema('camion_por_devolver');
  return query select q.operation_id, o.number, q.business_id, q.parada_id, case when p.estado = 'cancelada' then 'cancelada' when p.estado = 'no_llego' then 'no_llego' when p.estado = 'terminada' and p.se_fue_at < p.hasta then 'se_fue' else 'cambio' end
    from camion_pedidos q join operations o on o.id = q.operation_id join camion_paradas p on p.id = q.parada_id
   where camion_vivo(o.status) and (p_op is null or q.operation_id = p_op) and (p.estado in ('cancelada', 'no_llego') or q.vez < p.vez and q.contesta_hasta <= clock_timestamp() or p.estado = 'terminada' and p.se_fue_at < p.hasta and camion_le_toca(q.hora, p.se_fue_at, q.vez >= p.vez)) order by q.operation_id limit least(greatest(p_lim, 1), 500);
end $$;

-- Lo que se repite cada semana sale solo con el permiso al día, hasta una semana antes. Devuelve lo que publicó (null = ya estaba); si no cabe, dice por qué con su hint.
create or replace function camion_repetir(p_serie uuid, p_dia date) returns bigint language plpgsql security definer set search_path = public, pg_temp as $$
declare s camion_series; z text; n bigint;
begin
  perform acceso_exigir_sistema('camion_repetir');
  select * into s from camion_series where id = p_serie for update;
  if s.id is null then return null; end if;
  z := zona_ciudad(s.city_id);
  if not s.activa or extract(dow from p_dia)::int <> s.dow or exists (select 1 from camion_paradas p where p.serie = s.id and p.dia = p_dia) then return null; end if;
  insert into camion_paradas (business_id, city_id, lugar, punto, dia, desde, hasta, cupo, serie) values (s.business_id, s.city_id, s.lugar, s.punto, p_dia, (p_dia + make_interval(mins => s.desde_min)) at time zone z, (p_dia + make_interval(mins => s.hasta_min)) at time zone z, s.cupo, s.id) returning id into n;
  return n;
end $$;
create or replace function camion_series_antes() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if tg_op = 'DELETE' then raise exception 'camion_series: nada se borra (se deja de repetir)'; end if;
  if tg_op = 'UPDATE' and (new.id, new.business_id, new.city_id, new.dow, new.desde_min, new.hasta_min, new.created_at) is distinct from (old.id, old.business_id, old.city_id, old.dow, old.desde_min, old.hasta_min, old.created_at) then raise exception 'camion_series: el día y las horas no cambian (se deja de repetir y se publica otra)' using hint = 'camion_paso'; end if;
  if tg_op = 'INSERT' then select b.city_id into new.city_id from businesses b where b.id = new.business_id; end if;
  new.lugar := btrim(new.lugar); new.updated_at := clock_timestamp();
  if tg_op = 'INSERT' and not camion_en_ciudad(new.city_id, new.punto) then raise exception 'camion: ese lugar está fuera de su ciudad' using hint = 'camion_lejos'; end if;
  return new;
end $$;
drop trigger if exists camion_series_antes on camion_series;
create trigger camion_series_antes before insert or update or delete on camion_series for each row execute function camion_series_antes();

-- ── Con lo que ya había ──
alter table operation_encargos drop constraint if exists operation_encargos_clase_ok;
alter table operation_encargos add constraint operation_encargos_clase_ok check (clase in ('encargo', 'apertura', 'fogon', 'semana', 'parada') and not (mayoreo and clase <> 'encargo')) not valid; -- más ancha: las filas viejas ya la cumplen
do $$
declare f text; viejo text := $v$  perform encargo_candado(new.business_id, new.fecha);$v$;
begin
  select pg_get_functiondef('operation_encargos_antes()'::regprocedure) into f;
  if position('de su parada' in f) = 0 then
    if position(viejo in f) = 0 then raise exception '1433: operation_encargos_antes cambió; revisar'; end if;
    execute replace(f, viejo, $v$  if new.clase = 'parada' then -- 1433 · camión: el pedido de su parada. Lo demás (el cupo, la hora, que reciba) lo mira camion_pedidos_antes.
    if o.kind <> 'order' or o.status not in ('pending', 'confirmed') or o.scheduled_at is null or o.pay_mode is distinct from 'app' or new.modo <> 'pickup' or new.cobro_pct <> 100
       or (o.scheduled_at at time zone zona_ciudad(new.city_id))::date - new.fecha not in (0, 1) /* la parada de noche pasa de las doce */ or o.status = 'pending' and (o.respond_by is null or o.respond_by > new.prep_from) then
      raise exception 'operation_encargos: el pedido de su parada no tiene su forma' using hint = 'encargo_forma';
    end if;
    return new;
  end if;
$v$ || viejo);
  end if;
  -- Lo contado de su inventario, si es para otro día: se aparta como en un pedido para otro día (vuelve solo si se cancela).
  select pg_get_functiondef('apartar_para_otro_dia(bigint,bigint,integer)'::regprocedure) into f;
  if position('''parada''' in f) = 0 then
    if position('and clase = ''apertura''' in f) = 0 then raise exception '1433: apartar_para_otro_dia cambió; revisar'; end if;
    execute replace(f, 'and clase = ''apertura''', 'and clase in (''apertura'', ''parada'')');
  end if;
  -- Se recoge con su código o la identificación, como una venta con fecha.
  select pg_get_functiondef('operations_fogon_recoge()'::regprocedure) into f;
  if position('camion_de' in f) = 0 then
    if position('not semana_de(new.id) and' in f) = 0 or position('(''fogon'', ''semana'')' in f) = 0 then raise exception '1433: operations_fogon_recoge cambió; revisar'; end if;
    execute replace(replace(f, 'not semana_de(new.id) and', 'not semana_de(new.id) and not camion_de(new.id) and'), '(''fogon'', ''semana'')', '(''fogon'', ''semana'', ''parada'')');
  end if;
end $$;

insert into feature_flags (key, enabled, scopable, note) values
  ('comida.camion', false, true, 'C-9 · Camión y ambulante: el negocio publica sus paradas y se le pide para recoger en una. Por ciudad. Apagarlo deja de publicar y de pedir; los pedidos ya hechos siguen su curso.'),
  ('comida.camion_irse', false, true, 'C-9 (T12) · Un camión puede irse antes de su hora con pedidos por recoger: se devuelve todo a quien todavía no le toca o lleva menos de 30 minutos tarde. Por ciudad. Apagado, con pedidos por recoger espera a la hora publicada.')
on conflict (key) do nothing;
insert into config_keys (key, min, max, def, unit, section, label, help, sort) values
  ('camion_zona_mi', 1, 15, 4, '{"es":"millas","en":"miles"}', 'negocios', '{"es":"Paradas de camión · hasta qué distancia de un pueblo de la ciudad","en":"Truck stops · how far from one of the city’s towns"}',
    '{"es":"Una parada solo se publica a esta distancia o menos del centro de la ciudad o de uno de sus pueblos, y en el mismo estado. El impuesto que se cobra es el de la ciudad.","en":"A stop can only be published within this distance of the city center or one of its towns, in the same state. The tax charged is the city’s."}', 66)
on conflict (key) do nothing;

-- ── Los avisos ──
insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, sms_enlace, biz_pref, sms_promo, body_plazo, biz_parte, biz_suyo, title, body)
select v.key, t.grp, null, false, 'nunca', true, t.push_private, t.app, t.sms_enlace, t.biz_pref, t.sms_promo, null, t.biz_parte, t.biz_suyo, v.title::jsonb, v.body::jsonb
  from (values
    ('cam_ok', 'tx', 'enc_cx', '{"es":"Tu pedido está pagado","en":"Your order is paid"}', '{"es":"{negocio}: recoges en {lugar}, el {dia} a las {hora}. Pedido #{num}.{dinero}","en":"{negocio}: pick up at {lugar} on {dia} at {hora}. Order #{num}.{dinero}"}'),
    ('cam_llego', 'tx', 'enc_cx', '{"es":"El camión ya llegó","en":"The truck is here"}', '{"es":"{negocio} está en {lugar}. Recoges el #{num} a las {hora} con tu código.","en":"{negocio} is at {lugar}. Pick up #{num} at {hora} with your code."}'),
    ('cam_tarde', 'tx', 'enc_cx', '{"es":"El camión va tarde","en":"The truck is running late"}', '{"es":"{negocio} todavía no llega a {lugar}. Puedes esperar o cancelar gratis el #{num}. Si no llega antes de las {hasta}, te devolvemos todo.","en":"{negocio} isn’t at {lugar} yet. You can wait or cancel #{num} for free. If it doesn’t arrive by {hasta}, we refund everything."}'),
    ('cam_cambio', 'tx', 'enc_cx', '{"es":"Tu camión cambió de lugar","en":"Your truck changed places"}', '{"es":"{negocio} ahora va a estar en {lugar}. ¿Te sirve para el #{num}? Contesta antes de las {limite}; si no, te devolvemos todo.","en":"{negocio} will now be at {lugar}. Does it work for #{num}? Reply before {limite}; if not, we refund everything."}'),
    ('cam_devuelto', 'tx', 'enc_cx', '{"es":"Te devolvemos tu pedido","en":"We’re refunding your order"}', '{"es":"{negocio}, #{num}: {porque} {dinero}","en":"{negocio}, #{num}: {porque} {dinero}"}'),
    ('cam_se_fue', 'tx', 'enc_cx', '{"es":"El camión ya se fue","en":"The truck has left"}', '{"es":"{negocio}, #{num}: pasó más de media hora de tu hora y no lo recogiste. No se devuelve, porque ya se preparó. Si no fue así, ábrelo y pide ayuda.","en":"{negocio}, #{num}: more than half an hour passed since your time and it wasn’t picked up. It isn’t refunded, because it was already prepared. If that’s not right, open it and ask for help."}'),
    ('cam_aqui', 'tx', 'hoy_guardado', '{"es":"{negocio} ya llegó","en":"{negocio} is here"}', '{"es":"Está en {lugar} hasta las {hasta}.","en":"It’s at {lugar} until {hasta}."}'),
    ('biz_cam_pedido', 'biz', 'biz_ape_fogon', '{"es":"Pedido para tu parada","en":"Order for your stop"}', '{"es":"{cliente}: #{num}, el {dia} a las {hora}.","en":"{cliente}: #{num}, {dia} at {hora}."}'),
    ('biz_cam_pregunta', 'biz', 'biz_enc_req', '{"es":"¿Ya llegaste?","en":"Are you there?"}', '{"es":"Tenías que estar en {lugar} desde las {hora} y hay {cuantos}. Si no contestas antes de las {limite}, les avisamos que vas tarde.","en":"You were due at {lugar} from {hora} and have {cuantos}. If you don’t reply by {limite}, we tell them you’re late."}'),
    ('biz_cam_fin', 'biz', 'biz_enc_cx', '{"es":"Tu parada se cerró sin que llegaras","en":"Your stop closed and you never arrived"}', '{"es":"{lugar}, el {dia}: se devuelve todo a quien pidió.","en":"{lugar}, {dia}: everyone who ordered is refunded."}'),
    ('biz_cam_contesto', 'biz', 'biz_enc_cx', '{"es":"Alguien no contestó el cambio de lugar","en":"Someone didn’t reply about the new place"}', '{"es":"El #{num} se cancela y se devuelve. No lo prepares.","en":"#{num} is canceled and refunded. Don’t prepare it."}'),
    ('biz_cam_permiso', 'biz', 'biz_enc_cx', '{"es":"Tus paradas dejaron de publicarse","en":"Your stops stopped publishing"}', '{"es":"Tu permiso de comida móvil no está al día para el {dia}. Sube el nuevo y se publican solas.","en":"Your mobile food permit isn’t valid for {dia}. Upload the new one and they publish by themselves."}'),
    ('biz_cam_repite', 'biz', 'biz_enc_cx', '{"es":"Una parada no se repitió","en":"A stop didn’t repeat"}', '{"es":"{lugar}, el {dia}: a esa hora ya tienes otra parada, o ese lugar ya no se puede publicar.","en":"{lugar}, {dia}: you already have another stop at that time, or that place can’t be published anymore."}'),
    ('biz_cam_equipo', 'biz', 'biz_enc_cx', '{"es":"To’Latino canceló una de tus paradas","en":"To’Latino canceled one of your stops"}', '{"es":"{lugar}, el {dia}. Motivo: {motivo}. Se devuelve todo a quien pidió.","en":"{lugar}, {dia}. Reason: {motivo}. Everyone who ordered is refunded."}')
  ) v (key, de, base, title, body) join notif_templates t on t.key = v.base
on conflict (key) do nothing;

-- ── Quién ve qué ── Las paradas son públicas. Quién pidió en cuál: esa persona, ese negocio y el equipo.
do $$
declare t text;
begin
  foreach t in array array['camion_paradas', 'camion_series', 'camion_pedidos'] loop
    execute format('alter table %I enable row level security', t); execute format('alter table %I force row level security', t);
    execute format('drop policy if exists lee on %I', t); execute format('drop policy if exists escribe on %I', t); execute format('drop policy if exists pone on %I', t); execute format('drop policy if exists cambia on %I', t);
  end loop;
  create policy lee on camion_paradas for select to tolatino_app using (true);
  create policy pone on camion_paradas for insert to tolatino_app with check ((select acceso_ve_todo()) or coalesce(business_id = (select acceso_negocio()), false));
  create policy cambia on camion_paradas for update to tolatino_app using ((select acceso_ve_todo()) or coalesce(business_id = (select acceso_negocio()), false)) with check ((select acceso_ve_todo()) or coalesce(business_id = (select acceso_negocio()), false));
  create policy escribe on camion_series to tolatino_app using ((select acceso_ve_todo()) or coalesce(business_id = (select acceso_negocio()), false)) with check ((select acceso_ve_todo()) or coalesce(business_id = (select acceso_negocio()), false));
  create policy lee on camion_pedidos for select to tolatino_app using ((select acceso_ve_todo()) or coalesce(business_id = (select acceso_negocio()), false) or exists (select 1 from operations o where o.id = operation_id and o.user_id = (select acceso_usuario())));
  -- Solo nace con el pedido de la persona. Cambia por camion_mover y camion_acepta: nadie lo escribe a mano.
  create policy pone on camion_pedidos for insert to tolatino_app with check (exists (select 1 from operations o where o.id = operation_id and o.user_id = (select acceso_usuario())));
end $$;
revoke execute on function camion_en_ciudad(text, geography), camion_permiso(text, timestamptz), camion_faltan(bigint), camion_irse(bigint), camion_vuelven(bigint), camion_ido(bigint), camion_recibe(bigint), camion_de(bigint), camion_lugar(bigint), camion_hasta(bigint), camion_espera(bigint), camion_cancela(bigint), camion_encendido(text), camion_solo_paradas(text), camion_repetir(uuid, date), camion_en_hora(bigint, timestamptz), camion_mover(bigint, text, geography), camion_acepta(bigint), camion_por_devolver(integer, bigint), camion_paradas_antes(), camion_paradas_despues(), camion_inventario_vuelve(), camion_series_antes(), camion_pedidos_antes(), camion_con_su_parada() from public;
grant execute on function camion_en_ciudad(text, geography), camion_permiso(text, timestamptz), camion_faltan(bigint), camion_irse(bigint), camion_vuelven(bigint), camion_ido(bigint), camion_recibe(bigint), camion_de(bigint), camion_lugar(bigint), camion_hasta(bigint), camion_espera(bigint), camion_cancela(bigint), camion_encendido(text), camion_solo_paradas(text), camion_repetir(uuid, date), camion_en_hora(bigint, timestamptz), camion_mover(bigint, text, geography), camion_acepta(bigint), camion_por_devolver(integer, bigint) to tolatino_app;
select tolatino_privilegios();
commit;
