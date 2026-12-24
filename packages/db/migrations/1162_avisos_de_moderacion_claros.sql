-- 1162 · 23 dic · Moderación (ADM-4 y ADM-2) · Dos cosas en los avisos:
--   · sancion_levantada: el equipo levantó una sanción que la persona no había apelado. SMS de respaldo como mod_sancion (0147); la app solo lo pide si no podía entrar.
--   · com_autohide y com_cm_autohide decían dos veces que quedó oculta mientras se revisa (la plantilla y su motivo fijo): ahora una. Solo si el texto sigue como venía.
--
-- compatible: un aviso nuevo que la app anterior no usa y dos textos que también le sirven (el motivo que manda de más se ignora). Vuelta atrás: se editan en Super Admin › Notificaciones. Repetible.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, sms_enlace, biz_pref, title, body) values
  ('sancion_levantada', 'mod', null, true, 'sin_push', true, true, 'cliente', false, null, '{"es":"Levantamos tu sanción","en":"We lifted your sanction"}',
    '{"es":"Ya no tiene efecto ({sancion}). {motivo}","en":"It no longer applies ({sancion}). {motivo}"}')
on conflict (key) do nothing;

update notif_templates set body = '{"es":"Varios vecinos la reportaron. Queda oculta mientras una persona de To''Latino la revisa. Puedes apelar.","en":"Several neighbors reported it. It stays hidden while a person from To''Latino reviews it. You can appeal."}'
 where key = 'com_autohide' and body->>'es' = 'Varios vecinos la reportaron y quedó oculta mientras la revisamos: {motivo}. Puedes apelar.' and body->>'en' = 'Several neighbors reported it and it is hidden while we review it: {motivo}. You can appeal.';
update notif_templates set body = '{"es":"Varios vecinos lo reportaron. Queda oculto mientras una persona de To''Latino lo revisa. Puedes apelar.","en":"Several neighbors reported it. It stays hidden while a person from To''Latino reviews it. You can appeal."}'
 where key = 'com_cm_autohide' and body->>'es' = 'Varios vecinos lo reportaron y quedó oculto mientras lo revisamos: {motivo}. Puedes apelar.' and body->>'en' = 'Several neighbors reported it and it is hidden while we review it: {motivo}. You can appeal.';
commit;
