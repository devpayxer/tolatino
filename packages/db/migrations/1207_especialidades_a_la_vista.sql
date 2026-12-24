-- 1207 · 24 dic · S-106 (permisos). Las especialidades a la vista de un negocio: la misma regla que sus artículos, en un solo sitio.
--   · subcategorias_a_la_vista(negocio): sus subcategorías, en su orden, que no tienen control o que su control le permite. Es la regla de la subcategoría de articulo_permitido
--     (0570): la licencia vigente ese día, lo de abogado no lo cumple ninguna licencia, y lo de antes del control sigue mientras dure su plazo. La llama SUBS_A_LA_VISTA
--     (apps/web/lib/visible-publico.ts), y solo para el negocio con alguna subcategoría con control. Está escrita aparte, y no llamando a articulo_permitido, por velocidad: con
--     1,000 negocios con control, 1.3 s contra centésimas (permiso_vigente como expresión suelta guarda su plan). Que digan lo mismo lo comprueban la prueba
--     especialidades-a-la-vista y el guardián especialidadesALaVista.
--   · documento_a_la_vista(negocio): su documento de Buscar con esas especialidades. El guardado (businesses_search_doc) sigue igual y con su índice; una licencia que se verifica
--     o que vence cuenta en la siguiente búsqueda, sin recalcular nada.
--   · filtros_a_la_vista(negocio): sus etiquetas (filter_values) sin las que solo le da una especialidad que no está a la vista. Se decide al leer: una licencia vence sin que nadie
--     escriba la fila. No repite la lista: filtros_derivados se calcula con todas y con las que están a la vista, y sale la diferencia; así, la que tiene por otra vía (su zona, su
--     garantía) se queda. Las tres que derivan los motores (Autos, Iglesias y Bienes Raíces) van aquí con su otra vía. La llama FILTROS_A_LA_VISTA (lib/visible-publico.ts).
--   · businesses.subcategory_since: desde cuándo tiene cada especialidad que se le puso DESPUÉS de crearse (la que no está aquí, desde que se creó el negocio). Es la fecha que se
--     compara con la del control. La pone la base. Fusionar y separar no son del negocio: la especialidad nueva hereda la fecha de la que sustituye.
--
-- compatible: una columna con valor de fábrica y cuatro funciones nuevas; no cambia ninguna que ya exista. La app anterior no las lee.
-- Vuelta atrás: quitar el disparador businesses_subcategory_since. La columna y las funciones pueden quedarse.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

alter table businesses add column if not exists subcategory_since jsonb not null default '{}'::jsonb;
comment on column businesses.subcategory_since is 'Desde cuándo tiene cada subcategoría puesta después de crearse {id: fecha}; la que no está, desde created_at. La pone la base (1207).';

create or replace function businesses_subcategory_since() returns trigger language plpgsql set search_path = public, pg_temp as $$
declare nuevas text[]; quitadas text[]; x text;
begin
  nuevas := array(select u from unnest(new.subcategory_ids) u where not (u = any (old.subcategory_ids)));
  quitadas := array(select u from unnest(old.subcategory_ids) u where not (u = any (new.subcategory_ids)));
  new.subcategory_since := old.subcategory_since;
  foreach x in array nuevas loop
    if coalesce(current_setting('tolatino.solo_doc', true), '') <> 'on' then
      new.subcategory_since := new.subcategory_since || jsonb_build_object(x, now());
    elsif cardinality(quitadas) > 0 then -- un cambio del catálogo (Fusionar y Separar)
      new.subcategory_since := (new.subcategory_since - x) || case when old.subcategory_since ? quitadas[1] then jsonb_build_object(x, old.subcategory_since->quitadas[1]) else '{}'::jsonb end;
    end if;
  end loop;
  return new;
end $$;
drop trigger if exists businesses_subcategory_since on businesses;
create trigger businesses_subcategory_since before update of subcategory_ids, subcategory_since on businesses for each row
  when (old.subcategory_ids is distinct from new.subcategory_ids or old.subcategory_since is distinct from new.subcategory_since) execute function businesses_subcategory_since();

