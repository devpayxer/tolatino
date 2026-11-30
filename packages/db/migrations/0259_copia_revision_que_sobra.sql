-- 0259 · El barrido de huérfanas saca la copia de revisión que sobra de una foto ya publicada (30 nov, LAUNCH 9b «Barrido de huérfanas: lo que queda
-- «sin explicar» con su fila viva» y «Revisión de fotos: publicar y volver a ocultar a la vez puede perder la foto»). Después de publicar una foto retenida,
-- su copia de revisión (privado/rev/<uuid>.jpg) sobra; si su borrado falla, quedaba «sin explicar» para siempre. Ahora esa copia sale bajo el candado de
-- la copia (lib/fotos-revision-copia.ts › sacarCopiaRevision, el mismo que la capa 3 toma antes de escribirla) si ninguna fila la nombra y la maestra
-- publicada está entera; si la maestra no está (o es de otro tamaño), la copia es la única que queda y no se borra. El registro de cada archivo
-- (media_orphans) suma dos motivos:
--   · revision_sobra: la copia de revisión de una foto publicada, sacada (o «por sacar» si el almacén no dejó);
--   · revision_sin_maestra: esa copia con la maestra publicada ausente o distinta (otro tamaño u otro ETag): sin explicar (no se borra; aviso a los Admins);
--   · revision_sin_publicar: la copia de revisión de una foto que nadie ve ahora (quitada por su dueño o por el equipo, ninguna fila la nombra): sin
--     explicar (se guarda: si el equipo la restaura y la maestra pública ya no está, vuelve de ella; lib/fotos-revision-copia.ts › prepararVuelta).
-- media_orphans es chica (un renglón por archivo sacado o sin explicar): los checks se validan en el momento.
-- compatible: los checks solo suman valores (la app anterior sigue anotando purgada, cola_hecha, oculta, sin_fila, otra_llave, no_es_foto y oculta_sin_copia, que valen igual, y nunca escribe los nuevos; Sistema › Salud de la app anterior muestra un motivo que no conoce por su clave, sin romperse). Ventana del despliegue (la app anterior saca la copia de revisión sin candado): LAUNCH 9b «Despliegue de la copia de revisión bajo candado».
-- Idempotente; nada se borra.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '60s';

alter table media_orphans drop constraint if exists media_orphans_reason_check;
alter table media_orphans add constraint media_orphans_reason_check
  check (reason in ('purgada', 'cola_hecha', 'oculta', 'sin_fila', 'otra_llave', 'no_es_foto', 'oculta_sin_copia', 'revision_sobra', 'revision_sin_maestra', 'revision_sin_publicar')) not valid;
alter table media_orphans validate constraint media_orphans_reason_check;

-- Los dos checks de la 0250 que atan el estado al motivo no tienen nombre propio (la base les puso media_orphans_check2 y _check3, por su orden): se
-- buscan entre los de nombre puesto por la base (media_orphans_check, _check1, _check2…) por lo que dicen (el motivo y «por_sacar» o «sin_explicar»), y se
-- cambian por los de nombre propio. Acotado a esos nombres: un check futuro con nombre propio que diga «reason» no cae si esta se vuelve a correr.
do $$
declare r record;
begin
  for r in select conname from pg_constraint
            where conrelid = 'media_orphans'::regclass and contype = 'c'
              and conname ~ '^media_orphans_check[0-9]*$'
              and pg_get_constraintdef(oid) ~ 'reason' and pg_get_constraintdef(oid) ~ '(por_sacar|sin_explicar)'
  loop
    execute format('alter table media_orphans drop constraint %I', r.conname);
  end loop;
end $$;

-- Sacada o por sacar: solo lo que el barrido decide sacar (también la copia de revisión que sobra).
alter table media_orphans drop constraint if exists media_orphans_sacada_motivo;
alter table media_orphans add constraint media_orphans_sacada_motivo
  check (state not in ('por_sacar', 'sacada') or reason in ('purgada', 'cola_hecha', 'oculta', 'revision_sobra')) not valid;
alter table media_orphans validate constraint media_orphans_sacada_motivo;

-- Sin explicar: lo que no se borra (también la copia de revisión que es la única que queda).
alter table media_orphans drop constraint if exists media_orphans_sin_explicar_motivo;
alter table media_orphans add constraint media_orphans_sin_explicar_motivo
  check (state <> 'sin_explicar' or reason in ('sin_fila', 'otra_llave', 'no_es_foto', 'oculta_sin_copia', 'revision_sin_maestra', 'revision_sin_publicar')) not valid;
alter table media_orphans validate constraint media_orphans_sin_explicar_motivo;

commit;
