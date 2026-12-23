-- 0523 · 22 dic · Permiso propio para encender el catálogo de una categoría (catálogo abierto, CA-4; plan del 21 dic, cambio 8 de su revisión).
-- Encender o apagar la «Experiencia por subcategoría» de una categoría (categories.catalog_on) y cambiar el tipo de negocio de una subcategoría
-- (subcategories.business_type) cambian el flujo de negocios ya publicados: piden más que editar el catálogo. Aquí nace la acción «encender» en
-- role_permissions y la sección «cat» la recibe, solo para el rol Admin (los demás roles la tienen en falso, como cada casilla de la matriz).
--
-- compatible: solo agrega (un valor más en el check de role_permissions.action y una fila por rol); la app anterior no pregunta por cat:encender y la
-- matriz de Sistema › Permisos lista sus cinco acciones de siempre (esta no sale como columna: es solo de la sección Catálogo).
-- Vuelta atrás: delete from role_permissions where action = 'encender'; y volver el check a ('ver', 'editar', 'aprobar', 'retirar', 'exportar').
begin;
set local lock_timeout = '5s';
set local statement_timeout = '2min';

alter table role_permissions drop constraint if exists role_permissions_action_check;
alter table role_permissions add constraint role_permissions_action_check check (action in ('ver', 'editar', 'aprobar', 'retirar', 'exportar', 'encender'));

-- on conflict do nothing: si alguien ya la cambió, se respeta.
insert into role_permissions (role, section, action, allowed)
select r.key, 'cat', 'encender', r.key = 'admin' from staff_roles r
on conflict (role, section, action) do nothing;

commit;
