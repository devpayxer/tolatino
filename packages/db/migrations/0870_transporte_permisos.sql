-- 0870 · 23 dic · Seguridad · S-37 (mandato TR-0 de Transporte, decisión GN; permisos). Qué permiso pide cada servicio de Transporte, por lo que vende y a dónde va.
--   · transport_permits (kind, form, reach, license_class): la clase de permiso que pide una forma de vender (asiento, priv, caja, cotiza) según a dónde va: 'dentro' del
--     estado, 'entre' estados o 'fuera' del país. kind = el tipo de la subcategoría (subcategories.business_type) o '*' para todas; las filas de un tipo para una forma
--     sustituyen a las de '*'. 'ninguna' = no pide permiso; 'por_telefono' = se muestra y se pide llamando. SIN FILA = NO SE VENDE. Cambia por migración; qué licencia cumple cada clase en cada estado es license_rules
--     (0532; Super Admin › Permisos por estado).
--   · viaje_clases(artículo [, origen [, destino]]): las clases que pide ese servicio. El tipo sale de SU subcategoría si es una de las del negocio; sin ella, de todas las del
--     negocio y de su tipo forzado, y se piden todas. El destino es items.svc_attrs.st (sigla del estado, o 'XX' = otro país); si no se sabe ('ZZ' = un lugar que no se reconoce), se piden las de todos los alcances.
--   · viaje_permiso(artículo, momento [, origen [, destino]]): 'ok', 'llama' (solo se pide llamando), 'review' (lo que falta está en revisión) o 'no'. La vigencia la decide permiso_vigente en la fecha del viaje.
--
-- compatible: una tabla y dos funciones nuevas, y filas nuevas de license_rules con clases que la app anterior no usa.
-- Vuelta atrás: nada que deshacer; la app anterior no las lee.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

create table if not exists transport_permits (
  kind          text not null check (kind = '*' or kind ~ '^[a-z]{2,20}$'),
  form          text not null check (form in ('asiento', 'priv', 'caja', 'cotiza')),
  reach         text not null check (reach in ('dentro', 'entre', 'fuera')),
  license_class text not null check (license_class ~ '^[a-z0-9_]{2,40}$'),
  primary key (kind, form, reach, license_class)
);
insert into transport_permits (kind, form, reach, license_class) values
  ('*', 'asiento', 'dentro', 'pasajeros_en_el_estado'), ('*', 'asiento', 'entre', 'pasajeros_entre_estados'),
  ('*', 'priv', 'dentro', 'pasajeros_en_el_estado'), ('*', 'priv', 'entre', 'pasajeros_entre_estados'),
  ('*', 'caja', 'dentro', 'ninguna'), ('*', 'caja', 'entre', 'carga_entre_estados'), ('*', 'caja', 'fuera', 'envio_al_extranjero'),
  ('*', 'cotiza', 'dentro', 'carga_en_el_estado'), ('*', 'cotiza', 'entre', 'carga_entre_estados'),
  -- Los envíos a otro país: lo suyo es siempre del extranjero, diga lo que diga el destino.
  ('caja', 'caja', 'dentro', 'envio_al_extranjero'), ('caja', 'caja', 'entre', 'envio_al_extranjero'), ('caja', 'caja', 'fuera', 'envio_al_extranjero'),
  -- Escolar: solo dentro del estado (entre estados no hay regla: no se vende).
  ('escolar', 'asiento', 'dentro', 'transporte_escolar'), ('escolar', 'priv', 'dentro', 'transporte_escolar'),
  ('cdl', 'cotiza', 'dentro', 'carga_comercial'), ('cdl', 'cotiza', 'entre', 'carga_entre_estados'),
  -- Grúa y renta con precio a pedido: se muestran y se piden llamando (el precio cerrado con fotos es de una mudanza); cada una tiene su propio mandato.
  ('grua', 'cotiza', 'dentro', 'por_telefono'), ('grua', 'cotiza', 'entre', 'por_telefono'), ('renta', 'cotiza', 'dentro', 'por_telefono'), ('renta', 'cotiza', 'entre', 'por_telefono')
on conflict do nothing;
revoke insert, update, delete on transport_permits from tolatino_app;

