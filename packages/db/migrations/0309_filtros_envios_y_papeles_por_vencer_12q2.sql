-- 0309 · Encargo 9w-12q2. Solo expande (índices); nada se borra.
-- (1) LAUNCH «Lista admin de Envíos y Mandao sin filtros» · la lista filtra por ciudad, negocio y estado del tramo y pagina por cursor (operation_id desc):
--     cada filtro sale de un índice ordenado por el cursor, no de recorrer todo. shipments_ciudad (0270) va por fecha, no por el cursor.
-- (2) LAUNCH «Papeles: el 360° no muestra documentos; no hay lista por vencer ni pausados por papeles» · «Por vencer» (30 días) por (ciudad, vence, id);
--     «Pausados por papeles» ya sale de driver_profiles_indep_por_activar (0272, parcial por persona: solo quien está en el alta o en pausa), sin índice nuevo.
-- compatible: cinco índices nuevos; la app anterior no los usa ni los necesita.
begin;
  set local lock_timeout = '5s';
  create index if not exists shipments_ciudad_cursor_12q2 on shipments (city_id, operation_id desc);
  create index if not exists shipments_negocio_cursor_12q2 on shipments (business_id, operation_id desc) where business_id is not null;
  create index if not exists delivery_legs_estado_cursor_12q2 on delivery_legs (status, operation_id desc);
  create index if not exists delivery_legs_ciudad_estado_cursor_12q2 on delivery_legs (city_id, status, operation_id desc);
  create index if not exists driver_documents_vencen_ciudad_12q2 on driver_documents (city_id, expires_on, id) where status = 'approved';
  -- La lista «Pausados por papeles» elige quién es dentro de la base (índice driver_profiles_indep_por_activar, por persona y cursor) y NO devuelve el motivo de la
  -- pausa: devuelve solo la clase («antecedentes» o «papeles») y el papel. La app arma el motivo por motivoIndep(s, …) (sin Confianza › ver, «antecedentes» y
  -- «papeles:…» salen iguales); el guardián motivoAntecedentesSoloConfianza cubre esta función.
  create function pausados_por_papeles(p_ciudades text[], p_despues uuid, p_lim integer) returns table (persona uuid, nombre text, ciudad text, actualizado timestamptz, clase text, papel text)
    language sql stable as $$
    select p.user_id, p.display_name, p.city_id, p.updated_at,
           case when p.indep_status_reason = 'antecedentes' then 'antecedentes' else 'papeles' end,
           case when p.indep_status_reason like 'papeles:%' then substr(p.indep_status_reason, 9) end
      from driver_profiles p
     where p.indep_status = 'paused' and p.indep_status_reason ~ '^(papeles:|antecedentes$)' and (p_ciudades is null or p.city_id = any(p_ciudades)) and (p_despues is null or p.user_id > p_despues)
     order by p.user_id limit p_lim
  $$;
commit;
