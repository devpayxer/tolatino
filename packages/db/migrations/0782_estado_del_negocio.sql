-- 0782 · 23 dic · Carril PAÍS (DG; docs/diseno/plan/todo-el-pais.md §9; dinero). El estado de un negocio es un dato, y el impuesto por clase lo usa:
--   · businesses.state: el de su dirección COMPROBADA. Nulo = el de su ciudad. Decide impuestos y permisos: solo lo escribe el servidor con el estado que da la dirección ubicada
--     (direccionGuardar y el alta), o el equipo; nunca un texto del dueño (guardián estadoDelNegocio).
--   · estado_negocio(negocio): la ÚNICA cuenta: el suyo o el de su ciudad. La leen el impuesto, los permisos (la migración que redefine permiso_vigente y articulo_en_estado juntas) y los interruptores por estado (0787).
--   · tasa_articulo_o_nula(artículo, ciudad): la ciudad que se pide es la del negocio o la del destino de un envío. En la del negocio manda el estado del negocio: si no es el de su
--     ciudad, la regla de esa ciudad no vale y cuenta la de su estado; sin ella no hay tasa (nunca la de otro estado). En la del destino, el estado de esa ciudad, como siempre.
--     «Manda la dirección del negocio» está por confirmar por el contador.
--
-- compatible: columna y función nuevas; la cambiada conserva su firma y da lo mismo mientras el estado del negocio sea el de su ciudad (hoy, todos).
-- Vuelta atrás: tasa_articulo_o_nula a la 0572; la columna puede quedarse. Repetible.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '2min';

alter table businesses add column if not exists state text;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'businesses_state_check') then
    alter table businesses add constraint businesses_state_check check (state ~ '^[A-Z]{2}$') not valid;
  end if;
end $$;
alter table businesses validate constraint businesses_state_check;

-- Los que están en otro estado que su ciudad son pocos: el equipo los busca por aquí (Super Admin › Planes › Impuestos).
create index if not exists businesses_state_i on businesses (state) where state is not null;

create or replace function estado_negocio(p_business text) returns text language sql stable as $$
  select coalesce(b.state, c.state) from businesses b join cities c on c.id = b.city_id where b.id = p_business
$$;

-- Lo que ya hay: solo donde la dirección está ubicada en el mapa y su código postal dice otro estado que la ciudad.
update businesses b set state = z.st
  from (select x.id, estado_de_zip(substring(x.address from '([0-9]{5})(?:-[0-9]{4})?\s*$')) as st from businesses x where x.state is null and x.geo is not null and x.address ~ '[0-9]{5}(-[0-9]{4})?\s*$') z, cities c
 where z.id = b.id and c.id = b.city_id and z.st is distinct from c.state and z.st is not null;

create or replace function tasa_articulo_o_nula(p_item bigint, p_city text) returns numeric language sql stable as $$
  select case
      when e.clase is null and p.module in ('menu', 'shop') then null
      when e.clase is null then case when i.tax_pct = 0 then 0::numeric when v.st = c.state then round(c.tax_rate * 100, 3) end
      when e.clase = 'exento' then 0::numeric
      else coalesce(
        (select r.rate_pct from tax_class_rules r where v.st = c.state and r.city_id = c.id and r.tax_class = e.clase and r.effective_from <= now() order by r.effective_from desc, r.id desc limit 1),
        (select r.rate_pct from tax_class_rules r where r.state = v.st and r.tax_class = e.clase and r.effective_from <= now() order by r.effective_from desc, r.id desc limit 1))
    end
    from items i join cities c on c.id = p_city left join businesses b on b.id = i.business_id left join service_templates p on p.id = i.template_id
    cross join lateral (select coalesce(i.tax_class, p.tax_class) as clase) e
    cross join lateral (select case when p_city = b.city_id then coalesce(b.state, c.state) else c.state end as st) v
   where i.id = p_item
$$;
grant execute on function estado_negocio(text), tasa_articulo_o_nula(bigint, text) to tolatino_app;

select tolatino_privilegios();

commit;
