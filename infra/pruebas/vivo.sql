-- Sandbox · contenido vivo (16 dic). SOLO SANDBOX (decisión I; regla 13: nunca corre contra producción).
-- La semilla del sandbox (infra/pruebas/semilla) se aplica cuando su archivo cambia y sus fechas («now() - interval …», «hoy + n») son las del día
-- en que se cargó: semanas después, Comunidad, «Hoy en el barrio» y «Esta semana» salen vacíos o viejos aunque nada esté roto. Este archivo
-- PONE AL DÍA las filas de muestra: mueve sus fechas hacia adelante con UN solo delta por grupo (conserva el orden y los espacios entre ellas).
-- Lo corre infra/pruebas/deploy.sh después de la semilla y un temporizador cada hora (tolatino-vivo-hora, a los :20 de Nueva York). El CI no lo corre.
--
-- Qué es «de muestra» (sin ambigüedad; lo que creó una persona en el sandbox no se toca):
--   · Comunidad (semilla 0032): las publicaciones con el texto EXACTO de la semilla (su propia llave), visibles, de un vecino de prueba
--     (is_test y teléfono +1570555xxxx) o oficiales sin persona del equipo (staff_id nulo); y los comentarios visibles de vecinos de prueba en ellas.
--   · Novedades (semilla 0008 e infra/pruebas/contenido.sql): las de un negocio de ejemplo (is_demo) con su título exacto de la semilla y sin autor (created_by nulo); y los
--     comentarios de vecinos de prueba en ellas.
--   · Eventos (semilla 0035): los de un negocio de ejemplo con su nombre exacto de la semilla, de un día o de varios días, sin cancelar, en su
--     primera versión, sin cambios pendientes, sin fechas movidas a mano y SIN gente (boletos, RSVP, apartados ni lista de espera). Las series
--     no se tocan: la base les va creando fechas sola. Un evento con ventas de prueba (el «Jueves de Bachata» de la 0036) se queda donde está.
-- Cuándo: Comunidad y Novedades, cuando lo más nuevo del grupo tiene más de 12 h (o es de un día anterior y ya pasaron las 6 AM de la ciudad):
-- lo más nuevo queda a 1 h de ahora. Eventos, cuando el primero ya pasó: el primero queda hoy (para que «Esta noche» tenga algo) y sus fechas se
-- regeneran con evt_sincronizar_fechas, la misma función de la app. Otra vuelta enseguida no cambia nada (idempotente).
-- Reseñas (0007) y Noche (0023, 0065: night_posts es solo inserción y sus reservas son operaciones) no se mueven: no salen en el Inicio.
-- 18 dic (fundador: «necesito full de data para visualizar todo el tiempo») · También: las ofertas de muestra de infra/pruebas/contenido.sql (una oferta vive
-- 24 h: la que pasa de 12 h vuelve a 1 h), las series semanales de muestra (su primera fecha avanza de semana en semana para que nunca se acaben sus 52, y
-- sus fechas RSVP de los próximos 7 días reciben vecinos de prueba: «van») y los Patrocinados de NEGOCIOS (hasta 2 por categoría y ciudad, simulados
-- como los de eventos: pago pi_sim_vivo_neg_…). El temporizador corre cada hora (deploy.sh): una oferta de muestra nunca pasa de las 24 h.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '60s';

