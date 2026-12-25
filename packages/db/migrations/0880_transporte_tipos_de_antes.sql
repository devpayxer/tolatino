-- 0880 · 24 dic · Seguridad · S-56 (Transporte, decisión GN; permisos). El permiso lo deciden el servicio y la ruta: cuando un servicio cambia de tipo (el suyo o el de su negocio),
--   lo que ya se le pedía se le sigue pidiendo hasta que el equipo revise el cambio.
--   · items.kinds_before: los tipos que ya tuvo un servicio de Transporte. Los anotan tres disparadores (nadie más los escribe, salvo el equipo al dar un cambio por revisado).
--   · viaje_tipos(subcategoría, subcategorías del negocio, tipo forzado): los tipos que cuentan para un servicio ('*' = sin tipo, como en viaje_clases_hoy).
--   · viaje_clases_hoy: lo que pide por sus tipos de hoy (el mismo cuerpo que tenía viaje_clases en 0870). viaje_clases_antes: lo que pide por los de antes, con la forma de cobrar y la
--     ruta de HOY; si un tipo de antes no vende esa forma, no pide nada. viaje_clases = las dos.
--   · viaje_por_revisar(artículo): le falta un permiso que solo pide un tipo de antes. Es la lista que ve el equipo.
--
-- compatible: una columna con valor de fábrica, funciones nuevas y viaje_clases con la misma firma; la app anterior sigue igual.
-- Vuelta atrás: la app anterior funciona con esto puesto (solo pide de más, nunca de menos).
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

alter table items add column if not exists kinds_before text[] not null default '{}';
-- Para la lista del equipo: hoy no hay ninguna fila así, y siempre serán pocas.
create index if not exists items_kinds_before on items (business_id) where kinds_before <> '{}';

create or replace function viaje_tipos(p_sub text, p_subs text[], p_forzado text) returns text[] language sql stable as $$
  select case when p_sub = any (p_subs) and exists (select 1 from subcategories s where s.id = p_sub and s.category_id = 'NEG-TRANS')
              then array(select coalesce(s.business_type, '*') from subcategories s where s.id = p_sub)
              else array(select coalesce(s.business_type, '*') from subcategories s where s.id = any (p_subs) and s.category_id = 'NEG-TRANS'
                         union select p_forzado where p_forzado is not null
                         union select '*' where not exists (select 1 from subcategories s where s.id = any (p_subs) and s.category_id = 'NEG-TRANS')) end
$$;

create or replace function tipos_juntos(a text[], b text[]) returns text[] language sql immutable as $$
  select array(select distinct x from unnest(a || b) x where x is not null order by x)
$$;

-- El servicio cambia de subcategoría. Con la suya puesta cuenta solo ese tipo (al fusionar o separar, 0484, el negocio ya cambió antes); sin ninguna, los de su negocio.
create or replace function items_tipos_de_antes() returns trigger language plpgsql as $$
begin
  select tipos_juntos(new.kinds_before, case when old.subcategory_id is not null
           then viaje_tipos(old.subcategory_id, array[old.subcategory_id], null) else viaje_tipos(old.subcategory_id, b.subcategory_ids, t.kind_override) end) into new.kinds_before
    from businesses b left join trans_settings t on t.business_id = b.id where b.id = old.business_id and b.category_id = 'NEG-TRANS';
  new.kinds_before := coalesce(new.kinds_before, old.kinds_before);
  return new;
end $$;
drop trigger if exists items_tipos_de_antes on items;
create trigger items_tipos_de_antes before update of subcategory_id on items for each row
  when (new.module = 'svc' and new.subcategory_id is distinct from old.subcategory_id) execute function items_tipos_de_antes();

-- El negocio cambia de subcategorías o de categoría.
create or replace function businesses_tipos_de_antes() returns trigger language plpgsql as $$
begin
  update items i set kinds_before = tipos_juntos(i.kinds_before, viaje_tipos(i.subcategory_id, old.subcategory_ids, (select t.kind_override from trans_settings t where t.business_id = old.id)))
   where i.business_id = old.id and i.module = 'svc'
     and not (viaje_tipos(i.subcategory_id, old.subcategory_ids, (select t.kind_override from trans_settings t where t.business_id = old.id)) <@ i.kinds_before);
  return null;
