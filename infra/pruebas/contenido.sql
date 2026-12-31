-- Sandbox · contenido de muestra extra (16 dic). SOLO SANDBOX (decisión I; regla 13: nunca corre contra producción).
-- «Hoy en el barrio» solo tenía novedades de un negocio (Sabor Dominicano, semilla 0008). Aquí se suman 8 negocios de muestra (is_demo) de Hazleton, de
-- categorías distintas, con 2 o 3 novedades cada uno (tipos «hoy», «novedad» y «aviso»; sin ofertas: una oferta se cobra, y esta no trae su producto).
-- Para que entren en Hoy el negocio necesita el módulo Novedades encendido (modules_on 'nov'); ya son Pro. Se enciende SOLO en estos negocios de muestra.
-- Las fotos salen de las del propio negocio (la semilla ya las trae de Pexels; hoy.ts cae a ellas cuando la novedad no tiene foto).
-- No está en infra/pruebas/semilla/ (esa carpeta la carga también el CI). Lo corre infra/pruebas/deploy.sh ANTES de vivo.sql; vivo.sql las pone al día
-- cada día (están en su lista de novedades de muestra). Repetible: llave negocio + título; otra vuelta no cambia nada.
-- 18 dic (fundador: «necesito full de data para visualizar todo el tiempo») · Más abajo, lo que faltaba para que cada pantalla se vea llena a cualquier
-- hora y día (inventario: scripts/pruebas/cobertura-sandbox.sql). Todo en negocios de ejemplo (is_demo) y vecinos de prueba (+1570555xxxx); solo se llena
-- lo que está VACÍO (nunca se pisa un valor puesto) y cada parte se salta lo que ya existe: otra vuelta no cambia nada.
-- Va por partes, cada una en su transacción (22 dic): en una sola, un fallo de cualquier bloque dejaba fuera todo lo demás (así Hogar no quedó encendida). Hogar va primero.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '60s';
-- 22 dic · Hogar encendida en el SANDBOX. El fundador pidió encenderla por él («puedes encender hogar por mi?»). Producción no lee este archivo: ahí la
-- enciende una persona en Super Admin > Catálogo. Hace lo mismo que catExperiencia (acciones-catalogo.ts): la misma exigencia y su renglón de auditoría.
-- UNA sola vez: si Hogar ya se encendió o se apagó alguna vez (hay renglón), no se toca, para no deshacer lo que decida una persona en el Super Admin.
do $hogar$
declare
  fams int;
  perfiles int;
  era boolean;
begin
  if legal_entorno() <> 'pruebas' then
    raise exception 'candado: esta base no dice que es el sandbox (legal_entorno() <> pruebas)';
  end if;
  select catalog_on into era from categories where id = 'NEG-HOGAR' for update;
  if era is distinct from false or exists (select 1 from audit_entries where target_kind = 'category' and target_id = 'NEG-HOGAR'
       and action in ('catalogo.cat.experiencia_encender', 'catalogo.cat.experiencia_apagar')) then
    return;
  end if;
  select count(*) into fams from catalog_families where category_id = 'NEG-HOGAR' and status = 'on';
  select count(*) into perfiles from subcategories s join subcategory_profiles p on p.subcategory_id = s.id
    join catalog_families f on f.category_id = s.category_id and f.key = p.family and f.status = 'on'
   where s.category_id = 'NEG-HOGAR' and s.status = 'on';
  if fams = 0 or perfiles = 0 then
    return;   -- el catálogo de Hogar (0530) todavía no está: la próxima vuelta
  end if;
  update categories set catalog_on = true where id = 'NEG-HOGAR';
  insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, before, after, reason)
  select 'system', null, 'catalogo.cat.experiencia_encender', 'category', 'NEG-HOGAR',
         jsonb_build_object('categoria', c.name->>'es', 'experiencia', 'apagada'),
         jsonb_build_object('experiencia', 'encendida', 'familias', fams, 'perfiles', perfiles,
           'negocios', (select count(*) from businesses b where b.category_id = c.id and b.status = 'active') || ' negocios'),
         'Encendida en el sandbox a pedido del fundador (22 dic)'
    from categories c where c.id = 'NEG-HOGAR';
end $hogar$;
commit;

begin;
set local lock_timeout = '5s';
set local statement_timeout = '60s';

do $contenido$
begin
  -- Mismo candado que vivo.sql: solo una base que DICE que es el sandbox.
  if to_regprocedure('public.legal_entorno()') is null or legal_entorno() <> 'pruebas' then
    raise exception 'candado: esta base no dice que es el sandbox (legal_entorno() <> pruebas); el contenido de muestra no corre aqui';
  end if;
end $contenido$;

update businesses set modules_on = array(select distinct x from unnest(modules_on || array['nov']) x)
 where is_demo and city_id = 'hzl' and not ('nov' = any(modules_on))
   and id in ('barberia-el-primo', 'panaderia-la-espiga', 'auto-taller-la-familia', 'cantina-don-beto', 'boutique-yaritza', 'bodega-don-pepe', 'ingles-para-todos', 'parroquia-santa-maria');

insert into business_posts (business_id, city_id, kind, title, body, aviso, publish_at, created_at)
select v.negocio, 'hzl', v.kind, v.titulo, v.cuerpo, v.aviso::jsonb, now() - v.hace, now() - v.hace
  from (values
    ('barberia-el-primo', 'hoy', 'Hay sillas libres hasta las 3 PM', 'Entra sin cita, te atendemos en 15 minutos.', null, interval '1 hour'),
    ('barberia-el-primo', 'novedad', 'Llegó Yuniel, barbero de fades', 'Ya atiende de martes a sábado. Cita por la app o llama al local.', null, interval '9 hours'),
    ('barberia-el-primo', 'aviso', 'Este sábado abrimos desde las 8 AM', 'Hay fila de primera comunión y queremos que nadie espere.', '{"day": "Sábado", "hrs": "ext", "hrsT": "8 AM – 6 PM"}', interval '19 hours'),

    ('panaderia-la-espiga', 'hoy', 'Pan de agua caliente a las 7', 'Salen dos tandas. Si llamas antes, te guardamos el tuyo.', null, interval '2 hours'),
    ('panaderia-la-espiga', 'novedad', 'Bizcocho de tres leches por encargo', 'Se pide con 48 horas. Hay de 8 y de 12 porciones.', null, interval '8 hours'),

    ('auto-taller-la-familia', 'novedad', 'Revisión de frenos sin costo esta semana', 'Te decimos cómo están antes de tocar nada, y el precio por adelantado.', null, interval '3 hours'),
    ('auto-taller-la-familia', 'hoy', 'Tenemos turno para cambio de aceite hoy', 'Llega antes de las 4 PM y sales en media hora.', null, interval '11 hours'),
    ('auto-taller-la-familia', 'aviso', 'El viernes cerramos a las 4 PM', 'Reunión de proveedores. El sábado abrimos normal.', '{"day": "Viernes", "hrs": "early", "hrsT": "8 AM – 4 PM"}', interval '20 hours'),

    ('cantina-don-beto', 'novedad', 'Este viernes toca banda en vivo', 'Entrada libre antes de las 10 PM. Cocina abierta hasta tarde.', null, interval '4 hours'),
    ('cantina-don-beto', 'aviso', 'Los jueves abrimos hasta las 2 AM', 'Karaoke latino desde las 9 de la noche.', '{"day": "Jueves", "hrs": "late", "hrsT": "5 PM – 2 AM"}', interval '14 hours'),

    ('boutique-yaritza', 'novedad', 'Llegaron los vestidos de la temporada', 'Tallas de la 4 a la 16. Pasa a probártelos sin compromiso.', null, interval '5 hours'),
    ('boutique-yaritza', 'hoy', 'Quedan pocas carteras de la nueva colección', 'Son piezas únicas, una por color.', null, interval '13 hours'),

    ('bodega-don-pepe', 'hoy', 'Llegó el plátano maduro y la yuca fresca', 'Del camión de esta mañana. Alcanza hasta el mediodía.', null, interval '2 hours'),
    ('bodega-don-pepe', 'novedad', 'Ya tenemos el queso frito para freír', 'Dos tamaños. Pregunta en el mostrador.', null, interval '10 hours'),
    ('bodega-don-pepe', 'aviso', 'El domingo abrimos de 8 AM a 2 PM', 'Después de la misa, pasa por tus compras de la semana.', '{"day": "Domingo", "hrs": "early", "hrsT": "8 AM – 2 PM"}', interval '21 hours'),

    ('ingles-para-todos', 'novedad', 'Abrimos inscripciones para el grupo de las noches', 'Lunes y miércoles, de 6 a 8 PM. Nivel principiante, cupo de 12 personas.', null, interval '6 hours'),
    ('ingles-para-todos', 'hoy', 'Quedan 4 lugares en la clase de esta noche', 'Puedes venir a probar una clase sin pagar.', null, interval '15 hours'),

    ('parroquia-santa-maria', 'aviso', 'Misa en español el domingo a las 12 del día', 'Después hay café y pan en el salón parroquial.', '{"day": "Domingo", "hrs": "ext", "hrsT": "12 PM"}', interval '7 hours'),
    ('parroquia-santa-maria', 'novedad', 'Colecta de abrigos para el invierno', 'Se reciben abrigos y cobijas limpias en la oficina, de lunes a viernes.', null, interval '16 hours')
  ) as v (negocio, kind, titulo, cuerpo, aviso, hace)
  join businesses b on b.id = v.negocio and b.is_demo and b.city_id = 'hzl'
 where not exists (select 1 from business_posts p where p.business_id = v.negocio and p.title = v.titulo);


