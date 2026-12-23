-- 0690 · 23 dic · Permisos de comida, pieza 1 (docs/diseno/plan/permisos-de-comida.md; decisión ED; permisos). Con qué se cumplen las cuatro clases que piden diez especialidades de Comida.
--   · Cuatro licencias nuevas, una por clase, que da «la autoridad de tu estado, condado o ciudad», con su regla 'US': valen en todo estado que no tenga la suya. La licencia
--     `alimentos` que ya existía (Fiestas, con la autoridad y el enlace de Pennsylvania) no se reusa ni se toca: no sirve para todo el país.
--   · license_kinds.local_issuer: la da una autoridad local, no el gobierno federal. Por eso (1) al mandarla se pide quién la dio y (2) solo cuenta en el estado que la dio, aunque su regla
--     sea 'US': permiso_vigente lo exige (nunca se aplica la de otro estado: DG). Las federales siguen igual.
--   · No quedan en ninguna categoría (license_kind_categories): solo se ofrecen a quien tenga algo que las pida, como fmcsa_corredor (0570).
--   · licenses.issued_by: quién la dio, como lo escribe el negocio. Lo pide el servidor (licenciaAgregar); lo leen su panel y el equipo, nunca la página pública.
--   · license_guides: quién da cada permiso en cada estado y ciudad, con su enlace. Confirmada (confirmed) solo la que se comprobó en su documento oficial abierto el 23 dic 2026 (la
--     cita va en la columna `cita` de abajo, y se lee ahí: no se guarda); esa sí le llega al negocio. Lo demás lo ve solo el equipo. Hazleton entra sin confirmar en comida preparada y
--     móvil: las dos listas del estado se contradicen, y sin su fila le saldría la del estado. Confirmar otra es una migración que la nombra: la app no escribe aquí.
--
-- compatible: dos columnas y una tabla nuevas; permiso_vigente conserva firma y resultado para toda licencia que ya existe. La app anterior no lee lo nuevo.
-- Vuelta atrás: apagar las cuatro reglas (license_rules.status = 'off') y permiso_vigente con el cuerpo de la 0532. Las columnas, la tabla y las licencias pueden quedarse.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

alter table license_kinds add column if not exists local_issuer boolean not null default false;
alter table licenses add column if not exists issued_by text;
alter table licenses drop constraint if exists licenses_issued_by_check;
alter table licenses add constraint licenses_issued_by_check check (issued_by is null or (char_length(issued_by) between 1 and 80 and issued_by !~ '[[:cntrl:]]'));

insert into license_kinds (key, category_id, title, can, cannot, issuer, registry_site, registry_url, number_label, sort, local_issuer)
select v.key, 'NEG-FOOD', v.title::jsonb, v.can::jsonb, null, '{"es":"La autoridad de tu estado, condado o ciudad","en":"Your state, county or city authority"}',
       'fda.gov', 'https://www.fda.gov/food/fda-food-code/state-retail-and-food-service-codes-and-regulations-state', '#', v.sort, true
  from (values
    ('comida_preparada', '{"es":"Permiso para preparar y vender comida","en":"Permit to prepare and sell food"}', '{"es":"Preparar comida y venderla.","en":"Prepare and sell food."}', 20),
    ('comida_casera', '{"es":"Permiso de comida hecha en casa","en":"Homemade food permit"}', '{"es":"Vender comida hecha en casa, la que su permiso admite.","en":"Sell homemade food, the kinds their permit allows."}', 21),
    ('comida_movil', '{"es":"Permiso de comida móvil","en":"Mobile food permit"}', '{"es":"Preparar y vender comida desde un camión o remolque.","en":"Prepare and sell food from a truck or trailer."}', 22),
    ('comida_ambulante', '{"es":"Permiso de venta ambulante de comida","en":"Street food vending permit"}', '{"es":"Vender comida en la calle, con carrito o puesto.","en":"Sell food on the street, from a cart or stand."}', 23)
  ) v(key, title, can, sort)
on conflict (key) do nothing;
delete from license_kind_categories where kind in ('comida_preparada', 'comida_casera', 'comida_movil', 'comida_ambulante');
insert into license_rules (license_class, scope, kind) values
  ('alimentos', 'US', 'comida_preparada'), ('licencia_alimentos_casa', 'US', 'comida_casera'),
  ('licencia_alimentos_movil', 'US', 'comida_movil'), ('licencia_venta_ambulante', 'US', 'comida_ambulante')
on conflict do nothing;

