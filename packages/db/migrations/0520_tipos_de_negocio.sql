-- 0520 · 21 dic · El tipo de negocio, dato de la subcategoría (catálogo abierto, CA-1b; plan del 21 dic, punto 1c y revisión 4, 5, 9, 12 y 13).
-- Hoy el tipo de 9 categorías (Profesionales, Noche, Bienes Raíces, Iglesias, Educación, Transporte, Venta de Autos, Deporte y Niños) se deduce del
-- NOMBRE de la subcategoría en mapas del código (Profesionales, por su id). Aquí pasa a la base, con el mismo valor que dan hoy los mapas:
--   · catalog_business_types: los tipos de cada categoría (clave, orden, nombre ES/EN, encendido o apagado; nada se borra). Las claves son las mismas
--     de los checks de kind_override (noche, inm, fe, trans, dealer, insc): el admin renombra, ordena y apaga, no inventa claves. is_default = el tipo
--     que toma un negocio cuando ninguna de sus subcategorías tiene uno propio (el «?? "bar"» de cada mapa): uno por categoría y siempre encendido.
--   · subcategories.business_type y business_type_rank: el tipo y el rango de desempate. Gana el menor rango y, a igual rango, la primera subcategoría
--     en el orden del negocio. Los mapas que toman «la primera del negocio» dan 0; los que toman «la primera del mapa» (Educación, Deporte, Niños),
--     la posición de la clave en el mapa; sin clave (cae al tipo por defecto), 1000.
--   · El disparador subcategories_tipo valida el tipo contra los encendidos de su categoría (nulo solo si la categoría no tiene tipos), también al
--     cambiar category_id. Sin tipo, una subcategoría nueva (o movida de categoría sin elegir tipo) toma el por defecto de su categoría con rango 1000:
--     es lo que pasa hoy con un nombre fuera del mapa (así «Agregar subcategoría» y «Mover» del Super Admin siguen como hoy hasta CA-4).
--   · tipo_negocio(cat, subs): el tipo de un negocio sin tipo forzado (solo subcategorías vivas de esa categoría, como los lectores de hoy).
--   · El relleno sale de scripts/catalogo/tipos.mjs (los mapas tal cual): empareja por categoría y nombre en la base donde corre, para todas las filas
--     (on, off y merged), sin tocar updated_at (subcategories no tiene disparador de updated_at; el relleno no lo escribe). La referencia del tipo de
--     hoy queda congelada en pruebas/catalogo/tipos-referencia.json y la prueba cat-tipos-igual la compara.
--   · subcategorias_vivas (0020, «select s.*») se rehace para que traiga las dos columnas nuevas al final (mismos privilegios: create or replace).
--
-- compatible: solo agrega (una tabla, dos columnas en subcategories con valor de fábrica, una función y un disparador); nada de la app lee ni escribe
-- las columnas nuevas todavía (los lectores pasan a la base en CA-3). Insertar o mover una subcategoría sin decir el tipo sigue funcionando (toma el
-- por defecto). La vista agrega columnas al final: quien la lee por nombre no cambia.
-- Vuelta atrás: la app anterior no lee nada de esto; para quitarlo: drop trigger subcategories_tipo on subcategories; drop function
--   subcategories_tipo_ok(), tipo_negocio(text, text[]); recrear subcategorias_vivas como en la 0020 (drop view + create, porque quita columnas);
--   alter table subcategories drop column business_type, drop column business_type_rank; drop table catalog_business_types.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '2min';

-- ── Los tipos de cada categoría ─────────────────────────────────────────────────────────────────────────────────────────────────────
create table if not exists catalog_business_types (
  category_id text not null references categories (id),
  key         text not null check (key ~ '^[a-z0-9_]{2,40}$'),
  sort        smallint not null,
  name        jsonb not null check (jsonb_typeof(name) = 'object' and char_length(name->>'es') between 2 and 60 and char_length(name->>'en') between 2 and 60),
  status      text not null default 'on' check (status in ('on', 'off')),
  is_default  boolean not null default false,
  updated_at  timestamptz not null default now(),
  primary key (category_id, key),
  constraint catalog_business_types_defecto_on check (not is_default or status = 'on')
);
create unique index if not exists catalog_business_types_un_defecto on catalog_business_types (category_id) where is_default;

