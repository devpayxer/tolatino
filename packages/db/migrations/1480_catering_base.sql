-- 1480 · 30 dic (C-8a y C-8b, orden MH) · Catering, chef, barra sin alcohol y camión para un evento: la base. Plan: docs/diseno/plan/comida-parte-3.md (C1 a C24). Motor: apps/web/lib/catering.ts.
--   La solicitud es una operación 'private_event' (EP-…), como el evento en el local; aquí al lado vive su clase y sus propias propuestas. Lo que está en catering_eventos nunca lo toca lib/evento-privado.ts.
--   · catering_ajustes y catering_platos: lo que ofrece el negocio, por clase, y para cuántos alcanza cada plato.
--   · catering_eventos: la clase, el modo, la zona, las millas, el plazo acordado y cómo va el resto. Sin nada personal.
--   · catering_datos (alergias y nota) y catering_lugar (la dirección exacta): lo personal. El equipo de To'Latino no las lee; el negocio ve la dirección solo con el depósito pagado y hasta que termina.
--   · catering_propuestas, catering_aceptaciones y catering_cambios: solo se agrega. El monto lo calcula la base; vale la última versión vigente.
-- compatible: tablas, funciones, claves e interruptores nuevos, todos apagados. Repetible. Nada se borra.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

insert into feature_flags (key, enabled, scopable, note) values
  ('comida.catering', false, true, 'C-8a · Catering con propuesta, depósito y resto en la app. Por ciudad. Apagarlo deja de recibir solicitudes; lo confirmado sigue su curso.'),
  ('comida.camion_evento', false, true, 'C-8a · Contratar un camión de comida para un evento. Por ciudad. Apagarlo deja de recibir solicitudes; lo confirmado sigue su curso.'),
  ('comida.chef', false, true, 'C-8b · Chef para un evento o cada semana. Por ciudad. Apagarlo deja de recibir solicitudes; lo confirmado sigue su curso.'),
  ('comida.barra', false, true, 'C-8b · Barra de jugos, café y bebidas sin alcohol para un evento. Por ciudad. Apagarlo deja de recibir solicitudes; lo confirmado sigue su curso.')
on conflict (key) do nothing;
insert into config_keys (key, min, max, def, unit, section, label, help, editable, bloqueo, edit_in, sort) values
  ('catering_responder_h', 2, 72, 24, '{"es":"horas","en":"hours"}', 'negocios', '{"es":"Catering y chef: plazo para mandar la propuesta","en":"Catering and chef: time to send the proposal"}',
    '{"es":"Si el negocio no contesta en este plazo, la solicitud se cierra sola y se le avisa a la persona.","en":"If the business does not reply in this time, the request closes on its own and the customer is told."}', true, null, null, 2430),
  ('catering_propuesta_dias', 1, 14, 5, '{"es":"días","en":"days"}', 'negocios', '{"es":"Catering y chef: cuánto vale una propuesta","en":"Catering and chef: how long a proposal is good"}',
    '{"es":"Los días que la persona tiene para aceptarla. Nunca pasa de la fecha del evento.","en":"The days a customer has to accept it. It never goes past the event date."}', true, null, null, 2431),
  ('catering_resto_aviso_h', 12, 24, 24, '{"es":"horas","en":"hours"}', 'negocios', '{"es":"Catering y chef: aviso antes de cobrar el resto","en":"Catering and chef: notice before charging the balance"}',
    '{"es":"Con cuántas horas se le avisa a la persona que se va a cobrar lo que falta.","en":"How many hours ahead the customer is told the balance will be charged."}', true, null, null, 2432),
  ('catering_resto_otra_h', 6, 72, 24, '{"es":"horas","en":"hours"}', 'negocios', '{"es":"Catering y chef: tiempo para pagar con otra tarjeta","en":"Catering and chef: time to pay with another card"}',
    '{"es":"Si la tarjeta no pasa al cobrar el resto, las horas para pagarlo con otra. Después el evento se cancela y el depósito se queda con el negocio.","en":"If the card fails when charging the balance, the hours to pay it with another one. After that the event is cancelled and the business keeps the deposit."}', true, null, null, 2433),
  ('catering_abiertas_max', 1, 20, 3, '{"es":"solicitudes","en":"requests"}', 'negocios', '{"es":"Catering y chef: solicitudes abiertas por persona","en":"Catering and chef: open requests per person"}',
    '{"es":"Cuántas solicitudes sin aceptar puede tener una persona a la vez, entre todos los negocios.","en":"How many requests not yet accepted a person can have at once, across all businesses."}', true, null, null, 2434),
  ('catering_propuestas_max', 2, 30, 10, '{"es":"propuestas","en":"proposals"}', 'negocios', '{"es":"Catering y chef: propuestas por solicitud","en":"Catering and chef: proposals per request"}',
    '{"es":"Cuántas versiones, contando los cambios, puede mandar un negocio para una misma solicitud.","en":"How many versions, including changes, a business can send for one request."}', true, null, null, 2435),
  ('catering_cambios_max', 1, 10, 5, '{"es":"cambios","en":"changes"}', 'negocios', '{"es":"Catering y chef: cambios que se piden por solicitud","en":"Catering and chef: changes asked per request"}',
    '{"es":"Cuántas veces puede la persona pedir un cambio en una misma solicitud.","en":"How many times the customer can ask for a change on one request."}', true, null, null, 2436),
  ('catering_propina_dias', 1, 30, 7, '{"es":"días","en":"days"}', 'negocios', '{"es":"Catering y chef: hasta cuándo se deja propina","en":"Catering and chef: how long tips are open"}',
    '{"es":"Días después del evento. La propina va entera al negocio y no paga comisión.","en":"Days after the event. The tip goes entirely to the business, with no commission."}', true, null, null, 2437),
  ('catering_dias_adelante', 30, 365, 180, '{"es":"días","en":"days"}', 'negocios', '{"es":"Catering y chef: hasta cuándo se pide","en":"Catering and chef: how far ahead it can be requested"}',
    '{"es":"Cuántos días adelante se puede pedir un evento.","en":"How many days ahead an event can be requested."}', true, null, null, 2438),
  ('retener_catering_dias', 7, 90, 30, '{"es":"días","en":"days"}', 'retencion', '{"es":"Dirección y alergias de un catering o un chef","en":"Address and allergies of a catering or chef event"}',
    '{"es":"Días después de terminar o cerrarse: la dirección, las alergias y la nota se borran. Queda la solicitud y sus pagos.","en":"Days after it ends or closes: the address, allergies and note are deleted. The request and its payments stay."}', true, null, null, 915)
