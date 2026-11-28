-- 0233 · El archivo de datos de una persona («Descargar mis datos», «Exportar sus datos» del equipo: lib/datos/exportar.ts › datosDeCuenta) lee cada
-- tabla del mapa de datos que exporta con «where <columna de la persona> = $1 order by <llave>» (28 nov, LAUNCH 9b «El archivo de datos lee tablas sin
-- índice por la columna de la persona»). 30 de esas tablas no tenían un índice cuya primera columna fuera la de la persona, o solo uno parcial que esa
-- consulta no puede usar (compa_messages, solo sender = 'user'; user_addresses y otras, solo las vivas), o uno con la persona en segundo lugar
-- (job_saves, post_saves, city_notices, campaign_sends, photo_reports: recorre el índice entero). Cada archivo recorría la tabla entera por cada
-- persona (medido con EXPLAIN en la base de pruebas y con la carga de 1 M; las cifras, en LAUNCH).
-- Un índice por (columna de la persona, llave primaria): lee solo las filas de la persona y ya en el orden del archivo (el cursor no espera a ordenar).
-- Donde la columna puede ser nula (mensajes de El Compa, búsquedas sin cuenta, soporte, repartidores y porteros invitados, códigos de promotor, la
-- lista de espera de una ciudad), solo las filas con persona: «where <columna> is not null», que la consulta cumple. Guardián
-- archivoPorPersonaConIndice: toda tabla del mapa que exporta por persona lleva su índice.
-- Sin «concurrently»: migracionConTransaccion no lo deja dentro de begin/commit y la vía fuera de transacción es decisión del fundador (LAUNCH 9o
-- «Índices sobre tablas grandes en producción»). Con el tope de migracionConTope, si una tabla está ocupada al tomar su candado falla en segundos
-- sin aplicar nada (lock_timeout). Lo que el tope NO acota: cada «create index» toma SHARE sobre su tabla y lo guarda hasta el commit, así que las
-- escrituras de cada tabla esperan desde su índice hasta el final de la transacción (las de la primera, la suma de las 30 construcciones);
-- statement_timeout es por sentencia: el tope teórico es 30 × 1 min. Medido con 1 M de mensajes de El Compa: la transacción entera, 0,39 s (el
-- índice de compa_messages, 0,36 s). Con tablas grandes de verdad, un índice por migración (y la vía concurrently de 9o).
-- compatible: solo índices nuevos, ninguno único ni con condición que valide algo: la app anterior lee y escribe exactamente igual.
-- Idempotente; nada se borra.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

create index if not exists appointment_alerts_user_id_archivo_idx on appointment_alerts (user_id, id);
create index if not exists campaign_sends_user_id_archivo_idx on campaign_sends (user_id, id);
create index if not exists city_beta_invites_user_id_archivo_idx on city_beta_invites (user_id, id);
create index if not exists city_notices_user_id_archivo_idx on city_notices (user_id, id);
create index if not exists city_waitlist_user_id_archivo_idx on city_waitlist (user_id, id) where user_id is not null;
create index if not exists compa_messages_user_id_archivo_idx on compa_messages (user_id, id) where user_id is not null;
create index if not exists delivery_drivers_user_id_archivo_idx on delivery_drivers (user_id, id) where user_id is not null;
create index if not exists door_staff_user_id_archivo_idx on door_staff (user_id, id) where user_id is not null;
create index if not exists follower_coupon_uses_user_id_archivo_idx on follower_coupon_uses (user_id, id);
create index if not exists item_saves_user_id_archivo_idx on item_saves (user_id, id);
create index if not exists job_saves_user_id_archivo_idx on job_saves (user_id, job_id);
create index if not exists payment_methods_user_id_archivo_idx on payment_methods (user_id, id);
create index if not exists photo_reports_reporter_user_id_archivo_idx on photo_reports (reporter_user_id, id);
create index if not exists post_comments_user_id_archivo_idx on post_comments (user_id, id);
create index if not exists post_saves_user_id_archivo_idx on post_saves (user_id, post_id);
create index if not exists private_event_acceptances_user_id_archivo_idx on private_event_acceptances (user_id, id);
create index if not exists private_event_asks_user_id_archivo_idx on private_event_asks (user_id, id);
create index if not exists promo_codes_promoter_user_id_archivo_idx on promo_codes (promoter_user_id, code) where promoter_user_id is not null;
create index if not exists push_tokens_user_id_archivo_idx on push_tokens (user_id, id);
create index if not exists reservation_waitlist_user_id_archivo_idx on reservation_waitlist (user_id, id);
create index if not exists search_alerts_user_id_archivo_idx on search_alerts (user_id, id);
create index if not exists search_logs_user_id_archivo_idx on search_logs (user_id, id) where user_id is not null;
create index if not exists support_email_in_user_id_archivo_idx on support_email_in (user_id, id) where user_id is not null;
create index if not exists support_messages_user_id_archivo_idx on support_messages (user_id, id) where user_id is not null;
create index if not exists user_addresses_user_id_archivo_idx on user_addresses (user_id, id);
create index if not exists user_blocks_user_id_archivo_idx on user_blocks (user_id, id);
create index if not exists user_homes_user_id_archivo_idx on user_homes (user_id, id);
create index if not exists user_insurances_user_id_archivo_idx on user_insurances (user_id, id);
create index if not exists user_vehicles_user_id_archivo_idx on user_vehicles (user_id, id);
create index if not exists waitlist_entries_user_id_archivo_idx on waitlist_entries (user_id, id);

commit;
