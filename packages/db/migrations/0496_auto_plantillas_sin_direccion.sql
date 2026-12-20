-- 0496 · 20 dic · C-2b de Auto, primera parte (decisión CT): las plantillas de lo que se COTIZA o se pregunta como pieza piden ciudades, no lugares exactos.
-- Una cotización («pq») o una pieza («pz») de Auto va a hasta 3 negocios y todos leen las respuestas antes de que la persona elija; por eso esas
-- respuestas no llevan direcciones (la regla del lugar de la 0494 ya deja esas solicitudes sin casa ni punto). La dirección, si hace falta, se pide
-- al reservar, con su puerta propia. Aquí se cambian las preguntas de plantilla (service_templates.questions) de las subcategorías cuyo perfil
-- (subcategory_profiles.cta) es 'cotizar' o 'piezas' que pedían un lugar exacto:
--   · NEG-AUTO-39 traslado_local_de_un_vehiculo, pregunta 1: «¿Dónde se recoge y a dónde se lleva?» → «¿De qué ciudad a qué ciudad?»
--   · NEG-AUTO-39 traslado_desde_o_hacia_subasta, pregunta 1: «¿Qué subasta o ubicación?» → «¿Qué subasta y en qué ciudad?»
--   · NEG-AUTO-30 servicio_en_el_local_de_la_empresa, pregunta 1: «¿Dónde están los vehículos?» → «¿En qué ciudad están los vehículos?»
-- Las respuestas van por POSICIÓN (la cita y la solicitud copian la pregunta junto a cada respuesta, 0487): cada pregunta se reemplaza en su sitio;
-- ninguna se quita ni se mueve. Solo cambia la pregunta si todavía dice, en español y en inglés, el texto de la carga inicial (0485): una que el Super Admin ya cambió se
-- queda como está. Repetible: una segunda corrida no encuentra el texto viejo y no cambia nada.
-- Las preguntas de las subcategorías que se RESERVAN (o se piden como urgencia) no cambian: esas respuestas solo las lee el negocio elegido.
-- La fuente de la carga inicial (packages/db/catalogo/auto.json, versión 2) dice lo mismo que esta migración.
-- compatible: solo cambia el texto de tres preguntas; la forma (arreglo de hasta 3 {es, en}) y el número de preguntas de cada plantilla son los
-- mismos, así que la app anterior las lee y las copia igual.
-- Vuelta atrás: no hace falta para la app anterior. Si se quisiera el texto de antes, una migración aparte hace el mismo cambio al revés (el texto
-- viejo está en la 0485 y arriba). Nada se borra.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

update service_templates t
   set questions = jsonb_set(t.questions, array[c.pos::text], jsonb_build_object('es', c.es, 'en', c.en), false),
       updated_at = now()
  from (values
    ('NEG-AUTO-39', 'traslado_local_de_un_vehiculo', 0, '¿Dónde se recoge y a dónde se lleva?', 'Pickup and drop-off locations?', '¿De qué ciudad a qué ciudad?', 'From which city to which city?'),
    ('NEG-AUTO-39', 'traslado_desde_o_hacia_subasta', 0, '¿Qué subasta o ubicación?', 'Which auction or location?', '¿Qué subasta y en qué ciudad?', 'Which auction, and in which city?'),
    ('NEG-AUTO-30', 'servicio_en_el_local_de_la_empresa', 0, '¿Dónde están los vehículos?', 'Where are the vehicles located?', '¿En qué ciudad están los vehículos?', 'Which city are the vehicles in?')
  ) as c (sub, key, pos, viejo, viejo_en, es, en)
  join subcategory_profiles p on p.subcategory_id = c.sub and p.cta in ('cotizar', 'piezas')
 where t.subcategory_id = c.sub and t.key = c.key
   and jsonb_array_length(t.questions) > c.pos
   and t.questions -> c.pos ->> 'es' = c.viejo and t.questions -> c.pos ->> 'en' = c.viejo_en;

select tolatino_privilegios();
commit;