-- ── 18 dic · Lo que faltaba para «lleno a cualquier hora» (cada bloque idempotente; solo negocios de ejemplo; solo lo vacío) ──
do $lleno$
declare
  c record; k record; b record; x record; eid bigint; adm uuid; hoy date; d0 date; n int; fot record; cat text; it record; i int;
  -- Series semanales de muestra (Eventos C-022 y «Esta semana» del Inicio): dos por día de la semana, de noche (cruzan la medianoche, así
  -- «Hoy» tiene algo hasta las 2-3 AM) y de día; cubren los 11 iconos y cada filtro (gratis, boleto, hasta $20, 18+, 21+, mesas y VIP,
  -- artistas en vivo, cada semana). Su título es su llave en la ciudad (vivo.sql las nombra igual: RSVP de vecinos de prueba y fecha al día).
  -- dow (0 = domingo) · categoría del organizador · formato · géneros · entrada · edad · minuto de inicio y fin (más de 1440 = al día siguiente) · precio (¢) · mesas · programa
  series jsonb := $j$[
    {"t": {"es": "Domingo de salsa y son", "en": "Salsa and son Sunday"}, "dow": 0, "cat": "NEG-NOCHE", "f": "noche", "g": ["salsa"], "en": "tickets", "age": 18, "h0": 1140, "h1": 1440, "p": 1000, "lu": [[1200, "Orquesta La Clave", {"es": "Salsa en vivo", "en": "Live salsa"}]]},
    {"t": {"es": "Liga de dominó del barrio", "en": "Neighborhood dominoes league"}, "dow": 0, "cat": "NEG-DEPORTE", "f": "comunidad", "g": [], "en": "rsvp", "age": 0, "h0": 900, "h1": 1140},
    {"t": {"es": "Lunes de karaoke latino", "en": "Latin karaoke Monday"}, "dow": 1, "cat": "NEG-NOCHE", "f": "noche", "g": ["variado"], "en": "free", "age": 21, "h0": 1260, "h1": 1500},
    {"t": {"es": "Clase de bachata para principiantes", "en": "Beginner bachata class"}, "dow": 1, "cat": "NEG-DEPORTE", "f": "clase", "g": ["bachata"], "en": "rsvp", "age": 0, "h0": 1140, "h1": 1260},
    {"t": {"es": "Martes de tacos y norteño", "en": "Tacos and norteño Tuesday"}, "dow": 2, "cat": "NEG-FOOD", "f": "comida", "g": ["norteno"], "en": "rsvp", "age": 0, "h0": 1080, "h1": 1320},
    {"t": {"es": "Noche de comedia en español", "en": "Spanish comedy night"}, "dow": 2, "cat": "NEG-NOCHE", "f": "noche", "g": [], "en": "tickets", "age": 18, "h0": 1230, "h1": 1380, "p": 1500, "lu": [[1230, "Los Primos del Chiste", {"es": "Comedia", "en": "Comedy"}]]},
    {"t": {"es": "Miércoles de reguetón viejo", "en": "Old-school reggaeton Wednesday"}, "dow": 3, "cat": "NEG-NOCHE", "f": "noche", "g": ["reggaeton"], "en": "tickets", "age": 21, "h0": 1320, "h1": 1560, "p": 1000, "mesas": true},
    {"t": {"es": "Círculo de oración y alabanza", "en": "Prayer and praise circle"}, "dow": 3, "cat": "NEG-FE", "f": "fe", "g": [], "en": "rsvp", "age": 0, "h0": 1140, "h1": 1260},
    {"t": {"es": "Jueves de merengue típico", "en": "Típico merengue Thursday"}, "dow": 4, "cat": "NEG-NOCHE", "f": "noche", "g": ["tipico", "merengue"], "en": "free", "age": 18, "h0": 1260, "h1": 1500, "lu": [[1290, "Conjunto Típico Cibao", {"es": "Perico ripiao", "en": "Perico ripiao"}]]},
    {"t": {"es": "Inglés para el trabajo · clase abierta", "en": "English for work · open class"}, "dow": 4, "cat": "NEG-EDU", "f": "clase", "g": [], "en": "rsvp", "age": 0, "h0": 1080, "h1": 1200},
    {"t": {"es": "Viernes de banda en vivo", "en": "Live banda Friday"}, "dow": 5, "cat": "NEG-NOCHE", "f": "noche", "g": ["banda"], "en": "tickets", "age": 21, "h0": 1320, "h1": 1560, "p": 2000, "mesas": true, "lu": [[1350, "Banda Sinaloense Los Compas", {"es": "Banda en vivo", "en": "Live banda"}]]},
    {"t": {"es": "Viernes de dembow", "en": "Dembow Friday"}, "dow": 5, "cat": "NEG-NOCHE", "f": "noche", "g": ["dembow"], "en": "tickets", "age": 18, "h0": 1290, "h1": 1560, "p": 1500},
    {"t": {"es": "Sábado de salsa y bachata", "en": "Salsa and bachata Saturday"}, "dow": 6, "cat": "NEG-NOCHE", "f": "noche", "g": ["salsa", "bachata"], "en": "tickets", "age": 21, "h0": 1260, "h1": 1560, "p": 1800, "mesas": true, "lu": [[1320, "Grupo Sabor Latino", {"es": "Orquesta", "en": "Live band"}], [1440, "DJ Kelvin", {"es": "DJ", "en": "DJ"}]]},
    {"t": {"es": "Mercadito latino del sábado", "en": "Saturday Latin market"}, "dow": 6, "cat": "NEG-MERC", "f": "comunidad", "g": [], "en": "rsvp", "age": 0, "h0": 600, "h1": 840}
  ]$j$;
  -- Ofertas de muestra (bloque D), escritas a mano: categoría · subcategorías que encajan (expresión sobre su nombre) · título ES/EN · cuerpo · antes y ahora (¢).
  -- No llevan oferta: Iglesias, Bienes Raíces, Venta de Autos, Educación y Transporte (ahí una «oferta del día» no suena a nada real).
  ofe jsonb := $j$[
    {"cat": "NEG-FOOD", "sub": "dominicana|cubana|puertorrique|colombiana|fusión latina", "es": "Almuerzo del día con jugo a $9.99", "en": "Lunch special with juice for $9.99", "body": "Arroz, habichuelas, la carne del día y jugo natural. Hasta las 3 PM.", "was": 1299, "now": 999},
    {"cat": "NEG-MERC", "sub": "carnicería", "es": "Pernil para hornear a $2.49 la libra", "en": "Pork shoulder for roasting, $2.49/lb", "body": "Del corte de hoy. Si lo pides, te lo dejamos adobado.", "was": 329, "now": 249},
    {"cat": "NEG-TIENDA", "sub": "colchones|mueblería", "es": "Colchón full con base a $299 hoy", "en": "Full mattress and base for $299 today", "body": "Entrega gratis en la ciudad. Pregunta por el plan de pagos.", "was": 39900, "now": 29900},
    {"cat": "NEG-BELL", "sub": "barbería", "es": "Corte y barba a $20 hoy", "en": "Haircut and beard for $20 today", "body": "Sin cita, hasta las 6 PM.", "was": 2800, "now": 2000},
    {"cat": "NEG-AUTO", "sub": "cambio de aceite", "es": "Cambio de aceite y filtro a $39.99 hoy", "en": "Oil and filter change for $39.99 today", "body": "Aceite semisintético, hasta 5 cuartos. Sin cita.", "was": 5499, "now": 3999},
    {"cat": "NEG-HOGAR", "sub": "calentadores de agua|plomer", "es": "Limpieza de calentador de agua a $79 hoy", "en": "Water heater flush for $79 today", "body": "Lo vaciamos, revisamos el ánodo y te decimos cómo está.", "was": 12000, "now": 7900},
    {"cat": "NEG-SALUD", "sub": "dentista", "es": "Limpieza dental a $59 sin seguro", "en": "Dental cleaning for $59, no insurance", "body": "Incluye revisión y radiografías. Pregunta por cita para hoy.", "was": 9500, "now": 5900},
    {"cat": "NEG-FIESTA", "sub": "globos|decoración", "es": "Arco de globos a $120 si reservas hoy", "en": "Balloon arch for $120 if you book today", "body": "Los colores que quieras, montado en tu salón.", "was": 16000, "now": 12000},
    {"cat": "NEG-NOCHE", "sub": "coctelería|bar|lounge|cantina", "es": "2x1 en cócteles hasta las 10 PM", "en": "2-for-1 cocktails until 10 PM", "body": "Mojitos, piña colada y margaritas. Solo mayores de 21.", "was": 1600, "now": 800},
    {"cat": "NEG-DEPORTE", "sub": "gimnasio|clases grupales|crossfit", "es": "Primer mes a $29 si te inscribes hoy", "en": "First month for $29 if you sign up today", "body": "Sin contrato. Incluye una clase con entrenador.", "was": 4500, "now": 2900},
    {"cat": "NEG-PRO", "sub": "contador|contabilidad|impuestos", "es": "Consulta inicial con contador a $25", "en": "Initial meeting with an accountant for $25", "body": "Te decimos qué papeles traer para tus taxes.", "was": 5000, "now": 2500},
    {"cat": "NEG-NINOS", "sub": "guardería|cuidado", "es": "Primera semana de guardería a $160", "en": "First week of daycare for $160", "body": "Con comida incluida. Cupo limitado.", "was": 20000, "now": 16000}
  ]$j$;
  -- Vacantes de muestra por categoría (la Ficha: «Empleos»). Una por negocio.
  vac jsonb := $j${
    "NEG-FOOD": ["Cocinero de línea", "Line cook", 1600, 1900, true], "NEG-NOCHE": ["Bartender de fin de semana", "Weekend bartender", 1400, 1600, true],
    "NEG-BELL": ["Estilista con experiencia", "Experienced stylist", 1800, 2500, true], "NEG-MERC": ["Cajero o cajera", "Cashier", 1300, 1450, false],
    "NEG-AUTO": ["Ayudante de mecánico", "Mechanic helper", 1600, 2000, false], "NEG-HOGAR": ["Ayudante de construcción", "Construction helper", 1700, 2200, false],
    "NEG-TIENDA": ["Vendedor de piso", "Sales associate", 1350, 1500, false], "NEG-EDU": ["Maestro de inglés de noche", "Evening English teacher", 2000, 2600, false],
    "NEG-SALUD": ["Recepcionista bilingüe", "Bilingual receptionist", 1600, 1900, false], "NEG-PRO": ["Asistente de oficina", "Office assistant", 1600, 1900, false]
  }$j$;
  -- Reseñas de muestra (la Ficha): textos generales, válidos para cualquier negocio; las escribe un vecino de prueba que no es del negocio.
  res text[] := array[
    'Me atendieron rápido y con mucha amabilidad. Se nota que les importa el cliente y que conocen su trabajo.',
    'Buen servicio y precio justo. Me explicaron todo en español antes de empezar y cumplieron con la hora.',
    'Ya es la tercera vez que vengo y siempre salgo contento. Lo recomiendo a toda la familia.',
    'El lugar limpio y el trato de primera. Tuve que esperar un poco, pero valió la pena.'];
begin
  -- A) Nivel de precio ($ · $$ · $$$, C-018) donde está vacío, con la misma regla que sugiere el panel (lib/precio-nivel.ts: el promedio de lo que vende,
  --    con los cortes de menú, tienda o servicio). Sin productos con precio, un nivel estable por negocio (para que el filtro tenga de los tres).
  update businesses bz set price_level = coalesce(
           (select case when avg(i.price_cents) < case when bz.category_id = 'NEG-FOOD' then 1200 when bz.category_id in ('NEG-TIENDA', 'NEG-MERC') then 2000 else 4000 end then 1
                        when avg(i.price_cents) < case when bz.category_id = 'NEG-FOOD' then 3000 when bz.category_id in ('NEG-TIENDA', 'NEG-MERC') then 6000 else 10000 end then 2 else 3 end
              from items i where i.business_id = bz.id and i.removed_at is null and i.price_cents > 0
               and i.module = case when bz.category_id = 'NEG-FOOD' then 'menu' when bz.category_id in ('NEG-TIENDA', 'NEG-MERC') then 'shop' else 'svc' end
            having count(*) > 0),
           1 + abs(hashtext(bz.id)) % 3)
   where bz.is_demo and bz.price_level is null and bz.category_id not in ('NEG-FE', 'NEG-INMUEBLE', 'NEG-DEALER');

  -- 18 dic (ajuste) · Las ofertas de muestra de la primera versión (título armado del nombre del artículo: «Hora extra a $60 hoy») se retiran (estado;
  -- nada se borra). Solo las suyas: cuerpo exacto, negocio de ejemplo, sin autor. Las escritas a mano del bloque D las reemplazan.
  update business_posts p set status = 'removed' from businesses z
   where z.id = p.business_id and z.is_demo and p.kind = 'oferta' and p.created_by is null and p.status <> 'removed'
     and p.body = 'Precio especial de hoy, hasta agotar.';

  for c in select ci.id, ci.timezone from cities ci where exists (select 1 from businesses z where z.city_id = ci.id and z.is_demo and z.status = 'active') loop
    hoy := (now() at time zone c.timezone)::date;

    -- B) «Abierto ahora» a cualquier hora: en cada categoría sin un negocio abierto los 7 días a toda hora, uno de ejemplo (Pro y con foto, si hay)
    --    pasa a 24/7 (como los 678 que ya lo están: farmacias, grúas, cerrajeros, enfermería…).
    for k in select cg.id from categories cg where cg.status = 'on' and not (c.id = any(cg.off_cities)) loop
      continue when exists (select 1 from businesses z where z.city_id = c.id and z.category_id = k.id and z.status = 'active'
                              and (select count(*) from business_hours h where h.business_id = z.id and h.module = '' and h.open and h.ranges @> '[["00:00", "00:00"]]') = 7);
      select z.id into b from businesses z join business_stats_cache s on s.business_id = z.id
       where z.city_id = c.id and z.category_id = k.id and z.status = 'active' and z.is_demo
       order by (s.plan = 'pro') desc, exists (select 1 from media m where m.owner_kind = 'business' and m.owner_id = z.id and m.status = 'visible') desc, md5(z.id) limit 1;
      continue when not found;
      insert into business_hours (business_id, module, weekday, open, ranges)
      select b.id, '', w, true, '[["00:00", "00:00"]]'::jsonb from generate_series(0, 6) w
      on conflict (business_id, module, weekday) do update set open = true, ranges = excluded.ranges;
      raise notice 'contenido · 24/7 %/%: %', c.id, k.id, b.id;
    end loop;

    -- C) «Llega hoy» (Auto y Hogar, C-020): hasta 2 por categoría con la etiqueta sameday y su hora de corte (2 PM) en sus ajustes de oficio.
    for k in select unnest(array['NEG-AUTO', 'NEG-HOGAR']) as id loop
      n := (select count(*) from businesses z join trade_settings ts on ts.business_id = z.id where z.city_id = c.id and z.category_id = k.id and z.status = 'active'
              and 'sameday' = any(z.filter_values) and ts.same_day_cutoff_h is not null);
      continue when n >= 2;
      for b in select z.id from businesses z where z.city_id = c.id and z.category_id = k.id and z.status = 'active' and z.is_demo
                  and not ('sameday' = any(z.filter_values) and exists (select 1 from trade_settings ts where ts.business_id = z.id and ts.same_day_cutoff_h is not null))
                order by exists (select 1 from trade_settings ts where ts.business_id = z.id) desc, md5(z.id) limit 2 - n loop
        insert into trade_settings (business_id, same_day_cutoff_h) values (b.id, 14) on conflict (business_id) do nothing;
        update trade_settings set same_day_cutoff_h = 14 where business_id = b.id and same_day_cutoff_h is null;
        update businesses set filter_values = array(select distinct v from unnest(filter_values || array['sameday']) v) where id = b.id and not ('sameday' = any(filter_values));
      end loop;
    end loop;

    -- D) Ofertas de muestra (Novedad de oferta, solo Pro; 18 dic, ajuste: títulos escritos a mano). Solo donde una oferta tiene sentido (ofe, arriba),
    --    en un negocio Pro de ejemplo cuya subcategoría encaja con la oferta (el mofongo en un restaurante latino, la limpieza dental en un dentista…).
    --    Sin artículo enlazado: el precio de antes y de ahora es el de la plantilla. Llave: su título exacto en un negocio de ejemplo y sin autor
    --    (vivo.sql las pone al día: una oferta vive 24 h). El título se guarda en español (business_posts no lleva inglés; el traductor de la app lo hace).
    for x in select value as v from jsonb_array_elements(ofe) loop
      continue when exists (select 1 from business_posts p join businesses z on z.id = p.business_id where z.city_id = c.id and z.is_demo
                              and p.kind = 'oferta' and p.created_by is null and p.status = 'live' and p.title = x.v->>'es');
      select z.id into b from businesses z join business_stats_cache s on s.business_id = z.id
       where z.city_id = c.id and z.category_id = x.v->>'cat' and z.status = 'active' and z.is_demo and s.plan = 'pro' and z.name !~* 'demo'
         and exists (select 1 from subcategorias_vivas sc where sc.id = any(z.subcategory_ids) and sc.name->>'es' ~* (x.v->>'sub'))
       order by exists (select 1 from media m where m.owner_kind = 'business' and m.owner_id = z.id and m.status = 'visible') desc, md5(z.id) limit 1;
      continue when not found;
      update businesses set modules_on = array(select distinct m from unnest(modules_on || array['nov']) m) where id = b.id and not ('nov' = any(modules_on));
      insert into business_posts (business_id, city_id, kind, title, body, link_kind, price_was_cents, price_now_cents, publish_at, created_at)
      values (b.id, c.id, 'oferta', x.v->>'es', x.v->>'body', 'none', (x.v->>'was')::int, (x.v->>'now')::int, now() - interval '2 hours', now() - interval '2 hours');
    end loop;
    -- E) Vacantes de muestra (Ficha · Empleos): en cada categoría con plantilla, el primer negocio Pro de ejemplo sin vacante publicada; además, los
    --    organizadores de los eventos de muestra (su ficha sale completa: novedad, evento, vacante y reseñas).
    for b in (select distinct on (z.category_id) z.id, z.category_id from businesses z join business_stats_cache s on s.business_id = z.id
               where z.city_id = c.id and z.status = 'active' and z.is_demo and s.plan = 'pro' and vac ? z.category_id
               order by z.category_id, exists (select 1 from business_posts p where p.business_id = z.id and p.status = 'live') desc, md5(z.id))
             union
             (select z.id, z.category_id from businesses z where z.city_id = c.id and z.status = 'active' and z.is_demo and vac ? z.category_id
                and exists (select 1 from events e where e.business_id = z.id and e.status = 'live')) loop
      continue when exists (select 1 from job_postings j where j.business_id = b.id and j.status in ('live', 'paused', 'filled'));
      insert into job_postings (business_id, city_id, title, kind, pay_from_cents, pay_to_cents, tips, days, start_min, end_min, openings, lang_es, lang_en, descr, requirements, benefits, status, published_at, created_at)
      values (b.id, c.id, jsonb_build_object('es', vac->b.category_id->>0, 'en', vac->b.category_id->>1), 'ft', (vac->b.category_id->>2)::int, (vac->b.category_id->>3)::int,
              (vac->b.category_id->>4)::boolean, '{1,2,3,4,5}', 540, 1020, 1, 'need', 'plus',
              '{"es": "Buscamos a alguien responsable y con ganas de aprender. Te enseñamos lo que haga falta.", "en": "We are looking for someone reliable and eager to learn. We will teach you what you need."}',
              '[["Mayor de 18 años", "18 or older"], ["Disponible de lunes a viernes", "Available Monday to Friday"]]',
              '[["Pago cada semana", "Paid weekly"], ["Horario fijo", "Fixed schedule"]]', 'live', now() - interval '2 days', now() - interval '2 days');
    end loop;

    -- F) Series semanales de muestra (Eventos). Como la semilla 0035 y el generador r2-eventos-gratis: en vivo, aprobadas por una persona del equipo, con su
    --    bitácora de revisión y su cartel (la primera foto del organizador); las fechas las crea la base (evt_sincronizar_fechas).
    select m.user_id into adm from staff_members m where m.role = 'admin' and m.status = 'active' order by m.user_id limit 1;
    continue when adm is null;
    i := 0;
    for x in select value as v from jsonb_array_elements(series) loop
      i := i + 1;
      continue when exists (select 1 from events e where e.city_id = c.id and e.title->>'es' = x.v->'t'->>'es');
      select z.id, z.geo, coalesce(z.owner_user_id, (select m.user_id from business_members m where m.business_id = z.id and m.kind = 'owner' and m.status = 'active' order by m.user_id limit 1)) as owner_user_id
        into b from businesses z where z.city_id = c.id and z.category_id = x.v->>'cat' and z.status = 'active' and z.is_demo and z.geo is not null
       order by exists (select 1 from media m where m.owner_kind = 'business' and m.owner_id = z.id and m.status = 'visible') desc,
                (select count(*) from events e where e.business_id = z.id and e.status = 'live'), md5(z.id || i::text) limit 1;
      continue when not found;
      update businesses set modules_on = array(select distinct m from unnest(coalesce(modules_on, '{}'::text[]) || array['eventos']) m), modules_off = coalesce(modules_off, '{}'::jsonb) - 'eventos'
       where id = b.id and not ('eventos' = any(coalesce(modules_on, '{}'::text[])) and not (coalesce(modules_off, '{}'::jsonb) ? 'eventos'));
      -- La primera fecha: la de esta semana que ya pasó o es hoy (así la de anoche, si cruza la medianoche, también existe).
      d0 := hoy - ((extract(dow from hoy)::int - (x.v->>'dow')::int + 7) % 7);
      insert into events (slug, city_id, business_id, format, title, description, genres, min_age, id_required, venue_mode, geom, kind, rep, span_days, start_date, start_min, end_min,
                          doors_before_min, entry, rsvp_capacity, party_max, tickets_cfg, tables_cfg, status, submitted_at, approved_at, approved_by, reviewed_at, reviewed_by, created_by, created_at)
      values ('', c.id, b.id, x.v->>'f', x.v->'t',
              jsonb_build_object('es', 'Cada semana, el mismo día y a la misma hora. Ven con tu gente.', 'en', 'Every week, same day and time. Bring your people.'),
              array(select jsonb_array_elements_text(x.v->'g')), (x.v->>'age')::smallint, (x.v->>'age')::int > 0, 'own', b.geo, 'series',
              jsonb_build_object('k', 'w', 'days', jsonb_build_array((x.v->>'dow')::int), 'n', 52, 'skip', '[]'::jsonb), 1, d0, (x.v->>'h0')::int, (x.v->>'h1')::int, 30,
              x.v->>'en', case when x.v->>'en' = 'rsvp' then 80 else 0 end, case when x.v->>'en' = 'rsvp' then 4 else 1 end,
              case when x.v->>'en' = 'tickets' then jsonb_build_array(jsonb_build_object('id', 'gen', 'n', jsonb_build_object('es', 'Entrada general', 'en', 'General admission'),
                     's', jsonb_build_object('es', 'Cargos incluidos', 'en', 'Fees included'), 'p', (x.v->>'p')::int, 'cap', 150, 'off', false)) else '[]'::jsonb end,
              case when coalesce((x.v->>'mesas')::boolean, false) then jsonb_build_array(
                     jsonb_build_object('id', 'pista', 'z', jsonb_build_object('es', 'Mesa · Pista', 'en', 'Table · Dance floor'), 'cap', 6, 'dep', 4000, 'min', 12000, 'seats', 4),
                     jsonb_build_object('id', 'vip', 'z', jsonb_build_object('es', 'Mesa VIP', 'en', 'VIP table'), 'cap', 3, 'dep', 8000, 'min', 25000, 'seats', 6)) else '[]'::jsonb end,
              'live', now() - interval '10 days', now() - interval '9 days', adm, now() - interval '9 days', adm, b.owner_user_id, now() - interval '11 days')
      returning id into eid;
      insert into event_lineup (event_id, at_min, who, role, sort)
      select eid, (l->>0)::smallint, l->>1, l->2, (o - 1)::smallint from jsonb_array_elements(coalesce(x.v->'lu', '[]')) with ordinality as t (l, o);
      select m.url, m.w, m.h into fot from media m where m.owner_kind = 'business' and m.owner_id = b.id and m.status = 'visible' order by m.sort, m.created_at limit 1;
      if found then insert into media (owner_kind, owner_id, url, w, h, status, sort, uploaded_by) values ('event', eid::text, fot.url, fot.w, fot.h, 'visible', 0, b.owner_user_id); end if;
      insert into event_review_log (event_id, city_id, version, decision, by_user, by_kind, snapshot, at)
      values (eid, c.id, 1, 'submitted', b.owner_user_id, 'business', jsonb_build_object('title', x.v->'t', 'status', 'review'), now() - interval '10 days'),
             (eid, c.id, 1, 'approved', adm, 'staff', jsonb_build_object('title', x.v->'t', 'status', 'live'), now() - interval '9 days');
      perform evt_sincronizar_fechas(eid);
      raise notice 'contenido · serie de muestra %: % (%)', c.id, x.v->'t'->>'es', b.id;
    end loop;

    -- G) Reseñas de muestra (Ficha): los negocios que organizan eventos de muestra o tienen vacante de muestra y menos de 3 reseñas visibles reciben
    --    hasta 3, de vecinos de prueba distintos que no son del negocio (reviews_no_del_propio lo revisa igual).
    for b in select z.id, z.owner_user_id from businesses z where z.city_id = c.id and z.status = 'active' and z.is_demo
               and (exists (select 1 from events e where e.business_id = z.id and e.status = 'live') or exists (select 1 from job_postings j where j.business_id = z.id and j.status = 'live'))
               and (select count(*) from reviews r where r.business_id = z.id and r.status = 'visible') < 3 loop
      n := 3 - (select count(*) from reviews r where r.business_id = b.id and r.status = 'visible');
      insert into reviews (business_id, city_id, user_id, src, stars, body, lang, created_at)
      select b.id, c.id, u.id, 'vis', 4 + (abs(hashtext(b.id || u.id::text)) % 2), res[1 + (abs(hashtext(b.id || u.id::text)) % 4)], 'es', now() - make_interval(days => (3 + rn * 4)::int)
        from (select u.id, row_number() over (order by md5(b.id || u.id::text)) as rn from users u
               where u.is_test and u.phone like '+1570555%' and u.id is distinct from b.owner_user_id
                 and not exists (select 1 from business_members m where m.business_id = b.id and m.user_id = u.id)
                 and not exists (select 1 from reviews r where r.business_id = b.id and r.user_id = u.id)
               order by md5(b.id || u.id::text) limit n) u;
    end loop;
  end loop;
