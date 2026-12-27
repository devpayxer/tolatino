-- 1180 · 23 dic · Profesionales PR-1 (docs/diseno/plan/profesionales-1.md): cambiar un precio ya aceptado y las salidas de una consulta y de un caso.
--   · written_totals: por qué cambia el precio (change_reason), cuántos extras vienen ya aceptados del total anterior (kept: van primero en `extras` y no se quitan) y cuándo se
--     recordó que vence (reminded_at). Los tres primeros datos de un total mandado siguen sin poder cambiarse; tampoco kept ni el motivo.
--   · op_private: al cerrar un caso, el motivo de la lista (close_code) y, si la oficina dijo que hay una fecha cerca, esa fecha cifrada (near_enc). Se borran con la nota y al borrar la cuenta.
--   · Los plazos, en Configuración. · Los avisos: ninguno dice el servicio, el motivo ni la fecha del caso; eso se ve dentro de la cita.
--   · pro_total_vence decía «en 5 días» y nadie lo mandaba: ahora lleva la fecha.
-- El motor: apps/web/lib/total-escrito.ts.
--
-- compatible: columnas nuevas con valor de fábrica y filas nuevas; la app anterior no las lee, y los totales de envíos, viajes y fiestas siguen igual (kept 0).
-- Vuelta atrás: las columnas y las filas pueden quedarse. Un cambio de precio sin contestar en un caso contratado sí importa: la app anterior, al vencerlo, cerraba el caso. Antes de volver
-- atrás: update written_totals t set status = 'superseded' from operations o where o.id = t.operation_id and t.status = 'sent' and o.status_detail = 'hired' and o.details->>'rubro' = 'pro';
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

alter table written_totals add column if not exists change_reason text, add column if not exists kept smallint not null default 0, add column if not exists reminded_at timestamptz;
alter table written_totals drop constraint if exists written_totals_cambio;
alter table written_totals add constraint written_totals_cambio check (
  (change_reason is null or change_reason in ('alcance', 'gobierno', 'papeles', 'pidio', 'baja')) and kept between 0 and 20 and kept <= jsonb_array_length(extras)) not valid;
alter table written_totals validate constraint written_totals_cambio;

create or replace function written_totals_inmutable() returns trigger language plpgsql as $$
begin
  if old.status = 'accepted' then raise exception 'el total aceptado no se puede cambiar'; end if;
  if new.total_cents <> old.total_cents or new.fee_cents <> old.fee_cents or new.gov_cents <> old.gov_cents or new.credit_cents <> old.credit_cents or new.extras <> old.extras
     or new.kept <> old.kept or new.change_reason is distinct from old.change_reason or new.operation_id <> old.operation_id or new.version <> old.version then
    raise exception 'un total mandado no se cambia: se manda una versión nueva';
  end if;
  return new;
end $$;

alter table op_private add column if not exists close_code text, add column if not exists near_enc bytea;
alter table op_private drop constraint if exists op_private_cierre;
alter table op_private add constraint op_private_cierre check ((close_code is null or close_code ~ '^[a-z]{2,12}$') and (near_enc is null or octet_length(near_enc) between 29 and 200)) not valid;
alter table op_private validate constraint op_private_cierre;

-- Un porcentaje dice de qué es; «solo si ganas» lo dice la app solo de un abogado que cobra de lo que ganes (pro-comun › soloSiGanas).
update charge_kinds set name = '{"es":"Porcentaje","en":"Percentage"}' where key = 'pct';

