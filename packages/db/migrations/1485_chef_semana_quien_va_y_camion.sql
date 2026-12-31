-- 1485 · 30 dic (C-8b y C-8a, orden MH) · El chef de cada semana, quién va a la casa, «No me siento seguro» y el camión que no está en dos sitios. Plan: docs/diseno/plan/comida-parte-3.md (C19, C23, C24). Motor: apps/web/lib/chef-semana.ts.
--   · chef_semanas: el plan. Nace al aceptar una propuesta de cada semana. Cada visita es un evento más (EP-…, sin depósito): se avisa, se cobra, se cancela y se devuelve igual que los demás (lib/catering-cobro.ts).
--   · chef_visita_nace: la única que crea una visita. Mismo precio, mismas líneas y misma casa que se aceptaron; si algo de eso cambió, no nace y el plan queda en pausa.
--   · catering_eventos.va_member_id: quién va, con su foto. Solo alguien del equipo de ese negocio.
--   · Un camión con un evento confirmado no publica una parada a esa hora (al revés lo mira 1480).
-- compatible: una tabla, dos columnas y funciones nuevas. Repetible. Nada se borra.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

create table if not exists chef_semanas (
  id             bigint generated always as identity primary key,
  origen_id      bigint not null unique references operations(id),      -- la solicitud donde se acordó: es su primera visita y guarda la casa y lo que no se puede comer
  propuesta_id   bigint not null references catering_propuestas(id),
  user_id        uuid not null references users(id),
  business_id    text not null references businesses(id),
  city_id        text not null references cities(id),
  total_cents    integer not null check (total_cents between 100 and 10000000), -- lo que la persona aceptó pagar por visita
  pm             text not null check (pm ~ '^pm_[A-Za-z0-9_]{3,200}$'),
  autorizo_at    timestamptz not null default now(),
  estado         text not null default 'activo' check (estado in ('activo', 'pausa', 'terminado')),
  motivo         text check (motivo in ('persona', 'tarjeta', 'negocio', 'precio', 'equipo')),
  fallos         smallint not null default 0 check (fallos >= 0),        -- visitas seguidas sin poder cobrarse
  dicho_at       timestamptz,                                            -- la pausa o el final ya se avisó
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  constraint chef_semanas_motivo check ((estado = 'activo') = (motivo is null))
);
create index if not exists chef_semanas_persona_idx on chef_semanas (user_id, id);
create index if not exists chef_semanas_negocio_idx on chef_semanas (business_id, id);
create index if not exists chef_semanas_viva_idx on chef_semanas (id) where estado = 'activo';
create index if not exists chef_semanas_decir_idx on chef_semanas (id) where estado <> 'activo' and dicho_at is null;

create or replace function chef_semanas_antes() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare o operations; q catering_propuestas;
begin
  if tg_op = 'DELETE' then raise exception 'chef: un plan no se borra (se termina)'; end if;
  if tg_op = 'INSERT' then
    select * into o from operations where id = new.origen_id for update;
    select * into q from catering_propuestas where id = new.propuesta_id;
    if o.status is distinct from 'confirmed' or q.operation_id is distinct from o.id or o.user_id is distinct from new.user_id
       or not exists (select 1 from catering_eventos e where e.operation_id = o.id and e.cada_semana)
       or not exists (select 1 from catering_aceptaciones a where a.propuesta_id = q.id and a.user_id = new.user_id) then raise exception 'chef: un plan nace de su propuesta aceptada' using hint = 'catering_paso'; end if;
    if new.estado <> 'activo' or new.fallos <> 0 then raise exception 'chef: un plan nace activo' using hint = 'catering_paso'; end if;
    new.business_id := o.business_id; new.city_id := o.city_id; new.total_cents := q.total_cents; new.created_at := now();
  else
    if new.user_id is distinct from old.user_id and not fusion_en_curso(old.user_id, new.user_id) then raise exception 'chef: un plan no cambia de persona' using hint = 'catering_paso'; end if;
    if (new.id, new.origen_id, new.propuesta_id, new.business_id, new.city_id, new.created_at) is distinct from (old.id, old.origen_id, old.propuesta_id, old.business_id, old.city_id, old.created_at) then raise exception 'chef: lo acordado no cambia' using hint = 'catering_paso'; end if;
    if old.estado = 'terminado' and (new.estado, new.total_cents, new.pm) is distinct from (old.estado, old.total_cents, old.pm) then raise exception 'chef: un plan terminado no vuelve' using hint = 'catering_paso'; end if;
    -- Otro monto, solo cuando la persona lo acepta: al reanudar y con su permiso de nuevo.
    if new.total_cents <> old.total_cents and not (old.estado = 'pausa' and new.estado = 'activo' and new.autorizo_at > old.autorizo_at) then raise exception 'chef: el precio de la visita es el que la persona aceptó' using hint = 'catering_monto'; end if;
    if old.motivo = 'equipo' and old.estado = 'pausa' and new.estado <> 'terminado' and (new.estado = 'activo' or new.motivo is distinct from 'equipo') and coalesce(acceso_texto(), '') not like 'sistema:%' then raise exception 'chef: lo pausó el equipo' using hint = 'catering_paso'; end if;
    if new.estado is distinct from old.estado then new.dicho_at := null; end if;
    if new.estado = 'activo' and old.estado = 'pausa' then new.fallos := 0; end if;
  end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists chef_semanas_antes on chef_semanas;
