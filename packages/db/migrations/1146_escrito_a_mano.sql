-- 1146 · Lo que un negocio escribe a mano («Agregar otro» en el alta, un servicio, plato, producto o artículo de renta en el panel) se compara con el catálogo aprobado (letra IX).
-- Plan: docs/diseno/plan/escrito-a-mano.md. Si dice EXACTAMENTE algo que el catálogo tiene en «abogado», en permiso o con la marca «licencia» (su nombre o sus palabras de la calle, ES o EN) y el
-- negocio no tiene lo que pide, se guarda oculto y lo mira una persona (cola «mano»). Si solo se parece, sale como siempre y queda marcado para mirarlo. Ante la duda, nunca se frena.
-- (1) frase_limpia y catalogo_frases: las frases del catálogo ya normalizadas, al día por disparador. (2) catalogo_solo_suya: lo que está frenado por CÓMO se vende (consignación, renta de herramienta,
-- a domicilio) o cuyo nombre no dice nada fuera de su especialidad: solo cuenta para quien la eligió. (3) escrito_a_mano(): la decisión, UNA para el alta y el panel. (4) item_text_reviews: qué se
-- encontró y qué se decidió; lo aprobado no se vuelve a preguntar. (5) la cola, su plazo, quién la ve y los avisos al dueño.
-- compatible: solo suma tablas, funciones, una cola y plantillas; nada de lo publicado cambia. Idempotente.
begin;
set local lock_timeout = '5s';

-- Minúsculas, sin acentos ni signos, sin artículos ni «(copia)», y singular y plural iguales (destape y destapes, flor y flores).
create or replace function frase_limpia(t text) returns text language sql immutable parallel safe set search_path = pg_catalog as $$
  select coalesce(string_agg(case when length(w) > 3 then regexp_replace(regexp_replace(w, '([^s])s$', '\1'), '(...)e$', '\1') else w end, ' ' order by n), '')
    from regexp_split_to_table(regexp_replace(translate(lower(regexp_replace(coalesce(t, ''), '\(copia\)', ' ', 'gi')), 'áàäâãéèëêíìïîóòöôõúùüûñç', 'aaaaaeeeeiiiiooooouuuunc'), '[^a-z0-9]+', ' ', 'g'), ' ') with ordinality x(w, n)
   where w <> '' and w not in ('de','del','la','el','los','las','un','una','unos','unas','y','o','a','al','en','con','para','por','tu','su','mi','the','of','for','and','or','an','to','in','with','your','my') $$;

create table if not exists catalogo_frases (
  template_id    bigint not null references service_templates (id),
  subcategory_id text not null references subcategories (id),
  category_id    text not null references categories (id),
  frase          text not null check (frase <> ''),
  de_nombre      boolean not null, -- su nombre; si no, una de sus palabras de la calle (alias)
  primary key (template_id, frase)
);
create index if not exists catalogo_frases_frase_idx on catalogo_frases (frase);
create index if not exists catalogo_frases_cat_idx on catalogo_frases (category_id, frase);

create or replace function catalogo_frases_al_dia() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  delete from catalogo_frases where template_id = new.id; -- derivado: se vuelve a escribir entero
  insert into catalogo_frases (template_id, subcategory_id, category_id, frase, de_nombre)
  select new.id, new.subcategory_id, s.category_id, x.f, bool_or(x.nom)
    from subcategories s, (select frase_limpia(new.name->>'es') as f, true as nom union all select frase_limpia(new.name->>'en'), true union all select frase_limpia(a), false from unnest(new.alias) a) x
   where s.id = new.subcategory_id and x.f <> '' group by s.category_id, x.f;
  return null;
end $$;
drop trigger if exists service_templates_frases on service_templates;
create trigger service_templates_frases after insert or update of name, alias, subcategory_id on service_templates for each row execute function catalogo_frases_al_dia();
insert into catalogo_frases (template_id, subcategory_id, category_id, frase, de_nombre)
select t.id, t.subcategory_id, s.category_id, x.f, bool_or(x.nom)
  from service_templates t join subcategories s on s.id = t.subcategory_id
 cross join lateral (select frase_limpia(t.name->>'es') as f, true as nom union all select frase_limpia(t.name->>'en'), true union all select frase_limpia(a), false from unnest(t.alias) a) x
 where x.f <> '' group by 1, 2, 3, 4 on conflict (template_id, frase) do nothing;

