-- 0833 · 23 dic · Hogar H-3: el registro que el equipo SÍ puede revisar hoy, y los filtros de los negocios que ya existen.
--   · license_kinds 'pa_hic': el registro de contratista de remodelación del Fiscal General de PA (búsqueda pública en hic.attorneygeneral.gov). Es un REGISTRO, no una licencia, y el
--     texto lo dice. Su regla (clase registro_contratista, 'PA') entra encendida: solo permite que se vea «verificada»; ningún servicio la pide como permiso.
--   · Los siete servicios de Hogar que piden permiso siguen apagados y sin regla: qué licencia los abre en cada estado lo confirma el abogado (9s).
--   · Los filtros lic, seguro y garantia de Hogar se recalculan una vez: lo marcado a mano en el alta sale, porque nadie lo comprobó.
-- compatible: datos.
-- Vuelta atrás: update license_rules set status = 'off' where kind = 'pa_hic'.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '2min';

insert into license_kinds (key, category_id, title, can, cannot, issuer, registry_site, registry_url, number_label, sort) values
  ('pa_hic', 'NEG-HOGAR', '{"es":"Contratista de remodelación registrado en PA","en":"PA registered home improvement contractor"}',
   '{"es":"Hacer mejoras en casas con contrato, registrado ante el estado","en":"Do home improvement work under contract, registered with the state"}',
   '{"es":"Es un registro: no es una licencia de oficio ni prueba la calidad del trabajo","en":"It is a registration: it is not a trade license and does not certify the quality of the work"}',
   '{"es":"Oficina del Fiscal General de Pennsylvania","en":"Pennsylvania Office of Attorney General"}', 'hic.attorneygeneral.gov', 'https://hic.attorneygeneral.gov/', 'Registro #', 1)
on conflict (key) do nothing;
insert into license_rules (license_class, scope, kind) values ('registro_contratista', 'PA', 'pa_hic') on conflict do nothing;

update businesses b set filter_values = b.filter_values
 where b.category_id = 'NEG-HOGAR' and b.filter_values && array['lic', 'seguro', 'garantia'] and b.filter_values is distinct from filtros_derivados(b);
commit;
