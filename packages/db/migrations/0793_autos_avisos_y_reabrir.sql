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

-- La memoria de la 0772 (closed_from) vale también para el elegido y para una pieza («la tengo», «la consigo»).
comment on column request_targets.closed_from is 'El estado que tenía al elegirlo o al cerrarse porque eligieron a otro (sent, rng, see; ten y con en una pieza), o «used» si lo eligieron y no pudo. null = no aplica';
alter table request_targets drop constraint if exists request_targets_closed_from_check;
alter table request_targets add constraint request_targets_closed_from_check check (closed_from in ('sent', 'rng', 'see', 'ten', 'con', 'used')) not valid;
alter table request_targets validate constraint request_targets_closed_from_check;

select tolatino_privilegios();
commit;
