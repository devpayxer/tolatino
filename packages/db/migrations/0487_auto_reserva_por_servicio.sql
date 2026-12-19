-- 0487 · 19 dic · Servicios de Auto por subcategoría, mandato B3 (la reserva por servicio). Lo que pide el perfil de la subcategoría y las preguntas
-- del servicio sugerido (0484: subcategory_profiles.ask y service_templates.questions) se guardan con la cita.
--   · user_vehicles.plate y user_vehicles.vin: placa (2 a 10 letras mayúsculas y dígitos) y VIN (17 caracteres con su dígito de control, la misma
--     vin_valido de la 0093 que usa Venta de Autos), los dos opcionales. Son datos personales: «Mis datos» los descarga y al borrar la cuenta se vacían
--     con el vehículo (packages/db/mapa-de-datos.json).
--   · operations.customer_plate / customer_vin y service_requests.customer_plate / customer_vin: la COPIA de la placa y el VIN que el servidor
--     guarda al reservar o pedir el pre-estimado, solo si el perfil del servicio los pide (ask.vin «req» u «opt») y el vehículo los tiene. El negocio
--     los ve desde esa copia (no del vehículo en vivo) mientras la cita o su solicitud siguen abiertas y un plazo corto después; al borrar la cuenta
--     se anulan (mapa de datos). Mismos checks que user_vehicles.
--   · operations.customer_answers y service_requests.customer_answers: las respuestas del cliente a las preguntas del servicio, cada una con la
--     pregunta copiada de la plantilla en el servidor: arreglo de hasta 3 {q: {es, en}, a} con «a» de 1 a 200 caracteres y el total hasta 8000 bytes
--     (lib/catalogo-sub.ts respuestasDe valida lo mismo antes). Al borrar la cuenta se anulan igual que customer_note (en la solicitud van en su
--     columna, no dentro de form, para que el mapa las pueda anular).
--     operations es tabla grande: las columnas van solas y sus checks «not valid» (las filas existentes son todas nulas; las nuevas se revisan);
--     service_requests igual, por la misma razón.
--
-- compatible: solo agrega columnas nulas y sus checks; la app anterior no las lee ni las escribe.
-- Vuelta atrás: la app anterior las ignora; pueden quedarse (nada las lee). Para quitarlas: drop constraint de los checks y drop column.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

alter table user_vehicles add column if not exists plate text;
alter table user_vehicles add column if not exists vin text;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'user_vehicles_plate_chk') then
    alter table user_vehicles add constraint user_vehicles_plate_chk check (plate is null or plate ~ '^[A-Z0-9]{2,10}$');
  end if;
  if not exists (select 1 from pg_constraint where conname = 'user_vehicles_vin_chk') then
    alter table user_vehicles add constraint user_vehicles_vin_chk check (vin is null or vin_valido(vin));
  end if;
end $$;

alter table operations add column if not exists customer_answers jsonb;
alter table operations add column if not exists customer_plate text;
alter table operations add column if not exists customer_vin text;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'operations_customer_answers_chk') then
    alter table operations add constraint operations_customer_answers_chk check (customer_answers is null or (
      jsonb_typeof(customer_answers) = 'array' and jsonb_array_length(customer_answers) between 1 and 3 and octet_length(customer_answers::text) <= 8000
      and not jsonb_path_exists(customer_answers, 'strict $[*] ? (@.type() != "object")')
      and not jsonb_path_exists(customer_answers, 'lax $[*] ? (!(@.q.es.type() == "string" && @.a.type() == "string"))')
      and not jsonb_path_exists(customer_answers, 'lax $[*].a ? (!(@ like_regex "^\\S[\\s\\S]{0,199}$"))'))) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'operations_customer_plate_chk') then
    alter table operations add constraint operations_customer_plate_chk check (customer_plate is null or customer_plate ~ '^[A-Z0-9]{2,10}$') not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'operations_customer_vin_chk') then
    alter table operations add constraint operations_customer_vin_chk check (customer_vin is null or vin_valido(customer_vin)) not valid;
  end if;
end $$;

alter table service_requests add column if not exists customer_answers jsonb;
alter table service_requests add column if not exists customer_plate text;
alter table service_requests add column if not exists customer_vin text;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'service_requests_customer_answers_chk') then
    alter table service_requests add constraint service_requests_customer_answers_chk check (customer_answers is null or (
      jsonb_typeof(customer_answers) = 'array' and jsonb_array_length(customer_answers) between 1 and 3 and octet_length(customer_answers::text) <= 8000
      and not jsonb_path_exists(customer_answers, 'strict $[*] ? (@.type() != "object")')
      and not jsonb_path_exists(customer_answers, 'lax $[*] ? (!(@.q.es.type() == "string" && @.a.type() == "string"))')
      and not jsonb_path_exists(customer_answers, 'lax $[*].a ? (!(@ like_regex "^\\S[\\s\\S]{0,199}$"))'))) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'service_requests_customer_plate_chk') then
    alter table service_requests add constraint service_requests_customer_plate_chk check (customer_plate is null or customer_plate ~ '^[A-Z0-9]{2,10}$') not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'service_requests_customer_vin_chk') then
    alter table service_requests add constraint service_requests_customer_vin_chk check (customer_vin is null or vin_valido(customer_vin)) not valid;
  end if;
end $$;

commit;