on conflict (key) do nothing;

-- ── Las palabras con alcohol (C18): una línea de propuesta no las lleva, salvo que diga que es sin alcohol ──
create or replace function catering_dice_alcohol(t text) returns boolean language sql immutable as $$
  select coalesce(lower(t) ~ '\m(cervezas?|micheladas?|vodka|tequila|mezcal|whisk(e)?y|ginebra|ron|vinos?|champ(a|á)n|champa(ñ|gn)(a|e)|licor(es)?|bartenders?|cocteles|c(o|ó)ctel(es)?|coquitos?|sangr(i|í)as?|beers?|wines?|rum|liquor|spirits|cocktails?|alcohol)\M'
     and lower(t) !~ '(sin alcohol|libre de alcohol|virgen|alcohol[- ]free|non[- ]?alcoholic|no alcohol)', false) $$;

-- ── Lo que ofrece el negocio ──
create table if not exists catering_ajustes (
  business_id   text not null references businesses(id),
  clase         text not null check (clase in ('catering', 'chef', 'barra', 'camion')),
  city_id       text not null references cities(id),
  activo        boolean not null default false,
  min_personas  integer not null default 10 check (min_personas between 1 and 500),
  max_personas  integer not null default 100 check (max_personas between 1 and 1000),
  lead_days     integer not null default 3 check (lead_days between 1 and 60),
  deposito_pct  integer not null default 25 check (deposito_pct between 10 and 50),
  plazo_dias    integer not null default 3 check (plazo_dias between 1 and 14),
  millas        integer not null default 15 check (millas between 1 and 100),
  cada_semana   boolean not null default false check (not cada_semana or clase = 'chef'), -- C24 · el chef también va cada semana
  modos         text[] not null default array['bandeja']::text[] check (modos <@ array['bandeja', 'buffet', 'servicio']::text[]),
  updated_by    uuid references users(id),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  primary key (business_id, clase),
  constraint catering_ajustes_personas check (min_personas <= max_personas),
  constraint catering_ajustes_modos check (clase <> 'catering' or cardinality(modos) > 0)
);
create index if not exists catering_ajustes_ciudad_idx on catering_ajustes (city_id, clase) where activo;
create table if not exists catering_platos (
  business_id  text not null references businesses(id),
  clase        text not null check (clase in ('catering', 'chef', 'barra', 'camion')),
  item_id      bigint not null references items(id),
  city_id      text not null references cities(id),
  alcanza      integer check (alcanza between 1 and 500), -- para cuántas personas alcanza una unidad; null: por persona o por hora
  ofrece       boolean not null default true,
  sort         integer not null default 0,
  updated_at   timestamptz not null default now(),
  primary key (business_id, clase, item_id)
);
create index if not exists catering_platos_item_idx on catering_platos (item_id);

create or replace function catering_oferta_antes() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if tg_op = 'DELETE' then raise exception 'catering: nada se borra'; end if;
  if tg_op = 'UPDATE' and new.business_id is distinct from old.business_id then raise exception 'catering: no cambia de negocio'; end if;
  select city_id into new.city_id from businesses where id = new.business_id;
  if tg_table_name = 'catering_platos' and not exists (select 1 from items i where i.id = (to_jsonb(new)->>'item_id')::bigint and i.business_id = new.business_id
       and (not (to_jsonb(new)->>'ofrece')::boolean or not coalesce(i.age_min > 0 or i.alcohol_class is not null or i.restricted = 'alcohol', false))) then
    raise exception 'catering: ese plato no se puede ofrecer' using hint = 'catering_plato';
  end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists catering_ajustes_antes on catering_ajustes;
create trigger catering_ajustes_antes before insert or update or delete on catering_ajustes for each row execute function catering_oferta_antes();
drop trigger if exists catering_platos_antes on catering_platos;
create trigger catering_platos_antes before insert or update or delete on catering_platos for each row execute function catering_oferta_antes();

-- El interruptor, el tipo de negocio y su permiso (C17). Sin eso no se ofrece ni se contrata.
create or replace function catering_flag(p_clase text) returns text language sql immutable as $$
  select case p_clase when 'catering' then 'comida.catering' when 'chef' then 'comida.chef' when 'barra' then 'comida.barra' when 'camion' then 'comida.camion_evento' end $$;
create or replace function catering_permiso(p_business text, p_clase text) returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from businesses b cross join lateral unnest(case p_clase when 'catering' then array['NEG-FOOD-05'] when 'chef' then array['NEG-FOOD-04'] when 'barra' then array['NEG-FOOD-52'] when 'camion' then array['NEG-FOOD-06', 'NEG-FOOD-07'] else '{}'::text[] end) s
    where b.id = p_business and b.category_id = 'NEG-FOOD' and s = any(b.subcategory_ids) and articulo_permitido(b.id, null, s, now(), null)
      -- El permiso se exige siempre, también donde el catálogo (y con él el control de cada especialidad) todavía no está encendido.
      and case p_clase when 'camion' then camion_permiso(b.id, now()) else permiso_vigente(b.id, 'alimentos', now(), null) end) $$;

