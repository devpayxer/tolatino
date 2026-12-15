-- Semilla de pruebas · 0000 · Seguridad · S-04 · La PRIMERA semilla marca la base como el sandbox: platform_config «entorno» = «pruebas» (la misma fila
-- que 0053; las dos idempotentes). packages/db/migrar.sh --semilla-pruebas solo corre contra una base con esta marca o recién migrada y vacía: si una
-- semilla falla a mitad, la vuelta siguiente encuentra la marca y sigue. Producción nunca corre esta semilla (guardián semilla). Nada se borra.
begin;
insert into platform_config (key, value, note, updated_by) values
  ('entorno', '"pruebas"'::jsonb, 'Esta base es el sandbox (semilla de pruebas 0000 y 0053). En producción esta fila no existe.', 'semilla')
on conflict (key) do update set value = excluded.value, note = excluded.note, updated_at = now(), updated_by = excluded.updated_by;
commit;