end $lleno$;

-- ── 23 dic · Hogar H-2 · Los ejemplos que ya dicen «por pie lineal» (cercas, canaletas) o son por toma llevan esa unidad. Solo negocios de ejemplo; repetible.
update items i set svc_attrs = i.svc_attrs || jsonb_build_object('u', case when i.name->>'es' = 'Salida nueva' then 'punto' else 'pie' end), updated_at = now()
  from businesses z where z.id = i.business_id and z.is_demo and z.category_id = 'NEG-HOGAR' and i.module = 'svc' and i.svc_kind = 'area' and i.removed_at is null
   and ((i.svc_attrs->>'u' = 'pie2' and (i.name->>'es' = 'Canaletas nuevas' or i.descr->>'es' like 'Por pie lineal%')) or (i.svc_attrs->>'u' = 'salida' and i.name->>'es' = 'Salida nueva'));

-- ── 23 dic · Hogar H-2 · Servicios de Hogar de ejemplo con su plantilla y su subcategoría, para pedir presupuesto por oficio. Solo negocios de ejemplo; repetible.
--    1) liga los que ya existen (mismo nombre y forma, o el sugerido que dice la lista); 2) donde ya hay a quién pedirle ese trabajo, los demás Pro de ejemplo que tienen esa
--    subcategoría ganan un presupuesto gratis de ella (para tener con quién comparar); 3) la empresa de mudanza de ejemplo trae su licencia declarada (0757).
--    Ninguna plantilla lleva precio: un presupuesto en $0 queda marcado «Gratis» en el servicio, que es dato del negocio.
do $oficio$
declare
  t record; sec bigint; h bigint; lo int;
begin
  if to_regprocedure('public.legal_entorno()') is null or legal_entorno() <> 'pruebas' then
    raise exception 'candado: esta base no dice que es el sandbox (legal_entorno() <> pruebas); el contenido de Hogar no corre aqui';
  end if;

  update items i set subcategory_id = m.sub, template_id = m.tid, is_free = i.is_free or (i.svc_kind = 'pres' and coalesce(i.price_cents, 0) = 0), updated_at = now()
    from (select distinct on (i2.id) i2.id as iid, t2.subcategory_id as sub, t2.id as tid
            from items i2 join businesses z on z.id = i2.business_id and z.is_demo and z.category_id = 'NEG-HOGAR'
            left join (values ('Cambiar tubería', 'NEG-HOGAR-02', 'Cambio de tubería de agua'), ('Presupuesto de calentador', 'NEG-HOGAR-04', 'Calentador sin tanque (tankless)'),
                              ('Caldera o sistema nuevo', 'NEG-HOGAR-07', 'Cambio de caldera'), ('Cambio de panel', 'NEG-HOGAR-05', 'Cambio de panel eléctrico'), ('Cambiar el panel', 'NEG-HOGAR-05', 'Cambio de panel eléctrico'),
                              ('Remodelación de baño', 'NEG-HOGAR-21', 'Remodelación completa de baño'), ('Baño completo', 'NEG-HOGAR-21', 'Remodelación completa de baño'),
                              ('Remodelación de cocina', 'NEG-HOGAR-20', 'Remodelación completa de cocina'), ('Terminar el sótano', 'NEG-HOGAR-22', 'Terminado de sótano completo'),
                              ('Gabinetes y cubierta', 'NEG-HOGAR-10', 'Gabinetes nuevos'), ('Paredes y estructura', 'NEG-HOGAR-18', 'Pared de carga (viga y soporte)'),
                              ('Impermeabilizar el sótano', 'NEG-HOGAR-28', 'Impermeabilización de sótano'), ('Terraza de madera', 'NEG-HOGAR-32', 'Terraza (deck) nueva'),
                              ('Pintar la casa por fuera', 'NEG-HOGAR-15', 'Casa completa por fuera'), ('Quitar un árbol', 'NEG-HOGAR-36', 'Remoción de árbol'),
                              ('Consulta con tus facturas', 'NEG-HOGAR-56', 'Paneles solares en el techo'), ('Mudanza con precio cerrado', 'NEG-HOGAR-47', 'Mudanza de casa o apartamento')) m(nombre, sub, plantilla)
              on m.nombre = i2.name->>'es' and i2.svc_kind = 'pres'
            join service_templates t2 on t2.status = 'on' and t2.control = 'normal' and t2.svc_kind = i2.svc_kind and t2.subcategory_id = any(z.subcategory_ids)
             and ((m.sub is null and lower(t2.name->>'es') = lower(i2.name->>'es')) or (t2.subcategory_id = m.sub and t2.name->>'es' = m.plantilla))
           where i2.module = 'svc' and i2.removed_at is null and i2.template_id is null and i2.subcategory_id is null and (i2.svc_kind = 'pres' or coalesce(i2.price_cents, 0) > 0 or i2.is_free)
           order by i2.id, t2.sort, t2.id) m
   where i.id = m.iid and i.template_id is null;

  for t in select z.id as biz, sb.id as sub, sb.name as sname, x.* from businesses z cross join lateral unnest(z.subcategory_ids) sc join subcategories sb on sb.id = sc
             join business_stats_cache st on st.business_id = z.id and st.plan = 'pro'
             join lateral (select pt.id as tid, pt.name, pt.descr, pt.attrs, pt.duration_min from service_templates pt where pt.subcategory_id = sc and pt.svc_kind = 'pres' and pt.status = 'on' and pt.control = 'normal' order by pt.sort, pt.id limit 1) x on true
            where z.is_demo and z.category_id = 'NEG-HOGAR' and z.status = 'active'
              and not exists (select 1 from items i where i.business_id = z.id and i.module = 'svc' and i.svc_kind = 'pres' and i.removed_at is null and i.subcategory_id = sc)
              and exists (select 1 from items i join businesses y on y.id = i.business_id where i.module = 'svc' and i.svc_kind = 'pres' and i.removed_at is null and i.subcategory_id = sc and y.is_demo and y.city_id = z.city_id)
            order by z.id, sc loop
    sec := (select e.id from item_sections e where e.business_id = t.biz and e.module = 'svc' and e.removed_at is null and e.name = t.sname limit 1);
    if sec is null then
      insert into item_sections (business_id, module, name, sort) values (t.biz, 'svc', t.sname, coalesce((select max(e.sort) + 1 from item_sections e where e.business_id = t.biz and e.module = 'svc'), 0)) returning id into sec;
    end if;
    -- El rango de ejemplo es del negocio (como el de los presupuestos que ya traía la semilla), nunca de la plantilla.
    h := abs(hashtext(t.biz || ':' || t.sub)::bigint); lo := (300 + h % 1200) * 100;
    insert into items (business_id, module, section_id, name, descr, price_cents, duration_min, price_from, svc_kind, svc_attrs, sort, subcategory_id, template_id, is_free)
    values (t.biz, 'svc', sec, t.name, t.descr, 0, coalesce(t.duration_min, 60), true, 'pres', coalesce(t.attrs, '{}'::jsonb) || jsonb_build_object('rng', jsonb_build_array(lo, ((lo / 100) * (15 + h % 11) / 10) * 100)),
            coalesce((select max(i.sort) + 1 from items i where i.business_id = t.biz and i.module = 'svc' and i.section_id = sec), 0), t.sub, t.tid, true);
  end loop;

  insert into licenses (business_id, city_id, kind, title, can, cannot, issuer, registry_url, status, source, sort, number, verified_at)
  select z.id, z.city_id, k.key, k.title, k.can, coalesce(k.cannot, '[]'::jsonb), k.issuer->>'es', k.registry_url, 'valid', 'semilla', 0, 'A-0000047', now()
    from businesses z join license_kinds k on k.key = 'pa_puc' join cities ci on ci.id = z.city_id
   where z.is_demo and z.category_id = 'NEG-HOGAR' and 'NEG-HOGAR-47' = any(z.subcategory_ids)
     and exists (select 1 from license_rules r where r.license_class = 'licencia_mudanza' and r.kind = k.key and r.scope = ci.state)
     and not exists (select 1 from licenses l where l.business_id = z.id and l.member_id is null and l.status <> 'withdrawn');
