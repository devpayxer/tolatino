import "server-only";
/* MER-0a · El total real de un pedido del mercado para las listas de la persona (Mi cuenta), en la misma consulta de la página: la cuenta de lib/mercado.ts › totales
   (lo que pesó, su impuesto, el envío y los cargos sobre lo que recibe). null si todavía no se lo mandaron pesado, si no se dio o si es al por mayor (lib/mayoreo.ts).
   Se interpola en una consulta cuyo alias de operations es `o`. */
export const MERC_REAL_SQL = `case when o.kind = 'market_order' and not o.mayoreo and (o.status = 'done' or (o.status = 'confirmed' and coalesce(o.status_detail, 'preparando') <> 'preparando')) then
  (select z.sub + z.tax + case when z.sub > 0 then coalesce(o.delivery_cents, 0) else 0 end + k.servicio + k.pequeno
     from (select coalesce(sum(l.final_cents), 0)::int as sub, coalesce(sum(round(l.final_cents * tasa_de_linea(l) / 100)), 0)::int as tax from operation_lines l where l.operation_id = o.id) z
     cross join lateral cargos_de_lo_recibido(o.margin_rule_id, o.service_fee_cents, o.small_order_fee_cents, z.sub) k)::int end`;
