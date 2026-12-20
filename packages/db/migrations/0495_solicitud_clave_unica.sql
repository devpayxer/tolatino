-- migrar: sin transaccion, indice concurrente
-- 0495 · 19 dic · La clave de doble toque de una solicitud (service_requests.form->>'clave') es única por persona (plan C-2a §4). Pedir una
-- cotización, una pieza, un pre-estimado o una urgencia dos veces con la misma clave choca aquí, dentro de la base, aunque los dos toques lleguen a la
-- vez: el servidor trata el choque como «ya existe» y devuelve esa. Parcial: solo las solicitudes que traen clave. Concurrente, en su propio archivo
-- sin transacción (forma de la 0492: migrar.sh lo aplica fuera de begin/commit, quita lo que quede a medias y comprueba que quedó válido).
-- Idempotente («if not exists»). Las repetidas viejas ya las apartó la 0494 (las guarda como «clave_rep», fuera del alcance de este índice): en la
-- base local no había ninguna. Si aun así quedara una (dos toques simultáneos entre la 0494 y esta), el índice no se construye: migrar.sh quita lo
-- que quedó a medias, se detiene y lo dice con su motivo, y la app anterior sigue sirviendo; se aparta con otra migración y esta corre de nuevo.
-- compatible: la app anterior ya devuelve la solicitud existente con esa clave antes de crear otra; con este índice, un doble toque simultáneo que
-- antes creaba dos solicitudes falla el segundo insert (la persona vuelve a tocar y recibe la primera).
-- Vuelta atrás: drop index concurrently if exists service_requests_clave_uidx (en su propio archivo). Nada se borra.
set lock_timeout = '5s';
set statement_timeout = '5min';
create unique index concurrently if not exists service_requests_clave_uidx on service_requests (user_id, (form->>'clave')) where form ? 'clave';
