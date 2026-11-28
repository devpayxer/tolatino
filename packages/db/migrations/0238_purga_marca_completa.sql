-- 0238 · La purga completa deja su marca en la cuenta y el barrido lee solo las que faltan (28 nov, LAUNCH 9b «El barrido de la purga lee cada minuto
-- TODAS las cuentas borradas de la historia»). lib/datos/purgar.ts › purgarVencidas (el barrido, cada minuto) buscaba «delete_at <= now() and status
-- <> 'merged'» sin una corrida completa en purge_runs, en orden de delete_at; una cuenta purgada conserva su delete_at, así que users_borrar_fecha
-- traía TODAS las borradas de la historia y cada una se descartaba contra purge_runs (medido con la carga a escala 0,2 y 100 000 cuentas purgadas, ninguna
-- pendiente: p50 205 / p95 327 ms por vuelta, cada minuto, y crece sin tope con los años).
--   users.purged_at  cuándo quedó completa la purga de la cuenta (lo derivado de purge_runs: la corrida con ok). La pone purgarCuenta en la MISMA
--                    transacción que anota la corrida completa (nunca a mano; nula mientras falte algo) y, para las purgadas antes de esta columna (o
--                    por la versión anterior de la app, que no la conoce), marcarPurgadas en cada vuelta del barrido, por tandas, con la fecha de su
--                    corrida completa.
--   users_purga_pendiente_idx  las cuentas con fecha de borrado y SIN purga completa, en el orden del barrido (delete_at, id), con el «where» de
--                    purgarVencidas y marcarPurgadas palabra por palabra (guardián purgaConMarca): las que están en sus 30 días, las vencidas que
--                    esperan y las purgadas sin marca hasta que una tanda las marca. Una cuenta sale del índice al quedar purgada. users_borrar_fecha
--                    (0124) se queda: Soporte y El Compa (compa_purgar) leen por delete_at.
-- Sin relleno aquí: un update de todas las purgadas sería una sola sentencia larga sobre users, detrás del candado del «add column». Las marca el
-- barrido por tandas (marcarPurgadas, MARCA_TANDA = 1 000 por vuelta: p50 67–101 / p95 84–120 ms por tanda en dos corridas de la carga; 100 tandas
-- para 100 000). Hoy el sandbox tiene 14 cuentas purgadas y producción ninguna (se enciende en la fase 9, con users vacía).
-- Lo que esperan las lecturas y las escrituras: el «add column» (nula, sin valor por omisión: solo cambia el catálogo, no reescribe la tabla) toma
-- ACCESS EXCLUSIVE sobre users y lo guarda hasta el commit, así que nada lee ni escribe users mientras se construye el índice, que lee la tabla entera.
-- Medido en una base desechable con la carga a escala 0,2 (300 388 cuentas, 100 025 con fecha de borrado): el «add column» 2 ms y el índice 60 ms;
-- la transacción entera, 62 ms (el candado, todo ese tiempo). Con 1 M de cuentas, del orden de 200 ms (estimado, lineal; sin medir). Van juntos
-- porque users es chica donde corre esta migración (el sandbox: ~7 000 cuentas; producción, vacía); con users grande, el índice va en una migración
-- propia (solo SHARE: deja leer) o por la vía concurrently de 9o (LAUNCH «Índices sobre tablas grandes en producción»). Con el tope de
-- migracionConTope: si users está ocupada al pedir su candado, falla en 5 s sin aplicar nada y migrar.sh reintenta.
-- compatible: solo una columna nula sin valor por omisión que la app anterior no lee ni escribe (sus insert y update de users no la nombran) y un
-- índice nuevo, no único y sin condición que valide algo: la app anterior lee y escribe users exactamente igual.
-- Idempotente; nada se borra.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

alter table users add column if not exists purged_at timestamptz;
create index if not exists users_purga_pendiente_idx on users (delete_at, id) where delete_at is not null and purged_at is null and status <> 'merged';

commit;
