-- 0728 · Decisión KC (24 dic) · Una cita confirmada que nadie marcó: se pregunta a los dos si se hizo y, si a las horas de cita_sinmarcar_h callan los dos, el depósito vuelve solo al cliente.
--   · visita_sinmarcar_vuelve: el dato que lo decide (1 = vuelve; 0 = queda como está). Lo que se le dijo a cada cita al preguntar es lo que se cumple (operations.details.sm).
--   · Los avisos: la pregunta, el segundo aviso del día siguiente, «el cliente dice que sí», cómo quedó, «se cerró después de lo que se habló» y «lo revisa el equipo». Los de Doctores son neutros (sin
--     consultorio ni paciente), y dicen también qué pasa con el depósito.
--   · cita_sinmarcar y biz_cita_sinmarcar (y sus versiones de Doctores) dicen «nadie dijo» y qué pasó con el dinero. Solo si su texto es el de fábrica: lo que el equipo cambió no se pisa.
--   · money_alerts admite visit_stuck: con trabajo aprobado o empezado, una Ayuda o una disputa, decide el equipo. Se amplía desde la definición que tenga la base, sin reescribir la lista.
-- El motor: apps/web/lib/citas-salidas.ts (cerrarSinMarcar) y apps/web/lib/cita-silencio.ts (las preguntas y el equipo).
--
-- compatible: la app anterior no lee las filas nuevas, y sus avisos ya mandan {dinero} (vacío) al negocio.
-- Vuelta atrás: ninguna hace falta; visita_sinmarcar_vuelve en 0 deja el depósito como estaba.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

insert into config_keys (key, min, max, def, unit, section, label, help, sort) values
  ('visita_sinmarcar_vuelve', 0, 1, 1, '{"es":"1 = vuelve · 0 = no","en":"1 = goes back · 0 = no"}', 'negocios', '{"es":"Citas · si nadie contesta, el depósito vuelve","en":"Bookings · if nobody answers, the deposit goes back"}',
    '{"es":"Cuando pasa una cita y ni el cliente ni el negocio dicen si se hizo, el depósito vuelve solo al cliente. Vale para las citas a las que se les pregunte desde ahora.","en":"When a booking passes and neither the customer nor the business says if it happened, the deposit goes back to the customer on its own. It applies to bookings asked from now on."}', 71)
on conflict (key) do nothing;

insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, sms_enlace, biz_pref, title, body) values
  ('cita_sehizo', 'tx', null, false, 'sin_push', true, false, 'cliente', false, null, '{"es":"¿Se hizo tu cita?","en":"Did your booking happen?"}',
    '{"es":"Tu cita con {negocio} del {dia} ya pasó. Ábrela y dinos si se hizo.{dev}","en":"Your {dia} booking with {negocio} has passed. Open it and tell us if it happened.{dev}"}'),
  ('cita_sehizo2', 'tx', null, false, 'sin_push', true, false, 'cliente', false, null, '{"es":"Falta saber si se hizo tu cita","en":"We still need to know if your booking happened"}',
    '{"es":"Todavía no sabemos si se hizo tu cita con {negocio} del {dia}.{dev}","en":"We still do not know if your {dia} booking with {negocio} happened.{dev}"}'),
  ('biz_cita_sehizo', 'biz', null, true, 'sin_push', true, false, 'negocio', false, 'citas', '{"es":"¿Se hizo la cita?","en":"Did the booking happen?"}',
    '{"es":"La cita de {cliente} del {dia} a las {hora} ya pasó y nadie la marcó. Dinos si se hizo.{dinero}","en":"The {dia} booking with {cliente} at {hora} has passed and nobody marked it. Tell us if it happened.{dinero}"}'),
  ('biz_cita_sehizo2', 'biz', null, true, 'sin_push', true, false, 'negocio', false, 'citas', '{"es":"Falta marcar una cita","en":"A booking still needs to be marked"}',
    '{"es":"Todavía no dices si se hizo la cita de {cliente} del {dia}.{dinero}","en":"You have not said if the {dia} booking with {cliente} happened.{dinero}"}'),
  ('biz_cita_cliente_si', 'biz', null, true, 'sin_push', true, false, 'negocio', false, 'citas', '{"es":"Tu cliente dice que sí se hizo","en":"Your customer says it happened"}',
    '{"es":"{cliente} dice que la cita del {dia} sí se hizo.{dinero}","en":"{cliente} says the {dia} booking happened.{dinero}"}'),
  ('cita_dijo_si', 'tx', null, false, 'sin_push', true, false, 'cliente', false, null, '{"es":"Tu cita quedó hecha","en":"Your booking is done"}',
    '{"es":"Dijiste que tu cita con {negocio} del {dia} sí se hizo: quedó hecha con lo que ya habían acordado. No se cobró nada nuevo.","en":"You said your {dia} booking with {negocio} happened: it is done with what you had already agreed. Nothing new was charged."}'),
  ('biz_cita_dijo_si', 'biz', null, false, 'sin_push', true, false, 'negocio', false, 'citas', '{"es":"Una cita quedó hecha","en":"A booking is done"}',
    '{"es":"{cliente} dijo que la cita del {dia} sí se hizo y no contestaste: quedó hecha con lo que ya habían acordado. No se cobró nada nuevo.","en":"{cliente} said the {dia} booking happened and you did not answer: it is done with what you had already agreed. Nothing new was charged."}'),
  ('cita_equipo', 'tx', null, false, 'sin_push', true, false, 'cliente', false, null, '{"es":"To''Latino revisa tu cita","en":"To''Latino is reviewing your booking"}',
    '{"es":"Nadie ha dicho cómo terminó tu cita con {negocio} del {dia}. La revisa el equipo de To''Latino: mientras tanto, el dinero no se mueve.","en":"Nobody has said how your {dia} booking with {negocio} ended. The To''Latino team is reviewing it: meanwhile, the money does not move."}'),
  ('biz_cita_equipo', 'biz', null, false, 'sin_push', true, false, 'negocio', false, 'citas', '{"es":"To''Latino revisa una cita","en":"To''Latino is reviewing a booking"}',
    '{"es":"Nadie ha dicho cómo terminó la cita de {cliente} del {dia}. La revisa el equipo de To''Latino. Si ya terminó, márcala.","en":"Nobody has said how the {dia} booking with {cliente} ended. The To''Latino team is reviewing it. If it is finished, mark it."}'),
  ('sal_cita_sehizo', 'tx', null, false, 'sin_push', true, true, 'cliente', false, null, '{"es":"¿Se hizo tu cita?","en":"Did your visit happen?"}',
    '{"es":"Tu cita del {dia} ya pasó. Ábrela y dinos si se hizo.{dev}","en":"Your {dia} visit has passed. Open it and tell us if it happened.{dev}"}'),
  ('sal_cita_sehizo2', 'tx', null, false, 'sin_push', true, true, 'cliente', false, null, '{"es":"Falta saber si se hizo tu cita","en":"We still need to know if your visit happened"}',
    '{"es":"Todavía no sabemos si se hizo tu cita del {dia}.{dev}","en":"We still do not know if your {dia} visit happened.{dev}"}'),
  ('biz_sal_sehizo', 'biz', null, false, 'sin_push', true, true, 'negocio', false, 'citas', '{"es":"¿Se hizo la cita?","en":"Did the visit happen?"}',
    '{"es":"Una cita del {dia} a las {hora} ya pasó y nadie la marcó. Dinos si se hizo.{dinero}","en":"A {dia} visit at {hora} has passed and nobody marked it. Tell us if it happened.{dinero}"}'),
  ('biz_sal_sehizo2', 'biz', null, false, 'sin_push', true, true, 'negocio', false, 'citas', '{"es":"Falta marcar una cita","en":"A visit still needs to be marked"}',
    '{"es":"Todavía no dices si se hizo una cita del {dia}.{dinero}","en":"You have not said if a {dia} visit happened.{dinero}"}'),
  ('biz_sal_cliente_si', 'biz', null, false, 'sin_push', true, true, 'negocio', false, 'citas', '{"es":"Dicen que la cita sí se hizo","en":"They say the visit happened"}',
    '{"es":"El paciente dice que su cita del {dia} sí se hizo.{dinero}","en":"The patient says the {dia} visit happened.{dinero}"}'),
  ('sal_cita_dijo_si', 'tx', null, false, 'sin_push', true, true, 'cliente', false, null, '{"es":"Tu cita quedó hecha","en":"Your visit is done"}',
    '{"es":"Dijiste que tu cita del {dia} sí se hizo: quedó hecha. No se cobró nada nuevo.","en":"You said your {dia} visit happened: it is done. Nothing new was charged."}'),
  ('biz_sal_dijo_si', 'biz', null, false, 'sin_push', true, true, 'negocio', false, 'citas', '{"es":"Una cita quedó hecha","en":"A visit is done"}',
    '{"es":"El paciente dijo que su cita del {dia} sí se hizo y no contestaste: quedó hecha.","en":"The patient said the {dia} visit happened and you did not answer: it is done."}'),
  ('sal_cita_equipo', 'tx', null, false, 'sin_push', true, true, 'cliente', false, null, '{"es":"To''Latino revisa tu cita","en":"To''Latino is reviewing your visit"}',
    '{"es":"Nadie ha dicho cómo terminó tu cita del {dia}. La revisa el equipo de To''Latino.","en":"Nobody has said how your {dia} visit ended. The To''Latino team is reviewing it."}'),
  ('biz_sal_equipo', 'biz', null, false, 'sin_push', true, true, 'negocio', false, 'citas', '{"es":"To''Latino revisa una cita","en":"To''Latino is reviewing a visit"}',
    '{"es":"Nadie ha dicho cómo terminó una cita del {dia}. La revisa el equipo de To''Latino. Si ya terminó, márcala.","en":"Nobody has said how a {dia} visit ended. The To''Latino team is reviewing it. If it is finished, mark it."}'),
  ('cita_equipo_no', 'tx', null, false, 'sin_push', true, false, 'cliente', false, null, '{"es":"To''Latino revisa tu cita","en":"To''Latino is reviewing your booking"}',
    '{"es":"{negocio} dice que tu cita del {dia} no se hizo. La revisa el equipo de To''Latino: mientras tanto, el dinero no se mueve. Si sí se hizo, ábrela y dilo.","en":"{negocio} says your {dia} booking did not happen. The To''Latino team is reviewing it: meanwhile, the money does not move. If it did happen, open it and say so."}'),
  ('sal_cita_equipo_no', 'tx', null, false, 'sin_push', true, true, 'cliente', false, null, '{"es":"To''Latino revisa tu cita","en":"To''Latino is reviewing your visit"}',
    '{"es":"Nos dijeron que tu cita del {dia} no se hizo. La revisa el equipo de To''Latino: mientras tanto, el dinero no se mueve. Si sí se hizo, ábrela y dilo.","en":"We were told your {dia} visit did not happen. The To''Latino team is reviewing it: meanwhile, the money does not move. If it did happen, open it and say so."}'),
  ('cita_hablada', 'tx', null, false, 'sin_push', true, false, 'cliente', false, null, '{"es":"Tu cita se cerró","en":"Your booking closed"}',
    '{"es":"Tu cita con {negocio} del {dia} se cerró después de lo que se habló. No se cobró nada nuevo.{dev} Ábrela si algo no salió bien.","en":"Your {dia} booking with {negocio} closed after what was discussed. Nothing new was charged.{dev} Open it if something went wrong."}'),
  ('biz_cita_hablada', 'biz', null, false, 'sin_push', true, false, 'negocio', false, 'citas', '{"es":"Una cita se cerró","en":"A booking closed"}',
    '{"es":"La cita de {cliente} del {dia} se cerró después de lo que se habló. No se cobró nada nuevo.{dinero}","en":"The {dia} booking with {cliente} closed after what was discussed. Nothing new was charged.{dinero}"}'),
  ('sal_cita_hablada', 'tx', null, false, 'sin_push', true, true, 'cliente', false, null, '{"es":"Tu cita se cerró","en":"Your visit closed"}',
    '{"es":"Tu cita del {dia} se cerró después de lo que se habló. No se cobró nada nuevo.{dev}","en":"Your {dia} visit closed after what was discussed. Nothing new was charged.{dev}"}'),
  ('biz_sal_hablada', 'biz', null, false, 'sin_push', true, true, 'negocio', false, 'citas', '{"es":"Una cita se cerró","en":"A visit closed"}',
    '{"es":"Una cita del {dia} se cerró después de lo que se habló. No se cobró nada nuevo.{dinero}","en":"A {dia} visit closed after what was discussed. Nothing new was charged.{dinero}"}')
