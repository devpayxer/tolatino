-- Doctores (S-77, IF): los avisos de una cita dicen que hay algo que decidir, no que es por el seguro. La razón se ve al abrir la cita.
-- compatible: mismas claves y mismos datos ({horas}, {dia}, {hora}). Repetible: solo cambia las que todavía nombran el seguro. Vuelta atrás: los textos de 0058 y 0149.
begin;
set local lock_timeout = '5s';
update notif_templates set body = '{"es":"Tu cita necesita una decisión tuya. Tu hora sigue guardada {horas}: elige en la app qué hacer.","en":"Your visit needs a decision from you. Your time is held {hours}: choose what to do in the app."}'::jsonb
 where key = 'sal_cita_seg' and body::text ~* '(seguro|insurance)';
update notif_templates set title = '{"es":"Cita confirmada","en":"Visit confirmed"}'::jsonb,
       body = '{"es":"El paciente de la cita del {dia} a las {hora} ya decidió. La cita quedó confirmada.","en":"The patient for {dia} at {hora} has decided. The visit is confirmed."}'::jsonb
 where key = 'biz_sal_seg_ok' and (title::text || body::text) ~* '(seguro|uninsured)';
commit;
