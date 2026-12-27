-- Doctores · DO-2 (IF): los idiomas de la consulta son los que dice el consultorio. Antes la fila nacía con español e inglés de fábrica, y con eso salía en el
-- filtro «Habla español» sin haberlo dicho nadie. Vacío = todavía no lo dijo (la página dice «Pregunta en recepción»).
-- compatible: la app anterior siempre escribe al menos uno, y eso sigue valiendo. No cambia ninguna fila. Repetible.
-- Vuelta atrás: alter column langs set default '{es,en}' y el check de antes (cardinality(langs) >= 1), con las filas vacías puestas antes en '{es,en}'.
begin;
set local lock_timeout = '5s';
alter table health_settings alter column langs set default '{}';
alter table health_settings drop constraint if exists health_settings_langs_check;
alter table health_settings add constraint health_settings_langs_check check (langs <@ array['es', 'en', 'pt', 'ht']::text[]) not valid;
alter table health_settings validate constraint health_settings_langs_check;
commit;
