-- 0303 · Encargo 9w-12n2. Solo expande; nada se borra (estados).
-- (1) LAUNCH «Las alertas gateway_review "driver_payouts:" no salen en el filtro "repartidor"» · SOLO_REPARTIDOR (lib/dinero-alertas.ts) reconoce ahora también
--     la gateway_review de un pago al repartidor (sujeto driver_payouts:<id>), además de su transfer_stuck. El índice parcial de 0300 tiene la expresión vieja:
--     este lo reemplaza con la nueva, MISMA expresión (sin el alias «a.»), en el orden de la lista (id desc). El de 0300 se queda (la app
--     anterior lo usa; borrarlo es de una migración posterior, cuando ya no corra esa versión).
-- (2) LAUNCH «Un rol de una ciudad con pocos pagos recorre el índice» · La corrida de cada lunes y los «Cobrar ahora» filtran por ciudad del rol; sus índices de
--     0296 van solo por semana / día y una ciudad con pocos pagos recorría el de todas. Índices por (ciudad, semana) y (ciudad, día), parciales como los de 0296.
-- compatible: dos índices nuevos y uno que se cambia; nada de lo que lee la app anterior desaparece (los de 0296 se quedan para quien ve todas las ciudades).
begin;
  create index if not exists money_alerts_del_repartidor_12n2 on money_alerts (id desc)
    where (subject_id ~ '^(leg_charge_refunds|driver_payout_reversals|captura-tramo):[0-9]{1,18}$' or (kind in ('transfer_stuck', 'gateway_review') and subject_id ~ '^driver_payouts:[0-9]{1,18}$'));
  create index if not exists driver_payouts_corrida_ciudad_semana on driver_payouts (city_id, week desc) where kind = 'weekly';
  create index if not exists driver_payouts_instante_ciudad_dia on driver_payouts (city_id, ((created_at at time zone 'America/New_York')::date) desc) where kind = 'instant';
commit;
