-- 1045 · 23 dic · Bienes Raíces, Br-2 (docs/diseno/plan/bienes-raices-completa.md §5, regla 2) · Lo que faltaba por marcar en la revisión de vivienda justa (1041):
--   · las opciones de un servicio (el grupo y cada opción);
--   · las opciones de una encuesta y el día y la hora de un aviso, en Novedades.
--   Lo que ya estaba guardado en esos dos sitios se marca para el repaso.
--
-- compatible: los mismos disparadores, atentos a más columnas; ninguna tabla cambia.
-- Vuelta atrás: volver a crear los dos disparadores como en 1041. Repetible.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '2min';

drop trigger if exists items_vivienda on items;
create trigger items_vivienda after insert or update of name, descr, svc_opts, status, removed_at on items for each row execute function vivienda_marcar('item', 'business_id', 'id');
drop trigger if exists business_posts_vivienda on business_posts;
create trigger business_posts_vivienda after insert or update of title, body, poll, aviso, status, hidden_at on business_posts for each row execute function vivienda_marcar('post', 'business_id', 'id');

update fair_housing_texts f set checked_at = null, marked_at = now()
 where (f.source = 'item' and exists (select 1 from items i where i.id::text = f.source_id and jsonb_typeof(i.svc_opts) = 'array' and i.svc_opts <> '[]'::jsonb))
    or (f.source = 'post' and exists (select 1 from business_posts p where p.id::text = f.source_id and (p.poll is not null or p.aviso is not null)));

select tolatino_privilegios();
commit;
