-- 0565 · 23 dic (A-1, Pedidos sin callejón, regla 5): cuándo cuenta una llamada con número oculto como prueba de «Nadie abre».
--   · masked_calls.rang_at: desde cuándo se marca a la otra parte (la pone la base al puentear; el tiempo del PIN no entra). ring_sec: cuánto duró la pata
--     que sale según el proveedor (null = no lo dijo: vale el reloj de la base). Las llamadas de antes quedan sin el dato y no cuentan.
--   · llamada_sono: 'si' (la contestaron, o timbró al menos nadie_llamada_min_seg), 'corta', 'no_salio', 'sin_dato' (el proveedor nunca avisó cómo acabó);
--     null = todavía no es una llamada terminada ni contestada. El motivo del proveedor no decide por sí solo: vale el tiempo.
--   · Configuración › Repartidor: cuántos segundos tiene que timbrar y cuánto se espera entre una y otra.
--   masked_calls_antes es la de 0306 y llamada_evento la de 0273, con eso añadido («colgada_salida»: terminó la pata que sale).
-- compatible: dos columnas que pueden faltar, dos claves nuevas y funciones con la misma firma; la app anterior sigue mandando «colgada». Idempotente. Nada se borra.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

insert into config_keys (key, min, max, def, unit, section, label, help, editable, bloqueo, edit_in, sort) values
  ('nadie_llamada_min_seg', 10, 60, 20, '{"es":"segundos","en":"seconds"}', 'repartidor', '{"es":"Nadie abre · cuánto timbra una llamada para contar","en":"No one answers · how long a call must ring to count"}',
    '{"es":"Para «Nadie abre» el repartidor llama 2 veces al cliente desde la app. Una llamada cuenta si la contestan (también el buzón) o si timbra al menos estos segundos.","en":"For «No one answers» the driver calls the customer 2 times from the app. A call counts if it is answered (voicemail included) or if it rings at least this many seconds."}',
    true, null, null, 1037),
  ('nadie_llamada_separa_seg', 60, 600, 60, '{"es":"segundos","en":"seconds"}', 'repartidor', '{"es":"Nadie abre · espera entre una llamada y otra","en":"No one answers · wait between calls"}',
    '{"es":"Dos llamadas seguidas cuentan como una: entre el final de una y la siguiente tienen que pasar al menos estos segundos.","en":"Two calls in a row count as one: at least this many seconds must pass between the end of one and the next."}',
    true, null, null, 1038)
on conflict (key) do update set min = excluded.min, max = excluded.max, def = excluded.def, unit = excluded.unit, section = excluded.section, label = excluded.label,
  help = excluded.help, editable = excluded.editable, bloqueo = excluded.bloqueo, edit_in = excluded.edit_in, sort = excluded.sort;

alter table masked_calls add column if not exists rang_at timestamptz;
alter table masked_calls add column if not exists ring_sec integer check (ring_sec between 0 and 3600);

-- La de 0306, más: rang_at la pone la base al puentear y ring_sec se escribe una vez.
create or replace function masked_calls_antes() returns trigger language plpgsql as $$
declare tope integer;
begin
  if tg_op = 'DELETE' then raise exception 'masked_calls: nada se borra'; end if;
  if current_setting('tl.llamada', true) is distinct from '1' then raise exception 'masked_calls: la cambian sus funciones (llamada_intentar, llamada_tomar, llamada_evento)'; end if;
  if tg_op = 'INSERT' then
    if new.status <> 'intent' or new.claimed_at is not null or new.call_ref is not null or new.answered_at is not null or new.ended_at is not null
       or new.duration_sec is not null or new.cost_cents <> 0 or new.end_reason is not null or new.pin_tries <> 0 or new.rang_at is not null or new.ring_sec is not null then
      raise exception 'masked_calls: una llamada nace intento';
    end if;
    -- El plazo lo pone la base (Configuración), no quien escribe.
    new.created_at := now(); new.updated_at := now();
    new.expires_at := now() + make_interval(secs => coalesce(cfg_int('llamada_intento_seg'), 60));
    return new;
  end if;
  if (new.id, new.city_id, new.leg_id, new.operation_id, new.order_id, new.caller_role, new.caller_user, new.callee_role, new.provider, new.created_at, new.expires_at, new.pin_salt, new.pin_hash)
     is distinct from (old.id, old.city_id, old.leg_id, old.operation_id, old.order_id, old.caller_role, old.caller_user, old.callee_role, old.provider, old.created_at, old.expires_at, old.pin_salt, old.pin_hash) then
    raise exception 'masked_calls: quién, a quién, el plazo y el PIN no cambian';
  end if;
  -- La huella solo se vacía (nunca se escribe otra).
  if new.caller_hash is distinct from old.caller_hash and new.caller_hash is not null then raise exception 'masked_calls: la huella solo se vacía'; end if;
  if old.call_ref is not null and new.call_ref is distinct from old.call_ref then raise exception 'masked_calls: el id de la llamada se escribe una vez'; end if;
  if new.pin_tries is distinct from old.pin_tries and (old.status <> 'pin' or new.pin_tries <> old.pin_tries + 1) then
    raise exception 'masked_calls: los intentos del PIN suben de uno en uno, y solo esperando el PIN';
  end if;
  if new.rang_at is distinct from old.rang_at then raise exception 'masked_calls: desde cuándo timbra lo pone la base'; end if;
  -- Cuánto timbró: una vez, al colgar o justo después (el aviso de la otra pata puede llegar segundo). Lo ya escrito no cambia.
  if new.ring_sec is distinct from old.ring_sec and (old.ring_sec is not null or new.status not in ('missed', 'completed')) then
    raise exception 'masked_calls: cuánto timbró se escribe una vez, al colgar';
  end if;
  if new.status is not distinct from old.status then
    if (new.claimed_at, new.answered_at, new.ended_at, new.duration_sec, new.cost_cents, new.end_reason) is distinct from
       (old.claimed_at, old.answered_at, old.ended_at, old.duration_sec, old.cost_cents, old.end_reason) then
      raise exception 'masked_calls: lo que pasó no se edita';
    end if;
    new.updated_at := now();
    return new;
  end if;
  if not ((old.status = 'intent' and new.status in ('expired', 'bridging', 'blocked', 'pin'))
       or (old.status = 'pin' and new.status in ('bridging', 'blocked'))
       or (old.status = 'bridging' and new.status in ('connected', 'missed', 'failed'))
       or (old.status = 'connected' and new.status in ('completed', 'failed'))) then
    raise exception 'masked_calls: paso inválido % → %', old.status, new.status;
  end if;
  -- Las horas las pone la base.
  new.claimed_at := case when old.status = 'intent' and new.status in ('bridging', 'blocked', 'pin') then now() else old.claimed_at end;
  new.rang_at := case when new.status = 'bridging' then now() else old.rang_at end;
  new.answered_at := case when new.status = 'connected' then now() else old.answered_at end;
  new.ended_at := case when new.status in ('completed', 'missed', 'failed') then now() else old.ended_at end;
  if old.status = 'connected' and new.status = 'failed' then new.status := 'completed'; end if;   -- contestada y cortada: cuenta como hecha (se paga)
  if new.status = 'completed' then
    tope := coalesce(cfg_int('llamada_max_min'), 10) * 60 + 60;
    new.duration_sec := least(greatest(coalesce(new.duration_sec, floor(extract(epoch from now() - old.answered_at))::integer), 0), tope);
    -- El costo lo calcula la base, con el precio de Configuración: quien escribe no lo pone.
    new.cost_cents := llamada_costo(new.duration_sec);
  else
    new.duration_sec := null; new.cost_cents := 0;
  end if;
  new.updated_at := now();
  return new;
