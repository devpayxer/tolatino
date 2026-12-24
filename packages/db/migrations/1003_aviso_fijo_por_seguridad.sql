-- 1003 · 24 dic · S-46 · Lo que lee el negocio cuando algo suyo se revisa por seguridad es una frase fija: sin el motivo que escribió el equipo ni el número de la solicitud.
--   Tres plantillas de avisos al negocio: el anuncio en pausa, el que vuelve a verse y el que queda fuera con una advertencia.
-- compatible: solo cambia el texto de tres plantillas; lo que la app anterior les mande de más no se usa. Repetible. Nada se borra.
-- Vuelta atrás: los textos de 0095.
begin;
set local lock_timeout = '5s';
update notif_templates set body = '{"es":"{item} está en pausa mientras lo revisamos. No se ve en tu página. Te escribimos si hace falta algo.","en":"{item} is paused while we review it. It does not show on your page. We will write if we need anything."}' where key = 'biz_help_pausa';
update notif_templates set body = '{"es":"{item} se ve otra vez en tu página. Ya terminamos de revisarlo.","en":"{item} shows again on your page. We finished reviewing it."}' where key = 'biz_help_reanuda';
update notif_templates set title = '{"es":"Quitamos un anuncio de tu página","en":"We took a listing off your page"}',
  body = '{"es":"{item} queda fuera de tu página por seguridad, y tu negocio tiene una advertencia. Si crees que es un error, escribe a Soporte.","en":"{item} stays off your page for safety, and your business has a warning. If you think it is a mistake, contact Support."}' where key = 'biz_help_sancion';
commit;