-- ── La solicitud ──
create table if not exists catering_eventos (
  operation_id   bigint primary key references operations(id),
  business_id    text not null references businesses(id),
  city_id        text not null references cities(id),
  clase          text not null check (clase in ('catering', 'chef', 'barra', 'camion')),
  modo           text check (modo in ('bandeja', 'buffet', 'servicio')),
  zona           text not null check (char_length(zona) between 2 and 80),          -- «Hazleton, 18201»: lo que el negocio ve antes de cobrar (C16)
  estado_lugar   text not null check (estado_lugar ~ '^[A-Z]{2}$'),
  millas         numeric(6,1) check (millas >= 0),
  presupuesto_cents integer check (presupuesto_cents between 100 and 10000000),
  cada_semana    boolean not null default false check (not cada_semana or clase = 'chef'), -- C24 · una visita de un chef de cada semana: sin depósito
  semana_id      bigint,                                                             -- su plan (chef_semanas, 1485)
  visita_dia     date,                                                               -- qué visita del plan es
  plazo_dias     integer check (plazo_dias between 1 and 14),                       -- el acordado al aceptar
  plazo_at       timestamptz,                                                        -- hasta cuándo se cancela gratis y se cambia, y cuándo se cobra el resto
  resto          text not null default 'sin' check (resto in ('sin', 'por_cobrar', 'fallo', 'pagado', 'cerrado')),
  resto_avisado_at timestamptz,
  resto_hasta    timestamptz,                                                        -- tras un «no» del banco: hasta cuándo se paga con otra
  pm             text check (pm ~ '^pm_[A-Za-z0-9_]{3,200}$'),                       -- la tarjeta que la persona autorizó para el resto
  autorizo_at    timestamptz,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  constraint catering_eventos_modo check ((clase = 'catering') = (modo is not null)),
  constraint catering_eventos_plazo check ((resto = 'sin') or plazo_dias is not null and plazo_at is not null),
  constraint catering_eventos_fallo check ((resto = 'fallo') <= (resto_hasta is not null)),
  constraint catering_eventos_autorizo check ((resto = 'por_cobrar') <= (pm is not null and autorizo_at is not null))
);
create index if not exists catering_eventos_negocio_idx on catering_eventos (business_id, clase);
create index if not exists catering_eventos_ciudad_idx on catering_eventos (city_id, clase);
create index if not exists catering_eventos_cobrar_idx on catering_eventos (plazo_at) where resto = 'por_cobrar';
create index if not exists catering_eventos_fallo_idx on catering_eventos (resto_hasta) where resto = 'fallo';
create table if not exists catering_datos (
  operation_id  bigint primary key references operations(id),
  alergenos     text[] check (alergenos <@ array['leche', 'huevo', 'pescado', 'mariscos', 'nueces', 'mani', 'trigo', 'soya', 'sesamo'] and cardinality(alergenos) between 1 and 9),
  alergia_nota  text check (char_length(alergia_nota) between 1 and 200),
  nota          text check (char_length(nota) between 1 and 500),
  vaciado_at    timestamptz
);
create table if not exists catering_lugar (
  operation_id  bigint primary key references operations(id),
  calle         text check (char_length(calle) between 3 and 160),
  apto          text check (char_length(apto) between 1 and 40),
  ciudad        text check (char_length(ciudad) between 2 and 80),
  zip           text check (zip ~ '^\d{5}$'),
  instrucciones text check (char_length(instrucciones) between 1 and 300),
  geo           geography(point, 4326),
  vaciado_at    timestamptz
);

-- ── Las propuestas ──
create table if not exists catering_propuestas (
  id             bigint generated always as identity primary key,
  operation_id   bigint not null references operations(id),
  business_id    text not null references businesses(id),
  city_id        text not null references cities(id),
  version        integer not null check (version between 1 and 30),
  kind           text not null check (kind in ('quote', 'alt', 'change')),
  starts_at      timestamptz not null,
  duration_min   integer not null check (duration_min between 30 and 900),
  party_size     integer not null check (party_size between 1 and 1000),
  lines          jsonb not null check (jsonb_typeof(lines) = 'array' and jsonb_array_length(lines) between 1 and 30),
  incluye        jsonb not null check (char_length(coalesce(incluye->>'es', '')) between 4 and 400 and char_length(coalesce(incluye->>'en', '')) <= 400),
  nota           text check (char_length(nota) between 1 and 300),
  subtotal_cents integer not null check (subtotal_cents >= 0),
  tax_pct        numeric(6,3) not null check (tax_pct between 0 and 20),
  tax_cents      integer not null check (tax_cents >= 0),
  total_cents    integer not null check (total_cents between 100 and 10000000),
  deposit_pct    integer not null check (deposit_pct between 0 and 100),
  deposit_cents  integer not null check ((deposit_cents >= 100 or deposit_cents = 0) and deposit_cents <= total_cents), -- 0: solo una visita de cada semana
  plazo_dias     integer not null check (plazo_dias between 1 and 14),
  plazo_at       timestamptz not null,
  valid_until    timestamptz not null,
  created_by     uuid references users(id),
  created_at     timestamptz not null default now(),
  unique (operation_id, version),
  constraint catering_propuestas_total check (total_cents = subtotal_cents + tax_cents)
);
create table if not exists catering_aceptaciones (
  id            bigint generated always as identity primary key,
  propuesta_id  bigint not null unique references catering_propuestas(id),
  operation_id  bigint not null references operations(id),
  city_id       text not null references cities(id),
  kind          text not null check (kind in ('quote', 'alt', 'change')),
  user_id       uuid not null references users(id),
  payment_id    bigint references payments(id),
  created_at    timestamptz not null default now(),
  constraint catering_aceptaciones_pago check (kind <> 'change' or payment_id is null)
);
create unique index if not exists catering_aceptaciones_una on catering_aceptaciones (operation_id) where kind <> 'change';
create index if not exists catering_aceptaciones_persona_idx on catering_aceptaciones (user_id, id);
create index if not exists catering_aceptaciones_op_idx on catering_aceptaciones (operation_id, id desc);
create table if not exists catering_cambios (
  id            bigint generated always as identity primary key,
  operation_id  bigint not null references operations(id),
  city_id       text not null references cities(id),
  party_size    integer check (party_size between 1 and 1000),
  starts_at     timestamptz,
  user_id       uuid not null references users(id),
  created_at    timestamptz not null default now()
);
create index if not exists catering_cambios_persona_idx on catering_cambios (user_id, id);
create index if not exists catering_cambios_op_idx on catering_cambios (operation_id, id desc);

