-- 0849 · 24 dic (Hogar H-3) · licencia_para (0846) cuenta también la licencia que el equipo comprobó y dejó de valer sin que pasara su fecha: retirada por el equipo, que ya no aparece,
--   que el negocio quitó, o que lleva 3 días en revisión. Antes, mandar la renovación la víspera de vencer dejaba al cliente sin aviso. Los tres primeros días de revisión no cambian nada.
--   El aviso dice «no está al día», que es verdad en todos los casos.
-- compatible: misma función, misma firma y mismas respuestas; dos textos que nadie editó.
-- Vuelta atrás: volver a aplicar la función de 0846. Idempotente.
begin;
set local lock_timeout = '5s';
create or replace function licencia_para(p_business text, p_item bigint) returns text language sql stable as $$
  with n as (
    select t.license_need as clase from items i join service_templates t on t.id = i.template_id where i.id = p_item and i.business_id = p_business and t.control = 'permiso' and t.license_need is not null
    union
    select p.license_need from items i join subcategorias_piden_permiso p on p.subcategory_id = i.subcategory_id where i.id = p_item and i.business_id = p_business
       and not (i.created_at < p.control_at and (p.control_grace_until is null or now() < p.control_grace_until))),
  e as (select case when permiso_vigente(p_business, n.clase) then 'vale'
                    when exists (select 1 from licenses l join license_rules r on r.kind = l.kind and r.license_class = n.clase
                                  where l.business_id = p_business and l.member_id is null
                                    and (l.status = 'expired' or (l.status = 'valid' and l.expires_on < fecha_en_ciudad(l.city_id, now()))
                                         or (l.verified_at is not null and (l.status in ('revoked', 'not_found', 'withdrawn') or (l.status = 'review' and l.updated_at < now() - interval '3 days'))))) then 'vencida'
                    else 'falta' end as v from n)
  select case when bool_or(v = 'vencida') then 'vencida' when bool_or(v = 'falta') then 'falta' when bool_and(v = 'vale') then 'vale' end from e
$$;
update notif_templates set title = '{"es":"La licencia de {negocio} no está al día","en":"{negocio}’s license is not current"}',
  body = '{"es":"La licencia para {svc} no está al día. Tu cita del {dia} sigue en pie. Si prefieres cancelarla, no te cuesta nada y tu depósito vuelve completo.","en":"The license for {svc} is not current. Your {dia} booking still stands. If you would rather cancel, it is free and your full deposit comes back."}'
 where key = 'cita_lic_vencida' and edited_by is null;
commit;
