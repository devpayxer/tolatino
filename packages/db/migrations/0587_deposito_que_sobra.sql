-- 0587 · 23 dic · Hogar H-1a (docs/diseno/plan/hogar-1a.md; dinero). Decisión DS: en Auto y Hogar, lo que sobre del depósito vuelve a la tarjeta.
--   · operations.surplus_cents: lo que se cobró de más en la app, congelado en el mismo update que cierra la cita. Lo pone la base (disparador), la cierre quien la cierre; lib/deposito-sobra.ts
--     lo devuelve una vez. La rebaja acordada en la Ayuda se lleva su parte primero (help_requests.agreed_due_cents): las dos juntas nunca pasan de lo cobrado de más.
--   · cita_total_final: en Auto y Hogar el total ya no sube hasta el depósito. En lo demás queda el piso de la 0584.
--   · Una visita «Lista» que nadie cierra en `cita_sinmarcar_h` horas se cierra sola, como si el cliente la confirmara, y se avisa; si sigue «trabajando», se le pregunta al negocio.
--   · La cantidad de una cita: Hogar por medida o por hora (hasta 5 cifras). Fuera de Hogar sigue de 1 a 6.
--
-- compatible: columna nula que la app anterior no lee; la regla nueva de la cantidad acepta todo lo que aceptaba la de antes. Si la app anterior cierra una cita entre la migración y su
-- reemplazo, la sobra queda anotada igual y la devuelve el barrido de la nueva. Las citas ya cerradas no se tocan ni se recalculan.
-- Vuelta atrás: volver a crear cita_total_final como en la 0584 y quitar el disparador; la columna puede quedarse.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '2min';

create or replace function cita_total_final(p_op bigint) returns table (total integer, tax integer) language sql stable set search_path = public, pg_temp as $$
  with e as (select x.id, x.base_cents, x.credit_cents from estimates x where x.operation_id = p_op and x.status <> 'superseded' order by x.version desc limit 1),
       l as (select coalesce(sum(coalesce(x.final_cents, x.line_total_cents)), 0) as fin, coalesce(bool_or(not x.is_extra), false) as aprobo,
                    coalesce(sum(case when x.line_total_cents > 0 then round(x.tax_cents::numeric * coalesce(x.final_cents, x.line_total_cents) / x.line_total_cents) else 0 end), 0) as imp
               from estimate_lines x where x.operation_id = p_op and x.decision = 'ok' and (x.is_extra or x.estimate_id = (select e.id from e))),
       b as (select greatest(coalesce(e.base_cents, o.subtotal_cents) - case when l.aprobo then coalesce(e.credit_cents, 0) else 0 end + l.fin,
                             case when coalesce(o.details->>'rubro', '') in ('auto', 'hogar') then 0 else cita_deposito(o.id) end)::integer as bruto, l.imp::integer as imp
               from operations o cross join l left join e on true where o.id = p_op),
       r as (select coalesce(sum(h.agreed_cents), 0)::integer as rebaja from help_requests h where h.operation_id = p_op and h.agreed_state in ('agreed', 'applied'))
  select greatest(0, b.bruto - r.rebaja)::integer,
         (case when r.rebaja > 0 and b.bruto > 0 then round(b.imp::numeric * greatest(0, b.bruto - r.rebaja) / b.bruto) else b.imp end)::integer
    from b cross join r
$$;

-- Lo cobrado en la app (depósito, estimado y extras, menos lo ya devuelto) que pasa del total final, menos la parte que se lleva la rebaja acordada. Lee payments y help_requests como su
-- dueño: el resultado no depende de quién cierra. Un disparador no se puede llamar suelto.
create or replace function operations_sobra() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare v_vuelve bigint; v_rebaja bigint;
begin
  -- Una devolución que va en camino ya cuenta como devuelta.
  select coalesce(sum(p.amount_cents - p.refunded_cents - coalesce((select sum(r.amount_cents) from refunds r where r.payment_id = p.id and r.status = 'pending'), 0)), 0) - new.total_cents
    into v_vuelve from payments p
   where p.operation_id = new.id and p.kind in ('deposit', 'estimate', 'extra') and p.status in ('captured', 'partially_refunded', 'refunded');
  select coalesce(sum(h.agreed_cents), 0) into v_rebaja from help_requests h where h.operation_id = new.id and h.agreed_state = 'agreed';
  new.surplus_cents := greatest(0, greatest(0, v_vuelve) - v_rebaja);
  return new;
end $$;
revoke execute on function operations_sobra() from public;

insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, sms_enlace, biz_pref, title, body) values
  ('cita_cerrada_sola', 'tx', null, false, 'sin_push', true, false, 'cliente', false, null, '{"es":"Tu visita quedó cerrada","en":"Your visit is closed"}',
    '{"es":"Tu visita del {dia} con {negocio} se cerró porque ya estaba terminada y nadie dijo lo contrario. Ábrela si algo no quedó bien.","en":"Your {dia} visit with {negocio} was closed because it was already done and nobody said otherwise. Open it if something is not right."}'),
  ('biz_cita_cerrada_sola', 'biz', null, false, 'sin_push', true, false, 'negocio', false, 'citas', '{"es":"Una visita se cerró sola","en":"A visit closed on its own"}',
    '{"es":"La visita de {cliente} del {dia} estaba lista y se cerró sola. Si te pagó en persona, ábrela para anotar cómo.","en":"The {dia} visit with {cliente} was ready and closed on its own. If they paid you in person, open it to note how."}'),
  ('biz_cita_trabajo', 'biz', null, false, 'sin_push', true, false, 'negocio', false, 'citas', '{"es":"¿Ya terminaste?","en":"Are you done?"}',
    '{"es":"La visita de {cliente} del {dia} sigue abierta. Si ya terminaste, márcala «Lista».","en":"The {dia} visit with {cliente} is still open. If you are done, mark it “Ready”."}')
on conflict (key) do nothing;

select tolatino_privilegios();

-- Al final, justo antes del commit: el candado de la tabla dura lo mínimo. Las reglas van «not valid» y se validan en la 0589.
alter table operations add column if not exists surplus_cents integer;
alter table operations drop constraint if exists operations_surplus_check;
alter table operations add constraint operations_surplus_check check (surplus_cents is null or (surplus_cents >= 0 and kind = 'appointment')) not valid;
alter table operations drop constraint if exists operations_cita_cantidad_chk;
alter table operations add constraint operations_cita_cantidad_chk check (
  kind <> 'appointment'
  or ((not (details ? 'n') or (jsonb_typeof(details->'n') = 'number' and details->>'n' ~ (case when details->>'rubro' = 'hogar' then '^[1-9][0-9]{0,4}$' else '^[1-6]$' end)))
      and (not (details ? 'medida') or (jsonb_typeof(details->'medida') = 'string' and details->>'medida' ~ '^[0-9]{3}/[0-9]{2}R[0-9]{2}$')))) not valid;
drop trigger if exists operations_sobra on operations;
create trigger operations_sobra before update of status on operations for each row
  when (new.kind = 'appointment' and new.status = 'done' and new.status_detail = 'done' and old.status is distinct from 'done' and coalesce(new.details->>'rubro', '') in ('auto', 'hogar'))
  execute function operations_sobra();
commit;
