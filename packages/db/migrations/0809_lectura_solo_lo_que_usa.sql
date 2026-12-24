-- 0809 · Seguridad · S-36 · tolatino_lectura (Analítica) lee por columnas, y solo las que usan sus consultas, también en waitlist_entries, support_cases,
-- driver_payouts (connect_costo_mes) y community_profiles (com_activos_por_rango). En users, staff_members y operations se queda con lo que siguen leyendo: el correo, el
-- idioma y las ciudades de quien recibe un reporte se leen por la conexión de la app, y «details», por operations_cifras (0808). scheduled_reports y
-- role_permissions salen: ya no las lee ninguna consulta por dbAnalisis().
-- La lista viva es packages/db/lectura.json; la cuida el guardián lecturaSoloAnalitica (lista = consultas = grant de 0472 en adelante).
-- Idempotente (revoke y grant se pueden repetir). compatible: ningún entorno encendido usa hoy este rol (en el sandbox dbAnalisis() va por la conexión
-- principal). Con producción encendida, la app anterior a esta migración deja de leer Analítica y de mandar los reportes programados hasta que cambie a la
-- nueva; lo demás no lo nota. Por eso, si algún día hay que volver a una app anterior a la 0808, antes corre la vuelta atrás.
-- Vuelta atrás: grant select on waitlist_entries, support_cases, driver_payouts, community_profiles, scheduled_reports, role_permissions to
-- tolatino_lectura; grant select (email, lang) on users to tolatino_lectura; grant select (cities) on staff_members to tolatino_lectura; grant select (answered_at, cancel_reason, details, mode, pay_mode,
-- total_cents) on operations to tolatino_lectura; (lo de 0472 y 0473).
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

revoke select on users, operations, waitlist_entries, support_cases, driver_payouts, community_profiles, scheduled_reports, role_permissions, staff_members from tolatino_lectura;

grant select (created_at, home_city_id, id, is_test, status) on users to tolatino_lectura;
grant select (business_id, cancelled_at, cancelled_by, city_id, confirmed_at, done_at, id, kind, scheduled_at, sent_at, status, status_detail, updated_at, user_id) on operations to tolatino_lectura;
grant select (city_id, created_at, offered_until, status, updated_at) on waitlist_entries to tolatino_lectura;
grant select (city_id, created_at, first_reply_at, id, sla_due_at, status) on support_cases to tolatino_lectura;
grant select (amount_cents, created_at, kind, payout_id, user_id) on driver_payouts to tolatino_lectura;
grant select (created_at, rank_level, user_id) on community_profiles to tolatino_lectura;
grant select (role, status, user_id) on staff_members to tolatino_lectura;

commit;
