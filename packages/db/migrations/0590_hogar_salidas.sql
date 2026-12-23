-- 0590 · 23 dic · Hogar H-1b, pieza 1 (docs/diseno/plan/hogar-1b.md, P1 · Urgencias). El texto de ayuda de «cuántos negocios reciben cada una»
-- (sol_em_max_neg, Configuración › Hogar y Auto) decía «Los más cercanos» para los dos rubros. El despacho (lib/solicitudes.ts candEm) solo ordena por
-- cercanía en Auto; en Hogar ordena por el tiempo de llegada que dice cada negocio. El despacho no cambia: cambia lo que se dice de él.
--
-- compatible: cambia un texto; ni el valor ni los límites. Vuelta atrás: se edita en el mismo sitio. Repetible.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

update config_keys
   set help = '{"es":"Solo los Pro con 24/7 que hacen ese trabajo y llegan a ese punto: en Auto, primero los más cercanos; en Hogar, primero los que dicen que llegan antes. El primero que acepta la toma; a los demás se les cierra.","en":"Only Pro businesses on 24/7 that do that job and reach that spot: in Auto, the closest first; in Home, first the ones that say they arrive sooner. The first to accept takes it; it closes for the rest."}'::jsonb
 where key = 'sol_em_max_neg';

commit;
