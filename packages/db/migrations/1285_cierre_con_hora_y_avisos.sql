-- 1285 · 24 dic · C-11a (lo que encontró Revisión) · La hora de «Cerrar por hoy» (a quien ya se llamó de la fila se le deja media hora desde ahí) y dos avisos: «Nueva reservación» y no
-- prometer otras mesas que quizá no hay. Un texto que el equipo ya editó no se toca. Repetible.
-- compatible: columna nueva que la app anterior no lee; con sus textos de antes dice «pedido de Ana» en vez de «Nuevo pedido de Ana» unos minutos.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';
alter table businesses add column if not exists closed_on_at timestamptz;
comment on column businesses.closed_on_at is 'Cuándo tocó «Cerrar por hoy» (closed_on guarda solo la fecha). Lo escribe lib/cerrar-hoy.ts.';
update notif_templates set body = '{"es": "{tipo} de {cliente}. Responde en {min} minutos.", "en": "{tipo} from {cliente}. Reply within {min} minutes."}'
 where key = 'biz_req' and edited_by is null and body->>'es' = 'Nuevo {tipo} de {cliente}. Responde en {min} minutos.';
update notif_templates set body_plazo = '{"es": "{tipo} de {cliente}. Contesta antes de {vence}.", "en": "{tipo} from {cliente}. Reply before {vence}."}'
 where key = 'biz_req' and edited_by is null and body_plazo->>'es' = 'Nuevo {tipo} de {cliente}. Contesta antes de {vence}.';
update notif_templates set body = '{"es": "{negocio} canceló tu mesa del {dia} a las {hora}: {motivo} No hay cargo. Puedes buscar otra mesa en la app.", "en": "{negocio} cancelled your {dia} table at {hora}: {motivo} There is no charge. You can look for another table in the app."}'
 where key = 'rsv_biz_cx' and edited_by is null and body->>'es' like '%En tu reservación hay otras mesas.';
commit;
