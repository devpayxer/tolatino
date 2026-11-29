-- 0250 · El barrido de huérfanas del almacén de fotos (29 nov, LAUNCH 9b «Purga 0248: la fila de una foto se da por hecha cuando su lista de llaves
-- está completa, no comprobando el almacén»). Desde la 0248 la lista de llaves de una foto purgada es completa, pero dos casos quedan fuera de lo que
-- una fila puede ver: (a) las filas que el código de la 0246 dio por hechas con la variante del ancho todavía en el almacén (solo el sandbox) y (b) las
-- variantes que guardarVariantes guarda en la carrera con la purga y no logra sacar (su borrado va con .catch). Lo cierra un barrido que LISTA el almacén
-- por prefijo (ListObjectsV2: lib/medios.ts › listarObjetos) y decide cada archivo por las filas, por tandas de llaves contra índices
-- (lib/almacen-huerfanas.ts › barrerHuerfanas, en el barrido central):
--   · su foto viva (una fila de media sin purgar que apunta a ese archivo: la suya o una copia) → se queda; en n/, una fila retenida u oculta por
--     la revisión (rev_llave, en revisión o quitada) no hace viva su copia pública: esa sale, bajo el candado de sus filas (sin esperar: una fila que
--     otro tiene tomada se deja para la pasada siguiente) y solo si su copia privada está entera, del tamaño de la maestra (si no, sin explicar y aviso);
--   · su foto purgada (la fila de su nombre con purged_at, o su fila de media_deletions hecha) y ninguna viva → sale del almacén y se anota;
--   · su fila de media_deletions todavía espera → la saca su purga (sacarAnotadas), no este barrido;
--   · ninguna fila que lo explique → NO se borra (borrar lo desconocido no tiene vuelta atrás): se anota y se avisa a los Admins UNA vez por pasada;
--   · más nuevo que huerfanas_margen_min (puede estar a mitad de una subida) → no se toca.
-- Lo nuevo:
--   (1) media_orphan_passes: una fila por pasada entera por el almacén, con su cursor (el prefijo que recorre y la última llave decidida: start-after,
--       que vale igual en otro proceso o después de un despliegue), sus cifras, la última vuelta y el aviso al equipo. Una sola abierta (índice único
--       parcial). Lo que lee Sistema › Salud son unas pocas filas (sumas por pasada), nunca media_orphans entera.
--   (2) media_orphans: el registro de cada archivo sacado o sin explicar, por su llave (un uuid del almacén: sin datos de la persona; nada que apunte a
--       una cuenta). Estados, nada se borra: sin_explicar → explicada (después apareció su fila viva) o ya_no_esta (la pasada siguiente no lo vio);
--       por_sacar (el almacén no lo dejó sacar: se reintenta al volver a verlo) → sacada.
--   (3) Índices para decidir por tandas sin leer tablas enteras: media por su url SOLO de las filas cuya url no lleva su propio id (las copias de
--       una foto pública: «Repetir evento», la foto de la galería en una novedad; la fila original se lee por su llave primaria, la id del nombre);
--       media_deletions por media_id y por url (la fila de la purga de la foto).
--   (4) Configuración › Retención: huerfanas_tope_vuelta (archivos que revisa cada vuelta) y huerfanas_margen_min (la edad mínima para sacar un archivo).
--   (5) El aviso a los Admins (almacen_sin_explicar), como purga_fotos_atascadas: sin SMS, una vez por pasada, con cuántos archivos.
--   (6) media_deletions.shared_at (revisión de Fable de 415550c): la purga de una cuenta ya no saca del almacén un archivo que otra fila VIVA usa (una
--       copia por url: la foto de la galería del negocio en una novedad de quien se purga); su fila queda hecha con shared_at y Privacidad la cuenta
--       aparte (lib/datos/purgar.ts › archivoEnUso).
-- Lo que esperan las lecturas y las escrituras: las dos tablas son nuevas. El índice parcial de media lee la tabla entera para construirse y toma SHARE
-- sobre media hasta el commit: las escrituras en media esperan su construcción. Medido este índice en la base de pruebas con 2 M de filas (98 % originales,
-- 1 % copias): 1,07 s (las de 0195, 0197 y 0210 eran ~0,3 s). Va primero; los de media_deletions (tabla chica: solo las fotos de las purgas), su
-- columna nula (no la reescribe) y lo demás son de milisegundos.
-- Sin «concurrently» (migracionConTransaccion; la vía fuera de transacción es del fundador, LAUNCH 9o «Índices sobre tablas grandes en producción»).
-- compatible: las tablas, los índices (ninguno único sobre una tabla que la app anterior escribe ni con condición que valide algo), la columna nula de
-- media_deletions, las dos claves de Configuración y la plantilla son nuevos: la app anterior no los lee ni los escribe y sus INSERT y UPDATE de media y
-- media_deletions siguen valiendo. Durante el despliegue la app anterior no barre el almacén y su purga todavía puede sacar un archivo compartido (como
-- antes de esta migración).
-- Idempotente; nada se borra.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