insert into catalog_business_types (category_id, key, sort, name, is_default)
select c, k, s, jsonb_build_object('es', es, 'en', en), d from (values
  ('NEG-PRO', 'inm', 1, 'Inmigración', 'Immigration', false), ('NEG-PRO', 'doc', 2, 'Documentos y notaría', 'Documents and notary', false),
  ('NEG-PRO', 'tax', 3, 'Impuestos', 'Taxes', false), ('NEG-PRO', 'injury', 4, 'Accidentes y lesiones', 'Accidents and injuries', false),
  ('NEG-PRO', 'penal', 5, 'Defensa penal', 'Criminal defense', false), ('NEG-PRO', 'fam', 6, 'Derecho familiar', 'Family law', false),
  ('NEG-PRO', 'law', 7, 'Abogado', 'Lawyer', true), ('NEG-PRO', 'fin', 8, 'Finanzas y crédito', 'Finance and credit', false),
  ('NEG-PRO', 'seg', 9, 'Seguros', 'Insurance', false), ('NEG-PRO', 'repair', 10, 'Reparaciones', 'Repairs', false),
  ('NEG-PRO', 'print', 11, 'Imprenta y diseño', 'Print and design', false), ('NEG-PRO', 'money', 12, 'Envíos de dinero', 'Money transfers', false),
  ('NEG-PRO', 'biz', 13, 'Servicios para negocios', 'Business services', false), ('NEG-PRO', 'digital', 14, 'Servicios digitales', 'Digital services', false),
  ('NEG-PRO', 'ofic', 15, 'Oficiante', 'Officiant', false), ('NEG-PRO', 'build', 16, 'Arquitectura e ingeniería', 'Architecture and engineering', false),
  ('NEG-PRO', 'svc', 17, 'Otros servicios', 'Other services', false),
  ('NEG-NOCHE', 'club', 1, 'Discoteca', 'Nightclub', false), ('NEG-NOCHE', 'salsa', 2, 'Salsa y bachata', 'Salsa and bachata', false),
  ('NEG-NOCHE', 'urbano', 3, 'Urbano', 'Urban', false), ('NEG-NOCHE', 'banda', 4, 'Banda y cantina', 'Banda and cantina', false),
  ('NEG-NOCHE', 'bar', 5, 'Bar', 'Bar', true), ('NEG-NOCHE', 'sport', 6, 'Bar deportivo', 'Sports bar', false),
  ('NEG-NOCHE', 'karaoke', 7, 'Karaoke', 'Karaoke', false), ('NEG-NOCHE', 'billar', 8, 'Billar', 'Billiards', false),
  ('NEG-NOCHE', 'cerve', 9, 'Cervecería', 'Brewery', false), ('NEG-NOCHE', 'lounge', 10, 'Lounge', 'Lounge', false),
  ('NEG-NOCHE', 'show', 11, 'Espectáculos', 'Shows', false), ('NEG-NOCHE', 'dj', 12, 'DJ (por fecha)', 'DJ (by date)', false),
  ('NEG-NOCHE', 'promo', 13, 'Promotor (por fecha)', 'Promoter (by date)', false), ('NEG-NOCHE', 'salon', 14, 'Salón (por fecha)', 'Venue (by date)', false),
  ('NEG-INMUEBLE', 'rent', 1, 'Renta', 'Rentals', true), ('NEG-INMUEBLE', 'cuarto', 2, 'Cuartos', 'Rooms', false),
  ('NEG-INMUEBLE', 'venta', 3, 'Venta', 'Sales', false), ('NEG-INMUEBLE', 'hipo', 4, 'Hipotecas', 'Mortgages', false),
  ('NEG-INMUEBLE', 'serv', 5, 'Servicios inmobiliarios', 'Real estate services', false), ('NEG-INMUEBLE', 'derechos', 6, 'Derechos del inquilino', 'Tenant rights', false),
  ('NEG-INMUEBLE', 'comercial', 7, 'Comercial', 'Commercial', false), ('NEG-INMUEBLE', 'alm', 8, 'Almacenamiento y estacionamiento', 'Storage and parking', false),
  ('NEG-FE', 'misa', 1, 'Misa', 'Mass', false), ('NEG-FE', 'culto', 2, 'Culto', 'Worship', true),
  ('NEG-FE', 'grupo', 3, 'Ministerios y grupos', 'Ministries and groups', false), ('NEG-FE', 'sacr', 4, 'Sacramentos', 'Sacraments', false),
  ('NEG-FE', 'consejo', 5, 'Consejería', 'Counseling', false), ('NEG-FE', 'fun', 6, 'Funeraria', 'Funeral services', false),
  ('NEG-FE', 'oracion', 7, 'Oración y capellanía', 'Prayer and chaplaincy', false), ('NEG-FE', 'ayuda', 8, 'Ayuda comunitaria', 'Community help', false),
  ('NEG-FE', 'tienda', 9, 'Tienda religiosa', 'Religious store', false),
  ('NEG-EDU', 'curso', 1, 'Cursos', 'Courses', true), ('NEG-EDU', 'tutor', 2, 'Tutoría', 'Tutoring', false),
  ('NEG-EDU', 'coach', 3, 'Coaching', 'Coaching', false), ('NEG-EDU', 'arte', 4, 'Arte y música', 'Arts and music', false),
  ('NEG-TRANS', 'van', 1, 'Camioneta entre ciudades', 'Intercity van', false), ('NEG-TRANS', 'air', 2, 'Aeropuerto y chofer', 'Airport and private driver', false),
  ('NEG-TRANS', 'caja', 3, 'Envío de cajas', 'Box shipping', false), ('NEG-TRANS', 'mud', 4, 'Mudanzas y carga', 'Moving and freight', false),
  ('NEG-TRANS', 'med', 5, 'Traslados médicos', 'Medical transport', false), ('NEG-TRANS', 'emp', 6, 'Transporte de trabajadores', 'Worker transport', false),
  ('NEG-TRANS', 'taxi', 7, 'Viajes locales', 'Local rides', true), ('NEG-TRANS', 'courier', 8, 'Mensajería', 'Courier', false),
  ('NEG-TRANS', 'cdl', 9, 'Carga pesada', 'Heavy hauling', false), ('NEG-TRANS', 'grua', 10, 'Grúa', 'Towing', false),
  ('NEG-TRANS', 'renta', 11, 'Renta de vehículos', 'Vehicle rental', false), ('NEG-TRANS', 'escolar', 12, 'Transporte escolar', 'School transport', false),
  ('NEG-DEALER', 'lot', 1, 'Lote de usados', 'Used car lot', true), ('NEG-DEALER', 'new', 2, 'Agencia', 'Dealership', false),
  ('NEG-DEALER', 'bhph', 3, 'Compre aquí pague aquí', 'Buy here pay here', false), ('NEG-DEALER', 'work', 4, 'Vehículos de trabajo', 'Work vehicles', false),
  ('NEG-DEALER', 'moto', 5, 'Motos', 'Motorcycles', false), ('NEG-DEALER', 'rv', 6, 'Recreativos', 'Recreational', false),
  ('NEG-DEALER', 'lux', 7, 'Lujo y clásicos', 'Luxury and classics', false), ('NEG-DEALER', 'salv', 8, 'Título salvage', 'Salvage title', false),
  ('NEG-DEALER', 'mayor', 9, 'Subasta y mayoreo', 'Auction and wholesale', false), ('NEG-DEALER', 'broker', 10, 'Broker y consignación', 'Broker and consignment', false),
  ('NEG-DEALER', 'cash', 11, 'Compra en efectivo', 'Cash buyers', false), ('NEG-DEALER', 'placas', 12, 'Placas y título', 'Tags and title', false),
  ('NEG-DEALER', 'fin', 13, 'Financiamiento', 'Financing', false), ('NEG-DEALER', 'taller', 14, 'Taller', 'Service shop', false),
  ('NEG-DEALER', 'envio', 15, 'Exportación y envío', 'Export and shipping', false),
  ('NEG-DEPORTE', 'gym', 1, 'Gimnasio', 'Gym', true), ('NEG-DEPORTE', 'trainer', 2, 'Entrenador', 'Trainer', false),
  ('NEG-DEPORTE', 'box', 3, 'Deportes de combate', 'Combat sports', false), ('NEG-DEPORTE', 'clase', 4, 'Clases', 'Classes', false),
  ('NEG-DEPORTE', 'alberca', 5, 'Alberca', 'Pool', false), ('NEG-DEPORTE', 'liga', 6, 'Liga', 'League', false),
  ('NEG-DEPORTE', 'cancha', 7, 'Canchas', 'Courts', false), ('NEG-DEPORTE', 'visita', 8, 'Actividades', 'Activities', false),
  ('NEG-DEPORTE', 'club', 9, 'Club', 'Club', false), ('NEG-DEPORTE', 'tiro', 10, 'Pesca y tiro', 'Fishing and shooting', false),
  ('NEG-DEPORTE', 'nutri', 11, 'Nutrición', 'Nutrition', false),
  ('NEG-NINOS', 'guard', 1, 'Guardería', 'Daycare', false), ('NEG-NINOS', 'casa', 2, 'Cuidado en casa', 'Home childcare', false),
  ('NEG-NINOS', 'ninera', 3, 'Niñera o nana', 'Babysitter or nanny', false), ('NEG-NINOS', 'after', 4, 'Después de la escuela', 'After school', false),
  ('NEG-NINOS', 'camp', 5, 'Campamento', 'Camp', false), ('NEG-NINOS', 'clase', 6, 'Clases y deporte', 'Classes and sports', true),
  ('NEG-NINOS', 'terapia', 7, 'Terapias', 'Therapies', false), ('NEG-NINOS', 'juego', 8, 'Lugar de juegos', 'Play place', false),
  ('NEG-NINOS', 'fiesta', 9, 'Fiestas infantiles', 'Kids parties', false), ('NEG-NINOS', 'familia', 10, 'Familia y recién nacido', 'Family and newborn', false),
  ('NEG-NINOS', 'svc', 11, 'Servicios para niños', 'Kids services', false)
) v(c, k, s, es, en, d)
on conflict (category_id, key) do nothing;

