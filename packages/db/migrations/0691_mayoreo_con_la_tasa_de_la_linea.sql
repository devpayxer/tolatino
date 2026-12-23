-- 0691 · 23 dic (Productos P-3 con la porción C) · El mayoreo cobra y guarda el impuesto con la tasa exacta de cada línea (0585, tres decimales).
--   · mayoreo_cuenta: la misma de la 0557, con tasa_de_linea(l) en vez de una sola de las dos columnas.
--   · operation_lines_mayoreo: la misma de la 0557; la tasa exacta de la línea tampoco cambia después de pedir.
--   Va aparte porque usa la 0585: en una base nueva la 0557 se aplica antes que ella; en una que ya la tiene, después. Así las dos quedan igual.
-- compatible: mismas firmas y mismos resultados con una tasa de dos decimales. Vuelta atrás: las dos funciones y el disparador de la 0557. Repetible.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

create or replace function mayoreo_cuenta(p_op bigint, out sub integer, out tax integer, out envio integer, out cargos integer, out total integer) language sql stable as $$
  select z.sub, z.tax, case when z.sub > 0 then z.envio else 0 end, case when z.sub > 0 then z.cargos else 0 end, case when z.sub > 0 then z.sub + z.tax + z.envio + z.cargos else 0 end
    from (select coalesce(sum(l.unit_price_cents * (l.qty - m.q_falta)), 0)::int as sub, coalesce(sum(round(l.unit_price_cents * (l.qty - m.q_falta) * tasa_de_linea(l) / 100)), 0)::int as tax,
                 max(o.delivery_cents)::int as envio, max(g.servicio + g.pequeno)::int as cargos
            from operations o cross join lateral mayoreo_cargos(o.id) g join operation_lines l on l.operation_id = o.id and l.status = 'ok' join operation_line_mayoreo m on m.line_id = l.id where o.id = p_op and o.mayoreo) z $$;

create or replace function operation_lines_mayoreo() returns trigger language plpgsql as $$
declare o record; caja boolean; rest boolean;
begin
  select x.mayoreo, x.status into o from operations x where x.id = new.operation_id;
  if tg_op = 'INSERT' then
    caja := new.item_id is not null and exists (select 1 from item_mayoreo m where m.item_id = new.item_id and m.enabled);
    if not o.mayoreo then
      if caja then raise exception 'mayoreo: una caja solo va en un pedido al por mayor' using errcode = '23514', hint = 'mayoreo_aparte'; end if;
      return new;
    end if;
    if not caja then raise exception 'mayoreo: ese artículo no se vende por caja' using errcode = '23514', hint = 'mayoreo_no_es_caja'; end if;
    select (i.age_min > 0 or i.alcohol_class is not null or i.restricted is not null) into rest from items i where i.id = new.item_id;
    if rest then raise exception 'mayoreo: un artículo restringido no va al por mayor' using errcode = '23514', hint = 'mayoreo_restringido'; end if;
    if new.weight_est is not null or new.line_total_cents <> new.unit_price_cents * new.qty then raise exception 'mayoreo: el total de la línea es su precio por sus cajas' using errcode = '23514', hint = 'mayoreo_linea'; end if;
    return new;
  end if;
  if not o.mayoreo then return new; end if;
  if (new.operation_id, new.item_id, new.unit_price_cents, new.tax_pct, new.tax_pct_exact, new.weight_est, new.weight_final) is distinct from (old.operation_id, old.item_id, old.unit_price_cents, old.tax_pct, old.tax_pct_exact, old.weight_est, old.weight_final)
     or new.qty > old.qty or new.line_total_cents <> new.unit_price_cents * new.qty or (new.status <> old.status and (old.status <> 'ok' or new.status <> 'out')) then
    raise exception 'mayoreo: una línea solo baja de cantidad, con el precio que vio la persona' using errcode = '23514', hint = 'mayoreo_sube';
  end if;
  if (new.qty, new.status) is distinct from (old.qty, old.status) and o.status <> 'pending' then
    raise exception 'mayoreo: después de aceptar las líneas no cambian' using errcode = '23514', hint = 'mayoreo_aceptado';
  end if;
  return new;
end $$;
drop trigger if exists operation_lines_mayoreo on operation_lines;
create trigger operation_lines_mayoreo before insert or update of operation_id, item_id, qty, unit_price_cents, line_total_cents, tax_pct, tax_pct_exact, weight_est, weight_final, status on operation_lines
  for each row execute function operation_lines_mayoreo();

select tolatino_privilegios();
commit;