end $oficio$;

-- ── 18 dic · A4 · Servicios de Auto de ejemplo (plan: docs/diseno/plan/auto-por-subcategoria.md). Solo negocios de ejemplo (is_demo) de NEG-AUTO y vecinos de prueba
--    (+15705557xxx). Todo repetible: 1) liga los servicios que ya existen con su subcategoría y plantilla (mismo nombre); 2) completa cada subcategoría del negocio
--    hasta 5-8 servicios desde sus plantillas encendidas, con precios deterministas (hash del negocio y la clave) válidos según limpiarOficio (lib/oficios.ts);
--    3) vehículos de ejemplo; 4) citas en cada paso del taller y dos pre-estimados con fotos (el patrón de semilla/0011_citas.sql y 0055_analitica.sql), SIN pagos,
--    depósitos ni retenciones (pay_mode 'local', deposit 0, nada en payments). Las fechas de 4) las pone al día vivo.sql (details.a4 guarda el día y la hora).
commit;
begin;
set local lock_timeout = '30s';
set local statement_timeout = '300s';
do $auto$
declare
  b record; s record; t record; sec bigint; h bigint; kind text; cents int; lo int; p int; a jsonb; dur int; need int; hay int; pv boolean; n int;
  marcas jsonb := $j$[
    ["Toyota","Corolla","c",2016,"205/55R16"],["Honda","Civic","c",2018,"215/55R16"],["Toyota","Camry","c",2015,"215/60R16"],["Nissan","Altima","c",2017,"215/60R16"],
    ["Honda","Accord","c",2014,"225/50R17"],["Hyundai","Elantra","c",2019,"205/55R16"],["Chevrolet","Malibu","c",2013,"235/50R17"],["Ford","Fusion","c",2012,"235/45R18"],
    ["Honda","CR-V","s",2017,"235/65R17"],["Toyota","RAV4","s",2020,"225/65R17"],["Nissan","Rogue","s",2016,"225/65R17"],["Ford","Escape","s",2015,"235/55R17"],
    ["Ford","F-150","d",2014,"265/70R17"],["Chevrolet","Silverado","d",2016,"265/65R18"],["Toyota","Tacoma","d",2012,"265/70R16"],["Dodge","Grand Caravan","v",2013,"225/65R17"],
    ["Honda","Odyssey","v",2016,"235/65R18"],["Jeep","Wrangler","s",2011,"255/75R17"]]$j$;
  u record; v jsonb; fam text; est record; usr record; num text; rid bigint; opid bigint; pre jsonb; ph record;
  -- Citas: paso · estado · detalle · día (0 = hoy) · minuto del día · evento (como lib/citas-flujo.ts)
  pasos jsonb := $j$[["pendiente","pending",null,2,600,null],["confirmada","confirmed",null,1,540,"confirmed"],["recibido","confirmed","in",0,480,"received"],
                      ["trabajo","confirmed","work",0,450,"started"],["listo","confirmed","ready",0,420,"ready"],["terminada","done","done",-1,540,"done"]]$j$;
  x jsonb; i int; hoy date; ev text; o interval;
