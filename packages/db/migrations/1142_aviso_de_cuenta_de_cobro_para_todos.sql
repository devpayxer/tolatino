-- 23 dic · decisión IV (POR-7) · La cuenta de cobro ya no es solo de Comida: el aviso de que quedó lista deja de mandar a «Pedidos» y dice lo que pasa de
-- verdad en cualquier categoría (los depósitos que esperaban la cuenta empiezan a regir). Solo el texto; su llave, su grupo y su SMS no cambian.
-- El filtro «pide depósito» (derivado, nunca se edita a mano) sale solo del negocio que de verdad lo cobra: filtros_derivados mira la cuenta también en
-- Belleza, Auto, Hogar y Fiestas; el disparador de stripe_accounts (0479) ya lo recalcula al conectarla o perderla. Lo demás de la función, igual que en 0479.
-- compatible: filtros_derivados conserva su firma y sus permisos y solo quita una etiqueta derivada del buscador; la app anterior la llama igual. Lo demás es un texto de
-- aviso y un disparador nuevo que marca una fecha para rehacer la tarjeta (el barrido de siempre la rehace).
begin;
update notif_templates
   set body = '{"es": "Tu cuenta de cobros está lista. Los depósitos que esperaban por ella ya se piden a tus clientes.", "en": "Your payout account is ready. Deposits that were waiting for it are now asked from your clients."}'::jsonb
 where key = 'biz_stripe_on';
-- «security definer» y su search_path van AQUÍ: create or replace los borra si no se repiten, y sin ellos la app (RLS) no ve la cuenta y quitaría el filtro.
create or replace function filtros_derivados(b businesses) returns text[] language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  quita text[] := array['y10'];
  pone text[] := '{}';
  d record;
  t record;
  fv text[];
  cobra boolean := exists (select 1 from stripe_accounts sa where sa.business_id = b.id and sa.charges_enabled); -- 1142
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
        if cobra then pone := pone || 'online'::text; end if;
        if cobra and coalesce((select p.deposit_cents from booking_policies p where p.business_id = b.id), 0) > 0 then pone := pone || 'deposit'::text; end if;
      end if;
    end if;
  elsif b.category_id = 'NEG-FIESTA' then
    if exists (select 1 from fiesta_settings f where f.business_id = b.id) then -- sin ajustes, queda lo que haya
      quita := quita || 'deposit'::text;
      if cobra and exists (select 1 from fiesta_settings f where f.business_id = b.id and f.deposit_cents > 0) then pone := pone || 'deposit'::text; end if;
    end if;
  elsif b.category_id in ('NEG-AUTO', 'NEG-HOGAR') then
    if exists (select 1 from booking_policies p where p.business_id = b.id) then
      quita := quita || 'deposit'::text;
      if cobra and 'citas' = any(b.modules_on) and exists (select 1 from booking_policies p where p.business_id = b.id and p.deposit_cents > 0) then pone := pone || 'deposit'::text; end if;
    end if;
    select ts.same_day_cutoff_h as cut into t from trade_settings ts where ts.business_id = b.id;
    if found then
      if b.category_id = 'NEG-AUTO' then quita := quita || 'sameday'::text; end if;
      if t.cut is not null then pone := pone || 'sameday'::text; end if;
    end if;
    if b.category_id = 'NEG-HOGAR' then
      -- Hogar H-3 (0832): nadie se los pone a mano. 'lic' = licencia o registro VERIFICADO por el equipo (lo declarado no cuenta); 'seguro' = declarado y sin vencer; 'garantia' = escrita.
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
revoke execute on function filtros_derivados(businesses) from public;
grant execute on function filtros_derivados(businesses) to tolatino_app;
-- La tarjeta del buscador de Deporte también dice el depósito: al activarse o perderse la cuenta se rehace en el siguiente minuto (barrido.deporte), no al otro día.
create or replace function cuenta_rehace_tarjeta() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if tg_op = 'UPDATE' and new.charges_enabled is not distinct from old.charges_enabled then return null; end if;
  update insc_settings set derived_on = null where business_id = new.business_id;
  return null;
end
$$;
revoke execute on function cuenta_rehace_tarjeta() from public;
drop trigger if exists cuenta_rehace_tarjeta on stripe_accounts;
create trigger cuenta_rehace_tarjeta after insert or update of charges_enabled on stripe_accounts for each row execute function cuenta_rehace_tarjeta();
-- Se recalculan solo los que cambian, y solo las categorías tocadas (la etiqueta es derivada: ningún dato que puso el dueño cambia).
update businesses b set filter_values = b.filter_values
 where b.category_id in ('NEG-BELL', 'NEG-AUTO', 'NEG-HOGAR', 'NEG-FIESTA') and b.filter_values is distinct from filtros_derivados(b);
select tolatino_privilegios();
commit;
