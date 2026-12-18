-- 0483 · 18 dic · Avisos de la Comunidad como los de Facebook, Instagram y Nextdoor (fundador: «necesito algo que funcione profesional: cómo recibe
-- el usuario las notificaciones si alguien le responde un post, un like, comentarios»).
--   · Agrupados: «Ana y 3 más comentaron tu publicación». Un solo aviso vivo por publicación (o comentario) y tipo: el nuevo toma el lugar del
--     anterior mientras la persona no lo haya leído (el anterior queda «leído» y con merged_into = el nuevo: no sale en la campana ni cuenta, y nada
--     se borra). notifications.group_key dice de qué grupo es; actor_ids, quiénes van (el último primero, hasta 50); la búsqueda del grupo vivo va por
--     el índice de los sin leer de la persona (notifications_unread_idx, 0032): sin índice nuevo sobre la tabla grande.
--   · Visto y leído, como Facebook: abrir la campana apaga el número (seen_at) y cada aviso sigue marcado «Nueva» hasta que se toca (read_at) o se
--     pulsa «Marcar todo como leído».
--   · Me gusta: com_react (un voto a favor en tu publicación o tu comentario), agrupado y sin un push por cada uno.
--   · Interruptores por tipo en Mi cuenta › Avisos (users.notif_prefs): comentarios (comcm), respuestas y menciones (comrs), Me gusta y votos (comrx)
--     y «al teléfono» para toda la Comunidad (compush). Quien ya había apagado «Respuestas y votos» (com) los tiene apagados también.
--   · Tope de push de la Comunidad por persona y hora (Configuración › Comunidad › com_push_hora): pasado, el aviso queda solo en la campana.
--   · En vivo: notifications_vivo avisa por el canal «avisos» SOLO el id de la persona (nunca el texto) cuando le llega un aviso o cambia lo leído o
--     visto; /api/avisos/vivo le manda a su campana el número nuevo (lo vuelve a contar el servidor).
-- Ningún aviso de la Comunidad va por SMS (avisoComunidadSinSms).
--
-- compatible: columnas nuevas sin valor de fábrica ni restricciones (la app anterior no las lee ni las escribe); plantillas y claves nuevas que la app
-- anterior no usa; las plantillas existentes cambian su texto y su interruptor (la app anterior pasa {nombre} y {texto}, que siguen; {quien} y {accion}
-- quedan con su llave escrita solo en un aviso de la app anterior durante el despliegue) y el disparador nuevo solo avisa (pg_notify, sin escribir).
-- Vuelta atrás: drop trigger notifications_vivo y notifications_vivo_cambio (lo demás lo ignora la app anterior).
begin;
set local lock_timeout = '5s';
set local statement_timeout = '2min';

alter table notifications add column if not exists group_key text;
alter table notifications add column if not exists merged_into bigint;
alter table notifications add column if not exists actor_ids uuid[];
alter table notifications add column if not exists seen_at timestamptz;

-- Las plantillas: el texto lleva {quien} («Ana», «Ana y Luis», «Ana y 3 más») y {accion} (singular o plural, en el idioma de quien lo recibe).
insert into notif_templates (key, grp, pref, sms, title, body, app) values
  ('com_react', 'tx', 'comrx', false, '{"es":"Les gustó lo que publicaste","en":"People liked your post"}', '{"es":"A {quien} {accion} tu {que}: «{texto}»","en":"{quien} liked your {que}: «{texto}»"}', 'cliente')
on conflict (key) do nothing;
update notif_templates set grp = 'community' where key = 'com_react' and grp <> 'community';   -- como las demás de la Comunidad (0105)
update notif_templates set pref = 'comcm', title = '{"es":"Comentaron tu publicación","en":"New comments on your post"}',
       body = '{"es":"{quien} {accion} tu publicación: «{texto}»","en":"{quien} commented on your post: «{texto}»"}' where key = 'com_comment';
update notif_templates set pref = 'comrs', title = '{"es":"Te respondieron","en":"New replies"}',
       body = '{"es":"{quien} {accion} tu comentario: «{texto}»","en":"{quien} replied to your comment: «{texto}»"}' where key = 'com_reply';
update notif_templates set pref = 'comrs' where key = 'com_mention';
update notif_templates set pref = 'comrx' where key = 'com_votes_10';

-- Quien apagó «Respuestas y votos» (com) antes de que hubiera un interruptor por tipo los sigue teniendo apagados.
update users set notif_prefs = notif_prefs || '{"comcm": false, "comrs": false, "comrx": false}'::jsonb
 where notif_prefs ->> 'com' = 'false' and not (notif_prefs ? 'comcm');

insert into config_keys (key, min, max, def, unit, section, label, help, editable, bloqueo, edit_in, sort) values
  ('com_push_hora', 1, 60, 8, '{"es":"por hora","en":"per hour"}', 'comunidad', '{"es":"Avisos al teléfono de la Comunidad por persona","en":"Community phone notifications per person"}',
    '{"es":"Cuántos avisos de la Comunidad (comentarios, respuestas, menciones, Me gusta) le llegan al teléfono a una persona en una hora. Pasado, quedan solo en la campana. Los Me gusta nunca dan un aviso al teléfono por cada uno: solo el primero de cada publicación o comentario.","en":"How many Community notifications (comments, replies, mentions, likes) reach a person''s phone in one hour. Past that, they stay in the bell only. Likes never send one phone notification each: only the first one for each post or comment."}',
    true, null, null, 24)
on conflict (key) do update set min = excluded.min, max = excluded.max, def = excluded.def, unit = excluded.unit, section = excluded.section, label = excluded.label,
  help = excluded.help, editable = excluded.editable, bloqueo = excluded.bloqueo, edit_in = excluded.edit_in, sort = excluded.sort;

-- La campana en vivo: solo quién (nunca el texto). pg_notify junta los iguales de una misma transacción (marcar todo leído = un aviso).
create or replace function notifications_vivo() returns trigger language plpgsql as $$
begin
  perform pg_notify('avisos', new.user_id::text);
  return null;
end $$;
drop trigger if exists notifications_vivo on notifications;
drop trigger if exists notifications_vivo_cambio on notifications;
-- Solo al llegar uno nuevo o cuando de verdad cambia lo leído o lo visto (un update que deja el mismo valor no avisa).
create trigger notifications_vivo after insert on notifications for each row execute function notifications_vivo();
create trigger notifications_vivo_cambio after update of read_at, seen_at on notifications for each row
  when (old.read_at is distinct from new.read_at or old.seen_at is distinct from new.seen_at) execute function notifications_vivo();

select tolatino_privilegios();

commit;
