-- 1279 · 25 dic · Hogar y Auto: el aviso «No lo hacen» ya no promete otros negocios, que quizá no hay. Un texto que el equipo ya editó no se toca. Repetible.
-- compatible: solo un texto, con la misma variable. Vuelta atrás: puede quedarse.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';
update notif_templates set body = '{"es": "{negocio} no hace ese trabajo. Abre tu solicitud y mira qué puedes hacer.", "en": "{negocio} does not do that job. Open your request to see what you can do."}'
 where key = 'preest_no' and edited_by is null and body->>'es' = '{negocio} no hace ese trabajo. Te dejamos otros que sí.';
commit;
