-- 0322 · La transferencia al organizador sale el LUNES (LAUNCH 877, decisión del fundador del 10 dic; encargo E1).
-- · El pago al banco de cada cuenta conectada es semanal los martes (pagos_banco_dia, fijo) con delay_days: si la transferencia de la liquidación salía
--   ese mismo martes (evt_pago_dia = 2, a las 00:00 ET por el barrido), podía no entrar en el pago al banco de ese día y esperar una semana entera.
--   Ahora se transfiere el lunes (evt_pago_dia = 1, el día ANTES) y el organizador sigue cobrando en su banco el martes.
-- · evt_pago_dia queda FIJO (editable = false, como pagos_banco_dia): el día de la transferencia lo dicta el del banco. La regla vive en la base: un
--   disparador por sentencia en config_keys y platform_config rechaza cualquier cambio que deje la transferencia otro día que el anterior al del banco
--   (guardián transferenciaAntesDelBanco).
-- · Las liquidaciones que todavía no llegaron a su día (pendientes o retenidas, pay_on futuro) pasan a su lunes: la misma regla (evt_pago_dia) que la
--   base usa al crearlas. Las que ya llegaron, se pagaron o están en camino no se tocan.
-- compatible: la app anterior lee evt_pago_dia con cfg_int (cualquier día) y pagaba lo que llegó a su pay_on: con el lunes paga un día antes, igual que
-- la nueva. El disparador solo impide cambios futuros de configuración que la app anterior no hace.
-- Volver atrás: la app anterior funciona igual con el lunes; volver al martes es otra migración (y el guardián lo impide sin decisión del fundador).
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

update config_keys
   set def = 1, editable = false,
       bloqueo = '{"es":"Fijo el lunes, el día antes del pago al banco del martes (decisión del fundador, 10 dic): así el pago semanal al banco nunca espera una semana.","en":"Fixed on Monday, the day before Tuesday''s bank payout (founder decision, Dec 10): that way the weekly bank payout never waits a week."}'::jsonb,
       help = '{"es":"El día en que se TRANSFIERE al organizador lo de cada fecha (a su cuenta de cobro), la semana después de que termina: el lunes (1). Su banco lo recibe al día siguiente, el martes de los pagos al banco. Lo dicen el panel (Eventos y Cobros), Liquidaciones y la ayuda.","en":"The day each date''s money is TRANSFERRED to the organizer (to their payout account), the week after it ends: Monday (1). Their bank gets it the next day, on Tuesday''s bank payout. The dashboard (Events and Payouts), Settlements and help say it."}'::jsonb
 where key = 'evt_pago_dia';
-- Un valor guardado (el sandbox pudo cambiarlo cuando era editable) vuelve a la regla.
update platform_config set value = '1'::jsonb, note = 'LAUNCH 877: la transferencia sale el lunes, el día antes del pago al banco', updated_at = now(), updated_by = 'migracion-0322'
 where key = 'evt_pago_dia' and value <> '1'::jsonb;

-- La regla en la base: la transferencia de eventos, el día anterior al pago al banco (ISO: lunes = 1 … domingo = 7).
create or replace function config_transferencia_antes_del_banco() returns trigger language plpgsql as $$
declare t int := cfg_int('evt_pago_dia'); b int := cfg_int('pagos_banco_dia');
begin
  if t <> ((b + 5) % 7) + 1 then
    raise exception 'config: la transferencia al organizador (evt_pago_dia = %) va el día ANTES del pago al banco (pagos_banco_dia = %): el mismo día o después, el pago al banco espera una semana (LAUNCH 877)', t, b;
  end if;
  return null;
end $$;
drop trigger if exists config_keys_transferencia_antes_del_banco on config_keys;
create trigger config_keys_transferencia_antes_del_banco after insert or update or delete on config_keys for each statement execute function config_transferencia_antes_del_banco();
drop trigger if exists platform_config_transferencia_antes_del_banco on platform_config;
create trigger platform_config_transferencia_antes_del_banco after insert or update or delete on platform_config for each statement execute function config_transferencia_antes_del_banco();

-- Las liquidaciones que todavía no llegaron a su día, a su lunes.
update event_settlements s set pay_on = evt_pago_dia((d.ends_at at time zone ci.timezone)::date)
  from event_dates d, cities ci
 where d.id = s.event_date_id and ci.id = s.city_id and s.status in ('pending', 'held')
   and s.pay_on > (now() at time zone ci.timezone)::date
   and s.pay_on <> evt_pago_dia((d.ends_at at time zone ci.timezone)::date);

-- Comprobación: con lo de hoy, la regla se cumple (si no, nada de esto se aplica).
do $$ begin
  if cfg_int('evt_pago_dia') <> ((cfg_int('pagos_banco_dia') + 5) % 7) + 1 then raise exception '0322: la transferencia no quedó el día antes del pago al banco'; end if;
end $$;
commit;