-- ── Los cálculos ──
create or replace function catering_de(p_op bigint) returns boolean language sql stable security definer set search_path = public, pg_temp as $$ select exists (select 1 from catering_eventos e where e.operation_id = p_op) $$;
-- C22 · La tasa de comida preparada donde es el evento: la de esa ciudad si es una de las nuestras, o la de su estado. Solo en el estado del negocio. null: no se sabe y no se propone.
create or replace function catering_tasa(p_business text, p_estado text, p_ciudad text) returns numeric language sql stable as $$
  select case when p_estado = coalesce(b.state, c.state) then coalesce(
      (select r.rate_pct from tax_class_rules r join cities x on x.id = r.city_id where x.state = p_estado and lower(x.name) = lower(btrim(p_ciudad)) and r.tax_class = 'comida_preparada' and r.effective_from <= now() order by r.effective_from desc, r.id desc limit 1),
      (select r.rate_pct from tax_class_rules r where r.state = p_estado and r.city_id is null and r.tax_class = 'comida_preparada' and r.effective_from <= now() order by r.effective_from desc, r.id desc limit 1)) end
    from businesses b join cities c on c.id = b.city_id where b.id = p_business $$;
-- C5 · Tantos días antes, a la misma hora de la pared: el cambio de hora no lo mueve.
create or replace function catering_plazo(p_inicio timestamptz, p_dias integer, p_city text) returns timestamptz language sql stable as $$
  select ((p_inicio at time zone zona_ciudad(p_city)) - make_interval(days => p_dias)) at time zone zona_ciudad(p_city) $$;
-- C8 · Lo que se paga al aceptar: el depósito, o todo si el plazo ya pasó o faltan menos de 24 horas para el plazo o para el evento.
create or replace function catering_paga_hoy(p_total integer, p_deposito integer, p_plazo timestamptz, p_inicio timestamptz) returns integer language sql stable as $$
  select case when p_plazo <= now() + interval '24 hours' or p_inicio <= now() + interval '24 hours' then p_total else p_deposito end $$;
-- C23 · ¿Tiene ese camión una parada publicada a esa hora?
create or replace function catering_choca(p_business text, p_inicio timestamptz, p_min integer) returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from camion_paradas p where p.business_id = p_business and p.estado in ('publicada', 'aqui') and p.desde < p_inicio + make_interval(mins => p_min) and p.hasta > p_inicio) $$;
-- Lo que ya entró de una solicitud: el depósito cuenta desde que se retiene (el barrido lo cobra); el resto, solo cobrado. Lo devuelto no cuenta.
create or replace function catering_pagado(p_op bigint) returns integer language sql volatile security definer set search_path = public, pg_temp as $$
  select coalesce(sum(p.amount_cents - p.refunded_cents), 0)::int from payments p where p.operation_id = p_op
     and (p.kind = 'deposit' and p.status in ('held', 'captured', 'partially_refunded') or p.kind = 'balance' and p.status in ('captured', 'partially_refunded')) $$;

