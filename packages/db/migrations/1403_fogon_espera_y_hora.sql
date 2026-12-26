-- 1403 · 26 dic (F-2, LG) · Lista de espera de una venta con fecha y cambiar la hora de un pedido. Motor: apps/web/lib/fogon-espera.ts.
--   · La fila es por producto y en orden de llegada. Cuando de verdad vuelve cantidad, la primera persona a la que le alcanza recibe un apartado a su nombre, con reloj; vencido, pasa a la siguiente.
--   · Cambiar la hora: el mismo día, con cupo, y sin tocar lo cobrado.
-- compatible: tabla y funciones nuevas. Repetible. Nada se borra.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';
create table if not exists fogon_espera (
  id           bigint generated always as identity primary key,
  fogon_id     bigint not null references fogones(id),
  producto_id  bigint not null references fogon_productos(id),
  city_id      text not null references cities(id),
  user_id      uuid not null references users(id),
  modo         text not null check (modo in ('pickup', 'delivery')),
  lineas       jsonb not null check (jsonb_typeof(lineas) = 'array' and jsonb_array_length(lineas) = 1), -- lo que quiere, ya leído contra la venta: el precio no cambia después de publicar
  notas        jsonb, -- lo que escribió para la línea; pasa a su apartado cuando le toca y aquí se borra
  cant         integer not null check (cant between 1 and 1000),
  status       text not null default 'waiting' check (status in ('waiting', 'offered', 'converted', 'expired', 'left')),
  apartado_id  uuid references fogon_apartados(id),
  offered_at   timestamptz,
  created_at   timestamptz not null default clock_timestamp(),
  constraint fogon_espera_oferta check (status not in ('offered', 'converted') or apartado_id is not null)
);
create unique index if not exists fogon_espera_una_viva on fogon_espera (producto_id, user_id) where status in ('waiting', 'offered');
create index if not exists fogon_espera_fila_idx on fogon_espera (fogon_id, created_at, id) where status = 'waiting';
create index if not exists fogon_espera_persona_idx on fogon_espera (user_id, id);
create unique index if not exists fogon_espera_apartado_idx on fogon_espera (apartado_id) where apartado_id is not null;
create or replace function fogon_espera_antes() returns trigger language plpgsql as $$
begin
  if tg_op = 'DELETE' then raise exception 'fogon_espera: nada se borra'; end if;
  -- Al fusionar dos cuentas, su lugar pasa con la persona y nada más cambia.
  if fusion_en_curso(old.user_id, new.user_id) and old.status = 'waiting' and (to_jsonb(new) - 'user_id') = (to_jsonb(old) - 'user_id') then return new; end if;
  if new.status <> 'waiting' then new.notas := null; end if;
  if (new.fogon_id, new.producto_id, new.user_id, new.lineas, new.cant, new.created_at) is distinct from (old.fogon_id, old.producto_id, old.user_id, old.lineas, old.cant, old.created_at) then raise exception 'fogon_espera: el lugar en la fila no cambia'; end if;
  if old.status in ('converted', 'expired', 'left') and new.status <> old.status then raise exception 'fogon_espera: ya terminó'; end if;
  return new;
end $$;
drop trigger if exists fogon_espera_antes on fogon_espera;
create trigger fogon_espera_antes before update or delete on fogon_espera for each row execute function fogon_espera_antes();
-- Cuánto queda de un producto, contando su grupo.
create or replace function fogon_quedan(p_prod bigint) returns integer language sql stable as $$
  select case when p.off then 0 else greatest(0, least(p.hay - p.apartado - p.vendido, coalesce((g.hay - g.apartado - g.vendido) / p.grupo_usa, p.hay)))::int end from fogon_productos p left join fogon_grupos g on g.id = p.grupo_id where p.id = p_prod $$;
