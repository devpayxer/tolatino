-- 0489 · 19 dic · El repaso del borrado de cuenta cuando cambia el mapa de datos.
-- Al borrar la cuenta se quitan también, dentro de operations.details y service_requests.form, las claves con texto de la persona o con dónde vive
-- (packages/db/mapa-de-datos.json, valores «quita:»). Las cuentas ya purgadas antes de ese cambio no vuelven a pasar por la purga (tienen purged_at y
-- su corrida completa): el barrido las repasa por tandas, una cuenta por transacción corta (lib/datos/purgar.ts repasarPurgadas), solo con las reglas
-- del mapa que cambiaron. Esta tabla guarda, por regla (tabla.columna), la huella de lo que la purga escribe (md5 de set_sql y pendiente_sql) y hasta
-- qué cuenta llegó el repaso. Tabla de sistema sin persona ni ciudad (como purge_runs): no guarda datos de nadie, solo el avance del barrido.
-- Nada de esto toca operations: el repaso lo hace la app por filas sueltas (user_id + ctid), nunca un update masivo en la migración.
--
-- compatible: solo crea una tabla nueva; la app anterior no la lee ni la escribe.
-- Vuelta atrás: la app anterior la ignora; puede quedarse. Para quitarla: drop table purga_repaso (sin datos de personas).
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

create table if not exists purga_repaso (
  regla     text primary key check (regla ~ '^[a-z_][a-z0-9_]*\.[a-z_][a-z0-9_]*$'),
  version   text not null check (version ~ '^[0-9a-f]{32}$'),
  desde     uuid,
  hecho_at  timestamptz,
  updated_at timestamptz not null default now()
);

-- La huella de cada regla tal como la deja el mapa ANTERIOR (la semilla del mapa corre después de las migraciones): las reglas que el mapa nuevo
-- cambia quedan con otra huella y son las únicas que el barrido repasa; las demás quedan hechas. La misma fórmula que lib/datos/purgar.ts.
insert into purga_repaso (regla, version, desde, hecho_at)
select tabla || '.' || columna, md5(coalesce(set_sql, '') || '|' || coalesce(pendiente_sql, '')), null, now() from data_map
on conflict (regla) do nothing;

select tolatino_privilegios();
commit;
