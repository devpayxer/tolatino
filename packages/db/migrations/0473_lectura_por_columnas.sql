-- 0473 · Seguridad · S-01 · Las tablas con datos de personas (users, sessions, push_tokens, audit_entries, operations, help_requests,
-- onboarding_drafts, staff_members) las lee tolatino_lectura (Analítica por dbAnalisis(); en producción, la réplica) solo por las columnas que leen
-- sus consultas, no enteras: ninguna de contacto, llave, ip o cifrada que nadie lee (users.phone, sessions.ip, sessions.token_hash le dan permiso
-- negado). 0472 se las dio enteras; aquí se le quita el select de la tabla entera (también quita el de sus columnas) y se le da el de sus columnas.
-- La lista viva es packages/db/lectura.json («lee»: «entera» o sus columnas); la cuida el guardián lecturaSoloAnalitica (las columnas que nombran
-- las consultas, con su alias o sueltas y las del filtro de ciudad, = la lista = los grant de 0472 en adelante). Si una consulta lee una columna
-- nueva de estas tablas, una migración nueva le da su select y la lista lo dice.
-- Idempotente (revoke y grant se pueden repetir). compatible: la app no cambia; en el sandbox dbAnalisis() usa la conexión principal (tolatino_app).
-- Vuelta atrás: grant select on users, sessions, push_tokens, audit_entries, operations, help_requests, onboarding_drafts, staff_members to
-- tolatino_lectura; (lo de 0472).
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

revoke select on users, sessions, push_tokens, audit_entries, operations, help_requests, onboarding_drafts, staff_members from tolatino_lectura;

grant select (action, at, city_id) on audit_entries to tolatino_lectura;
grant select (business_id, city_id, created_at, operation_id, paused_at, reason, unpaused_at) on help_requests to tolatino_lectura;
grant select (completed_at, started_at, step, user_id) on onboarding_drafts to tolatino_lectura;
grant select (answered_at, business_id, cancel_reason, cancelled_at, cancelled_by, city_id, confirmed_at, details, done_at, id, kind, mode, pay_mode, scheduled_at, sent_at, status, status_detail, total_cents, updated_at, user_id) on operations to tolatino_lectura;
grant select (app, platform, revoked_at, user_id) on push_tokens to tolatino_lectura;
grant select (app, app_version, device, last_seen_at, platform, user_id) on sessions to tolatino_lectura;
grant select (cities, role, status, user_id) on staff_members to tolatino_lectura;
grant select (created_at, email, home_city_id, id, is_test, lang, status) on users to tolatino_lectura;

commit;
