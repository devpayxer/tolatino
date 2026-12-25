-- 24 dic (Seguridad · S-118) · Con la cuenta del dueño suspendida, equipo_hoy (1353) no lo cuenta. Un aviso que solo es suyo (dinero, licencia, una cita que nadie más abre) no se pierde: se guarda
--   y lo ve cuando su cuenta vuelve. Mientras tanto no lo abre ni le suena: eso lo dice aviso_vive, que no cambia. Es la función de la 1242 entera más esa fila. Guardián avisosDelEquipo. Idempotente.
-- compatible: la misma firma y las mismas columnas; solo devuelve además al dueño suspendido, y el aviso se le guarda como cualquier otro. Vuelta atrás: la función de la 1242.
begin;
set local lock_timeout = '5s';
create or replace function avisos_equipo(p_negocio text, p_tpl text, p_ref_kind text, p_ref_id text, p_asignada uuid default null)
returns table (user_id uuid, member_id uuid, duena boolean, asignada boolean, fuera boolean)
language sql stable as $$
  with t as (select biz_parte, biz_pref, biz_suyo from notif_templates where key = p_tpl),
  asg as (
    select o.member_id from operations o where p_ref_kind = 'appointment' and o.number = p_ref_id and o.business_id = p_negocio
    union all select o.member_id from help_requests h join operations o on o.id = h.operation_id where p_ref_kind = 'help' and h.number = p_ref_id and h.business_id = p_negocio),
  e as (
    select q.user_id, q.member_id, q.kind, q.viva, q.kind = 'owner' as duena,
           q.kind = 'owner' or (t.biz_parte is not null and q.partes && array['all', t.biz_parte]) as puede,
           (q.member_id in (select a.member_id from asg a where a.member_id is not null) or coalesce(q.user_id = p_asignada, false)) as asignada,
           t.biz_suyo as suyo, t.biz_pref as pref
      from (select member_id, business_id, user_id, kind, partes, true as viva from equipo_hoy
            union all select m.id, m.business_id, m.user_id, m.kind, array['all']::text[], false from business_members m join businesses b on b.id = m.business_id join users u on u.id = m.user_id
             where m.kind = 'owner' and m.status = 'active' and m.leaving is null and m.panel_off_at is null and b.status <> 'merged' and cuenta_estado(u.status, u.status_until) = 'suspended') q cross join t where q.business_id = p_negocio),
  s as (select coalesce(bool_or(e.asignada and e.puede and e.viva), false) as hay from e)
  select distinct on (e.user_id) e.user_id, e.member_id, e.duena, e.asignada,
         not e.duena and not exists (select 1 from member_notif_prefs p where p.member_id = e.member_id and p.pref = 'turno' and not p.off) and not equipo_en_turno(e.member_id)
    from e cross join s
   where e.puede and (e.duena or e.asignada or (e.kind <> 'renter' and not (e.suyo and s.hay)))
     and not exists (select 1 from member_notif_prefs p where p.member_id = e.member_id and p.pref = e.pref and p.off)
   order by e.user_id, e.duena desc, e.asignada desc;
$$;
select tolatino_privilegios();
commit;
