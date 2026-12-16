-- Semilla de pruebas · C-016 · Los especiales de la noche en eventos de la semilla 0035, para ver «Esta semana» del Inicio («Esta noche primero»),
-- la ficha del evento y el Super Admin con algo. SOLO SANDBOX (decisión I; regla 13: nunca corre contra producción).
-- Idempotente: solo escribe en un evento que todavía no tiene especiales (si el negocio ya los cambió en el sandbox, se respetan).
-- hasta = minuto del día (120 = 2 AM: acaba de madrugada) o null («toda la noche»).
begin;

update events e set specials = x.esp
from (values
  ('la-terraza-night', 'Jueves de Bachata en Vivo', '[
     {"t":{"es":"Cubetazo 2×$20","en":"Bucket 2 for $20"},"hasta":1380},
     {"t":{"es":"Damas gratis","en":"Ladies free"},"hasta":1350},
     {"t":{"es":"Hookah 2×1","en":"Hookah 2 for 1"},"hasta":120},
     {"t":{"es":"Tacos a $1","en":"$1 tacos"},"hasta":null}]'::jsonb),
  ('la-terraza-night', 'DJ Adonis · Dembow hasta abajo', '[
     {"t":{"es":"Entrada gratis antes de las 11","en":"Free entry before 11"},"hasta":1380},
     {"t":{"es":"Botella con mezcladores","en":"Bottle with mixers"},"hasta":null}]'::jsonb),
  ('cantina-don-beto', 'Banda La Dinastía en vivo', '[
     {"t":{"es":"Cubetazo $15","en":"$15 bucket"},"hasta":1320},
     {"t":{"es":"Alitas 2×1","en":"Wings 2 for 1"},"hasta":null}]'::jsonb),
  ('sabor-dominicano', 'Noche de merengue en vivo', '[
     {"t":{"es":"Picadera para cuatro $25","en":"Sampler for four $25"},"hasta":null}]'::jsonb)
) as x(biz, titulo, esp)
where e.business_id = x.biz and e.title->>'es' = x.titulo and e.specials = '[]'::jsonb;

commit;