-- ── Las reglas de la solicitud ──
create or replace function catering_eventos_antes() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare o operations;
begin
  if tg_op = 'DELETE' then raise exception 'catering: nada se borra'; end if;
  select * into o from operations where id = new.operation_id for update;
  if tg_op = 'INSERT' then
    if o.id is null or o.kind <> 'private_event' or o.status <> 'pending' or o.user_id is null then raise exception 'catering: nace con su solicitud' using hint = 'catering_paso'; end if;
    if new.resto <> 'sin' or new.plazo_at is not null or new.pm is not null then raise exception 'catering: nace sin nada acordado' using hint = 'catering_paso'; end if;
    if not flag_en_ciudad(catering_flag(new.clase), o.city_id) or not catering_permiso(o.business_id, new.clase)
       or not exists (select 1 from catering_ajustes a where a.business_id = o.business_id and a.clase = new.clase and a.activo) then
      raise exception 'catering: ese negocio no lo ofrece ahora' using hint = 'catering_no_ofrece';
    end if;
    -- C14 · Cuántas abiertas tiene esa persona, con su candado.
    perform pg_advisory_xact_lock(hashtextextended('catering:' || o.user_id, 0));
    if new.semana_id is null and (select count(*) from catering_eventos e join operations x on x.id = e.operation_id where x.user_id = o.user_id and x.status in ('pending', 'change_proposed')) >= cfg_int('catering_abiertas_max') then
      raise exception 'catering: demasiadas solicitudes abiertas' using hint = 'catering_abiertas', detail = cfg_int('catering_abiertas_max')::text;
    end if;
    new.business_id := o.business_id; new.city_id := o.city_id; new.created_at := now();
  else
    if (new.operation_id, new.business_id, new.city_id, new.clase, new.cada_semana, new.created_at) is distinct from (old.operation_id, old.business_id, old.city_id, old.clase, old.cada_semana, old.created_at) or old.semana_id is not null and (new.semana_id, new.visita_dia) is distinct from (old.semana_id, old.visita_dia) then raise exception 'catering: la solicitud no cambia de negocio ni de clase'; end if;
    if new.resto is distinct from old.resto and not (
         old.resto = 'sin' and new.resto in ('por_cobrar', 'pagado')
      or old.resto = 'por_cobrar' and new.resto in ('pagado', 'fallo', 'cerrado')
      or old.resto = 'fallo' and new.resto in ('pagado', 'cerrado')
      or old.resto = 'pagado' and new.resto = 'cerrado') then
      raise exception 'catering: el resto no pasa de % a %', old.resto, new.resto using hint = 'catering_paso';
    end if;
    -- «Pagado» lo dicen los cobros, no quien escribe.
    if new.resto = 'pagado' and old.resto <> 'pagado' and catering_pagado(new.operation_id) < o.total_cents then raise exception 'catering: el resto no está pagado' using hint = 'catering_paso'; end if;
    if new.resto = 'cerrado' and old.resto <> 'cerrado' and o.status not in ('cancelled', 'declined', 'expired') then raise exception 'catering: el resto se cierra al cancelar' using hint = 'catering_paso'; end if;
    -- El plazo solo lo ponen las propuestas aceptadas.
    if (new.plazo_dias, new.plazo_at) is distinct from (old.plazo_dias, old.plazo_at) and not exists (
         select 1 from catering_aceptaciones a join catering_propuestas q on q.id = a.propuesta_id where a.operation_id = new.operation_id and q.version = (select max(version) from catering_propuestas where operation_id = new.operation_id)
            and q.plazo_dias = new.plazo_dias and q.plazo_at = new.plazo_at) then
      raise exception 'catering: el plazo es el de la propuesta aceptada' using hint = 'catering_paso';
    end if;
  end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists catering_eventos_antes on catering_eventos;
create trigger catering_eventos_antes before insert or update or delete on catering_eventos for each row execute function catering_eventos_antes();