create table if not exists catalogo_solo_suya (
  subcategory_id text not null references subcategories (id),
  key            text not null, -- la clave de su plantilla, o '*' para toda la subcategoría
  primary key (subcategory_id, key)
);
insert into catalogo_solo_suya (subcategory_id, key)
select s.id, '*' from subcategories s where s.id in ('NEG-TIENDA-18', 'NEG-TIENDA-44', 'NEG-BELL-40') on conflict do nothing;
insert into catalogo_solo_suya (subcategory_id, key)
select t.subcategory_id, t.key from service_templates t
 where (t.subcategory_id, t.name->>'es') in (('NEG-PRO-15','Cargo por distancia'),('NEG-BELL-33','Prueba de parche'),('NEG-BELL-33','Revisión entre sesiones'),('NEG-BELL-36','Consulta de seguimiento'),
   ('NEG-MERC-24','Kit de inicio'),('NEG-MERC-24','Baterías recargables'),('NEG-MERC-24','Cartuchos de repuesto'),('NEG-MERC-24','Tanque de repuesto'),('NEG-MERC-23','Encendedores'),
   ('NEG-PRO-01','Revisión de tus documentos'),('NEG-PRO-02','Copias y escaneo de documentos'),('NEG-PRO-02','Fotos tamaño pasaporte'),('NEG-PRO-07','Consulta confidencial'),('NEG-PRO-04','Asesoría por hora'),
   ('NEG-PRO-36','Revisión de documentos'),('NEG-FIESTA-52','Parada adicional'),('NEG-FIESTA-52','Alfombra roja a la llegada'),('NEG-FIESTA-52','Recorrido de fotos · 2 horas'),('NEG-FIESTA-25','Hora extra'),('NEG-FIESTA-27','Hora extra'))
on conflict do nothing;

-- El control de una plantilla PARA este negocio: con el permiso vigente que pide, o con una licencia vigente si solo lleva la marca, es normal.
-- No son licencias: los seguros, la exención 501(c)(3) y el registro de contratista de PA (0833: «es un registro, no una licencia»).
create or replace function control_para(p_business text, p_template bigint) returns text language sql stable set search_path = public, pg_temp as $$
  select case when t.control = 'abogado' then 'abogado'
              when t.control = 'permiso' then case when permiso_vigente(p_business, t.license_need) then 'normal' else 'permiso' end
              when 'licencia' = any(t.marks) then case when exists (select 1 from licenses l join license_kinds k on k.key = l.kind where l.business_id = p_business and l.status = 'valid' and l.member_id is null and not k.alcohol and k.key not like 'seguro%' and k.key not in ('irs_501c3', 'pa_hic')
                                                                       and licencia_vale(l.id)) then 'normal' else 'licencia' end
              else 'normal' end
    from service_templates t where t.id = p_template $$;

-- ¿Qué puede hacer el dueño para soltarlo? 'licor' (su licencia de licor), 'subir' (una licencia que «Tus licencias» le acepta a él: permisos-negocio.ts › licenciaAdmitida) o 'nada' (la mira el equipo).
create or replace function control_camino(p_business text, p_template bigint) returns text language sql stable set search_path = public, pg_temp as $$
  select case when t.control = 'abogado' then 'nada'
              when t.control = 'permiso' then coalesce((select case when bool_or(k.alcohol) then 'licor'
                                                                     when bool_or(exists (select 1 from license_kind_categories x where x.kind = r.kind and x.category_id = b.category_id))
                                                                       or (t.subcategory_id = any(b.subcategory_ids) and (select g.catalog_on from categories g where g.id = b.category_id)) then 'subir'
                                                                     else 'nada' end from license_rules r join license_kinds k on k.key = r.kind
                                                         where r.license_class = t.license_need and r.status = 'on' and r.scope in ('US', c.state) having count(*) > 0), 'nada')
              when exists (select 1 from license_kind_categories x join license_kinds k on k.key = x.kind where x.category_id = b.category_id and not k.alcohol and k.key not like 'seguro%' and k.key not in ('irs_501c3', 'pa_hic')) then 'subir'
              else 'nada' end
    from service_templates t, businesses b join cities c on c.id = b.city_id where t.id = p_template and b.id = p_business $$;

