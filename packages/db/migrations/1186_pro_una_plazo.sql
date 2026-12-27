-- 1186 · 24 dic · Profesionales · El aviso al negocio de una cita que se hace de una vez dice hasta cuándo contesta, como el de la consulta (0599).
--
-- compatible: rellena un texto que la app anterior no lee. Repetible; no toca lo que el equipo ya editó.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';
update notif_templates set body_plazo = '{"es":"{cliente} pide una cita el {dia} a las {hora}{con}. Contesta antes de {vence}.","en":"{cliente} asks for an appointment on {dia} at {hora}{con}. Reply before {vence}."}' where key = 'biz_pro_una_cita' and edited_by is null;
commit;
