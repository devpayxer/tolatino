-- 0756 · 23 dic · Hogar H-2, pieza 2: «hasta 3» de Hogar con su interruptor y sus topes, contados aparte de Auto, y el aviso a la persona cuando nadie contestó.
-- Los números de fábrica son los de Auto (3 negocios, 3 abiertas, 5 al día, 20 por negocio). Cuentan juntos el presupuesto a hasta 3 y el pre-estimado con fotos.
-- compatible: claves y un aviso nuevos que la app anterior no lee. Vuelta atrás: pueden quedarse. Repetible.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

insert into config_keys (key, min, max, def, unit, section, label, help, editable, bloqueo, edit_in, sort) values
  ('sol_pq_hogar', 0, 1, 1, '{"es":"1 = sí · 0 = no","en":"1 = yes · 0 = no"}', 'hogar_auto', '{"es":"Hogar · presupuesto a hasta 3 negocios","en":"Home · estimates from up to 3 businesses"}',
    '{"es":"Con 1, las fichas de Hogar ofrecen «Pedir a hasta 3» en los servicios de presupuesto. Con 0, desaparece al momento; lo ya pedido sigue su curso y el pre-estimado con fotos no cambia.","en":"With 1, Home pages offer «Ask up to 3» on estimate services. With 0, it goes away right away; requests already sent carry on and the photo pre-estimate does not change."}', true, null, null, 59),
  ('sol_hg_n', 1, 3, 3, '{"es":"negocios","en":"businesses"}', 'hogar_auto', '{"es":"Hogar · a cuántos negocios va un presupuesto","en":"Home · how many businesses get an estimate request"}',
    '{"es":"Cuántos negocios puede elegir la persona al pedir un presupuesto. Nunca más de 3.","en":"How many businesses the person can pick when asking for an estimate. Never more than 3."}', true, null, null, 60),
  ('sol_hg_abiertas', 1, 10, 3, '{"es":"abiertas","en":"open"}', 'hogar_auto', '{"es":"Hogar · cuántas solicitudes abiertas por persona","en":"Home · how many open requests per person"}',
    '{"es":"Presupuestos y pre-estimados de Hogar que una persona puede tener abiertos a la vez. Al llegar, la pantalla lo dice.","en":"Home estimate and pre-estimate requests one person can have open at once. Once reached, the screen says so."}', true, null, null, 61),
  ('sol_hg_dia', 1, 20, 5, '{"es":"al día","en":"a day"}', 'hogar_auto', '{"es":"Hogar · cuántas solicitudes manda una persona al día","en":"Home · how many requests one person can send a day"}',
    '{"es":"Presupuestos y pre-estimados de Hogar en un día. «Mandar otra vez» también cuenta.","en":"Home estimate and pre-estimate requests in a day. “Send again” counts too."}', true, null, null, 62),
  ('sol_hg_max_neg', 1, 200, 20, '{"es":"al día","en":"a day"}', 'hogar_auto', '{"es":"Hogar · cuántas solicitudes recibe un negocio al día","en":"Home · how many requests one business gets a day"}',
    '{"es":"El negocio que llegó a su tope del día no sale para elegir ni recibe más hasta el día siguiente. Sus reservas siguen igual.","en":"A business that reached its daily cap cannot be picked and gets no more until the next day. Its bookings stay the same."}', true, null, null, 63)
on conflict (key) do nothing;

insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, sms_enlace, biz_pref, title, body) values
  ('pq_exp', 'tx', null, false, 'nunca', true, false, 'cliente', false, null, '{"es":"Nadie respondió tus presupuestos","en":"No one replied to your estimate request"}',
    '{"es":"Pasó el plazo de {num} sin respuesta. Puedes mandarla otra vez o elegir otros negocios.","en":"The time for {num} passed with no reply. You can send it again or pick other businesses."}')
on conflict (key) do nothing;

select tolatino_privilegios();
commit;
