-- 0432 · 9dd-6 (cuarta revisión) · DoorDash Drive: la devolución al cliente DESPUÉS de un recobro ya no se parte. Lo escribe un modelo y lo revisa otro
-- (regla 14). Con un reverso de Drive en el pedido, al cliente se le hace UNA devolución (una fila, una llave) que paga To'Latino de su saldo
-- (refunds.keep_transfer) y lo que le toca al negocio se le cobra aparte, como reverso de su transferencia, en este libro (como DoorDash y Uber Eats:
-- devuelven desde la plataforma y ajustan al comercio por su lado).
-- (1) drive_recoveries.kind = 'refund_share': la parte del negocio de UNA devolución (refund_id, una por devolución), anotada en la MISMA transacción que
--     la devolución (la base lo exige: la devolución es de esta transacción, sigue pendiente y es keep_transfer de un cobro con destino de ese pedido).
--     Nunca más de lo que una devolución estándar le habría quitado (en proporción, hacia abajo) ni de lo que queda de su transferencia (lo transferido,
--     menos las estándar en proporción, menos lo revertido por Drive, menos las partes vivas). Solo cuenta mientras su devolución vive (pendiente o hecha)
--     o si Stripe ya la revirtió: la de una devolución fallida que no salió no se manda ni se resta. No pasa por el tope de «lo que DoorDash cobró»: no
--     es un recobro de la entrega.
-- (2) drive_recovery_results: también lleva lo que Stripe contestó a esa parte (un reverso de transferencia más).
-- (3) drive_recobro_pedido: parte_cents (lo revertido por devoluciones, hecho) al final; pendientes cuenta también las partes sin hacer de una devolución hecha.
-- (4) refunds_conserva_drive, otra vez (lo de 0423 más): con un reverso de Drive en el pedido, una devolución de su cobro con destino que NO es
--     keep_transfer solo puede ser la del propio cierre (llave «drive-dev-<entrega>-p<cobro>» de un cierre de ESA entrega y ESE pedido que no paga To'Latino:
--     el plan del cierre ya la contó antes de su reverso).
--     Cualquier otra tocaría una transferencia que ya no alcanza (Stripe la rechaza o la topa): no existe.
-- (5) Quinta revisión (menores de 95ff91ae): 'share_credit' = lo que de la parte del negocio de una devolución YA estaba cobrado por una parte huérfana
--     (la de una devolución que Stripe dio después por fallida con su parte ya revertida: drive_parte_huerfana); así la devolución que se hace otra vez
--     no le cobra dos veces. Va con su devolución, como la parte, y no pasa por Stripe. La devolución estándar del cierre se reconoce por SU cierre
--     (drive_closures de esa entrega, de ese pedido, que no paga To'Latino), no por la forma de la llave.
-- compatible: columna nueva con null; el tipo nuevo no existía (nadie lo lee); la vista suma una columna al final; el trigger de refunds solo mira pedidos
-- con un reverso de Drive (no existen fuera de pruebas: «reparto.drive» apagado). Volver atrás: drive_recoveries_antes, drive_recovery_results_antes y
-- refunds_conserva_drive de 0423; lo demás queda (la app anterior no lo lee).
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

-- ════════════════════ (1) La parte del negocio de una devolución ════════════════════
alter table drive_recoveries add column if not exists refund_id bigint references refunds (id);
alter table drive_recoveries drop constraint if exists drive_recoveries_kind_check;
alter table drive_recoveries add constraint drive_recoveries_kind_check check (kind in ('reverse', 'return', 'carry', 'carry_settled', 'refund_share', 'share_credit')) not valid;
alter table drive_recoveries validate constraint drive_recoveries_kind_check;
-- El tope de $1,000 por movimiento sigue para el recobro de la entrega; la parte de una devolución sigue al cobro (como el libro: hasta $10,000).
alter table drive_recoveries drop constraint if exists drive_recoveries_amount_cents_check;
alter table drive_recoveries add constraint drive_recoveries_amount_cents_check check (amount_cents >= 1 and amount_cents <= case when kind in ('refund_share', 'share_credit') then 1000000 else 100000 end) not valid;
alter table drive_recoveries validate constraint drive_recoveries_amount_cents_check;
alter table drive_recoveries drop constraint if exists drive_recoveries_parte_check;
alter table drive_recoveries add constraint drive_recoveries_parte_check check ((kind in ('refund_share', 'share_credit')) = (refund_id is not null)) not valid;
alter table drive_recoveries validate constraint drive_recoveries_parte_check;
-- Una parte (y, si toca, un crédito) por devolución.
create unique index if not exists drive_recoveries_una_parte on drive_recoveries (refund_id, kind) where refund_id is not null;
-- El barrido de las partes que falta mandar a Stripe (lib/drive-dinero.ts › reintentarRecobrosDrive), por antigüedad.
create index if not exists drive_recoveries_parte_por_mandar on drive_recoveries (created_at) where kind = 'refund_share';

-- Lo que queda de la transferencia de un cobro con destino: lo transferido (cobro − comisión), menos lo que se llevaron las devoluciones estándar vivas
-- (en proporción, hacia abajo, como Stripe), menos lo revertido por Drive, menos las partes de devoluciones vivas (o ya revertidas en Stripe). Un derivado.
create or replace function drive_transferencia_resta(p_payment bigint) returns integer language sql stable as $$
  select (p.amount_cents - p.fee_cents)
       - coalesce((coalesce((select sum(k.amount_cents) from refunds k where k.payment_id = p.id and k.status in ('pending', 'done') and not k.keep_transfer), 0)::bigint
            * (p.amount_cents - p.fee_cents) / nullif(p.amount_cents, 0))::integer, 0)
       - coalesce((select sum(x.amount_cents) from drive_recoveries x where x.operation_id = p.operation_id and x.kind = 'reverse'), 0)::integer
       - coalesce((select sum(x.amount_cents) from drive_recoveries x join refunds k on k.id = x.refund_id
                    where x.kind = 'refund_share' and k.payment_id = p.id
                      and (k.status in ('pending', 'done') or exists (select 1 from drive_recovery_results z where z.recovery_id = x.id and z.outcome = 'done'))), 0)::integer
    from payments p where p.id = p_payment
$$;

-- Lo ya cobrado al negocio por partes HUÉRFANAS de un cobro (su devolución quedó fallida, sin resolver a mano, y Stripe ya había revertido la parte),
-- menos lo que de eso ya cuenta para devoluciones vivas (share_credit). Lo que queda es crédito del negocio para la parte de la próxima devolución.
create or replace function drive_parte_huerfana(p_payment bigint) returns integer language sql stable as $$
  select (coalesce((select sum(x.amount_cents) from drive_recoveries x join refunds k on k.id = x.refund_id
                     where x.kind = 'refund_share' and k.payment_id = p_payment and k.status = 'failed' and k.manual_at is null
                       and exists (select 1 from drive_recovery_results z where z.recovery_id = x.id and z.outcome = 'done')), 0)
        - coalesce((select sum(x.amount_cents) from drive_recoveries x join refunds k on k.id = x.refund_id
                     where x.kind = 'share_credit' and k.payment_id = p_payment and (k.status in ('pending', 'done') or k.manual_at is not null)), 0))::integer
$$;

create or replace function drive_recoveries_antes() returns trigger language plpgsql as $$
declare d drive_deliveries; s operation_drive_splits; tomado integer; devuelto integer; deuda integer; dv refunds; p payments;
begin
  if exists (select 1 from drive_recoveries x where x.idem_key = new.idem_key) then return null; end if;
  select * into d from drive_deliveries where id = new.delivery_id for update;
  if d.id is null or d.accepted_at is null then
    raise exception 'drive: no hay recobro sin una entrega aceptada' using errcode = '23514', hint = 'drive_recobro';
  end if;
  -- Al CIERRE de la entrega, nunca antes (un reintento o una cancelación no recobran y devuelven: cobran una vez lo que DoorDash cobró de verdad).
  if not exists (select 1 from drive_closures k where k.delivery_id = d.id) then
    raise exception 'drive: el recobro va con el cierre de la entrega' using errcode = '23514', hint = 'drive_recobro';
  end if;
  new.city_id := d.city_id; new.business_id := d.business_id; new.operation_id := d.operation_id; new.created_at := now();
  if new.kind in ('refund_share', 'share_credit') then
    -- 0432 · La parte del negocio de una devolución que pagó To'Latino: con SU devolución, en la misma transacción (quien la anota tiene el candado del
    -- cobro: dos devoluciones del mismo cobro van una detrás de la otra), de un cobro con destino de este pedido y después del reverso de Drive.
    select * into dv from refunds where id = new.refund_id;
    select * into p from payments where id = dv.payment_id;
    if dv.id is null or not dv.keep_transfer or dv.status <> 'pending' or dv.created_at <> now() or p.operation_id is distinct from d.operation_id or p.transfer_group is not null
       or not exists (select 1 from drive_recoveries r where r.operation_id = d.operation_id and r.kind = 'reverse') then
      raise exception 'drive: la parte del negocio va con su devolución, en la misma transacción' using errcode = '23514', hint = 'drive_parte';
    end if;
    -- La parte y su crédito, juntos, nunca más que la proporción de esa devolución.
    if new.amount_cents + coalesce((select sum(x.amount_cents) from drive_recoveries x where x.refund_id = dv.id), 0) > (dv.amount_cents::bigint * (p.amount_cents - p.fee_cents) / nullif(p.amount_cents, 0)) then
      raise exception 'drive: al negocio no se le cobra de una devolución más que su parte' using errcode = '23514', hint = 'drive_parte';
    end if;
    if new.kind = 'share_credit' then
      if new.amount_cents > drive_parte_huerfana(p.id) then
        raise exception 'drive: no se le cuenta al negocio más de lo que ya se le cobró de una devolución fallida' using errcode = '23514', hint = 'drive_parte';
      end if;
      return new;
    end if;
    if new.amount_cents > drive_transferencia_resta(p.id) then
      raise exception 'drive: la parte del negocio no pasa de lo que queda de su transferencia' using errcode = '23514', hint = 'drive_parte';
    end if;
    return new;
  end if;
  -- Lo que se le tomó al negocio (reversos), lo que se le devolvió y lo que debe (deuda viva).
  tomado := coalesce((select sum(r.amount_cents) from drive_recoveries r where r.operation_id = d.operation_id and r.kind = 'reverse'), 0);
  devuelto := coalesce((select sum(r.amount_cents) from drive_recoveries r where r.operation_id = d.operation_id and r.kind = 'return'), 0);
  deuda := coalesce((select sum(case r.kind when 'carry' then r.amount_cents else -r.amount_cents end) from drive_recoveries r
                      where r.operation_id = d.operation_id and r.kind in ('carry', 'carry_settled')), 0);
  if new.kind in ('reverse', 'carry') then
    if coalesce((select sum(case r.kind when 'carry_settled' then -r.amount_cents else r.amount_cents end) from drive_recoveries r
                  where r.delivery_id = d.id and r.kind in ('reverse', 'carry', 'carry_settled')), 0) + new.amount_cents > drive_cobrado_entrega(d.id) then
      raise exception 'drive: no se recobra al negocio más de lo que DoorDash cobró por la entrega' using errcode = '23514', hint = 'drive_recobro';
    end if;
  elsif new.kind = 'return' then
    if new.amount_cents > tomado - devuelto then raise exception 'drive: no se devuelve más de lo recobrado' using errcode = '23514', hint = 'drive_recobro'; end if;
    -- Al negocio vuelve, como mucho, lo que cubrió de su bolsillo (N = costo − lo que pagó el cliente por la entrega), sumando todas las devoluciones:
    -- dos créditos de DoorDash con referencia distinta no devuelven N dos veces.
    select * into s from operation_drive_splits where operation_id = d.operation_id;
    if new.amount_cents > greatest(0, d.fee_cents + d.tax_cents - s.customer_cents) - devuelto then
      raise exception 'drive: al negocio no se le devuelve más de lo que cubrió' using errcode = '23514', hint = 'drive_recobro';
    end if;
  else
    if new.amount_cents > deuda then raise exception 'drive: no se salda más de lo que se debe' using errcode = '23514', hint = 'drive_recobro'; end if;
  end if;
  return new;
