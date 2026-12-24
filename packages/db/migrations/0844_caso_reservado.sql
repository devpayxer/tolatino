-- 24 dic (Hogar H-3) · caso_reservado: un aviso de seguridad durante una visita trata de la otra parte. Quien es del equipo de To'Latino y es esa otra parte
-- (su cuenta, su negocio, o quien va a la casa) no lo ve: ni en Soporte, ni en Colas, ni por su número. Actuar ya lo impide 0260. Quien lo abrió sí ve el suyo.
-- Lo leen lib/soporte-equipo.ts y lib/admin-colas.ts. Guardián: guardianes/fragmentos/reporte-seguridad-privado.mjs. Prueba: hogar-confianza-enganches.cjs. Idempotente; nada se borra.
begin;
set local lock_timeout = '5s';
create or replace function caso_reservado(caso bigint, staff uuid) returns boolean language sql stable as $$
  select coalesce((
    select cuenta_que_queda(c.user_id) is distinct from cuenta_que_queda(staff)
           and (cuenta_que_queda(o.user_id) = cuenta_que_queda(staff) or coalesce(es_su_negocio(staff, array[o.business_id]::text[]), false)
                or exists (select 1 from business_members m where m.id = o.member_id and cuenta_que_queda(m.user_id) = cuenta_que_queda(staff)))
      from support_cases c join operations o on o.id = c.operation_id where c.id = caso and c.topic = 'seguridad'), false)
$$;
commit;
