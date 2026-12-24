-- 24 dic (Hogar H-3) · La licencia que vence con visitas ya confirmadas. licencia_para(negocio, artículo) responde, para el permiso que pide ese servicio (o su subcategoría):
--   'vale' (permiso_vigente, 0532, dice que sí a todos) · 'vencida' (alguno no vale hoy y lo tuvo: licencia suya de esa clase con la fecha pasada en su ciudad, o que el equipo dio por vencida)
--   · 'falta' (no vale y no es que venciera: nunca la tuvo, se retiró o la renovación está en revisión) · nulo (no pide permiso).
-- Lo usa lib/cita-licencia.ts: solo 'vencida' marca la cita (details.lic_vencida) y solo 'vale' la quita. Una renovación en revisión no cambia nada.
-- compatible: una función y dos plantillas nuevas (el índice va aparte, en 0847).
-- Vuelta atrás: apagar el barrido; las marcas pueden quedarse. Idempotente.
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
                                    and (l.status = 'expired' or (l.status = 'valid' and l.expires_on < fecha_en_ciudad(l.city_id, now())))) then 'vencida'
                    else 'falta' end as v from n)
  select case when bool_or(v = 'vencida') then 'vencida' when bool_or(v = 'falta') then 'falta' when bool_and(v = 'vale') then 'vale' end from e
$$;

insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, sms_enlace, title, body) values
  ('cita_lic_vencida', 'tx', 'cit', false, 'nunca', true, false, 'cliente', false, '{"es":"La licencia de {negocio} venció","en":"{negocio}’s license expired"}',
   '{"es":"La licencia para {svc} venció. Tu cita del {dia} sigue en pie. Si prefieres cancelarla, no te cuesta nada y tu depósito vuelve completo.","en":"The license for {svc} expired. Your {dia} booking still stands. If you would rather cancel, it is free and your full deposit comes back."}'),
  ('cita_lic_renovada', 'tx', 'cit', false, 'nunca', true, false, 'cliente', false, '{"es":"{negocio} ya renovó su licencia","en":"{negocio} renewed its license"}',
   '{"es":"La licencia para {svc} está al día otra vez. Tu cita del {dia} sigue igual.","en":"The license for {svc} is current again. Your {dia} booking stays the same."}')
on conflict (key) do nothing;
commit;