end $$;

-- La de 0273, más: cuánto timbró.
create or replace function llamada_evento(p_id bigint, p_que text, p_seg integer, p_motivo text) returns text language plpgsql as $$
declare k masked_calls; a text; timbro integer;
begin
  select * into k from masked_calls where id = p_id for update;
  if k.id is null then return 'ignorado'; end if;
  if k.status = 'bridging' and p_que in ('colgada_salida', 'colgada_contestada') and p_seg is not null then timbro := least(greatest(p_seg, 0), 3600); end if;
  -- El aviso de la otra pata llegó después del de quien llamó: solo queda cuánto timbró, si faltaba.
  if p_que = 'colgada_salida' and k.status = 'missed' and k.ring_sec is null and p_seg is not null then
    perform set_config('tl.llamada', '1', true);
    update masked_calls set ring_sec = least(greatest(p_seg, 0), 3600) where id = p_id;
    perform set_config('tl.llamada', '0', true);
    return 'aplicado';
  end if;
  a := case when p_que = 'contestada' and k.status = 'bridging' then 'connected'
            when p_que in ('colgada', 'colgada_salida', 'colgada_contestada') and k.status = 'connected' then 'completed'
            when p_que = 'colgada_contestada' and k.status = 'bridging' and coalesce(p_seg, 0) > 0 then 'completed'
            when p_que in ('colgada', 'colgada_salida') and k.status = 'bridging' then 'missed'
            when p_que = 'fallo' and k.status in ('bridging', 'connected') then 'failed' end;
  if a is null then return 'ignorado'; end if;
  perform set_config('tl.llamada', '1', true);
  if a = 'completed' and k.status = 'bridging' then update masked_calls set status = 'connected' where id = p_id; end if;
  update masked_calls set status = a,
         ring_sec = coalesce(timbro, ring_sec), duration_sec = case when a = 'completed' then p_seg end,
         end_reason = case when a in ('missed', 'failed', 'completed') then left(nullif(regexp_replace(lower(coalesce(p_motivo, '')), '[^a-z_]', '_', 'g'), ''), 40) end
   where id = p_id;
  perform set_config('tl.llamada', '0', true);
  return 'aplicado';
end $$;

create or replace function llamada_sono(k masked_calls) returns text language sql stable as $$
  select case
    when k.status = 'failed' then 'no_salio'
    when k.status not in ('connected', 'completed', 'missed') then null
    -- Contestada: su aviso llegó antes que el de colgar (las que la base cierra sola pasan por «contestada» en el mismo instante: esas no).
    when k.answered_at is not null and (k.ended_at is null or k.ended_at > k.answered_at) then 'si'
    when k.ring_sec is null and (k.rang_at is null or k.end_reason is not distinct from 'sin_aviso') then 'sin_dato'
    when coalesce(k.ring_sec, floor(extract(epoch from k.ended_at - k.rang_at))::integer) >= coalesce(cfg_int('nadie_llamada_min_seg'), 20) then 'si'
    else 'corta' end
$$;
commit;