begin
  if to_regprocedure('public.legal_entorno()') is null or legal_entorno() <> 'pruebas' then
    raise exception 'candado: esta base no dice que es el sandbox (legal_entorno() <> pruebas); el contenido de Auto no corre aqui';
  end if;

  -- 1) Ligar lo que ya existe: mismo nombre (sin mayúsculas) que una plantilla encendida de una subcategoría del negocio.
  update items i set subcategory_id = m.sub, template_id = m.tid, updated_at = now()
    from (select distinct on (i2.id) i2.id as iid, t2.subcategory_id as sub, t2.id as tid
            from items i2 join businesses z on z.id = i2.business_id and z.is_demo and z.category_id = 'NEG-AUTO'
            join service_templates t2 on t2.status = 'on' and t2.subcategory_id = any(z.subcategory_ids) and lower(t2.name->>'es') = lower(i2.name->>'es')
           where i2.module = 'svc' and i2.removed_at is null and i2.template_id is null
           order by i2.id, t2.sort, t2.id) m
   where i.id = m.iid and i.template_id is null;

  -- 2) Completar cada subcategoría del negocio hasta 5 a 8 servicios ligados.
  for b in select z.id, sc as sub from businesses z cross join lateral unnest(z.subcategory_ids) sc
            where z.is_demo and z.category_id = 'NEG-AUTO' and z.status = 'active' and sc like 'NEG-AUTO-%' order by z.id, sc loop
    hay := (select count(*) from items i where i.business_id = b.id and i.module = 'svc' and i.removed_at is null and i.subcategory_id = b.sub);
    continue when hay >= 5;
    need := 5 + abs(hashtext(b.id || b.sub)::bigint) % 4 - hay;
    sec := (select e.id from item_sections e join subcategories sb on sb.id = b.sub where e.business_id = b.id and e.module = 'svc' and e.removed_at is null and e.name = sb.name limit 1);
    if sec is null then
      insert into item_sections (business_id, module, name, sort)
      select b.id, 'svc', sb.name, coalesce((select max(e.sort) + 1 from item_sections e where e.business_id = b.id and e.module = 'svc'), 0) from subcategories sb where sb.id = b.sub
      returning id into sec;
    end if;
    for t in select pt.* from service_templates pt
              where pt.subcategory_id = b.sub and pt.status = 'on'
                and not exists (select 1 from items i where i.business_id = b.id and i.template_id = pt.id and i.removed_at is null)
              order by pt.sort, pt.id limit need loop
      h := abs(hashtext(b.id || ':' || t.key)::bigint); kind := t.svc_kind; a := coalesce(t.attrs, '{}'::jsonb); pv := false; dur := t.duration_min;
      if kind = 'fijo' then cents := (25 + h % 176) * 100;
      elsif kind = 'desde' then cents := (30 + h % 271) * 100; pv := true;
      elsif kind = 'goma' then cents := (12 + h % 49) * 100;
      elsif kind = 'insp' then cents := (20 + h % 41) * 100;
      elsif kind = 'diag' then cents := (39 + h % 110) * 100; a := a || '{"cred": true}';
      elsif kind = 'grua' then cents := (65 + h % 86) * 100; a := (a - 'days') || '{"w": "call"}'; dur := null;
      elsif kind = 'cotiza' then
        lo := (150 + h % 651) * 100; cents := lo; pv := true;
        a := a || jsonb_build_object('rng', jsonb_build_array(lo, ((lo / 100) * (15 + h % 11) / 10) * 100));
      elsif kind = 'lav' then
        p := (15 + h % 36) * 100; cents := p;
        a := a || jsonb_build_object('sz', jsonb_build_array(p, ((p / 100) * 13 / 10) * 100, ((p / 100) * 16 / 10) * 100));
      else continue; end if;
      if kind <> 'grua' and not (a ? 'days') then dur := coalesce(dur, 60); end if;
      if a ? 'days' then dur := null; end if;
      insert into items (business_id, module, section_id, name, descr, price_cents, duration_min, price_from, svc_kind, svc_attrs, sort, subcategory_id, template_id)
      values (b.id, 'svc', sec, t.name, t.descr, cents, dur, pv, kind, a,
              coalesce((select max(i.sort) + 1 from items i where i.business_id = b.id and i.module = 'svc' and i.section_id = sec), 0), b.sub, t.id);
    end loop;
  end loop;

  -- 3) Vehículos de ejemplo: uno o dos por vecino de prueba (+15705557xxx) que no tiene ninguno (ni quitado).
  for u in select us2.id, abs(hashtext(us2.id::text)::bigint) as h from users us2
            where us2.is_test and us2.phone like '+15705557%' and not exists (select 1 from user_vehicles v where v.user_id = us2.id) loop
    for i in 0..(u.h % 2) loop
      v := marcas -> ((u.h / 7 + i * 5) % jsonb_array_length(marcas))::int;
      insert into user_vehicles (user_id, year, make, model, mileage, veh_type, size, tire_size, is_default)
      values (u.id, (v->>3)::int + (u.h / 3 + i) % 5, v->>0, v->>1, 15000 + ((u.h / 11 + i * 37) % 160) * 1000,
              case when v->>2 = 'v' then 's' else v->>2 end, v->>2, v->>4, i = 0);
    end loop;
  end loop;

  -- 4) Citas: en un negocio por familia (el servicio de precio fijo o desde de una subcategoría de esa familia), una por paso del taller.
  for fam in select distinct sp.family from subcategory_profiles sp where sp.subcategory_id like 'NEG-AUTO-%' order by 1 loop
    select i.id, i.name, i.business_id, i.duration_min, i.price_cents, z.city_id, c.timezone as tz into est
      from items i join businesses z on z.id = i.business_id and z.is_demo and z.category_id = 'NEG-AUTO' and z.status = 'active'
      join cities c on c.id = z.city_id join subcategory_profiles sp on sp.subcategory_id = i.subcategory_id and sp.family = fam
     where i.module = 'svc' and i.removed_at is null and i.svc_kind in ('fijo', 'desde', 'lav', 'goma', 'insp') and i.price_cents > 0 and i.duration_min is not null
     order by md5(fam || i.business_id || i.id::text) limit 1;
    continue when not found;
    hoy := (now() at time zone est.tz)::date;
    for x in select value from jsonb_array_elements(pasos) loop
      num := 'a4-' || fam || '-' || (x->>0);
      continue when exists (select 1 from operations o where o.kind = 'appointment' and o.details->>'a4' = num);
      select us2.id, vv.id as vid, vv.year || ' ' || vv.make || ' ' || vv.model as vt into usr
        from users us2 join user_vehicles vv on vv.user_id = us2.id and vv.is_default and vv.removed_at is null
       where us2.is_test and us2.phone like '+15705557%' order by md5(num || us2.id::text) limit 1;
      continue when not found;
      -- La línea de tiempo va en orden (enviada < confirmada < recibido < en trabajo < listo < terminada); la terminada se corre 27 h atrás: se envió hace más de un día.
      o := case when x->>1 = 'done' then interval '27 hours' else interval '0' end;
      insert into operations (number, kind, city_id, business_id, user_id, status, status_detail, scheduled_at, duration_min, buffer_min, details, subtotal_cents, total_cents,
                              pay_mode, sent_at, answered_at, confirmed_at, done_at, respond_by, client_key, is_test)
      values ('C-' || nextval('operations_appt_seq'), 'appointment', est.city_id, est.business_id, usr.id, x->>1, x->>2,
              ((hoy + (x->>3)::int) + make_interval(mins => (x->>4)::int)) at time zone est.tz, greatest(est.duration_min, 15), 0,
              jsonb_build_object('rubro', 'auto', 'svc', est.name, 'svcId', est.id::text, 'opts', '[]'::jsonb, 'adds', '[]'::jsonb, 'para', 'me', 'sms', true, 'base', est.price_cents,
                                 'veh', jsonb_build_object('id', usr.vid::text, 't', usr.vt), 'a4', num, 'a4d', (x->>3)::int, 'a4m', (x->>4)::int),
              est.price_cents, est.price_cents, 'local', now() - interval '3 hours' - o, case when x->>1 <> 'pending' then now() - interval '2 hours' - o end,
              case when x->>1 <> 'pending' then now() - interval '2 hours' - o end, case when x->>1 = 'done' then now() - interval '20 minutes' - o end,
              case when x->>1 = 'pending' then now() + interval '20 hours' end, gen_random_uuid(), true)
      returning id into opid;
      insert into operation_events (operation_id, kind, actor, at) values (opid, 'sent', 'user', now() - interval '3 hours' - o);
      if x->>1 <> 'pending' then insert into operation_events (operation_id, kind, actor, at) values (opid, 'confirmed', 'business', now() - interval '2 hours' - o); end if;
      if x->>2 in ('in', 'work', 'ready', 'done') then insert into operation_events (operation_id, kind, actor, at) values (opid, 'received', 'member', now() - interval '90 minutes' - o); end if;
      if x->>2 in ('work', 'ready', 'done') then insert into operation_events (operation_id, kind, actor, at) values (opid, 'started', 'member', now() - interval '60 minutes' - o); end if;
      if x->>2 in ('ready', 'done') then insert into operation_events (operation_id, kind, actor, at) values (opid, 'ready', 'member', now() - interval '30 minutes' - o); end if;
      if x->>2 = 'done' then insert into operation_events (operation_id, kind, actor, at) values (opid, 'done', 'member', now() - interval '20 minutes' - o); end if;
    end loop;
  end loop;

  -- Dos pre-estimados con fotos (mode 'pre'): uno respondido con rango (se cotiza) y otro sin responder (precio «desde»).
  for pre in select value from jsonb_array_elements($j$[["a4-pre-respondido","cotiza","cotiza"],["a4-pre-sin-responder","desde","taller"]]$j$) loop
    num := pre->>0;
    continue when exists (select 1 from service_requests r where r.form->>'a4' = num);
    select i.id, i.name, i.svc_kind, i.business_id, z.city_id into est
      from items i join businesses z on z.id = i.business_id and z.is_demo and z.category_id = 'NEG-AUTO' and z.status = 'active'
      join subcategory_profiles sp on sp.subcategory_id = i.subcategory_id and sp.family = pre->>2
     where i.module = 'svc' and i.removed_at is null and i.svc_kind = pre->>1 and (select count(*) from media m where m.owner_kind = 'business' and m.owner_id = i.business_id and m.status = 'visible') >= 2
     order by md5(num || i.id::text) limit 1;
    continue when not found;
    select us2.id, vv.id as vid, vv.year || ' ' || vv.make || ' ' || vv.model as vt into usr
      from users us2 join user_vehicles vv on vv.user_id = us2.id and vv.is_default and vv.removed_at is null
     where us2.is_test and us2.phone like '+15705557%' order by md5(num || us2.id::text) limit 1;
    continue when not found;
    insert into service_requests (number, mode, user_id, city_id, category_id, rubro, vehicle_id, form, status, respond_by, valid_until, created_at, updated_at)
    values ('P-' || nextval('service_request_seq'), 'pre', usr.id, est.city_id, 'NEG-AUTO', 'auto', usr.vid,
            jsonb_build_object('a4', num, 'clave', md5(num), 'svc', est.name, 'k', est.svc_kind, 'luces', jsonb_build_array('s:luz', 's:arranca'), 'code', null, 'area', null, 'marca', null, 'edad', null, 'casa', null,
                               'cuando', 'esta semana', 'veh', jsonb_build_object('id', usr.vid::text, 't', usr.vt),
                               'nota', case when num = 'a4-pre-respondido' then 'Se golpeó el costado en el estacionamiento: la puerta no cierra bien y la pintura está rota.'
                                            else 'Hace un ruido al arrancar en frío y se enciende la luz del motor de vez en cuando.' end),
            case when num = 'a4-pre-respondido' then 'answered' else 'sent' end, now() + interval '20 hours', case when num = 'a4-pre-respondido' then now() + interval '5 days' end,
            now() - interval '5 hours', now() - interval '4 hours')
    returning id into rid;
    insert into request_targets (request_id, business_id, item_id, status, reply, answered_at, notified_at)
    values (rid, est.business_id, est.id, case when num = 'a4-pre-respondido' then 'rng' else 'sent' end,
            case when num = 'a4-pre-respondido' then '{"lo": 45000, "hi": 90000, "inc": ["Mano de obra", "Masilla y lijado"], "chg": ["Pintura si se daña más al abrir"], "nota": "Por las fotos se ve arreglable sin cambiar la puerta. Tráelo para confirmarlo.", "visita": null, "dias": "2 a 3 dias"}'::jsonb end,
            case when num = 'a4-pre-respondido' then now() - interval '4 hours' end, now() - interval '5 hours');
    -- Las fotos: las del propio negocio, como las de la semilla (owner_kind 'request' = el id de la solicitud).
    for ph in select m.url, m.w, m.h, row_number() over (order by m.sort, m.created_at) as rn from media m
               where m.owner_kind = 'business' and m.owner_id = est.business_id and m.status = 'visible' order by m.sort, m.created_at limit 2 loop
      insert into media (owner_kind, owner_id, url, w, h, status, sort, uploaded_by) values ('request', rid::text, ph.url, ph.w, ph.h, 'visible', (ph.rn - 1)::smallint, usr.id);
    end loop;
  end loop;
  -- ── 19 dic · B4 · Datos de ejemplo para la página pública de Auto (Mandato B). Solo negocios is_demo de NEG-AUTO, vecinos de prueba (+15705557xxx) y citas a4.
  --    Todo determinista (hashtext del id, nunca al azar) y repetible: la segunda corrida deja todo igual. ──
  declare
    guarda constant text[] := array['marcas','tipos_veh','espera_sala','transporte_cortesia','vende_piezas','instala','pago_plazos']; -- ESP_GUARDA (lib/catalogo-sub-comun.ts)
    todas_marcas constant text[] := array['acura','alfa','audi','bmw','buick','cadillac','chevy','chrysler','dodge','fiat','ford','freightliner','genesis','gmc','hino','honda','hyundai',
      'infiniti','international','isuzu','jaguar','jeep','kenworth','kia','landrover','lexus','lincoln','mack','mazda','mercedes','mini','mitsubishi','nissan','peterbilt','porsche','ram',
      'subaru','tesla','toyota','vw','volvo'];
    todos_tipos constant text[] := array['carro','suv','van','moto','diesel','rodante','pesado'];
    pedidas text[]; e jsonb; quitar text[]; poner jsonb; fv text[]; subs text[]; tv text[]; mk text[]; vcod text[]; k text; tag text; hz bigint; pct int; sel text[];
    ytab constant text := 'ABCDEFGHJKLMNPRSTVWXY123456789'; alfa constant text := 'ABCDEFGHJKLMNPRSTUVWXYZ0123456789'; letras constant text := 'ABCDEFGHJKLMNPRSTUVWXYZ';
    pesos constant int[] := array[8,7,6,5,4,3,2,10,0,9,8,7,6,5,4,3,2]; vals constant text := '12345678123457923456789';
    ve record; vinx text; pl text; wmi text; sm int; ch text; nn int; rr int; hv bigint; op record; ans jsonb; pregs jsonb; nq int; j int; txt text; qq jsonb;
  begin
    -- 5) «Datos de tu especialidad» (category_attrs.esp): solo las claves que piden los perfiles de sus especialidades vivas, y lo que deriva de ellas con la misma regla de
    --    especialidadGuardar (mk y veh) y de recalcularFiltros (etiquetas de filtro, solo las de claves explícitas).
    for b in select z.id, z.subcategory_ids as sids from businesses z where z.is_demo and z.category_id = 'NEG-AUTO' and z.status = 'active' order by z.id loop
      subs := coalesce((select array_agg(u2.sid) from unnest(b.sids) u2(sid) join subcategorias_vivas sv on sv.id = u2.sid), '{}');
      pedidas := coalesce((select array_agg(distinct k2) from subcategory_profiles sp cross join lateral unnest(sp.biz_fields) k2 where sp.subcategory_id = any(subs) and k2 = any(guarda)), '{}');
      continue when cardinality(pedidas) = 0;
      e := '{}'::jsonb; quitar := '{}'; poner := '{}'::jsonb;
      -- Interruptores (con variedad: unos sí, otros no).
      for k, pct in select * from (values ('espera_sala', 55), ('transporte_cortesia', 35), ('vende_piezas', 45), ('instala', 55), ('pago_plazos', 30)) v(a, b2) loop
        continue when not k = any(pedidas);
        hz := abs(hashtext(b.id || ':esp:' || k)::bigint);
        e := e || jsonb_build_object(k, (hz % 100) < pct);
      end loop;
      if e ? 'instala' and e ? 'vende_piezas' and not (e->>'vende_piezas')::boolean then e := e || '{"instala": false}'; end if;
      -- Tipos de vehículo: los de su especialidad (motos, diésel y pesado, casas rodantes, flotas, traslado) o carro y SUV.
      if 'tipos_veh' = any(pedidas) then
        hz := abs(hashtext(b.id || ':esp:tipos_veh')::bigint);
        sel := case when 'NEG-AUTO-32' = any(subs) then array['rodante'] || case when hz % 2 = 0 then array['van'] else '{}'::text[] end
                    when 'NEG-AUTO-29' = any(subs) then array['diesel','pesado'] || case when hz % 2 = 0 then array['suv'] else '{}'::text[] end
                    when 'NEG-AUTO-31' = any(subs) then array['carro','suv','moto']
                    when 'NEG-AUTO-30' = any(subs) then array['carro','suv','van'] || case when hz % 2 = 0 then array['pesado'] else '{}'::text[] end
                    when 'NEG-AUTO-39' = any(subs) then array['carro','suv','van'] || case when hz % 3 = 0 then array['moto'] else '{}'::text[] end
                    else array['carro','suv'] || case when hz % 3 > 0 then array['van'] else '{}'::text[] end end;
        tv := array(select w from unnest(todos_tipos) w where w = any(sel));
        e := e || jsonb_build_object('tipos_veh', to_jsonb(tv));
        vcod := array(select cc2 from (select case w when 'carro' then 'c' when 'suv' then 's' when 'van' then 's' when 'moto' then 'm' when 'diesel' then 'd' when 'pesado' then 'd' end as cc2, min(pos) as ord
                                          from unnest(tv) with ordinality tt(w, pos) group by 1) q where cc2 is not null order by ord);
        if cardinality(vcod) > 0 then poner := poner || jsonb_build_object('veh', to_jsonb(vcod)); else quitar := array_append(quitar, 'veh'); end if;
      end if;
      -- Marcas: todas (lista vacía, se quita mk), o un grupo creíble.
      if 'marcas' = any(pedidas) then
        hz := abs(hashtext(b.id || ':esp:marcas')::bigint);
        if 'NEG-AUTO-29' = any(subs) then sel := array['freightliner','hino','international','isuzu','kenworth','mack','peterbilt','ford','ram','chevy'];
        else
          sel := case hz % 5 when 1 then array['acura','honda','infiniti','lexus','mazda','mitsubishi','nissan','subaru','toyota']
                             when 2 then array['buick','cadillac','chevy','chrysler','dodge','ford','gmc','jeep','lincoln','ram']
                             when 3 then array['genesis','honda','hyundai','kia','nissan','toyota']
                             when 4 then array['audi','bmw','jaguar','landrover','mercedes','mini','porsche','volvo','vw']
                             else '{}'::text[] end;
        end if;
        mk := array(select w from unnest(todas_marcas) w where w = any(sel));
        e := e || jsonb_build_object('marcas', to_jsonb(mk));
        if cardinality(mk) > 0 then poner := poner || jsonb_build_object('mk', to_jsonb(mk)); else quitar := array_append(quitar, 'mk'); end if;
      end if;
      -- Etiquetas de filtro (recalcularFiltros): true la pone, false la quita; tipos_veh decide las cuatro de vehículo.
      select b2.filter_values into fv from businesses b2 where b2.id = b.id;
      fv := coalesce(fv, '{}');
      for k, tag in select * from (values ('transporte_cortesia','cortesia'), ('vende_piezas','tienda'), ('pago_plazos','financia'), ('espera_sala','espera')) v(a, b2) loop
        if e ? k then
          if (e->>k)::boolean then if not tag = any(fv) then fv := fv || tag; end if; else fv := array_remove(fv, tag); end if;
        end if;
      end loop;
      if e ? 'tipos_veh' then
        for k, tag in select * from (values ('moto','veh-moto'), ('diesel','veh-diesel'), ('rodante','veh-rv'), ('pesado','veh-pesado')) v(a, b2) loop
          if k = any(tv) then if not tag = any(fv) then fv := fv || tag; end if; else fv := array_remove(fv, tag); end if;
        end loop;
      end if;
      update businesses z set category_attrs = (jsonb_set(coalesce(z.category_attrs, '{}'::jsonb), '{esp}', coalesce(z.category_attrs->'esp', '{}'::jsonb) || e, true) - quitar) || poner,
                              filter_values = fv, updated_at = now()
       where z.id = b.id and (z.category_attrs is null or z.filter_values is distinct from fv
              or (jsonb_set(coalesce(z.category_attrs, '{}'::jsonb), '{esp}', coalesce(z.category_attrs->'esp', '{}'::jsonb) || e, true) - quitar) || poner is distinct from z.category_attrs);
    end loop;

    -- 6) Vehículos de ejemplo de los vecinos de prueba: placa de Pensilvania (tres letras y cuatro dígitos) y, en uno de cada tres, un VIN válido (el dígito verificador se calcula aquí con la regla de vin_valido).
    for ve in select v.id, v.year, v.make, v.plate as p0, v.vin as v0, abs(hashtext(v.id::text)::bigint) as h from user_vehicles v join users uu on uu.id = v.user_id
               where uu.is_test and uu.phone like '+15705557%' and v.removed_at is null and (v.plate is null or (v.vin is null and abs(hashtext(v.id::text)::bigint) % 3 = 0)) loop
      pl := ve.p0;
      if pl is null then
        hv := abs(hashtext(ve.id::text || ':placa')::bigint);
        pl := substr(letras, (hv % 23)::int + 1, 1) || substr(letras, ((hv / 23) % 23)::int + 1, 1) || substr(letras, ((hv / 529) % 23)::int + 1, 1) || lpad(((hv / 12167) % 10000)::text, 4, '0');
      end if;
      vinx := ve.v0;
      if vinx is null and ve.h % 3 = 0 then
        wmi := case ve.make when 'Toyota' then '4T1' when 'Honda' then '1HG' when 'Nissan' then '1N4' when 'Hyundai' then '5NP' when 'Chevrolet' then '1G1' when 'Ford' then '1FA'
                            when 'Dodge' then '2C3' when 'Jeep' then '1C4' else '1FT' end;
        hv := abs(hashtext(ve.id::text || ':vin')::bigint);
        vinx := wmi || substr(alfa, (hv % 33)::int + 1, 1) || substr(alfa, ((hv / 33) % 33)::int + 1, 1) || substr(alfa, ((hv / 1089) % 33)::int + 1, 1) || substr(alfa, ((hv / 35937) % 33)::int + 1, 1)
               || substr(alfa, ((hv / 1185921) % 33)::int + 1, 1) || '0' || substr(ytab, (((ve.year - 2010) % 30 + 30) % 30) + 1, 1) || substr('ABCDEFGHJKLMNPRSTUVWXYZ', ((hv / 39135393) % 23)::int + 1, 1)
               || lpad(((hv / 902) % 1000000)::text, 6, '0');
        sm := 0;
        for j in 1..17 loop
          ch := substr(vinx, j, 1);
          nn := case when ch ~ '[0-9]' then ch::int else substr(vals, strpos(letras, ch), 1)::int end;
          sm := sm + nn * pesos[j];
        end loop;
        rr := sm % 11;
        vinx := substr(vinx, 1, 8) || case when rr = 10 then 'X' else rr::text end || substr(vinx, 10);
      end if;
      update user_vehicles set plate = pl, vin = vinx, updated_at = now() where id = ve.id;
    end loop;

    -- 7) Citas de ejemplo con las preguntas de la plantilla de su servicio (una o dos respuestas, la pregunta copiada ES/EN) y, en la mitad de las de carrocería, «va por seguro».
    for op in select po.id, po.details->>'a4' as num, pt.questions as qs from operations po join items pi on pi.id = (po.details->>'svcId')::bigint join service_templates pt on pt.id = pi.template_id
               where po.kind = 'appointment' and po.is_test and po.details ? 'a4' and po.customer_answers is null and jsonb_typeof(pt.questions) = 'array' and jsonb_array_length(pt.questions) > 0 order by po.id loop
      hz := abs(hashtext(op.num)::bigint);
      nq := least(jsonb_array_length(op.qs), 1 + (hz % 2)::int, 3);
      ans := '[]'::jsonb;
      for j in 0..nq - 1 loop
        qq := op.qs -> j; txt := lower(qq->>'es');
        ans := ans || jsonb_build_array(jsonb_build_object('q', jsonb_build_object('es', qq->>'es', 'en', coalesce(qq->>'en', qq->>'es')),
          'a', case when txt like '%ruido%' then 'Sí, un chillido al frenar, sobre todo por la mañana.'
                    when txt like '%medida%' then 'La que dice el costado de la llanta: 215/55R16.'
                    when txt like '%sistemas%' then 'Alerta de carril y cámara de reversa.'
                    when txt like '%las trae%' then 'No, las compro con ustedes.'
                    when txt like '%cuántas%' or txt like '%cuantas%' then 'Cuatro.'
                    when txt like '%dónde está%' or txt like '%donde esta%' then 'En el estacionamiento de mi trabajo, en el centro.'
                    when txt like '%aceite%' then 'Sintético, el que recomienda el fabricante.'
                    when txt like '%delantera o trasera%' then 'La trasera.'
                    when txt like '%óxido%' or txt like '%oxido%' then 'Un poco de óxido en la parte baja de la puerta.'
                    when txt like '%rayones%' then 'Como tres, en la puerta trasera.'
                    when txt like '%pelada%' then 'Está pelada en una esquina.'
                    when txt like '%quemacocos%' then 'No tiene.'
                    when txt like '%pieza%' then 'La puerta delantera del lado del conductor.'
                    when txt like '%preocupe%' then 'Me preocupa un ruido al arrancar en frío.'
                    else 'Prefiero explicarlo en persona al llegar.' end));
      end loop;
      update operations set customer_answers = ans where id = op.id and customer_answers is null;
    end loop;
    -- 8) La copia de placa y VIN en las citas de ejemplo: solo si el perfil de su servicio los pide (ask.vin «req» u «opt») y el vehículo los tiene
    --    (lo mismo que hace lib/visitas.ts al reservar).
    update operations o set customer_plate = v.plate, customer_vin = v.vin
      from items pi join subcategory_profiles sp on sp.subcategory_id = pi.subcategory_id, user_vehicles v
     where o.kind = 'appointment' and o.is_test and o.details ? 'a4' and pi.id = (o.details->>'svcId')::bigint and coalesce(sp.ask->>'vin', 'no') in ('req', 'opt')
       and v.id = uuid_o_nulo(o.details#>>'{veh,id}') and v.user_id = o.user_id and (v.plate is not null or v.vin is not null)
       and o.customer_plate is null and o.customer_vin is null;
    update operations o set details = o.details || '{"seguro": true}'::jsonb
     where o.kind = 'appointment' and o.is_test and o.details ? 'a4' and split_part(o.details->>'a4', '-', 2) = 'cotiza' and coalesce(o.details->>'seguro', '') <> 'true'
       and abs(hashtext(o.details->>'a4')::bigint) % 2 = 0;
  end;
end $auto$;

commit;

begin;
set local lock_timeout = '10s';
-- 23 dic · Comida y Bebidas encendida en el SANDBOX, con el OK del fundador («Ok», 23 dic). Producción no lee este archivo: ahí la
-- enciende una persona en Super Admin > Catálogo. Hace lo mismo que catExperiencia (acciones-catalogo.ts): la misma exigencia y su renglón de auditoría.
-- UNA sola vez: si Comida ya se encendió o se apagó alguna vez (hay renglón), no se toca, para no deshacer lo que decida una persona en el Super Admin.
do $comida$
declare
  fams int;
  perfiles int;
  era boolean;
begin
  if legal_entorno() <> 'pruebas' then
    raise exception 'candado: esta base no dice que es el sandbox (legal_entorno() <> pruebas)';
  end if;
  select catalog_on into era from categories where id = 'NEG-FOOD' for update;
  if era is distinct from false or exists (select 1 from audit_entries where target_kind = 'category' and target_id = 'NEG-FOOD'
       and action in ('catalogo.cat.experiencia_encender', 'catalogo.cat.experiencia_apagar')) then
    return;
  end if;
  select count(*) into fams from catalog_families where category_id = 'NEG-FOOD' and status = 'on';
  select count(*) into perfiles from subcategories s join subcategory_profiles p on p.subcategory_id = s.id
    join catalog_families f on f.category_id = s.category_id and f.key = p.family and f.status = 'on'
   where s.category_id = 'NEG-FOOD' and s.status = 'on';
  if fams = 0 or perfiles = 0 then
    return;   -- el catálogo de Comida (0576) todavía no está: la próxima vuelta
  end if;
  -- Permisos de comida (0690, regla 8): si alguna especialidad pide un permiso sin ninguna regla encendida, su dueño quedaría sin salida: no se enciende.
  if exists (select 1 from subcategory_controls k join subcategories s on s.id = k.subcategory_id and s.category_id = 'NEG-FOOD' and s.status = 'on'
              where k.control = 'permiso' and not exists (select 1 from license_rules r where r.license_class = k.license_need and r.status = 'on')) then
    return;
  end if;
  begin
    update categories set catalog_on = true where id = 'NEG-FOOD';
  exception when others then   -- lo que la base no deja encender (un sugerido con edad mínima, por ejemplo) no tumba el despliegue: se avisa y se queda apagada
    raise warning 'Comida no se encendió: %', sqlerrm;
    return;
  end;
  insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, before, after, reason)
  select 'system', null, 'catalogo.cat.experiencia_encender', 'category', 'NEG-FOOD',
         jsonb_build_object('categoria', c.name->>'es', 'experiencia', 'apagada'),
         jsonb_build_object('experiencia', 'encendida', 'familias', fams, 'perfiles', perfiles,
           'negocios', (select count(*) from businesses b where b.category_id = c.id and b.status = 'active') || ' negocios'),
         'Encendida en el sandbox con el OK del fundador (23 dic)'
    from categories c where c.id = 'NEG-FOOD';
