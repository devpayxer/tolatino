-- 0793 · Avisos de Auto y Hogar que decían lo que no era (AUT-17, AUT-30 y AUT-67) y el índice de las cotizaciones que se reabren (AUT-13 y AUT-15).
--   · cita_entregada: también sale en un servicio a domicilio o de grúa, donde nadie «te entregó tu carro».
--   · pq_resp y pq_exp: los comparten Hogar («presupuesto») y Auto («cotización»): dicen «solicitud», que vale para los dos. pq_exp ahora sale también en Auto.
-- Solo cambia el texto de fábrica: si el equipo lo editó en Super Admin › Notificaciones, se queda el suyo.
begin;
set local lock_timeout = '5s';

update notif_templates set title = '{"es":"Terminaron con tu carro","en":"Your car is done"}',
       body = '{"es":"{negocio} terminó con tu carro. Cita {num}: {monto}.","en":"{negocio} finished with your car. Booking {num}: {monto}."}'
 where key = 'cita_entregada' and title->>'es' = 'Tu carro está entregado' and body->>'es' = '{negocio} te entregó tu carro. Cita {num}: {monto}.';

update notif_templates set title = '{"es":"Respondieron tu solicitud","en":"Reply to your request"}'
 where key = 'pq_resp' and title->>'es' = 'Respondieron tu presupuesto';

update notif_templates set title = '{"es":"Tu solicitud venció sin precio","en":"Your request ended with no price"}'
 where key = 'pq_exp' and title->>'es' in ('Tus presupuestos vencieron sin precio', 'Nadie respondió tus presupuestos');

-- AUT-13 y AUT-15 · Las cotizaciones usadas cuyas respuestas todavía valen: las mira el barrido para reabrir las que se cayeron.
create index if not exists service_requests_usadas_idx on service_requests (valid_until) where status = 'used';

select tolatino_privilegios();
commit;
