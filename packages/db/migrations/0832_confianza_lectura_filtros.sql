-- 0832 · 23 dic · Hogar H-3: la única lectura pública de la confianza y sus filtros.
--   · confianza_de(negocios, subcategoría): por negocio y clase, 'verificada' (el equipo la revisó en el registro: permiso_vigente), 'declarada' (lo dice el negocio, sin vencer) o
--     'sin'. Solo una licencia o un registro puede salir 'verificada'; seguro, fianza, compensación laboral y antecedentes nunca. No devuelve números, montos ni fechas.
--   · filtros_derivados (0479) suma los tres de Hogar: lic, seguro y garantia. Los pone la base; lo que alguien marque a mano se quita.
--   · refrescar_filtros_hogar(): lo que vence no escribe nada, así que el barrido repasa los negocios con algo que venció en los últimos 3 días (por tandas).
-- compatible: funciones y disparadores; la app anterior escribe filter_values igual.
-- Vuelta atrás: la función filtros_derivados de 0479 y drop trigger filtros_derivados_tocar on business_declarations, work_warranties y licenses.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '2min';

create or replace function confianza_de(p_negocios text[], p_sub text default null) returns table (business_id text, class text, tipo text, name jsonb, estado text) language sql stable as $$
  select b.id, k.key, k.tipo, k.name,
         case when k.tipo in ('licencia', 'registro') and permiso_vigente(b.id, k.key) then 'verificada'
              when exists (select 1 from negocios_que_declaran(array[b.id], k.key)) then 'declarada' else 'sin' end
    from businesses b
    join trust_classes k on exists (select 1 from trust_class_subs s where s.class = k.key and s.subcategory_id = any (case when p_sub is null then b.subcategory_ids else array[p_sub] end))
   where b.id = any (p_negocios) and b.category_id = 'NEG-HOGAR'
   order by b.id, k.sort
$$;

create or replace function filtros_derivados(b businesses) returns text[] language plpgsql stable as $$
declare
  quita text[] := array['y10'];
  pone text[] := '{}';
  d record;
  t record;
  fv text[];
