-- 0487 · 19 dic · Servicios de Auto por subcategoría, mandato B3 (la reserva por servicio). Lo que pide el perfil de la subcategoría y las preguntas
-- del servicio sugerido (0484: subcategory_profiles.ask y service_templates.questions) se guardan con la cita.
--   · user_vehicles.plate y user_vehicles.vin: placa (2 a 10 letras mayúsculas y dígitos) y VIN (17 caracteres con su dígito de control, la misma
--     vin_valido de la 0093 que usa Venta de Autos), los dos opcionales. Son datos personales: «Mis datos» los descarga y al borrar la cuenta se vacían
--     con el vehículo (packages/db/mapa-de-datos.json). No se copian a la cita: el negocio los lee del vehículo de la cita mientras exista.
--   · operations.customer_answers: las respuestas del cliente a las preguntas del servicio, cada una con la pregunta copiada de la plantilla en el
--     servidor: arreglo de hasta 3 {q: {es, en}, a} con «a» de 1 a 200 caracteres. Al borrar la cuenta se anula igual que customer_note.
--     operations es tabla grande: la columna va sola y su forma con un check «not valid» (las filas existentes son todas nulas; las nuevas se revisan).
--
-- compatible: solo agrega tres columnas nulas y sus checks; la app anterior no las lee ni las escribe.
-- Vuelta atrás: la app anterior las ignora; pueden quedarse (nada las lee). Para quitarlas: drop constraint de los tres checks y drop column.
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
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'operations_customer_answers_chk') then
    alter table operations add constraint operations_customer_answers_chk check (customer_answers is null or (
      jsonb_typeof(customer_answers) = 'array' and jsonb_array_length(customer_answers) between 1 and 3 and octet_length(customer_answers::text) <= 4000
      and not jsonb_path_exists(customer_answers, 'strict $[*] ? (@.type() != "object")')
      and not jsonb_path_exists(customer_answers, 'lax $[*] ? (!(@.q.es.type() == "string" && @.a.type() == "string"))')
      and not jsonb_path_exists(customer_answers, 'lax $[*].a ? (!(@ like_regex "^\\S[\\s\\S]{0,199}$"))'))) not valid;
  end if;
end $$;

commit;
