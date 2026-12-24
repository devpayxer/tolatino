-- 1126 · 23 dic · De dónde es una foto desde que se sube: el lugar que la persona eligió (foto_destino), las que eligió juntas (foto_envio), cuál era
-- de ellas (foto_orden) y cuántas eran (foto_total). Lo guarda la subida (lib/foto-propia.ts › deDonde) para decirle a quien la subió qué foto es sin enseñársela, también si no llegó a
-- ponerse en ningún lado. Opcionales: las de antes quedan sin dato («Subida desde tu cuenta»). El servidor solo acepta los lugares de su lista.
-- Sin valor por defecto, sin restricción y sin índice: no recorre ni reescribe la tabla (se leen por la foto y por quien la subió, media_subidas_idx).
-- La tabla conserva sus permisos y sus políticas: no hay tabla ni función nueva. Idempotente.
-- compatible: solo columnas nuevas que admiten null; la app anterior no las nombra y sigue leyendo y escribiendo media igual.
-- Vuelta atrás: la app anterior las ignora; pueden quedarse. Nada se borra.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';
alter table media add column if not exists foto_destino text;
alter table media add column if not exists foto_envio uuid;
alter table media add column if not exists foto_orden smallint;
alter table media add column if not exists foto_total smallint;
commit;