end $comida$;

commit;

begin;
set local lock_timeout = '30s';
set local statement_timeout = '120s';
-- 23 dic (B-0) · Belleza de muestra: sus tarjetas decían «Desde $20» y al entrar no había ningún servicio (solo Barbería El Primo los tenía). Cada negocio de muestra llega hasta 6 servicios y
-- 2 extras por subcategoría, de los sugeridos normales y sin edad mínima, con un precio de muestra que sale del tiempo que toman. La categoría sigue apagada: esto no la enciende. Repetible.
do $bell$
declare b record; t record; sec bigint; h bigint; cents int; tope int; n int;
begin
  if to_regprocedure('public.legal_entorno()') is null or legal_entorno() <> 'pruebas' then
    raise exception 'candado: esta base no dice que es el sandbox (legal_entorno() <> pruebas); el contenido de Belleza no corre aqui';
  end if;
  for b in select z.id, sc as sub, sb.name from businesses z cross join lateral unnest(z.subcategory_ids) sc join subcategories sb on sb.id = sc
            join subcategory_profiles sp on sp.subcategory_id = sc and coalesce(sp.control, 'normal') = 'normal'
            where z.is_demo and z.category_id = 'NEG-BELL' and z.status = 'active'
              and not exists (select 1 from business_members m where m.business_id = z.id) order by z.id, sc loop
    continue when exists (select 1 from items i where i.business_id = b.id and i.module = 'svc' and i.subcategory_id = b.sub);
    sec := null; n := 0;
    foreach tope in array array[6, 2] loop
      for t in select pt.* from service_templates pt where pt.subcategory_id = b.sub and pt.module = 'svc' and pt.status = 'on' and pt.control = 'normal' and pt.age_min = 0
                and (case when tope = 6 then pt.svc_kind in ('fijo', 'desde') and pt.duration_min is not null else pt.svc_kind = 'extra' end) order by pt.sort, pt.id limit tope loop
        if sec is null then
          insert into item_sections (business_id, module, name, sort)
          values (b.id, 'svc', b.name, coalesce((select max(e.sort) + 1 from item_sections e where e.business_id = b.id and e.module = 'svc'), 0)) returning id into sec;
        end if;
        h := abs(hashtext(b.id || ':' || t.key)::bigint); n := n + 1;
        cents := case when t.svc_kind = 'extra' then (1 + h % 4) * 500 else greatest(1000, (round(t.duration_min * (60 + h % 40) / 500.0) * 500)::int) end;
        insert into items (business_id, module, section_id, name, descr, price_cents, duration_min, price_from, svc_kind, svc_attrs, sort, subcategory_id, template_id, is_extra)
        values (b.id, 'svc', sec, t.name, t.descr, cents, t.duration_min, t.svc_kind = 'desde', t.svc_kind, coalesce(t.attrs, '{}'::jsonb), n, b.sub, t.id, t.svc_kind = 'extra');
      end loop;
    end loop;
  end loop;
  -- Sin nadie que atienda ni el módulo encendido, la página no enseña los servicios: dos personas inventadas por negocio, con el horario del local.
  for b in select z.id from businesses z where z.is_demo and z.category_id = 'NEG-BELL' and z.status = 'active'
              and exists (select 1 from items i where i.business_id = z.id and i.module = 'svc' and i.template_id is not null and i.removed_at is null)
              and not exists (select 1 from business_members m where m.business_id = z.id) loop
    h := abs(hashtext(b.id)::bigint);
    insert into business_members (business_id, kind, display_name, status, show_on_page, takes_bookings, same_as_business_hours, sort)
    select b.id, 'staff', (array['Yesenia Marte', 'Carolina Peña', 'Wendy Cabrera', 'Nathaly Ortiz', 'Yokasta Reyes', 'Rosanna Díaz', 'Melissa Then', 'Arelis Santos'])[1 + (h + k * 3) % 8], 'active', true, true, true, k
      from generate_series(0, 1) k;
    update businesses set modules_on = array(select distinct m from unnest(coalesce(modules_on, '{}'::text[]) || array['svc', 'citas', 'staff']) m) where id = b.id;
  end loop;
end $bell$;
commit;

begin;
set local lock_timeout = '10s';
-- 23 dic · «Panel en vivo y con sonido» (panel.en_vivo) encendido en el SANDBOX. En producción nace apagado (0568) y lo enciende una persona en Super Admin >
-- Sistema > Interruptores. UNA sola vez: con un renglón de auditoría (de aquí o de una persona) no se toca, para no deshacer lo que alguien decidió.
do $envivo$
begin
  if legal_entorno() <> 'pruebas' then
    raise exception 'candado: esta base no dice que es el sandbox (legal_entorno() <> pruebas)';
  end if;
  perform 1 from feature_flags where key = 'panel.en_vivo' and not enabled for update;
  if not found or exists (select 1 from audit_entries where target_kind = 'feature_flag' and target_id = 'panel.en_vivo' and action = 'sistema.flag') then
    return;
  end if;
  update feature_flags set enabled = true, updated_at = now(), updated_by = null where key = 'panel.en_vivo';
  insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, before, after, reason)
  values ('system', null, 'sistema.flag', 'feature_flag', 'panel.en_vivo', '{"encendido":"no","alcance":"todas las ciudades"}', '{"encendido":"sí","alcance":"todas las ciudades"}',
    'Encendido en el sandbox para probar el aviso y el sonido de los pedidos (23 dic)');
end $envivo$;

commit;

begin;
set local lock_timeout = '10s';
-- 31 dic (el fundador: «Enciende el panel») · El panel nuevo del negocio (panel.limpio) encendido en el SANDBOX para que lo pruebe. En producción nace apagado (1460) y lo
-- enciende una persona en Super Admin > Sistema > Interruptores. UNA sola vez: con un renglón de auditoría (de aquí o de una persona) no se toca. Vuelta atrás: apagarlo ahí.
do $panellimpio$
begin
  if legal_entorno() <> 'pruebas' then
    raise exception 'candado: esta base no dice que es el sandbox (legal_entorno() <> pruebas)';
  end if;
  perform 1 from feature_flags where key = 'panel.limpio' and not enabled for update;
  if not found or exists (select 1 from audit_entries where target_kind = 'feature_flag' and target_id = 'panel.limpio' and action = 'sistema.flag') then
    return;
  end if;
  update feature_flags set enabled = true, updated_at = now(), updated_by = null where key = 'panel.limpio';
  insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, before, after, reason)
  values ('system', null, 'sistema.flag', 'feature_flag', 'panel.limpio', '{"encendido":"no","alcance":"todas las ciudades"}', '{"encendido":"sí","alcance":"todas las ciudades"}',
    'Encendido en el sandbox para que el fundador pruebe el panel nuevo (31 dic)');
end $panellimpio$;

commit;