on conflict (key) do nothing;

update notif_templates set body = '{"es":"Nadie dijo cómo terminó tu cita con {negocio} del {dia}. No se cobró nada nuevo.{dev} Ábrela si algo no salió bien.","en":"Nobody said how your {dia} booking with {negocio} ended. Nothing new was charged.{dev} Open it if something went wrong."}'
 where key = 'cita_sinmarcar' and body = '{"es":"{negocio} no marcó cómo terminó tu cita del {dia}. No se cobró nada nuevo.{dev} Ábrela si algo no salió bien.","en":"{negocio} did not mark how your {dia} booking ended. Nothing new was charged.{dev} Open it if something went wrong."}'::jsonb;
update notif_templates set body = '{"es":"La cita de {cliente} del {dia} se cerró sola: nadie dijo cómo terminó. No se cobró nada nuevo.{dinero}","en":"The {dia} booking with {cliente} closed on its own: nobody said how it ended. Nothing new was charged.{dinero}"}'
 where key = 'biz_cita_sinmarcar' and body = '{"es":"La cita de {cliente} del {dia} se cerró sola: nadie marcó cómo terminó. No se cobró nada nuevo.","en":"The {dia} booking with {cliente} closed on its own: nobody marked how it ended. Nothing new was charged."}'::jsonb;