create or replace function subcategorias_a_la_vista(p_business text) returns text[] language plpgsql stable set search_path = public, pg_temp set plan_cache_mode = force_generic_plan as $$
declare r record; v text[] := '{}';
begin
  for r in
    select u.id, k.control, k.license_need,
           coalesce(coalesce((b.subcategory_since->>u.id)::timestamptz, b.created_at) < k.control_at, false) and (k.control_grace_until is null or now() < k.control_grace_until) as plazo
      from businesses b cross join lateral unnest(b.subcategory_ids) with ordinality u(id, n) left join subcategorias_controladas k on k.subcategory_id = u.id
     where b.id = p_business order by u.n
  loop
    if r.control is null or r.plazo then v := v || r.id;
    elsif r.control = 'permiso' and permiso_vigente(p_business, r.license_need, now()) then v := v || r.id;
    end if;
  end loop;
  return v;
end $$;

create or replace function documento_a_la_vista(p_business text) returns tsvector language plpgsql stable set search_path = public, pg_temp set plan_cache_mode = force_generic_plan as $$
begin
  -- Con todas a la vista, el guardado tal cual: rehacerlo cambia el orden de Buscar sin que nada se oculte.
  return (select case when b.subcategory_ids <@ v.subs then b.search_doc else ts_filter(b.search_doc, '{a,c,d}')
      || setweight(to_tsvector('simple', unaccent(coalesce((select string_agg((s.name->>'es') || ' ' || (s.name->>'en'), ' ') from subcategories s where s.id = any (v.subs) and s.status = 'on'), ''))), 'B')
      || setweight(to_tsvector('simple', unaccent(coalesce((select concat_ws(' ', c.name->>'es', c.name->>'en', c.short->>'es', c.short->>'en') from categories c where c.id = b.category_id), ''))), 'B') end
      from businesses b cross join lateral (select subcategorias_a_la_vista(b.id) as subs) v where b.id = p_business);
end $$;