begin;
set local lock_timeout = '30s';
set local statement_timeout = '60s';
-- 24 dic (Hogar H-2) · Servicios de muestra que se cobran por medida y traían opciones pensadas para un precio único: «¿Qué tan grande?» +$70 se sumaba a CADA pie² (200 pie² = $14,700).
-- En lo que va por unidad, lo que se elige cambia el precio de la unidad; el tamaño ya lo dice la medida. Solo cambia la opción vieja de los negocios de muestra. Repetible.
do $medida$
declare x record;
begin
  if to_regprocedure('public.legal_entorno()') is null or legal_entorno() <> 'pruebas' then
    raise exception 'candado: esta base no dice que es el sandbox (legal_entorno() <> pruebas); las opciones por medida no corren aqui';
  end if;
  for x in select * from (values
    ('Hueco en la pared', '¿Qué tan grande?', '[{"t":{"es":"Tipo de pared","en":"Wall type"},"o":[{"n":{"es":"Drywall","en":"Drywall"},"p":0,"m":0},{"n":{"es":"Yeso viejo","en":"Old plaster"},"p":200,"m":30}]}]'),
    ('Limpieza de ductos', '¿Cuántas salidas?', '[{"t":{"es":"Desinfección","en":"Sanitizing"},"o":[{"n":{"es":"Sin desinfectar","en":"Without sanitizing"},"p":0,"m":0},{"n":{"es":"Con desinfección","en":"With sanitizing"},"p":500,"m":30}]}]'),
    ('Preparar apartamento para el nuevo inquilino', '¿Cuántos cuartos?', '[{"t":{"es":"Pintura","en":"Painting"},"o":[{"n":{"es":"Solo retoques","en":"Touch-ups only"},"p":0,"m":0},{"n":{"es":"Pintar completo","en":"Full repaint"},"p":12000,"m":120}]}]'),
    ('Pintar un cuarto', '¿Qué tan grande?', '[{"t":{"es":"Manos de pintura","en":"Coats of paint"},"o":[{"n":{"es":"Dos manos","en":"Two coats"},"p":0,"m":0},{"n":{"es":"Tres manos (cambio de color)","en":"Three coats (color change)"},"p":75,"m":60}]}]')
  ) v(nombre, vieja, nuevas) loop
    update items i set svc_opts = x.nuevas::jsonb from businesses b
     where b.id = i.business_id and b.is_demo and b.category_id = 'NEG-HOGAR' and i.module = 'svc' and i.svc_kind = 'area' and i.removed_at is null
       and i.name->>'es' = x.nombre and i.svc_opts->0->'t'->>'es' = x.vieja;
  end loop;
end $medida$;
commit;

begin;
set local lock_timeout = '30s';
set local statement_timeout = '60s';
-- 24 dic (KG + JP, pieza 6a) · Un plan del Hogar de cada tipo, con sus filas por mes (plan_months), para ver el plan, la cita y la cola «Meses de planes» sin esperar un mes. Seis planes de una
-- vecina de prueba, con tarjeta y cobros simulados: por pagar · pagado y con el siguiente por pagar · pagado que pasó al mes que viene · meses fijos, pagado cada mes · dos en revisión (uno pagado y
-- uno sin pagar) con su caso. Cada uno nace una sola vez (client_key fijo): correrla otra vez no duplica ni toca lo que se decidió.
do $planes$
declare
  u uuid; f record; k text; hoy date; m0 date; ma date; ms date; va date; vh date; vs date; op bigint; pl bigint; num text; pago bigint; vis bigint; fila bigint; seq int; dia date; fijo boolean;
  -- El segundo martes de un mes: el día de todos.
  martes constant text := 'select ($1 + ((2 - extract(dow from $1)::int + 7) % 7) + 7)::date';
begin
  if to_regprocedure('public.legal_entorno()') is null or legal_entorno() <> 'pruebas' then
    raise exception 'candado: esta base no dice que es el sandbox (legal_entorno() <> pruebas); los planes de muestra no corren aqui';
  end if;
  insert into users (phone, phone_verified_at, first_name, last_name, lang, home_city_id, is_test) values ('+15705550261', now(), 'Marisol', 'Peralta', 'es', 'hzl', true) on conflict (phone) do nothing;
  select id into u from users where phone = '+15705550261' and is_test;
  if u is null then return; end if;
  insert into payment_methods (user_id, stripe_pm_id, brand, last4, exp, is_default, simulated) values (u, 'pm_sim_visa_4242_planes', 'visa', '4242', '12/30', true, true) on conflict (stripe_pm_id) do nothing;
  foreach k in array array['por_pagar', 'pagado', 'adelantado', 'fijos', 'revisa_pagado', 'revisa_sin_pagar'] loop
    continue when exists (select 1 from operations o where o.user_id = u and o.client_key = md5('kg6a-' || k)::uuid);
    fijo := k = 'fijos';
    -- El único de muestra con meses fijos no tenía cuenta de cobro: la simulada, como la de 0015.
    if fijo then
      insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, requirements, bank_last4, simulated)
        select 'calefaccion-aire-cibao', 'acct_sim_calefaccion-aire-cibao', 'enabled', true, true, '[]'::jsonb, '4410', true from businesses where id = 'calefaccion-aire-cibao' and is_demo on conflict (business_id) do nothing;
    end if;
    select i.id as item, i.name, i.price_cents, z.id as biz, z.city_id, c.timezone as tz into f
      from items i join businesses z on z.id = i.business_id and z.is_demo and z.category_id = 'NEG-HOGAR' and z.status = 'active' join cities c on c.id = z.city_id
      join stripe_accounts a on a.business_id = z.id and a.simulated and a.charges_enabled
     where i.module = 'svc' and i.svc_kind = 'plan' and i.status = 'live' and i.removed_at is null and i.price_cents > 0 and i.svc_attrs->>'fr' = 'mes' and (i.svc_attrs ? 'vis') = fijo order by i.id limit 1;
    continue when not found;
    hoy := (now() at time zone f.tz)::date; m0 := date_trunc('month', hoy)::date; ma := (m0 - interval '1 month')::date; ms := (m0 + interval '1 month')::date;
    execute martes into va using ma; execute martes into vh using m0; execute martes into vs using ms;
    if fijo then -- la próxima de abril u octubre
      dia := ms; while extract(month from dia) not in (4, 10) loop dia := (dia + interval '1 month')::date; end loop;
      execute martes into vs using dia;
    end if;
    num := 'PL-' || nextval('plan_seq');
    insert into operations (number, kind, city_id, business_id, user_id, status, scheduled_at, details, subtotal_cents, total_cents, pay_mode, confirmed_at, answered_at, client_key, is_test)
    values (num, 'plan', f.city_id, f.biz, u, 'confirmed', (vs + time '10:00') at time zone f.tz, jsonb_build_object('svc', f.name, 'svcId', f.item::text, 'casa', jsonb_build_object('dir', '125 N Wyoming St', 'tenure', 'dueno')), f.price_cents, f.price_cents, 'app', now(), now(), md5('kg6a-' || k)::uuid, true)
    returning id into op;
    insert into plan_subscriptions (operation_id, business_id, user_id, city_id, item_id, price_cents, dow, nth, window_m, visit_months, charge_day, first_visit_on, next_visit_on, next_charge_on, payment_method, status, charges_ok)
    values (op, f.biz, u, f.city_id, f.item, f.price_cents, 2, 2, 600, case when fijo then array[4, 10]::smallint[] end, 12, case when k = 'por_pagar' then vs else va end, vs, case when fijo then ms + 11 else vs end, 'pm_sim_visa_4242_planes', 'active', case when fijo then 2 when k in ('por_pagar', 'revisa_sin_pagar') then 0 else 1 end)
    returning id into pl;
    insert into operation_events (operation_id, kind, actor, actor_id, note) values (op, 'sent', 'user', u, '{"es":"Empezó el plan","en":"Started the plan"}');
    -- Sus cobros simulados: el del mes pasado y, en meses fijos, también el de este.
    seq := 0; pago := null;
    foreach dia in array case when k in ('por_pagar', 'revisa_sin_pagar') then array[]::date[] when fijo then array[ma + 11, m0 + 11] when k = 'adelantado' then array[m0] else array[va] end loop
      seq := seq + 1;
      insert into sim_intents (id, amount_cents, fee_cents, destination, status, captured_cents, card) values ('pi_sim_semilla-plan-' || op || '-' || seq, f.price_cents, 0, 'acct_sim_' || f.biz, 'succeeded', f.price_cents, 'pm_sim_visa_4242') on conflict (id) do nothing;
      insert into offsession_charges (kind, ref_id, purpose, operation_id, business_id, city_id, payer_user_id, amount_cents, fee_cents, destination, pm, idem_key, detail)
      values ('plan', pl::text, 'periodo-' || dia, op, f.biz, f.city_id, u, f.price_cents, 0, 'acct_sim_' || f.biz, 'pm_sim_visa_4242_planes', 'semilla-plan-' || pl || '-' || dia, jsonb_build_object('next', dia, 'day', 12));
      update offsession_charges set sent_at = now() where kind = 'plan' and ref_id = pl::text and status = 'pending'; -- nace en camino, sale y se cierra, como los de verdad
      update offsession_charges set status = 'done', stripe_pi = 'pi_sim_semilla-plan-' || op || '-' || seq where kind = 'plan' and ref_id = pl::text and status = 'pending';
      insert into payments (operation_id, user_id, business_id, city_id, kind, seq, method, stripe_payment_intent, amount_cents, held_cents, fee_cents, status, card_brand, card_last4, captured_at, simulated)
      values (op, u, f.biz, f.city_id, 'plan', seq, 'card', 'pi_sim_semilla-plan-' || op || '-' || seq, f.price_cents, f.price_cents, 0, 'captured', 'visa', '4242', least((dia + time '08:00') at time zone f.tz, now()), true) returning id into pago;
    end loop;
    -- Las visitas: la que ya pasó (dada, vencida sin marcar o quitada a tiempo) y la que viene.
    if k in ('pagado', 'revisa_pagado', 'revisa_sin_pagar', 'adelantado') then
      dia := case when k = 'adelantado' then vh else va end;
      insert into operations (number, kind, city_id, business_id, user_id, status, status_detail, cancelled_by, cancelled_at, cancel_reason, scheduled_at, duration_min, buffer_min, details, subtotal_cents, total_cents, deposit_cents, pay_mode, confirmed_at, answered_at, done_at, client_key, is_test)
      values ('C-' || nextval('operations_appt_seq'), 'appointment', f.city_id, f.biz, u, case k when 'pagado' then 'done' when 'adelantado' then 'cancelled' else 'expired' end, case k when 'pagado' then 'done' end, case k when 'adelantado' then 'user' end, case k when 'adelantado' then now() end, case k when 'adelantado' then 'a_tiempo' end,
              (dia + time '10:00') at time zone f.tz, 120, 0, jsonb_build_object('k', 'plan', 'plan', num, 'rubro', 'hogar', 'svc', f.name, 'svcId', f.item::text, 'casa', jsonb_build_object('dir', '125 N Wyoming St', 'tenure', 'dueno'), 'win', 720, 'mes', to_char(dia, 'YYYY-MM-01')), 0, 0, 0, 'app', now(), now(), case k when 'pagado' then (dia + time '12:00') at time zone f.tz end, md5('kg6a-v1-' || k)::uuid, true) returning id into vis;
      insert into plan_months (plan_id, city_id, month, visit_op, state, payment_id, motivo)
      values (pl, f.city_id, date_trunc('month', dia)::date, case when k <> 'adelantado' then vis end, case k when 'pagado' then 'paid' when 'adelantado' then 'moved' else 'review' end, pago, case k when 'pagado' then 'pagado' when 'adelantado' then 'credito_movido' else 'visita_sin_marcar' end) returning id into fila;
      if k like 'revisa%' then
        insert into queue_items (queue, subject_kind, subject_id, business_id, city_id, priority) values ('plan', 'plan_month', fila::text, f.biz, f.city_id, 'alta') on conflict (queue, subject_kind, subject_id) where status = 'open' do nothing;
      end if;
      if k <> 'adelantado' then insert into plan_months (plan_id, city_id, month, state, motivo) values (pl, f.city_id, m0, 'skipped', 'sin_visita'); end if; -- este mes la persona lo saltó
    end if;
    insert into operations (number, kind, city_id, business_id, user_id, status, scheduled_at, duration_min, buffer_min, details, subtotal_cents, total_cents, deposit_cents, pay_mode, confirmed_at, answered_at, client_key, is_test)
    values ('C-' || nextval('operations_appt_seq'), 'appointment', f.city_id, f.biz, u, 'confirmed', (vs + time '10:00') at time zone f.tz, 120, 0,
            jsonb_build_object('k', 'plan', 'plan', num, 'rubro', 'hogar', 'svc', f.name, 'svcId', f.item::text, 'casa', jsonb_build_object('dir', '125 N Wyoming St', 'tenure', 'dueno'), 'win', 720) || case when fijo then '{"fija": true}'::jsonb else jsonb_build_object('mes', to_char(vs, 'YYYY-MM-01')) end, 0, 0, 0, 'app', now(), now(), md5('kg6a-v2-' || k)::uuid, true) returning id into vis;
    if not fijo then -- meses fijos no lleva filas: se paga cada mes y la visita toca en los suyos
      insert into plan_months (plan_id, city_id, month, visit_op, state, payment_id, motivo) values (pl, f.city_id, ms, vis, case when k = 'adelantado' then 'paid' else 'open' end, case when k = 'adelantado' then pago end, case when k = 'adelantado' then 'credito' else 'por_venir' end);
      update plan_subscriptions set updated_at = now() where id = pl; -- la copia del próximo cobro la pone la base
    end if;
  end loop;
end $planes$;
commit;

begin;
set local lock_timeout = '30s';
set local statement_timeout = '120s';
-- 31 dic (cliente nuevo, sección 1) · Lo que el modelo aprobado enseña y a la muestra le faltaba: la nota de los negocios (casi todos decían «Nuevo»), el horario y la foto de los dos de auxilio
-- 24/7, y dos negocios de comida sin dueño para «También en Hazleton». Solo donde está vacío: un negocio con una reseña no se toca, y otra vuelta no cambia nada. Los planes gratis y uno de cada
-- ocho Pro se quedan sin reseñas a propósito, para que «Nuevo» también se vea; los negocios «To'Latino Demo», igual.
do $cliente_nuevo$
declare
  vecinos uuid[]; b record; n int; cincos int; meta numeric; h int; rid bigint; s record; dia bigint; serie uuid;
  confirman constant text[] := array['Confirmo. Yo voy ahí hace años y nunca me han quedado mal.', 'Lo mismo digo. Buen precio y buen trato.', 'Mi mamá no va a otro sitio.', 'Me lo recomendó una vecina y ahora lo recomiendo yo.',
    'Sí, muy buenos. Díganles que van de parte de la Wyoming.', 'A mí también me fue muy bien con ellos.', 'Gente seria. Cumplen con lo que dicen.', 'Totalmente de acuerdo. Hablan español y te explican todo.',
    'Fui la semana pasada y salí contenta.', 'De los mejores de Hazleton.', 'Siempre que puedo les mando a alguien.', 'Mi esposo y yo somos clientes fijos.', 'No falla. Lleguen temprano, que se llena.', 'Buenísimo, y queda cerca de todo.'];
  frases constant text[] := array[
    'Muy buen trato y todo salió como lo pedí. Vuelvo seguro.', 'Me atendieron en español de principio a fin y sin apuro.', 'Llegué sin conocer el sitio y me explicaron todo con paciencia.',
    'Puntuales y con buen precio. Se lo recomendé a mi hermana.', 'Todo limpio y ordenado, y la gente muy amable.', 'Es la tercera vez que voy y siempre quedo contento.',
    'Me resolvieron el mismo día y me dijeron el precio antes de empezar.', 'Buen servicio. Los sábados se llena, mejor ir temprano.', 'Se nota que les importa hacer las cosas bien.',
    'Lo encontré aquí en la app y no me equivoqué. Muy recomendado.', 'Fácil de encontrar y contestan rápido los mensajes.', 'Cumplieron con lo que dijeron, sin sorpresas al pagar.',
    'Mi familia y yo quedamos muy a gusto. Gracias por el trato.', 'Calidad de verdad y cerca de la casa. No busco más.'];
