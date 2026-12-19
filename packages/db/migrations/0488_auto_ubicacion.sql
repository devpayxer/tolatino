-- 0488 · 19 dic · Servicios de Auto por subcategoría, mandato C (a domicilio y urgencias en carretera): el lugar donde está el carro.
-- En Hogar el servicio llega a la casa (home_id); en Auto llega a donde está el carro, que puede ser una dirección guardada o una nueva.
--   · operations.address_text / address_ref / address_geom y service_requests.address_text / address_ref / address_geom: la COPIA de la dirección
--     (texto de hasta 160 caracteres), una referencia corta (hasta 80, «frente al Walmart») y el punto, que el servidor guarda al pedir la cita o la
--     urgencia (lib/lugar-auto.ts es la única puerta que los lee). El punto exacto solo lo ve el negocio que acepta o confirma; los demás, la zona
--     aproximada y las millas. Son datos personales en columnas tipadas (nunca dentro de details ni de form): «Mis datos» descarga el texto y la
--     referencia, el punto nunca sale, y al borrar la cuenta se anulan los tres (packages/db/mapa-de-datos.json).
--     operations es tabla grande: las columnas van solas y sus checks «not valid» (las filas existentes son todas nulas; las nuevas se revisan).
--     service_requests es chica: sus checks van validados.
--   · operations.tow_dest y service_requests.tow_dest: el destino del remolque de una urgencia de Auto (hasta 120 caracteres), dato personal en su
--     columna (nunca en form ni en details): solo lo ve el negocio que la tomó; «Mis datos» lo descarga y el borrado de cuenta lo anula.
--   · service_requests: las dos reglas de casa y vehículo (de la 0150, con nombre generado) pasan a tener nombre propio:
--     (i) una solicitud que no es pre-estimado necesita casa, o, si es de Auto, el punto donde está el carro mientras está abierta (enviada o
--         contestada); al borrar la cuenta el punto se anula y sus solicitudes abiertas pasan a canceladas (mapa de datos), así que la regla las deja;
--     (ii) un pre-estimado de Hogar sigue sin vehículo; uno de Auto ya no lo exige (hay perfiles de subcategoría con el vehículo opcional).
--   · service_templates: las plantillas de las subcategorías cuyo perfil pide la ubicación (ask.ubic = 'req') pasan a «a domicilio» (w = 'dom'),
--     salvo la grúa (w = 'call'); el Super Admin ya no deja guardar otra (lib/catalogo-sub.ts wPlantilla).
--   · Avisos nuevos para Auto a domicilio (los de Hogar no cambian): cita_camino_auto, cita_nadie_auto y cita_listo_dom.
--   · Configuración (Hogar y Auto): sol_em_dia (urgencias que una persona puede pedir por día, contando los reenvíos) y sol_em_max_neg (cuántos
--     negocios reciben cada urgencia).
--
-- compatible: solo agrega columnas nulas, checks que las filas de hoy cumplen (la regla de casa y vehículo queda igual o más amplia), avisos y
-- llaves de Configuración nuevas; la app anterior no las lee ni las escribe.
-- Vuelta atrás: la app anterior las ignora; pueden quedarse. Para quitarlas: drop constraint de los checks nuevos, volver a poner los dos checks de
-- la 0150 («(rubro = 'auto') = (vehicle_id is not null) or mode <> 'pre'» y «mode = 'pre' or home_id is not null»), drop column de las ocho columnas,
-- y borrar las tres plantillas y las dos llaves (nadie las usa todavía). El «dónde se hace» de las plantillas de catálogo no se
-- devuelve (el valor de antes queda en packages/db/catalogo/auto.json).
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

alter table operations add column if not exists address_text text;
alter table operations add column if not exists address_ref text;
alter table operations add column if not exists address_geom geography(Point, 4326);
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'operations_address_text_chk') then
    alter table operations add constraint operations_address_text_chk check (address_text is null or (char_length(address_text) between 1 and 160 and btrim(address_text) <> '')) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'operations_address_ref_chk') then
    alter table operations add constraint operations_address_ref_chk check (address_ref is null or (char_length(address_ref) between 1 and 80 and btrim(address_ref) <> '')) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'operations_address_par_chk') then
    alter table operations add constraint operations_address_par_chk check ((address_geom is null) = (address_text is null) and (address_ref is null or address_geom is not null)) not valid;
  end if;
end $$;

-- El destino del remolque (hasta 120 caracteres): dato personal en su columna, como la dirección; lo ve solo el negocio que tomó la urgencia.
alter table operations add column if not exists tow_dest text;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'operations_tow_dest_chk') then
    alter table operations add constraint operations_tow_dest_chk check (tow_dest is null or (char_length(tow_dest) between 1 and 120 and btrim(tow_dest) <> '')) not valid;
  end if;