end $$;

-- ════════════════════ (2) Lo que contestó Stripe, también a la parte ════════════════════
create or replace function drive_recovery_results_antes() returns trigger language plpgsql as $$
declare r drive_recoveries;
begin
  -- Sin candado sobre el recobro (solo de inserción): el índice único deja un solo «done».
  select * into r from drive_recoveries where id = new.recovery_id;
  if r.kind not in ('reverse', 'return', 'refund_share') then raise exception 'drive: la deuda no pasa por Stripe' using errcode = '23514', hint = 'drive_recobro'; end if;
  if exists (select 1 from drive_recovery_results x where x.recovery_id = r.id and x.outcome = 'done') then return null; end if;
  new.city_id := r.city_id; new.created_at := now();
  return new;
end $$;

-- ════════════════════ (3) Lo del negocio por pedido ════════════════════
create or replace view drive_recobro_pedido as
  select r.operation_id, max(r.business_id) as business_id, max(r.city_id) as city_id,
         coalesce(sum(r.amount_cents) filter (where r.kind = 'reverse' and exists (select 1 from drive_recovery_results x where x.recovery_id = r.id and x.outcome = 'done')), 0)::integer as revertido_cents,
         coalesce(sum(r.amount_cents) filter (where r.kind = 'return' and exists (select 1 from drive_recovery_results x where x.recovery_id = r.id and x.outcome = 'done')), 0)::integer as devuelto_cents,
         coalesce(sum(case r.kind when 'carry' then r.amount_cents when 'carry_settled' then -r.amount_cents else 0 end), 0)::integer as deuda_cents,
         count(*) filter (where (r.kind in ('reverse', 'return') or (r.kind = 'refund_share' and exists (select 1 from refunds k where k.id = r.refund_id and k.status = 'done')))
                            and not exists (select 1 from drive_recovery_results x where x.recovery_id = r.id and x.outcome = 'done'))::integer as pendientes,
         coalesce(sum(r.amount_cents) filter (where r.kind = 'refund_share' and exists (select 1 from drive_recovery_results x where x.recovery_id = r.id and x.outcome = 'done')), 0)::integer as parte_cents
    from drive_recoveries r group by r.operation_id;

