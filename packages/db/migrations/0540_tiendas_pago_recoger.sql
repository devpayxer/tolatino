-- 0540 · 22 dic (Productos P-1, DA) · Tiendas: pagar en línea lo que se recoge. Plan: docs/diseno/plan/productos-p1.md (la parte A y «Los cambios de la revisión»).
--   · retail_settings.pay_pickup: el interruptor de la tienda «Cobrar en línea lo que recogen» (Panel › Tallas y apartados). Apagado de fábrica.
--   · Interruptor por ciudad tiendas.pago_recoger (Sistema › Flags): encendido solo si esta base dice que es de pruebas (legal_entorno); en producción nace
--     apagado. En una base nueva la marca llega con la semilla, después de las migraciones: la semilla 0071 lo enciende y queda igual que aquí.
--     Apagarlo solo deja de ofrecerlo: lo ya retenido sigue su curso.
--   · operations_codigos: el apartado pagado en línea (kind 'hold', details.como = 'pagado') también recibe su código al confirmarse (delivery_codes: `cliente`
--     es el que enseña quien recoge; `intentos`, los fallos). Lo demás sigue igual (0177: pedidos y mercado con envío). El plan (layaway) y el apartado que se
--     paga en la caja no llevan código.
--   · tasa_articulo(artículo, ciudad): el impuesto de un artículo en %, para lo que se paga en línea. Exento (items.tax_pct = 0) → 0; si no, la tasa de la
--     ciudad (cities.tax_rate). Nunca null ni un valor supuesto: sin artículo, sin ciudad o sin tasa, error. Se crea SOLO si no existe: otra migración la puede definir con más detalle, llegue antes o después, y aquí no se pisa.
-- compatible: una columna con valor de fábrica, un interruptor y un disparador que solo mira una marca nueva; la app anterior no los usa.
-- Idempotente: se puede aplicar dos veces. Nada se borra. No depende de ninguna migración entre la 0519 y la 0539.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

alter table retail_settings add column if not exists pay_pickup boolean not null default false;

-- El barrido busca lo entregado y pagado en línea que se quedó sin cobrar (lib/barrido.ts).
create index if not exists operations_pagado_recogido_idx on operations (done_at) where kind = 'hold' and status = 'done' and pay_mode = 'app' and details->>'como' = 'pagado';

insert into feature_flags (key, enabled, scopable, note) values
  ('tiendas.pago_recoger', legal_entorno() = 'pruebas', true, 'P-1 · Tiendas: pagar con tarjeta al apartar para recoger (se retiene hoy y se cobra al entregar). Por ciudad. Apagarlo solo deja de ofrecerlo; lo ya retenido sigue su curso.')
on conflict (key) do nothing;

do $$ begin
  if to_regprocedure('tasa_articulo(bigint, text)') is null then
    execute $f$
      create function tasa_articulo(p_item bigint, p_city text) returns numeric language plpgsql stable as $q$
      declare t numeric;
      begin
        select case when i.tax_pct = 0 then 0::numeric else round(c.tax_rate * 100, 2) end into t from items i join cities c on c.id = p_city where i.id = p_item;
        if t is null then raise exception 'tasa_articulo: sin tasa de impuesto para el artículo % en la ciudad %', p_item, p_city using hint = 'sin_tasa'; end if;
        return t;
      end $q$
    $f$;
  end if;
  grant execute on function tasa_articulo(bigint, text) to tolatino_app;
end $$;

create or replace function operations_codigos() returns trigger language plpgsql as $$
begin
  if new.kind in ('order', 'market_order') and coalesce(new.mode, 'pickup') = 'delivery' and new.status = 'confirmed' then
    insert into delivery_codes (operation_id, city_id, cliente, recogida) values (new.id, new.city_id, codigo4(), codigo4()) on conflict (operation_id) do nothing;
  elsif new.kind = 'hold' and new.details->>'como' = 'pagado' and new.pay_mode = 'app' and new.status = 'confirmed' then
    insert into delivery_codes (operation_id, city_id, cliente, recogida) values (new.id, new.city_id, codigo4(), codigo4()) on conflict (operation_id) do nothing;
  end if;
  return null;
end $$;
drop trigger if exists operations_codigos on operations;
create trigger operations_codigos after insert or update of status on operations for each row
  when (new.kind in ('order', 'market_order') and new.status = 'confirmed' or new.kind = 'hold' and new.status = 'confirmed' and new.details->>'como' = 'pagado') execute function operations_codigos();

select tolatino_privilegios();
commit;