end $$;

alter table service_requests add column if not exists address_text text;
alter table service_requests add column if not exists address_ref text;
alter table service_requests add column if not exists address_geom geography(Point, 4326);
alter table service_requests add column if not exists tow_dest text;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'service_requests_address_text_chk') then
    alter table service_requests add constraint service_requests_address_text_chk check (address_text is null or (char_length(address_text) between 1 and 160 and btrim(address_text) <> ''));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'service_requests_address_ref_chk') then
    alter table service_requests add constraint service_requests_address_ref_chk check (address_ref is null or (char_length(address_ref) between 1 and 80 and btrim(address_ref) <> ''));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'service_requests_address_par_chk') then
    alter table service_requests add constraint service_requests_address_par_chk check ((address_geom is null) = (address_text is null) and (address_ref is null or address_geom is not null));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'service_requests_tow_dest_chk') then
    alter table service_requests add constraint service_requests_tow_dest_chk check (tow_dest is null or (char_length(tow_dest) between 1 and 120 and btrim(tow_dest) <> ''));
  end if;
end $$;

-- Las dos reglas de la 0150, con nombre propio. Los nombres generados se quitan solo si todavía son los de la 0150 (repetible).
alter table service_requests drop constraint if exists service_requests_check;
alter table service_requests drop constraint if exists service_requests_check1;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'service_requests_lugar_chk') then
    alter table service_requests add constraint service_requests_lugar_chk check (mode = 'pre' or home_id is not null
      or (rubro = 'auto' and (address_geom is not null or status not in ('sent', 'answered'))));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'service_requests_vehiculo_chk') then
    alter table service_requests add constraint service_requests_vehiculo_chk check (mode <> 'pre' or rubro = 'auto' or vehicle_id is null);
  end if;
end $$;

-- Catálogo coherente: las plantillas de una subcategoría cuyo perfil pide la ubicación obligatoria (ask.ubic = 'req') van a domicilio
-- (w = 'dom'); la grúa (w = 'call') no cambia. Repetible: solo las que todavía no lo tienen.
update service_templates t set attrs = coalesce(t.attrs, '{}'::jsonb) || '{"w":"dom"}'::jsonb, updated_at = now()
  from subcategory_profiles p
 where p.subcategory_id = t.subcategory_id and p.ask->>'ubic' = 'req' and coalesce(t.attrs->>'w', '') not in ('dom', 'call');

-- Avisos de Auto a domicilio: mismo grupo y canales que sus hermanas de Hogar (cita_camino, cita_nadie, cita_listo).
insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, sms_enlace, title, body) values
  ('cita_camino_auto', 'tx', null, true, 'sin_push', true, false, 'cliente', true, '{"es":"Va en camino","en":"On the way"}',
    '{"es":"{negocio} va en camino a donde está tu carro.","en":"{negocio} is on the way to where your car is."}'),
  ('cita_nadie_auto', 'tx', null, true, 'sin_push', true, false, 'cliente', false, '{"es":"No te encontraron","en":"They could not find you"}',
    '{"es":"{negocio} llegó a donde está tu carro y no pudo encontrarte.","en":"{negocio} got to where your car is and could not find you."}'),
  ('cita_listo_dom', 'tx', null, true, 'sin_push', true, false, 'cliente', false, '{"es":"Servicio terminado","en":"Service done"}',
    '{"es":"{negocio} terminó el servicio a tu carro. Revisa el trabajo antes de pagar.","en":"{negocio} finished the service on your car. Check the work before paying."}')
on conflict (key) do nothing;

insert into config_keys (key, min, max, def, unit, section, label, help, editable, bloqueo, edit_in, sort) values
  ('sol_em_dia', 1, 10, 3, '{"es":"urgencias al día","en":"emergencies a day"}', 'hogar_auto', '{"es":"Urgencias · cuántas puede pedir una persona por día","en":"Emergencies · how many one person can request a day"}',
    '{"es":"Cuenta también los reenvíos cuando nadie aceptó. Al llegar, la pantalla lo dice y la línea del 911 siempre se ve.","en":"Resends after nobody accepted also count. Once reached, the screen says so and the 911 line always shows."}', true, null, null, 49),
  ('sol_em_max_neg', 1, 20, 8, '{"es":"negocios","en":"businesses"}', 'hogar_auto', '{"es":"Urgencias · cuántos negocios reciben cada una","en":"Emergencies · how many businesses get each one"}',
    '{"es":"Los más cercanos que atienden en ese punto y a esa hora. El primero que acepta la toma; a los demás se les cierra.","en":"The closest ones that serve that spot at that time. The first to accept takes it; it closes for the rest."}', true, null, null, 50)
on conflict (key) do nothing;

commit;
