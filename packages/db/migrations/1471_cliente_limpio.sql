-- 1471 · 30 dic (LV, MF): la app nueva del cliente, sección 1 (marco, Inicio, Negocios, lista de categoría, Buscar, mapa y ciudad con el dibujo aprobado).
--   · Interruptor cliente.limpio (Sistema › Interruptores): nace APAGADO. Apagado, la app es la de siempre; nada más cambia en la base.
-- compatible: solo una clave nueva; la app anterior no la lee. Idempotente. Nada se borra.
-- Vuelta atrás: apagar cliente.limpio.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

insert into feature_flags (key, enabled, scopable, note) values
  ('cliente.limpio', false, false, 'MF · La app nueva del cliente: marco, Inicio, Negocios, listas, Buscar, mapa y ciudad. Apagado: la app de siempre.')
on conflict (key) do nothing;

select tolatino_privilegios();

commit;
