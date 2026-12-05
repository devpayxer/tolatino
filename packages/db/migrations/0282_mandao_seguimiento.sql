-- 0282 · Encargo 9w-12c (cierre de 9w-12; LAUNCH «→ 9w-12» de Mandao): lo que le faltaba a la base para los pendientes del Mandao de quien lo pide.
-- Idempotente; solo expande; nada se borra (estados).
-- (1) La nota para el repartidor (R-002: «Detalle para el repartidor (opcional)», paso 2 del asistente): mandao_orders.driver_note, de 1 a 200 letras,
--     se escribe al pedir y no se edita (como lo pagado); la purga de una cuenta borrada la vacía junto con la nota de la calificación (mapa de datos).
--     La ve el repartidor SOLO con el tramo suyo y en curso (lib/reparto-envios.ts › tramoDelRepartidor), nunca la otra persona.
-- (2) Los avisos del barrido del Mandao (lib/mandao-barrido.ts): el «cada semana» que no salió esta semana (y por qué), la cancelación que el barrido
--     terminó y la que no se pudo cobrar (el Mandao sigue). Se editan en Super Admin › Notificaciones (ES y EN).
-- (3) El tope de 20 fotos por hora, contado en la base con candado (lib/tope-fotos.ts): sus índices por persona y hora (la foto de lo que mandas y la de
--     una ayuda), para que contar no recorra media.
-- compatible: la columna es nueva y nula (la app anterior no la escribe ni la lee); el trigger de mandao_orders conserva todo lo de 0277 y solo suma que
-- la nota nueva tampoco se edita (la app anterior nunca la toca); las plantillas son nuevas; los índices no cambian ninguna consulta.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '5min';

-- ════════════════════ (1) La nota para el repartidor ════════════════════
alter table mandao_orders add column if not exists driver_note text;
do $c$ begin
  if not exists (select 1 from pg_constraint where conname = 'mandao_orders_nota_repartidor') then
    alter table mandao_orders add constraint mandao_orders_nota_repartidor check (driver_note is null or char_length(btrim(driver_note)) between 1 and 200);
  end if;
end $c$;

create or replace function mandao_orders_antes() returns trigger language plpgsql as $$
declare s shipments; l delivery_legs;
begin
  if tg_op = 'DELETE' then raise exception 'mandao_orders: nada se borra'; end if;
  if tg_op = 'INSERT' then
    select * into s from shipments where operation_id = new.operation_id;
    if s.operation_id is null or s.service <> 'mandao' or s.requested_by <> new.user_id then raise exception 'mandao: el pago es de un Mandao de quien lo pide'; end if;
    new.city_id := s.city_id; new.created_at := now();
    new.stars := null; new.note := null; new.rated_leg_id := null; new.rated_driver := null; new.rated_at := null;
    return new;
  end if;
  -- La purga de una cuenta borrada (tl.purga = 'si'; mapa de datos: mandao_orders.user_id → seudonimizar, set note = null y driver_note = null) solo
  -- vacía las dos notas.
  if coalesce(current_setting('tl.purga', true), '') = 'si' and new.note is null and new.driver_note is null
     and (new.operation_id, new.city_id, new.user_id, new.pm, new.customer, new.tip_cents, new.seen_cents, new.stars, new.rated_leg_id, new.rated_driver, new.rated_at, new.created_at)
         is not distinct from (old.operation_id, old.city_id, old.user_id, old.pm, old.customer, old.tip_cents, old.seen_cents, old.stars, old.rated_leg_id, old.rated_driver, old.rated_at, old.created_at) then
    return new;
  end if;
  -- Lo pagado y la nota para el repartidor no cambian. Solo la calificación, UNA vez.
  if (new.operation_id, new.city_id, new.user_id, new.pm, new.customer, new.tip_cents, new.seen_cents, new.driver_note, new.created_at)
     is distinct from (old.operation_id, old.city_id, old.user_id, old.pm, old.customer, old.tip_cents, old.seen_cents, old.driver_note, old.created_at) then
    raise exception 'mandao_orders: lo pagado no se edita';
  end if;
  if old.stars is not null then raise exception 'mandao: ya calificaste este Mandao'; end if;
  if new.stars is null then return new; end if;
  -- El tramo calificado: el último entregado del Mandao, y su repartidor.
  select * into l from delivery_legs x where x.operation_id = new.operation_id and x.status = 'delivered' order by x.seq desc limit 1;
  if l.id is null then raise exception 'mandao: se califica un Mandao entregado'; end if;
  if (select status from operations where id = new.operation_id) <> 'done' then raise exception 'mandao: se califica cuando termina'; end if;
  new.rated_leg_id := l.id;
  new.rated_driver := (select d.user_id from delivery_drivers d where d.id = l.driver_id);
  new.rated_at := now();
  return new;
end $$;

-- ════════════════════ (2) Los avisos del barrido del Mandao ════════════════════
insert into notif_templates (key, grp, pref, sms, sms_mode, push, title, body) values
  ('mandao_semana_no', 'tx', null, false, 'nunca', true, '{"es":"Tu Mandao de cada semana no sale","en":"Your weekly Mandao is not going out"}', '{"es":"El Mandao de cada semana ({que}) no sale esta vez: {motivo}. No se te cobró nada.","en":"Your weekly Mandao ({que}) is not going out this time: {motivo}. You were not charged."}'),
  ('mandao_cancelado', 'tx', null, false, 'nunca', true, '{"es":"Tu Mandao quedó cancelado","en":"Your Mandao was canceled"}', '{"es":"Terminamos de cancelar tu Mandao {numero}. {cargo}","en":"We finished canceling your Mandao {numero}. {cargo}"}'),
  ('mandao_cancelacion_no', 'tx', null, false, 'nunca', true, '{"es":"Tu Mandao sigue","en":"Your Mandao is still on"}', '{"es":"Tu banco no dejó cobrar la cancelación del Mandao {numero}, así que sigue en camino. Si todavía lo quieres cancelar, ábrelo y vuelve a intentarlo.","en":"Your bank did not allow the cancellation charge for Mandao {numero}, so it is still on its way. If you still want to cancel it, open it and try again."}')
on conflict (key) do nothing;

-- ════════════════════ (3) El tope de fotos por hora ════════════════════
create index if not exists media_entrega_subidas_idx on media (uploaded_by, created_at desc) where owner_kind = 'delivery';
create index if not exists media_ayuda_subidas_idx on media (uploaded_by, created_at desc) where private and url like 'privado/a/%';

commit;