-- Qué licencia cumple cada clase, por estado.
insert into license_rules (license_class, scope, kind) values
  ('pasajeros_en_el_estado', 'PA', 'pa_puc'), ('pasajeros_entre_estados', 'US', 'fmcsa_mc'),
  ('carga_en_el_estado', 'PA', 'pa_puc'), ('carga_entre_estados', 'US', 'fmcsa_mc'), ('carga_comercial', 'US', 'usdot'),
  ('envio_al_extranjero', 'US', 'fmc_oti'), ('transporte_escolar', 'PA', 'act_menores')
on conflict do nothing;

create or replace function viaje_clases(p_item bigint, p_from text default null, p_to text default null) returns setof text language sql stable as $$
  with i as (
    select it.id, it.svc_kind as form, it.subcategory_id as sub, b.id as biz, b.subcategory_ids as subs, coalesce(p_from, c.state) as orig, coalesce(p_to, it.svc_attrs->>'st') as dest
      from items it join businesses b on b.id = it.business_id join cities c on c.id = b.city_id where it.id = p_item and it.module = 'svc'),
  propia as (select coalesce(s.business_type, '*') as kind from i join subcategories s on s.id = i.sub and s.category_id = 'NEG-TRANS' where i.sub = any (i.subs)),
  tipos as (
    select kind from propia
    union select coalesce(s.business_type, '*') from i join subcategories s on s.id = any (i.subs) and s.category_id = 'NEG-TRANS' where not exists (select 1 from propia)
    union select t.kind_override from i join trans_settings t on t.business_id = i.biz where t.kind_override is not null and not exists (select 1 from propia)
    union select '*' from i where not exists (select 1 from propia) and not exists (select 1 from subcategories s where s.id = any (i.subs) and s.category_id = 'NEG-TRANS')),
  alcances as (
    select unnest(case when i.dest is null or 'ZZ' in (i.orig, i.dest) then case when i.form = 'caja' then array['dentro', 'entre', 'fuera'] else array['dentro', 'entre'] end
                       when i.dest = 'XX' then array['fuera'] when i.dest = i.orig then array['dentro'] else array['entre'] end) as reach from i),
  pide as (
    select p.license_class
      from i cross join tipos t cross join alcances a
      left join transport_permits p on p.form = i.form and p.reach = a.reach
       and p.kind = case when exists (select 1 from transport_permits x where x.kind = t.kind and x.form = i.form) then t.kind else '*' end)
  -- Sin fila: 'sin_regla', una clase que ninguna licencia cumple.
  select distinct coalesce(license_class, 'sin_regla') from pide where license_class is distinct from 'ninguna'
$$;

create or replace function viaje_permiso(p_item bigint, p_at timestamptz default now(), p_from text default null, p_to text default null) returns text language sql stable as $$
  with i as (
    select b.id as biz, b.category_id as cat, c.state as casa, coalesce(p_from, c.state) as orig, nullif(coalesce(p_to, it.svc_attrs->>'st'), 'XX') as dest
      from items it join businesses b on b.id = it.business_id join cities c on c.id = b.city_id where it.id = p_item),
  falta as (
    select k.clase from i cross join lateral viaje_clases(p_item, p_from, p_to) k(clase)
     where not permiso_vigente(i.biz, k.clase, p_at, i.orig) or not permiso_vigente(i.biz, k.clase, p_at, i.dest))
  select case when not exists (select 1 from i where cat = 'NEG-TRANS') then 'no'
              when not exists (select 1 from falta) then 'ok'
              when not exists (select 1 from falta where clase <> 'por_telefono') then 'llama'
              when not exists (select 1 from falta f where f.clase <> 'por_telefono' and not exists (
                     select 1 from i join licenses l on l.business_id = i.biz and l.member_id is null and l.status = 'review'
                       join license_rules r on r.license_class = f.clase and r.kind = l.kind and r.status = 'on' and r.scope in ('US', i.casa))) then 'review'
              else 'no' end
$$;

-- Tabla y funciones nuevas: los privilegios mínimos de la app al día (guardián rolesMinimoPrivilegio).
select tolatino_privilegios();

commit;
