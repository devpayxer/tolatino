-- 0313 · Encargo 9w-con (parte 3): el cliente le escribe a su repartidor (pantallas 46-47 de 9w: frases rápidas y hasta 160 letras) con la entrega ACTIVA.
-- · Interruptor nuevo `reparto.chat_cliente` (apagado de fábrica; por ciudad): sin él, el seguimiento del pedido queda como estaba (solo «Llamar al repartidor»).
-- · `delivery_messages` (solo inserción) gana `sender` ('driver' = lo de siempre, 'client' = lo nuevo); el texto libre sube de 140 a 160 letras (el del repartidor
--   sigue en 140 por la app); las frases del cliente son cuatro llaves `c_*` (se dicen en los dos idiomas desde la app).
-- · La BASE decide (disparador delivery_messages_cliente_vivo): un mensaje del cliente solo entra con el pedido «confirmed» (entrega activa), con el repartidor
--   que lleva ESE pedido y con el interruptor de la ciudad encendido. El tope por pedido y que sea el cliente de ese pedido lo comprueba la acción con candado.
-- Solo expande y amplía los CHECK (nada se borra: estados); los CHECK nuevos van «not valid» (rigen para lo que entra; lo viejo ya los cumple: sender nace 'driver'). Idempotente.
begin;

insert into feature_flags (key, enabled, scopable, note) values
  ('reparto.chat_cliente', false, true, '9w-con · El cliente le escribe a su repartidor (frases o hasta 160 letras) mientras la entrega está activa. Apagado de fábrica; por ciudad.')
on conflict (key) do nothing;

alter table delivery_messages add column if not exists sender text not null default 'driver';

alter table delivery_messages drop constraint if exists delivery_messages_sender_check;
alter table delivery_messages add constraint delivery_messages_sender_check check (sender in ('driver', 'client')) not valid;

alter table delivery_messages drop constraint if exists delivery_messages_body_check;
alter table delivery_messages add constraint delivery_messages_body_check check (char_length(body) <= 160) not valid;

alter table delivery_messages drop constraint if exists delivery_messages_kind_check;
alter table delivery_messages add constraint delivery_messages_kind_check
  check (kind = any (array['afuera', 'puerta', 'direccion', 'cinco', 'texto', 'c_salgo', 'c_puerta', 'c_timbre', 'c_llama'])) not valid;

-- Cada quien con sus llaves: el repartidor no dice las del cliente ni al revés (el texto libre es de los dos).
alter table delivery_messages drop constraint if exists delivery_messages_sender_kind;
alter table delivery_messages add constraint delivery_messages_sender_kind
  check ((sender = 'driver' and kind not like 'c\_%') or (sender = 'client' and (kind like 'c\_%' or kind = 'texto'))) not valid;

create or replace function delivery_messages_cliente_vivo() returns trigger language plpgsql as $$
declare o record;
begin
  if new.sender <> 'client' then return new; end if;
  select status, driver_id into o from operations where id = new.operation_id;
  if o.status is distinct from 'confirmed' or o.driver_id is distinct from new.driver_id then
    raise exception 'delivery_messages: el cliente solo escribe con la entrega activa y a su repartidor';
  end if;
  if not flag_en_ciudad('reparto.chat_cliente', new.city_id) then
    raise exception 'delivery_messages: el chat del cliente está apagado (reparto.chat_cliente)';
  end if;
  return new;
end $$;
drop trigger if exists delivery_messages_cliente_vivo on delivery_messages;
create trigger delivery_messages_cliente_vivo before insert on delivery_messages for each row execute function delivery_messages_cliente_vivo();

commit;
