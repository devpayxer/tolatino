-- 0322 · La transferencia al organizador sale el LUNES (LAUNCH 877, decisión del fundador del 10 dic; encargo E1).
-- · El pago al banco de cada cuenta conectada es semanal los martes (pagos_banco_dia, fijo) con delay_days: si la transferencia de la liquidación salía
--   ese mismo martes (evt_pago_dia = 2, a las 00:00 ET por el barrido), podía no entrar en el pago al banco de ese día y esperar una semana entera.
--   Ahora se transfiere el lunes (evt_pago_dia = 1, el día ANTES) y el organizador sigue cobrando en su banco el martes.
-- · evt_pago_dia queda FIJO (editable = false, como pagos_banco_dia): el día de la transferencia lo dicta el del banco. La regla vive en la base: un
--   disparador por sentencia en config_keys y platform_config rechaza cualquier cambio que deje la transferencia otro día que el anterior al del banco
--   (guardián transferenciaAntesDelBanco).
-- · Las liquidaciones que todavía no llegaron a su día (pendientes o retenidas, pay_on futuro) pasan a su lunes: la misma regla (evt_pago_dia) que la
--   base usa al crearlas. Las que ya llegaron, se pagaron o están en camino no se tocan. Va con el disparador de la tabla apagado solo para esa sentencia
--   (event_settlements_antes repone pay_on en una pendiente o retenida); la prueba stripe9q aplica esta migración y mira la fila en la base.
-- · El aviso de la base «evt_liq_antes: se paga el … (el martes después de la fecha)» pasa a decir «el día de pago»: la misma función, solo ese texto.
-- compatible: la app anterior lee evt_pago_dia con cfg_int (cualquier día) y pagaba lo que llegó a su pay_on: con el lunes paga un día antes, igual que
-- la nueva. El disparador solo impide cambios futuros de configuración que la app anterior no hace.
-- Volver atrás: la app anterior funciona igual con el lunes; volver al martes es otra migración (y el guardián lo impide sin decisión del fundador).
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';
-- Si en alguna base ya existe el candado de las claves fijas (otra rama: 0337), esta migración lo dice; inocuo si no existe.
set local tolatino.config_fija = 'migracion';

update config_keys
   set def = 1, editable = false,
       bloqueo = '{"es":"Fijo el lunes, el día antes del pago al banco del martes (decisión del fundador, 10 dic): así el pago semanal al banco nunca espera una semana.","en":"Fixed on Monday, the day before Tuesday''s bank payout (founder decision, Dec 10): that way the weekly bank payout never waits a week."}'::jsonb,
       help = '{"es":"El día en que se TRANSFIERE al organizador lo de cada fecha (a su cuenta de cobro), la semana después de que termina: el lunes (1). Su banco lo recibe al día siguiente, el martes de los pagos al banco. Lo dicen el panel (Eventos y Cobros), Liquidaciones y la ayuda.","en":"The day each date''s money is TRANSFERRED to the organizer (to their payout account), the week after it ends: Monday (1). Their bank gets it the next day, on Tuesday''s bank payout. The dashboard (Events and Payouts), Settlements and help say it."}'::jsonb
 where key = 'evt_pago_dia';
-- Un valor guardado (el sandbox pudo cambiarlo cuando era editable) vuelve a la regla.
update platform_config set value = '1'::jsonb, note = 'LAUNCH 877: la transferencia sale el lunes, el día antes del pago al banco', updated_at = now(), updated_by = 'migracion-0322'
 where key = 'evt_pago_dia' and value <> '1'::jsonb;

-- La regla en la base: la transferencia de eventos, el día anterior al pago al banco (ISO: lunes = 1 … domingo = 7).
-- Disparador de FILA que solo mira la regla cuando la fila tocada es una de sus dos claves: una escritura de cualquier otra clave no lee
-- platform_config (cfg_int), así no espera un candado ajeno ni lo cruza (cfgcarrera9t: «lock table platform_config» mientras otra sesión
-- cambia config_keys de otra clave). Los disparadores AFTER de fila corren al final de la sentencia y ven todo lo que cambió en ella: mover las
-- dos claves en UNA misma sentencia sigue pasando.
create or replace function config_transferencia_antes_del_banco() returns trigger language plpgsql as $$
declare t int; b int;
begin
  if not ((tg_op <> 'DELETE' and new.key in ('evt_pago_dia', 'pagos_banco_dia')) or (tg_op <> 'INSERT' and old.key in ('evt_pago_dia', 'pagos_banco_dia'))) then
    return null;
  end if;
  t := cfg_int('evt_pago_dia'); b := cfg_int('pagos_banco_dia');
  if t <> ((b + 5) % 7) + 1 then
    raise exception 'config: la transferencia al organizador (evt_pago_dia = %) va el día ANTES del pago al banco (pagos_banco_dia = %): el mismo día o después, el pago al banco espera una semana (LAUNCH 877). Para mover el día del banco, mueve las dos claves en UNA misma sentencia (update config_keys … where key in (''evt_pago_dia'', ''pagos_banco_dia'')): la regla se mira al final de cada sentencia', t, b;
  end if;
  return null;
end $$;
drop trigger if exists config_keys_transferencia_antes_del_banco on config_keys;
create trigger config_keys_transferencia_antes_del_banco after insert or update or delete on config_keys for each row execute function config_transferencia_antes_del_banco();
drop trigger if exists platform_config_transferencia_antes_del_banco on platform_config;
create trigger platform_config_transferencia_antes_del_banco after insert or update or delete on platform_config for each row execute function config_transferencia_antes_del_banco();

-- Las liquidaciones que todavía no llegaron a su día, a su lunes. El disparador de la tabla (event_settlements_antes, 0318) repone pay_on en una
-- pendiente o retenida (la app nunca lo cambia): se apaga SOLO para esta sentencia, dentro de la transacción (el patrón de 0203), y se vuelve a encender.
alter table event_settlements disable trigger user;
update event_settlements s set pay_on = evt_pago_dia((d.ends_at at time zone ci.timezone)::date)
  from event_dates d, cities ci
 where d.id = s.event_date_id and ci.id = s.city_id and s.status in ('pending', 'held')
   and s.pay_on > (now() at time zone ci.timezone)::date
   and s.pay_on <> evt_pago_dia((d.ends_at at time zone ci.timezone)::date);
alter table event_settlements enable trigger user;

-- El mensaje de «todavía no» ya no dice «el martes» (dice el día de pago): la misma función de 0318, con ese texto cambiado y nada más. Si el texto no
-- está (alguien ya la cambió), no se toca.
do $$
declare f text := pg_get_functiondef('event_settlements_antes()'::regprocedure);
begin
  if position('(el martes después de la fecha)' in f) > 0 then
    execute replace(f, '(el martes después de la fecha)', '(el día de pago después de la fecha)');
  end if;
end $$;

-- Comprobación: con lo de hoy, la regla se cumple (si no, nada de esto se aplica).
do $$ begin
  if cfg_int('evt_pago_dia') <> ((cfg_int('pagos_banco_dia') + 5) % 7) + 1 then raise exception '0322: la transferencia no quedó el día antes del pago al banco'; end if;
end $$;
commit;