update notif_templates set body = '{"es":"Nadie dijo cómo terminó tu cita del {dia} y se cerró sola. No se cobró nada nuevo.{dev}","en":"Nobody said how your {dia} visit ended and it closed on its own. Nothing new was charged.{dev}"}'
 where key = 'sal_cita_sinmarcar' and body = '{"es":"Tu cita del {dia} se cerró sola. No se cobró nada.","en":"Your {dia} booking closed on its own. Nothing was charged."}'::jsonb;
update notif_templates set body = '{"es":"Una cita del {dia} se cerró sola: nadie dijo cómo terminó. No se cobró nada nuevo.{dinero}","en":"A {dia} visit closed on its own: nobody said how it ended. Nothing new was charged.{dinero}"}'
 where key = 'biz_sal_sinmarcar' and body = '{"es":"Una cita del {dia} se cerró sola: nadie marcó cómo terminó.","en":"A {dia} booking closed on its own: nobody marked how it ended."}'::jsonb;

do $$
declare
  tipo_nuevo constant text := 'visit_stuck';
  de_hoy text; ampliada text;
begin
  select pg_get_constraintdef(oid) into de_hoy from pg_constraint where conrelid = 'money_alerts'::regclass and conname = 'money_alerts_kind_check';
  if position(quote_literal(tipo_nuevo) in coalesce(de_hoy, '')) > 0 then return; end if;
  ampliada := regexp_replace(regexp_replace(de_hoy, '\s+NOT VALID$', ''), '^(CHECK \(\(kind = ANY \(ARRAY\[[^]]*)\]', '\1, ' || quote_literal(tipo_nuevo) || '::text]');
  if ampliada is null or position(quote_literal(tipo_nuevo) in ampliada) = 0 then raise exception 'money_alerts_kind_check no tiene la forma esperada: %', coalesce(de_hoy, '(no existe)'); end if;
  alter table money_alerts drop constraint money_alerts_kind_check;
  execute format('alter table money_alerts add constraint %I %s not valid', 'money_alerts_kind_check', ampliada);
  alter table money_alerts validate constraint money_alerts_kind_check;
end $$;
commit;
