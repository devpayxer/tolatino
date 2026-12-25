-- 1241 · Equipo E-2 (docs/diseno/plan/carril-equipo.md) · «Qué puede hacer»: los dos avisos a la persona cuando cambia lo que abre del panel. Las partes viven donde siempre
-- (business_members.panel_access); la nueva, «team» (Equipo), no se reparte a nadie aquí: la tiene la dueña («all») y a quien ella se la dé.
-- panel_said_at separa «nadie lo dijo todavía» de «Sin panel».
-- compatible: solo agrega una columna que puede ir vacía y dos plantillas; la app de antes no las usa.
begin;
alter table business_members add column if not exists panel_said_at timestamptz;
comment on column business_members.panel_said_at is 'Cuándo alguien dijo qué puede hacer esta persona en el panel (E-2). Null y sin partes = «Falta decir qué puede hacer»; con fecha y sin partes = «Sin panel».';
insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, title, body) values
  ('equipo_permisos', 'tx', null, false, 'nunca', true, false, 'cliente', '{"es": "Cambió lo que puedes hacer en {negocio}", "en": "What you can do at {negocio} changed"}',
   '{"es": "Ahora abres: {partes}.", "en": "You can now open: {partes}."}'),
  ('equipo_sin_panel', 'tx', null, false, 'nunca', true, false, 'cliente', '{"es": "Ya no abres el panel de {negocio}", "en": "You no longer open the {negocio} dashboard"}',
   '{"es": "Sigues en el equipo. Si es un error, habla con el negocio.", "en": "You are still on the team. If this is a mistake, talk to the business."}')
on conflict (key) do nothing;
commit;
