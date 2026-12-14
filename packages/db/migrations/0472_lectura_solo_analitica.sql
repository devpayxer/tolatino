-- 0472 · Seguridad · S-01 · El rol de Analítica (tolatino_lectura: Super Admin › Analítica, los reportes programados y el reporte diario, por dbAnalisis();
-- en producción, la réplica) lee SOLO las tablas y vistas que leen sus consultas, no todo el esquema. 0390 le dio select en todas las tablas y en cada
-- tabla nueva (privilegios por defecto); desde aquí:
-- (1) se le quita el select de todo y el privilegio por defecto (una tabla nueva ya no le llega sola);
-- (2) se le da select, tabla por tabla, a la lista viva packages/db/lectura.json (con el motivo de cada una); las tablas con datos de personas
--     (users, sessions, push_tokens, audit_entries, operations, help_requests, onboarding_drafts, staff_members), solo por sus columnas. La lista la saca packages/db/lectura.mjs de
--     las consultas por dbAnalisis() y la cuida el guardián lecturaSoloAnalitica (ni sobra ni falta; ninguna migración posterior vuelve a dar select en todo
--     ni privilegios por defecto a este rol). Si Analítica lee una tabla nueva, una migración nueva le da su select y la lista lo dice.
-- Vistas: com_canjes_negocio_dia y evt_sobreventa corren como su dueño: basta su select. Las de Eventos que 0471 pasó a security_invoker
-- (evt_analitica_dia, evt_ventas_negocio_dia, evp_analitica_dia) no las lee Analítica (lee sus tablas *_cache). Funciones: las que corren como quien
-- llama (cfg_int, com_activos_por_rango, conciliacion_del_dia, connect_costo_mes, llamada_costo_mes, vueltas_atras_del_dia) necesitan sus tablas, que
-- están en la lista; analitica_cobros es security definer (0471): los cobros no se dan.
-- Las particiones de app_events no hacen falta: se leen por la tabla madre.
-- Idempotente (revoke y grant se pueden repetir). compatible: la app no cambia; en el sandbox dbAnalisis() usa la conexión principal (tolatino_app).
-- Vuelta atrás: grant select on all tables in schema public to tolatino_lectura; alter default privileges in schema public grant select on tables to
-- tolatino_lectura; (lo de 0390).
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

revoke select on all tables in schema public from tolatino_lectura;
alter default privileges in schema public revoke select on tables from tolatino_lectura;

grant select on
  app_error_events, app_error_groups, app_events, business_stats_cache, business_views_daily, businesses, categories,
  change_proposals, cities, class_groups, com_activos_cache, com_analitica_dia_cache, com_canjes_negocio_dia, com_comments, com_posts,
  com_votes, community_profiles, compa_analitica_dia_cache, compa_spend_month, config_keys, contact_taps, content_reports, deploy_releases,
  driver_payouts, estimate_lines, event_formats, evp_analitica_dia_cache, evt_analitica_dia_cache, evt_asistencia_dia_cache, evt_sobreventa,
  evt_ventas_negocio_dia_cache, founder_reports, items, layaway_plans, license_kinds, licenses, masked_call_costs,
  metricas_dinero_dia, metricas_pro_dia, metricas_retencion, night_posts, onboarding_drafts_done, operation_events,
  operation_lines, platform_config, property_listings, queue_items, ranks, recommendations, recon_diff_notes,
  recon_diffs, recon_runs, reviews, role_permissions, sanctions, scheduled_reports, search_logs, seed_listings, service_requests,
  soporte_analitica_dia_cache, support_cases, system_jobs, trip_runs, user_days, vehicle_listings, waitlist_entries,
  written_totals
  to tolatino_lectura;

-- Las tablas con datos de personas, solo por las columnas que leen las consultas (lo demás, como el teléfono, le da permiso negado).
grant select (action, at, city_id) on audit_entries to tolatino_lectura;
grant select (business_id, city_id, created_at, operation_id, paused_at, reason, unpaused_at) on help_requests to tolatino_lectura;
grant select (completed_at, started_at, step, user_id) on onboarding_drafts to tolatino_lectura;
grant select (answered_at, business_id, cancel_reason, cancelled_at, cancelled_by, city_id, confirmed_at, details, done_at, id, kind, mode, pay_mode, scheduled_at, sent_at, status, status_detail, total_cents, updated_at, user_id) on operations to tolatino_lectura;
grant select (app, platform, revoked_at, user_id) on push_tokens to tolatino_lectura;
grant select (app, app_version, device, last_seen_at, platform, user_id) on sessions to tolatino_lectura;
grant select (cities, role, status, user_id) on staff_members to tolatino_lectura;
grant select (created_at, email, home_city_id, id, is_test, lang, status) on users to tolatino_lectura;

commit;