-- (3) Las copias de una foto pública: su url no lleva su propia id (la original sí: n/<su id>.jpg). Primero: es el que lee media entera.
create index if not exists media_url_ajena_idx on media (url) where url like '/medios/%' and strpos(url, id::text) = 0;
create index if not exists media_deletions_media_idx on media_deletions (media_id) where media_id is not null;
create index if not exists media_deletions_url_idx on media_deletions (url);
-- (6) El archivo de una foto purgada que otra fila viva usa: no sale (la fila queda hecha y lo dice).
alter table media_deletions add column if not exists shared_at timestamptz;

-- (1) Las pasadas del barrido, con su cursor.
create table if not exists media_orphan_passes (
  id                bigint generated always as identity primary key,
  started_at        timestamptz not null default now(),
  finished_at       timestamptz,                                          -- recorrió todos los prefijos
  prefix            text not null check (char_length(prefix) between 1 and 120), -- el prefijo que recorre ahora
  after_key         text check (char_length(after_key) <= 1024),           -- el cursor: la última llave decidida (start-after); nula al empezar un prefijo
  seen_n            integer not null default 0 check (seen_n >= 0),        -- archivos revisados en la pasada
  live_n            integer not null default 0 check (live_n >= 0),        -- con su foto viva (se quedan)
  recent_n          integer not null default 0 check (recent_n >= 0),      -- más nuevos que el margen (no se tocan)
  pending_n         integer not null default 0 check (pending_n >= 0),     -- los saca su purga (media_deletions sin hecha)
  removed_n         integer not null default 0 check (removed_n >= 0),     -- sacados del almacén
  removed_bytes     bigint not null default 0 check (removed_bytes >= 0),
  unexplained_n     integer not null default 0 check (unexplained_n >= 0), -- sin explicar que esta pasada vio por primera vez
  failed_n          integer not null default 0 check (failed_n >= 0),      -- el almacén no dejó sacarlos (se reintentan al volver a verlos)
  run_at            timestamptz,                                          -- la última vuelta
  run_seen_n        integer check (run_seen_n >= 0),
  run_removed_n     integer check (run_removed_n >= 0),
  run_unexplained_n integer check (run_unexplained_n >= 0),
  run_ms            integer check (run_ms >= 0),
  alert_at          timestamptz,                                          -- el aviso a los Admins quedó a todos (una vez por pasada)
  alert_n           integer check (alert_n >= 0),                         -- cuántos sin explicar dijo
  check (finished_at is null or finished_at >= started_at),
  check (alert_n is null or alert_at is not null)
);
create unique index if not exists media_orphan_passes_abierta_idx on media_orphan_passes ((true)) where finished_at is null;
-- Las pasadas con algo sin explicar sin su aviso (el barrido lo reintenta mientras no quede a todos).
create index if not exists media_orphan_passes_aviso_idx on media_orphan_passes (id) where unexplained_n > 0 and alert_at is null;

