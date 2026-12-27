-- 0808 · Seguridad · S-36 · operations_cifras: lo que Analítica lee de una operación, y nada más: su estado, sus horas, su total y las claves de «details»
-- que son estadística (rubro, k, item_id, svcId, est_cents, como, cobroMitad y, del seguro, solo si lo aceptan: nulo cuando la persona paga por
-- su cuenta, y sigue saliendo cuando la cita ya se purgó y del seguro queda solo eso). Es la única puerta de tolatino_lectura
-- a «details» (la 0809 le quita la columna): una clave nueva entra aquí, en una migración nueva, con su uso en lib/admin-analitica.ts.
-- La vista corre como su dueño (basta su select) y el planificador la abre: los índices de operations sirven igual. Solo lectura, también para la app.
-- La lista viva es packages/db/lectura.json; la cuidan los guardianes lecturaSoloAnalitica y cifrasDeOperaciones.
-- Idempotente (create or replace, grant y revoke se pueden repetir). compatible: solo agrega; la app anterior no la nombra.
-- Vuelta atrás: ninguna hace falta (una vista que nadie lee); si se quiere quitar, después de la vuelta atrás de la 0809: drop view operations_cifras;
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

create or replace view operations_cifras as
  select o.id, o.kind, o.city_id, o.business_id, o.status, o.status_detail, o.mode, o.pay_mode, o.total_cents,
         o.sent_at, o.answer_from, o.answered_at, o.confirmed_at, o.cancelled_by, o.cancel_reason,
         o.details->>'rubro' as rubro, o.details->>'k' as k, o.details->>'item_id' as item_id, o.details->>'svcId' as svc_id,
         o.details->>'est_cents' as est_cents, o.details->>'como' as como, o.details->>'cobroMitad' as cobro_mitad,
         case when coalesce(o.details->'seguro'->>'kind', '') <> 'none' then o.details->'seguro'->>'acepta' end as seguro_acepta
    from operations o;

revoke insert, update, delete on operations_cifras from tolatino_app;
grant select on operations_cifras to tolatino_lectura;

commit;
