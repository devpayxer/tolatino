-- 0738 · 24 dic · Urgencias (Hogar y Auto): si quien la tomó no va, la misma solicitud E-… vuelve a salir a los demás (lib/urgencia-otra.ts).
--   · operations.arrive_by: a qué hora dijo que llega, con su fecha (antes solo iba en minutos del día y se cortaba a medianoche).
--   · request_targets.fell_at, fell_why y fell_op: quién falló, por qué y en qué cita. A quien falló esa solicitud no se le manda otra vez: lo impide la base, no solo la app.
--   · service_requests.em_round y reopened_at: cuántas veces ha salido por un fallo del negocio y desde cuándo; em_busco: si al caerse se buscó a otro.
--   · Configuración › Hogar y Auto: em_nollego_min, em_sola_h, em_suelta_n.
--   · Avisos nuevos; y los de urgencia pasan al grupo crítico: suenan también de noche (los recibe solo quien encendió 24/7 o pidió la urgencia).
--   · Las que quedaron diciendo «va en camino» con su cita ya cancelada se cierran con lo que pasó. Ninguna se manda sola ni avisa a nadie.
--
-- compatible: solo añade columnas anulables o con valor de fábrica, llaves y plantillas. La app anterior no escribe las columnas nuevas; em_ok guarda su texto de siempre en body y el nuevo
-- va en body_plazo (la app anterior no lo usa). Vuelta atrás: todo puede quedarse. Repetible.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '2min';

alter table service_requests add column if not exists reopened_at timestamptz;
alter table service_requests add column if not exists em_round smallint not null default 1;
comment on column service_requests.em_round is 'Urgencias: la salida en la que va (1 la primera; una más cada vez que quien la tomó no fue).';

alter table service_requests add column if not exists em_busco boolean not null default true;
comment on column service_requests.em_busco is 'Urgencias: false si quien la tomó no fue y todavía no se ha buscado a otro (la persona decide si la manda otra vez).';

alter table request_targets add column if not exists fell_at timestamptz;
alter table request_targets add column if not exists fell_why text;
alter table request_targets add column if not exists fell_op bigint;
comment on column request_targets.fell_at is 'Urgencias: este negocio la tomó y no fue. No la vuelve a recibir.';
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'request_targets_fell_chk' and conrelid = 'request_targets'::regclass) then
    alter table request_targets add constraint request_targets_fell_chk check ((fell_at is null) = (fell_why is null) and (fell_why is null or fell_why in ('cancelled', 'late', 'not_there', 'address'))
      and (fell_at is null or status not in ('sent', 'taken'))) not valid;
    alter table request_targets validate constraint request_targets_fell_chk;
  end if;
end $$;

-- Lo que pasó después de dejarla: el equipo puede quitar la pausa (con motivo), el negocio puede pedir que la miren, la persona puede decir que la dirección sí estaba bien, y en «no ha
-- llegado nadie» el negocio contesta con su foto del lugar. Todo en la fila de quien la dejó; nada se borra.
alter table request_targets add column if not exists fell_forgiven_at timestamptz;
alter table request_targets add column if not exists fell_forgiven_by uuid references users(id);
alter table request_targets add column if not exists fell_forgiven_why text;
alter table request_targets add column if not exists review_asked_at timestamptz;
alter table request_targets add column if not exists denied_at timestamptz;
alter table request_targets add column if not exists reply_at timestamptz;
alter table request_targets add column if not exists reply_note text;
alter table request_targets add column if not exists reply_photo uuid;
create index if not exists request_targets_reply_photo_idx on request_targets (reply_photo) where reply_photo is not null;
create index if not exists request_targets_review_idx on request_targets (review_asked_at) where review_asked_at is not null and fell_forgiven_at is null;

-- Cuándo aceptó el negocio que las urgencias le suenen de noche por mensaje de texto (la pantalla de 24/7 lo dice antes de encenderlo). Quien ya tenía 24/7 queda sin fecha: de noche recibe la
-- notificación, no el mensaje, hasta que lo acepte.
alter table trade_settings add column if not exists h24_noche_at timestamptz;

