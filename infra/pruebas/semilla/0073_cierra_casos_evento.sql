-- Semilla de pruebas · ADM-1 · 0050 aprueba (o pide cambios a) los eventos de 0035 sin cerrar su caso: en Colas quedaban «eventos a revisar» que no se podían decidir
-- ni cerrar. SOLO SANDBOX (decisión I; regla 13). Las semillas ya confirmadas no se editan: esta las completa (así 0050 no vuelve a correr sobre una base que ya la corrió).
-- Cierra igual que al decidir de verdad (lib/evt-revision.ts cerrarCaso): estado, decisión, quién y cuándo. Solo casos abiertos de eventos de ejemplo ya decididos
-- (en vivo o con cambios pedidos, sin un cambio esperando revisión). Nada se borra. Repetible.
begin;

update queue_items q
   set status = 'decided', decision = case e.status when 'live' then 'aprobar' when 'changes' then 'cambios' else 'rechazar' end,
       decided_by = coalesce(e.reviewed_by, a.id), decided_at = coalesce(e.reviewed_at, now())
  from events e, businesses b,
       (select u.id from users u join staff_members s on s.user_id = u.id where u.phone = '+15705550199' and s.role = 'admin' and s.status = 'active') a
 where q.queue = 'evt' and q.subject_kind = 'event' and q.status = 'open' and q.subject_id = e.id::text and b.id = e.business_id and b.is_demo
   and e.status in ('live', 'changes', 'rejected') and e.pending_status is distinct from 'review';

commit;
