-- 0499 · 21 dic · C-2b de Auto, segunda parte (decisión CT): traslado de vehículos (NEG-AUTO-39) y flotas (NEG-AUTO-30). Datos personales.
-- · Modo nuevo «tr» (traslado) de service_requests: corre dentro del motor de la cotización de Auto (lib/solicitudes.ts pedirPqAuto), número Q-, rubro
--   auto. El ORIGEN va en address_text / address_ref / address_geom (service_requests_lugar_chk ya exige el punto de Auto mientras está abierta) y el
--   DESTINO en tow_dest (texto) más la columna nueva dest_geom (punto). service_requests_tr_chk: un traslado es de Auto, con número Q- y, mientras
--   está abierto, con su destino completo (texto y punto). Fuera de 'sent' y 'answered' no lo exige: el borrado de cuenta anula los dos.
-- · dest_geom geography(Point) en service_requests y operations (la cita que nace de un traslado lleva los dos lugares), con su regla de pares:
--   dest_geom ⇒ tow_dest. tow_dest admite hasta 160 caracteres (cambio 5: calle de 120 + código postal), en las dos tablas.
-- · subcategory_profiles.ask admite la llave «pq» ∈ {flota, traslado}: 39 → traslado; 30 → flota y deja de ligar el vehículo personal (veh «no»).
-- · Plantillas (cambio 11: las posiciones de las respuestas no se mueven): se quitan las preguntas que piden un lugar o repiten lo que ahora va en
--   el formulario (de-qué-ciudad-a-qué-ciudad, si enciende y rueda, a qué puerto, en qué ciudad están los vehículos, cuántos y de qué tipo son);
--   solo se vacían listas enteras o se cambia el texto en su misma posición («¿Qué subasta?»), nunca se corre una pregunta de lugar.
-- · Avisos biz_tr (al transportista) y tr_resp (a la persona), con la forma de biz_pq y pq_resp.
-- · La cola del equipo (Super Admin › Cotizaciones) se reemplaza por una versión con «tr» (cambio 11): aquí se quita la de antes y la 0500 la vuelve a
--   crear CONCURRENTLY con el mismo nombre (service_requests no es tabla grande; la ventana sin índice es la de un despliegue).
-- compatible: solo amplía. La app anterior no escribe 'tr' ni dest_geom (los ignora), y sus urgencias escriben tow_dest de hasta 120 (cabe en 160). Con
-- la app anterior, «pq» en ask se ignora: el 39 y el 30 se cotizan como antes («al taller»), sin vehículo en el 30. Orden (cambio 11): primero el
-- código y después esta migración.
-- Vuelta atrás: los checks ampliados se quedan (la app anterior los cumple). Con traslados vivos, antes de volver a la app anterior una orden aparte
-- los cierra sin borrar nada (service_requests y sus request_targets vivos de mode 'tr' a 'expired'). Las preguntas quitadas se pueden volver a
-- poner con un update de service_templates. Nada se borra. Repetible.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

-- ════════════════════ El modo «tr» ════════════════════
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'service_requests_mode_check' and conrelid = 'service_requests'::regclass
                  and pg_get_constraintdef(oid) like '%''tr''%') then
    alter table service_requests drop constraint if exists service_requests_mode_check;
    alter table service_requests add constraint service_requests_mode_check check (mode in ('pre', 'pq', 'em', 'pz', 'tr')) not valid;
  end if;
end $$;
alter table service_requests validate constraint service_requests_mode_check;

-- ════════════════════ El destino: dest_geom, su par y 160 caracteres ════════════════════
alter table service_requests add column if not exists dest_geom geography(Point, 4326);
alter table operations add column if not exists dest_geom geography(Point, 4326);
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'service_requests_dest_par_chk' and conrelid = 'service_requests'::regclass) then
    alter table service_requests add constraint service_requests_dest_par_chk check (dest_geom is null or tow_dest is not null) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'operations_dest_par_chk' and conrelid = 'operations'::regclass) then
    alter table operations add constraint operations_dest_par_chk check (dest_geom is null or tow_dest is not null) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'service_requests_tow_dest_chk' and conrelid = 'service_requests'::regclass
                  and pg_get_constraintdef(oid) like '%160%') then
    alter table service_requests drop constraint if exists service_requests_tow_dest_chk;
    alter table service_requests add constraint service_requests_tow_dest_chk check (tow_dest is null or (char_length(tow_dest) between 1 and 160 and btrim(tow_dest) <> '')) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'operations_tow_dest_chk' and conrelid = 'operations'::regclass
                  and pg_get_constraintdef(oid) like '%160%') then
    alter table operations drop constraint if exists operations_tow_dest_chk;
    alter table operations add constraint operations_tow_dest_chk check (tow_dest is null or (char_length(tow_dest) between 1 and 160 and btrim(tow_dest) <> '')) not valid;
  end if;
  -- Cambio 1 de la revisión, al pie de la letra.
  if not exists (select 1 from pg_constraint where conname = 'service_requests_tr_chk' and conrelid = 'service_requests'::regclass) then
    alter table service_requests add constraint service_requests_tr_chk check ((mode <> 'tr') or (rubro = 'auto' and number ~ '^Q-' and (status not in ('sent', 'answered') or (tow_dest is not null and dest_geom is not null)))) not valid;
  end if;
