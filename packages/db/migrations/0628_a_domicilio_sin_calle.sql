-- 24 dic (Seguridad · S-118; datos personales) · Quien solo va a domicilio (businesses.operation = 'casa') no tiene local: su dirección es la de su casa. Ninguna puerta la guarda ya
--   (alta, panel, Super Admin, importar, fusionar): la base la quita sola, y su punto público sale redondeado (0491) porque queda «desde casa».
--   Comida: «desde casa» pide además el permiso de comida casera (0859), que se declara aparte; ahí no se marca, y lo que se redondea es el punto guardado.
--   El nombre del trigger va antes que businesses_geo_publico (0491): los de una misma tabla corren por orden alfabético.
--   Guardián aDomicilioSinCalle; al revés: alrevesADomicilioSinCalle.cjs; prueba: a-domicilio-sin-calle.cjs. Idempotente.
begin;
set local lock_timeout = '5s';
create or replace function businesses_a_domicilio_sin_calle() returns trigger language plpgsql as $$
begin
  if new.operation = 'casa' then
    new.address := null;
    new.address_ref := null;
    if new.category_id = 'NEG-FOOD' then new.geo := negocio_geo_publico(new.geo, true);
    else new.works_from_home := true;
    end if;
  end if;
  return new;
end $$;
drop trigger if exists businesses_a_domicilio_sin_calle on businesses;
create trigger businesses_a_domicilio_sin_calle before insert or update on businesses for each row execute function businesses_a_domicilio_sin_calle();
with c as (
  update businesses set works_from_home = works_from_home
   where operation = 'casa' and (address is not null or address_ref is not null or (category_id <> 'NEG-FOOD' and not works_from_home)
     or (category_id = 'NEG-FOOD' and geo is distinct from negocio_geo_publico(geo, true)))
  returning id, city_id)
insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, before, after)
select 'system', '0628', 'negocio.direccion', 'business', id, city_id, null, '{"a_domicilio": true, "address": null}'::jsonb from c;
select tolatino_privilegios();
commit;
