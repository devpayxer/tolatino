-- 0758 · 24 dic · Hogar H-2, repaso: dos casos que la 0757 dejaba fuera de la licencia de mudanza, y el texto del aviso de un presupuesto que venció.
--   · Un servicio sin subcategoría (de antes del catálogo) de un negocio de mudanza pide la licencia igual: se mira la subcategoría del negocio.
--   · «Ya la renové»: la licencia vuelve a revisión con su fecha vieja hasta que el equipo ponga la nueva. En revisión cuenta como declarada, igual que la primera vez.
--   · pq_exp sale también cuando alguno contestó «no lo hacemos» y los demás no contestaron: el texto ya no dice que nadie respondió. Solo si nadie lo cambió en el panel.
-- compatible: la misma función y el mismo aviso. Vuelta atrás: la función de la 0757. Repetible.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

create or replace function solicitud_admitida(p_negocio text, p_sub text) returns boolean language sql stable set search_path = public, pg_temp as $$
  select case when p_sub is distinct from 'NEG-HOGAR-47' and not (p_sub is null and exists (select 1 from businesses n where n.id = p_negocio and 'NEG-HOGAR-47' = any (n.subcategory_ids))) then true else exists (
    select 1 from businesses b join cities ci on ci.id = b.city_id join licenses l on l.business_id = b.id
      join license_rules r on r.kind = l.kind and r.license_class = 'licencia_mudanza' and r.status = 'on'
       and r.scope = case when exists (select 1 from license_rules x where x.license_class = 'licencia_mudanza' and x.scope = ci.state) then ci.state else 'US' end
     where b.id = p_negocio and l.member_id is null and l.status in ('review', 'valid') and btrim(coalesce(l.number, '')) <> ''
       and (l.status = 'review' or coalesce(l.expires_on >= fecha_en_ciudad(l.city_id, now()), true))) end
$$;

update notif_templates set title = '{"es":"Tus presupuestos vencieron sin precio","en":"Your estimate request ended with no price"}',
       body = '{"es":"Pasó el plazo de {num} y nadie te dio un precio. Puedes mandarla otra vez o elegir otros negocios.","en":"The time for {num} passed and no one gave you a price. You can send it again or pick other businesses."}'
 where key = 'pq_exp' and title->>'es' = 'Nadie respondió tus presupuestos' and body->>'es' = 'Pasó el plazo de {num} sin respuesta. Puedes mandarla otra vez o elegir otros negocios.';

select tolatino_privilegios();
commit;