-- Ofrece lo que quedó libre, en orden. A quien no le alcanza (o tiene otro carrito vivo) sigue en su lugar y se mira al siguiente.
create or replace function fogon_ofrecer(p_fogon bigint, p_min integer) returns table (espera_id bigint, usuario uuid, apartado uuid) language plpgsql as $$
declare w fogon_espera; h record; f fogones; ap uuid; vence timestamptz;
begin
  if not pg_try_advisory_xact_lock(hashtextextended('fogon-espera:' || p_fogon, 0)) then return; end if; -- otro ya la está ofreciendo
  select * into f from fogones where id = p_fogon for share;
  if f.id is null or f.estado <> 'programada' or clock_timestamp() < f.abre_at or clock_timestamp() >= f.cierra_at then return; end if;
  if not exists (select 1 from fogon_espera e where e.fogon_id = p_fogon and e.status = 'waiting' and fogon_quedan(e.producto_id) >= e.cant) then return; end if;
  -- De aquí en adelante, las filas de la venta en el orden de siempre: así esto y quien aparta no se esperan en círculo.
  perform 1 from fogon_grupos where fogon_id = p_fogon order by id for no key update;
  perform 1 from fogon_productos where fogon_id = p_fogon order by id for no key update;
  perform 1 from fogon_producto_dias pd where pd.producto_id in (select id from fogon_productos where fogon_id = p_fogon) order by pd.producto_id, pd.dia_id for no key update;
  perform 1 from fogon_horas where fogon_id = p_fogon order by id for no key update;
  for w in select * from fogon_espera e where e.fogon_id = p_fogon and e.status = 'waiting' order by e.created_at, e.id limit 500 loop
    continue when fogon_quedan(w.producto_id) < w.cant;
    continue when not pg_try_advisory_xact_lock(hashtextextended('fogon:' || p_fogon || ':' || w.user_id, 0)); -- está comprando en este momento
    continue when exists (select 1 from fogon_apartados a where a.fogon_id = p_fogon and a.user_id = w.user_id and a.status = 'held');
    ap := null;
    -- La primera hora que se puede; quien compra la cambia antes de pagar.
    for h in select x.id from fogon_horas x where x.fogon_id = p_fogon and not x.off and clock_timestamp() < fogon_limite(x.id) and (x.tope is null or x.apartado + x.vendido < x.tope) order by x.inicio, x.id limit 50 loop
      vence := least(clock_timestamp() + make_interval(mins => p_min), fogon_limite(h.id));
      begin
        ap := fogon_apartar(w.user_id, p_fogon, h.id, w.modo, w.lineas, (select sum((l->>'unit')::int * (l->>'q')::int)::int from jsonb_array_elements(w.lineas) l), w.cant, vence);
        exit;
      exception when raise_exception then
        exit when sqlerrm not like 'fogon: no alcanza%' and sqlerrm not like 'fogon: esa hora%';
      end;
    end loop;
    continue when ap is null;
    update fogon_apartados set notas = w.notas where id = ap and w.notas is not null;
    update fogon_espera set status = 'offered', apartado_id = ap, offered_at = clock_timestamp() where id = w.id;
    espera_id := w.id; usuario := w.user_id; apartado := ap; return next;
  end loop;
end $$;

