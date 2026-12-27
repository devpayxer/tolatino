-- 0704 · 24 dic (C-4a, Cocina viva, pieza K1): lo que no mueve dinero.
--   · operations.promised_at: la PRIMERA promesa al cliente. La escribe la base al insertar (operations_promesa; sus disparadores, en 0705) y nadie la cambia después: las reglas de tardanza se
--     cuentan desde ella. Recoger = ready_at. Entrega = el final de lo que se le dijo: «llega entre» (details.eta.d2, minutos desde el día del pedido), la hora
--     programada + 10 min, la franja de una hora de un encargo o de un mercado. Las filas de antes quedan en null (no entran en esas reglas), igual que una
--     reposición con entrega, que nace sin «llega entre».
--   · operations.extra_min: los minutos que el negocio pidió de más (0 a 60 en total). Los suma lib/pedido-minutos.ts.
--   · delivery_settings.auto_max_cents: por encima de este subtotal, «Aceptar al instante» deja decidir a una persona ($150 si el negocio no lo cambia).
--   · Los números (60, 20 y 3), en Configuración, y el aviso ord_mas_min.
--   · El aviso ord_exp (un pedido que nadie contestó, también en efectivo) y el texto de biz_req con la hora límite (body_plazo, 0599).
-- Cada tabla grande va en su propia transacción, con espera corta: ninguna queda tomada mientras se espera por otra.
-- compatible: columnas nuevas con su valor de fábrica y una fila de aviso nueva; la app anterior inserta y actualiza igual (la promesa la pone la base).
-- Vuelta atrás: la app anterior no las lee; pueden quedarse. Idempotente. Nada se borra.
begin;
set local lock_timeout = '2s';
set local statement_timeout = '1min';
alter table delivery_settings add column if not exists auto_max_cents integer not null default 15000;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'delivery_settings_auto_max_chk') then
    alter table delivery_settings add constraint delivery_settings_auto_max_chk check (auto_max_cents between 100 and 1000000) not valid;
  end if;
end $$;
commit;

begin;
set local lock_timeout = '2s';
set local statement_timeout = '1min';

create or replace function operations_promesa() returns trigger language plpgsql set search_path = public, pg_temp as $$
declare d1 bigint; d2 bigint;
begin
  if tg_op = 'UPDATE' then
    if new.promised_at is distinct from old.promised_at then
      raise exception 'operations: la primera promesa no se reescribe' using errcode = '23514', hint = 'promesa_fija';
    end if;
    return new;
  end if;
  new.promised_at := null; -- lo que mande quien inserta no cuenta: la calcula la base
  if new.kind not in ('order', 'market_order') or new.mayoreo then return new; end if;
  if new.mode is distinct from 'delivery' then new.promised_at := new.ready_at; return new; end if;
  if new.kind = 'market_order' then new.promised_at := new.scheduled_at + interval '1 hour'; return new; end if;
  d1 := entero_o_nulo(new.details->'eta'->>'d1'); d2 := entero_o_nulo(new.details->'eta'->>'d2');
  if new.scheduled_at is not null then
    -- Lo que dura su ventana (10 min de comida, 60 de un encargo), desde su hora y en su día.
    new.promised_at := new.scheduled_at + make_interval(mins => coalesce(((d2 - d1 + 1440) % 1440)::int, 10));
  elsif d2 is not null then
    select (date_trunc('day', new.sent_at at time zone c.timezone) + make_interval(mins => d2::int)) at time zone c.timezone into new.promised_at from cities c where c.id = new.city_id;
  end if;
  return new;
end $$;
revoke execute on function operations_promesa() from public;

insert into config_keys (key, min, max, def, unit, section, label, help, editable, bloqueo, edit_in, sort) values
  ('pedido_extra_max_min', 5, 60, 60, '{"es":"minutos","en":"minutes"}', 'avisos', '{"es":"Más minutos · hasta cuántos en total","en":"More minutes · most in total"}',
    '{"es":"Los minutos que un negocio de Comida o Mercados puede pedir de más en un pedido aceptado, sumando todas las veces. El cliente recibe un aviso cada vez.","en":"The extra minutes a Food or Markets business can ask for on an accepted order, all times added up. The customer gets a notice each time."}',
    true, null, null, 966),
  ('pedido_grande_platos', 1, 99, 20, '{"es":"de un mismo plato","en":"of one dish"}', 'avisos', '{"es":"Pedido grande · lo decide una persona","en":"Large order · a person decides"}',
    '{"es":"Con más de estos de un mismo plato, «Aceptar al instante» no acepta solo: el negocio lo decide. Cada negocio pone además su monto en Entrega.","en":"With more than this many of one dish, “Accept instantly” does not accept on its own: the business decides. Each business also sets its amount in Delivery."}',
    true, null, null, 967),
  ('pedido_sin_contestar_min', 1, 9, 3, '{"es":"minutos","en":"minutes"}', 'avisos', '{"es":"Sin contestar ahora · desde cuándo","en":"Unanswered now · from when"}',
    '{"es":"Un pedido de Comida o Mercados que espera más de estos minutos sale en Transacciones, en «Sin contestar ahora», con el teléfono del negocio.","en":"A Food or Markets order waiting longer than this shows in Transactions, under “Unanswered now”, with the business phone."}',
    true, null, null, 968)
on conflict (key) do nothing;

insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, biz_pref, title, body) values
  ('ord_mas_min', 'tx', null, true, 'sin_push', true, false, 'cliente', null, '{"es":"Tu pedido tarda un poco más","en":"Your order needs a bit longer"}',
    '{"es":"{negocio} pidió {min} minutos más para tu pedido {num}. {hora}","en":"{negocio} asked for {min} more minutes for your order {num}. {hora}"}'),
  ('ord_exp', 'tx', null, true, 'sin_push', true, false, 'cliente', null, '{"es":"Tu pedido no tuvo respuesta","en":"Your order got no answer"}',
    '{"es":"{negocio} no contestó a tiempo tu pedido {num}.{dinero}","en":"{negocio} did not answer your order {num} in time.{dinero}"}')
on conflict (key) do nothing;
update notif_templates set body_plazo = '{"es":"Nuevo {tipo} de {cliente}. Contesta antes de {vence}.","en":"New {tipo} from {cliente}. Reply before {vence}."}' where key = 'biz_req' and body_plazo is null and edited_by is null;
commit;

-- La tabla grande, sola: su candado dura lo que tardan estas líneas.
begin;
set local lock_timeout = '2s';
set local statement_timeout = '1min';
alter table operations add column if not exists promised_at timestamptz;
alter table operations add column if not exists extra_min smallint not null default 0;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'operations_extra_min_chk') then
    alter table operations add constraint operations_extra_min_chk check (extra_min between 0 and 60) not valid;
  end if;
end $$;

select tolatino_privilegios();
commit;
