-- 1077 · Doctores · DO-2 (IF): la edad mínima de un servicio ya se exige. Hay 16 sugeridos para mayores de 18 (medicina estética, sueros, urología) y la base no deja encender el
-- catálogo de una categoría mientras su motor no la pida (0535, catalog_age_ready). La pide enviarCitaSalud (apps/web/lib/citas-salud.ts) con edadMinima, la única puerta.
-- compatible: una fila nueva. No enciende la categoría. Repetible. Vuelta atrás: borrar la fila.
begin;
set local lock_timeout = '5s';
insert into catalog_age_ready (category_id) values ('NEG-SALUD') on conflict (category_id) do nothing;
commit;
