-- 1253 · Equipo (unión con Belleza, 0619) · QUIEN ESTÁ SALIENDO YA NO ES DEL EQUIPO HOY.
-- A quien se quita con citas por decidir su fila sigue activa hasta que se decidan (business_members.leaving, 0619), pero su acceso se corta en ese toque: ni panel, ni «Mis citas», ni avisos del negocio.
-- Es la vista de 1240 con una condición más: todo lo que pregunta por permisos o reparte algo al equipo sale de ella.
-- compatible: mismas columnas; la app de antes lee lo mismo, sin quien está saliendo.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';
create or replace view equipo_hoy as
  select m.id as member_id, m.business_id, m.user_id, m.kind,
         case when m.kind = 'owner' then array['all']::text[] else coalesce(m.panel_access, '{}'::text[]) end as partes
    from business_members m join businesses b on b.id = m.business_id
   where m.status = 'active' and m.user_id is not null and m.panel_off_at is null and m.leaving is null and b.status <> 'merged';
select tolatino_privilegios();
commit;