do $vivo$
declare
  ahora timestamptz := now(); r record; sid bigint; tz text; hoy0 timestamptz; nuevo timestamptz; d interval; dd int; c record; ids bigint[]; n int;
  -- Comunidad (semilla 0032, Hazleton): el texto exacto de cada publicación, su propia llave en la semilla.
  com text[] := array[
      'Pregunta de la semana: ¿quién conoce un buen sastre en Hazleton? Cuéntanos a quién vas y qué te arregló.',
      '¿Alguien conoce un mecánico honesto por aquí? El carro hace un ruido raro cuando freno y no quiero que me cobren de más.',
      'Aviso: mañana viernes cortan el agua en la Wyoming St, de la 7 a la 9, de 9 AM a 12 PM por una reparación. Llenen sus galones esta noche.',
      'El pan de agua sale caliente a las 7. Llegué 7:10 y ya había fila, pero vale la pena. Si llamas antes, te lo guardan.',
      'Encuesta de la semana: ¿qué quieres más en el Festival Dominicano del 12 de octubre?',
      '¿Algún pediatra que hable español y acepte Medicaid? Mi niña tiene fiebre desde anoche.',
      'Se me perdió Coco cerca de la Alter St. Es marroncito, chiquito, con collar rojo. Si lo ven, avísenme por aquí.',
      'Vino a la casa a pelar a mis dos niños y a mí. Llegó a la hora y dejó todo limpio.',
      '¿Qué prefieren para el torneo de dominó de octubre?',
      'Me mudo a Hazleton en noviembre. ¿Dónde dan clases de inglés gratis por la noche?',
      'Se me reventó un tubo a las 2 de la mañana. Llegaron en 40 minutos y me dieron el precio antes de tocar nada.',
      'Así se vio el desfile dominicano del domingo en la Broad St. Gracias a todos los que salieron con su bandera.',
      'El mofongo de chicharrón de los jueves es el mejor de Hazleton. Pídelo con el caldo aparte.',
      '¿Quién quita nieve con contrato por todo el invierno? El año pasado me dejaron plantado dos veces.'
  ];
  -- Novedades (semilla 0008 y infra/pruebas/contenido.sql): «negocio|título».
  nov text[] := array[
      'sabor-dominicano|Mofongo de chicharrón a $10 hoy',
      'sabor-dominicano|¿Qué cocinamos el sábado en la noche?',
      'sabor-dominicano|El lunes 12 de octubre cerramos a las 6 PM',
      'sabor-dominicano|Llegó el flan de leche de doña Rosa',
      'sabor-dominicano|Estrenamos terraza',
      'barberia-el-primo|Hay sillas libres hasta las 3 PM',
      'barberia-el-primo|Llegó Yuniel, barbero de fades',
      'barberia-el-primo|Este sábado abrimos desde las 8 AM',
      'panaderia-la-espiga|Pan de agua caliente a las 7',
      'panaderia-la-espiga|Bizcocho de tres leches por encargo',
      'auto-taller-la-familia|Revisión de frenos sin costo esta semana',
      'auto-taller-la-familia|Tenemos turno para cambio de aceite hoy',
      'auto-taller-la-familia|El viernes cerramos a las 4 PM',
      'cantina-don-beto|Este viernes toca banda en vivo',
      'cantina-don-beto|Los jueves abrimos hasta las 2 AM',
      'boutique-yaritza|Llegaron los vestidos de la temporada',
      'boutique-yaritza|Quedan pocas carteras de la nueva colección',
      'bodega-don-pepe|Llegó el plátano maduro y la yuca fresca',
      'bodega-don-pepe|Ya tenemos el queso frito para freír',
      'bodega-don-pepe|El domingo abrimos de 8 AM a 2 PM',
      'ingles-para-todos|Abrimos inscripciones para el grupo de las noches',
      'ingles-para-todos|Quedan 4 lugares en la clase de esta noche',
      'parroquia-santa-maria|Misa en español el domingo a las 12 del día',
      'parroquia-santa-maria|Colecta de abrigos para el invierno'
  ];
  -- Series semanales de muestra (infra/pruebas/contenido.sql, bloque F): su nombre en español (la llave en la ciudad).
  ser text[] := array[
      'Domingo de salsa y son', 'Liga de dominó del barrio', 'Lunes de karaoke latino', 'Clase de bachata para principiantes', 'Martes de tacos y norteño',
      'Noche de comedia en español', 'Miércoles de reguetón viejo', 'Círculo de oración y alabanza', 'Jueves de merengue típico',
      'Inglés para el trabajo · clase abierta', 'Viernes de banda en vivo', 'Viernes de dembow', 'Sábado de salsa y bachata', 'Mercadito latino del sábado'
  ];
  -- Ofertas de muestra (contenido.sql, bloque D): su título exacto.
  ofe text[] := array[
      'Almuerzo del día con jugo a $9.99', 'Pernil para hornear a $2.49 la libra', 'Colchón full con base a $299 hoy', 'Corte y barba a $20 hoy',
      'Cambio de aceite y filtro a $39.99 hoy', 'Limpieza de calentador de agua a $79 hoy', 'Limpieza dental a $59 sin seguro', 'Arco de globos a $120 si reservas hoy',
      '2x1 en cócteles hasta las 10 PM', 'Primer mes a $29 si te inscribes hoy', 'Consulta inicial con contador a $25', 'Primera semana de guardería a $160'
  ];
  hoy date; sr record; fx record; g int;
  -- Eventos (semilla 0035): «negocio|nombre en español».
  evt text[] := array[
      'la-terraza-night|Jueves de Bachata en Vivo',
      'la-terraza-night|Karaoke latino · entrada libre',
      'la-terraza-night|Merengue Classics · Los 80 y 90',
      'la-terraza-night|DJ Adonis · Dembow hasta abajo',
      'sabor-dominicano|Noche de merengue en vivo',
      'sabor-dominicano|Sancocho del domingo en familia',
      'sabor-dominicano|Festival del Sancocho',
      'parroquia-santa-maria|Vigilia de oración y alabanza',
      'parroquia-santa-maria|Retiro de jóvenes · Un día con propósito',
      'ingles-para-todos|Taller gratis: inglés para tu entrevista de trabajo',
      'el-palacio-show|Comedia dominicana · Noche de risa',
      'welly-cruz-eventos|Noche Retro 2000 · reguetón viejo',
      'cantina-don-beto|Banda La Dinastía en vivo'
  ];