begin
  if to_regprocedure('public.legal_entorno()') is null or legal_entorno() <> 'pruebas' then
    raise exception 'candado: esta base no dice que es el sandbox (legal_entorno() <> pruebas); las reseñas de muestra no corren aqui';
  end if;
  -- Los 14 vecinos de ejemplo de la semilla 0007 (555-0201 a 0214).
  select array_agg(id order by phone) into vecinos from users where phone between '+15705550201' and '+15705550214';
  if coalesce(cardinality(vecinos), 0) < 14 then return; end if;
  for b in
    select z.id, z.city_id, (select x.nota from (values ('barberia-el-primo', 4.9), ('panaderia-la-espiga', 4.9), ('cafe-quisqueya', 4.8), ('pollo-don-lucho', 4.6), ('tacos-el-guero', 4.7), ('mariscos-la-bahia', 4.5),
        ('jugos-tropical', 4.6), ('salon-glamour', 4.8), ('trenzas-yaritza', 4.9), ('taller-hermanos-pena', 4.8), ('llantera-el-cibao', 4.8), ('plomeria-rodriguez', 4.7), ('clinica-esperanza', 4.7),
        ('dental-sonrisa', 4.7), ('meal-prep-yuli', 4.9), ('taquiza-don-chuy', 4.6), ('chimi-el-primo', 4.7)) x(id, nota) where x.id = z.id) as nota
      from businesses z left join business_stats_cache c on c.business_id = z.id
     where z.is_demo and z.status = 'active' and z.id not like 'demo-%' and not exists (select 1 from reviews r where r.business_id = z.id) order by z.id
  loop
    h := abs(hashtext(b.id) % 1000);
    continue when b.nota is null and (h % 8 = 0 or not exists (select 1 from business_stats_cache c where c.business_id = b.id and c.plan = 'pro'));
    n := 8 + h % 7; meta := coalesce(b.nota, 4.4 + (h % 6) / 10.0); if b.nota is not null then n := 14; end if;
    cincos := round((meta - 4) * n);
    insert into reviews (business_id, city_id, user_id, src, stars, body, lang, created_at)
    select b.id, b.city_id, vecinos[1 + (h + i) % 14], 'vis', case when (i * 17) % n < cincos then 5 else 4 end, frases[1 + (h + i * 3) % 14], 'es', now() - make_interval(days => 3 + i * 9 + h % 7)
      from generate_series(0, n - 1) i
     where not exists (select 1 from businesses z where z.id = b.id and z.owner_user_id = vecinos[1 + (h + i) % 14])
       and not exists (select 1 from business_members m where m.business_id = b.id and m.user_id = vecinos[1 + (h + i) % 14] and m.status = 'active');
    perform reviews_stats(b.id);
  end loop;
  -- Auxilio y grúas de la semilla 0069: se llaman «24/7» y no tenían horario ni foto. Son de ejemplo (sin dueño y con teléfono 555), aunque no lleven la marca is_demo.
  for s in select z.id, x.foto from (values ('auxilio-movil-rivera', '18863497'), ('gruas-el-primo', '17429097'), ('gruas-don-pepe', '8931961')) x(id, foto)
             join businesses z on z.id = x.id and z.owner_user_id is null and z.phone like '+1570555%' loop
    if s.id <> 'gruas-don-pepe' then
      insert into business_hours (business_id, module, weekday, open, ranges) select s.id, '', d, true, '[["00:00", "00:00"]]'::jsonb from generate_series(0, 6) d
       where not exists (select 1 from business_hours w where w.business_id = s.id) on conflict do nothing;
    end if;
    insert into media (owner_kind, owner_id, url, status, sort) select 'business', s.id, format('https://images.pexels.com/photos/%s/pexels-photo-%s.jpeg', s.foto, s.foto), 'visible', 0
     where not exists (select 1 from media m where m.owner_kind = 'business' and m.owner_id = s.id);
  end loop;
  -- «To'Latino Demo · Comida» llevaba la misma portada que Sabor Dominicano y salía a su lado: su cuarta foto pasa a ser la portada, y se corre a unas 9 millas, fuera de las 5 con que abre la
  -- lista. Su página y su panel siguen igual. Una sola vez: después ya no comparten portada.
  if exists (select 1 from media d join media o on o.url = d.url and o.owner_kind = 'business' and o.owner_id = 'sabor-dominicano' and o.sort = 0 where d.owner_kind = 'business' and d.owner_id = 'demo-food' and d.sort = 0) then
    update media set sort = sort + 100 where owner_kind = 'business' and owner_id = 'demo-food' and url = (select url from media where owner_kind = 'business' and owner_id = 'sabor-dominicano' and sort = 0 order by id limit 1);
    update businesses set geo = st_setsrid(st_makepoint(-76.12, 41.04), 4326)::geography where id = 'demo-food' and is_demo;
  end if;
  -- Dos negocios de comida que un vecino recomendó y todavía no tienen dueño.
  for s in select * from (values ('Colmado y Comida Doña Altagracia', '215 W Diamond Ave, Hazleton PA', '+15705550271'), ('Pastelitos de la 15', '34 E 15th St, Hazleton PA', '+15705550272')) x(nombre, dir, tel) loop
    continue when exists (select 1 from seed_listings l where l.name = s.nombre);
    insert into recommendations (by_user_id, city_id, business_name, category_id, "where", address, contact_phone) values (vecinos[1], 'hzl', s.nombre, 'NEG-FOOD', 'address', s.dir, s.tel) returning id into rid;
    insert into seed_listings (recommendation_id, city_id, category_id, name, "where", address, phone, created_by) values (rid, 'hzl', 'NEG-FOOD', s.nombre, 'address', s.dir, s.tel, vecinos[1]);
    update recommendations set status = 'seeded', seed_id = (select l.id from seed_listings l where l.recommendation_id = rid), decided_at = now(), decision_reason = 'Muestra del sandbox' where id = rid;
  end loop;
  -- Lo que los vecinos recomiendan: cada negocio con un número distinto de vecinos («1 vecino» cuatro veces se veía pobre). Son comentarios en la publicación donde ya se le recomienda; quien ya
  -- lo recomendó no repite. Se cuenta por vecino, así que otra vuelta no añade nada.
  for b in select x.id, x.n, z.city_id, z.owner_user_id, coalesce(
        (select p.id from com_posts p where p.business_id = x.id and p.kind = 'recomendacion' and p.status = 'visible' and p.city_id = z.city_id and p.comments_locked_at is null order by p.id limit 1),
        (select c.post_id from com_comments c join com_posts p on p.id = c.post_id and p.status = 'visible' and p.comments_locked_at is null where c.business_id = x.id and c.status = 'visible' order by c.id limit 1)) as pub
      from (values ('panaderia-la-espiga', 9), ('sabor-dominicano', 7), ('plomeria-rodriguez', 5), ('junior-a-domicilio', 4), ('sastreria-don-julio', 3)) x(id, n) join businesses z on z.id = x.id and z.status = 'active'
  loop
    continue when b.pub is null;
    h := abs(hashtext(b.id) % 14);
    for n in 0..13 loop
      exit when (select count(distinct y.u) from (select p.author_user_id as u from com_posts p where p.business_id = b.id and p.kind = 'recomendacion' and p.status = 'visible'
                   union all select c.author_user_id from com_comments c where c.business_id = b.id and c.status = 'visible') y) >= b.n;
      rid := null; select 1 into rid from com_comments c where c.business_id = b.id and c.author_user_id = vecinos[1 + (h + n) % 14] limit 1;
      continue when rid is not null or vecinos[1 + (h + n) % 14] is not distinct from b.owner_user_id
        or exists (select 1 from com_posts p where p.business_id = b.id and p.author_user_id = vecinos[1 + (h + n) % 14])
        or exists (select 1 from business_members m where m.business_id = b.id and m.user_id = vecinos[1 + (h + n) % 14] and m.status = 'active');
      insert into com_comments (post_id, author_user_id, body, lang, business_id) values (b.pub, vecinos[1 + (h + n) % 14], confirman[1 + (h + n) % 14], 'es', b.id);
    end loop;
  end loop;
  -- Un Fogón abierto: Meal Prep by Yuli recibe pedidos dos semanas y entrega el día después. Las fechas salen del día en que corre: cuando a la venta le quedan menos de tres días (o se agotó), la
  -- próxima vuelta (el siguiente despliegue) cierra esa y abre otra; nunca hay dos de muestra.
  select z.id, z.city_id, zona_ciudad(z.city_id) as tz, (select m.user_id from business_members m where m.business_id = z.id and m.kind = 'owner' and m.status = 'active' and m.user_id is not null limit 1) as dueno,
         (select m.id from media m where m.owner_kind = 'business' and m.owner_id = z.id and m.status = 'visible' and m.purged_at is null and not m.private order by m.sort, m.id limit 1) as foto
    into b from businesses z where z.id = 'meal-prep-yuli' and z.is_demo and z.status = 'active';
  if b.dueno is not null and not exists (select 1 from fogones f where f.business_id = b.id and f.estado = 'programada' and not f.privada and f.abre_at <= now() and f.cierra_at > now() + interval '3 days' and fogon_quedan_total(f.id) > 0) then
    update fogones set estado = 'cerrada', cerrada_at = now() where business_id = b.id and estado = 'programada' and titulo->>'es' = 'Bandejas para la familia';
    insert into fogones (business_id, city_id, titulo, nota, foto_media, abre_at, cierra_at, reloj_min, recoge, created_by)
      values (b.id, b.city_id, '{"es":"Bandejas para la familia","en":"Family trays"}', '{"es":"Cada bandeja rinde para ocho personas.","en":"Each tray feeds eight people."}', b.foto, now() - interval '1 hour',
              ((now() at time zone b.tz)::date + 14 + time '20:00') at time zone b.tz, 10, true, b.dueno) returning id into rid;
    insert into fogon_dias (fogon_id, fecha, desde_min, hasta_min, cada_min, city_id) values (rid, (now() at time zone b.tz)::date + 15, 660, 1080, 30, b.city_id) returning id into dia;
    perform fogon_poner_horas(dia);
    insert into fogon_productos (fogon_id, nombre, descr, precio_cents, tax_pct, hay, sort, city_id) values
      (rid, '{"es":"Lasaña de res","en":"Beef lasagna"}', '{"es":"Bandeja entera, lista para el horno","en":"Full tray, oven ready"}', 4500, 6, 30, 0, b.city_id),
      (rid, '{"es":"Pollo guisado con arroz","en":"Stewed chicken with rice"}', '{"es":"Bandeja entera","en":"Full tray"}', 4000, 6, 30, 1, b.city_id);
    update fogones set estado = 'programada', publicada_at = now() where id = rid;
  end if;
  -- El camión de hoy: Chimi El Primo ya para cada día de 11 AM a 9 PM (semilla 0081) y sus paradas se repiten solas; de noche no quedaba ninguno. Se le suma la parada de la noche, de 9:30 PM a
  -- 2 AM, también en serie: así hay camión desde la mañana hasta las 2 AM. Si el
  -- camión está apagado, sin permiso o con otra parada a esa hora, se salta sin tumbar lo demás.
  begin
    if exists (select 1 from camion_series where business_id = 'chimi-el-primo') and not exists (select 1 from camion_series where business_id = 'chimi-el-primo' and desde_min = 1290) then
      select z.city_id, zona_ciudad(z.city_id) as tz into b from businesses z where z.id = 'chimi-el-primo' and z.is_demo and z.status = 'active';
      if b.tz is not null then
        for n in 0..6 loop
          insert into camion_series (business_id, city_id, lugar, punto, dow, desde_min, hasta_min, cupo)
            values ('chimi-el-primo', b.city_id, 'Frente a la terminal de autobuses', st_setsrid(st_makepoint(-75.9752, 40.9571), 4326)::geography, extract(dow from (now() at time zone b.tz)::date + n)::int, 1290, 1560, 4) returning id into serie;
          if ((now() at time zone b.tz)::date + n + interval '1560 minutes') at time zone b.tz > now() + interval '2 hours' then perform camion_repetir(serie, (now() at time zone b.tz)::date + n); end if;
        end loop;
      end if;
    end if;
  exception when others then raise warning 'camión de noche de muestra: %', sqlerrm;
  end;
end $cliente_nuevo$;
commit;

begin;
set local lock_timeout = '10s';
-- 31 dic · La app nueva del cliente (cliente.limpio) encendida en el SANDBOX para que el fundador la pruebe (MQ: «Enciendelas tu»), igual que el panel (MM). En producción nace apagada (1471) y la
-- enciende una persona en Super Admin > Sistema > Interruptores. UNA sola vez: con un renglón de auditoría (de aquí o de una persona) no se toca. Vuelta atrás: apagarla ahí.
do $clientelimpio$
begin
  if legal_entorno() <> 'pruebas' then
    raise exception 'candado: esta base no dice que es el sandbox (legal_entorno() <> pruebas)';
  end if;
  perform 1 from feature_flags where key = 'cliente.limpio' and not enabled for update;
  if not found or exists (select 1 from audit_entries where target_kind = 'feature_flag' and target_id = 'cliente.limpio' and action = 'sistema.flag') then
    return;
  end if;
  update feature_flags set enabled = true, updated_at = now(), updated_by = null where key = 'cliente.limpio';
  insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, before, after, reason)
  values ('system', null, 'sistema.flag', 'feature_flag', 'cliente.limpio', '{"encendido":"no","alcance":"todas las ciudades"}', '{"encendido":"sí","alcance":"todas las ciudades"}',
    'Encendido en el sandbox para que el fundador pruebe la app nueva del cliente (31 dic)');
end $clientelimpio$;

commit;
