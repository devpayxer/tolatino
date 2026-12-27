-- 0627 · 24 dic · «El restaurante canceló tu mesa» dice el motivo. La plantilla rsv_biz_cx nace en 0615 y en 0866 con textos distintos y gana la que corrió primero: donde ganó 0615, el aviso
-- salía sin el motivo que eligió el restaurante. Se iguala al de 0866, solo si sigue siendo el texto de fábrica de 0615.
-- Idempotente. Volver atrás: ninguna hace falta (la app ya manda el motivo).
begin;
set local lock_timeout = '10s';
update notif_templates set body = '{"es": "{negocio} canceló tu mesa del {dia} a las {hora}: {motivo} No hay cargo. En tu reservación hay otras mesas.", "en": "{negocio} cancelled your {dia} table at {hora}: {motivo} There is no charge. Your reservation shows other tables."}'::jsonb
 where key = 'rsv_biz_cx' and edited_by is null and body->>'es' = '{negocio} canceló tu mesa del {dia} a las {hora}. Ábrela para ver el motivo.';
commit;
