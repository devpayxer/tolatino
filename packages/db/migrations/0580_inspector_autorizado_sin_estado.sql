-- 0580 · 22 dic · Auto, retoques de cierre (DG: To'Latino es para todo Estados Unidos): la etiqueta del inspector deja de nombrar un estado. Solo si nadie la cambió desde el Super Admin
-- (Catálogo › Etiquetas de Auto); la clave interna (inspector_pa) no se ve y sigue igual.
-- compatible: cambia un texto. Vuelta atrás: se edita en el mismo sitio. Repetible.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';
update esp_etiquetas set es = 'Inspector autorizado por el estado', en = 'State-authorized inspector' where clave = 'inspector_pa' and es = 'Inspector autorizado de PA' and en = 'PA authorized inspector';
commit;
