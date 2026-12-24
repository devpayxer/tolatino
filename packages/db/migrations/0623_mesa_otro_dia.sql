-- 0623 · 24 dic · El restaurante propone otro DÍA (o otra hora) para una mesa confirmada o para una solicitud: los avisos dicen el día, la hora y hasta cuándo se contesta.
--   Las plantillas rsv_prop y biz_rsv_prop_* nacen en 0615 y en 0867 con textos distintos: gana la que corrió primero en cada base. Aquí quedan iguales en todas (el texto de 0615, que trae el
--   día y el plazo). Se reemplaza solo el texto de fábrica de 0867: el que se haya cambiado a mano en el Super Admin no se toca. rsv_otra (la de una solicitud) solo está en 0615; se asegura que exista.
-- El motor: apps/web/lib/reservas.ts (rsvProponer) y apps/web/lib/avisos.ts (avisarMesa llena {alt} y {hasta}).
--
-- compatible: solo filas de avisos (textos); ninguna tabla ni columna cambia. Repetible. En una base nueva corre antes que 0867, que ya no las cambia (on conflict do nothing).
-- Vuelta atrás: ninguna hace falta; para volver al texto anterior de una base que tenía el de 0867, se copia de esa migración con un update por clave.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

insert into notif_templates as t (key, grp, pref, sms, sms_mode, push, push_private, app, sms_enlace, biz_pref, title, body) values
  ('rsv_otra', 'tx', 'cit', true, 'sin_push', true, false, 'cliente', false, null, '{"es":"Te proponen otra hora","en":"Another time proposed"}',
    '{"es":"{negocio} no puede el {dia} a las {hora}. Te propone el {alt}. Contesta antes de las {hasta}; si no, la solicitud se cierra.","en":"{negocio} cannot do {dia} at {hora}. They propose {alt}. Reply before {hasta}; otherwise the request closes."}'),
  ('rsv_prop', 'tx', 'cit', true, 'sin_push', true, false, 'cliente', false, null, '{"es":"Te proponen otra hora","en":"Another time proposed"}',
    '{"es":"{negocio} te propone el {alt} en lugar del {dia} a las {hora}. Contesta antes de las {hasta}; si no, tu mesa sigue igual.","en":"{negocio} proposes {alt} instead of {dia} at {hora}. Reply before {hasta}; otherwise your table stays the same."}'),
  ('biz_rsv_prop_ok', 'biz', null, false, 'nunca', true, false, 'negocio', false, 'reservas', '{"es":"Aceptó la otra hora","en":"New time accepted"}',
    '{"es":"{cliente} aceptó la hora que propusiste. Su mesa {num} queda el {dia} a las {hora}.","en":"{cliente} accepted the time you proposed. Table {num} is now on {dia} at {hora}."}'),
  ('biz_rsv_prop_no', 'biz', null, false, 'nunca', true, false, 'negocio', false, 'reservas', '{"es":"No aceptó la otra hora","en":"New time declined"}',
    '{"es":"{cliente} no aceptó la hora que propusiste. Su mesa {num} sigue el {dia} a las {hora}.","en":"{cliente} declined the time you proposed. Table {num} stays on {dia} at {hora}."}'),
  ('biz_rsv_prop_fin', 'biz', null, false, 'nunca', true, false, 'negocio', false, 'reservas', '{"es":"No contestó la otra hora","en":"No reply to the new time"}',
    '{"es":"{cliente} no contestó la hora que propusiste. Su mesa {num} sigue el {dia} a las {hora}.","en":"{cliente} did not reply to the time you proposed. Table {num} stays on {dia} at {hora}."}')
on conflict (key) do update set title = excluded.title, body = excluded.body
  where t.edited_by is null and t.body->>'es' in (
    '{negocio} te propone pasar tu mesa del {dia} de las {hora} a las {alt}. Tu mesa sigue en pie: contesta desde tu reservación.',
    '{cliente} aceptó: la mesa {num} del {dia} ahora es a las {hora}.',
    '{cliente} prefiere su hora: la mesa {num} del {dia} sigue a las {hora}. Si no puedes recibirle, cancélala o escríbele.',
    '{cliente} no contestó: la mesa {num} del {dia} sigue a las {hora}. Si no puedes recibirle, cancélala o escríbele.');
commit;