create or replace function filtros_a_la_vista(p_business text) returns text[] language plpgsql stable set search_path = public, pg_temp set plan_cache_mode = force_generic_plan as $$
declare b businesses; todas text[]; vista text[]; ocultas text[]; quita text[]; tipo text; tipo_v text; d record;
begin
  select * into b from businesses where id = p_business;
  vista := subcategorias_a_la_vista(p_business);
  if b.subcategory_ids <@ vista then return b.filter_values; end if;
  ocultas := array(select u from unnest(b.subcategory_ids) u where not (u = any (vista)));
  tipo := tipo_negocio(b.category_id, b.subcategory_ids); tipo_v := tipo_negocio(b.category_id, vista);
  todas := filtros_derivados(b);
  b.subcategory_ids := vista;
  quita := array(select x from unnest(todas) x except select x from unnest(filtros_derivados(b)) x);
  -- El tipo de negocio también sale de sus especialidades: el de todas y el de las que están a la vista (el que fuerza su herramienta, kind_override, va primero en los dos).
  -- Autos (lib/autos.ts): «sin crédito», «enganche bajo» y «reporta al buró» salen del tipo «compre aquí, pague aquí»; las dos primeras, además, de su herramienta.
  if b.category_id = 'NEG-DEALER' then
    select s.no_credit, s.itin and s.itin_down_cents <= 150000 as itin, s.kind_override as ov into d from dealer_settings s where s.business_id = b.id;
    tipo := coalesce(d.ov, tipo); tipo_v := coalesce(d.ov, tipo_v);
    if tipo = 'bhph' and tipo_v is distinct from 'bhph' then
      quita := quita || 'reporta'::text;
      if d.itin is not true then quita := quita || 'enganche'::text; end if;
    end if;
    if (tipo = 'bhph' or ocultas && array['NEG-DEALER-05']) and tipo_v is distinct from 'bhph' and not (vista && array['NEG-DEALER-05']) and d.no_credit is not true then quita := quita || 'sincredito'::text; end if;
  end if;
  -- Iglesias (lib/fe.ts): «repatriación» también sale de un servicio suyo que está a la venta.
  if ocultas && array['NEG-FE-32'] and not exists (select 1 from items i where i.business_id = b.id and i.module = 'svc' and i.removed_at is null and not i.is_extra and i.sell and i.status = 'live'
      and i.name->>'es' ~* '^repatriaci' and articulo_permitido(b.id, i.template_id, i.subcategory_id, i.created_at)) then quita := quita || 'repatria'::text; end if;
  -- Bienes Raíces (lib/inmuebles.ts): «primera casa» sale de cualquiera de las dos.
  if ocultas && array['NEG-INMUEBLE-21', 'NEG-INMUEBLE-24'] and not (vista && array['NEG-INMUEBLE-21', 'NEG-INMUEBLE-24']) then quita := quita || 'primera'::text; end if;
  --   «Comprar» y «sin comisión» salen del tipo o de una propiedad en venta; «gratis», del tipo.
  if b.category_id = 'NEG-INMUEBLE' then
    select s.kind_override as ov into d from inm_settings s where s.business_id = b.id;
    tipo := coalesce(d.ov, tipo); tipo_v := coalesce(d.ov, tipo_v);
    if tipo = 'derechos' and tipo_v is distinct from 'derechos' then quita := quita || 'gratis'::text; end if;
    if tipo in ('venta', 'hipo') and tipo_v is distinct from tipo and not exists (select 1 from property_listings p join items i on i.id = p.item_id where p.business_id = b.id and i.svc_kind = 'venta'
        and p.status in ('available', 'pending') and p.senior_status in ('none', 'ok') and i.status = 'live' and i.removed_at is null and articulo_permitido(b.id, i.template_id, i.subcategory_id, i.created_at)) then
      if coalesce(tipo_v, '') not in ('venta', 'hipo') then quita := quita || 'comprar'::text; end if;
      if coalesce(tipo_v, '') <> 'venta' then quita := quita || 'nocom'::text; end if;
    end if;
    -- «Sin seguro social» sin viviendas publicadas sale del tipo (renta o cuartos); con ellas, de una que no lo pide.
    if tipo in ('rent', 'cuarto') and coalesce(tipo_v, '') not in ('rent', 'cuarto') and not exists (select 1 from property_listings p join items i on i.id = p.item_id where p.business_id = b.id and i.svc_kind = 'renta'
        and p.kind not in ('local', 'oficina', 'bodega', 'cocina', 'salon', 'almacen', 'parqueo') and not p.ssn_required and p.status in ('available', 'pending') and p.senior_status in ('none', 'ok') and i.status = 'live' and i.removed_at is null
        and articulo_permitido(b.id, i.template_id, i.subcategory_id, i.created_at)) then quita := quita || 'sinssn'::text; end if;
  end if;
  -- Deporte (lib/deporte.ts): «sin contrato» es de los que venden membresía (esMembresia, lib/deporte-comun.ts).
  if b.category_id = 'NEG-DEPORTE' then
    select s.kind_override as ov into d from insc_settings s where s.business_id = b.id;
    if coalesce(d.ov, tipo) in ('gym', 'trainer', 'box', 'clase', 'alberca') and coalesce(d.ov, tipo_v, '') not in ('gym', 'trainer', 'box', 'clase', 'alberca') then quita := quita || 'sincontrato'::text; end if;
  end if;
  -- Noche (lib/noche.ts): lo de la puerta no es de quien trabaja por fecha (POR_FECHA, lib/noche-comun.ts).
  if b.category_id = 'NEG-NOCHE' then
    select s.kind_override as ov into d from noche_settings s where s.business_id = b.id;
    if coalesce(d.ov, tipo) not in ('dj', 'promo', 'salon') and coalesce(d.ov, tipo_v) in ('dj', 'promo', 'salon') then quita := quita || array['cover', 'sincover', 'lista', 'fila', 'e18', 'e21', 'vestimenta']; end if;
  end if;
  return array(select x from unnest(b.filter_values) with ordinality u(x, n) where not (x = any (quita)) order by n);
end $$;

-- Columna y funciones nuevas: los privilegios mínimos de la app al día (guardián rolesMinimoPrivilegio).
select tolatino_privilegios();

commit;
