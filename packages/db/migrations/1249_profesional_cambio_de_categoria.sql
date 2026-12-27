-- 1249 · Equipo · JT (docs/diseno/plan/carril-equipo.md, E-2) · Cuando un negocio pasa a una categoría o especialidad donde «Profesional» no se puede dar, quien lo tenía pierde ese
-- puesto en ese momento (lib/equipo-permisos › quitarProfesional) y el dueño recibe este aviso para que elija otro. A la persona le llega el que ya existía (equipo_sin_panel).
-- compatible: solo agrega una plantilla; la app de antes no la usa.
begin;
set local lock_timeout = '5s';
insert into notif_templates (key, grp, sms, sms_mode, push, push_private, app, biz_pref, biz_parte, title, body) values
  ('biz_equipo_sin_puesto', 'biz', false, 'nunca', true, false, 'negocio', 'equipo', 'team', '{"es": "Elige otro puesto en tu equipo", "en": "Pick another role on your team"}', '{"es": "{negocio} cambió de categoría y ahí «Hoy y pedidos» sola ya no se puede dar. Dinos qué puede hacer: {personas}. Si atienden citas, dales «Mis citas».", "en": "{negocio} changed category, and “Today and orders” can’t be given on its own there. Tell us what they can do: {personas}. If they take bookings, give them “My bookings”."}')
  on conflict (key) do nothing;
select tolatino_privilegios();
commit;
