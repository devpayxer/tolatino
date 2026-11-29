-- 0248 · La purga a los 30 días: lo que dejó la cuarta revisión de Fable de la 0246 (29 nov, LAUNCH 9b «Fusión 0246: lo que dejó la cuarta revisión
-- de Fable»). Las fotos de una cuenta purgada salen del almacén después del commit, anotadas en media_deletions (0246); el barrido reintenta las que fallan.
--   (M1) El ancho de la maestra en su fila antes de borrarla: media_deletions.w ya existía (0246) y ahora lib/datos/purgar.ts lo escribe (fotosFuera →
--        sacarAnotadas) cuando la fila no lo sabía y lo leyó de la maestra, ANTES de borrarla. Antes, si un intento borraba la maestra y fallaba antes de
--        terminar con sus variantes, el reintento ya no la encontraba y la variante de ese ancho quedaba en el almacén con la fila hecha. Aquí no hay
--        nada de la base: solo se dice.
--   (M2) La alerta al equipo por las fotos que no salen. La purga queda completa aunque una foto no haya salido (lo que el mapa borra ya se borró) y la
--        foto se reintentaba sin fin. Ahora, cuando una foto pasa de purga_foto_alerta_intentos intentos (Configuración › Retención, 10 de fábrica), el
--        barrido de la purga la liga a la alerta ABIERTA de su corrida (media_deletion_alerts: una sola abierta por corrida, la crea si no hay;
--        media_deletions.alert_id) y avisa a los Admins UNA vez por alerta, no por foto (purga_fotos_atascadas, con cuántas fotos y el enlace a Usuarios
--        360° › Privacidad de su cuenta): con el almacén caído y una cuenta de 800 fotos es un aviso, no 800. Las que se atascan después mientras la
--        alerta sigue abierta se le suman sin otro aviso. Cuando sale la última, la alerta se cierra sola (closed_at) con un solo aviso (purga_fotos_salieron;
--        si nunca se pudo avisar, se cierra sin él). notified_at y close_notified_at se ponen solo cuando el aviso quedó a todos los Admins activos (sin
--        ninguno, no se ponen y se reintenta). Nada se borra: son estados.
--        Por corrida (y no por cuenta) para no tener otra columna que apunte a una persona: la cuenta sale de su corrida (purge_runs.user_id).
--        Índices: la abierta de cada corrida (único parcial), las cerradas sin su aviso de cierre (parcial) y las fotos pendientes de cada alerta (parcial).
-- Sin datos de la persona en el aviso: dice cuántas fotos, desde cuántos intentos y el CÓDIGO del último error del almacén («almacenamiento 503»), nunca
-- el texto de su respuesta (lib/medios.ts guarda hasta 200 caracteres del cuerpo, que pueden traer la llave del objeto). El texto completo solo lo ve el
-- equipo en Usuarios 360° › Privacidad; la cuenta va en el enlace (su id).
-- Lo que esperan las lecturas y las escrituras: media_deletion_alerts es nueva; media_deletions es de la 0246 y chica (solo las fotos de las purgas): la
-- columna nula no la reescribe y su índice parcial nace vacío. Con el tope de migracionConTope.
-- compatible: la tabla es nueva y la columna alert_id es nueva y nula: la app anterior no las lee ni las escribe (sus INSERT y UPDATE de media_deletions
-- siguen valiendo); la clave de Configuración y las dos plantillas son nuevas y la app anterior no las usa. Durante el despliegue la app anterior sigue
-- sin guardar el ancho (su reintento puede dejar la variante, como antes) y sin avisar.
-- Idempotente; nada se borra.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

-- (M2) La alerta de las fotos que no salen, una por corrida.
create table if not exists media_deletion_alerts (
  id                bigint generated always as identity primary key,
  run_id            bigint not null references purge_runs (id),   -- la corrida de la purga (su cuenta: la vencida o una fusionada)
  opened_at         timestamptz not null default now(),
  media_n           integer check (media_n >= 0),                 -- cuántas fotos atascadas dijo el aviso
  notified_at       timestamptz,                                  -- el aviso quedó a todos los Admins activos (una vez)
  closed_at         timestamptz,                                  -- salió la última foto: se cerró sola
  close_notified_at timestamptz,                                  -- el aviso de cierre quedó (o no hacía falta: nunca se avisó)
  check (closed_at is null or closed_at >= opened_at),
  check (close_notified_at is null or closed_at is not null),
  check (media_n is null or notified_at is not null)
);
create unique index if not exists media_deletion_alerts_abierta_idx on media_deletion_alerts (run_id) where closed_at is null;
create index if not exists media_deletion_alerts_cierre_idx on media_deletion_alerts (id) where closed_at is not null and close_notified_at is null;
alter table media_deletions add column if not exists alert_id bigint references media_deletion_alerts (id);  -- la alerta a la que se sumó (pasó de los intentos)
create index if not exists media_deletions_alerta_idx on media_deletions (alert_id) where done_at is null;

-- Configuración › Retención: desde cuántos intentos fallidos una foto entra en la alerta al equipo.
insert into config_keys (key, min, max, def, unit, section, label, help, editable, bloqueo, edit_in, sort) values
  ('purga_foto_alerta_intentos', 3, 100, 10, '{"es":"intentos","en":"attempts"}', 'retencion', '{"es":"Borrado a los 30 días · alerta por una foto que no sale del almacén","en":"Deletion after 30 days · alert for a photo that won’t leave storage"}',
    '{"es":"Una foto de una cuenta purgada que falla tantas veces al salir del almacén avisa a los Admins: un aviso por purga, no por foto; la alerta se cierra sola cuando sale la última. Cada intento espera 5 minutos más que el anterior, hasta una hora: 10 intentos son unas 4 h 35 min.","en":"A photo from a purged account that fails this many times to leave storage alerts the Admins: one notice per purge, not per photo; the alert closes on its own when the last one leaves. Each attempt waits 5 minutes longer than the previous one, up to an hour: 10 attempts are about 4 h 35 min."}',
    true, null, null, 910)
on conflict (key) do nothing;

-- Los avisos al equipo (como llave_vence: sin SMS, a los Admins activos). {fotos} va en dos idiomas con su número («1 foto», «800 fotos»).
insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, biz_pref, title, body) values
  ('purga_fotos_atascadas', 'mod', null, false, 'nunca', true, true, 'cliente', null, '{"es":"Alerta: {fotos} sin salir del almacén","en":"Alert: {fotos} not leaving storage"}',
    '{"es":"Una cuenta borrada tiene {fotos} sin salir del almacén después de {intentos} intentos o más (último error: {error}). El barrido sigue reintentando y la alerta se cierra sola cuando no quede ninguna. Míralo en Usuarios 360° › Privacidad.","en":"A deleted account has {fotos} not leaving storage after {intentos} or more attempts (last error: {error}). The sweep keeps retrying and the alert closes on its own when none is left. See it in Users 360° › Privacy."}'),
  ('purga_fotos_salieron', 'mod', null, false, 'nunca', true, true, 'cliente', null, '{"es":"Alerta cerrada: {fotos} ya fuera del almacén","en":"Alert closed: {fotos} out of storage"}',
    '{"es":"Ya no queda en el almacén ninguna de las fotos de esa cuenta borrada ({fotos} en total) y la alerta se cerró sola. No hay nada que hacer.","en":"None of that deleted account’s photos is left in storage ({fotos} in total) and the alert closed on its own. Nothing to do."}')
on conflict (key) do nothing;

commit;
