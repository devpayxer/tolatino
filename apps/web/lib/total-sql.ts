/* PR-1 (Profesionales) · Los dos trozos de SQL que leen el total por escrito desde fuera de su motor (total-escrito.ts): reseñas y Super Admin. Solo texto: sin base ni imports. */
/* Cuál vale, para quien lo lee en su propia consulta (reseñas, Super Admin), con los extras que aceptó: la misma cifra que ven el cliente y la oficina. Con alias o = operations. */
export const TOTAL_VIGENTE_SQL = `(select t.total_cents + coalesce((select sum((t.extras->i->>'cents')::int) from unnest(t.accepted_extras) i), 0)::int from written_totals t where t.operation_id = o.id and t.status <> 'superseded' order by (t.status = 'accepted') desc, t.version desc limit 1)`;
export const CONTRATO_SQL = `exists (select 1 from written_totals t where t.operation_id = o.id and t.status = 'accepted')`;
