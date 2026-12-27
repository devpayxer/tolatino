-- 0615 · 24 dic · CIT-3, pieza 3 (docs/diseno/plan/cierre-con-citas.md) · El restaurante elige otro día y hora para una mesa, o cancela una confirmada.
--   Solo los avisos: a la persona, que le proponen otra hora (en su solicitud o en su reservación confirmada), que la retiraron o que el restaurante canceló; al restaurante,
--   que la persona aceptó, no aceptó o no contestó. El motivo escrito a mano no va en el aviso: se ve en la reservación. Una mesa no lleva dinero: ninguno habla de cobros.
-- El motor: apps/web/lib/reservas.ts.
--
-- compatible: solo filas nuevas de avisos; la app anterior no las lee. Repetible.
-- Vuelta atrás: ninguna hace falta; las filas pueden quedarse.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, sms_enlace, biz_pref, title, body) values
  ('rsv_otra', 'tx', 'cit', true, 'sin_push', true, false, 'cliente', false, null, '{"es":"Te proponen otra hora","en":"Another time proposed"}',
    '{"es":"{negocio} no puede el {dia} a las {hora}. Te propone el {alt}. Contesta antes de las {hasta}; si no, la solicitud se cierra.","en":"{negocio} cannot do {dia} at {hora}. They propose {alt}. Reply before {hasta}; otherwise the request closes."}'),
  ('rsv_prop', 'tx', 'cit', true, 'sin_push', true, false, 'cliente', false, null, '{"es":"Te proponen otra hora","en":"Another time proposed"}',
    '{"es":"{negocio} te propone el {alt} en lugar del {dia} a las {hora}. Contesta antes de las {hasta}; si no, tu mesa sigue igual.","en":"{negocio} proposes {alt} instead of {dia} at {hora}. Reply before {hasta}; otherwise your table stays the same."}'),
  ('rsv_prop_ret', 'tx', 'cit', true, 'sin_push', true, false, 'cliente', false, null, '{"es":"Tu mesa sigue a su hora","en":"Your table keeps its time"}',
    '{"es":"{negocio} retiró la otra hora que te propuso. Tu mesa sigue el {dia} a las {hora}. No tienes que contestar nada.","en":"{negocio} withdrew the other time it proposed. Your table stays on {dia} at {hora}. You do not need to reply."}'),
  ('rsv_biz_cx', 'tx', 'cit', true, 'sin_push', true, false, 'cliente', false, null, '{"es":"El restaurante canceló tu mesa","en":"The restaurant cancelled your table"}',
    '{"es":"{negocio} canceló tu mesa del {dia} a las {hora}. Ábrela para ver el motivo.","en":"{negocio} cancelled your table on {dia} at {hora}. Open it to see the reason."}'),
  ('biz_rsv_prop_ok', 'biz', null, false, 'nunca', true, false, 'negocio', false, 'reservas', '{"es":"Aceptó la otra hora","en":"New time accepted"}',
    '{"es":"{cliente} aceptó la hora que propusiste. Su mesa {num} queda el {dia} a las {hora}.","en":"{cliente} accepted the time you proposed. Table {num} is now on {dia} at {hora}."}'),
  ('biz_rsv_prop_no', 'biz', null, false, 'nunca', true, false, 'negocio', false, 'reservas', '{"es":"No aceptó la otra hora","en":"New time declined"}',
    '{"es":"{cliente} no aceptó la hora que propusiste. Su mesa {num} sigue el {dia} a las {hora}.","en":"{cliente} declined the time you proposed. Table {num} stays on {dia} at {hora}."}'),
  ('biz_rsv_prop_fin', 'biz', null, false, 'nunca', true, false, 'negocio', false, 'reservas', '{"es":"No contestó la otra hora","en":"No reply to the new time"}',
    '{"es":"{cliente} no contestó la hora que propusiste. Su mesa {num} sigue el {dia} a las {hora}.","en":"{cliente} did not reply to the time you proposed. Table {num} stays on {dia} at {hora}."}')
on conflict (key) do nothing;
commit;
