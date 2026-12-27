-- Semilla de pruebas · 24 dic · Cuatro talleres de ejemplo que van donde está el carro no tenían su punto en el mapa (AUT-62): sin él, su página dice que todavía no atiende a domicilio.
-- «auxilio-movil-rivera» sigue sin punto a propósito (es el caso negativo de las urgencias, 0069). SOLO SANDBOX (regla 13), solo negocios de ejemplo. Idempotente.
begin;
update businesses b set geo = st_setsrid(st_makepoint(p.lng, p.lat), 4326)::geography
  from (values ('baterias-luis', -75.9731, 40.9562), ('brillo-movil-detailing', -75.9812, 40.9611), ('cerrajeria-llave-rapida', -75.9768, 40.9549), ('revision-precompra-ortiz', -75.9689, 40.9605)) p(id, lng, lat)
 where b.id = p.id and b.is_demo and b.geo is null;
commit;
