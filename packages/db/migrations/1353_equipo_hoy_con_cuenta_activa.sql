-- 24 dic (Seguridad · S-118; permisos) · Quién es del equipo hoy pide también que su CUENTA esté activa (o solo silenciada en la comunidad): con la cuenta suspendida o cerrada no es de
--   ningún equipo mientras dure, ni para entrar ni para recibir avisos ni repartos. Al levantarse vuelve sola, con las mismas partes. La regla del estado es cuenta_estado, la de la sesión.
--   Quien está saliendo del equipo (leaving, 0619) tampoco cuenta ya. Es la vista vigente entera más esas condiciones; las columnas no cambian y equipo_hoy_puede la sigue. Guardián equipoUnaSolaPuerta; prueba: equipo-cuenta-suspendida.cjs. Idempotente.
begin;
-- Quien renta un espacio (silla) trabaja por su cuenta: de ese negocio abre sus citas («own») y, si se lo dan, lo que se vende y la página. «Hoy y pedidos» le vale como «Mis citas»;
--   Cobros, Mensajes, Equipo, Eventos, Entrega y «todo» no le valen. La lista de la pantalla es DE_RENTA (lib/equipo-partes.ts).
create or replace function partes_de_renta(p text[]) returns text[] language sql immutable as $$
  select coalesce(array_agg(distinct k order by k), '{}') from (select case when x = 'ord' then 'own' else x end as k from unnest(coalesce(p, '{}')) x) q where k in ('own', 'cat', 'page');
$$;
create or replace view equipo_hoy as
  select m.id as member_id, m.business_id, m.user_id, m.kind,
         case when m.kind = 'owner' then array['all']::text[] when m.kind = 'renter' then partes_de_renta(m.panel_access) else coalesce(m.panel_access, '{}'::text[]) end as partes
    from business_members m join businesses b on b.id = m.business_id join users u on u.id = m.user_id
   where m.status = 'active' and m.user_id is not null and m.panel_off_at is null and m.leaving is null and b.status <> 'merged' and cuenta_estado(u.status, u.status_until) in ('active', 'muted');
select tolatino_privilegios();
commit;