-- El cuerpo es el de la 0532; cambia una línea: con regla 'US', la que da una autoridad local cuenta solo en el estado que la dio.
create or replace function permiso_vigente(p_business text, p_class text, p_at timestamptz default now(), p_state text default null) returns boolean language sql stable as $$
  select exists (
    select 1
      from businesses b
      join cities c on c.id = b.city_id
     where b.id = p_business
       and not exists (
         select 1 from unnest(array[c.state, coalesce(p_state, c.state)]) s(state)
          where not exists (
            select 1
              from license_rules r
              join licenses l on l.business_id = b.id and l.kind = r.kind and l.member_id is null and l.status = 'valid'
              join cities lc on lc.id = l.city_id
              join license_kinds k on k.key = l.kind
             where r.license_class = p_class and r.status = 'on'
               and r.scope = case when exists (select 1 from license_rules x where x.license_class = p_class and x.scope = s.state) then s.state else 'US' end
               and ((r.scope = 'US' and not k.local_issuer) or coalesce(l.state, lc.state) = s.state)
               and (l.expires_on is null or l.expires_on >= fecha_en_ciudad(b.city_id, p_at))
               and case when k.alcohol or p_class = 'licor' then l.id = alcohol_licencia_vigente(b.id, p_at) else true end)))
$$;

create table if not exists license_guides (
  id            bigint generated always as identity primary key,
  license_class text not null check (license_class ~ '^[a-z0-9_]{2,40}$'),
  state         text not null check (state ~ '^[A-Z]{2}$'),
  city_id       text references cities (id), -- nulo = todo el estado
  issuer        jsonb not null check (jsonb_typeof(issuer) = 'object' and coalesce(btrim(issuer->>'es'), '') <> '' and coalesce(btrim(issuer->>'en'), '') <> ''),
  url           text not null check (url ~ '^https://[^[:space:]]+$'),
  confirmed     boolean not null default false,
  updated_at    timestamptz not null default now(),
  updated_by    uuid references users (id)
);
create unique index if not exists license_guides_una on license_guides (license_class, state, coalesce(city_id, ''));
comment on table license_guides is 'Quién da cada permiso en cada estado o ciudad. Sin confirmar (confirmed = false) lo ve solo el equipo: nunca el negocio ni su panel.';

