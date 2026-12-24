-- 1149 · Seguridad · S-94 · Tope de fallos del día por teléfono (solo frena a los aparatos nuevos), con su aviso al dueño y al equipo; y un aparato cuya sesión se
-- cerró a distancia deja de ser conocido. `salio_solo`: la persona cerró sesión en ese mismo aparato (lib/cuenta.ts salir); cerrada de otra forma, queda en false.
-- compatible: suma una columna y dos plantillas. Idempotente.
begin;
set local lock_timeout = '5s';
alter table sessions add column if not exists salio_solo boolean not null default false;
insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, title, body) values
  ('cuenta_intentos', 'crit', null, false, 'nunca', true, true, '{"es":"Alguien intenta entrar con tu número","en":"Someone is trying to sign in with your number"}',
   '{"es":"Hubo muchos códigos equivocados desde aparatos que no conocemos. Por hoy nadie entra con un código en un aparato nuevo; en los tuyos, todo sigue igual. No compartas ningún código.","en":"There were many wrong codes from devices we do not know. For today, no one can sign in with a code on a new device; on yours, nothing changes. Do not share any code."}'),
  ('equipo_intentos', 'crit', null, false, 'nunca', true, true, '{"es":"Seguridad: muchos códigos equivocados","en":"Security: many wrong codes"}',
   '{"es":"El teléfono que termina en {fin} llegó a {n} códigos equivocados en un día. Los aparatos nuevos quedaron frenados.","en":"The phone ending in {fin} reached {n} wrong codes in a day. New devices are now blocked."}')
on conflict (key) do nothing;
commit;
