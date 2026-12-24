-- 1230 · El aviso fijo de emergencias por WhatsApp y SMS (carril Confianza, 24 dic; docs/diseno/plan/carril-confianza.md §9).
-- Donde El Compa no contesta solo (Doctores, abogados e inmigración, Profesionales), el primer escrito de cada persona a cada negocio recibe
-- un texto fijo: que el negocio contesta en su horario, el 911 y el 988. No depende de lo que escribió.
-- · compa_outbound.kind suma «aviso»: ni es de El Compa ni de una persona.
-- · notif_templates «canal_aviso_fijo»: el texto, editable en Super Admin › Notificaciones › Plantillas. La base no deja quitarle el 911 ni el 988.
-- · Configuración › El Compa: compa_aviso_fijo_dias (30), los días sin escribir para mandarlo otra vez.
-- Vuelta atrás: delete from config_keys where key = 'compa_aviso_fijo_dias'; alter table notif_templates drop constraint
--   notif_templates_aviso_fijo; delete from notif_templates where key = 'canal_aviso_fijo'. El valor «aviso» del check se queda: hay filas que lo usan.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

create or replace function pg_temp.ampliar_check(t regclass, nombre text, valores text[]) returns void language plpgsql as $$
declare d text; v text; nuevo text := '';
begin
  select pg_get_constraintdef(oid) into d from pg_constraint where conname = nombre and conrelid = t;
  if d is null then raise exception 'ampliar_check: no existe el check % de %', nombre, t; end if;
  foreach v in array valores loop
    if position(quote_literal(v) in d) = 0 then nuevo := nuevo || quote_literal(v) || '::text, '; end if;
  end loop;
  if nuevo = '' then return; end if;
  execute format('alter table %s drop constraint %I', t, nombre);
  execute format('alter table %s add constraint %I %s', t, nombre, replace(d, 'ARRAY[', 'ARRAY[' || nuevo));
end $$;
do $$ begin perform pg_temp.ampliar_check('compa_outbound', 'compa_outbound_kind_check', array['aviso']); end $$;

insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, biz_pref, app, title, body) values
  ('canal_aviso_fijo', 'tx', null, true, 'sin_push', false, true, null, 'cliente',
    '{"es":"Primer mensaje a un negocio por WhatsApp o SMS (911 y 988)","en":"First message to a business by WhatsApp or SMS (911 and 988)"}',
    '{"es":"Mensaje automático de To''Latino. El negocio te contesta en su horario. Emergencia: llama al 911. En crisis: llama o escribe al 988. STOP para salir.","en":"Automatic message from To''Latino. The business replies during its hours. Emergency: call 911. In crisis: call or text 988. Reply STOP to opt out."}')
on conflict (key) do nothing;
alter table notif_templates drop constraint if exists notif_templates_aviso_fijo;
-- compatible: el check solo mira la fila «canal_aviso_fijo», que nace en esta migración; la app anterior no la conoce ni la escribe sola, y las demás plantillas lo cumplen siempre.
alter table notif_templates add constraint notif_templates_aviso_fijo check (key <> 'canal_aviso_fijo'
  or (body->>'es' ~ '\m911\M' and body->>'es' ~ '\m988\M' and body->>'en' ~ '\m911\M' and body->>'en' ~ '\m988\M'));

insert into config_keys (key, min, max, def, unit, section, label, help, editable, bloqueo, edit_in, sort) values
  ('compa_aviso_fijo_dias', 7, 365, 30, '{"es":"días","en":"days"}', 'compa', '{"es":"Aviso del 911 y el 988 por WhatsApp y SMS: cuándo se repite","en":"911 and 988 notice by WhatsApp and SMS: when it repeats"}',
    '{"es":"En Doctores, abogados y Profesionales, el primer mensaje de una persona a un negocio recibe un texto fijo con el 911 y el 988. Se manda otra vez si pasa estos días sin escribirle. El texto se cambia en Notificaciones › Plantillas.","en":"In Doctors, lawyers and Professionals, a person''s first message to a business gets a fixed text with 911 and 988. It goes out again if they go this many days without writing. The text is edited in Notifications › Templates."}', true, null, null, 230)
on conflict (key) do nothing;
commit;
