-- 0616 · 24 dic · CIT-3, pieza 3 (docs/diseno/plan/cierre-con-citas.md) · El negocio propone otra hora para una visita o prueba de manejo ya confirmada.
--   · vis_prop: a la persona, la hora que le proponen, la que tiene y hasta cuándo contesta. vis_prop_ret: el negocio la retiró.
--   · biz_vis_prop_no y biz_vis_prop_fin: al negocio, que no la aceptó o no contestó. En los cuatro, la visita sigue a su hora. Si la acepta, sale biz_vis_alt_ok, que ya existe.
-- El motor: apps/web/lib/visitas-inm.ts (proponerVisita, retirarVisita, decidirOtraHora y barrerVisitas).
--
-- compatible: cuatro avisos nuevos que la app anterior no manda. Repetible.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, sms_enlace, biz_pref, title, body) values
  ('vis_prop', 'tx', 'cit', true, 'sin_push', true, false, 'cliente', false, null, '{"es":"Te proponen otra hora","en":"Another time proposed"}',
    '{"es":"{negocio} te propone el {cuando} en lugar del {antes} ({num}). Contesta antes de las {hasta}; si no, sigue igual.","en":"{negocio} proposes {cuando} instead of {antes} ({num}). Reply before {hasta}; otherwise it stays the same."}'),
  ('vis_prop_ret', 'tx', 'cit', true, 'sin_push', true, false, 'cliente', false, null, '{"es":"Sigue a la misma hora","en":"It keeps its time"}',
    '{"es":"{negocio} retiró la otra hora que te propuso. Tu solicitud {num} sigue el {cuando}.","en":"{negocio} withdrew the other time it proposed. Your request {num} stays on {cuando}."}'),
  ('biz_vis_prop_no', 'biz', null, true, 'sin_push', true, false, 'negocio', false, 'citas', '{"es":"No aceptó la otra hora","en":"New time declined"}',
    '{"es":"{cliente} no aceptó la hora que propusiste ({num}). Sigue el {cuando}.","en":"{cliente} declined the time you proposed ({num}). It stays on {cuando}."}'),
  ('biz_vis_prop_fin', 'biz', null, true, 'sin_push', true, false, 'negocio', false, 'citas', '{"es":"No contestó la otra hora","en":"No reply to the new time"}',
    '{"es":"{cliente} no contestó la hora que propusiste ({num}). Sigue el {cuando}.","en":"{cliente} did not reply to the time you proposed ({num}). It stays on {cuando}."}')
on conflict (key) do nothing;
commit;
