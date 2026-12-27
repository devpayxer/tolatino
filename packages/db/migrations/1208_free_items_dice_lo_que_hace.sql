-- 1208 · 24 dic · KL · El límite «Free · ítems» dice lo que hace la página: en Servicios y Mercados los primeros quedan a la vista y «Ver todos» abre el resto
-- (todos los servicios se reservan); en el Menú, solo los primeros se ven y se piden. Solo cambia el texto de Configuración. Idempotente. Vuelta atrás: el texto de la 0179.
begin;
update config_keys
   set label = '{"es":"Free · ítems a la vista (Menú, Servicios, Tienda)","en":"Free · items in view (Menu, Services, Shop)"}',
       help = '{"es":"Con Free, la página enseña los primeros. En Servicios y Mercados, «Ver todos» abre el resto, y todos los servicios se reservan. En el Menú, solo esos se ven y se piden; los demás vuelven con Pro.","en":"On Free, the page shows the first ones. In Services and Markets, “See all” opens the rest, and every service can be booked. In the Menu, only those show and can be ordered; the rest come back with Pro."}'
 where key = 'free_items';
commit;
