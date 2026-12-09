-- 0314 · Encargo 9w-con (parte 2): la guía de El Compa del panel conoce Panel › Envíos (la sección y su Cobros de independientes, solo lectura).
-- Solo agrega filas (nada se borra: estados). Idempotente. Las pantallas solo existen con «reparto.envios» encendido en la ciudad (apagado de fábrica).
begin;
insert into compa_panel_guide (code, ruta, parte, needs, title, what, help_slugs, words, sort) values
  ('envios', 'envios', 'dlv', 'always', '{"es":"Envíos","en":"Shipments"}',
    '{"es":"Los envíos de tu negocio (llevar, recoger, ida y vuelta): su estado, «Ya está listo», el link de tu cliente y volver a buscar si nadie lo tomó.","en":"Your business shipments (deliver, pick up, round trip): their status, Ready, your customer link and searching again if no one took it."}',
    '{panel-envios}', '{envio,envios,enviar,mandar,recoger,ida y vuelta,independiente,nadie lo tomo,volver a buscar,shipment,shipments,deliver,round trip,search again}', 156),
  ('envios/cobros', 'envios/cobros', 'dlv', 'always', '{"es":"Repartidores independientes","en":"Independent drivers"}',
    '{"es":"Lo que costaron los viajes que tomó un independiente en los últimos 30 días, solo para leer.","en":"What trips taken by an independent driver cost in the last 30 days, read only."}',
    '{panel-envios}', '{independiente,independientes,costo de envios,cuanto costaron,independent,cost}', 157)
on conflict (code) do update set ruta = excluded.ruta, parte = excluded.parte, needs = excluded.needs, title = excluded.title, what = excluded.what,
  help_slugs = excluded.help_slugs, words = excluded.words, sort = excluded.sort;
commit;
