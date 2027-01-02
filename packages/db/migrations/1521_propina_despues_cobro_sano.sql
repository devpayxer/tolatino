-- 1521 · 2 ene 2027 · Conectar Comida, pieza 5 (docs/diseno/plan/comida-conectar-1.md, propina-despues; comida-parte-4.md, P2) · Una propina de después va detrás de un cobro firme y de hoy.
--   La misma regla que ya sigue la app, también en la base: el cobro del pedido no está en disputa y se hizo con la cuenta de banco que el negocio tiene hoy.
--   La propina de un evento con comida tiene sus propias reglas (payments_propina_catering, 1492) y aquí no se mira.
-- compatible: un disparador al escribir una clase de cobro que hoy nadie escribe (comida.propina_despues nace apagado). Nada de lo escrito cambia. La lista de llaves solo crece. Repetible.
-- Vuelta atrás: drop trigger if exists payments_tip_firme on payments. Nada se borra.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

create or replace function payments_propina_firme() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not exists (select 1 from operations o where o.id = new.operation_id and o.kind = 'order') then return new; end if;
  if exists (select 1 from payments p where p.operation_id = new.operation_id and p.kind <> 'tip' and cobro_en_disputa(p.id)) then
    raise exception 'propina: el cobro de ese pedido está en disputa' using errcode = '23514', hint = 'propina_en_disputa'; end if;
  if operacion_de_banco_anterior(new.business_id, new.operation_id) then
    raise exception 'propina: ese pedido se cobró con otra cuenta de banco' using errcode = '23514', hint = 'propina_otro_banco'; end if;
  return new;
end $$;
-- Después de payments_tip_despues (la base los corre por nombre): primero, que el pedido sea suyo y esté hecho.
drop trigger if exists payments_tip_firme on payments;
create trigger payments_tip_firme before insert on payments for each row when (new.kind = 'tip') execute function payments_propina_firme();
revoke execute on function payments_propina_firme() from public;

-- La llave de esa propina la da el servidor (1170), como la de todo lo que cobra: una clase más.
alter table action_keys drop constraint if exists action_keys_kind_check;
alter table action_keys add constraint action_keys_kind_check check (kind in ('comida', 'mercado', 'apartado', 'pieza', 'renta', 'renta_dia', 'plan', 'mandao', 'viaje', 'viaje_precio', 'fiesta', 'cita', 'noche', 'evento_privado',
  'evento_privado_ok', 'inscripcion', 'devolucion_tx', 'devolucion_pedido', 'devolucion_caso', 'devolucion_tramo', 'cancelar_envio', 'ajuste_rep', 'reclamo_rep', 'patrocinio', 'patrocinio_evento', 'puesto', 'devolucion_drive', 'propina_despues'));
select tolatino_privilegios();
commit;