create or replace function catering_propuestas_antes() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare o operations; e catering_eventos; a catering_ajustes; ac catering_propuestas; l jsonb; q int; u int; al int; it bigint; sub bigint := 0; ls jsonb := '[]'::jsonb; t numeric; ciu text;
begin
  if tg_op <> 'INSERT' then raise exception 'catering: una propuesta no cambia ni se borra; se manda otra'; end if;
  select * into o from operations where id = new.operation_id for update;
  select * into e from catering_eventos where operation_id = new.operation_id;
  if e.operation_id is null then raise exception 'catering: esa solicitud no existe' using hint = 'catering_paso'; end if;
  new.business_id := o.business_id; new.city_id := o.city_id; new.created_at := now();
  if new.kind = 'change' then
    -- C11 y C12 · Un cambio: antes del plazo, con el resto todavía por cobrar y sin nada del resto en camino.
    if not (o.status = 'confirmed' and coalesce(o.status_detail, '') in ('change_req', 'change_quote')) then raise exception 'catering: un cambio responde a un cambio pedido' using hint = 'catering_paso'; end if;
    if e.resto <> 'por_cobrar' or e.plazo_at <= now() or exists (select 1 from payments p where p.operation_id = o.id and p.kind = 'balance' and p.status in ('held', 'captured', 'partially_refunded')) then
      raise exception 'catering: ya pasó el plazo de cambios' using hint = 'catering_plazo';
    end if;
  elsif o.status not in ('pending', 'change_proposed') or o.status = 'pending' and o.respond_by <= now() then raise exception 'catering: ya no espera una propuesta' using hint = 'catering_paso'; end if;
  -- Con el interruptor de la ciudad apagado no se propone ni se acepta nada nuevo. Lo ya confirmado sigue, con sus cambios.
  if new.kind <> 'change' and not flag_en_ciudad(catering_flag(e.clase), o.city_id) then raise exception 'catering: apagado en esa ciudad' using hint = 'catering_no_ofrece'; end if;
  if new.starts_at <= now() then raise exception 'catering: la fecha ya pasó' using hint = 'catering_fecha'; end if;
  new.version := coalesce((select max(version) from catering_propuestas where operation_id = o.id), 0) + 1;
  if new.version > cfg_int('catering_propuestas_max') then raise exception 'catering: demasiadas propuestas' using hint = 'catering_propuestas'; end if;
  -- C3 · Cada línea: cantidad por precio. El total lo calcula la base.
  for l in select x from jsonb_array_elements(new.lines) x loop
    q := case when (l->>'q') ~ '^\d{1,4}$' then (l->>'q')::int else 0 end;
    u := case when (l->>'unit') ~ '^\d{1,7}$' then (l->>'unit')::int else -1 end;
    al := case when (l->>'alcanza') ~ '^\d{1,3}$' then (l->>'alcanza')::int end;
    it := case when (l->>'item') ~ '^\d{1,18}$' then (l->>'item')::bigint end;
    if q not between 1 and 1000 or u not between 0 and 1000000 or al not between 1 and 500 then raise exception 'catering: línea con cantidad o precio fuera de rango' using hint = 'catering_linea'; end if;
    if char_length(btrim(coalesce(l->'l'->>'es', ''))) not between 2 and 80 or char_length(coalesce(l->'l'->>'en', '')) > 80 then raise exception 'catering: cada línea lleva su nombre' using hint = 'catering_linea'; end if;
    if catering_dice_alcohol(l->'l'->>'es') or catering_dice_alcohol(l->'l'->>'en')
       or it is not null and not exists (select 1 from items i where i.id = it and i.business_id = o.business_id and not coalesce(i.age_min > 0 or i.alcohol_class is not null or i.restricted = 'alcohol', false)) then
      raise exception 'catering: nada con alcohol, y solo platos de ese negocio' using hint = 'catering_alcohol';
    end if;
    sub := sub + q::bigint * u;
    ls := ls || jsonb_strip_nulls(jsonb_build_object('l', jsonb_build_object('es', l->'l'->>'es', 'en', coalesce(nullif(l->'l'->>'en', ''), l->'l'->>'es')), 'q', q, 'unit', u, 'cents', q::bigint * u, 'alcanza', al, 'item', it,
      'por', case when l->>'por' in ('persona', 'bandeja', 'hora', 'fijo') then l->>'por' else 'fijo' end));
  end loop;
  if catering_dice_alcohol(new.incluye->>'es') or catering_dice_alcohol(new.incluye->>'en') or catering_dice_alcohol(new.nota) then raise exception 'catering: nada con alcohol' using hint = 'catering_alcohol'; end if;
  if sub not between 1 and 9000000 then raise exception 'catering: el total no es válido' using hint = 'catering_linea'; end if;
  select ciudad into ciu from catering_lugar where operation_id = o.id;
  t := catering_tasa(o.business_id, e.estado_lugar, ciu);
  if t is null then raise exception 'catering: falta el impuesto de ese lugar' using hint = 'catering_tasa'; end if;
  new.lines := ls; new.subtotal_cents := sub; new.tax_pct := t; new.tax_cents := round(sub * t / 100.0); new.total_cents := new.subtotal_cents + new.tax_cents;
  if new.kind = 'change' then
    -- El depósito y el plazo son los acordados; no se cobra otra vez.
    select q2.* into ac from catering_aceptaciones x join catering_propuestas q2 on q2.id = x.propuesta_id where x.operation_id = o.id order by x.id desc limit 1;
    if new.total_cents < ac.deposit_cents or new.total_cents - ac.deposit_cents between 1 and 49 then raise exception 'catering: el total no baja del depósito pagado' using hint = 'catering_deposito'; end if;
    new.deposit_pct := ac.deposit_pct; new.deposit_cents := ac.deposit_cents; new.plazo_dias := ac.plazo_dias;
  else
    select * into a from catering_ajustes where business_id = o.business_id and clase = e.clase;
    new.deposit_pct := a.deposito_pct; new.plazo_dias := a.plazo_dias;
    -- C24 · Una visita de cada semana va con lo que se acordó en el plan, aunque el negocio cambie hoy sus ajustes.
    if e.semana_id is not null then select q2.deposit_pct, q2.plazo_dias into strict new.deposit_pct, new.plazo_dias from chef_semanas w join catering_propuestas q2 on q2.id = w.propuesta_id where w.id = e.semana_id; end if;
    -- C24 · Cada semana no lleva depósito: la visita se cobra entera en su plazo. El porcentaje queda como lo que se pierde si se cancela tarde.
    new.deposit_cents := case when e.cada_semana then 0 else least(new.total_cents, greatest(100, round(new.total_cents * a.deposito_pct / 100.0)::int)) end;
    -- Un resto de menos de 50 centavos no lo cobra ninguna tarjeta: entra en el depósito.
    if not e.cada_semana and new.total_cents - new.deposit_cents between 1 and 49 then new.deposit_cents := new.total_cents; end if;
  end if;
  new.plazo_at := catering_plazo(new.starts_at, new.plazo_dias, o.city_id);
  if e.clase = 'camion' and catering_choca(o.business_id, new.starts_at, new.duration_min) then raise exception 'catering: a esa hora hay una parada publicada' using hint = 'catering_parada'; end if;
  if new.kind = 'change' and new.plazo_at <= now() then raise exception 'catering: esa fecha ya no deja plazo' using hint = 'catering_plazo'; end if;
  new.valid_until := least(now() + make_interval(days => cfg_int('catering_propuesta_dias')), new.starts_at, case when new.kind = 'change' then least(e.plazo_at, new.plazo_at) end);
  return new;
end $$;
drop trigger if exists catering_propuestas_antes on catering_propuestas;
create trigger catering_propuestas_antes before insert or update or delete on catering_propuestas for each row execute function catering_propuestas_antes();

