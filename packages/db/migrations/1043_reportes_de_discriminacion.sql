-- 1043 · 23 dic · Bienes Raíces, Br-2 (docs/diseno/plan/bienes-raices-completa.md §3 «Cree que lo discriminaron» y §7) · «Creo que me discriminaron».
--   El reporte es un caso de Soporte de siempre (de la persona, tema seguridad, prioridad alta); aquí solo queda de qué negocio y de qué propiedad habla, para tres cosas:
--   que el equipo lo vea al decidir Colas › Vivienda justa, contar los repetidos, y no borrar nada de esa operación mientras siga abierto (vivienda_retenida).
--   El negocio no se entera de que existe ni de quién lo hizo: ninguna pantalla suya lee esta tabla y el caso no lleva su negocio en support_cases.business_id.
--
-- compatible: una tabla y una función nuevas que la app anterior no lee.
-- Vuelta atrás: la app anterior no muestra el botón; la tabla puede quedarse. Repetible; nada se borra.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

create table if not exists housing_reports (
  case_id     bigint primary key references support_cases (id),
  business_id text not null references businesses (id),
  item_id     bigint references items (id),
  city_id     text not null references cities (id),
  created_at  timestamptz not null default now()
);
create index if not exists housing_reports_negocio_idx on housing_reports (business_id, created_at desc);
create index if not exists housing_reports_item_idx on housing_reports (item_id) where item_id is not null;
revoke update, delete on housing_reports from tolatino_app;

-- ¿Hay un reporte abierto de esta persona sobre este negocio? Mientras lo haya, lo que se purga por plazo (visitas, mensajes, papeles) de los dos se queda.
create or replace function vivienda_retenida(p_business text, p_user uuid) returns boolean language sql stable as $$
  select exists (select 1 from housing_reports h join support_cases c on c.id = h.case_id where h.business_id = p_business and c.user_id = p_user and c.status not in ('resolved', 'merged'))
$$;

select tolatino_privilegios();
commit;
