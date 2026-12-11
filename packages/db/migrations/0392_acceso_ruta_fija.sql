-- 0392 · E5 (decisión BM) · search_path fijo en las funciones que deciden quién pide: acceso_texto (lee lo declarado) y acceso_exigir_sistema /
-- _equipo / _persona (las exigen al empezar las funciones del dueño que escriben). Sin ruta fija, resuelven nombres con la ruta de quien llama
-- (dentro de una función security definer, la de la función; pero llamadas sueltas o desde otra ruta podrían toparse con un objeto homónimo).
-- acceso_es_dueno ya la tiene (0391). Guardián rlsTablasDelicadas (4b); al revés: pruebas/alreves/alrevesRls.cjs.
-- Nota: acceso_texto deja de poder «inlinarse» en las políticas (una función sql con SET no se inlina); es estable y barata (current_setting) y
-- acceso_ve_todo/_usuario/_negocio, que son las que usan las políticas, siguen sin SET.
-- compatible: misma firma y mismo cuerpo; solo cambia la configuración de la función.
-- Vuelta atrás: alter function … reset search_path.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '2min';

alter function acceso_texto() set search_path = pg_catalog, pg_temp;
alter function acceso_exigir_sistema(text) set search_path = public, pg_temp;
alter function acceso_exigir_equipo(uuid, text) set search_path = public, pg_temp;
alter function acceso_exigir_persona(uuid, text) set search_path = public, pg_temp;

commit;