create trigger chef_semanas_antes before insert or update or delete on chef_semanas for each row execute function chef_semanas_antes();

do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'catering_eventos_semana_fk') then
    alter table catering_eventos add constraint catering_eventos_semana_fk foreign key (semana_id) references chef_semanas(id);
    alter table catering_eventos add constraint catering_eventos_visita check ((semana_id is null) = (visita_dia is null) and (semana_id is null or cada_semana));
  end if;
end $$;
create unique index if not exists catering_eventos_visita_uq on catering_eventos (semana_id, visita_dia) where semana_id is not null;

-- Lo que costaría hoy una visita de ese plan: las líneas de siempre con el impuesto de hoy. null: no se sabe.
create or replace function chef_visita_total(p_semana bigint) returns integer language sql stable security definer set search_path = public, pg_temp as $$
  select (q.subtotal_cents + round(q.subtotal_cents * catering_tasa(s.business_id, e.estado_lugar, l.ciudad) / 100.0))::int
    from chef_semanas s join catering_propuestas q on q.id = s.propuesta_id join catering_eventos e on e.operation_id = s.origen_id join catering_lugar l on l.operation_id = s.origen_id where s.id = p_semana $$;

/* C24 · Hace nacer la visita que sigue, si ya le toca (su plazo es dentro de los próximos 8 días) y todavía hay tiempo de avisar un día antes de cobrar. Devuelve su número; null si no toca; «!motivo» si el plan quedó en pausa.
   Una por día y por plan, aunque el barrido corra dos veces. Saltar una visita es cancelarla: no vuelve a nacer. */