insert into config_keys (key, min, max, def, unit, section, label, help, sort) values
  ('pro_nollego_min', 15, 120, 30, '{"es":"minutos","en":"minutes"}', 'salud_pro', '{"es":"Profesionales · «No llegó»: se puede marcar después de","en":"Professionals · “No-show”: can be marked after"}',
    '{"es":"Minutos desde la hora de la consulta. Si al cliente se le dijo que lo esperan más, o avisó que va tarde, cuenta lo más largo.","en":"Minutes from the consultation time. If the client was told they would be waited for longer, or said they were running late, the longer one counts."}', 50),
  ('pro_sipaso_d', 1, 30, 7, '{"es":"días","en":"days"}', 'salud_pro', '{"es":"Profesionales · corregir una consulta sin marcar","en":"Professionals · fix an unmarked consultation"}',
    '{"es":"Días que tiene la oficina para decir «Sí pasó» de una consulta que se cerró sola, y el cliente para decir «Sí estuve» si le marcaron que no llegó.","en":"Days the office has to say “It did happen” for a consultation that closed on its own, and the client to say “I was there” if marked as a no-show."}', 51),
  ('pro_sintotal_aviso_d', 1, 30, 7, '{"es":"días","en":"days"}', 'salud_pro', '{"es":"Profesionales · recordar que falta el total","en":"Professionals · remind that the total is missing"}',
    '{"es":"Días desde la consulta sin mandar el total por escrito: se le recuerda a la oficina, una vez.","en":"Days since the consultation without a written total: the office is reminded, once."}', 52),
  ('pro_sintotal_cierra_d', 8, 90, 30, '{"es":"días","en":"days"}', 'salud_pro', '{"es":"Profesionales · cerrar una consulta sin total","en":"Professionals · close a consultation with no total"}',
    '{"es":"Días desde la consulta sin total por escrito: se cierra sola, con aviso a los dos. No cuenta como contratada.","en":"Days since the consultation without a written total: it closes on its own and both are told. It does not count as hired."}', 53),
  ('pro_total_aviso_d', 1, 7, 3, '{"es":"días","en":"days"}', 'salud_pro', '{"es":"Profesionales · avisar que el total vence","en":"Professionals · tell them the total expires"}',
    '{"es":"Días antes de que venza el total por escrito en los que se le avisa al cliente, una vez.","en":"Days before the written total expires when the client is told, once."}', 54),
  ('pro_total_renueva_d', 0, 90, 30, '{"es":"días","en":"days"}', 'salud_pro', '{"es":"Profesionales · mandar otro total después de vencido","en":"Professionals · send another total after it expired"}',
    '{"es":"Días después de vencer el total en los que la oficina puede mandar otro sin repetir la consulta.","en":"Days after the total expired when the office can send another one without a new consultation."}', 55)
on conflict (key) do nothing;

update notif_templates set title = '{"es":"Tu total vence pronto","en":"Your total expires soon"}',
  body = '{"es":"El total por escrito de {negocio} vence el {vence}. Ábrelo para aceptarlo o decir que no.","en":"The written total from {negocio} expires on {vence}. Open it to accept or decline."}' where key = 'pro_total_vence';

insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, sms_enlace, biz_pref, title, body) values
  ('pro_cambio', 'tx', 'cit', true, 'sin_push', true, false, 'cliente', false, null, '{"es":"Te piden tu OK para un cambio","en":"They ask for your OK on a change"}',
    '{"es":"{negocio} te propone un total nuevo: {total}. Mientras no lo aceptes, vale el que ya aceptaste.","en":"{negocio} proposes a new total: {total}. Until you accept it, the one you accepted stands."}'),
  ('pro_cambio_fin', 'tx', 'cit', false, 'nunca', true, false, 'cliente', false, null, '{"es":"Sigue tu total de antes","en":"Your earlier total stands"}',
    '{"es":"El cambio de precio de {negocio} ya no está en pie. Vale el total que aceptaste.","en":"The price change from {negocio} is no longer open. The total you accepted stands."}'),
  ('pro_total_fin', 'tx', 'cit', false, 'nunca', true, false, 'cliente', false, null, '{"es":"Tu total venció","en":"Your total expired"}',
    '{"es":"El total por escrito de {negocio} venció sin aceptarlo. No contrataste nada. Si todavía te interesa, pídele uno nuevo.","en":"The written total from {negocio} expired without being accepted. You did not hire anything. If you are still interested, ask for a new one."}'),
  ('pro_reabre', 'tx', 'cit', false, 'nunca', true, false, 'cliente', false, null, '{"es":"Tu consulta sigue abierta","en":"Your consultation is open again"}',
    '{"es":"{negocio} marcó que tu consulta del {dia} sí se dio y te mandará el total por escrito. Si no es así, ábrela y ciérrala.","en":"{negocio} marked that your {dia} consultation did take place and will send you the written total. If that is wrong, open it and close it."}'),
  ('pro_nollego', 'tx', 'cit', true, 'sin_push', true, false, 'cliente', false, null, '{"es":"Marcaron que no llegaste","en":"You were marked as a no-show"}',
    '{"es":"{negocio} marcó que no llegaste a tu consulta del {dia}. No te cuesta nada. Si sí estuviste, ábrela y dilo.","en":"{negocio} marked that you did not come to your {dia} consultation. It costs you nothing. If you were there, open it and say so."}'),
  ('pro_sintotal', 'tx', 'cit', false, 'nunca', true, false, 'cliente', false, null, '{"es":"Tu consulta se cerró sin total","en":"Your consultation closed with no total"}',
    '{"es":"{negocio} no te mandó un total por escrito y la consulta quedó cerrada. No contrataste nada.","en":"{negocio} did not send you a written total and the consultation is closed. You did not hire anything."}'),
  ('pro_nosigue', 'tx', 'cit', true, 'sin_push', true, false, 'cliente', false, null, '{"es":"La oficina no puede seguir","en":"The office cannot continue"}',
    '{"es":"{negocio} no puede seguir con tu trámite. Ábrelo hoy: ahí están lo que aceptaste, las fechas cercanas y otros profesionales.","en":"{negocio} cannot continue with your case. Open it today: it has what you accepted, any near dates and other professionals."}'),
  ('biz_pro_cambio_ok', 'biz', null, true, 'sin_push', true, false, 'negocio', false, 'citas', '{"es":"Aceptó el cambio","en":"Change accepted"}',
    '{"es":"{cliente} aceptó el total nuevo: {total}.","en":"{cliente} accepted the new total: {total}."}'),
  ('biz_pro_cambio_no', 'biz', null, false, 'nunca', true, false, 'negocio', false, 'citas', '{"es":"No aceptó el cambio","en":"Change declined"}',
    '{"es":"{cliente} no aceptó el total nuevo. El caso sigue con el que ya había aceptado.","en":"{cliente} did not accept the new total. The case continues with the one already accepted."}'),
  ('biz_pro_total_fin', 'biz', null, false, 'nunca', true, false, 'negocio', false, 'citas', '{"es":"Un total venció","en":"A total expired"}',
    '{"es":"{cliente} no aceptó a tiempo tu total por escrito. Tienes {n} días para mandarle otro sin repetir la consulta.","en":"{cliente} did not accept your written total in time. You have {n} days to send another without a new consultation."}'),
  ('biz_pro_cambio_fin', 'biz', null, false, 'nunca', true, false, 'negocio', false, 'citas', '{"es":"Tu cambio de precio venció","en":"Your price change expired"}',
    '{"es":"{cliente} no contestó el total nuevo. El caso sigue con el que ya había aceptado.","en":"{cliente} did not answer the new total. The case continues with the one already accepted."}'),
  ('biz_pro_falta', 'biz', null, false, 'nunca', true, false, 'negocio', false, 'citas', '{"es":"Falta un total por escrito","en":"A written total is missing"}',
    '{"es":"{cliente} espera el total de su consulta del {dia}. Mándalo o cierra la consulta sin total.","en":"{cliente} is waiting for the total from the {dia} consultation. Send it or close the consultation with no total."}'),
  ('biz_pro_sintotal', 'biz', null, false, 'nunca', true, false, 'negocio', false, 'citas', '{"es":"Una consulta se cerró sin total","en":"A consultation closed with no total"}',
    '{"es":"La consulta de {cliente} del {dia} se cerró sola: no le mandaste el total por escrito.","en":"The {dia} consultation with {cliente} closed on its own: you did not send the written total."}'),
  ('biz_pro_cierra', 'biz', null, true, 'sin_push', true, false, 'negocio', false, 'citas', '{"es":"Un cliente cerró su trámite","en":"A client closed their case"}',
    '{"es":"{cliente} cerró su trámite contigo. Ábrelo para ver qué pidió.","en":"{cliente} closed their case with you. Open it to see what they asked for."}'),
  ('biz_pro_siestuve', 'biz', null, false, 'nunca', true, false, 'negocio', false, 'citas', '{"es":"Dice que sí estuvo","en":"They say they were there"}',
    '{"es":"{cliente} dice que sí estuvo en su consulta del {dia}. Volvió a quedar abierta: mándale el total o ciérrala sin total.","en":"{cliente} says they were at the {dia} consultation. It is open again: send the total or close it with no total."}')
on conflict (key) do nothing;
commit;
