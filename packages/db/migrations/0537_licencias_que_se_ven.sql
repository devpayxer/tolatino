-- 0537 · 22 dic · CA-7a, porción P (docs/diseno/plan/ca7a.md, P5 y P6; permisos). Las licencias que se ven y se gestionan (panel del negocio y Super Admin).
--   · licenses.biz_reason: por qué no se pudo verificar, en una lista cerrada que el NEGOCIO ve en su idioma (LIC_MOTIVO, lib/licencias-comun.ts). status_reason sigue siendo la nota
--     interna del equipo y no sale nunca del Super Admin.
--   · Seis avisos al dueño: verificada, no verificada, y vence en 30 días, en 7, mañana y vencida (el mismo ritmo que la licencia de licor, 0438). Los manda lib/licencias.ts una vez por
--     vencimiento y cuenta (notif_once). Sin grupo que los apague: perder un permiso oculta sus servicios.
--
-- compatible: una columna nula y plantillas nuevas; la app anterior no las lee.
-- Vuelta atrás: nada que deshacer; la columna y las plantillas pueden quedarse.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

alter table licenses add column if not exists biz_reason text check (biz_reason is null or biz_reason in ('no_aparece', 'numero', 'nombre', 'otro_estado', 'vencida'));

insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, biz_pref, app, title, body) values
  ('biz_licencia_ok', 'biz', null, false, 'nunca', true, false, null, 'negocio', '{"es":"Tu licencia está verificada","en":"Your license is verified"}',
    '{"es":"«{licencia}» de {negocio} coincide con el registro oficial.","en":"“{licencia}” for {negocio} matches the official registry."}'),
  ('biz_licencia_no', 'biz', null, false, 'nunca', true, false, null, 'negocio', '{"es":"No pudimos verificar tu licencia","en":"We couldn’t verify your license"}',
    '{"es":"«{licencia}» de {negocio}: {motivo} Corrígela en Tu página › Tus licencias.","en":"“{licencia}” for {negocio}: {motivo} Fix it in Your page › Your licenses."}'),
  ('biz_licencia_30', 'biz', null, false, 'nunca', true, false, null, 'negocio', '{"es":"Tu licencia vence el {fecha}","en":"Your license expires on {fecha}"}',
    '{"es":"«{licencia}» de {negocio} vence el {fecha}. Renuévala y avísanos en Tu página › Tus licencias.","en":"“{licencia}” for {negocio} expires on {fecha}. Renew it and let us know in Your page › Your licenses."}'),
  ('biz_licencia_7', 'biz', null, false, 'nunca', true, false, null, 'negocio', '{"es":"Renueva tu licencia antes del {fecha}","en":"Renew your license before {fecha}"}',
    '{"es":"«{licencia}» de {negocio} vence el {fecha}. Después de ese día, los servicios que la piden dejan de salir.","en":"“{licencia}” for {negocio} expires on {fecha}. After that day, the services that need it stop showing."}'),
  ('biz_licencia_1', 'biz', null, false, 'nunca', true, false, null, 'negocio', '{"es":"Tu licencia está por vencer","en":"Your license is about to expire"}',
    '{"es":"«{licencia}» de {negocio} vence el {fecha}. Al terminar ese día, los servicios que la piden dejan de salir hasta que se verifique la renovada.","en":"“{licencia}” for {negocio} expires on {fecha}. When that day ends, the services that need it stop showing until the renewal is verified."}'),
  ('biz_licencia_vencida', 'biz', null, false, 'nunca', true, false, null, 'negocio', '{"es":"Tu licencia venció","en":"Your license expired"}',
    '{"es":"«{licencia}» de {negocio} venció el {fecha}. Los servicios que la piden ya no salen en tu página. Manda la renovada en Tu página › Tus licencias.","en":"“{licencia}” for {negocio} expired on {fecha}. The services that need it no longer show on your page. Send the renewal in Your page › Your licenses."}')
on conflict (key) do nothing;

select tolatino_privilegios();

commit;
