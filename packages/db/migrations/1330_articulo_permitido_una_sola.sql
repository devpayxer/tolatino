-- 1330 · 24 dic · articulo_permitido, una sola: la 0859 (quien cocina en su casa) salió de la definición de la 0570 y perdía lo de la 0807 (en Profesionales, lo escrito a mano pide el
-- permiso si ALGUNA de sus especialidades lo pide). Aquí van las dos condiciones. Guardián controlEnTodoLector.
-- compatible: misma firma y misma respuesta (sí o no). Vuelta atrás: el cuerpo de la 0859. Repetible.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

create or replace function articulo_permitido(p_business text, p_template bigint, p_subcategory text, p_created timestamptz, p_state text default null) returns boolean language plpgsql stable as $$
begin
  return
    -- La plantilla: permiso = la licencia vigente del negocio; abogado = encendida (un apagado normal no oculta lo que un negocio ya creó).
    not exists (select 1 from service_templates t where t.id = p_template
                   and case t.control when 'permiso' then not permiso_vigente(p_business, t.license_need, now(), p_state) when 'abogado' then t.status = 'off' else false end)
    -- La subcategoría: la suya o, sin subcategoría y con TODAS las del negocio con control (en Profesionales basta UNA), las del negocio. Lo publicado antes del control sigue mientras dure su plazo.
    and not exists (select 1 from subcategorias_controladas p
                     where case when p_subcategory is not null then p.subcategory_id = p_subcategory
                                else exists (select 1 from businesses b where b.id = p_business and p.subcategory_id = any(b.subcategory_ids)
                                                and (b.category_id = 'NEG-PRO'
                                                     or not exists (select 1 from unnest(b.subcategory_ids) u(id) where not exists (select 1 from subcategorias_controladas q where q.subcategory_id = u.id)))) end
                       and not (p_state is null and coalesce(p_created < p.control_at, false) and (p.control_grace_until is null or now() < p.control_grace_until))
                       and (p.control = 'abogado' or not permiso_vigente(p_business, p.license_need, now(), p_state)))
    -- 24 dic · La cocina: quien declara que cocina en su casa necesita el permiso de comida casera para todo lo que vende, además de lo de arriba. La misma fecha y el mismo plazo que la
    -- especialidad que ya lo pide (la primera que lo pidió y el plazo más corto).
    and not exists (select 1 from businesses b cross join lateral cocina_de_casa_control() k
                     where b.id = p_business and b.category_id = 'NEG-FOOD' and b.works_from_home
                       and not (p_state is null and coalesce(p_created < k.desde, false) and now() < k.plazo)
                       and not permiso_vigente(p_business, 'licencia_alimentos_casa', now(), p_state));
end $$;

select tolatino_privilegios();
commit;