-- ── El tipo de cada subcategoría ────────────────────────────────────────────────────────────────────────────────────────────────────
alter table subcategories add column if not exists business_type text;
alter table subcategories add column if not exists business_type_rank int not null default 1000 check (business_type_rank between 0 and 1000);

-- El tipo, contra los encendidos de su categoría. Sin tipo: el por defecto de la categoría (rango 1000), o nulo si la categoría no tiene tipos.
-- Mover de categoría sin elegir tipo = el por defecto de la nueva; elegir uno de otra categoría (o apagado) se rechaza.
create or replace function subcategories_tipo_ok() returns trigger language plpgsql as $$
begin
  if tg_op = 'UPDATE' and new.business_type is not distinct from old.business_type and new.category_id is not distinct from old.category_id then
    return new;
  end if;
  if tg_op = 'UPDATE' and new.category_id is distinct from old.category_id and new.business_type is not distinct from old.business_type then
    new.business_type := null;
  end if;
  if new.business_type is null and (tg_op = 'INSERT' or new.category_id is distinct from old.category_id) then
    select t.key into new.business_type from catalog_business_types t where t.category_id = new.category_id and t.is_default and t.status = 'on';
    if new.business_type is not null then new.business_type_rank := 1000; end if;
  end if;
  if new.business_type is null then
    if exists (select 1 from catalog_business_types t where t.category_id = new.category_id) then
      raise exception using errcode = '23514', message = format('subcategoría %s: %s tiene tipos de negocio, el tipo no puede quedar vacío', new.id, new.category_id);
    end if;
    return new;
  end if;
  perform 1 from catalog_business_types t where t.category_id = new.category_id and t.key = new.business_type and t.status = 'on' for share;
  if not found then
    raise exception using errcode = '23514', message = format('subcategoría %s: «%s» no es un tipo de negocio encendido de %s', new.id, new.business_type, new.category_id);
  end if;
  return new;
end $$;
drop trigger if exists subcategories_tipo on subcategories;
create trigger subcategories_tipo before insert or update of business_type, category_id on subcategories
  for each row execute function subcategories_tipo_ok();

-- ── El relleno: los mapas de hoy (generado) ──────────────────────────────────────────────────────────────────────────────────────────
-- tipos:relleno:inicio (generado por scripts/catalogo/tipos.mjs desde los mapas del código; no se edita a mano)
create temp table tipos_defecto (cat text primary key, por text not null, tipo text not null) on commit drop;
insert into tipos_defecto values
  ('NEG-PRO', 'id', 'law'),
  ('NEG-NOCHE', 'nombre', 'bar'),
  ('NEG-INMUEBLE', 'nombre', 'rent'),
  ('NEG-FE', 'nombre', 'culto'),
  ('NEG-EDU', 'nombre', 'curso'),
  ('NEG-TRANS', 'nombre', 'taxi'),
  ('NEG-DEALER', 'nombre', 'lot'),
  ('NEG-DEPORTE', 'nombre', 'gym'),
  ('NEG-NINOS', 'nombre', 'clase');