create or replace function catering_aceptaciones_antes() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare q catering_propuestas; o operations; e catering_eventos; p payments;
begin
  if tg_op = 'UPDATE' and new.user_id is distinct from old.user_id and fusion_en_curso(old.user_id, new.user_id) and (to_jsonb(new) - 'user_id') = (to_jsonb(old) - 'user_id') then return new; end if;
  if tg_op <> 'INSERT' then raise exception 'catering: una aceptación no cambia ni se borra'; end if;
  select * into o from operations where id = new.operation_id for update;
  select * into q from catering_propuestas where id = new.propuesta_id;
  select * into e from catering_eventos where operation_id = new.operation_id;
  if q.id is null or q.operation_id <> new.operation_id or e.operation_id is null then raise exception 'catering: esa propuesta no es de esta solicitud' using hint = 'catering_paso'; end if;
  if o.user_id is distinct from new.user_id then raise exception 'catering: solo acepta quien pidió' using hint = 'catering_paso'; end if;
  if q.version <> (select max(version) from catering_propuestas where operation_id = o.id) then raise exception 'catering: hay una propuesta más nueva' using hint = 'catering_nueva'; end if;
  if q.valid_until <= now() then raise exception 'catering: esa propuesta venció' using hint = 'catering_vencida'; end if;
  new.kind := q.kind; new.city_id := o.city_id; new.created_at := now();
  if q.kind <> 'change' and not flag_en_ciudad(catering_flag(e.clase), o.city_id) then raise exception 'catering: apagado en esa ciudad' using hint = 'catering_no_ofrece'; end if;
  if e.clase = 'camion' and catering_choca(o.business_id, q.starts_at, q.duration_min) then raise exception 'catering: a esa hora hay una parada publicada' using hint = 'catering_parada'; end if;
  if q.kind = 'change' then
    if o.status <> 'confirmed' or coalesce(o.status_detail, '') <> 'change_quote' or e.resto <> 'por_cobrar' or e.plazo_at <= now()
       or exists (select 1 from payments x where x.operation_id = o.id and x.kind = 'balance' and x.status in ('held', 'captured', 'partially_refunded')) then raise exception 'catering: este cambio ya no está abierto' using hint = 'catering_plazo'; end if;
    new.payment_id := null;
  else
    if o.status <> 'change_proposed' then raise exception 'catering: esta solicitud ya cambió' using hint = 'catering_paso'; end if;
    if catering_paga_hoy(q.total_cents, q.deposit_cents, q.plazo_at, q.starts_at) = 0 then
      -- C24 · Hoy no se cobra nada: la visita se cobra en su plazo.
      if not e.cada_semana or new.payment_id is not null then raise exception 'catering: el cobro no es el de esa propuesta' using hint = 'catering_monto'; end if;
      return new;
    end if;
    select * into p from payments where id = new.payment_id;
    if p.id is null or p.operation_id <> o.id or p.user_id <> new.user_id or p.kind <> 'deposit' or p.status not in ('held', 'captured')
       or p.amount_cents <> catering_paga_hoy(q.total_cents, q.deposit_cents, q.plazo_at, q.starts_at) then raise exception 'catering: el cobro no es el de esa propuesta' using hint = 'catering_monto'; end if;
  end if;
  return new;
end $$;
drop trigger if exists catering_aceptaciones_antes on catering_aceptaciones;
create trigger catering_aceptaciones_antes before insert or update or delete on catering_aceptaciones for each row execute function catering_aceptaciones_antes();

create or replace function catering_cambios_antes() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare o operations; e catering_eventos;
begin
  if tg_op = 'UPDATE' and new.user_id is distinct from old.user_id and fusion_en_curso(old.user_id, new.user_id) and (to_jsonb(new) - 'user_id') = (to_jsonb(old) - 'user_id') then return new; end if;
  if tg_op <> 'INSERT' then raise exception 'catering: un cambio pedido no cambia ni se borra'; end if;
  select * into o from operations where id = new.operation_id for update;
  select * into e from catering_eventos where operation_id = new.operation_id;
  if e.operation_id is null or o.user_id is distinct from new.user_id then raise exception 'catering: solo lo pide quien pidió' using hint = 'catering_paso'; end if;
  if not (o.status = 'change_proposed' or o.status = 'confirmed' and e.resto = 'por_cobrar' and e.plazo_at > now()) then raise exception 'catering: ya pasó el plazo de cambios' using hint = 'catering_plazo'; end if;
  if (select count(*) from catering_cambios where operation_id = o.id) >= cfg_int('catering_cambios_max') then raise exception 'catering: demasiados cambios' using hint = 'catering_cambios'; end if;
  new.city_id := o.city_id; new.created_at := now();
  return new;
end $$;
drop trigger if exists catering_cambios_antes on catering_cambios;
create trigger catering_cambios_antes before insert or update or delete on catering_cambios for each row execute function catering_cambios_antes();

create or replace function catering_personal_antes() returns trigger language plpgsql as $$ begin raise exception 'catering: nada se borra (se vacía)'; end $$;
drop trigger if exists catering_datos_antes on catering_datos;
create trigger catering_datos_antes before delete on catering_datos for each row execute function catering_personal_antes();
drop trigger if exists catering_lugar_antes on catering_lugar;
create trigger catering_lugar_antes before delete on catering_lugar for each row execute function catering_personal_antes();

-- Una solicitud de catering solo queda confirmada con su aceptación, y con los montos de esa propuesta.
create or replace function operations_catering_confirma() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not catering_de(new.id) then return new; end if;
  if not exists (select 1 from catering_aceptaciones a join catering_propuestas q on q.id = a.propuesta_id
       where a.operation_id = new.id and a.id = (select max(id) from catering_aceptaciones where operation_id = new.id)
         and (q.total_cents, q.subtotal_cents, q.tax_cents, q.deposit_cents, q.starts_at, q.party_size) = (new.total_cents, new.subtotal_cents, new.tax_cents, new.deposit_cents, new.scheduled_at, new.party_size)) then
    raise exception 'catering: se confirma con la propuesta aceptada y sus montos' using hint = 'catering_monto';
  end if;
  return new;
end $$;
drop trigger if exists operations_catering_confirma on operations;
create trigger operations_catering_confirma before update of status, total_cents, subtotal_cents, tax_cents, deposit_cents, scheduled_at, party_size on operations for each row
  when (new.kind = 'private_event' and new.status = 'confirmed') execute function operations_catering_confirma();

-- El estado de cada propuesta se calcula; no se guarda.
create or replace view catering_propuestas_ef with (security_invoker = true) as
  select q.*, case when a.id is not null then 'accepted'
                   when exists (select 1 from catering_propuestas n where n.operation_id = q.operation_id and n.version > q.version) then 'superseded'
                   when o.status in ('declined', 'expired', 'cancelled', 'done') then 'closed'
                   when q.kind = 'change' and o.status_detail is distinct from 'change_quote' then 'closed'
                   when q.valid_until <= now() then 'expired' else 'sent' end as estado
    from catering_propuestas q join operations o on o.id = q.operation_id left join catering_aceptaciones a on a.propuesta_id = q.id;

