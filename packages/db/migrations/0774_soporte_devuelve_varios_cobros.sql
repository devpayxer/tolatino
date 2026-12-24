-- 0774 · Soporte · «Resolver y devolver» de una cita con varios cobros: una fila de support_refunds por cobro, con la llave de su devolución
--   (tk-<intento>-p<cobro>). El tope del rol lo sigue poniendo la base en cada fila (support_refunds_antes suma lo ya devuelto en el caso).
-- Seguridad · S-124 · Y lo que ya estaba a medias cuando esto se aplica pasa a revisión a mano del equipo de dinero.
-- compatible: el check solo se ensancha (tk-<intento> sigue valiendo) y la columna nueva empieza vacía; la app de antes escribe como siempre.
begin;
set local lock_timeout = '5s';
alter table support_refunds drop constraint if exists support_refunds_idem_key_check;
alter table support_refunds add constraint support_refunds_idem_key_check check (idem_key ~ '^tk-[0-9a-f-]{36}(-p[0-9]{1,18})?$') not valid;
alter table support_refunds validate constraint support_refunds_idem_key_check;

-- Seguridad · S-124 · sent_key_n: el número de la llave con que la devolución se mandó la primera vez. Se anota junto con sent_at y no cambia; vacía en una ya
-- mandada = la mandó la app de antes. La lee lib/cobros › LLAVE_SIN_SABER.
alter table refunds add column if not exists sent_key_n integer check (sent_key_n >= 0);
create or replace function refunds_consulta() returns trigger language plpgsql as $$
begin
  if tg_op = 'INSERT' then new.sent_at := null; new.gateway_ref := null; new.key_from := null; new.key_n := 0; new.sent_key_n := null; return new; end if;
  if old.sent_at is not null and new.sent_at is distinct from old.sent_at then raise exception 'devolucion: sent_at se anota una vez'; end if;
  if new.sent_key_n is distinct from old.sent_key_n and (old.sent_at is not null or new.sent_at is null) then raise exception 'devolucion: sent_key_n se anota una vez, al mandarla'; end if;
  if old.gateway_ref is not null and new.gateway_ref is distinct from old.gateway_ref then raise exception 'devolucion: gateway_ref se anota una vez'; end if;
  if new.gateway_ref is not null and new.gateway_ref <> ('refunds:' || new.id) then raise exception 'devolucion: gateway_ref es el de esta fila'; end if;
  if (new.sent_at, new.gateway_ref) is distinct from (old.sent_at, old.gateway_ref) and old.status <> 'pending' then raise exception 'devolucion: solo en camino se anota que se manda'; end if;
  if (new.key_from, new.key_n) is distinct from (old.key_from, old.key_n) then
    -- La llave vuelve a valer una vez por veredicto: en camino, sin resolver a mano, ya mandada y pasadas 23 h (HORAS_LLAVE de lib/cobros) de la anterior.
    if old.status <> 'pending' or old.manual_at is not null or old.sent_at is null or new.key_from is null or new.key_n <> old.key_n + 1
       or new.key_from < coalesce(old.key_from, old.created_at) + interval '23 hours' then
      raise exception 'devolucion_llave: la llave vuelve a valer solo en camino, una vez y pasadas 23 h de la anterior';
    end if;
  end if;
  return new;
end $$;

-- Lo que ya estaba a medias: (a) una devolución en camino, ya mandada, con otra fallida antes con la misma llave base; (b) un caso de Colas abierto de una cita
-- que ya devolvió con la llave de antes (sop-q<caso>). Una alerta por cada uno; si ya tenía una cerrada, se reabre. Aquí no se manda ni se cierra nada.
create temporary table s124 on commit drop as
select r.id::text as sujeto, p.business_id, p.city_id, r.amount_cents,
       'Una devolución quedó a medias al actualizar la app: no se manda sola. Pregúntale a Stripe desde esta alerta: si salió, se cierra sola; si no, decide el equipo.' as es,
       'A refund was left halfway by an app update: it is not sent by itself. Ask Stripe from this alert: if it went out, it closes by itself; if not, the team decides.' as en
  from refunds r join payments p on p.id = r.payment_id
 where r.status = 'pending' and r.manual_at is null and r.sent_at is not null and r.sent_key_n is null
   and not exists (select 1 from ticket_refund_lines l where l.refund_id = r.id)
   and exists (select 1 from refunds x where x.payment_id = r.payment_id and x.id < r.id and x.status = 'failed' and split_part(x.idem_key, '~fallida-', 1) = left(r.idem_key, 180))
union all
select 'cola:' || q.id, h.business_id, q.city_id, r.amount_cents,
       'El caso de Ayuda ' || h.number || ' ya devolvió dinero y sigue abierto. Mira en Transacciones cuánto volvió: ciérralo sin monto y, si falta algo, devuélvelo desde ahí.',
       'Help case ' || h.number || ' already refunded money and is still open. Check in Transactions how much went back: close it without an amount and, if anything is missing, refund it from there.'
  from queue_items q join help_requests h on h.id = entero_o_nulo(q.subject_id) join operations o on o.id = h.operation_id and o.kind = 'appointment'
  join payments p on p.operation_id = o.id join refunds r on r.payment_id = p.id and r.idem_key = 'sop-q' || q.id and r.status <> 'failed'
 where q.subject_kind = 'help_request' and q.status = 'open';
insert into money_alert_notes (alert_id, action, staff_id, note)
select a.id, 'reabierta_sola', null, left(s.es || ' · ' || s.en, 500)
  from s124 s join money_alerts a on a.kind = 'refund_stuck' and a.subject_id = s.sujeto
 where (select n.action from money_alert_notes n where n.alert_id = a.id order by n.at desc, n.id desc limit 1) in ('resuelta', 'resuelta_a_mano', 'resuelta_sola');
insert into money_alerts (kind, subject_id, business_id, city_id, amount_cents, detail)
select 'refund_stuck', s.sujeto, s.business_id, s.city_id, s.amount_cents, jsonb_build_object('es', s.es, 'en', s.en) from s124 s
on conflict (kind, subject_id) do nothing;
select tolatino_privilegios();
commit;