-- Lo que mira el barrido cada minuto, y el límite de las que un negocio soltó en 24 horas.
create index if not exists service_requests_reabierta_idx on service_requests (reopened_at) where reopened_at is not null;
create index if not exists service_requests_em_tomada_idx on service_requests (accepted_at) where mode = 'em' and status = 'taken';
create index if not exists request_targets_fell_idx on request_targets (business_id, fell_at) where fell_at is not null;
create index if not exists request_targets_fell_op_idx on request_targets (fell_op) where fell_op is not null;

insert into config_keys (key, min, max, def, unit, section, label, help, editable, bloqueo, edit_in, sort) values
  ('em_nollego_min', 10, 60, 15, '{"es":"minutos","en":"minutes"}', 'hogar_auto', '{"es":"Urgencias · minutos de espera después de la hora prometida","en":"Emergencies · minutes to wait after the promised time"}',
    '{"es":"Si pasan y el negocio no marcó «Llegué», se le pregunta a la persona si ya llegó y puede buscar a otro sin costo.","en":"If they pass and the business has not marked “I arrived”, the person is asked if they are there and can find someone else at no cost."}', true, null, null, 50),
  ('em_sola_h', 1, 24, 6, '{"es":"horas","en":"hours"}', 'hogar_auto', '{"es":"Urgencias · hasta cuándo se manda sola a otros","en":"Emergencies · how long it goes to others on its own"}',
    '{"es":"Si el negocio que la tomó cancela dentro de estas horas, sale en el momento a los demás. Más tarde, la persona decide si la manda otra vez.","en":"If the business that took it cancels within these hours, it goes to the others right away. Later, the person decides whether to send it again."}', true, null, null, 50),
  ('em_suelta_n', 0, 10, 3, '{"es":"urgencias en 24 horas","en":"emergencies in 24 hours"}', 'hogar_auto', '{"es":"Urgencias · cuántas puede dejar un negocio antes de no recibir más","en":"Emergencies · how many a business can drop before getting no more"}',
    '{"es":"Cuenta las que tomó y canceló, y las que no llegó a tiempo. Al llegar a este número no recibe ni toma otras hasta que la más vieja cumpla 24 horas. 0 = sin límite.","en":"Counts the ones it took and cancelled, and the ones it did not reach on time. At this number it gets and takes no more until the oldest is 24 hours old. 0 = no limit."}', true, null, null, 50)
on conflict (key) do nothing;

insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, sms_enlace, biz_pref, title, body) values
  ('em_otra', 'crit', null, true, 'sin_push', true, false, 'cliente', false, null, '{"es":"Estamos buscando a otro","en":"Finding someone else"}',
    '{"es":"{negocio} canceló.{dinero} Ya se la mandamos a otros. Te avisamos cuando alguien la tome.","en":"{negocio} cancelled.{dinero} We already sent it to others. We will tell you when someone takes it."}'),
  ('em_cayo', 'crit', null, true, 'sin_push', true, false, 'cliente', false, null, '{"es":"{negocio} ya no va","en":"{negocio} is no longer coming"}',
    '{"es":"Ahora no la tiene nadie.{dinero} Ábrela para mandarla otra vez o llamar directo. Si hay peligro, llama al 911.","en":"Nobody has it now.{dinero} Open it to send it again or call directly. If there is danger, call 911."}'),
  ('em_llego', 'crit', null, true, 'sin_push', true, false, 'cliente', false, null, '{"es":"¿Ya llegó {negocio}?","en":"Has {negocio} arrived?"}',
    '{"es":"Prometió llegar cerca de las {hora}. Si no ha llegado, ábrela y busca a otro sin costo.","en":"They promised to arrive around {hora}. If they have not, open it and find someone else at no cost."}'),
  ('em_dice', 'crit', null, true, 'sin_push', true, false, 'cliente', false, null, '{"es":"{negocio} dice que ya llegó","en":"{negocio} says they arrived"}',
    '{"es":"Si no hay nadie, ábrela y busca a otro sin costo.","en":"If nobody is there, open it and find someone else at no cost."}'),
  ('biz_em_tarde', 'crit', null, true, 'sin_push', true, false, 'negocio', false, null, '{"es":"Ya es la hora que prometiste","en":"It is the time you promised"}',
    '{"es":"Prometiste llegar cerca de las {hora}. Marca «Llegué» al llegar: desde las {h15} el cliente puede buscar a otro.","en":"You promised to arrive around {hora}. Mark “I arrived” when you get there: from {h15} the customer can find someone else."}'),
  ('biz_em_cx', 'crit', null, true, 'sin_push', true, false, 'negocio', false, null, '{"es":"No vayas","en":"Do not go"}',
    '{"es":"{cliente} buscó a otro para la urgencia {num}.","en":"{cliente} found someone else for emergency {num}."}'),
  ('biz_em_no', 'crit', null, true, 'sin_push', true, false, 'negocio', false, null, '{"es":"No vayas","en":"Do not go"}',
    '{"es":"{cliente} canceló la urgencia {num}.","en":"{cliente} cancelled emergency {num}."}'),
  ('biz_em_libre', 'crit', null, false, 'nunca', true, false, 'negocio', false, null, '{"es":"Ya puedes recibir urgencias","en":"You can receive emergencies again"}',
    '{"es":"El equipo quitó la pausa. Ya te vuelven a salir.","en":"The team lifted the pause. They will come to you again."}')
