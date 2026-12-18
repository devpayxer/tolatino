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

    -- D) Ofertas de muestra (Novedad de oferta, solo Pro): una por categoría, de un negocio Pro con un artículo propio; el «antes» es su precio y el «ahora», 20 % menos.
    --    Llave: el cuerpo exacto de abajo en un negocio de ejemplo y sin autor; vivo.sql las pone al día (una oferta vive 24 h). Iglesias no: no venden.
    for k in select cg.id from categories cg where cg.status = 'on' and not (c.id = any(cg.off_cities)) and cg.id <> 'NEG-FE' loop
      continue when exists (select 1 from business_posts p join businesses z on z.id = p.business_id where z.city_id = c.id and z.category_id = k.id and z.is_demo
                              and p.kind = 'oferta' and p.created_by is null and p.status = 'live' and p.body = 'Precio especial de hoy, hasta agotar.');
      select z.id as bid, i.id as iid, i.price_cents, coalesce(i.name->>'es', '') as nombre into it
        from businesses z join business_stats_cache s on s.business_id = z.id join items i on i.business_id = z.id
       where z.city_id = c.id and z.category_id = k.id and z.status = 'active' and z.is_demo and s.plan = 'pro' and i.removed_at is null and i.price_cents between 500 and 15000 and i.module <> 'renta'
         and not (i.module = 'shop' and i.age_min > 0) and i.restricted is null and i.alcohol_class is null and i.hidden_reason is null and char_length(coalesce(i.name->>'es', '')) between 3 and 40
       order by exists (select 1 from media m where m.owner_kind = 'business' and m.owner_id = z.id and m.status = 'visible') desc, md5(z.id), i.sort, i.id limit 1;
      continue when not found;
      update businesses set modules_on = array(select distinct m from unnest(modules_on || array['nov']) m) where id = it.bid and not ('nov' = any(modules_on));
      insert into business_posts (business_id, city_id, kind, title, body, link_kind, item_id, price_was_cents, price_now_cents, publish_at, created_at)
      values (it.bid, c.id, 'oferta', left(it.nombre, 48) || ' a $' || to_char(round(it.price_cents * 0.8 / 100.0), 'FM990') || ' hoy',
              'Precio especial de hoy, hasta agotar.', 'item', it.iid, it.price_cents, (round(it.price_cents * 0.8 / 100.0) * 100)::int, now() - interval '2 hours', now() - interval '2 hours');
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

commit;
