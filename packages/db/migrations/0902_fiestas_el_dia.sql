-- 0902 · 23 dic · Fiestas FI-1a, P2 (docs/diseno/plan/fiestas-fi1a.md; decisión GO) · El día de la fiesta: «Ya llegué», «No ha llegado» y «El cliente no estaba» (lib/fiestas-dia.ts).
--   fiesta_dia: una fila por fiesta, con las horas de cada paso. De dónde estaba el proveedor se guarda SOLO el resultado (cerca, lejos, no se pudo medir), nunca la coordenada.
--   Quién hizo cada cosa queda en operation_events. Los plazos son de Configuración.
-- compatible: tabla, claves y avisos nuevos; la app anterior no los usa. Vuelta atrás: pueden quedarse. Repetible.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

create table if not exists fiesta_dia (
  operation_id   bigint primary key references operations (id),
  business_id    text not null references businesses (id),
  city_id        text not null references cities (id),
  arrived_at     timestamptz,
  arrived_where  text check (arrived_where in ('cerca', 'lejos', 'sin_medir')),
  late_at        timestamptz,
  late_kind      text check (late_kind in ('no_llego', 'cerrado')),
  reply          text check (reply in ('voy', 'no_voy')),
  reply_at       timestamptz,
  call1_at       timestamptz,
  call2_at       timestamptz,
  noshow_at      timestamptz,
  case_at        timestamptz,
  asked_end_at   timestamptz,
  updated_at     timestamptz not null default now(),
  check ((arrived_at is null) = (arrived_where is null)),
  check ((late_at is null) = (late_kind is null)),
  check ((reply is null) = (reply_at is null))
);
create index if not exists fiesta_dia_business_idx on fiesta_dia (business_id);
create index if not exists fiesta_dia_city_idx on fiesta_dia (city_id);
create index if not exists fiesta_dia_abierto_idx on fiesta_dia (coalesce(late_at, noshow_at)) where case_at is null and (late_at is not null or noshow_at is not null);

insert into config_keys (key, min, max, def, unit, section, label, help, sort) values
  ('fiesta_llegue_antes_h', 1, 12, 3, '{"es":"horas","en":"hours"}', 'negocios', '{"es":"Fiestas · desde cuándo se marca «Ya llegué»","en":"Parties · when “I’m here” opens"}',
    '{"es":"Cuántas horas antes de la fiesta el negocio puede marcar «Ya llegué».","en":"How many hours before the party the business can mark “I’m here”."}', 84),
  ('fiesta_llegue_m', 50, 2000, 300, '{"es":"metros","en":"meters"}', 'negocios', '{"es":"Fiestas · qué cuenta como haber llegado","en":"Parties · what counts as being there"}',
    '{"es":"Hasta cuántos metros del lugar vale «Ya llegué». Más lejos no frena la devolución.","en":"How many meters from the place “I’m here” counts. Farther away it does not stop the refund."}', 85),
  ('fiesta_nollego_min', 5, 120, 15, '{"es":"minutos","en":"minutes"}', 'negocios', '{"es":"Fiestas · cuándo se dice «No ha llegado»","en":"Parties · when “Not here yet” opens"}',
    '{"es":"Minutos después de la hora en que el cliente puede avisar que nadie ha llegado.","en":"Minutes after the start when the customer can say nobody has arrived."}', 86),
  ('fiesta_nollego_cancela_min', 15, 240, 60, '{"es":"minutos","en":"minutes"}', 'negocios', '{"es":"Fiestas · cuándo se cancela si no llegan","en":"Parties · when a no-show can be cancelled"}',
    '{"es":"Minutos después de la hora en que el cliente puede cancelar y vuelve todo lo pagado, si dijo que no han llegado.","en":"Minutes after the start when the customer can cancel for a full refund, after saying nobody arrived."}', 87),
  ('fiesta_nollego_equipo_h', 1, 24, 3, '{"es":"horas","en":"hours"}', 'negocios', '{"es":"Fiestas · cuándo lo ve el equipo","en":"Parties · when the team steps in"}',
    '{"es":"Horas que un «No ha llegado» puede quedar sin resolver antes de pasar al equipo.","en":"Hours a “Not here yet” can stay unresolved before it goes to the team."}', 88),
  ('fiesta_noestaba_min', 15, 180, 30, '{"es":"minutos","en":"minutes"}', 'negocios', '{"es":"Fiestas · espera antes de «El cliente no estaba»","en":"Parties · wait before “Customer wasn’t there”"}',
    '{"es":"Minutos que espera el negocio en el lugar, desde la hora o desde que llegó, lo último.","en":"Minutes the business waits on site, from the start or from arrival, whichever is later."}', 89),
  ('fiesta_noestaba_resp_h', 6, 72, 24, '{"es":"horas","en":"hours"}', 'negocios', '{"es":"Fiestas · plazo para decir «Sí estaba»","en":"Parties · time to say “I was there”"}',
    '{"es":"Horas que tiene el cliente para contestar antes de que la fiesta se cierre con su política.","en":"Hours the customer has to answer before the party closes under its policy."}', 90)
on conflict (key) do nothing;

insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, sms_enlace, biz_pref, title, body) values
  ('fiesta_llego', 'tx', 'cit', false, 'nunca', true, false, 'cliente', false, null, '{"es":"Ya llegaron","en":"They are here"}',
    '{"es":"{negocio} marcó que ya llegó a tu fiesta. Si no los ves, dilo en la app.","en":"{negocio} says they have arrived at your party. If you do not see them, tell us in the app."}'),
  ('fiesta_voy', 'tx', 'cit', true, 'sin_push', true, false, 'cliente', false, null, '{"es":"Van en camino","en":"They are on the way"}',
    '{"es":"{negocio} contestó que va en camino a tu fiesta.","en":"{negocio} replied that they are on the way to your party."}'),
  ('fiesta_novoy', 'tx', 'cit', true, 'sin_push', true, false, 'cliente', false, null, '{"es":"No van a llegar","en":"They are not coming"}',
    '{"es":"{negocio} dijo que no va a llegar a tu fiesta. Cancela en la app y pedimos que vuelva todo lo que pagaste ahí.","en":"{negocio} said they will not make it to your party. Cancel in the app and we request a full refund of what you paid there."}'),
  ('fiesta_nollego', 'tx', 'cit', true, 'sin_push', true, false, 'cliente', false, null, '{"es":"Cancelaste porque no llegaron","en":"You cancelled because they did not come"}',
    '{"es":"Tu fiesta con {negocio} quedó cancelada: no llegaron. {dinero}","en":"Your party with {negocio} is cancelled: they did not come. {dinero}"}'),
  ('fiesta_noestaba', 'tx', 'cit', true, 'sin_push', true, false, 'cliente', false, null, '{"es":"¿Estabas en tu fiesta?","en":"Were you at your party?"}',
    '{"es":"{negocio} dice que llegó y no te encontró. Si sí estabas, dilo en la app en menos de {horas} horas. Si no contestas, se cierra con su política de cancelación.","en":"{negocio} says they arrived and did not find you. If you were there, say so in the app within {horas} hours. If you do not answer, it closes under their cancellation policy."}'),
  ('fiesta_noestaba_fin', 'tx', 'cit', true, 'sin_push', true, false, 'cliente', false, null, '{"es":"Se cerró tu fiesta","en":"Your party was closed"}',
    '{"es":"No contestaste si estabas en tu fiesta con {negocio}, y se cerró con su política de cancelación. {dinero}","en":"You did not answer whether you were at your party with {negocio}, so it closed under their cancellation policy. {dinero}"}'),
  ('fiesta_caso', 'tx', 'cit', true, 'sin_push', true, false, 'cliente', false, null, '{"es":"El equipo revisa tu fiesta","en":"The team is reviewing your party"}',
    '{"es":"El equipo de To''Latino revisa lo que pasó en tu fiesta con {negocio}. Tu depósito no se mueve mientras tanto.","en":"The To''Latino team is reviewing what happened at your party with {negocio}. Your deposit does not move in the meantime."}'),
  ('fiesta_fin', 'tx', 'cit', false, 'nunca', true, false, 'cliente', false, null, '{"es":"¿Terminó tu fiesta?","en":"Is your party over?"}',
    '{"es":"Dinos si todo salió bien con {negocio}, o si no llegaron.","en":"Tell us if everything went well with {negocio}, or if they did not come."}'),
  ('fiesta_devuelta', 'tx', 'cit', true, 'sin_push', true, false, 'cliente', false, null, '{"es":"Tu depósito","en":"Your deposit"}',
    '{"es":"Tu fiesta con {negocio} está cancelada. {dinero}","en":"Your party with {negocio} is cancelled. {dinero}"}'),
  ('fiesta_caso_fin', 'tx', 'cit', true, 'sin_push', true, false, 'cliente', false, null, '{"es":"El equipo ya decidió","en":"The team has decided"}',
    '{"es":"Revisamos lo que pasó en tu fiesta con {negocio} y quedó cerrada. {dinero}","en":"We reviewed what happened at your party with {negocio} and closed it. {dinero}"}'),
  ('biz_fiesta_caso_fin', 'biz', null, true, 'sin_push', true, false, 'negocio', false, 'citas', '{"es":"El equipo ya decidió","en":"The team has decided"}',
    '{"es":"Revisamos lo que pasó en la fiesta de {cliente} del {dia} y quedó cerrada.{dinero}","en":"We reviewed what happened at the party for {cliente} on {dia} and closed it.{dinero}"}'),
  ('biz_fiesta_tarde', 'biz', null, true, 'sin_push', true, false, 'negocio', false, 'citas', '{"es":"Tu cliente dice que no has llegado","en":"Your customer says you are not there"}',
    '{"es":"{cliente} te espera en la fiesta de las {hora}. Contesta si vas o márcalo si ya llegaste. Si no, puede cancelar y se le devuelve todo.","en":"{cliente} is waiting for you at the {hora} party. Reply whether you are coming, or mark that you arrived. Otherwise they can cancel for a full refund."}'),
  ('biz_fiesta_nollego', 'biz', null, true, 'sin_push', true, false, 'negocio', false, 'citas', '{"es":"Cancelaron: no llegaste","en":"Cancelled: you did not arrive"}',
    '{"es":"{cliente} canceló la fiesta del {dia} porque nadie llegó.{dinero}","en":"{cliente} cancelled the party on {dia} because nobody arrived.{dinero}"}'),
  ('biz_fiesta_caso', 'biz', null, true, 'sin_push', true, false, 'negocio', false, 'citas', '{"es":"El equipo revisa una fiesta","en":"The team is reviewing a party"}',
    '{"es":"Lo que dicen {cliente} y tú de la fiesta del {dia} no coincide. El equipo de To''Latino lo revisa y te escribe.","en":"What {cliente} and you say about the party on {dia} does not match. The To''Latino team is reviewing it and will write to you."}'),
  ('biz_fiesta_noestaba_fin', 'biz', null, false, 'nunca', true, false, 'negocio', false, 'citas', '{"es":"Se cerró la fiesta","en":"The party was closed"}',
    '{"es":"{cliente} no contestó. La fiesta del {dia} se cerró con tu política de cancelación.{dinero}","en":"{cliente} did not answer. The party on {dia} closed under your cancellation policy.{dinero}"}')
on conflict (key) do nothing;

select tolatino_privilegios();
commit;
