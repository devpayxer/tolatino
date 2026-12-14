-- 0460 · Seguridad · S-11 (llamada con número oculto, antes de encender Telnyx real; LAUNCH › 9w-12). Solo expande; nada se borra (estados).
-- (1) El presupuesto de TODA la plataforma para el mensaje corto («sin intento»): llamada_sin_intento (la de 0273, igual letra por letra salvo una
--     línea) contesta solo si, además de lo de antes, lo contestado así en la última hora, en el último día y en el mes cabe en su presupuesto
--     (Configuración › Repartidor: por hora y por día, y la parte del tope del mes que puede usar, en %). Lo cuenta la base, con el candado del tope
--     que la función ya toma, sobre las filas contestadas (índice parcial): un contador compartido entre procesos. Fuera del presupuesto: no se
--     contesta (se rechaza, «presupuesto»: nada gasta). Así el tope del mes queda para las llamadas de verdad y «Llamar» sigue vivo en cada ciudad.
-- (2) llamada_barrido (la de 0304, igual salvo una cosa): la llamada puenteada de la que el proveedor no volvió a avisar en 10 minutos (Telnyx tomó
--     la orden de puentear) ya no se cierra con costo 0: se cierra como hecha con los minutos del tope (lo más que pudo costar, como la contestada sin
--     «colgó») y su motivo «sin_aviso». Lo reservado en el tope pasa a ser costo del mes; nada queda reservado para siempre.
-- compatible: tres claves de Configuración nuevas, un motivo más en masked_call_unknowns (check ampliado con «not valid» y validación aparte), un
-- índice nuevo y dos funciones reemplazadas con la misma firma y el mismo contrato; la app anterior las llama igual. Volver atrás: nada se borra.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

-- ════════════════════ Configuración ════════════════════
insert into config_keys (key, min, max, def, unit, section, label, help, editable, bloqueo, edit_in, sort) values
  ('llamada_sin_intento_hora_total', 0, 500, 20, '{"es":"llamadas por hora","en":"calls per hour"}', 'repartidor', '{"es":"Llamada oculta · mensaje corto por hora (toda la plataforma)","en":"Masked call · short message per hour (whole platform)"}',
    '{"es":"Cuántas llamadas sin «Llamar» se contestan con el mensaje corto en una hora, sumando todas las ciudades y todos los teléfonos. Pasado, no se contestan (no gastan) y el tope del mes queda para las llamadas de los pedidos.","en":"How many calls without «Call» get the short message in one hour, across all cities and phones. Past that, they are not answered (no cost) and the monthly cap stays for order calls."}',
    true, null, null, 1037),
  ('llamada_sin_intento_dia_total', 0, 5000, 100, '{"es":"llamadas al día","en":"calls per day"}', 'repartidor', '{"es":"Llamada oculta · mensaje corto al día (toda la plataforma)","en":"Masked call · short message per day (whole platform)"}',
    '{"es":"Cuántas llamadas sin «Llamar» se contestan con el mensaje corto en 24 horas, sumando todas las ciudades y todos los teléfonos. Pasado, no se contestan (no gastan).","en":"How many calls without «Call» get the short message in 24 hours, across all cities and phones. Past that, they are not answered (no cost)."}',
    true, null, null, 1038),
  ('llamada_sin_intento_parte_mes', 0, 50, 10, '{"es":"% del tope del mes","en":"% of the monthly cap"}', 'repartidor', '{"es":"Llamada oculta · parte del tope del mes para el mensaje corto","en":"Masked call · share of the monthly cap for the short message"}',
    '{"es":"Lo más que el mensaje corto puede gastar del tope del mes. El resto queda para las llamadas de los pedidos.","en":"The most the short message can use of the monthly cap. The rest stays for order calls."}',
    true, null, null, 1039)
on conflict (key) do update set min = excluded.min, max = excluded.max, def = excluded.def, unit = excluded.unit, section = excluded.section, label = excluded.label,
  help = excluded.help, editable = excluded.editable, bloqueo = excluded.bloqueo, edit_in = excluded.edit_in, sort = excluded.sort;

-- ════════════════════ (1) El presupuesto de toda la plataforma ════════════════════
alter table masked_call_unknowns drop constraint if exists masked_call_unknowns_outcome_check;
alter table masked_call_unknowns add constraint masked_call_unknowns_outcome_check
  check (outcome in ('contestada', 'tope_mes', 'apagada', 'repite', 'sin_huella', 'presupuesto')) not valid;
alter table masked_call_unknowns validate constraint masked_call_unknowns_outcome_check;
-- Lo contestado, por hora: el presupuesto lo cuenta en cada llamada sin intento (a lo más un día de filas: las del presupuesto).
create index if not exists masked_call_unknowns_contestadas on masked_call_unknowns (created_at) where outcome = 'contestada';

-- Lo que el mensaje corto gastó en el mes (las contestadas del mes por su costo: medio minuto de una pata, como lo suma llamada_sin_intento).
create or replace function llamada_aviso_mes_cents() returns bigint language sql stable as $$
  select coalesce((select c.unknown_calls from masked_call_costs c where c.month = llamada_mes(now())), 0)::bigint
         * ceil(coalesce(cfg_int('llamada_costo_min_mils'), 10) / 20.0)::bigint