-- Cambiar la hora de un pedido, el mismo día. Lo cobrado no cambia. p_negocio: lo pide el negocio (también después de que cerraron los pedidos).
create or replace function fogon_cambiar_hora(p_op bigint, p_hora bigint, p_negocio boolean) returns timestamptz language plpgsql as $$
declare a fogon_apartados; o operations; h fogon_horas; v fogon_horas; d interval; pf timestamptz; cu timestamptz;
begin
  -- La venta primero, como en todo lo demás.
  perform 1 from fogones where id = (select fogon_id from fogon_apartados where operation_id = p_op) and estado in ('programada', 'cerrada') for share;
  if not found then raise exception 'fogon: no existe' using hint = 'fogon_no'; end if;
  select * into o from operations where id = p_op for update;
  select * into a from fogon_apartados where operation_id = p_op for update;
  if o.status <> 'confirmed' or o.stage <> 'accepted' then raise exception 'fogon: ya se prepara' using hint = 'fogon_preparando'; end if;
  if a.hora_id = p_hora then return o.scheduled_at; end if;
  perform 1 from fogon_horas where id in (a.hora_id, p_hora) order by id for no key update;
  select * into v from fogon_horas where id = a.hora_id;
  select * into h from fogon_horas where id = p_hora and fogon_id = a.fogon_id and not off;
  if h.id is null or h.dia_id <> v.dia_id then raise exception 'fogon: otro día no' using hint = 'fogon_otro_dia'; end if;
  if clock_timestamp() >= (case when p_negocio then h.inicio else fogon_limite(p_hora) end) then raise exception 'fogon: esa hora ya no se pide' using hint = 'fogon_hora'; end if;
  if not p_negocio and clock_timestamp() >= (select cancel_until from operation_encargos where operation_id = p_op) then raise exception 'fogon: ya no se cambia' using hint = 'fogon_preparando'; end if;
  if h.tope is not null and h.apartado + h.vendido + 1 > h.tope then raise exception 'fogon: esa hora se llenó' using hint = 'fogon_hora_llena'; end if;
  d := h.inicio - v.inicio;
  update fogon_horas set vendido = vendido - 1 where id = v.id;
  update fogon_horas set vendido = vendido + 1 where id = h.id;
  update fogon_apartados set hora_id = p_hora where id = a.id;
  update operations set scheduled_at = h.inicio, ready_at = ready_at + d, updated_at = now(),
         details = case when details ? 'eta' then jsonb_set(details, '{eta}', jsonb_build_object('d1', mod((details->'eta'->>'d1')::int + (extract(epoch from d) / 60)::int + 1440, 1440), 'd2', mod((details->'eta'->>'d2')::int + (extract(epoch from d) / 60)::int + 1440, 1440))) else details end
   where id = p_op;
  select prep_from + d into pf from operation_encargos where operation_id = p_op;
  cu := least(fogon_limite(p_hora), pf);
  update operation_encargos set prep_from = pf, cancel_until = cu where operation_id = p_op;
  return h.inicio;
end $$;

insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, sms_enlace, biz_pref, sms_promo, body_plazo, biz_parte, biz_suyo, title, body)
select v.key, v.grp, t.pref, false, 'nunca', t.push, t.push_private, t.app, t.sms_enlace, t.biz_pref, t.sms_promo, null, t.biz_parte, t.biz_suyo, v.title::jsonb, v.body::jsonb
  from (values ('fog_espera', 'tx', 'espera_lugar', '{"es":"Ya hay de lo que esperabas","en":"What you were waiting for is back"}', '{"es":"{que} de {negocio}. Te lo guardamos {min} min: escoge la hora y paga.","en":"{que} from {negocio}. We hold it for {min} min: pick your time and pay."}'),
               ('fog_espera_vence', 'tx', 'espera_vence', '{"es":"Tu turno venció","en":"Your turn expired"}', '{"es":"{que} de {negocio}: no se pagó a tiempo y pasó a la siguiente persona. Puedes anotarte otra vez.","en":"{que} from {negocio}: it was not paid in time and went to the next person. You can join again."}'),
               ('ape_hora', 'tx', 'ape_ok', '{"es":"Cambió la hora de tu pedido","en":"Your order time changed"}', '{"es":"{negocio} pasó tu pedido #{num} a las {hora}, el mismo día. Lo que pagaste no cambia.","en":"{negocio} moved your order #{num} to {hora}, same day. What you paid does not change."}'),
               ('biz_ape_hora', 'biz', 'biz_ape_fogon', '{"es":"Un pedido cambió de hora","en":"An order changed its time"}', '{"es":"El #{num} pasa a las {hora}, el mismo día.","en":"#{num} moves to {hora}, same day."}')) v (key, grp, de, title, body)
  join notif_templates t on t.key = v.de
on conflict (key) do nothing;
select tolatino_privilegios();
commit;