/* Qué dice lo escrito. Sin fila = nada que mirar. grado: 'claro' (se guarda oculto) o 'duda' (sale y se marca).
   Siempre: con la marca «licencia» en una categoría donde todavía no se puede subir ninguna → duda (no se le pide algo que no puede hacer).
   1. Igual a algo de SUS especialidades: controlado → claro (una sola palabra de la calle → duda); si también lo tiene en normal → duda; solo normal → nada.
   2. Igual a algo de su categoría: si ahí existe en normal → nada (si el normal solo coincide por una palabra de la calle y el controlado por su nombre → duda);
      controlado → claro (una sola palabra de la calle → duda).
   3. Igual a algo de otra categoría, en abogado o permiso y sin ningún normal igual → duda.
   4. Lo contiene (en el nombre; o en la descripción, solo abogado y permiso) → duda, si esa frase no sale dentro de ningún nombre normal de su categoría. */
create or replace function escrito_a_mano(p_business text, p_es text, p_en text, p_descr text default '') returns table (grado text, template_id bigint, control text)
language plpgsql stable set search_path = public, pg_temp as $$
#variable_conflict use_column
declare n text[]; cat text; subs text[]; d text; x record; k text; espera boolean;
begin
  select b.category_id, coalesce(b.subcategory_ids, '{}') into cat, subs from businesses b where b.id = p_business;
  n := array(select distinct f from unnest(array[frase_limpia(p_es), frase_limpia(p_en)]) f where f <> '');
  if cat is null or n = '{}' then return; end if;
  select bool_or(e.suya and e.c <> 'normal') as suya_ret, bool_or(e.suya and e.c <> 'normal' and (e.nom or e.f like '% %')) as suya_claro, bool_or(e.suya and e.c = 'normal') as suya_ok,
         bool_or(e.cat and e.c = 'normal') as cat_ok, bool_or(e.cat and e.c = 'normal' and e.nom) as cat_ok_nom, bool_or(e.cat and e.c <> 'normal' and not e.sola and e.nom) as cat_ret_nom, bool_or(e.cat and e.c <> 'normal' and not e.sola) as cat_ret, bool_or(e.cat and e.c <> 'normal' and not e.sola and (e.nom or e.f like '% %')) as cat_claro,
         bool_or(e.c = 'normal') as hay_ok, bool_or(not e.cat and e.c in ('abogado', 'permiso') and not e.sola and (e.f like '% %' or (e.nom and length(e.f) >= 7))) as otra_ret,
         (array_agg(e.id order by (e.c = 'normal'), (e.sola and not e.suya), not e.suya, not e.cat, array_position(array['abogado', 'permiso', 'licencia'], e.c), e.id))[1] as id
    into x from (select f.template_id as id, f.frase as f, f.de_nombre as nom, control_para(p_business, f.template_id) as c, f.subcategory_id = any(subs) as suya, f.category_id = cat as cat,
                        exists (select 1 from catalogo_solo_suya s join service_templates t on t.id = f.template_id where s.subcategory_id = f.subcategory_id and s.key in ('*', t.key)) as sola
                   from catalogo_frases f where f.frase = any(n)) e;
  k := control_para(p_business, x.id); espera := k = 'licencia' and control_camino(p_business, x.id) = 'nada';
  if x.suya_ret then return query select case when x.suya_claro and not x.suya_ok and not espera then 'claro' else 'duda' end, x.id, k; return; end if;
  if x.suya_ok or (x.cat_ok and (x.cat_ok_nom or not x.cat_ret_nom)) then return; end if;
  if x.cat_ok then return query select 'duda'::text, x.id, control_para(p_business, x.id); return; end if;
  if x.cat_ret then return query select case when x.cat_claro and not espera then 'claro' else 'duda' end, x.id, k; return; end if;
  if x.otra_ret and not x.hay_ok then return query select 'duda'::text, x.id, control_para(p_business, x.id); return; end if;
  d := frase_limpia(p_descr);
  return query
    select 'duda'::text, z.id, z.c from (
      select f.template_id as id, f.frase as f, control_para(p_business, f.template_id) as c, exists (select 1 from unnest(n) w where ' ' || w || ' ' like '% ' || f.frase || ' %') as en_nombre
        from catalogo_frases f join service_templates t on t.id = f.template_id
       where f.category_id = cat and (t.control <> 'normal' or 'licencia' = any(t.marks)) and (f.frase like '% %' or (length(f.frase) >= 7 and t.control <> 'normal'))
         and (exists (select 1 from unnest(n) w where ' ' || w || ' ' like '% ' || f.frase || ' %') or (t.control <> 'normal' and f.frase like '% %' and ' ' || d || ' ' like '% ' || f.frase || ' %'))
         and (f.subcategory_id = any(subs) or not exists (select 1 from catalogo_solo_suya s where s.subcategory_id = f.subcategory_id and s.key in ('*', t.key)))
         and not exists (select 1 from catalogo_frases g join service_templates u on u.id = g.template_id
                          where g.category_id = cat and u.control = 'normal' and not ('licencia' = any(u.marks)) and ' ' || g.frase || ' ' like '% ' || f.frase || ' %')) z
     where z.c <> 'normal' order by not z.en_nombre, array_position(array['abogado', 'permiso', 'licencia'], z.c), length(z.f) desc, z.id limit 1;
