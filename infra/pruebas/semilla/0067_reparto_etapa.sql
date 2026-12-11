-- Semilla de pruebas · 9dd-5 · SOLO SANDBOX (regla 13). La segunda etapa del reparto (repartidor independiente de To'Latino, Envíos y Mandao) está APAGADA en
-- producción con platform_config «reparto_etapa» = 1 (migración 0410: ni se enciende ni se puede encender). El sandbox y las pruebas la abren (= 2) para seguir
-- probando lo de 9w con sus interruptores, como hasta hoy (como «entorno» = «pruebas», semilla 0053). Producción nunca corre esta semilla. La prueba etapa1 la
-- baja a 1 en su turno y la deja como estaba. Esta semilla NO enciende ningún interruptor: solo deja que se puedan encender. Solo si la base dice que es de pruebas (platform_config «entorno» = «pruebas», semilla 0053): en otra base no hace nada. Idempotente. Nada se borra.
begin;
insert into platform_config (key, value, note, updated_by)
  select 'reparto_etapa', '2'::jsonb, 'Esta base es el sandbox: la segunda etapa del reparto se puede encender para probar (semilla de pruebas 0067). En producción vale 1.', 'semilla'
  where exists (select 1 from platform_config where key = 'entorno' and value = '"pruebas"'::jsonb)
on conflict (key) do update set value = excluded.value, note = excluded.note, updated_at = now(), updated_by = excluded.updated_by;
commit;
