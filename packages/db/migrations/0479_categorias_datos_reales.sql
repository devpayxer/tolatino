-- 0479 · 17 dic · Paquete Categorías (C-018 → C-021), pieza 1: los datos de la tarjeta y de los filtros salen de lo que el negocio configura.
-- (1) businesses.price_level: el nivel de precio ($ · $$ · $$$). Lo elige el negocio en su panel (Quiénes somos) con una sugerencia calculada de su
--     menú o servicios; el Super Admin lo ve y lo corrige con motivo (audit_entries, como sus demás correcciones: «negocio.precio»). Nulo = sin indicar.
-- (2) Los filtros que nadie escribía (auditoría del 17 dic) salen de la configuración, en la base, por un disparador: así ninguna escritura (panel,
--     Publica, Super Admin, otro derivador que reescribe filter_values) los deja viejos. filtros_derivados(b) toma lo que el negocio tiene hoy y
--     devuelve sus filter_values con SOLO estas claves recalculadas (las demás se conservan, en su orden):
--       todas          y10       founded_year a 10 años o más del año en curso
--       Comida         delivery, pickup, online   delivery_settings, con Pedidos encendido (sin Pedidos, queda lo del alta)
--                      dinein    módulo de reservaciones de mesa encendido (rsv) — solo suma: nada en el panel dice «no se come aquí»
--                      catering  subcategoría «Catering y banquetes» (NEG-FOOD-05)
--                      noche, desayuno   el horario general (business_hours, módulo ''): algún día abre después de las 10 PM / antes de las 9 AM
--       Belleza        cita, online, deposit       módulo de citas (citas), cobros con tarjeta activos (stripe_accounts) y el depósito de sus reglas
--                                                  (booking_policies); si nunca tocó citas ni sus reglas, queda lo del alta
--                      domicilio  va a la casa del cliente (service_radius_mi) o subcategoría a domicilio (NEG-BELL-02, NEG-BELL-40)
--                      kids       subcategoría «Cortes para niños» (NEG-BELL-03)
--       Auto           sameday   trade_settings.same_day_cutoff_h (si guardó su herramienta)
--       Hogar          sameday   lo mismo, solo suma: el panel de Hogar no tiene ese corte
--     El disparador de businesses recalcula al escribir esas columnas; los de las tablas de configuración tocan el negocio solo si algo cambia.
-- (3) El cálculo inicial para los negocios que ya existen va aparte (0480): aquí el «add column» bloquea businesses y no debe durar más que el DDL.
--
-- compatible: solo agrega (una columna nula, funciones y disparadores); la app anterior no lee price_level y sigue escribiendo filter_values igual.
-- Vuelta atrás: drop trigger businesses_filtros_derivados on businesses; drop trigger filtros_derivados_tocar on delivery_settings, booking_policies,
--   trade_settings, stripe_accounts y business_hours; drop function businesses_filtros_derivados(), filtros_derivados_tocar(), filtros_derivados(businesses);
--   alter table businesses drop column price_level (antes, un despliegue sin lectores). Las etiquetas ya recalculadas quedan (son las correctas).
begin;
set local lock_timeout = '5s';
set local statement_timeout = '2min';

alter table businesses add column if not exists price_level smallint check (price_level between 1 and 3);
comment on column businesses.price_level is 'Nivel de precio 1–3 ($ · $$ · $$$) que elige el negocio en su panel; nulo = sin indicar. El Super Admin lo corrige con motivo (0479).';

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
  end if;
  -- Lo que queda, en su orden (sin cambios de más), y lo que falta al final.
  fv := array(select x from unnest(coalesce(b.filter_values, '{}'::text[])) with ordinality u(x, i) where not (x = any(quita)) or x = any(pone) order by i);
  return fv || array(select p from unnest(pone) p where not (p = any(fv)));
end
$$;

-- Lee la cuenta de cobro (stripe_accounts, con RLS): corre como su dueño, solo devuelve etiquetas públicas y solo la app la ejecuta.
alter function filtros_derivados(businesses) security definer set search_path = public, pg_temp;
revoke execute on function filtros_derivados(businesses) from public;
grant execute on function filtros_derivados(businesses) to tolatino_app;

create or replace function businesses_filtros_derivados() returns trigger language plpgsql as $$
begin
  new.filter_values := filtros_derivados(new);
  return new;
end
$$;
drop trigger if exists businesses_filtros_derivados on businesses;
create trigger businesses_filtros_derivados before insert or update of filter_values, modules_on, subcategory_ids, category_id, founded_year, service_radius_mi
  on businesses for each row execute function businesses_filtros_derivados();

-- Una tabla de configuración cambió: el negocio se recalcula (solo si sus filtros cambian; el disparador de arriba hace el resto).
create or replace function filtros_derivados_tocar() returns trigger language plpgsql as $$
declare bid text := case when tg_op = 'DELETE' then old.business_id else new.business_id end;
begin
  update businesses b set filter_values = b.filter_values where b.id = bid and b.filter_values is distinct from filtros_derivados(b);
  return null;
end
$$;
drop trigger if exists filtros_derivados_tocar on delivery_settings;
create trigger filtros_derivados_tocar after insert or delete or update of delivery, pickup, pay_card on delivery_settings for each row execute function filtros_derivados_tocar();
drop trigger if exists filtros_derivados_tocar on booking_policies;
create trigger filtros_derivados_tocar after insert or delete or update of deposit_cents on booking_policies for each row execute function filtros_derivados_tocar();
drop trigger if exists filtros_derivados_tocar on trade_settings;
create trigger filtros_derivados_tocar after insert or delete or update of same_day_cutoff_h on trade_settings for each row execute function filtros_derivados_tocar();
drop trigger if exists filtros_derivados_tocar on stripe_accounts;
create trigger filtros_derivados_tocar after insert or delete or update of charges_enabled on stripe_accounts for each row execute function filtros_derivados_tocar();
drop trigger if exists filtros_derivados_tocar on business_hours;
create trigger filtros_derivados_tocar after insert or delete or update of open, ranges, module on business_hours for each row execute function filtros_derivados_tocar();

select tolatino_privilegios();

commit;
