-- Semilla de pruebas · 23 dic · El centro de los códigos postales de las cinco ciudades (geo_zips). SOLO SANDBOX (regla 13). La base sembrada y la del CI no cargan las direcciones
-- del Censo (infra/direcciones/generar.sh): sin esto, una casa que no se ubicó no tiene centro de código postal y la zona del negocio no la puede medir. Centros del Censo (ZCTA).
-- Idempotente: donde ya está el mapa de verdad no toca nada, y su carga manda después (on conflict do update).
begin;

insert into geo_zips (zip, state, place, geom) values
  ('18201', 'PA', 'Hazleton', st_setsrid(st_point(-75.953925, 40.951974), 4326)),
  ('18202', 'PA', 'Hazleton', st_setsrid(st_point(-76.045987, 40.954433), 4326)),
  ('18101', 'PA', 'Allentown', st_setsrid(st_point(-75.469505, 40.603231), 4326)),
  ('18102', 'PA', 'Allentown', st_setsrid(st_point(-75.476203, 40.607938), 4326)),
  ('18103', 'PA', 'Allentown', st_setsrid(st_point(-75.488926, 40.570308), 4326)),
  ('18104', 'PA', 'Allentown', st_setsrid(st_point(-75.546853, 40.611658), 4326)),
  ('18109', 'PA', 'Allentown', st_setsrid(st_point(-75.441922, 40.635486), 4326)),
  ('18701', 'PA', 'Wilkes-Barre', st_setsrid(st_point(-75.885302, 41.243237), 4326)),
  ('18702', 'PA', 'Wilkes-Barre', st_setsrid(st_point(-75.757439, 41.230478), 4326)),
  ('18705', 'PA', 'Wilkes-Barre', st_setsrid(st_point(-75.842772, 41.271848), 4326)),
  ('18706', 'PA', 'Wilkes-Barre', st_setsrid(st_point(-75.914803, 41.203289), 4326)),
  ('18503', 'PA', 'Scranton', st_setsrid(st_point(-75.667703, 41.41008), 4326)),
  ('18504', 'PA', 'Scranton', st_setsrid(st_point(-75.705416, 41.42347), 4326)),
  ('18505', 'PA', 'Scranton', st_setsrid(st_point(-75.648355, 41.387986), 4326)),
  ('18508', 'PA', 'Scranton', st_setsrid(st_point(-75.658252, 41.455072), 4326)),
  ('18509', 'PA', 'Scranton', st_setsrid(st_point(-75.643228, 41.430641), 4326)),
  ('18510', 'PA', 'Scranton', st_setsrid(st_point(-75.643713, 41.407325), 4326)),
  ('19601', 'PA', 'Reading', st_setsrid(st_point(-75.936935, 40.360982), 4326)),
  ('19602', 'PA', 'Reading', st_setsrid(st_point(-75.916724, 40.327563), 4326)),
  ('19604', 'PA', 'Reading', st_setsrid(st_point(-75.90947, 40.358299), 4326)),
  ('19605', 'PA', 'Reading', st_setsrid(st_point(-75.946123, 40.39857), 4326)),
  ('19611', 'PA', 'Reading', st_setsrid(st_point(-75.942857, 40.324674), 4326))
on conflict (zip) do nothing;

commit;