create temp table tipos_mapa (cat text not null, clave text not null, tipo text not null, rango int not null, primary key (cat, clave)) on commit drop;
insert into tipos_mapa values
  ('NEG-PRO', 'NEG-PRO-01', 'inm', 0),
  ('NEG-PRO', 'NEG-PRO-02', 'inm', 0),
  ('NEG-PRO', 'NEG-PRO-03', 'doc', 0),
  ('NEG-PRO', 'NEG-PRO-04', 'law', 0),
  ('NEG-PRO', 'NEG-PRO-05', 'fam', 0),
  ('NEG-PRO', 'NEG-PRO-06', 'fam', 0),
  ('NEG-PRO', 'NEG-PRO-07', 'penal', 0),
  ('NEG-PRO', 'NEG-PRO-08', 'penal', 0),
  ('NEG-PRO', 'NEG-PRO-09', 'injury', 0),
  ('NEG-PRO', 'NEG-PRO-10', 'injury', 0),
  ('NEG-PRO', 'NEG-PRO-11', 'law', 0),
  ('NEG-PRO', 'NEG-PRO-12', 'law', 0),
  ('NEG-PRO', 'NEG-PRO-13', 'fam', 0),
  ('NEG-PRO', 'NEG-PRO-14', 'penal', 0),
  ('NEG-PRO', 'NEG-PRO-15', 'doc', 0),
  ('NEG-PRO', 'NEG-PRO-16', 'doc', 0),
  ('NEG-PRO', 'NEG-PRO-17', 'doc', 0),
  ('NEG-PRO', 'NEG-PRO-18', 'doc', 0),
  ('NEG-PRO', 'NEG-PRO-19', 'tax', 0),
  ('NEG-PRO', 'NEG-PRO-20', 'tax', 0),
  ('NEG-PRO', 'NEG-PRO-21', 'tax', 0),
  ('NEG-PRO', 'NEG-PRO-22', 'tax', 0),
  ('NEG-PRO', 'NEG-PRO-23', 'tax', 0),
  ('NEG-PRO', 'NEG-PRO-24', 'tax', 0),
  ('NEG-PRO', 'NEG-PRO-25', 'biz', 0),
  ('NEG-PRO', 'NEG-PRO-26', 'biz', 0),
  ('NEG-PRO', 'NEG-PRO-27', 'seg', 0),
  ('NEG-PRO', 'NEG-PRO-28', 'seg', 0),
  ('NEG-PRO', 'NEG-PRO-29', 'seg', 0),
  ('NEG-PRO', 'NEG-PRO-30', 'seg', 0),
  ('NEG-PRO', 'NEG-PRO-31', 'money', 0),
  ('NEG-PRO', 'NEG-PRO-32', 'money', 0),
  ('NEG-PRO', 'NEG-PRO-33', 'money', 0),
  ('NEG-PRO', 'NEG-PRO-34', 'fin', 0),
  ('NEG-PRO', 'NEG-PRO-35', 'fin', 0),
  ('NEG-PRO', 'NEG-PRO-36', 'fin', 0),
  ('NEG-PRO', 'NEG-PRO-37', 'fin', 0),
  ('NEG-PRO', 'NEG-PRO-38', 'digital', 0),
  ('NEG-PRO', 'NEG-PRO-39', 'print', 0),
  ('NEG-PRO', 'NEG-PRO-40', 'print', 0),
  ('NEG-PRO', 'NEG-PRO-41', 'print', 0),
  ('NEG-PRO', 'NEG-PRO-42', 'digital', 0),
  ('NEG-PRO', 'NEG-PRO-43', 'digital', 0),
  ('NEG-PRO', 'NEG-PRO-44', 'digital', 0),
  ('NEG-PRO', 'NEG-PRO-45', 'digital', 0),
  ('NEG-PRO', 'NEG-PRO-46', 'repair', 0),
  ('NEG-PRO', 'NEG-PRO-47', 'repair', 0),
  ('NEG-PRO', 'NEG-PRO-48', 'repair', 0),
  ('NEG-PRO', 'NEG-PRO-49', 'biz', 0),
  ('NEG-PRO', 'NEG-PRO-50', 'biz', 0),
  ('NEG-PRO', 'NEG-PRO-51', 'svc', 0),
  ('NEG-PRO', 'NEG-PRO-52', 'svc', 0),
  ('NEG-PRO', 'NEG-PRO-53', 'svc', 0),
  ('NEG-PRO', 'NEG-PRO-54', 'biz', 0),
  ('NEG-PRO', 'NEG-PRO-55', 'biz', 0),
  ('NEG-PRO', 'NEG-PRO-56', 'build', 0),
  ('NEG-PRO', 'NEG-PRO-57', 'build', 0),
  ('NEG-PRO', 'NEG-PRO-58', 'build', 0),
  ('NEG-PRO', 'NEG-PRO-59', 'build', 0),
  ('NEG-PRO', 'NEG-PRO-60', 'ofic', 0),
  ('NEG-NOCHE', 'DJ de discoteca', 'dj', 0),
  ('NEG-NOCHE', 'Promotor de eventos nocturnos', 'promo', 0),
  ('NEG-NOCHE', 'Local para fiestas privadas', 'salon', 0),
  ('NEG-NOCHE', 'Comedia y espectáculos', 'show', 0),
  ('NEG-NOCHE', 'Sala de conciertos', 'show', 0),
  ('NEG-NOCHE', 'Karaoke', 'karaoke', 0),
  ('NEG-NOCHE', 'Billar', 'billar', 0),
  ('NEG-NOCHE', 'Bar de juegos', 'billar', 0),
  ('NEG-NOCHE', 'Cervecería', 'cerve', 0),
  ('NEG-NOCHE', 'Bar deportivo', 'sport', 0),
  ('NEG-NOCHE', 'Noche urbana', 'urbano', 0),
  ('NEG-NOCHE', 'After-hours', 'urbano', 0),
  ('NEG-NOCHE', 'Noche de banda y norteño', 'banda', 0),
  ('NEG-NOCHE', 'Cantina', 'banda', 0),
  ('NEG-NOCHE', 'Club de salsa y bachata', 'salsa', 0),
  ('NEG-NOCHE', 'Local de música en vivo', 'salsa', 0),
  ('NEG-NOCHE', 'Discoteca', 'club', 0),
  ('NEG-NOCHE', 'Lounge', 'lounge', 0),
  ('NEG-NOCHE', 'Salón de hookah', 'lounge', 0),
  ('NEG-NOCHE', 'Coctelería', 'lounge', 0),
  ('NEG-NOCHE', 'Bar de vinos', 'lounge', 0),
  ('NEG-NOCHE', 'Terraza', 'lounge', 0),
  ('NEG-NOCHE', 'Bar', 'bar', 0),
  ('NEG-INMUEBLE', 'Cuartos en renta', 'cuarto', 0),
  ('NEG-INMUEBLE', 'Vivienda compartida', 'cuarto', 0),
  ('NEG-INMUEBLE', 'Apartamentos en renta', 'rent', 0),
  ('NEG-INMUEBLE', 'Casas en renta', 'rent', 0),
  ('NEG-INMUEBLE', 'Renta corta y amueblada', 'rent', 0),
  ('NEG-INMUEBLE', 'Section 8 y vivienda accesible', 'rent', 0),
  ('NEG-INMUEBLE', 'Vivienda para adultos mayores', 'rent', 0),
  ('NEG-INMUEBLE', 'Renta con opción a compra', 'rent', 0),
  ('NEG-INMUEBLE', 'Hipoteca con ITIN o sin crédito', 'hipo', 0),
  ('NEG-INMUEBLE', 'Precalificación hipotecaria', 'hipo', 0),
  ('NEG-INMUEBLE', 'Ayuda con el enganche', 'hipo', 0),
  ('NEG-INMUEBLE', 'Ayuda y derechos del inquilino', 'derechos', 0),
  ('NEG-INMUEBLE', 'Ayuda con desalojo', 'derechos', 0),
  ('NEG-INMUEBLE', 'Bodegas de almacenamiento', 'alm', 0),
  ('NEG-INMUEBLE', 'Renta de estacionamiento', 'alm', 0),
  ('NEG-INMUEBLE', 'Local comercial', 'comercial', 0),
  ('NEG-INMUEBLE', 'Oficinas', 'comercial', 0),
  ('NEG-INMUEBLE', 'Bodega industrial', 'comercial', 0),
  ('NEG-INMUEBLE', 'Renta de cocina comercial', 'comercial', 0),
  ('NEG-INMUEBLE', 'Renta de espacio para eventos', 'comercial', 0),
  ('NEG-INMUEBLE', 'Propiedad comercial en venta', 'comercial', 0),
  ('NEG-INMUEBLE', 'Inspección de vivienda', 'serv', 0),
  ('NEG-INMUEBLE', 'Avalúo', 'serv', 0),
  ('NEG-INMUEBLE', 'Título y cierre', 'serv', 0),
  ('NEG-INMUEBLE', 'Servicios para propietarios', 'serv', 0),
  ('NEG-INMUEBLE', 'Servicios de HOA', 'serv', 0),
  ('NEG-INMUEBLE', 'Fotografía inmobiliaria', 'serv', 0),
  ('NEG-INMUEBLE', 'Ambientación para venta', 'serv', 0),
  ('NEG-INMUEBLE', 'Compradores en efectivo', 'serv', 0),
  ('NEG-INMUEBLE', 'Ejecución hipotecaria y venta corta', 'serv', 0),
  ('NEG-INMUEBLE', 'Grupo de inversión inmobiliaria', 'serv', 0),
  ('NEG-INMUEBLE', 'Agente inmobiliario', 'venta', 0),
  ('NEG-INMUEBLE', 'Agente bilingüe', 'venta', 0),
  ('NEG-INMUEBLE', 'Agente del comprador', 'venta', 0),
  ('NEG-INMUEBLE', 'Agente del vendedor', 'venta', 0),
  ('NEG-INMUEBLE', 'Casas en venta', 'venta', 0),
  ('NEG-INMUEBLE', 'Condominios y townhouses', 'venta', 0),
  ('NEG-INMUEBLE', 'Obra nueva', 'venta', 0),
  ('NEG-INMUEBLE', 'Multifamiliar e inversión', 'venta', 0),
  ('NEG-INMUEBLE', 'Terrenos', 'venta', 0),
  ('NEG-INMUEBLE', 'Propiedad rural', 'venta', 0),
  ('NEG-INMUEBLE', 'Casas móviles', 'venta', 0),
  ('NEG-INMUEBLE', 'Parques de casas móviles', 'venta', 0),
  ('NEG-INMUEBLE', 'Programas para primer comprador', 'venta', 0),
  ('NEG-INMUEBLE', 'Administración de propiedades', 'rent', 0),
  ('NEG-FE', 'Parroquia católica', 'misa', 0),
  ('NEG-FE', 'Misa en español', 'misa', 0),
  ('NEG-FE', 'Iglesia ortodoxa', 'misa', 0),
  ('NEG-FE', 'Iglesia evangélica', 'culto', 0),
  ('NEG-FE', 'Iglesia pentecostal', 'culto', 0),
  ('NEG-FE', 'Iglesia bautista', 'culto', 0),
  ('NEG-FE', 'Iglesia metodista', 'culto', 0),
  ('NEG-FE', 'Iglesia adventista', 'culto', 0),
  ('NEG-FE', 'Iglesia no denominacional', 'culto', 0),
  ('NEG-FE', 'Salón de los Testigos de Jehová', 'culto', 0),
  ('NEG-FE', 'Capilla de los Santos', 'culto', 0),
  ('NEG-FE', 'Mezquita', 'culto', 0),
  ('NEG-FE', 'Sinagoga', 'culto', 0),
  ('NEG-FE', 'Funeraria', 'fun', 0),
  ('NEG-FE', 'Servicios funerarios', 'fun', 0),
  ('NEG-FE', 'Cremación', 'fun', 0),
  ('NEG-FE', 'Repatriación de restos', 'fun', 0),
  ('NEG-FE', 'Servicio memorial y novenario', 'fun', 0),
  ('NEG-FE', 'Despensa de alimentos', 'ayuda', 0),
  ('NEG-FE', 'Donación de ropa', 'ayuda', 0),
  ('NEG-FE', 'Refugio y ayuda de emergencia', 'ayuda', 0),
  ('NEG-FE', 'Ayuda migratoria de la iglesia', 'ayuda', 0),
  ('NEG-FE', 'Labor comunitaria y misiones', 'ayuda', 0),
  ('NEG-FE', 'Oportunidades de voluntariado', 'ayuda', 0),
  ('NEG-FE', 'Consejería matrimonial y familiar', 'consejo', 0),
  ('NEG-FE', 'Consejería cristiana', 'consejo', 0),
  ('NEG-FE', 'Ministerio de recuperación', 'consejo', 0),
  ('NEG-FE', 'Capellanía', 'oracion', 0),
  ('NEG-FE', 'Línea de oración', 'oracion', 0),
  ('NEG-FE', 'Bautizos', 'sacr', 0),
  ('NEG-FE', 'Primera comunión y confirmación', 'sacr', 0),
  ('NEG-FE', 'Misa de quinceañera', 'sacr', 0),
  ('NEG-FE', 'Bodas religiosas', 'sacr', 0),
  ('NEG-FE', 'Catecismo y preparación de sacramentos', 'sacr', 0),
  ('NEG-FE', 'Ministerio cristiano', 'grupo', 0),
  ('NEG-FE', 'Ministerio juvenil', 'grupo', 0),
  ('NEG-FE', 'Ministerio de damas', 'grupo', 0),
  ('NEG-FE', 'Ministerio de varones', 'grupo', 0),
  ('NEG-FE', 'Alabanza y coro', 'grupo', 0),
  ('NEG-FE', 'Estudio bíblico y células', 'grupo', 0),
  ('NEG-FE', 'Escuela dominical', 'grupo', 0),
  ('NEG-FE', 'Tienda de artículos religiosos', 'tienda', 0),
  ('NEG-FE', 'Tradiciones espirituales y botánica', 'tienda', 0),
  ('NEG-EDU', 'Tutoría de matemáticas', 'tutor', 0),
  ('NEG-EDU', 'Tutoría de lectura y escritura', 'tutor', 1),
  ('NEG-EDU', 'Ayuda con tareas', 'tutor', 2),
  ('NEG-EDU', 'Oratoria', 'coach', 3),
  ('NEG-EDU', 'Coaching personal y de carrera', 'coach', 4),
  ('NEG-EDU', 'Clases de música', 'arte', 5),
  ('NEG-EDU', 'Clases de salsa y bachata', 'arte', 6),
  ('NEG-EDU', 'Danza folclórica', 'arte', 7),
  ('NEG-EDU', 'Clases de arte', 'arte', 8),
  ('NEG-EDU', 'Clases de cocina', 'arte', 9),
  ('NEG-EDU', 'Clases de costura', 'arte', 10),
  ('NEG-EDU', 'Curso de fotografía', 'arte', 11),
  ('NEG-TRANS', 'Camioneta de larga distancia', 'van', 0),
  ('NEG-TRANS', 'Viajes entre estados', 'van', 0),
  ('NEG-TRANS', 'Shuttle entre ciudades', 'van', 0),
  ('NEG-TRANS', 'Traslado al aeropuerto', 'air', 0),
  ('NEG-TRANS', 'Chofer privado', 'air', 0),
  ('NEG-TRANS', 'Envíos a Latinoamérica', 'caja', 0),
  ('NEG-TRANS', 'Camión de mudanza con chofer', 'mud', 0),
  ('NEG-TRANS', 'Traslados médicos y de adultos mayores', 'med', 0),
  ('NEG-TRANS', 'Transporte escolar', 'escolar', 0),
  ('NEG-TRANS', 'Transporte de empleados', 'emp', 0),
  ('NEG-TRANS', 'Transporte de trabajadores', 'emp', 0),
  ('NEG-TRANS', 'Viajes locales', 'taxi', 0),
  ('NEG-TRANS', 'Conductor designado', 'taxi', 0),
  ('NEG-TRANS', 'Grúas', 'grua', 0),
  ('NEG-TRANS', 'Renta de autos', 'renta', 0),
  ('NEG-TRANS', 'Renta de camionetas', 'renta', 0),
  ('NEG-TRANS', 'Renta de remolques', 'renta', 0),
  ('NEG-TRANS', 'Camión de caja y hotshot', 'cdl', 0),
  ('NEG-TRANS', 'Tráiler y transporte CDL', 'cdl', 0),
  ('NEG-TRANS', 'Traslado de maquinaria', 'cdl', 0),
  ('NEG-TRANS', 'Traslado de vehículos', 'cdl', 0),
  ('NEG-TRANS', 'Traslado de botes y casas rodantes', 'cdl', 0),
  ('NEG-TRANS', 'Carga y flete', 'mud', 0),
  ('NEG-TRANS', 'Repartidor y mensajería', 'courier', 0),
  ('NEG-TRANS', 'Mensajería el mismo día', 'courier', 0),
  ('NEG-TRANS', 'Entrega de compras', 'courier', 0),
  ('NEG-TRANS', 'Repartidor de comida', 'courier', 0),
  ('NEG-TRANS', 'Reparto en moto', 'courier', 0),
  ('NEG-TRANS', 'Mensajería en bicicleta', 'courier', 0),
  ('NEG-DEALER', 'Compre aquí pague aquí', 'bhph', 0),
  ('NEG-DEALER', 'Sin crédito', 'bhph', 0),
  ('NEG-DEALER', 'Agencia de autos nuevos', 'new', 0),
  ('NEG-DEALER', 'Certificados usados', 'new', 0),
  ('NEG-DEALER', 'Lote de autos usados', 'lot', 0),
  ('NEG-DEALER', 'Lote independiente', 'lot', 0),
  ('NEG-DEALER', 'Camionetas y pickups', 'lot', 0),
  ('NEG-DEALER', 'SUVs', 'lot', 0),
  ('NEG-DEALER', 'Vans y minivans', 'lot', 0),
  ('NEG-DEALER', 'Prueba y entrega a domicilio', 'lot', 0),
  ('NEG-DEALER', 'Vehículos de trabajo', 'work', 0),
  ('NEG-DEALER', 'Venta a flotas', 'work', 0),
  ('NEG-DEALER', 'Camiones de caja', 'work', 0),
  ('NEG-DEALER', 'Tráileres', 'work', 0),
  ('NEG-DEALER', 'Remolques', 'work', 0),
  ('NEG-DEALER', 'Motocicletas', 'moto', 0),
  ('NEG-DEALER', 'Cuatrimotos', 'moto', 0),
  ('NEG-DEALER', 'Scooters', 'moto', 0),
  ('NEG-DEALER', 'Botes y motos acuáticas', 'rv', 0),
  ('NEG-DEALER', 'Casas rodantes', 'rv', 0),
  ('NEG-DEALER', 'Carritos de golf', 'rv', 0),
  ('NEG-DEALER', 'Autos de lujo', 'lux', 0),
  ('NEG-DEALER', 'Clásicos y proyectos', 'lux', 0),
  ('NEG-DEALER', 'Título salvage y reconstruido', 'salv', 0),
  ('NEG-DEALER', 'Subasta de autos', 'mayor', 0),
  ('NEG-DEALER', 'Distribuidor mayorista', 'mayor', 0),
  ('NEG-DEALER', 'Broker y buscador de autos', 'broker', 0),
  ('NEG-DEALER', 'Venta en consignación', 'broker', 0),
  ('NEG-DEALER', 'Venta por dueño', 'broker', 0),
  ('NEG-DEALER', 'Compra de autos en efectivo', 'cash', 0),
  ('NEG-DEALER', 'Cambio y avalúo', 'cash', 0),
  ('NEG-DEALER', 'Placas, título y registro', 'placas', 0),
  ('NEG-DEALER', 'Financiamiento con ITIN', 'fin', 0),
  ('NEG-DEALER', 'Financiamiento para primer comprador', 'fin', 0),
  ('NEG-DEALER', 'Financiamiento del dealer', 'fin', 0),
  ('NEG-DEALER', 'Garantía extendida', 'fin', 0),
  ('NEG-DEALER', 'Seguro y GAP', 'fin', 0),
  ('NEG-DEALER', 'Taller del dealer', 'taller', 0),
  ('NEG-DEALER', 'Exportación y envío de vehículos', 'envio', 0),
  ('NEG-DEPORTE', 'Gimnasio', 'gym', 0),
  ('NEG-DEPORTE', 'Gimnasio 24 horas', 'gym', 1),
  ('NEG-DEPORTE', 'CrossFit', 'gym', 2),
  ('NEG-DEPORTE', 'Levantamiento de pesas', 'gym', 3),
  ('NEG-DEPORTE', 'Entrenador personal', 'trainer', 4),
  ('NEG-DEPORTE', 'Gimnasio de boxeo', 'box', 5),
  ('NEG-DEPORTE', 'MMA y jiu-jitsu', 'box', 6),
  ('NEG-DEPORTE', 'MMA & jiu-jitsu', 'box', 7),
  ('NEG-DEPORTE', 'Karate y taekwondo', 'box', 8),
  ('NEG-DEPORTE', 'Karate & taekwondo', 'box', 9),
  ('NEG-DEPORTE', 'Lucha', 'box', 10),
  ('NEG-DEPORTE', 'Zumba y baile fitness', 'clase', 11),
  ('NEG-DEPORTE', 'Clases grupales', 'clase', 12),
  ('NEG-DEPORTE', 'Spinning', 'clase', 13),
  ('NEG-DEPORTE', 'Yoga', 'clase', 14),
  ('NEG-DEPORTE', 'Pilates', 'clase', 15),
  ('NEG-DEPORTE', 'Estiramiento y movilidad', 'clase', 16),
  ('NEG-DEPORTE', 'Liga de fútbol', 'liga', 17),
  ('NEG-DEPORTE', 'Fútbol rápido', 'liga', 18),
  ('NEG-DEPORTE', 'Liga de básquetbol', 'liga', 19),
  ('NEG-DEPORTE', 'Voleibol', 'liga', 20),
  ('NEG-DEPORTE', 'Liga de béisbol y softbol', 'liga', 21),
  ('NEG-DEPORTE', 'Flag football', 'liga', 22),
  ('NEG-DEPORTE', 'Renta de canchas', 'cancha', 23),
  ('NEG-DEPORTE', 'Boliche', 'visita', 24),
  ('NEG-DEPORTE', 'Golf', 'visita', 25),
  ('NEG-DEPORTE', 'Tenis y pickleball', 'visita', 26),
  ('NEG-DEPORTE', 'Go-karts', 'visita', 27),
  ('NEG-DEPORTE', 'Patinaje sobre hielo', 'visita', 28),
  ('NEG-DEPORTE', 'Parque de patinetas', 'visita', 29),
  ('NEG-DEPORTE', 'Paintball y airsoft', 'visita', 30),
  ('NEG-DEPORTE', 'Paintball & airsoft', 'visita', 31),
  ('NEG-DEPORTE', 'Escalada', 'visita', 32),
  ('NEG-DEPORTE', 'Club de corredores', 'club', 33),
  ('NEG-DEPORTE', 'Club ciclista', 'club', 34),
  ('NEG-DEPORTE', 'Senderismo y aire libre', 'club', 35),
  ('NEG-DEPORTE', 'Pesca', 'tiro', 36),
  ('NEG-DEPORTE', 'Cacería y campo de tiro', 'tiro', 37),
  ('NEG-DEPORTE', 'Alberca y clases', 'alberca', 38),
  ('NEG-DEPORTE', 'Nutrición deportiva', 'nutri', 39),
  ('NEG-DEPORTE', 'Equitación', 'visita', 40),
  ('NEG-DEPORTE', 'Charreada y rodeo', 'visita', 41),
  ('NEG-DEPORTE', 'Centro recreativo', 'visita', 42),
  ('NEG-DEPORTE', 'Entrenadores y árbitros', 'trainer', 43),
  ('NEG-DEPORTE', 'Academia deportiva juvenil', 'clase', 44),
  ('NEG-DEPORTE', 'Organizador de torneos', 'liga', 45),
  ('NEG-NINOS', 'Guardería', 'guard', 0),
  ('NEG-NINOS', 'Preescolar', 'guard', 1),
  ('NEG-NINOS', 'Programa Pre-K', 'guard', 2),
  ('NEG-NINOS', 'Programas subsidiados', 'guard', 3),
  ('NEG-NINOS', 'Cuidado infantil en casa', 'casa', 4),
  ('NEG-NINOS', 'Cuidado de noche y fin de semana', 'casa', 5),
  ('NEG-NINOS', 'Niñera por horas', 'ninera', 6),
  ('NEG-NINOS', 'Nana de tiempo completo', 'ninera', 7),
  ('NEG-NINOS', 'Cuidado después de la escuela', 'after', 8),
  ('NEG-NINOS', 'Tutoría para niños', 'after', 9),
  ('NEG-NINOS', 'Programas bilingües', 'after', 10),
  ('NEG-NINOS', 'Campamento de verano', 'camp', 11),
  ('NEG-NINOS', 'Campamento de invierno y primavera', 'camp', 12),
  ('NEG-NINOS', 'Terapias infantiles', 'terapia', 13),
  ('NEG-NINOS', 'Apoyo a necesidades especiales', 'terapia', 14),
  ('NEG-NINOS', 'Área de juegos techada', 'juego', 15),
  ('NEG-NINOS', 'Parque de trampolines', 'juego', 16),
  ('NEG-NINOS', 'Entretenimiento de fiestas infantiles', 'fiesta', 17),
  ('NEG-NINOS', 'Apoyo de lactancia y recién nacido', 'familia', 18),
  ('NEG-NINOS', 'Clases para padres', 'familia', 19),
  ('NEG-NINOS', 'Ayuda con WIC y asistencia familiar', 'familia', 20),
  ('NEG-NINOS', 'Ayuda con inscripción escolar', 'familia', 21),
  ('NEG-NINOS', 'Recursos de acogida y adopción', 'familia', 22),
  ('NEG-NINOS', 'Cortes de cabello para niños', 'svc', 23),
  ('NEG-NINOS', 'Fotografía infantil', 'svc', 24),
  ('NEG-NINOS', 'Renta de artículos de bebé', 'svc', 25);