create or replace function chef_visita_nace(p_semana bigint) returns text language plpgsql security definer set search_path = public, pg_temp as $$
declare s chef_semanas; q catering_propuestas; e catering_eventos; b businesses; z text; dia0 date; dia date; hora time; ini timestamptz; pl timestamptz; op bigint; num text; prop bigint; porque text;
begin
  perform acceso_exigir_sistema('chef_visita_nace');
  select * into s from chef_semanas where id = p_semana for update;
  if s.id is null or s.estado <> 'activo' then return null; end if;
  select * into q from catering_propuestas where id = s.propuesta_id;
  select * into e from catering_eventos where operation_id = s.origen_id;
  select * into b from businesses where id = s.business_id for share;
  z := zona_ciudad(s.city_id); dia0 := (q.starts_at at time zone z)::date; hora := (q.starts_at at time zone z)::time;
  select max(visita_dia) into dia from catering_eventos where semana_id = s.id;
  dia := coalesce(dia, dia0);
  loop
    dia := dia + 7;
    ini := (dia + hora) at time zone z; pl := catering_plazo(ini, q.plazo_dias, s.city_id);
    exit when pl > now() + make_interval(hours => cfg_int('catering_resto_aviso_h') + 24);
  end loop;
  if pl > now() + interval '8 days' + make_interval(hours => cfg_int('catering_resto_aviso_h')) then return null; end if;
  if b.status is distinct from 'active' or not flag_en_ciudad('comida.chef', s.city_id) or not catering_permiso(s.business_id, 'chef')
     or not exists (select 1 from catering_ajustes a where a.business_id = s.business_id and a.clase = 'chef' and a.activo and a.cada_semana) then porque := 'negocio';
  elsif chef_visita_total(s.id) is distinct from s.total_cents then porque := 'precio'; end if;
  if porque is not null then update chef_semanas set estado = 'pausa', motivo = porque where id = s.id; return '!' || porque; end if;
  begin
    num := 'EP-' || nextval('private_event_seq');
    insert into operations (number, kind, city_id, business_id, user_id, status, scheduled_at, duration_min, party_size, details, pay_mode, free_quota_month, client_key, is_test)
      select num, 'private_event', s.city_id, s.business_id, s.user_id, 'pending', ini, q.duration_min, q.party_size, o.details - 'recordado' - 'dicho' - 'quien_pedido' - 'motivo', 'app',
             case when coalesce((select st.plan from business_stats_cache st where st.business_id = s.business_id), 'free') = 'pro' then null else to_char(now() at time zone z, 'YYYY-MM') end, gen_random_uuid(), o.is_test from operations o where o.id = s.origen_id returning id into op;
    insert into catering_eventos (operation_id, business_id, city_id, clase, zona, estado_lugar, millas, cada_semana, semana_id, visita_dia) values (op, s.business_id, s.city_id, 'chef', e.zona, e.estado_lugar, e.millas, true, s.id, dia);
    insert into catering_lugar (operation_id, calle, apto, ciudad, zip, instrucciones, geo) select op, l.calle, l.apto, l.ciudad, l.zip, l.instrucciones, l.geo from catering_lugar l where l.operation_id = s.origen_id;
    insert into catering_datos (operation_id, alergenos, alergia_nota, nota) select op, d.alergenos, d.alergia_nota, d.nota from catering_datos d where d.operation_id = s.origen_id and d.vaciado_at is null;
    insert into catering_propuestas (operation_id, version, kind, starts_at, duration_min, party_size, lines, incluye, nota) values (op, 1, 'quote', ini, q.duration_min, q.party_size, q.lines, q.incluye, q.nota) returning id into prop;
    update operations set status = 'change_proposed', status_detail = 'quote' where id = op;
    insert into catering_aceptaciones (propuesta_id, operation_id, city_id, kind, user_id) values (prop, op, s.city_id, 'quote', s.user_id);
    update operations o set status = 'confirmed', status_detail = null, (subtotal_cents, tax_cents, total_cents, deposit_cents) = (p.subtotal_cents, p.tax_cents, p.total_cents, p.deposit_cents), confirmed_at = now(), respond_by = null, updated_at = now()
      from catering_propuestas p where o.id = op and p.id = prop;
    -- El plazo es el que se acordó, aunque el negocio cambie hoy sus ajustes.
    update catering_eventos v set plazo_dias = p.plazo_dias, plazo_at = p.plazo_at, pm = s.pm, autorizo_at = s.autorizo_at, resto = 'por_cobrar' from catering_propuestas p where v.operation_id = op and p.id = prop;
    if (select total_cents from operations where id = op) <> s.total_cents then raise exception 'chef: la visita no cuesta lo aceptado' using hint = 'catering_monto'; end if;
    insert into operation_events (operation_id, kind, actor, note) values (op, 'quote_ok', 'system', '{"es":"Visita de cada semana","en":"Weekly visit"}');
  exception when raise_exception then
    -- Una de las dos partes se fue: el plan lo termina el barrido (lib/chef-semana.ts), aquí solo no nace.
    if sqlerrm like 'parte\_fuera:%' then return null; end if;
    if sqlerrm not like 'catering%' then raise; end if;
    update chef_semanas set estado = 'pausa', motivo = 'negocio' where id = s.id;
    return '!negocio';
  end;
  return num;
end $$;

-- ── C19 · Quién va a la casa: alguien activo del equipo de ese negocio, con su nombre y su foto ──
alter table catering_eventos add column if not exists va_member_id uuid references business_members(id);
create or replace function catering_quien_antes() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not exists (select 1 from business_members m where m.id = new.va_member_id and m.business_id = new.business_id and m.status = 'active' and m.removed_at is null and nullif(btrim(m.display_name), '') is not null and nullif(m.photo_url, '') is not null) then
    raise exception 'catering: quien va es de tu equipo y tiene su foto' using hint = 'catering_quien';
  end if;
  return new;
end $$;
drop trigger if exists catering_quien_antes on catering_eventos;
create trigger catering_quien_antes before insert or update of va_member_id on catering_eventos for each row when (new.va_member_id is not null) execute function catering_quien_antes();

-- ── C19 · «No me siento seguro» en la visita de un chef o de una barra: quien la pidió, el dueño y quien va. Desde una hora antes hasta 24 horas después; si se canceló a última hora o ya empezada, también. ──
create or replace function catering_seguridad(p_persona uuid, p_numero text) returns table (id bigint, ciudad text, lado text, abierta boolean) language sql stable security definer set search_path = public, pg_temp as $$
  select o.id, o.city_id, case when o.user_id = p_persona then 'client' else 'member' end,
         (o.status in ('confirmed', 'done') or o.status = 'cancelled' and o.confirmed_at is not null and o.cancelled_at > o.scheduled_at - interval '1 hour')
         and now() between o.scheduled_at - interval '1 hour' and o.scheduled_at + make_interval(mins => o.duration_min) + interval '24 hours'
    from operations o join catering_eventos e on e.operation_id = o.id
   where o.number = p_numero and o.kind = 'private_event' and e.clase in ('chef', 'barra')
     and (p_persona = acceso_usuario() or coalesce(acceso_texto(), '') like 'sistema:%')
     and (o.user_id = p_persona or exists (select 1 from equipo_hoy m where m.business_id = o.business_id and m.user_id = p_persona and (m.kind = 'owner' or m.member_id = e.va_member_id))) $$;

