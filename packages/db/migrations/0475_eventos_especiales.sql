-- 0475 · C-016 (16 dic, el fundador eligió «Esta noche primero» para «Esta semana» del Inicio): los especiales de un evento, como en los flyers de
-- los bares y discotecas latinos («cubetazo 2×$20 hasta las 10», «hookah gratis hasta las 8», «tacos a $1 toda la noche»). Cada especial es un
-- texto en los dos idiomas y, si tiene hora límite, el minuto del día en que se acaba (0–1439, hora de la ciudad); el Inicio cuenta lo que le queda
-- y lo apaga al pasar. Los escribe el negocio al publicar o editar su evento (se aplican al guardar, como «Antes de ir», tras la revisión de texto) y los ve el Super Admin.
--
-- compatible: columna nueva con valor de fábrica '[]' (la app anterior no la lee ni la escribe); ningún dato cambia.
-- Vuelta atrás: alter table events drop constraint events_specials_forma; alter table events drop column specials;
begin;
set local lock_timeout = '5s';
set local statement_timeout = '2min';

alter table events add column if not exists specials jsonb not null default '[]';

-- Hasta 6 especiales; cada uno {"t": {"es": "…", "en": "…"}, "hasta": 0–1439 | null}. La forma fina la valida la app (lib de eventos).
-- «not valid»: vale para toda escritura nueva sin escanear la tabla con el candado puesto; las filas que ya existen nacen con '[]' y cumplen
-- (se valida en una migración posterior, fuera de esta transacción). El «case» evita que jsonb_array_length falle con algo que no es arreglo.
alter table events add constraint events_specials_forma
  check (case when jsonb_typeof(specials) = 'array' then jsonb_array_length(specials) <= 6 else false end) not valid;

select tolatino_privilegios();

commit;