insert into license_guides (license_class, state, city_id, issuer, url, confirmed)
select v.clase, 'PA', v.ciudad, jsonb_build_object('es', v.es, 'en', v.en), v.url, v.si
  from (values
    ('alimentos', null, 'Departamento de Agricultura de Pennsylvania, salvo donde la ciudad o el condado tiene su propio departamento de salud', 'Pennsylvania Department of Agriculture, unless the city or county has its own health department', 'https://www.pa.gov/agencies/pda/food/food-safety/retail-food/retail-food-facilities-and-restaurants', true, 'If your county is under a County Health Department Jurisdiction, you should contact them directly for licensing'),
    ('alimentos', 'alw', 'Oficina de Salud de Allentown (Health Bureau)', 'Allentown Health Bureau', 'https://www.allentownpa.gov/en-us/Government/Departments/Community-Economic-Development/Health-Bureau/Environmental-Field-Services/Food-Protection-Services', true, 'you need a license from us. Get in touch with the Allentown Health Bureau'),
    ('alimentos', 'wbr', 'Departamento de Salud de la ciudad de Wilkes-Barre', 'City of Wilkes-Barre Health Department', 'https://www.wilkes-barre.city/DocumentCenter/View/555/Request-for-Food-Service-License', true, 'Request for License to Operate a Food Service Establishment … return to The City of Wilkes-Barre Attention: Health Department'),
    ('alimentos', 'scr', 'Ciudad de Scranton', 'City of Scranton', 'https://www.pa.gov/content/dam/copapwp-pagov/en/pda/documents/consumer_protection/foodsafety/retail-food/retail-food/documents/Local%20Health%20Departments.pdf', false, 'parcial: lista de 2015, sin la oficina ni el nombre del permiso'),
    ('alimentos', 'rdg', 'Oficina de Salud de la ciudad de Reading (Health Office)', 'City of Reading Health Office', 'https://www.readingpa.gov/property-and-codes-enforcement', true, 'The Health Office issues permits for restaurants, laundromats, food vendors, and vending machines'),
    ('alimentos', 'hzl', 'Por saber: la ciudad de Hazleton o el Departamento de Agricultura de Pennsylvania', 'To be determined: the City of Hazleton or the Pennsylvania Department of Agriculture', 'https://www.pa.gov/content/dam/copapwp-pagov/en/pda/documents/consumer_protection/foodsafety/retail-food/retail-food/documents/Local%20Health%20Departments.pdf', false, 'no: las dos listas del estado se contradicen'),
    ('licencia_alimentos_casa', null, 'Departamento de Agricultura de Pennsylvania (Limited Food Establishment)', 'Pennsylvania Department of Agriculture (Limited Food Establishment)', 'https://www.pa.gov/services/pda/apply-for-or-renew-a-limited-food-establishment-registration', true, 'You must register with the Pennsylvania Department of Agriculture (PDA) to operate a Limited Food Establishment'),
    ('licencia_alimentos_movil', null, 'Departamento de Agricultura de Pennsylvania, salvo donde la ciudad o el condado tiene su propio departamento de salud', 'Pennsylvania Department of Agriculture, unless the city or county has its own health department', 'https://www.pa.gov/content/dam/copapwp-pagov/en/pda/documents/consumer_protection/foodsafety/retail-food/documents/mobile%20food%20facilities%20application%20packet%20_%207.25.pdf', true, 'obtaining a Retail Food Facility License from the Pennsylvania Department of Agriculture'),
    ('licencia_alimentos_movil', 'alw', 'Oficina de Salud de Allentown (Health Bureau)', 'Allentown Health Bureau', 'https://www.allentownpa.gov/Portals/0/adam/Content/y30-knulIkur2JOTuVuVNg/Url/2024%20Mobile%20Food%20Facility%20Application%20Packet.pdf', true, 'Call the Allentown Health Bureau … $275 for the Mobile Food Facility License'),
    ('licencia_alimentos_movil', 'wbr', 'Departamento de Salud de la ciudad de Wilkes-Barre', 'City of Wilkes-Barre Health Department', 'https://www.wilkes-barre.city/DocumentCenter/View/553/Application-Mobile-Retail-Food-English', true, 'MAIL APPLICATION PACKET TO: WILKES-BARRE CITY HEALTH DEPARTMENT'),
    ('licencia_alimentos_movil', 'scr', 'Ciudad de Scranton', 'City of Scranton', 'https://www.pa.gov/content/dam/copapwp-pagov/en/pda/documents/consumer_protection/foodsafety/retail-food/retail-food/documents/Local%20Health%20Departments.pdf', false, 'parcial: lista de 2015, solo que tiene su propia autoridad'),
    ('licencia_alimentos_movil', 'rdg', 'Oficina de Salud de la ciudad de Reading (Health Office)', 'City of Reading Health Office', 'https://readingpa.gov/images/pdfs/New_Vendor_health_application.pdf', true, 'VENDOR HEALTH PERMIT … Mobile Vendor (Ice Cream Trucks, Food Trucks, etc.)'),
    ('licencia_alimentos_movil', 'hzl', 'Por saber: la ciudad de Hazleton o el Departamento de Agricultura de Pennsylvania', 'To be determined: the City of Hazleton or the Pennsylvania Department of Agriculture', 'https://www.pa.gov/content/dam/copapwp-pagov/en/pda/documents/consumer_protection/foodsafety/retail-food/retail-food/documents/Local%20Health%20Departments.pdf', false, 'no: las dos listas del estado se contradicen'),
    ('licencia_venta_ambulante', 'alw', 'Ciudad de Allentown (Mobile Vendor License)', 'City of Allentown (Mobile Vendor License)', 'https://www.allentownpa.gov/Portals/0/adam/Content/y30-knulIkur2JOTuVuVNg/Url/2024%20Mobile%20Food%20Facility%20Application%20Packet.pdf', true, '$250 for the Mobile Vendor License'),
    ('licencia_venta_ambulante', 'rdg', 'Oficina de Salud de la ciudad de Reading (Health Office)', 'City of Reading Health Office', 'https://readingpa.gov/images/pdfs/New_Vendor_health_application.pdf', false, 'parcial: el permiso de salud sí (Food Sidewalk Vendor); el de vender en la calle, no')
  ) v(clase, ciudad, es, en, url, si, cita)
 where v.ciudad is null or exists (select 1 from cities c where c.id = v.ciudad and c.state = 'PA')
on conflict do nothing;
revoke insert, update, delete on license_guides from tolatino_app;

-- El aviso de «verificada» para las que da una autoridad local: no hay un registro oficial con el que coincidir (el de siempre es biz_licencia_ok, 0537).
insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, biz_pref, app, title, body) values
  ('biz_licencia_ok_local', 'biz', null, false, 'nunca', true, false, null, 'negocio', '{"es":"Tu licencia está verificada","en":"Your license is verified"}',
    '{"es":"«{licencia}» de {negocio}: la comprobamos con quien la dio.","en":"“{licencia}” for {negocio}: we checked it with whoever issued it."}')
on conflict (key) do nothing;

-- Tabla y función nuevas: los privilegios mínimos de la app al día (guardián rolesMinimoPrivilegio).
select tolatino_privilegios();

commit;
