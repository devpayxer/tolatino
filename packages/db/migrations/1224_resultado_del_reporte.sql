-- 23 dic (carril Confianza, pieza 1 · COM-10) · El resultado del reporte de una persona o de una conversación llega a quien lo mandó (la hoja de Reportar lo
-- promete). Tres textos: tomamos medidas, no hay una falta, o lo revisamos y cerramos el caso. Nunca a quién ni qué sanción, ni el motivo del equipo: por eso no
-- llevan variables. Los usan decidirRepUsr y decidirChat. Guardián reporteConResultado.
-- compatible: solo suma tres plantillas; la app anterior no las usa.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';
insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, biz_pref, app, title, body) values
  ('rep_rev_ok', 'mod', null, false, 'nunca', true, false, null, 'cliente', '{"es":"Revisamos tu reporte","en":"We reviewed your report"}',
    '{"es":"Lo revisamos y tomamos medidas. Por privacidad no decimos cuáles. Gracias por avisarnos.","en":"We reviewed it and took action. For privacy we don''t say what. Thanks for telling us."}'),
  ('rep_rev_no', 'mod', null, false, 'nunca', true, false, null, 'cliente', '{"es":"Revisamos tu reporte","en":"We reviewed your report"}',
    '{"es":"Lo revisamos y no encontramos una falta a las reglas. Si pasa algo más, puedes reportarlo otra vez.","en":"We reviewed it and found nothing that breaks the rules. If something else happens, you can report it again."}'),
  ('rep_rev_fin', 'mod', null, false, 'nunca', true, false, null, 'cliente', '{"es":"Revisamos tu reporte","en":"We reviewed your report"}',
    '{"es":"Lo revisamos y cerramos el caso. Si pasa algo más, puedes reportarlo otra vez.","en":"We reviewed it and closed the case. If something else happens, you can report it again."}')
on conflict (key) do nothing;
select tolatino_privilegios();
commit;
