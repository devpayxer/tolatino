-- 0830 · 23 dic · Hogar H-3 (docs/diseno/plan/hogar-3.md): lo que el negocio DECLARA de su confianza (licencia de oficio, seguro, fianza, antecedentes).
--   · trust_classes: qué se puede declarar. trust_class_subs: qué subcategoría lo pide (sale de los datos_negocio del catálogo de Hogar).
--   · business_declarations: lo declarado, por negocio, clase y estado. Vive APARTE de licenses a propósito: permiso_vigente (0532) no la lee, así que declarar nunca
--     verifica ni abre un servicio que pide permiso. Nada se borra: el negocio la retira ('withdrawn') y el equipo la quita con motivo ('removed').
--   · Lo que quitó el equipo ocupa el sitio (índice único): el negocio no lo vuelve a declarar hasta que el equipo lo devuelva.
-- compatible: tablas nuevas; la app anterior no las lee.
-- Vuelta atrás: drop table business_declarations, trust_class_subs, trust_classes.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

create table if not exists trust_classes (
  key   text primary key check (key ~ '^[a-z0-9_]{2,40}$'),
  tipo  text not null check (tipo in ('licencia', 'registro', 'seguro', 'fianza', 'antecedentes')),
  name  jsonb not null check (coalesce(name->>'es', '') <> '' and coalesce(name->>'en', '') <> ''),
  sort  smallint not null default 0
);
create table if not exists trust_class_subs (
  class           text not null references trust_classes (key),
  subcategory_id  text not null references subcategories (id),
  primary key (class, subcategory_id)
);
create index if not exists trust_class_subs_sub_idx on trust_class_subs (subcategory_id);
insert into trust_classes (key, tipo, name, sort) values
  ('licencia_plomeria', 'licencia', '{"es": "Licencia de plomería", "en": "Plumbing license"}', 0),
  ('licencia_electrica', 'licencia', '{"es": "Licencia de electricista", "en": "Electrician license"}', 1),
  ('licencia_hvac', 'licencia', '{"es": "Licencia de calefacción y aire", "en": "HVAC license"}', 2),
  ('registro_contratista', 'registro', '{"es": "Registro de contratista de remodelación", "en": "Home improvement contractor registration"}', 3),
  ('licencia_aplicador_pesticidas', 'licencia', '{"es": "Licencia de aplicador de pesticidas", "en": "Pesticide applicator license"}', 4),
  ('certificacion_epa_608', 'licencia', '{"es": "Certificación EPA 608 (refrigerante)", "en": "EPA 608 certification (refrigerant)"}', 5),
  ('certificacion_epa_rrp', 'licencia', '{"es": "Certificación EPA para pintura con plomo", "en": "EPA lead-safe certification"}', 6),
  ('certificacion_chimeneas', 'licencia', '{"es": "Certificación de chimeneas", "en": "Chimney certification"}', 7),
  ('certificado_fabricante', 'licencia', '{"es": "Certificado del fabricante", "en": "Manufacturer certification"}', 8),
  ('transporte_mudanza', 'licencia', '{"es": "Licencia de mudanzas", "en": "Moving company license"}', 9),
  ('usdot', 'registro', '{"es": "Número USDOT", "en": "USDOT number"}', 10),
  ('seguro_responsabilidad', 'seguro', '{"es": "Seguro de responsabilidad civil", "en": "General liability insurance"}', 11),
  ('compensacion_laboral', 'seguro', '{"es": "Seguro de compensación laboral", "en": "Workers’ compensation insurance"}', 12),
  ('fianza', 'fianza', '{"es": "Fianza", "en": "Bond"}', 13),
  ('antecedentes', 'antecedentes', '{"es": "Antecedentes del personal", "en": "Staff background checks"}', 14)
