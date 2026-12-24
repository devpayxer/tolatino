-- 24 dic (Hogar H-3) · Quien trabaja en Hogar y solo va a domicilio (operation = 'casa') no tiene local: lo que haya guardado como dirección es su casa. Queda como en el alta nueva y
-- en Auto (0491): sin calle y «desde casa» (su punto público, a la celda de ~500 m). «Tengo local y también voy» (operation = 'ambos') no entra. Cada fila deja su línea en la auditoría,
-- sin repetir la calle. compatible: la app anterior ya lee así los de Auto. Idempotente.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '2min';
with c as (
  update businesses set address = null, address_ref = null, works_from_home = true, updated_at = now()
   where category_id = 'NEG-HOGAR' and operation = 'casa' and (address is not null or not works_from_home)
  returning id, city_id)
insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, before, after)
select 'system', '0845', 'negocio.direccion', 'business', id, city_id, null, '{"desde_casa": true, "address": null}'::jsonb from c;
commit;