-- ── C23 · Al revés: con un evento confirmado, el camión no publica una parada a esa hora ──
create or replace function camion_paradas_evento() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if exists (select 1 from operations o join catering_eventos e on e.operation_id = o.id where o.business_id = new.business_id and e.clase = 'camion' and o.status = 'confirmed'
       and o.scheduled_at < new.hasta and o.scheduled_at + make_interval(mins => o.duration_min) > new.desde) then
    raise exception 'camion: a esa hora hay un evento confirmado' using hint = 'camion_choca';
  end if;
  return new;
end $$;
drop trigger if exists camion_paradas_evento on camion_paradas;
create trigger camion_paradas_evento before insert or update of desde, hasta, estado on camion_paradas for each row when (new.estado = 'publicada') execute function camion_paradas_evento();

-- ── Quién ve qué ──
alter table chef_semanas enable row level security; alter table chef_semanas force row level security;
drop policy if exists acceso on chef_semanas;
create policy acceso on chef_semanas to tolatino_app
  using ((select acceso_ve_todo()) or coalesce(user_id = (select acceso_usuario()), false) or coalesce(business_id = (select acceso_negocio()), false))
  with check ((select acceso_ve_todo()) or coalesce(user_id = (select acceso_usuario()), false) or coalesce(business_id = (select acceso_negocio()), false));

-- ── Los avisos ──
insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, sms_enlace, biz_pref, sms_promo, body_plazo, biz_parte, biz_suyo, title, body)
select v.key, t.grp, null, false, 'nunca', true, t.push_private, t.app, t.sms_enlace, t.biz_pref, t.sms_promo, null, t.biz_parte, t.biz_suyo, v.title::jsonb, v.body::jsonb
  from (values
    ('chef_pausa', 'enc_cx', '{"es":"Tu chef de cada semana está en pausa","en":"Your weekly chef is on hold"}', '{"es":"Con {negocio}. {porque} No se cobra ninguna visita nueva.","en":"With {negocio}. {porque} No new visits are charged."}'),
    ('chef_fin', 'enc_cx', '{"es":"Terminó tu chef de cada semana","en":"Your weekly chef ended"}', '{"es":"Con {negocio}. {porque} Ya no se cobra ninguna visita nueva.","en":"With {negocio}. {porque} No new visits will be charged."}'),
    ('biz_chef_pausa', 'biz_enc_cx', '{"es":"Un chef de cada semana quedó en pausa","en":"A weekly chef plan is on hold"}', '{"es":"El de {cliente}. {porque} Las visitas que siguen en tu lista se hacen.","en":"{cliente}’s plan. {porque} Visits still on your list go ahead."}'),
    ('biz_chef_fin', 'biz_enc_cx', '{"es":"Terminó un chef de cada semana","en":"A weekly chef plan ended"}', '{"es":"El de {cliente}. {porque} Las visitas que siguen en tu lista se hacen.","en":"{cliente}’s plan. {porque} Visits still on your list go ahead."}'),
    ('biz_cat_quien', 'biz_enc_cx', '{"es":"Di quién va a la casa","en":"Say who is going"}', '{"es":"{que}, {dia} a las {hora}. {cliente} quiere ver el nombre y la foto antes de abrir la puerta.","en":"{que}, {dia} at {hora}. {cliente} wants to see a name and photo before opening the door."}'),
    ('cat_quien', 'enc_cx', '{"es":"Ya sabes quién va a tu casa","en":"You know who is coming"}', '{"es":"{va}, de {negocio}, el {dia} a las {hora}. Mira su foto antes de abrir.","en":"{va}, from {negocio}, on {dia} at {hora}. Check the photo before opening the door."}')
  ) v (key, base, title, body) join notif_templates t on t.key = v.base
on conflict (key) do nothing;

revoke execute on function chef_semanas_antes(), chef_visita_nace(bigint), chef_visita_total(bigint), catering_quien_antes(), catering_seguridad(uuid, text), camion_paradas_evento() from public;
grant execute on function chef_visita_nace(bigint), chef_visita_total(bigint), catering_seguridad(uuid, text) to tolatino_app;
select tolatino_privilegios();
commit;
