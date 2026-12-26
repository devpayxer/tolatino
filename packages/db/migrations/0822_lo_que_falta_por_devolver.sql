-- 24 dic · Boletos: lo que falta por devolver cuando el banco cierra una disputa a nuestro favor, y «Resolver a mano» sin saber si Stripe ya la hizo.
--   (1) Una devolución que Stripe no hizo (el cobro estaba en disputa) la vuelve a hacer el SISTEMA cuando esa disputa se gana: misma regla que «Devolver otra vez»
--       (mismo cobro, mismo monto, la fallida con candado), con la llave fija de la disputa (evtdsp-<disputa>). Hasta hoy solo la pedía una persona del equipo.
--   (2) Una devolución de boletos ya mandada, cuando Stripe dice que volvió más de lo que tenemos cerrado y esa cabe en la diferencia, no se marca a mano sin que la última
--       consulta a Stripe, hecha después del último envío, diga que no la hizo.
--   (3) El aviso a la persona: por qué le vuelve ese dinero.
-- compatible: la app anterior nunca escribe evtdsp-…; «Resolver a mano» ya consulta a Stripe antes de marcar, así que solo cambia el caso dudoso (lo rechaza, sin tocar nada).
-- Vuelta atrás: volver a crear refunds_otra_vez() como en 0209, drop trigger refunds_a_mano_en_duda on refunds, drop function bol_cobro_de_mas(bigint); la plantilla puede quedarse.
begin;

-- El cobro que sobra de una orden: hay otro anterior y también hecho (el mismo criterio que evt_liq_calc).
create or replace function bol_cobro_de_mas(p_id bigint) returns boolean language sql stable as $$
  select exists (select 1 from payments a join payments b on b.operation_id = a.operation_id and b.kind = 'full' and b.id < a.id and b.status in ('captured', 'partially_refunded', 'refunded') where a.id = p_id)
$$;
alter function bol_cobro_de_mas(bigint) security definer set search_path = public, pg_temp;
revoke execute on function bol_cobro_de_mas(bigint) from public;
do $$ begin if exists (select 1 from pg_roles where rolname = 'tolatino_app') then grant execute on function bol_cobro_de_mas(bigint) to tolatino_app; end if; end $$;

create or replace function refunds_otra_vez() returns trigger language plpgsql as $$
declare f refunds;
begin
  if tg_op = 'INSERT' then
    new.lines_of := null;
    if new.retry_of is null then return new; end if;
    -- Con candado: «Resolver a mano» sobre la misma fila espera a que esto termine (o esto espera y ve su manual_at). Orden de candados de toda devolución
    -- nueva: el cobro (anotarDevolucionPago y refunds_tope) y DESPUÉS la fallida; «Resolver a mano» toma solo la fila de la devolución, nunca el cobro.
    select * into f from refunds where id = new.retry_of for update;
    if not found then raise exception 'otra_vez: esa devolución no existe'; end if;
    if f.status <> 'failed' or f.manual_at is not null then raise exception 'otra_vez: solo una devolución que Stripe dio por fallida (y sin resolver a mano)'; end if;
    if f.payment_id <> new.payment_id or f.amount_cents <> new.amount_cents then raise exception 'otra_vez: del mismo cobro y por el mismo monto'; end if;
    -- Una persona del equipo, siempre; el sistema, solo la de una disputa ganada de ese mismo cobro, con la llave de esa disputa.
    if not (new.actor_id is null and new.initiated_by = 'policy' and new.idem_key ~ '^evtdsp-[0-9]{1,18}$'
            and exists (select 1 from disputes d where d.id = split_part(new.idem_key, '-', 2)::bigint and d.payment_id = new.payment_id and d.status = 'won')) then
      if new.initiated_by <> 'admin' or new.actor_id is null then raise exception 'otra_vez: la pide una persona del equipo'; end if;
    end if;
    new.lines_of := coalesce(f.lines_of, f.id);
    if not exists (select 1 from ticket_refund_lines l where l.refund_id = new.lines_of) then raise exception 'otra_vez: solo devoluciones de boletos'; end if;
    if exists (select 1 from disputes d where d.payment_id = new.payment_id and d.status in ('needs_response', 'under_review', 'lost', 'accepted')) then
      raise exception 'otra_vez: el cobro tiene una disputa con el banco';
    end if;
    return new;
  end if;
  if (new.retry_of, new.lines_of) is distinct from (old.retry_of, old.lines_of) then raise exception 'otra_vez: de cuál es no cambia'; end if;
  -- Una que ya se devolvió otra vez (en camino o hecha) no se resuelve a mano: sería pagar dos veces. (dinero_a_mano, 0199, ya no deja marcar a mano una
  -- fallida; esto lo dice aunque esa regla cambie.)
  if new.manual_at is not null and old.manual_at is null and exists (select 1 from refunds x where x.retry_of = old.id and x.status in ('pending', 'done')) then
    raise exception 'otra_vez_a_mano: ya se devolvió otra vez desde su alerta; no se resuelve a mano';
  end if;
  if old.status = 'failed' and new.status <> 'failed' and exists (select 1 from refunds x where x.retry_of = old.id) then
    raise exception 'otra_vez: ya se devolvió otra vez; la fallida sigue fallida';
  end if;
  return new;
end $$;

create or replace function refunds_a_mano_en_duda() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare g gateway_checks;
begin
  if new.manual_at is null or old.manual_at is not null or old.status <> 'pending' or old.sent_at is null then return new; end if;
  if not exists (select 1 from payments p join operations o on o.id = p.operation_id and o.kind = 'tickets' where p.id = old.payment_id
                    and old.amount_cents <= p.refunded_cents - coalesce((select sum(r.amount_cents) from refunds r where r.payment_id = p.id and r.status = 'done'), 0)) then return new; end if;
  select * into g from gateway_checks x where x.subject_kind = 'refunds' and x.subject_id = old.id and x.result <> 'sin_respuesta' order by x.at desc, x.id desc limit 1;
  if g.id is null or g.result not in ('fallido', 'no_hallado') or g.at < coalesce(old.last_sent_at, old.sent_at) then
    raise exception 'dinero_a_mano_en_duda: Stripe dice que volvió más de lo que tenemos cerrado y puede ser esta devolución: no se marca a mano hasta que Stripe diga que no la hizo';
  end if;
  return new;
end $$;
revoke execute on function refunds_a_mano_en_duda() from public;
drop trigger if exists refunds_a_mano_en_duda on refunds;
create trigger refunds_a_mano_en_duda before update of manual_at on refunds for each row execute function refunds_a_mano_en_duda();

insert into notif_templates (key, grp, pref, sms, title, body) values
  ('bol_vuelve', 'tx', null, false, '{"es":"Tu devolución de {evento}","en":"Your refund for {evento}"}', '{"es":"{porque} {dinero}","en":"{porque} {dinero}"}')
on conflict (key) do update set title = excluded.title, body = excluded.body where notif_templates.edited_by is null;

select tolatino_privilegios();
commit;