begin
  if b.founded_year is not null and b.founded_year <= extract(year from now())::int - 10 then pone := pone || 'y10'::text; end if;
  if b.category_id = 'NEG-FOOD' then
    select ds.delivery, ds.pickup, ds.pay_card into d from delivery_settings ds where ds.business_id = b.id;
    -- Solo si recibe pedidos por la app: otras acciones (repartidores, envíos) crean la fila con sus valores por defecto sin que el negocio configure
    -- su Entrega; sin Pedidos, queda lo del alta (revisión del 17 dic).
    if found and 'pedidos' = any(b.modules_on) then
      quita := quita || array['delivery', 'pickup', 'online'];
      if d.delivery then pone := pone || 'delivery'::text; end if;
      if d.pickup then pone := pone || 'pickup'::text; end if;
      if d.pay_card and 'pedidos' = any(b.modules_on) then pone := pone || 'online'::text; end if;
    end if;
    if 'rsv' = any(b.modules_on) then pone := pone || 'dinein'::text; end if;
    quita := quita || 'catering'::text;
    if b.subcategory_ids && array['NEG-FOOD-05'] then pone := pone || 'catering'::text; end if;
    if exists (select 1 from business_hours h where h.business_id = b.id and coalesce(h.module, '') = '') then
      quita := quita || array['noche', 'desayuno'];
      if exists (select 1 from business_hours h, jsonb_array_elements(h.ranges) r where h.business_id = b.id and coalesce(h.module, '') = '' and h.open
                  and ((r->>1) > '22:00' or (r->>1) <= (r->>0))) then pone := pone || 'noche'::text; end if;
      if exists (select 1 from business_hours h, jsonb_array_elements(h.ranges) r where h.business_id = b.id and coalesce(h.module, '') = '' and h.open
                  and (r->>0) < '09:00') then pone := pone || 'desayuno'::text; end if;
    end if;
  elsif b.category_id = 'NEG-BELL' then
    quita := quita || array['domicilio', 'kids'];
    if coalesce(b.service_radius_mi, 0) > 0 or b.subcategory_ids && array['NEG-BELL-02', 'NEG-BELL-40'] then pone := pone || 'domicilio'::text; end if;
    if b.subcategory_ids && array['NEG-BELL-03'] then pone := pone || 'kids'::text; end if;
    if 'citas' = any(b.modules_on) or exists (select 1 from booking_policies p where p.business_id = b.id) then
      quita := quita || array['cita', 'online', 'deposit'];
      if 'citas' = any(b.modules_on) then
        pone := pone || 'cita'::text;
        if exists (select 1 from stripe_accounts sa where sa.business_id = b.id and sa.charges_enabled) then pone := pone || 'online'::text; end if;
        if coalesce((select p.deposit_cents from booking_policies p where p.business_id = b.id), 0) > 0 then pone := pone || 'deposit'::text; end if;
      end if;
    end if;
  elsif b.category_id in ('NEG-AUTO', 'NEG-HOGAR') then
    select ts.same_day_cutoff_h as cut into t from trade_settings ts where ts.business_id = b.id;
    if found then
      if b.category_id = 'NEG-AUTO' then quita := quita || 'sameday'::text; end if;
      if t.cut is not null then pone := pone || 'sameday'::text; end if;
    end if;
    if b.category_id = 'NEG-HOGAR' then
      -- Hogar H-3: nadie se los pone a mano. 'lic' = licencia o registro VERIFICADO por el equipo (lo declarado no cuenta); 'seguro' = declarado y sin vencer; 'garantia' = escrita.
      quita := quita || array['lic', 'seguro', 'garantia'];
      if exists (select 1 from trust_class_subs s join trust_classes k on k.key = s.class and k.tipo in ('licencia', 'registro')
                  where s.subcategory_id = any (b.subcategory_ids) and permiso_vigente(b.id, k.key)) then pone := pone || 'lic'::text; end if;
      if exists (select 1 from negocios_que_declaran(array[b.id], 'seguro_responsabilidad')) then pone := pone || 'seguro'::text; end if;
      if exists (select 1 from work_warranties w where w.business_id = b.id and w.status = 'on' and w.months > 0 and (w.subcategory_id is null or w.subcategory_id = any (b.subcategory_ids)))
        then pone := pone || 'garantia'::text; end if;
    end if;
  end if;
  -- Lo que queda, en su orden (sin cambios de más), y lo que falta al final.
  fv := array(select x from unnest(coalesce(b.filter_values, '{}'::text[])) with ordinality u(x, i) where not (x = any(quita)) or x = any(pone) order by i);
  return fv || array(select p from unnest(pone) p where not (p = any(fv)));
end
$$;

alter function filtros_derivados(businesses) security definer set search_path = public, pg_temp;
revoke execute on function filtros_derivados(businesses) from public;
grant execute on function filtros_derivados(businesses) to tolatino_app;

drop trigger if exists filtros_derivados_tocar on business_declarations;
create trigger filtros_derivados_tocar after insert or update of status, expires_on, state, class on business_declarations for each row execute function filtros_derivados_tocar();
drop trigger if exists filtros_derivados_tocar on work_warranties;
create trigger filtros_derivados_tocar after insert or update of status, months, subcategory_id on work_warranties for each row execute function filtros_derivados_tocar();
drop trigger if exists filtros_derivados_tocar on licenses;
create trigger filtros_derivados_tocar after insert or delete or update of status, expires_on, kind, state on licenses for each row execute function filtros_derivados_tocar();

create index if not exists licenses_vence_idx on licenses (expires_on) where expires_on is not null;
create or replace function refrescar_filtros_hogar(p_tope int default 200) returns int language sql as $$
  with c as (select d.business_id as id from business_declarations d where d.status = 'on' and d.expires_on between current_date - 3 and current_date
             union select l.business_id from licenses l join businesses x on x.id = l.business_id and x.category_id = 'NEG-HOGAR' where l.expires_on between current_date - 3 and current_date),
       v as (select b.id from businesses b join c on c.id = b.id where b.category_id = 'NEG-HOGAR' and b.filter_values is distinct from filtros_derivados(b) limit p_tope),
       u as (update businesses b set filter_values = b.filter_values from v where b.id = v.id returning 1)
  select count(*)::int from u
$$;

select tolatino_privilegios();
commit;
