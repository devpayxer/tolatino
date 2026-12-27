-- 1240 · Equipo E-1 (docs/diseno/plan/carril-equipo.md) · QUIÉN ES DEL EQUIPO HOY Y CON QUÉ PARTES, dicho una sola vez.
-- Antes cada lectura escribía su propia condición (activo, con cuenta, con su parte del panel…). Desde aquí es UNA:
--   equipo_hoy     la persona, su negocio, qué es (dueña, equipo, silla) y sus partes («all» = todo; la dueña siempre). Solo quien hoy entra al panel:
--                  activa, con cuenta, con su acceso al panel puesto, y de un negocio que no se unió a otro.
--   equipo_hoy_puede   ¿esta persona abre hoy alguna de estas partes de este negocio? («all» vale por cualquiera.)
-- Todo lo que pregunte por permiso o reparta algo al equipo sale de aquí (guardián equipoUnaSolaPuerta). Las fichas públicas, el historial, «no te
-- promuevas» y «no reseñas lo tuyo» siguen leyendo business_members: ahí importa ser de la casa, no poder abrir el panel.
-- compatible: solo crea una vista y una función; no cambia ninguna tabla ni ningún dato. La app de antes no las usa.
begin;

create or replace view equipo_hoy as
  select m.id as member_id, m.business_id, m.user_id, m.kind,
         case when m.kind = 'owner' then array['all']::text[] else coalesce(m.panel_access, '{}'::text[]) end as partes
    from business_members m join businesses b on b.id = m.business_id
   where m.status = 'active' and m.user_id is not null and m.panel_off_at is null and b.status <> 'merged';
comment on view equipo_hoy is 'Quién es del equipo hoy y con qué partes del panel (all = todo). La única lectura para permisos y repartos (guardián equipoUnaSolaPuerta).';

create or replace function equipo_hoy_puede(p_negocio text, p_persona uuid, p_partes text[]) returns boolean
language sql stable parallel safe as $$
  select exists (select 1 from equipo_hoy e where e.business_id = p_negocio and e.user_id = p_persona and e.partes && (p_partes || 'all'::text));
$$;
comment on function equipo_hoy_puede(text, uuid, text[]) is 'Esta persona abre hoy alguna de estas partes de este negocio (all vale por cualquiera).';

commit;
