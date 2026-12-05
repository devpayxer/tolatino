-- 0297 · Encargo 9w-12k1 (cierre del reparto: el tope del día de «Confirmar» en el link de la otra persona). Solo expande; nada se borra.
-- LAUNCH «actuarLink podría usar el tope del día (9w-12i2)». Cada «Confirmar» del link /envio/<token> cotiza en el servidor (la ruta de cada tramo). Ya tenía
-- tope por minuto (rate_counters, que el barrido purga a los 10 minutos) y por conexión (0295); a quien insiste todo el día con el mismo link no lo frenaba
-- nada. Ahora hay un tope POR LINK Y DÍA (Configuración › Repartidor, link_confirmar_dia, 30 de fábrica) que la base cuenta en la fila del link
-- (shipment_links.confirm_day, confirm_n): un número, sin nada de una persona, que vive lo que vive el link (7 días como mucho). El día es el de Nueva York
-- (las ciudades de To'Latino). Solo cuenta un link vivo, de la otra persona y sin la acción hecha.
-- compatible: columnas nuevas con su valor de fábrica (la app anterior no las escribe: el link nace con 0), función y clave de Configuración nuevas. La app
-- anterior no llama a link_confirmar_pasa y sigue con sus topes de siempre.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '5min';

insert into config_keys (key, min, max, def, unit, section, label, help, editable, bloqueo, edit_in, sort) values
  ('link_confirmar_dia', 5, 200, 30, '{"es":"intentos al día","en":"tries per day"}', 'repartidor', '{"es":"Links de Envíos y Mandao · «Confirmar» por link al día","en":"Delivery and Mandao links · «Confirm» per link per day"}',
    '{"es":"Cuántas veces se puede tocar «Confirmar» con un mismo link en un día (cada vez se calcula el precio del viaje). Con el tope lleno, ese link no confirma hasta el día siguiente; quien pidió puede mandar uno nuevo. Solo se cuenta en el link, sin datos de nadie.","en":"How many times «Confirm» can be tapped with the same link in a day (each time the trip price is calculated). Once the cap is reached, that link does not confirm until the next day; the requester can send a new one. It is only counted on the link, with no one''s data."}',
    true, null, null, 1098)
on conflict (key) do nothing;

alter table shipment_links add column if not exists confirm_day date;
alter table shipment_links add column if not exists confirm_n integer not null default 0;
alter table shipment_links drop constraint if exists shipment_links_confirmar;
alter table shipment_links add constraint shipment_links_confirmar check (confirm_n >= 0 and (confirm_day is null) = (confirm_n = 0));

-- El link nace sin intentos (lo que mande quien lo inserta no cuenta). Aparte de shipment_links_antes (0270), que no cambia.
create or replace function shipment_links_confirmar_nace() returns trigger language plpgsql as $$
begin
  new.confirm_day := null;
  new.confirm_n := 0;
  return new;
end $$;
drop trigger if exists shipment_links_confirmar_nace on shipment_links;
create trigger shipment_links_confirmar_nace before insert on shipment_links for each row execute function shipment_links_confirmar_nace();

-- ¿Entra un «Confirmar» más con este link hoy? Suma uno al día de hoy (el de ayer vuelve a empezar en 1) y dice si sigue dentro de link_confirmar_dia
-- (lo que se pasa también cuenta: quien insiste sigue afuera hasta mañana). Una sola sentencia: dos toques a la vez nunca leen la misma cuenta. Un link
-- que no existe, vencido, revocado, de los que solo siguen o con la acción ya hecha: false, y no escribe nada.
create or replace function link_confirmar_pasa(p_hash text) returns boolean language plpgsql as $$
declare d date := (now() at time zone 'America/New_York')::date; n integer;
begin
  if p_hash is null or p_hash !~ '^[a-f0-9]{64}$' then return false; end if;
  update shipment_links k set confirm_n = case when k.confirm_day = d then k.confirm_n + 1 else 1 end, confirm_day = d
   where k.token_hash = p_hash and k.role = 'counterpart' and k.revoked_at is null and k.expires_at > now() and k.acted_at is null
  returning k.confirm_n into n;
  -- null: el link no está vivo (o ya se confirmó): no cuenta; la web dice «ya no sirve», no «el tope de hoy» (revisión de 9w-12k1).
  if n is null then return null; end if;
  return n <= cfg_int('link_confirmar_dia');
end $$;

commit;
