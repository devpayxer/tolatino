-- 1238 · Seguridad · S-58 (23 dic, carril Confianza). licencia_vale() (1234) corre como quien la llama y Analítica (rol tolatino_lectura) la usa para contar las licencias
-- vigentes: necesita leer de la ficha de licor solo la licencia, su ciudad, su fecha y si está verificada. Lista: packages/db/lectura.json (guardián lecturaSoloAnalitica).
-- compatible: solo agrega un permiso de lectura por columnas.
-- Vuelta atrás: revoke select (license_id, city_id, verified_at, expires_on) on alcohol_licenses from tolatino_lectura;
begin;
grant select (license_id, city_id, verified_at, expires_on) on alcohol_licenses to tolatino_lectura;
commit;