end $$;
drop trigger if exists businesses_tipos_de_antes on businesses;
create trigger businesses_tipos_de_antes after update of subcategory_ids, category_id on businesses for each row
  when (old.category_id = 'NEG-TRANS' and (new.subcategory_ids is distinct from old.subcategory_ids or new.category_id is distinct from old.category_id)) execute function businesses_tipos_de_antes();

-- El equipo cambia o quita el tipo forzado.
create or replace function trans_settings_tipos_de_antes() returns trigger language plpgsql as $$
begin
  update items i set kinds_before = tipos_juntos(i.kinds_before, viaje_tipos(i.subcategory_id, b.subcategory_ids, old.kind_override))
    from businesses b where b.id = old.business_id and b.category_id = 'NEG-TRANS' and i.business_id = b.id and i.module = 'svc'
     and not (viaje_tipos(i.subcategory_id, b.subcategory_ids, old.kind_override) <@ i.kinds_before);
  return null;
end $$;
drop trigger if exists trans_settings_tipos_de_antes on trans_settings;
create trigger trans_settings_tipos_de_antes after update of kind_override on trans_settings for each row
  when (new.kind_override is distinct from old.kind_override) execute function trans_settings_tipos_de_antes();

create or replace function viaje_clases_hoy(p_item bigint, p_from text default null, p_to text default null) returns setof text language sql stable as $$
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

create or replace function viaje_clases_antes(p_item bigint, p_from text default null, p_to text default null) returns setof text language sql stable as $$
  with i as (
    select it.svc_kind as form, it.kinds_before as antes, coalesce(p_from, c.state) as orig, coalesce(p_to, it.svc_attrs->>'st') as dest
      from items it join businesses b on b.id = it.business_id join cities c on c.id = b.city_id where it.id = p_item and it.module = 'svc' and it.kinds_before <> '{}'),
  alcances as (
    select unnest(case when i.dest is null or 'ZZ' in (i.orig, i.dest) then case when i.form = 'caja' then array['dentro', 'entre', 'fuera'] else array['dentro', 'entre'] end
                       when i.dest = 'XX' then array['fuera'] when i.dest = i.orig then array['dentro'] else array['entre'] end) as reach from i),
  pide as (
    select p.license_class
      from i cross join lateral unnest(i.antes) t(kind) cross join alcances a
      left join transport_permits p on p.form = i.form and p.reach = a.reach
       and p.kind = case when exists (select 1 from transport_permits x where x.kind = t.kind and x.form = i.form) then t.kind else '*' end
     where exists (select 1 from transport_permits x where x.form = i.form and x.kind in (t.kind, '*')))
  select distinct coalesce(license_class, 'sin_regla') from pide where license_class is null or license_class not in ('ninguna', 'por_telefono')
$$;

create or replace function viaje_clases(p_item bigint, p_from text default null, p_to text default null) returns setof text language plpgsql stable as $$
begin
  return query select h.k from viaje_clases_hoy(p_item, p_from, p_to) h(k);
  -- Casi ningún servicio ha cambiado de tipo: los demás no pagan la segunda consulta.
  if exists (select 1 from items i where i.id = p_item and i.kinds_before <> '{}') then
    return query select a.k from viaje_clases_antes(p_item, p_from, p_to) a(k) where a.k not in (select viaje_clases_hoy(p_item, p_from, p_to));
  end if;
end $$;

create or replace function viaje_por_revisar(p_item bigint) returns boolean language sql stable as $$
  select exists (select 1 from items i cross join lateral viaje_clases_antes(i.id) k(clase)
                  where i.id = p_item and i.kinds_before <> '{}' and not permiso_vigente(i.business_id, k.clase) and k.clase not in (select viaje_clases_hoy(i.id)))
$$;

select tolatino_privilegios();

commit;