on conflict do nothing;
insert into trust_class_subs (class, subcategory_id)
select v.c, s.id from (values
  ('licencia_plomeria', array['NEG-HOGAR-02', 'NEG-HOGAR-03', 'NEG-HOGAR-04', 'NEG-HOGAR-28', 'NEG-HOGAR-58']),
  ('licencia_electrica', array['NEG-HOGAR-05', 'NEG-HOGAR-56', 'NEG-HOGAR-57', 'NEG-HOGAR-58']),
  ('licencia_hvac', array['NEG-HOGAR-04', 'NEG-HOGAR-06', 'NEG-HOGAR-07', 'NEG-HOGAR-08', 'NEG-HOGAR-57']),
  ('registro_contratista', array['NEG-HOGAR-01', 'NEG-HOGAR-09', 'NEG-HOGAR-10', 'NEG-HOGAR-11', 'NEG-HOGAR-12', 'NEG-HOGAR-13', 'NEG-HOGAR-14', 'NEG-HOGAR-15', 'NEG-HOGAR-16', 'NEG-HOGAR-17', 'NEG-HOGAR-18', 'NEG-HOGAR-19', 'NEG-HOGAR-20', 'NEG-HOGAR-21', 'NEG-HOGAR-22', 'NEG-HOGAR-23', 'NEG-HOGAR-24', 'NEG-HOGAR-25', 'NEG-HOGAR-26', 'NEG-HOGAR-27', 'NEG-HOGAR-28', 'NEG-HOGAR-29', 'NEG-HOGAR-30', 'NEG-HOGAR-31', 'NEG-HOGAR-32', 'NEG-HOGAR-33', 'NEG-HOGAR-34', 'NEG-HOGAR-38', 'NEG-HOGAR-39', 'NEG-HOGAR-53', 'NEG-HOGAR-54', 'NEG-HOGAR-55', 'NEG-HOGAR-56', 'NEG-HOGAR-58']),
  ('licencia_aplicador_pesticidas', array['NEG-HOGAR-40']),
  ('certificacion_epa_608', array['NEG-HOGAR-06', 'NEG-HOGAR-08']),
  ('certificacion_epa_rrp', array['NEG-HOGAR-01', 'NEG-HOGAR-09', 'NEG-HOGAR-10', 'NEG-HOGAR-12', 'NEG-HOGAR-14', 'NEG-HOGAR-15', 'NEG-HOGAR-16', 'NEG-HOGAR-19', 'NEG-HOGAR-20', 'NEG-HOGAR-21', 'NEG-HOGAR-22', 'NEG-HOGAR-25', 'NEG-HOGAR-26', 'NEG-HOGAR-58']),
  ('certificacion_chimeneas', array['NEG-HOGAR-29']),
  ('certificado_fabricante', array['NEG-HOGAR-06', 'NEG-HOGAR-07', 'NEG-HOGAR-08', 'NEG-HOGAR-51', 'NEG-HOGAR-53', 'NEG-HOGAR-54', 'NEG-HOGAR-55', 'NEG-HOGAR-56', 'NEG-HOGAR-57']),
  ('transporte_mudanza', array['NEG-HOGAR-47']),
  ('usdot', array['NEG-HOGAR-47']),
  ('seguro_responsabilidad', array['NEG-HOGAR-01', 'NEG-HOGAR-02', 'NEG-HOGAR-03', 'NEG-HOGAR-04', 'NEG-HOGAR-05', 'NEG-HOGAR-06', 'NEG-HOGAR-07', 'NEG-HOGAR-08', 'NEG-HOGAR-09', 'NEG-HOGAR-10', 'NEG-HOGAR-11', 'NEG-HOGAR-12', 'NEG-HOGAR-13', 'NEG-HOGAR-14', 'NEG-HOGAR-15', 'NEG-HOGAR-16', 'NEG-HOGAR-17', 'NEG-HOGAR-18', 'NEG-HOGAR-19', 'NEG-HOGAR-20', 'NEG-HOGAR-21', 'NEG-HOGAR-22', 'NEG-HOGAR-23', 'NEG-HOGAR-24', 'NEG-HOGAR-25', 'NEG-HOGAR-26', 'NEG-HOGAR-27', 'NEG-HOGAR-28', 'NEG-HOGAR-29', 'NEG-HOGAR-30', 'NEG-HOGAR-31', 'NEG-HOGAR-32', 'NEG-HOGAR-33', 'NEG-HOGAR-34', 'NEG-HOGAR-35', 'NEG-HOGAR-36', 'NEG-HOGAR-37', 'NEG-HOGAR-38', 'NEG-HOGAR-39', 'NEG-HOGAR-40', 'NEG-HOGAR-41', 'NEG-HOGAR-42', 'NEG-HOGAR-43', 'NEG-HOGAR-44', 'NEG-HOGAR-45', 'NEG-HOGAR-46', 'NEG-HOGAR-47', 'NEG-HOGAR-48', 'NEG-HOGAR-49', 'NEG-HOGAR-50', 'NEG-HOGAR-51', 'NEG-HOGAR-52', 'NEG-HOGAR-53', 'NEG-HOGAR-54', 'NEG-HOGAR-55', 'NEG-HOGAR-56', 'NEG-HOGAR-57', 'NEG-HOGAR-58']),
  ('compensacion_laboral', array['NEG-HOGAR-10', 'NEG-HOGAR-11', 'NEG-HOGAR-12', 'NEG-HOGAR-14', 'NEG-HOGAR-15', 'NEG-HOGAR-16', 'NEG-HOGAR-17', 'NEG-HOGAR-18', 'NEG-HOGAR-19', 'NEG-HOGAR-20', 'NEG-HOGAR-21', 'NEG-HOGAR-22', 'NEG-HOGAR-23', 'NEG-HOGAR-24', 'NEG-HOGAR-25', 'NEG-HOGAR-26', 'NEG-HOGAR-27', 'NEG-HOGAR-28', 'NEG-HOGAR-29', 'NEG-HOGAR-30', 'NEG-HOGAR-31', 'NEG-HOGAR-32', 'NEG-HOGAR-33', 'NEG-HOGAR-34', 'NEG-HOGAR-35', 'NEG-HOGAR-36', 'NEG-HOGAR-37', 'NEG-HOGAR-38', 'NEG-HOGAR-39', 'NEG-HOGAR-43', 'NEG-HOGAR-44', 'NEG-HOGAR-45', 'NEG-HOGAR-46', 'NEG-HOGAR-47', 'NEG-HOGAR-56']),
  ('fianza', array['NEG-HOGAR-13', 'NEG-HOGAR-19', 'NEG-HOGAR-20', 'NEG-HOGAR-21', 'NEG-HOGAR-22', 'NEG-HOGAR-41', 'NEG-HOGAR-42', 'NEG-HOGAR-43', 'NEG-HOGAR-46', 'NEG-HOGAR-47', 'NEG-HOGAR-48', 'NEG-HOGAR-49', 'NEG-HOGAR-52', 'NEG-HOGAR-53']),
  ('antecedentes', array['NEG-HOGAR-13', 'NEG-HOGAR-39', 'NEG-HOGAR-40', 'NEG-HOGAR-41', 'NEG-HOGAR-42', 'NEG-HOGAR-43', 'NEG-HOGAR-44', 'NEG-HOGAR-45', 'NEG-HOGAR-46', 'NEG-HOGAR-47', 'NEG-HOGAR-48', 'NEG-HOGAR-49', 'NEG-HOGAR-52', 'NEG-HOGAR-53', 'NEG-HOGAR-54', 'NEG-HOGAR-55'])
) v(c, subs) cross join lateral unnest(v.subs) u(id) join subcategories s on s.id = u.id
on conflict do nothing;
-- Cambian por migración: la app solo las lee.
revoke insert, update, delete on trust_classes, trust_class_subs from tolatino_app;

