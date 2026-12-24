-- Seguridad · S-112 · El aviso de una visita cancelada a quien tiene un caso de ayuda abierto: el de siempre, y que su caso sigue. Solo lo recibe esa persona.
begin;
insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, sms_enlace, biz_pref, title, body) values
  ('vis_vendido_caso', 'tx', 'cit', true, 'sin_push', true, false, 'cliente', false, null, '{"es":"Ya no está disponible","en":"No longer available"}', '{"es":"«{item}» ya no está disponible. Tu solicitud {num} quedó cancelada y no es culpa tuya. No se cobró nada. Tu caso de ayuda sigue abierto.","en":"“{item}” is no longer available. Your request {num} was cancelled through no fault of yours. Nothing was charged. Your help case is still open."}')
on conflict (key) do nothing;
commit;
