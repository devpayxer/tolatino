-- 0248 · La purga a los 30 días: lo que dejó la cuarta revisión de Fable de la 0246 (29 nov, LAUNCH 9b «Fusión 0246: lo que dejó la cuarta revisión
-- de Fable»). Las fotos de una cuenta purgada salen del almacén después del commit, anotadas en media_deletions (0246); el barrido reintenta las que fallan.
--   (M1) El ancho de la maestra en su fila antes de borrarla: media_deletions.w ya existía (0246) y ahora lib/datos/purgar.ts lo escribe (fotosFuera →
--        sacarAnotadas) cuando la fila no lo sabía y lo leyó de la maestra, ANTES de borrarla. Antes, si un intento borraba la maestra y fallaba antes de
--        terminar con sus variantes, el reintento ya no la encontraba y la variante de ese ancho quedaba en el almacén con la fila hecha. Aquí no hay
--        nada de la base: solo se dice.
--   (M2) La alerta al equipo por la foto que no sale. La purga queda completa aunque una foto no haya salido (lo que el mapa borra ya se borró) y la foto
--        se reintentaba sin fin. Ahora, cuando pasa de purga_foto_alerta_intentos intentos (Configuración › Retención, 10 de fábrica), el barrido de la
--        purga avisa a los Admins UNA vez por foto (purga_foto_atascada, con el enlace a Usuarios 360° › Privacidad de su cuenta) y anota alerted_at;
--        cuando sale (done_at), la alerta se cierra sola, se les avisa una vez (purga_foto_salio) y se anota alert_closed_at. Nada se borra: son estados.
--        media_deletions_alerta_idx: las alertadas sin cerrar (el barrido las busca cada minuto sin leer toda la tabla, que crece con cada purga).
-- Sin datos de la persona: la alerta dice cuántos intentos y el último error del almacén (llaves uuid); la cuenta va en el enlace (su id).
-- Lo que esperan las lecturas y las escrituras: media_deletions es de la 0246 y chica (solo las fotos de las purgas): las dos columnas nulas no la
-- reescriben, el check la recorre en un instante y el índice parcial nace vacío. Con el tope de migracionConTope.
-- compatible: las dos columnas son nuevas y nulas y la app anterior no las lee ni las escribe (sus INSERT y UPDATE de media_deletions siguen valiendo),
-- así que el check (que solo mira esas dos columnas y done_at) no puede rechazar nada suyo; la clave de Configuración y las dos plantillas son nuevas y la
-- app anterior no las usa. Durante el despliegue la app anterior sigue sin guardar el ancho (su reintento puede dejar la variante, como antes) y sin avisar.
-- Idempotente; nada se borra.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

-- (M2) La alerta de la foto que no sale, en su fila.
alter table media_deletions add column if not exists alerted_at timestamptz;       -- se avisó al equipo: pasó de purga_foto_alerta_intentos intentos (una vez)
alter table media_deletions add column if not exists alert_closed_at timestamptz;  -- la alerta se cerró sola: la foto salió y se avisó (una vez)
alter table media_deletions drop constraint if exists media_deletions_alerta_check;
alter table media_deletions add constraint media_deletions_alerta_check check (alert_closed_at is null or (alerted_at is not null and done_at is not null));
create index if not exists media_deletions_alerta_idx on media_deletions (id) where alerted_at is not null and alert_closed_at is null;

-- Configuración › Retención: desde cuántos intentos fallidos una foto avisa al equipo.
insert into config_keys (key, min, max, def, unit, section, label, help, editable, bloqueo, edit_in, sort) values
  ('purga_foto_alerta_intentos', 3, 100, 10, '{"es":"intentos","en":"attempts"}', 'retencion', '{"es":"Borrado a los 30 días · alerta por una foto que no sale del almacén","en":"Deletion after 30 days · alert for a photo that won’t leave storage"}',
    '{"es":"Una foto de una cuenta purgada que falla tantas veces al salir del almacén avisa a los Admins, una vez; la alerta se cierra sola cuando sale. Cada intento espera 5 minutos más que el anterior, hasta una hora: 10 intentos son unas 4 h 35 min.","en":"A photo from a purged account that fails this many times to leave storage alerts the Admins, once; the alert closes on its own when it leaves. Each attempt waits 5 minutes longer than the previous one, up to an hour: 10 attempts are about 4 h 35 min."}',
    true, null, null, 910)
on conflict (key) do nothing;

-- Los avisos al equipo (como llave_vence: sin SMS, a los Admins activos).
insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, biz_pref, title, body) values
  ('purga_foto_atascada', 'mod', null, false, 'nunca', true, true, 'cliente', null, '{"es":"Una foto de una cuenta borrada no sale del almacén","en":"A photo from a deleted account won’t leave storage"}',
    '{"es":"Lleva {intentos} intentos fallidos después del borrado a los 30 días. Último error: {error}. El barrido la sigue reintentando y la alerta se cierra sola cuando salga. Míralo en Usuarios 360° › Privacidad.","en":"It has failed {intentos} times to leave after the 30-day deletion. Last error: {error}. The sweep keeps retrying and the alert closes on its own when it leaves. See it in Users 360° › Privacy."}'),
  ('purga_foto_salio', 'mod', null, false, 'nunca', true, true, 'cliente', null, '{"es":"La foto que no salía ya salió del almacén","en":"The photo that wouldn’t leave storage is gone"}',
    '{"es":"La foto de la cuenta borrada salió después de {intentos} intentos fallidos y su alerta se cerró sola. No hay nada que hacer.","en":"The deleted account’s photo left after {intentos} failed attempts and its alert closed on its own. Nothing to do."}')
on conflict (key) do nothing;

commit;