-- tipos:relleno:fin

-- Todas las filas de las 9 categorías (on, off y merged), una sola vez (lo ya escrito no se pisa) y sin tocar updated_at.
update subcategories s
   set business_type = coalesce((select m.tipo from tipos_mapa m where m.cat = s.category_id and m.clave = case d.por when 'id' then s.id else s.name->>'es' end), d.tipo),
       business_type_rank = coalesce((select m.rango from tipos_mapa m where m.cat = s.category_id and m.clave = case d.por when 'id' then s.id else s.name->>'es' end), 1000)
  from tipos_defecto d
 where d.cat = s.category_id and s.business_type is null;

do $$ begin
  if exists (select 1 from subcategories s where s.business_type is null and exists (select 1 from catalog_business_types t where t.category_id = s.category_id)) then
    raise exception 'quedan subcategorías sin tipo en una categoría con tipos';
  end if;
  if not exists (select 1 from pg_constraint where conname = 'subcategories_business_type_fk') then
    alter table subcategories add constraint subcategories_business_type_fk foreign key (category_id, business_type) references catalog_business_types (category_id, key);
  end if;
end $$;

-- ── El tipo de un negocio (sin tipo forzado): el menor rango y, a igual rango, el orden del negocio; sin ninguna, el por defecto ──────
create or replace function tipo_negocio(cat text, subs text[]) returns text language sql stable as $$
  select coalesce(
    (select s.business_type
       from unnest(subs) with ordinality u(id, o)
       join subcategories s on s.id = u.id
       join categories c on c.id = s.category_id
      where s.category_id = cat and s.status = 'on' and c.status = 'on' and s.business_type is not null
      order by s.business_type_rank, u.o
      limit 1),
    (select t.key from catalog_business_types t where t.category_id = cat and t.is_default))
$$;

-- ── La vista de las vivas trae las columnas nuevas (al final) ─────────────────────────────────────────────────────────────────────────
create or replace view subcategorias_vivas as
  select s.* from subcategories s join categories c on c.id = s.category_id and c.status = 'on' where s.status = 'on';

select tolatino_privilegios();

commit;
