-- 0472 · Seguridad · S-01 · El rol de Analítica (tolatino_lectura: Super Admin › Analítica, los reportes programados y el reporte diario, por dbAnalisis();
-- en producción, la réplica) lee SOLO las tablas y vistas que leen sus consultas, no todo el esquema. 0390 le dio select en todas las tablas y en cada
-- tabla nueva (privilegios por defecto); desde aquí:
-- (1) se le quita el select de todo y el privilegio por defecto (una tabla nueva ya no le llega sola);
-- (2) se le da select, tabla por tabla, a la lista viva packages/db/lectura.json (con el motivo de cada una). La lista la saca packages/db/lectura.mjs de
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
  app_error_events, app_error_groups, app_events, audit_entries, business_stats_cache, business_views_daily, businesses, categories,
  change_proposals, cities, class_groups, com_activos_cache, com_analitica_dia_cache, com_canjes_negocio_dia, com_comments, com_posts,
  com_votes, community_profiles, compa_analitica_dia_cache, compa_spend_month, config_keys, contact_taps, content_reports, deploy_releases,
  driver_payouts, estimate_lines, event_formats, evp_analitica_dia_cache, evt_analitica_dia_cache, evt_asistencia_dia_cache, evt_sobreventa,
  evt_ventas_negocio_dia_cache, founder_reports, help_requests, items, layaway_plans, license_kinds, licenses, masked_call_costs,
  metricas_dinero_dia, metricas_pro_dia, metricas_retencion, night_posts, onboarding_drafts, onboarding_drafts_done, operation_events,
  operation_lines, operations, platform_config, property_listings, push_tokens, queue_items, ranks, recommendations, recon_diff_notes,
  recon_diffs, recon_runs, reviews, role_permissions, sanctions, scheduled_reports, search_logs, seed_listings, service_requests, sessions,
  soporte_analitica_dia_cache, staff_members, support_cases, system_jobs, trip_runs, user_days, users, vehicle_listings, waitlist_entries,
  written_totals
  to tolatino_lectura;

commit;
