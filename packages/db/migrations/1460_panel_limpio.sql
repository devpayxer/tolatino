-- 1460 · 28 dic (LS, LT, LU): el panel nuevo del negocio, paquete 1 (menú, Inicio y Pedidos con el dibujo aprobado).
--   · Interruptor panel.limpio (Sistema › Interruptores): nace APAGADO. Apagado, el panel es el de siempre; nada más cambia en la base.
-- compatible: solo una clave nueva; la app anterior no la lee. Idempotente. Nada se borra.
-- Vuelta atrás: apagar panel.limpio.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

insert into feature_flags (key, enabled, scopable, note) values
  ('panel.limpio', false, false, 'LU · El panel nuevo del negocio: menú, Inicio y Pedidos. Apagado: el panel de siempre.')
on conflict (key) do nothing;

select tolatino_privilegios();

commit;
