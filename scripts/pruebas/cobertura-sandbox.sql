-- Cobertura del sandbox (18 dic, fundador: «necesito full de data para visualizar todo el tiempo»). SOLO LECTURA: no cambia nada.
-- Cuenta, por pantalla y pieza, lo que hay AHORA en la base para que cada pantalla pública se vea llena, y dice qué falta (estado FALTA).
-- Las reglas de cada pieza son las mismas que usa la app (lib/categoria.ts, lib/directorio.ts, lib/hoy.ts, lib/comunidad-inicio.ts,
-- lib/evt-publico.ts · carteleraFilas, lib/evt-cartelera.ts); el radio no se mide (cuenta la ciudad entera).
-- Uso (sandbox):  docker compose … exec -T db psql -U tolatino -d tolatino -v ciudad=hzl < scripts/pruebas/cobertura-sandbox.sql
--      sin -v ciudad: cada ciudad abierta (status on/beta). Lo llenan infra/pruebas/contenido.sql (una vez) e infra/pruebas/vivo.sql (cada día).
\if :{?ciudad}
\else
\set ciudad ''
\endif
\pset footer off
with cc as (select ci.id as c, ci.timezone as tz, (now() at time zone ci.timezone) as t, ((now() at time zone ci.timezone)::date) as hoy,
                   date_trunc('day', now() at time zone ci.timezone) at time zone ci.timezone as hoy0
              from cities ci where (:'ciudad' = '' and ci.status in ('on', 'beta')) or ci.id = :'ciudad'),
     neg as (select b.*, s.plan, s.rating_avg, s.review_count, cc.t, cc.c as ciudad from businesses b join business_stats_cache s on s.business_id = b.id
               join cc on cc.c = b.city_id
              where b.status = 'active' and not exists (select 1 from categories k where k.id = b.category_id and b.city_id = any(k.off_cities))),
     -- Las fechas vivas de la cartelera (carteleraFilas: listables, no terminadas, de 0 a 6 días).
     fe as (select d.*, e.genres, e.format, e.entry, e.min_age, e.kind as ekind, e.rep, e.title, e.tables_cfg, e.tickets_cfg, cc.c as ciudad,
                   greatest(d.local_date, cc.hoy) - cc.hoy as dia
              from event_dates d join events e on e.id = d.event_id join cc on cc.c = d.city_id
             where d.listable and d.starts_at > now() - interval '18 hours' and d.ends_at > now() and e.status <> 'cancelled' and d.local_date <= cc.hoy + 6),
     filas (ciudad, pantalla, pieza, hay, meta) as (
       -- ── Inicio ──
       select cc.c, '1 Inicio', 'El barrio está hablando: preguntas de la semana con respuestas y votos',
              (select count(*) from com_posts p where p.city_id = cc.c and p.kind = 'pregunta' and p.author_kind = 'user' and p.status = 'visible'
                 and p.publish_at <= now() and p.publish_at > now() - interval '7 days' and p.comments_n > 0 and p.score > 0), 3 from cc
       union all select cc.c, '1 Inicio', 'Hoy en el barrio: negocios con novedad de las últimas 24 h',
              (select count(distinct p.business_id) from business_posts p where p.city_id = cc.c and post_en_hoy(p)), 6 from cc
       union all select cc.c, '1 Inicio', 'Abierto ahora (Pro, con foto, abierto en este momento)',
              (select count(*) from neg b where b.ciudad = cc.c and b.plan = 'pro' and negocio_abierto(b.id, b.t)
                 and exists (select 1 from media m where m.owner_kind = 'business' and m.owner_id = b.id and m.status = 'visible')), 4 from cc
       union all select cc.c, '1 Inicio', 'Abierto a toda hora: Pro con foto y horario 24/7 los 7 días',
              (select count(*) from neg b where b.ciudad = cc.c and b.plan = 'pro'
                 and exists (select 1 from media m where m.owner_kind = 'business' and m.owner_id = b.id and m.status = 'visible')
                 and (select count(*) from business_hours h where h.business_id = b.id and h.module = '' and h.open and h.ranges @> '[["00:00", "00:00"]]') = 7), 4 from cc
       union all select cc.c, '1 Inicio', 'Esta semana: eventos de hoy (Esta noche)', (select count(distinct f.event_id) from fe f where f.ciudad = cc.c and f.dia = 0), 1 from cc
       union all select cc.c, '1 Inicio', 'Esta semana: eventos de los próximos 7 días', (select count(distinct f.event_id) from fe f where f.ciudad = cc.c), 6 from cc
       union all select cc.c, '1 Inicio', 'Cerca de ti: negocios con punto y foto',
              (select count(*) from neg b where b.ciudad = cc.c and b.geo is not null
                 and exists (select 1 from media m where m.owner_kind = 'business' and m.owner_id = b.id and m.status = 'visible')), 3 from cc
       -- ── Negocios: cada categoría ──
       union all select cc.c, '2 Negocios ' || k.id, 'negocios (más de 12 = 2 páginas)', (select count(*) from neg b where b.ciudad = cc.c and b.category_id = k.id), 13
         from cc cross join categories k where k.status = 'on'
       union all select cc.c, '2 Negocios ' || k.id, 'Patrocinados vivos', (select count(*) from sponsorships s join neg b on b.id = s.business_id
              where s.city_id = cc.c and s.category_id = k.id and s.status = 'activo' and s.starts_at <= now() and s.ends_at > now()), 2
         from cc cross join categories k where k.status = 'on'
       union all select cc.c, '2 Negocios ' || k.id, 'oferta viva (Pro)', (select count(distinct b.id) from neg b join business_posts p on p.business_id = b.id
              where b.ciudad = cc.c and b.category_id = k.id and b.plan = 'pro' and p.kind = 'oferta' and p.status = 'live' and p.hidden_at is null
                and p.hoy_off_at is null and p.publish_at > now() - interval '24 hours' and post_en_hoy(p)), 1
         from cc cross join categories k where k.status = 'on' and k.id not in ('NEG-FE', 'NEG-INMUEBLE', 'NEG-DEALER', 'NEG-EDU', 'NEG-TRANS')   -- ahí no hay oferta de muestra
       union all select cc.c, '2 Negocios ' || k.id, 'abierto ahora', (select count(*) from neg b where b.ciudad = cc.c and b.category_id = k.id and negocio_abierto(b.id, b.t)), 1
         from cc cross join categories k where k.status = 'on'
       union all select cc.c, '2 Negocios ' || k.id, 'abierto a toda hora (24/7)', (select count(*) from neg b where b.ciudad = cc.c and b.category_id = k.id
              and (select count(*) from business_hours h where h.business_id = b.id and h.module = '' and h.open and h.ranges @> '[["00:00", "00:00"]]') = 7), 1
         from cc cross join categories k where k.status = 'on'
       union all select cc.c, '2 Negocios ' || k.id, 'nivel de precio ($ · $$ · $$$)', (select count(distinct b.price_level) from neg b where b.ciudad = cc.c and b.category_id = k.id and b.price_level is not null), 3
         from cc cross join categories k where k.status = 'on' and k.id not in ('NEG-FE', 'NEG-INMUEBLE', 'NEG-DEALER')   -- ahí el nivel de precio no aplica
       union all select cc.c, '2 Negocios ' || k.id, '10 años o más', (select count(*) from neg b where b.ciudad = cc.c and b.category_id = k.id
              and b.founded_year <= extract(year from b.t)::int - 10), 1
         from cc cross join categories k where k.status = 'on'
       union all select cc.c, '2 Negocios ' || k.id, 'Llega hoy (sameday + hora de corte)', (select count(*) from neg b join trade_settings ts on ts.business_id = b.id
              where b.ciudad = cc.c and b.category_id = k.id and 'sameday' = any(b.filter_values) and ts.same_day_cutoff_h is not null), 2
         from cc cross join categories k where k.id in ('NEG-AUTO', 'NEG-HOGAR')
       union all select cc.c, '2 Negocios ' || k.id, 'Sin cita · espera', (select count(*) from neg b where b.ciudad = cc.c and b.category_id = k.id
              and 'walkin' = any(b.filter_values) and b.category_attrs->'tarjeta'->'eta'->>'es' is not null), 2
         from cc cross join categories k where k.id = 'NEG-BELL'
       union all select cc.c, '2 Negocios ' || k.id, 'Para quién · ' || w, (select count(*) from neg b where b.ciudad = cc.c and b.category_id = k.id
              and jsonb_typeof(b.category_attrs->'who') = 'array' and b.category_attrs->'who' ? w), 1
         from cc cross join categories k cross join unnest(array['h', 'm']) w where k.id = 'NEG-BELL'
       -- ── Ficha de un negocio ──
       union all select cc.c, '3 Ficha', 'negocios con novedad viva, evento por venir, vacante abierta y 3+ reseñas',
              (select count(*) from neg b where b.ciudad = cc.c and (select count(*) from reviews r where r.business_id = b.id and r.status = 'visible') >= 3
                 and exists (select 1 from business_posts p where p.business_id = b.id and post_en_hoy(p))
                 and exists (select 1 from events e join event_dates d on d.event_id = e.id where e.business_id = b.id and e.status = 'live' and d.listable and d.ends_at > now())
                 and exists (select 1 from job_postings j where j.business_id = b.id and j.status = 'live' and j.hidden_at is null)), 3 from cc
       union all select cc.c, '3 Ficha', 'negocios con vacante abierta', (select count(distinct j.business_id) from job_postings j join neg b on b.id = j.business_id
              where b.ciudad = cc.c and j.status = 'live' and j.hidden_at is null), 5 from cc
       union all select cc.c, '3 Ficha', 'negocios con 3+ reseñas', (select count(*) from neg b where b.ciudad = cc.c and (select count(*) from reviews r where r.business_id = b.id and r.status = 'visible') >= 3), 10 from cc
       -- ── Eventos (C-022) ──
       union all select cc.c, '4 Eventos', 'día +' || dd || ' del carrusel', (select count(distinct f.event_id) from fe f where f.ciudad = cc.c and f.dia = dd), case when dd = 0 then 1 else 2 end
         from cc cross join generate_series(0, 6) dd
       union all select cc.c, '4 Eventos', 'icono ' || i.id, (select count(distinct f.event_id) from fe f where f.ciudad = cc.c and (
                (i.g is not null and f.genres && i.g)
             or (i.id = 'karaoke' and (coalesce(f.title->>'es', '') || ' ' || coalesce(f.title->>'en', '')) ~* 'karaok')
             or (i.id = 'comedia' and (coalesce(f.title->>'es', '') || ' ' || coalesce(f.title->>'en', '')) ~* 'comedia|comedy|stand-?up')
             or (i.fmt is not null and f.format = i.fmt))), 1
         from cc cross join (values ('bachata', array['bachata'], null), ('salsa', array['salsa'], null), ('merengue', array['merengue', 'tipico'], null),
                                    ('urbano', array['reggaeton', 'dembow'], null), ('banda', array['banda', 'norteno'], null), ('karaoke', array['karaoke'], null),
                                    ('comedia', array['comedia'], null), ('comida', null, 'comida'), ('comunidad', null, 'comunidad'), ('fe', null, 'fe'),
                                    ('clase', null, 'clase')) as i (id, g, fmt)
       union all select cc.c, '4 Eventos', 'gratis', (select count(distinct f.event_id) from fe f where f.ciudad = cc.c and f.entry <> 'tickets'), 1 from cc
       union all select cc.c, '4 Eventos', 'con boleto', (select count(distinct f.event_id) from fe f where f.ciudad = cc.c and f.entry = 'tickets'), 1 from cc
       union all select cc.c, '4 Eventos', 'boleto hasta $20', (select count(distinct f.event_id) from fe f where f.ciudad = cc.c and f.entry = 'tickets'
              and (select min((x->>'p')::int) from jsonb_array_elements(f.tickets_cfg) x where not coalesce((x->>'off')::boolean, false)) <= 2000), 1 from cc
       union all select cc.c, '4 Eventos', '18+', (select count(distinct f.event_id) from fe f where f.ciudad = cc.c and f.min_age = 18), 1 from cc
       union all select cc.c, '4 Eventos', '21+', (select count(distinct f.event_id) from fe f where f.ciudad = cc.c and f.min_age = 21), 1 from cc
       union all select cc.c, '4 Eventos', 'mesas y VIP', (select count(distinct f.event_id) from fe f where f.ciudad = cc.c and jsonb_array_length(f.tables_cfg) > 0), 1 from cc
       union all select cc.c, '4 Eventos', 'artistas en vivo', (select count(distinct f.event_id) from fe f where f.ciudad = cc.c
              and exists (select 1 from event_lineup l where l.event_id = f.event_id and l.removed_at is null)), 1 from cc
       union all select cc.c, '4 Eventos', 'se repite cada semana', (select count(distinct f.event_id) from fe f where f.ciudad = cc.c and f.ekind = 'series' and f.rep->>'k' = 'w'), 1 from cc
       union all select cc.c, '4 Eventos', '«van» (going_n > 0)', (select count(distinct f.event_id) from fe f where f.ciudad = cc.c and f.going_n > 0), 3 from cc
       union all select cc.c, '4 Eventos', 'Patrocinados vivos', (select count(*) from event_sponsorships s where s.city_id = cc.c and s.status = 'activo'
              and s.starts_at <= now() and s.ends_at > now()), 3 from cc
       -- ── Comunidad ──
       union all select cc.c, '5 Comunidad', 'publicaciones de hoy', (select count(*) from com_posts p where p.city_id = cc.c and p.status = 'visible' and p.deleted_at is null
              and p.publish_at <= now() and p.publish_at >= cc.hoy0), 3 from cc
       union all select cc.c, '5 Comunidad', 'de hoy con votos y comentarios', (select count(*) from com_posts p where p.city_id = cc.c and p.status = 'visible' and p.deleted_at is null
              and p.publish_at <= now() and p.publish_at >= cc.hoy0 and p.score > 0 and p.comments_n > 0), 2 from cc
       union all select cc.c, '5 Comunidad', 'encuesta abierta', (select count(*) from com_posts p where p.city_id = cc.c and p.status = 'visible' and p.kind = 'encuesta'
              and p.publish_at <= now() and p.poll_ends_at > now() and p.poll_closed_at is null), 1 from cc
       union all select cc.c, '5 Comunidad', 'fijada', (select count(*) from com_posts p where p.city_id = cc.c and p.status = 'visible' and p.pinned_until > now()), 1 from cc
       -- ── Auto por subcategoría (A4, 18 dic): negocios, servicios ligados a su plantilla, y citas y solicitudes de ejemplo de las familias de cada una ──
       union all select cc.c, '6 Auto ' || s.id, 'negocios de la subcategoría', (select count(*) from neg b where b.ciudad = cc.c and b.category_id = 'NEG-AUTO' and s.id = any(b.subcategory_ids)), 1
         from cc cross join subcategories s where s.category_id = 'NEG-AUTO' and s.status = 'on'
       union all select cc.c, '6 Auto ' || s.id, 'servicios ligados (un negocio con 5 o más)', coalesce((select max(n) from (select count(*) as n from items i join neg b on b.id = i.business_id
              where b.ciudad = cc.c and i.module = 'svc' and i.removed_at is null and i.status = 'live' and i.subcategory_id = s.id and i.template_id is not null group by i.business_id) q), 0), 5
         from cc cross join subcategories s where s.category_id = 'NEG-AUTO' and s.status = 'on'
       union all select cc.c, '6 Auto ' || s.id, 'citas de ejemplo de su familia (cualquier paso)', (select count(*) from operations o join neg b on b.id = o.business_id
              where b.ciudad = cc.c and o.kind = 'appointment' and o.details->>'rubro' = 'auto' and o.details ? 'a4'
                and exists (select 1 from items i join subcategory_profiles sp on sp.subcategory_id = i.subcategory_id where i.id = (o.details->>'svcId')::bigint
                              and sp.family = (select p2.family from subcategory_profiles p2 where p2.subcategory_id = s.id))), 1
         from cc cross join subcategories s where s.category_id = 'NEG-AUTO' and s.status = 'on'
       union all select cc.c, '6 Auto ' || s.id, 'solicitudes pre-estimado de ejemplo (negocio con esa subcategoría)', (select count(distinct r.id) from service_requests r join request_targets t on t.request_id = r.id
              join neg b on b.id = t.business_id where b.ciudad = cc.c and r.mode = 'pre' and r.rubro = 'auto' and r.form ? 'a4' and s.id = any(b.subcategory_ids)), 0
         from cc cross join subcategories s where s.category_id = 'NEG-AUTO' and s.status = 'on'
       union all select cc.c, '6 Auto', 'vehículos de ejemplo (vecinos de prueba)', (select count(*) from user_vehicles v join users u on u.id = v.user_id where u.is_test and u.phone like '+1570555%' and v.removed_at is null), 1 from cc
       -- ── Auto · Mandato B (19 dic): «Datos de tu especialidad», etiquetas de filtro nuevas, placa y VIN, y respuestas a las preguntas del servicio ──
       union all select cc.c, '6 Auto', 'negocios con «Datos de tu especialidad» (esp)', (select count(*) from neg b where b.ciudad = cc.c and b.category_id = 'NEG-AUTO' and b.category_attrs ? 'esp'), 1 from cc
       union all select cc.c, '6 Auto', 'negocios con la etiqueta de filtro «' || f.tag || '»', (select count(*) from neg b where b.ciudad = cc.c and b.category_id = 'NEG-AUTO' and f.tag = any(b.filter_values)), 1
         from cc cross join (values ('cortesia'), ('tienda'), ('financia'), ('espera'), ('veh-moto'), ('veh-diesel'), ('veh-rv'), ('veh-pesado')) f(tag)
       union all select cc.c, '6 Auto', 'vehículos de ejemplo con placa', (select count(*) from user_vehicles v join users u on u.id = v.user_id where u.is_test and u.phone like '+1570555%' and v.removed_at is null and v.plate is not null), 1 from cc
       union all select cc.c, '6 Auto', 'vehículos de ejemplo con VIN válido', (select count(*) from user_vehicles v join users u on u.id = v.user_id where u.is_test and u.phone like '+1570555%' and v.removed_at is null and v.vin is not null and vin_valido(v.vin)), 1 from cc
       union all select cc.c, '6 Auto', 'citas de ejemplo con respuestas a las preguntas del servicio', (select count(*) from operations o join neg b on b.id = o.business_id where b.ciudad = cc.c and o.kind = 'appointment' and o.details ? 'a4' and o.customer_answers is not null), 1 from cc
     )
select ciudad, pantalla, pieza, hay, meta, case when hay >= meta then 'ok' else 'FALTA' end as estado
  from filas order by ciudad, pantalla, (hay >= meta), pieza;

\echo
\echo 'Para ver solo lo que falta: agrega  | grep FALTA'