-- ════════════════════ (4) Después del reverso de Drive, al cliente le devuelve To'Latino ════════════════════
create or replace function refunds_conserva_drive() returns trigger language plpgsql as $$
begin
  if new.keep_transfer and not exists (select 1 from payments p join drive_recoveries r on r.operation_id = p.operation_id and r.kind = 'reverse' where p.id = new.payment_id) then
    raise exception 'drive: una devolución que no toca lo del negocio solo va después del recobro de DoorDash' using errcode = '23514', hint = 'drive_conserva';
  end if;
  if not new.keep_transfer and exists (select 1 from payments p join drive_recoveries r on r.operation_id = p.operation_id and r.kind = 'reverse' where p.id = new.payment_id)
     and not exists (select 1 from drive_closures k join payments p on p.operation_id = k.operation_id
                      where p.id = new.payment_id and not k.keep_transfer and k.customer_refund_cents > 0 and new.idem_key = 'drive-dev-' || k.delivery_id || '-p' || p.id)
     and exists (select 1 from payments p where p.id = new.payment_id and p.transfer_group is null) then
    raise exception 'drive: después del recobro de DoorDash, la devolución al cliente la paga To''Latino y lo del negocio va aparte' using errcode = '23514', hint = 'drive_conserva';
  end if;
  return new;
end $$;

select tolatino_privilegios();

commit;
