-- 1166 · 23 dic · ADM-3 (revisión de pantallas). users.last_seen_at solo se escribía al entrar con el código: quien seguía con su sesión abierta salía «nunca» en
-- Usuarios 360° y contaba como inactivo (filtros del equipo, campañas «inactivos», Comunidad en el Inicio). La app ya la pone con la actividad de la sesión (lib/cuenta.ts
-- yo()) y en el alta; aquí se rellena lo que falta desde sessions.last_seen_at (su columna de actividad). Solo sube: nunca pone una fecha más vieja que la que ya hay.
--
-- compatible: escribe valores en una columna que la app anterior ya lee y escribe. Vuelta atrás: puede quedarse. Repetible.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '5min';

update users u
   set last_seen_at = s.visto
  from (select user_id, max(last_seen_at) as visto from sessions group by user_id) s
 where u.id = s.user_id and (u.last_seen_at is null or u.last_seen_at < s.visto);

commit;