end $$;

create table if not exists item_text_reviews (
  id          bigint generated always as identity primary key,
  item_id     bigint not null references items (id),
  business_id text not null references businesses (id),
  city_id     text not null references cities (id),
  frase       text not null,                                   -- lo que se comparó: el nombre en español y en inglés, normalizados
  template_id bigint not null references service_templates (id), -- con qué del catálogo
  control     text not null check (control in ('abogado', 'permiso', 'licencia')),
  grado       text not null check (grado in ('claro', 'duda')),
  estado      text not null default 'abierta' check (estado in ('abierta', 'ok', 'no', 'cambiada')),
  created_at  timestamptz not null default now(),
  closed_at   timestamptz,
  check ((estado = 'abierta') = (closed_at is null))
);
create unique index if not exists item_text_reviews_abierta on item_text_reviews (item_id) where estado = 'abierta';
create index if not exists item_text_reviews_negocio_idx on item_text_reviews (business_id, frase);

create or replace function pg_temp.ampliar_check(t regclass, nombre text, valores text[]) returns void language plpgsql as $$
declare d text; v text; nuevo text := '';
begin
  select pg_get_constraintdef(oid) into d from pg_constraint where conname = nombre and conrelid = t;
  if d is null then return; end if;
  foreach v in array valores loop
    if position(quote_literal(v) in d) = 0 then nuevo := nuevo || quote_literal(v) || '::text, '; end if;
  end loop;
  if nuevo = '' then return; end if;
  execute format('alter table %s drop constraint %I', t, nombre);
  execute format('alter table %s add constraint %I %s', t, nombre, replace(d, 'ARRAY[', 'ARRAY[' || nuevo));
end $$;
do $$ begin perform pg_temp.ampliar_check('queue_items', 'queue_items_queue_check', array['mano']); end $$;
-- El caso va con subject_kind 'listing' (algo que el negocio publica; subject_id = items.id), que caso_partes ya conoce: su negocio es el del caso.
insert into queue_roles (queue, role, allowed) values
  ('mano', 'admin', true), ('mano', 'verificador', true), ('mano', 'lectura', true), ('mano', 'soporte', false), ('mano', 'moderador', false), ('mano', 'ciudad', false), ('mano', 'finanzas', false)
on conflict (queue, role) do nothing;
insert into config_keys (key, min, max, def, unit, section, label, help, editable, bloqueo, edit_in, sort) values
  ('cola_sla_mano', 1, 720, 48, '{"es":"horas","en":"hours"}', 'colas', '{"es":"Plazo · Escrito a mano","en":"Deadline · Typed by the business"}', null, true, null, null, 1136)
on conflict (key) do nothing;
insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, title, body) values
  ('biz_mano_espera', 'biz', null, false, 'nunca', true, false, '{"es":"Falta revisar algo de lo que vendes","en":"One of your items needs a review"}',
   '{"es":"{item} se guardó oculto: pide una licencia, un permiso o una revisión legal. Abre para ver cómo seguir.","en":"{item} was saved hidden: it needs a license, a permit or a legal review. Open to see what’s next."}'),
  ('biz_mano_ok', 'biz', null, false, 'nunca', true, false, '{"es":"Revisado: ya no está oculto","en":"Reviewed: no longer hidden"}',
   '{"es":"Revisamos {item} y ya no está oculto. Si tiene precio y está visible, sale en tu página.","en":"We reviewed {item} and it is no longer hidden. If it has a price and is set to show, it is on your page."}'),
  ('biz_mano_no', 'biz', null, false, 'nunca', true, false, '{"es":"No sale en tu página","en":"Not shown on your page"}',
   '{"es":"{item} queda oculto: {motivo} Si es otra cosa, agrégalo con su nombre.","en":"{item} stays hidden: {motivo} If it is something else, add it with its own name."}')
on conflict (key) do nothing;
revoke execute on function catalogo_frases_al_dia() from public;
select tolatino_privilegios();
commit;