$$;
-- ¿Cabe un mensaje corto más en el presupuesto de toda la plataforma? (por hora, por día y su parte del tope del mes). La llama llamada_sin_intento
-- con el candado del tope tomado: dos llamadas a la vez no leen la misma cuenta.
create or replace function llamada_aviso_en_presupuesto() returns boolean language sql stable as $$
  select x.hora < coalesce(cfg_int('llamada_sin_intento_hora_total'), 20)
     and x.dia < coalesce(cfg_int('llamada_sin_intento_dia_total'), 100)
     and llamada_aviso_mes_cents() * 100 < coalesce(cfg_int('llamada_tope_mes_cents'), 5000)::bigint * coalesce(cfg_int('llamada_sin_intento_parte_mes'), 10)
    from (select count(*) filter (where u.created_at > now() - interval '1 hour') as hora, count(*) as dia
            from masked_call_unknowns u where u.outcome = 'contestada' and u.created_at > now() - interval '1 day') x
$$;

-- La de 0273, igual salvo la línea del presupuesto de toda la plataforma (después de la del teléfono que repite).
create or replace function llamada_sin_intento(p_hash text) returns text language plpgsql as $$
declare n integer; motivo text;
begin
  if p_hash is not null and p_hash !~ '^[a-f0-9]{64}$' then p_hash := null; end if;
  if p_hash is not null then perform pg_advisory_xact_lock(hashtext('llamada:' || p_hash)); end if;
  perform pg_advisory_xact_lock(hashtext('llamada:tope'));
  if p_hash is not null then
    select count(*) into n from masked_call_unknowns u where u.caller_hash = p_hash and u.created_at > now() - interval '1 day';
  end if;
  motivo := case when p_hash is null then 'sin_huella'
                 when not llamada_bajo_tope() then 'tope_mes'
                 when not exists (select 1 from feature_flags f where f.key = 'reparto.llamada_oculta' and f.enabled and (f.scope = 'all' or (f.scope = 'city' and cardinality(f.cities) > 0))) then 'apagada'
                 when n >= coalesce(cfg_int('llamada_sin_intento_dia'), 2) then 'repite'
                 when not llamada_aviso_en_presupuesto() then 'presupuesto'
                 else 'contestada' end;
  perform set_config('tl.llamada', '1', true);
  insert into masked_call_unknowns (caller_hash, outcome) values (p_hash, motivo);
  if motivo = 'contestada' then
    insert into masked_call_costs as c (month, unknown_calls, cost_cents) values (llamada_mes(now()), 1, ceil(coalesce(cfg_int('llamada_costo_min_mils'), 10) / 20.0)::bigint)
      on conflict (month) do update set unknown_calls = c.unknown_calls + 1, cost_cents = c.cost_cents + excluded.cost_cents;
  end if;
  perform set_config('tl.llamada', '0', true);
  return motivo;
end $$;

-- ════════════════════ (2) El barrido: lo reservado no queda en costo 0 ════════════════════
-- La de 0304, igual salvo la puenteada sin aviso: pasa por «contestada» y queda hecha con los minutos del tope (masked_calls_antes pone la hora y el
-- costo; masked_calls_despues lo suma al mes). El motivo «sin_aviso» dice que el proveedor no avisó.
create or replace function llamada_barrido(lim integer default 500) returns jsonb language plpgsql as $$
declare v integer; c integer; h integer; ids bigint[];
begin
  perform set_config('tl.llamada', '1', true);
  with x as (select id from masked_calls where status = 'intent' and expires_at < now() order by expires_at limit lim),
       u as (update masked_calls m set status = 'expired' from x where m.id = x.id returning 1)
  select count(*) into v from u;
  -- Puenteada sin contestar ni colgar en 10 minutos: el proveedor tomó el puente y no volvió a avisar. Cuenta como hecha con el tope (lo más que pudo
  -- costar); tomadas con su candado, nadie más las cambia hasta el final. Contestada y sin «colgó» pasado su tope + 5 minutos: hecha con el tope.
  select coalesce(array_agg(x.id), '{}') into ids from (select id from masked_calls where status = 'bridging' and claimed_at < now() - interval '10 minutes' order by claimed_at limit lim for update skip locked) x;
  update masked_calls m set status = 'connected' where m.id = any(ids);
  with u as (update masked_calls m set status = 'completed', duration_sec = coalesce(cfg_int('llamada_max_min'), 10) * 60, end_reason = 'sin_aviso'
              where m.id = any(ids) and m.status = 'connected' returning 1)
  select count(*) into c from u;
  with x as (select id from masked_calls where status = 'connected' and answered_at < now() - make_interval(mins => coalesce(cfg_int('llamada_max_min'), 10) + 5) order by claimed_at limit lim),
       u as (update masked_calls m set status = 'completed', duration_sec = coalesce(cfg_int('llamada_max_min'), 10) * 60, end_reason = 'sin_aviso' from x where m.id = x.id returning 1)
  select c + count(*) into c from u;
  with x as (select id from masked_calls where status = 'pin' and claimed_at < now() - interval '3 minutes' order by claimed_at limit lim),
       u as (update masked_calls m set status = 'blocked', end_reason = 'pin_sin_marcar' from x where m.id = x.id returning 1)
  select c + count(*) into c from u;
  with x as (select id from masked_calls where caller_hash is not null and status <> 'intent' and created_at < now() - interval '1 day' order by id limit lim * 10),
       u as (update masked_calls m set caller_hash = null from x where m.id = x.id returning 1)
  select count(*) into h from u;
  with x as (select id from masked_call_unknowns where caller_hash is not null and created_at < now() - interval '1 day' order by created_at limit lim * 10),
       u as (update masked_call_unknowns m set caller_hash = null from x where m.id = x.id returning 1)
  select h + count(*) into h from u;
  perform set_config('tl.llamada', '0', true);
  return jsonb_build_object('vencidos', v, 'cerradas', c, 'huellas', h);
end $$;

commit;