-- (2) Cada archivo sacado o sin explicar.
create table if not exists media_orphans (
  id            bigint generated always as identity primary key,
  key           text not null unique check (char_length(key) between 1 and 1024), -- la llave del almacén (un uuid: sin datos de la persona)
  state         text not null check (state in ('sin_explicar', 'explicada', 'ya_no_esta', 'por_sacar', 'sacada')),
  reason        text not null check (reason in ('purgada', 'cola_hecha', 'oculta', 'sin_fila', 'otra_llave', 'no_es_foto', 'oculta_sin_copia')),
  bytes         bigint check (bytes >= 0),
  object_at     timestamptz,                                              -- su fecha en el almacén (LastModified)
  first_pass_id bigint not null references media_orphan_passes (id),
  last_pass_id  bigint not null references media_orphan_passes (id),
  seen_at       timestamptz not null default now(),
  last_seen_at  timestamptz not null default now(),
  removed_at    timestamptz,                                              -- salió del almacén
  resolved_at   timestamptz,                                              -- una sin explicar que después tuvo su fila viva o ya no estaba
  last_error    text check (char_length(last_error) <= 300),              -- el último error del almacén al sacarlo
  check ((state = 'sacada') = (removed_at is not null)),
  check (state not in ('explicada', 'ya_no_esta') or resolved_at is not null),
  check (state not in ('por_sacar', 'sacada') or reason in ('purgada', 'cola_hecha', 'oculta')),
  check (state <> 'sin_explicar' or reason in ('sin_fila', 'otra_llave', 'no_es_foto', 'oculta_sin_copia'))
);
-- Las sin explicar (Sistema › Salud: cuántas y las últimas; el cierre de la pasada marca las que ya no vio).
create index if not exists media_orphans_sin_explicar_idx on media_orphans (seen_at desc, id) where state = 'sin_explicar';

-- (4) Configuración › Retención.
insert into config_keys (key, min, max, def, unit, section, label, help, editable, bloqueo, edit_in, sort) values
  ('huerfanas_tope_vuelta', 100, 5000, 1000, '{"es":"archivos","en":"files"}', 'retencion', '{"es":"Barrido del almacén · archivos que revisa en cada vuelta","en":"Storage sweep · files checked on each run"}',
    '{"es":"Cada minuto el barrido lee el almacén de fotos por partes y decide cada archivo por su fila: si su foto vive, se queda; si su foto se borró o se purgó, sale; si ninguna fila lo explica, no se toca y se avisa al equipo. Con más, recorre el almacén más rápido y cada vuelta tarda más.","en":"Every minute the sweep reads the photo storage in parts and decides each file by its row: if its photo is live, it stays; if its photo was deleted or purged, it goes; if no row explains it, it is left alone and the team is alerted. With more, it covers the storage faster and each run takes longer."}',
    true, null, null, 911),
  ('huerfanas_margen_min', 60, 10080, 60, '{"es":"minutos","en":"minutes"}', 'retencion', '{"es":"Barrido del almacén · edad mínima para sacar un archivo","en":"Storage sweep · minimum age to remove a file"}',
    '{"es":"El barrido nunca saca un archivo más nuevo que esto: puede estar a mitad de una subida. Una hora como mínimo.","en":"The sweep never removes a file newer than this: it may be in the middle of an upload. One hour at least."}',
    true, null, null, 912)
on conflict (key) do nothing;

-- (5) El aviso a los Admins (como purga_fotos_atascadas: sin SMS). {archivos} va en dos idiomas con su número («1 archivo», «12 archivos»).
insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, biz_pref, title, body) values
  ('almacen_sin_explicar', 'mod', null, false, 'nunca', true, true, 'cliente', null, '{"es":"Alerta: {archivos} del almacén sin ninguna fila","en":"Alert: {archivos} in storage with no row"}',
    '{"es":"El barrido del almacén encontró {archivos} de fotos que ninguna fila explica (ni una foto viva ni una borrada). No se borró ninguno: borrar lo desconocido no tiene vuelta atrás. Míralo en Sistema › Salud.","en":"The storage sweep found {archivos} photo files that no row explains (neither a live photo nor a deleted one). None was deleted: deleting the unknown can’t be undone. See it in System › Health."}')
on conflict (key) do nothing;

commit;
