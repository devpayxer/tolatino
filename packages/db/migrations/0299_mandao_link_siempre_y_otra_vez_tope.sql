-- 0299 · Encargo 9w-12l1 (auditoría de cierre 9w: B-1, B-3, C-3/C-9). Solo expande; nada se borra (estados).
-- (1) B-1 · A quien recibe (y a quien entrega en «De una persona a otra») le llega SIEMPRE su link por SMS, como en DoorDash: solo sigue el Mandao y
--     enseña SU código de entrega (o el número que el repartidor le enseña al recoger). Antes solo salía si la dirección o la hora las ponía la otra
--     persona: con la dirección escrita por quien pide, nadie tenía el código y el Mandao no se podía entregar. El link de quien entrega es el de papel
--     'origin' (0270 ya lo acepta). Los dos son SMS pagados: mandao_link_cupo y shipment_links_cupo cuentan ahora los dos papeles contra los MISMOS
--     topes de Configuración › Repartidor (mandao_sms_persona_dia, mandao_sms_destino_dia, mandao_sms_destino_semana), con los mismos candados. Su
--     índice por persona, para los dos papeles. mandao_telefono_de_parte: el teléfono cifrado de la parte que recibe el SMS (la otra persona o quien
--     entrega), solo de un Mandao de quien lo pide y vivo (como mandao_telefono_para_link, 0277, que queda igual).
-- (2) B-3 · «Nadie lo tomó» se le dice también a la otra persona (y a quien entrega), por SMS, una vez por cada vez que el tramo se queda sin repartidor:
--     plantilla mandao_nadie (Super Admin › Notificaciones; ES y EN en el mismo SMS). No promete nada: dice que no hubo repartidor y que quien lo pidió
--     decide si lo intenta otra vez.
-- (3) C-3/C-9 · «Intentar de nuevo» y «Programarlo» (nadie lo tomó) con tope: cada intento retiene otra vez en la tarjeta, y sin tope servía para probar
--     tarjetas. Cada intento queda anotado (mandao_otra_vez, solo inserción) y la base lo cuenta con candado ANTES de mover el tramo: hasta
--     mandao_otra_vez_pedido por Mandao y mandao_otra_vez_persona_dia por persona en 24 horas (Configuración › Repartidor). mandao_reintentar y
--     mandao_programar, lo de 0291/0293 igual más el tope.
-- compatible: las claves, la tabla, la plantilla, el índice y mandao_telefono_de_parte son nuevos; mandao_link_cupo y shipment_links_cupo cuentan además
-- los links 'origin' (la app anterior no los crea, así que para ella cuentan lo mismo); mandao_reintentar/mandao_programar devuelven lo mismo y solo
-- suman el tope (la app anterior dice su error como «no se pudo», sin cobrar nada: el tope corta antes de mover el tramo).
begin;
set local lock_timeout = '5s';
set local statement_timeout = '5min';

-- ════════════════════ (1) El link de quien recibe y de quien entrega ════════════════════
create index if not exists shipment_links_quien_partes on shipment_links (created_by, created_at desc) where role in ('counterpart', 'origin');

create or replace function mandao_link_cupo(p_user uuid, p_hash text, p_candado boolean default false) returns text language plpgsql as $$
declare n_persona integer; n_dia integer; n_semana integer;
begin
  if p_candado then
    perform pg_advisory_xact_lock(hashtextextended('mdo-link-u:' || p_user::text, 0));
    if p_hash is not null then perform pg_advisory_xact_lock(hashtextextended('mdo-link-t:' || p_hash, 0)); end if;
  end if;
  select count(*) into n_persona from shipment_links k join shipments s on s.operation_id = k.operation_id
   where k.created_by = p_user and k.role in ('counterpart', 'origin') and k.created_at > now() - interval '24 hours' and s.service = 'mandao';
  if n_persona >= cfg_int('mandao_sms_persona_dia') then return 'persona'; end if;
  if p_hash is null then return null; end if;
  select count(*) filter (where k.created_at > now() - interval '24 hours'), count(*) into n_dia, n_semana
    from shipment_parties p join shipment_links k on k.operation_id = p.operation_id and k.party_id = p.id join shipments s on s.operation_id = k.operation_id
   where p.phone_hash = p_hash and k.role in ('counterpart', 'origin') and k.created_at > now() - interval '7 days' and s.service = 'mandao';
  if n_dia >= cfg_int('mandao_sms_destino_dia') then return 'destino_dia'; end if;
  if n_semana >= cfg_int('mandao_sms_destino_semana') then return 'destino_semana'; end if;
  return null;
