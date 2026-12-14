-- 0465 · Seguridad · S-12 · La vigilancia del CI del sandbox (Estado del sandbox, Ayuda editada) entra por su token OIDC de GitHub, sin llaves
-- guardadas: lib/tiendas/tuberia.ts › autenticarVigia gasta el jti en ci_oidc_jti y anota cada intento en ci_oidc_log (solo inserción, 0131), con
-- para = 'vigia'. Aquí solo se suma ese valor a las dos listas cerradas; nada más cambia (las llaves, los disparadores y la purga siguen igual).
-- compatible: amplía un check; la app anterior nunca escribe 'vigia'. Vuelta atrás: los dos checks sin 'vigia' (falla si ya hay filas 'vigia':
-- esas se quedan, la auditoría no se borra).
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

alter table ci_oidc_jti drop constraint if exists ci_oidc_jti_para_check;
alter table ci_oidc_jti add constraint ci_oidc_jti_para_check check (para in ('llaves', 'build', 'archivo', 'vigia'));
alter table ci_oidc_log drop constraint if exists ci_oidc_log_para_check;
alter table ci_oidc_log add constraint ci_oidc_log_para_check check (para in ('llaves', 'build', 'archivo', 'vigia'));

commit;
