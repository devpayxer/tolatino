-- Seguridad · S-36 · Lo privado de una inscripción (lib/ninos-privado.ts, lib/inscripciones.ts).
-- (1) op_private admite el motivo 'otro': la nota de «Para otra persona» en Cursos y Deporte, cifrada como la de Iglesias y la del niño.
-- (2) Un índice parcial para el barrido: lo que falta por borrar. El de lo que falta por cifrar va aparte, concurrente (0820).
-- (3) conversacion_reservada() y hilo_reservado(): qué conversaciones y reseñas van vacías en lo que arma el equipo (lib/datos/exportar.ts). Ante la duda, reservada.
-- Repetible: dos veces deja lo mismo.
-- compatible: el check solo agrega 'otro'
-- Vuelta atrás (la app anterior funciona con esto puesto; solo si hiciera falta quitarlo, y sin filas con motivo 'otro'):
--   begin; drop function if exists hilo_reservado(bigint); drop function if exists conversacion_reservada(text); drop index if exists op_private_insc_por_borrar_idx;
--   alter table op_private drop constraint op_private_reason_check; alter table op_private add constraint op_private_reason_check check (reason in
--   ('nuevo','seguimiento','receta','papeles','chequeo','primera','caso','carta','fecha','destinatario','nino','casa','fe')); commit;
begin;
set local lock_timeout = '5s';
set local statement_timeout = '2min';

alter table op_private drop constraint if exists op_private_reason_check;
alter table op_private add constraint op_private_reason_check
  check (reason in ('nuevo', 'seguimiento', 'receta', 'papeles', 'chequeo', 'primera', 'caso', 'carta', 'fecha', 'destinatario', 'nino', 'casa', 'fe', 'otro'));

create index if not exists op_private_insc_por_borrar_idx on op_private (operation_id) where reason in ('nino', 'fe', 'otro') and note_enc is not null;

create or replace function conversacion_reservada(p_negocio text) returns boolean language sql stable as $$
  select coalesce((select b.category_id = 'NEG-PRO' or negocio_delicado(b.id) from businesses b where b.id = p_negocio), true)
$$;
create or replace function hilo_reservado(p_hilo bigint) returns boolean language sql stable as $$
  select coalesce((select conversacion_reservada(h.business_id) from chat_threads h where h.id = p_hilo), true)
$$;
-- Corre como su dueño: chat_threads tiene RLS y quien pregunta por un hilo que no ve recibiría «reservado» siempre. Solo contesta sí o no.
alter function hilo_reservado(bigint) security definer set search_path = public, pg_temp;
revoke execute on function hilo_reservado(bigint) from public;
grant execute on function hilo_reservado(bigint) to tolatino_app;

commit;
