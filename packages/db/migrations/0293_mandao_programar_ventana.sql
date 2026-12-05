-- 0293 · Encargo 9w-12j1 (el dinero y las salidas del Mandao de quien lo pide). Solo expande; nada se borra (estados).
-- (1) «Programarlo» (nadie lo tomó) no acotaba el LARGO de la ventana (LAUNCH 9w-12i2): mandao_programar aceptaba cualquier hasta > desde (una ventana de
--     días deja al repartidor sin hora y la retención corriendo). Ahora la ventana es de hasta mandao_programar_ventana_max_min minutos (Configuración ›
--     Repartidor; de fábrica 120, lo mismo que el asistente y los links de Envíos: 2 horas). La base lo exige aquí; lib/mandao-cliente.ts › programarMandao
--     lo dice en palabras antes de llamar. Lo demás de mandao_programar, igual que en 0291 (guardián mandaoSinRepartidorSalidas).
-- compatible: la clave es nueva; la app anterior solo manda ventanas de 2 horas (el tope de fábrica), así que nada de lo que hoy pide cambia.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

insert into config_keys (key, min, max, def, unit, section, label, help, editable, bloqueo, edit_in, sort) values
  ('mandao_programar_ventana_max_min', 30, 120, 120, '{"es":"minutos","en":"minutes"}', 'repartidor', '{"es":"Mandao · largo máximo de la ventana al programarlo otra vez","en":"Mandao · longest window when scheduling it again"}',
    '{"es":"Cuando nadie tomó un Mandao y quien lo pidió lo programa otra vez, la ventana de llegada puede durar hasta estos minutos. Una ventana más larga deja al repartidor sin hora.","en":"When no driver took a Mandao and the person schedules it again, the arrival window can last up to these minutes. A longer window leaves the driver without a set time."}',
    true, null, null, 1065)
on conflict (key) do nothing;

create or replace function mandao_programar(p_leg bigint, p_user uuid, p_desde timestamptz, p_hasta timestamptz) returns text language plpgsql as $$
declare l delivery_legs;
begin
  l := mandao_tramo_de(p_leg, p_user);
  if l.status <> 'no_driver' then return l.status; end if;
  if l.seq <> 1 then raise exception 'mandao: solo la ida se programa otra vez'; end if;
  if exists (select 1 from users u where u.id = p_user and u.delete_at is not null) then raise exception 'mandao: la cuenta se está borrando'; end if;
  if p_desde is null or p_hasta is null or p_hasta <= p_desde or p_desde < now() + interval '15 minutes' then raise exception 'mandao: esa hora ya no sirve'; end if;
  -- 0293 · El largo de la ventana, con su tope de Configuración.
  if p_hasta - p_desde > make_interval(mins => cfg_int('mandao_programar_ventana_max_min')) then
    raise exception 'mandao: la ventana es de hasta % minutos', cfg_int('mandao_programar_ventana_max_min');
  end if;
  perform set_config('tl.mandao_programar', '1', true);
  update shipments set when_mode = 'later', window_start = p_desde, window_end = p_hasta where operation_id = l.operation_id;
  perform set_config('tl.mandao_programar', '', true);
  perform tramo_mover(l.id, 'scheduled', p_user, 'requester', null, 'Programado otra vez (quien lo pidió)', null, null, null);
  return 'scheduled';
end $$;

commit;