begin
  -- Candado (Seguridad · S-04): la marca que mira packages/db/migrar.sh --semilla-pruebas, aquí sin excepción: solo una base que DICE que es el
  -- sandbox (legal_entorno() = «pruebas», semilla 0000). Producción no tiene esa fila (legal_entorno() da «produccion»): no se toca nada.
  if to_regprocedure('public.legal_entorno()') is null or legal_entorno() <> 'pruebas' then
    raise exception 'candado: esta base no dice que es el sandbox (legal_entorno() <> pruebas); el contenido vivo no corre aqui';
  end if;

  -- 1) Comunidad (El barrio está hablando, Comunidad). Un delta para publicaciones y comentarios juntos.
  select ci.timezone into tz from cities ci where ci.id = 'hzl';
  hoy0 := date_trunc('day', ahora at time zone tz) at time zone tz;
  ids := array(
    select p.id from com_posts p
     where p.city_id = 'hzl' and p.body = any(com) and p.status = 'visible' and p.deleted_at is null
       and ((p.author_kind = 'official' and p.staff_id is null)
            or (p.author_kind = 'user' and exists (select 1 from users u where u.id = p.author_user_id and u.is_test and u.phone like '+1570555%'))));
  select max(t) into nuevo from (
    select p.publish_at as t from com_posts p where p.id = any(ids) and p.publish_at <= ahora
    union all
    select k.created_at from com_comments k join users u on u.id = k.author_user_id
     where k.post_id = any(ids) and k.status = 'visible' and u.is_test and u.phone like '+1570555%' and k.created_at <= ahora) x;
  if nuevo < ahora - interval '12 hours' or (nuevo < hoy0 and ahora >= hoy0 + interval '6 hours') then
    d := (ahora - interval '1 hour') - nuevo;
    update com_comments k set created_at = k.created_at + d, edited_at = k.edited_at + d
      from users u where u.id = k.author_user_id and k.post_id = any(ids) and k.status = 'visible' and u.is_test and u.phone like '+1570555%';
    update com_posts p set publish_at = p.publish_at + d, created_at = p.created_at + d, last_activity_at = p.last_activity_at + d,
           edited_at = p.edited_at + d, solved_at = p.solved_at + d, pinned_until = p.pinned_until + d,
           featured_at = p.featured_at + d, featured_until = p.featured_until + d, poll_ends_at = p.poll_ends_at + d,
           -- Una encuesta que vuelve a quedar abierta deja de estar «cerrada» (el barrido la cierra y avisa otra vez cuando le toque).
           poll_closed_at = case when p.poll_ends_at + d > ahora then null else p.poll_closed_at end
     where p.id = any(ids);
    get diagnostics n = row_count;
    raise notice 'vivo · comunidad hzl: % publicaciones movidas %', n, d;
  end if;

  -- 2) Novedades (Hoy en el barrio). Un delta por ciudad.
  for c in select p.city_id, array_agg(p.id) as ids from business_posts p join businesses b on b.id = p.business_id
            where (p.business_id || '|' || p.title) = any(nov) and b.is_demo and p.created_by is null and p.status = 'live' and p.hidden_at is null
            group by p.city_id loop
    select ci.timezone into tz from cities ci where ci.id = c.city_id;
    hoy0 := date_trunc('day', ahora at time zone tz) at time zone tz;
    select max(p.publish_at) into nuevo from business_posts p where p.id = any(c.ids) and p.publish_at <= ahora;
    continue when nuevo is null or not (nuevo < ahora - interval '12 hours' or (nuevo < hoy0 and ahora >= hoy0 + interval '6 hours'));
    d := (ahora - interval '1 hour') - nuevo;
    update post_comments k set created_at = k.created_at + d, reply_at = k.reply_at + d
      from users u where u.id = k.user_id and k.post_id = any(c.ids) and u.is_test and u.phone like '+1570555%';
    update business_posts p set publish_at = p.publish_at + d, created_at = p.created_at + d, ends_at = p.ends_at + d where p.id = any(c.ids);
    get diagnostics n = row_count;
    raise notice 'vivo · novedades %: % movidas %', c.city_id, n, d;
  end loop;

  -- 3) Eventos (Esta semana). Un delta en DÍAS por ciudad: la hora de cada evento no cambia.
  for c in select e.city_id, min(e.start_date) as primero, array_agg(e.id order by e.id) as evs
             from events e join businesses b on b.id = e.business_id
            where (e.business_id || '|' || (e.title->>'es')) = any(evt) and b.is_demo and e.kind in ('single', 'span')
              and e.status not in ('cancelled', 'rejected', 'done') and e.version = 1 and e.pending is null
              and not exists (select 1 from event_dates z where z.event_id = e.id and (z.moved_at is not null or evt_fecha_con_gente(z.id)))
            group by e.city_id loop
    select ci.timezone into tz from cities ci where ci.id = c.city_id;
    continue when c.primero >= (ahora at time zone tz)::date;
    -- 16 dic · El primero queda HOY (por la noche, a su hora): «Esta noche» de Eventos y del Inicio nunca sale vacía en el sandbox.
    dd := (ahora at time zone tz)::date - c.primero;
    update events e set start_date = e.start_date + dd where e.id = any(c.evs);
    perform evt_sincronizar_fechas(x) from unnest(c.evs) x;
    raise notice 'vivo · eventos %: % movidos % dias', c.city_id, cardinality(c.evs), dd;
  end loop;

  -- 18 dic (fundador: «¿y dónde quedaron los eventos patrocinados?») · Patrocinados de Eventos de muestra: los de la semilla (k20) vencen a la
  -- semana o al mes y la cartelera se quedaba sin su fila. En cada ciudad con menos de 3 vivos se compran (simulado, como la semilla: pago
  -- pi_sim_vivo_pat_…) semanas para eventos de negocios de ejemplo (is_demo) con una fecha listable por venir y sin patrocinio vivo. Lo que compró
  -- una persona en el sandbox no se toca; el barrido de siempre los termina al vencer.
  for c in select ci.id as city_id from cities ci loop
    n := (select count(*) from event_sponsorships s where s.city_id = c.city_id and s.status = 'activo' and s.starts_at <= ahora and s.ends_at > ahora);
    continue when n >= 3;
    for r in select e.id, e.business_id, e.city_id, (select m.user_id from business_members m where m.business_id = e.business_id and m.kind = 'owner' and m.status = 'active' limit 1) as payer
               from events e join businesses b on b.id = e.business_id
              where e.city_id = c.city_id and e.status = 'live' and b.is_demo
                and exists (select 1 from event_dates x where x.event_id = e.id and x.listable and x.ends_at > ahora + interval '1 day')
                and not exists (select 1 from event_sponsorships s where s.event_id = e.id and s.status in ('reservado', 'activo'))
              order by (select min(x.starts_at) from event_dates x where x.event_id = e.id and x.listable and x.ends_at > ahora), e.id
              limit 3 - n loop
      continue when r.payer is null;
      begin
        insert into event_sponsorships (event_id, business_id, city_id, starts_at, ends_at, duration, status, price_cents, payer_user_id, card_pm, created_at)
        values (r.id, r.business_id, r.city_id, ahora, ahora + interval '7 days', 'week', 'activo', cfg_int('patrocinio_evt_semana_cents'), r.payer, 'pm_sim_vivo', ahora)
        returning id into sid;
        insert into sponsorship_payments (kind, ref_id, business_id, city_id, payer_user_id, amount_cents, pi, idem_key, card_brand, card_last4, reason, created_at)
        values ('evento', sid, r.business_id, r.city_id, r.payer, cfg_int('patrocinio_evt_semana_cents'), 'pi_sim_vivo_pat_' || sid, 'pat-evento-' || r.id || '-vivo-' || to_char(ahora, 'YYYYMMDD'), 'visa', '4242', 'compra', ahora);
        raise notice 'vivo · patrocinio de evento %: %', r.city_id, r.id;
      exception when others then raise notice 'vivo · patrocinio de evento omitido (%): %', r.id, sqlerrm; end;
    end loop;
  end loop;

  -- 18 dic · 4) Ofertas de muestra (contenido.sql, bloque D; «con oferta» y la píldora de oferta en cada categoría): una oferta vive 24 h. La que pasó de
  --    12 h vuelve a 1 h; con el temporizador de cada hora nunca se apaga. Llave: su título exacto (lista ofe), en un negocio de ejemplo y sin autor.
  update business_posts p set publish_at = ahora - interval '1 hour', created_at = ahora - interval '1 hour'
    from businesses b
   where b.id = p.business_id and b.is_demo and p.kind = 'oferta' and p.created_by is null and p.title = any(ofe)
     and p.status = 'live' and p.hidden_at is null and p.hoy_off_at is null and p.publish_at < ahora - interval '12 hours';
  get diagnostics n = row_count;
  if n > 0 then raise notice 'vivo · ofertas de muestra: % al día', n; end if;

  -- 18 dic · 5) Series semanales de muestra (contenido.sql, bloque F). Su regla cuenta 52 fechas desde la primera: la primera avanza de semana en semana
  --    (mismo día de la semana y hora; la base regenera las fechas con evt_sincronizar_fechas). Las fechas con gente no se tocan (la base las respeta).
  for sr in select e.id, e.start_date, ci.timezone from events e join businesses b on b.id = e.business_id join cities ci on ci.id = e.city_id
            where e.title->>'es' = any(ser) and b.is_demo and e.kind = 'series' and e.rep->>'k' = 'w' and e.status = 'live' and e.version = 1 and e.pending is null loop
    hoy := (ahora at time zone sr.timezone)::date;
    continue when sr.start_date >= hoy - 7;
    dd := ((hoy - 7 - sr.start_date) / 7 + 1) * 7;
    update events set start_date = start_date + dd where id = sr.id;
    perform evt_sincronizar_fechas(sr.id);
    raise notice 'vivo · serie de muestra %: primera fecha + % dias', sr.id, dd;
  end loop;
  --    «van» (going_n): cada fecha RSVP de una serie de muestra en los próximos 7 días sin ningún RSVP recibe de 4 a 12 vecinos de prueba (de a 1 a 3
  --    personas), por la tabla rsvps y sus disparadores (cupo, derivados rsvp_n / going_n), como el generador r2-eventos-gratis.
  for fx in select d.id, d.event_id, d.city_id, d.doors_at, e.party_max, e.rsvp_capacity from event_dates d join events e on e.id = d.event_id join businesses b on b.id = e.business_id
            where e.title->>'es' = any(ser) and b.is_demo and e.kind = 'series' and e.entry = 'rsvp' and e.status = 'live' and e.min_age = 0
              and d.status = 'scheduled' and d.listable and d.doors_at > ahora and d.starts_at < ahora + interval '7 days'
              and not exists (select 1 from rsvps v where v.event_date_id = d.id) loop
    g := 4 + abs(hashtext('van' || fx.id::text)) % 9;
    begin
      insert into rsvps (event_date_id, event_id, city_id, user_id, party, hold_until, door_code)
      select fx.id, fx.event_id, fx.city_id, u.id, least(1 + abs(hashtext(fx.id::text || u.id::text)) % 3, greatest(fx.party_max, 1)),
             fx.doors_at + make_interval(mins => cfg_int('rsvp_guarda_min')), translate(upper(substr(md5('vivo-van' || fx.id::text || u.id::text), 1, 6)), '01', 'GH')
        from users u
       where u.is_test and u.phone like '+1570555%' and u.status = 'active'
         and not exists (select 1 from business_members m join events e on e.business_id = m.business_id where e.id = fx.event_id and m.user_id = u.id)
       order by md5(fx.id::text || u.id::text) limit g;
      get diagnostics n = row_count;
      raise notice 'vivo · van: fecha % con % RSVP', fx.id, n;
    exception when others then raise notice 'vivo · van omitido (fecha %): %', fx.id, sqlerrm; end;
  end loop;

  -- 18 dic · 6) Patrocinados de NEGOCIOS (0173; la vitrina de /c/<categoría>): en cada categoría y ciudad con menos de 2 vivos se compran (simulado, como
  --    los de eventos: pago pi_sim_vivo_neg_…) semanas para negocios de ejemplo activos, con foto y dueño, sin patrocinio en esa categoría. Lo que compró una
  --    persona no se toca; el trigger revisa los puestos y que no se cruce; el barrido de siempre los termina al vencer.
  for c in select ci.id as city_id, cg.id as cat from cities ci cross join categories cg
            where cg.status = 'on' and not (ci.id = any(cg.off_cities)) and exists (select 1 from businesses z where z.city_id = ci.id and z.is_demo) loop
    n := (select count(*) from sponsorships s where s.city_id = c.city_id and s.category_id = c.cat and s.status = 'activo' and s.starts_at <= ahora and s.ends_at > ahora);
    continue when n >= 2;
    for r in select z.id as business_id, (select m.user_id from business_members m where m.business_id = z.id and m.kind = 'owner' and m.status = 'active' order by m.user_id limit 1) as payer
               from businesses z join business_stats_cache st on st.business_id = z.id join cities ci on ci.id = z.city_id
              where z.city_id = c.city_id and z.category_id = c.cat and z.status = 'active' and z.is_demo
                and (z.geo is null or st_dwithin(z.geo, ci.center, ci.default_radius * 1609.34))
                and exists (select 1 from media m where m.owner_kind = 'business' and m.owner_id = z.id and m.status = 'visible')
                and exists (select 1 from business_members m where m.business_id = z.id and m.kind = 'owner' and m.status = 'active')
                and not exists (select 1 from sponsorships s where s.business_id = z.id and s.category_id = c.cat and s.status in ('reservado', 'activo'))
              order by (st.plan = 'pro') desc, md5(z.id || to_char(ahora, 'IYYYIW')) limit 2 - n loop
      begin
        insert into sponsorships (business_id, category_id, city_id, starts_at, ends_at, duration, status, price_cents, payer_user_id, card_pm, created_at)
        values (r.business_id, c.cat, c.city_id, ahora, ahora + interval '7 days', 'week', 'activo', cfg_int('patrocinio_semana_cents'), r.payer, 'pm_sim_vivo', ahora)
        returning id into sid;
        insert into sponsorship_payments (kind, ref_id, business_id, city_id, payer_user_id, amount_cents, pi, idem_key, card_brand, card_last4, reason, created_at)
        values ('negocio', sid, r.business_id, c.city_id, r.payer, cfg_int('patrocinio_semana_cents'), 'pi_sim_vivo_neg_' || sid,
                'pat-negocio-' || r.business_id || '-' || c.cat || '-vivo-' || to_char(ahora, 'YYYYMMDD'), 'visa', '4242', 'compra', ahora);
        raise notice 'vivo · patrocinio de negocio %/%: %', c.city_id, c.cat, r.business_id;
      exception when others then raise notice 'vivo · patrocinio de negocio omitido (%): %', r.business_id, sqlerrm; end;
    end loop;
  end loop;
  -- 18 dic · 7) Citas y pre-estimados de Auto de ejemplo (contenido.sql, A4; sin pagos). Cada cita guarda su día y su hora (details.a4d, a4m): se vuelve a
  --    poner en el día de hoy a la misma hora, para que «recibido», «en trabajo» y «listo» sigan siendo de hoy y la pendiente y la confirmada, de los próximos días.
  --    El pre-estimado sin responder recupera su plazo y el respondido, su vigencia. Solo lo que ya no cuadra se toca: otra vuelta no cambia nada.
  update operations o set scheduled_at = (((now() at time zone ci.timezone)::date + (o.details->>'a4d')::int) + make_interval(mins => (o.details->>'a4m')::int)) at time zone ci.timezone,
                          respond_by = case when o.status = 'pending' then ahora + interval '20 hours' else o.respond_by end, updated_at = now()
    from cities ci
   where ci.id = o.city_id and o.kind = 'appointment' and o.is_test and o.details ? 'a4' and o.details ? 'a4d'
     and (o.scheduled_at is distinct from (((now() at time zone ci.timezone)::date + (o.details->>'a4d')::int) + make_interval(mins => (o.details->>'a4m')::int)) at time zone ci.timezone);
  -- La cita «pendiente» de ejemplo nunca se queda vencida: vuelve a pendiente y su plazo se renueva cada hora (solo si le quedan menos de 19 h, así otra
  -- vuelta en la misma hora no cambia nada).
  update operations o set status = 'pending', status_detail = null, respond_by = ahora + interval '20 hours', updated_at = now()
   where o.kind = 'appointment' and o.is_test and o.details->>'a4' like 'a4-%-pendiente'
     and (o.status = 'expired' or (o.status = 'pending' and (o.respond_by is null or o.respond_by < ahora + interval '19 hours')));
  update service_requests sreq set respond_by = ahora + interval '20 hours', updated_at = now() where sreq.form ? 'a4' and sreq.status = 'sent' and sreq.respond_by < ahora + interval '8 hours';
  update service_requests sreq set valid_until = ahora + interval '5 days', updated_at = now() where sreq.form ? 'a4' and sreq.status = 'answered' and (sreq.valid_until is null or sreq.valid_until < ahora + interval '2 days');
end $vivo$;

commit;