-- ── La comisión (C2): 10 % de cada pago; se cambia en Super Admin › Planes ──
do $$
declare de_hoy text; ampliada text;
begin
  select pg_get_constraintdef(oid) into de_hoy from pg_constraint where conrelid = 'fee_rules'::regclass and conname = 'fee_rules_kind_check';
  if position('''cat''' in coalesce(de_hoy, '')) > 0 then return; end if;
  ampliada := regexp_replace(de_hoy, '^(CHECK \(\(kind = ANY \(ARRAY\[[^]]*)\]', '\1, ''cat''::text]');
  if ampliada is null or position('''cat''' in ampliada) = 0 then raise exception 'fee_rules_kind_check no tiene la forma esperada: %', coalesce(de_hoy, '(no existe)'); end if;
  alter table fee_rules drop constraint fee_rules_kind_check;
  execute 'alter table fee_rules add constraint fee_rules_kind_check ' || ampliada;
end $$;
insert into fee_rules (kind, rate_bp, fixed_cents, effective_from, reason)
select 'cat', 1000, 0, '2026-01-01', 'Comisión inicial de catering, chef, barra y camión para un evento (Super Admin › Planes)' where not exists (select 1 from fee_rules where kind = 'cat');

-- ── Quién ve qué ──
do $$
declare t text; mia text;
begin
  foreach t in array array['catering_ajustes', 'catering_platos'] loop -- lo que se ofrece es público, como el menú
    execute format('alter table %I enable row level security', t); execute format('alter table %I force row level security', t);
    execute format('drop policy if exists lee on %I', t); execute format('create policy lee on %I for select to tolatino_app using (true)', t);
    execute format('drop policy if exists escribe on %I', t);
    execute format('create policy escribe on %I to tolatino_app using (coalesce(business_id = (select acceso_negocio()), false)) with check (coalesce(business_id = (select acceso_negocio()), false))', t);
  end loop;
  foreach t in array array['catering_eventos', 'catering_propuestas', 'catering_aceptaciones', 'catering_cambios'] loop
    mia := format('(select acceso_ve_todo()) or exists (select 1 from operations o where o.id = %I.operation_id and (coalesce(o.user_id = (select acceso_usuario()), false) or coalesce(o.business_id = (select acceso_negocio()), false)))', t);
    execute format('alter table %I enable row level security', t); execute format('alter table %I force row level security', t);
    execute format('drop policy if exists acceso on %I', t);
    -- Una propuesta la escribe el negocio (o el sistema), nunca quien la recibe.
    execute format('create policy acceso on %I to tolatino_app using (%s) with check (%s)', t, mia, case when t = 'catering_propuestas' then '(select acceso_ve_todo()) or coalesce(business_id = (select acceso_negocio()), false)' else mia end);
  end loop;
end $$;
-- Lo personal: ni el equipo de To'Latino. El negocio lee las alergias mientras la solicitud está viva y hasta 12 horas después del evento; la dirección, solo con el evento confirmado y hasta 12 horas después de terminar. Escribir, solo la persona.
alter table catering_datos enable row level security; alter table catering_datos force row level security;
drop policy if exists lee on catering_datos; create policy lee on catering_datos for select to tolatino_app using (coalesce((select acceso_texto()) like 'sistema:%', false)
  or exists (select 1 from operations o where o.id = catering_datos.operation_id and (coalesce(o.user_id = (select acceso_usuario()), false)
       or coalesce(o.business_id = (select acceso_negocio()), false) and (o.status in ('pending', 'change_proposed') or o.status = 'confirmed' and o.scheduled_at + make_interval(mins => o.duration_min) + interval '12 hours' > now()))));
drop policy if exists escribe on catering_datos; create policy escribe on catering_datos to tolatino_app
  using (coalesce((select acceso_texto()) like 'sistema:%', false) or exists (select 1 from operations o where o.id = catering_datos.operation_id and coalesce(o.user_id = (select acceso_usuario()), false)))
  with check (coalesce((select acceso_texto()) like 'sistema:%', false) or exists (select 1 from operations o where o.id = catering_datos.operation_id and coalesce(o.user_id = (select acceso_usuario()), false)));
alter table catering_lugar enable row level security; alter table catering_lugar force row level security;
drop policy if exists lee on catering_lugar; create policy lee on catering_lugar for select to tolatino_app using (coalesce((select acceso_texto()) like 'sistema:%', false)
  or exists (select 1 from operations o where o.id = catering_lugar.operation_id and (coalesce(o.user_id = (select acceso_usuario()), false)
       or coalesce(o.business_id = (select acceso_negocio()), false) and o.status = 'confirmed' and o.scheduled_at + make_interval(mins => o.duration_min) + interval '12 hours' > now())));
drop policy if exists escribe on catering_lugar; create policy escribe on catering_lugar to tolatino_app
  using (coalesce((select acceso_texto()) like 'sistema:%', false) or exists (select 1 from operations o where o.id = catering_lugar.operation_id and coalesce(o.user_id = (select acceso_usuario()), false)))
  with check (coalesce((select acceso_texto()) like 'sistema:%', false) or exists (select 1 from operations o where o.id = catering_lugar.operation_id and coalesce(o.user_id = (select acceso_usuario()), false)));

revoke execute on function catering_oferta_antes(), catering_permiso(text, text), catering_de(bigint), catering_pagado(bigint), catering_choca(text, timestamptz, integer), catering_eventos_antes(), catering_propuestas_antes(), catering_aceptaciones_antes(), catering_cambios_antes(), operations_catering_confirma() from public;
grant execute on function catering_permiso(text, text), catering_de(bigint), catering_pagado(bigint) to tolatino_app;
select tolatino_privilegios();
commit;