create table if not exists business_declarations (
  id              bigint generated always as identity primary key,
  business_id     text not null references businesses (id),
  city_id         text not null references cities (id),
  class           text not null references trust_classes (key),
  state           text not null check (state ~ '^[A-Z]{2}$'),       -- el estado donde vale; 'US' = la da el gobierno federal o vale en todo el país
  number          text check (number ~ '^[A-Za-z0-9 #./-]{1,40}$'), -- licencia o póliza: lo ven el negocio y el equipo, nunca el público
  amount_cents    bigint check (amount_cents between 100 and 10000000000),
  expires_on      date,
  status          text not null default 'on' check (status in ('on', 'withdrawn', 'removed')),
  declared_by     uuid not null references users (id),
  removed_by      uuid references users (id),
  removed_reason  text check (char_length(removed_reason) between 3 and 300),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  constraint business_declarations_quitada check ((status = 'removed') = (removed_by is not null) and (status = 'removed') = (removed_reason is not null))
);
create unique index if not exists business_declarations_una on business_declarations (business_id, class, state) where status <> 'withdrawn';
create index if not exists business_declarations_vence_idx on business_declarations (expires_on) where status = 'on' and expires_on is not null;
revoke delete on business_declarations from tolatino_app;

-- ¿Lo declara hoy? Para muchos negocios de una vez. p_state nulo = el estado de la ciudad de cada negocio; lo federal ('US') vale en todos. La fecha se mira en la ciudad del
-- negocio y en la consulta misma: vencida = sin declarar.
create or replace function negocios_que_declaran(p_negocios text[], p_class text, p_state text default null) returns setof text language sql stable as $$
  select distinct d.business_id
    from business_declarations d join businesses b on b.id = d.business_id join cities c on c.id = b.city_id
   where d.business_id = any (p_negocios) and d.class = p_class and d.status = 'on' and d.state in ('US', coalesce(p_state, c.state))
     and (d.expires_on is null or d.expires_on >= fecha_en_ciudad(b.city_id, now()))
$$;

select tolatino_privilegios();
commit;
