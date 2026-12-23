-- 0551 · 22 dic (Productos P-2, revisión) · Un encargo aceptado que nadie marcó «recogido» deja de estar vivo 30 días después de su fecha: el negocio deja de
--   ver la foto y el borrado de una cuenta termina. Antes quedaba vivo para siempre.
-- compatible: mismas funciones y firmas de la 0543; solo cierra antes. Vuelta atrás: aplicar otra vez las dos funciones de la 0543. Idempotente. Nada se borra.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

create or replace function encargo_foto_negocio(p_op bigint) returns boolean language sql stable as $$
  select not exists (select 1 from operation_encargos e join operations o on o.id = e.operation_id
                      where e.operation_id = p_op
                        and case when o.status in ('pending', 'change_proposed', 'confirmed') then e.fecha < (now() - interval '30 days')::date
                                 else coalesce(o.done_at, o.cancelled_at, o.answered_at, o.respond_by, o.updated_at) <= now() - interval '30 days' end) $$;

create or replace function encargo_vivo(p_op bigint) returns boolean language sql stable as $$
  select exists (select 1 from operation_encargos e join operations o on o.id = e.operation_id
                  where e.operation_id = p_op and o.status in ('pending', 'change_proposed', 'confirmed') and e.fecha >= (now() - interval '30 days')::date) $$;

commit;