end $$;

create or replace function shipment_links_cupo() returns trigger language plpgsql as $$
declare s shipments; h text; t text;
begin
  if new.role not in ('counterpart', 'origin') then return new; end if;
  select * into s from shipments where operation_id = new.operation_id;
  if s.service is distinct from 'mandao' then return new; end if;
  if new.created_by is null or new.created_by <> s.requested_by then raise exception 'mandao: el link de la otra persona lo manda quien pidió el Mandao'; end if;
  select phone_hash into h from shipment_parties where id = new.party_id;
  t := mandao_link_cupo(new.created_by, h, true);
  if t is not null then raise exception 'mandao: tope de links (%)', t; end if;
  return new;
end $$;

-- El teléfono cifrado de la parte que recibe el SMS: solo 'counterpart' u 'origin', de un Mandao de quien lo pide y sin terminar. Lo abre solo
-- lib/mandao-avisos.ts (guardián telefonoNuncaSale).
create or replace function mandao_telefono_de_parte(p_user uuid, p_op bigint, p_role text) returns bytea language sql stable as $$
  select p.phone_enc from shipment_parties p join shipments s on s.operation_id = p.operation_id join operations o on o.id = s.operation_id
   where p.operation_id = p_op and p.role = p_role and p_role in ('counterpart', 'origin') and s.service = 'mandao' and s.requested_by = p_user and o.status = 'confirmed'
$$;

-- ════════════════════ (2) «Nadie lo tomó», a la otra persona ════════════════════
insert into notif_templates (key, grp, pref, sms, sms_mode, push, title, body) values
  ('mandao_nadie', 'tx', null, true, 'siempre', false, '{"es":"Nadie tomó el Mandao","en":"No driver took the Mandao"}',
    '{"es":"To''Latino: no encontramos repartidor para el Mandao de {quien}. {quien} decide si lo intenta otra vez.","en":"To''Latino: we couldn''t find a driver for {quien}''s Mandao. {quien} decides whether to try again."}')
on conflict (key) do nothing;

-- ════════════════════ (3) «Intentar de nuevo» y «Programarlo», con tope ════════════════════
insert into config_keys (key, min, max, def, unit, section, label, help, editable, bloqueo, edit_in, sort) values
  ('mandao_otra_vez_pedido', 1, 20, 5, '{"es":"intentos","en":"tries"}', 'repartidor', '{"es":"Mandao · «Intentar de nuevo» por Mandao","en":"Mandao · «Try again» per Mandao"}',
    '{"es":"Cuántas veces se puede intentar de nuevo o programar otra vez un mismo Mandao que nadie tomó. Cada intento vuelve a retener en la tarjeta: el tope evita que se use para probar tarjetas.","en":"How many times the same Mandao that no driver took can be tried again or scheduled again. Each try places a new hold on the card: the cap keeps it from being used to test cards."}',
    true, null, null, 1066),
  ('mandao_otra_vez_persona_dia', 1, 50, 10, '{"es":"intentos al día","en":"tries per day"}', 'repartidor', '{"es":"Mandao · «Intentar de nuevo» por persona al día","en":"Mandao · «Try again» per person per day"}',
    '{"es":"Cuántas veces una persona puede intentar de nuevo o programar otra vez sus Mandaos que nadie tomó en 24 horas, sumando todos.","en":"How many times one person can try again or schedule again their Mandaos that no driver took in 24 hours, across all of them."}',
    true, null, null, 1067)
on conflict (key) do nothing;

