-- 24 dic (Seguridad · S-118) · En la llamada de un envío, «el negocio» es quien abre Hoy o Entrega HOY: la función de la 0292 leía el equipo por su cuenta. Ahora pregunta a equipo_hoy_puede,
--   como lib/llamada.ts. Lo demás, igual. Guardián equipoUnaSolaPuerta. Idempotente.
-- compatible: la misma firma y la misma respuesta sí o no; quien abre Hoy o Entrega hoy sigue llamando. Vuelta atrás: la función de la 0292.
begin;
set local lock_timeout = '5s';
create or replace function llamada_quien_es(p_leg bigint, p_de text, p_user uuid, p_hash text) returns boolean language sql stable as $$
  select coalesce((select case p_de
      when 'driver' then p_user is not null and d.user_id is not distinct from p_user
      when 'requester' then p_user is not null and s.requested_by is not distinct from p_user
      when 'business' then p_user is not null and equipo_hoy_puede(s.business_id, p_user, array['ord', 'dlv'])
      when 'counterpart' then p_hash is not null and exists (select 1 from shipment_parties p where p.id in (l.pickup_party_id, l.dropoff_party_id) and p.role = p_de and p.phone_hash = p_hash)
      when 'origin' then p_hash is not null and exists (select 1 from shipment_parties p where p.id in (l.pickup_party_id, l.dropoff_party_id) and p.role = p_de and p.phone_hash = p_hash)
      else false end
    from delivery_legs l join shipments s on s.operation_id = l.operation_id left join delivery_drivers d on d.id = l.driver_id where l.id = p_leg), false)
$$;
select tolatino_privilegios();
commit;