end $$;
alter table service_requests validate constraint service_requests_dest_par_chk;
alter table operations validate constraint operations_dest_par_chk;
alter table service_requests validate constraint service_requests_tow_dest_chk;
alter table operations validate constraint operations_tow_dest_chk;
alter table service_requests validate constraint service_requests_tr_chk;

-- ════════════════════ Perfiles: la llave «pq» (flota | traslado) ════════════════════
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'subcategory_profiles_ask_check' and conrelid = 'subcategory_profiles'::regclass
                  and pg_get_constraintdef(oid) like '%traslado%') then
    alter table subcategory_profiles drop constraint if exists subcategory_profiles_ask_check;
    alter table subcategory_profiles add constraint subcategory_profiles_ask_check check (jsonb_typeof(ask) = 'object'
      and (ask - array['veh', 'vin', 'fotos', 'ubic', 'sintomas', 'seguro', 'pq']) = '{}'::jsonb
      and coalesce(ask->>'veh', 'no') in ('req', 'opt', 'no') and coalesce(ask->>'vin', 'no') in ('req', 'opt', 'no')
      and coalesce(ask->>'fotos', 'no') in ('req', 'opt', 'no') and coalesce(ask->>'ubic', 'no') in ('req', 'opt', 'no')
      and coalesce(jsonb_typeof(ask->'sintomas'), 'boolean') = 'boolean' and coalesce(jsonb_typeof(ask->'seguro'), 'boolean') = 'boolean'
      and (not (ask ? 'pq') or ask->>'pq' in ('flota', 'traslado'))) not valid;
  end if;
end $$;
alter table subcategory_profiles validate constraint subcategory_profiles_ask_check;
update subcategory_profiles set ask = ask || '{"pq": "traslado"}'::jsonb, updated_at = now() where subcategory_id = 'NEG-AUTO-39' and ask->>'pq' is distinct from 'traslado';
update subcategory_profiles set ask = ask || '{"veh": "no", "pq": "flota"}'::jsonb, updated_at = now()
 where subcategory_id = 'NEG-AUTO-30' and (ask->>'pq' is distinct from 'flota' or ask->>'veh' is distinct from 'no');

-- ════════════════════ Plantillas: sin preguntas de lugar ni repetidas (posiciones intactas) ════════════════════
update service_templates t set questions = v.q::jsonb, updated_at = now()
  from (values
    ('NEG-AUTO-39', 'traslado_local_de_un_vehiculo', '[]'),
    ('NEG-AUTO-39', 'traslado_a_puerto', '[]'),
    ('NEG-AUTO-39', 'traslado_desde_o_hacia_subasta', '[{"es":"¿Qué subasta?","en":"Which auction?"}]'),
    ('NEG-AUTO-30', 'servicio_en_el_local_de_la_empresa', '[]'),
    ('NEG-AUTO-30', 'plan_de_mantenimiento_de_flota', '[]')) v(sub, key, q)
 where t.subcategory_id = v.sub and t.key = v.key and t.questions is distinct from v.q::jsonb;

-- ════════════════════ Avisos del traslado ════════════════════
insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, sms_enlace, biz_pref, title, body) values
  ('biz_tr', 'biz', null, true, 'sin_push', true, false, 'negocio', false, 'citas', '{"es":"Te piden un traslado","en":"A transport request"}',
    '{"es":"{cliente} pide precio para trasladar un vehículo ({mi} mi hasta la zona de recogida). Lo pidió a hasta 3 negocios: responde en {horas}.","en":"{cliente} asks for a vehicle transport quote ({mi} mi to the pickup area) from up to 3 businesses: reply within {hours}."}'),
  ('tr_resp', 'tx', null, true, 'sin_push', true, false, 'cliente', false, null, '{"es":"Respondieron tu traslado","en":"Transport quote reply"}',
    '{"es":"{negocio} respondió tu solicitud de traslado {num}.","en":"{negocio} replied to your transport request {num}."}')
on conflict (key) do update set title = excluded.title, body = excluded.body;

-- ════════════════════ La cola del equipo: se rehace con «tr» en la 0500 ════════════════════
drop index if exists service_requests_cola_cot_idx;

select tolatino_privilegios();
commit;
