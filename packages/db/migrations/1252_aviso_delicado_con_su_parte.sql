-- 1252 · En un negocio delicado, «El Compa te pasó un mensaje» sale con otro texto (0805: biz_sal_compa, biz_del_compa). Sigue siendo el mismo aviso: vive para quien vive el de siempre (Mensajes).
-- compatible: misma función, mismas columnas; la app de antes la usa igual. Nada se borra. Idempotente.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';
create or replace function aviso_vive(p_member uuid, p_tpl text) returns boolean
language sql stable as $$
  select p_member is null or exists (
    select 1 from equipo_hoy e join notif_templates t on t.key = p_tpl
     where e.member_id = p_member and (e.kind = 'owner' or (t.biz_parte is not null and e.partes && array['all', t.biz_parte])))
    or (p_tpl in ('biz_sal_compa', 'biz_del_compa') and aviso_vive(p_member, 'compa_te_paso'));
$$;
select tolatino_privilegios();
commit;