on conflict (key) do nothing;
-- De noche también suenan. «Ya la tomó otro» (em_tomada) se queda como estaba: no despierta a nadie.
update notif_templates set grp = 'crit' where key in ('biz_em', 'em_ok', 'em_nadie') and grp <> 'crit';
-- «La tomó»: con la hora de llegada y lo que cobra por salir. Solo si el texto sigue siendo el de fábrica.
update notif_templates set body_plazo = '{"es":"{negocio} tomó tu urgencia. Llega cerca de las {vence}. Salida: {salida}.","en":"{negocio} took your emergency. Arrives around {vence}. Call-out: {salida}."}'
 where key = 'em_ok' and body_plazo is null and body = '{"es": "{negocio} tomó tu emergencia. Llega en unos {eta} min.", "en": "{negocio} took your emergency. Arrives in about {eta} min."}'::jsonb;

-- Las que quedaron «tomadas» con su cita cancelada: si falló el negocio, nadie la tiene; si canceló la persona (o la cerró el equipo o el sistema), queda cancelada.
do $$
declare x record;
begin
  for x in select r.id as rid, r.accepted_business_id as biz, o.id as op, coalesce(o.cancelled_at, o.updated_at) as t, o.cancelled_by = 'business' as neg, o.cancel_reason in ('no_llego', 'no_atendio') as tarde
             from service_requests r join operations o on o.id = r.operation_id where r.mode = 'em' and r.status = 'taken' and o.status = 'cancelled' for update of r loop
    if coalesce(x.neg, false) or coalesce(x.tarde, false) then
      update request_targets set status = 'closed', fell_at = x.t, fell_why = case when coalesce(x.tarde, false) then 'late' else 'cancelled' end, fell_op = x.op where request_id = x.rid and business_id = x.biz and fell_at is null;
      update service_requests set status = 'nobody', accepted_business_id = null, accepted_at = null, operation_id = null, em_busco = false, updated_at = now() where id = x.rid;
    else
      update request_targets set status = 'cancelled' where request_id = x.rid and status = 'taken';
      update service_requests set status = 'cancelled', updated_at = now() where id = x.rid;
    end if;
  end loop;
end $$;

-- Al final, lo de la tabla grande (el candado dura solo hasta el commit). La hora de las urgencias que ya van en camino la pone el barrido (lib/urgencia-otra.ts › barrerUrgencias): también las que
-- acepte la versión anterior de la app mientras convive con la nueva.
alter table operations add column if not exists arrive_by timestamptz;

commit;