create table if not exists mandao_otra_vez (
  id            bigint generated always as identity primary key,
  operation_id  bigint not null references shipments (operation_id),
  city_id       text not null references cities (id),
  leg_id        bigint not null references delivery_legs (id),
  user_id       uuid not null references users (id),
  kind          text not null check (kind in ('retry', 'schedule')),
  at            timestamptz not null default now()
);
create index if not exists mandao_otra_vez_operacion on mandao_otra_vez (operation_id);
create index if not exists mandao_otra_vez_persona on mandao_otra_vez (user_id, at desc);
create or replace function mandao_otra_vez_solo_insercion() returns trigger language plpgsql as $$
begin raise exception 'mandao_otra_vez: solo inserción'; end $$;
drop trigger if exists mandao_otra_vez_inmutable on mandao_otra_vez;
create trigger mandao_otra_vez_inmutable before update or delete on mandao_otra_vez for each row execute function mandao_otra_vez_solo_insercion();

-- Anota un intento si cabe (con el candado de la persona: dos toques a la vez, o dos Mandaos a la vez, no ven la misma cuenta). Si no cabe, lanza y la
-- transacción entera (el tramo que se iba a mover) se deshace.
create or replace function mandao_otra_vez_anotar(l delivery_legs, p_user uuid, p_kind text) returns void language plpgsql as $$
declare n_pedido integer; n_persona integer;
begin
  perform pg_advisory_xact_lock(hashtextextended('mdo-otra-u:' || p_user::text, 0));
  select count(*) into n_pedido from mandao_otra_vez where operation_id = l.operation_id;
  if n_pedido >= cfg_int('mandao_otra_vez_pedido') then raise exception 'mandao: tope de intentos (pedido)'; end if;
  select count(*) into n_persona from mandao_otra_vez where user_id = p_user and at > now() - interval '24 hours';
  if n_persona >= cfg_int('mandao_otra_vez_persona_dia') then raise exception 'mandao: tope de intentos (persona)'; end if;
  insert into mandao_otra_vez (operation_id, city_id, leg_id, user_id, kind) values (l.operation_id, l.city_id, l.id, p_user, p_kind);
end $$;

create or replace function mandao_reintentar(p_leg bigint, p_user uuid) returns text language plpgsql as $$
declare l delivery_legs;
begin
  l := mandao_tramo_de(p_leg, p_user);
  if l.status <> 'no_driver' then return l.status; end if;
  perform tramo_mover(l.id, 'searching', p_user, 'requester', null, 'Intentar de nuevo (quien lo pidió)', null, null, null);
  -- 0299 · El tope (en la misma transacción: si no cabe, lanza y el tramo no se mueve).
  perform mandao_otra_vez_anotar(l, p_user, 'retry');
  return 'searching';
end $$;

create or replace function mandao_programar(p_leg bigint, p_user uuid, p_desde timestamptz, p_hasta timestamptz) returns text language plpgsql as $$
declare l delivery_legs;
begin
  l := mandao_tramo_de(p_leg, p_user);
  if l.status <> 'no_driver' then return l.status; end if;
  if l.seq <> 1 then raise exception 'mandao: solo la ida se programa otra vez'; end if;
  if exists (select 1 from users u where u.id = p_user and u.delete_at is not null) then raise exception 'mandao: la cuenta se está borrando'; end if;
  if p_desde is null or p_hasta is null or p_hasta <= p_desde or p_desde < now() + interval '15 minutes' then raise exception 'mandao: esa hora ya no sirve'; end if;
  -- 0293 · El largo de la ventana, con su tope de Configuración.
  if p_hasta - p_desde > make_interval(mins => cfg_int('mandao_programar_ventana_max_min')) then
    raise exception 'mandao: la ventana es de hasta % minutos', cfg_int('mandao_programar_ventana_max_min');
  end if;
  perform set_config('tl.mandao_programar', '1', true);
  update shipments set when_mode = 'later', window_start = p_desde, window_end = p_hasta where operation_id = l.operation_id;
  perform set_config('tl.mandao_programar', '', true);
  perform tramo_mover(l.id, 'scheduled', p_user, 'requester', null, 'Programado otra vez (quien lo pidió)', null, null, null);
  -- 0299 · El tope (en la misma transacción: si no cabe, lanza y nada de lo de arriba queda).
  perform mandao_otra_vez_anotar(l, p_user, 'schedule');
  return 'scheduled';
end $$;

commit;
