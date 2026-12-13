-- 0443 · 9al-6 (decisión BQ, 11 dic; CA, 13 dic: F1 bandera apagada, F2 sin ID = se devuelve el alcohol y se cobra lo demás; plan docs/diseno/plan/alcohol.md
-- §3.5, §4.3, §4.4, §4.6, §4.7, §9). La ENTREGA del alcohol: quién lo puede llevar (constancia RAMP del repartidor del negocio), que nunca se entrega ni se
-- recoge sin la identificación revisada «ok» (por cualquier camino: panel, repartidor, Drive, barrido, Super Admin) y la vuelta a la tienda sin ID.
-- Sin pantallas. Lo escribe un modelo y lo revisa otro (regla 14: datos personales, permisos, dinero, migración).
--
-- Como DoorDash (el Dasher revisa la ID; sin ID «return to store», y el Dasher no toma otro pedido hasta devolverlo), Uber Eats (la ID se escanea en la
-- puerta, sin dejarlo en la puerta) e Instacart (sin ID el alcohol vuelve a la tienda y se reembolsa; lo demás se cobra).
--
-- (1) Configuración: alcohol_id_vigencia_min (15: la revisión «ok» vale para entregar esos minutos), alcohol_id_radio_m (200: la revisión se hizo a esa
--     distancia de la dirección del pedido como mucho) y alcohol_reposicion_cents (0: lo que se descuenta del alcohol devuelto; F2 lo deja en $0).
-- (2) driver_alcohol_certs: la constancia RAMP (Responsible Alcohol Management Program del PLCB) del repartidor DEL NEGOCIO, por negocio. La sube el
--     negocio (alcohol_ramp_subir: dueño o miembro activo, para un repartidor activo de su equipo), la aprueba o rechaza el equipo de To'Latino de la
--     ciudad, que no sea del negocio (alcohol_ramp_revisar), y el negocio la retira (alcohol_ramp_retirar). Vence SOLA: repartidor_puede_alcohol compara
--     expires_on con la fecha de la ciudad en cada consulta (sin barrido que la apague). Una en revisión y una aprobada a la vez (renovar no deja sin
--     constancia a quien ya la tiene: aprobar la nueva retira la vieja). RLS forzada (packages/db/rls.json, «persona»: el repartidor ve las suyas); se
--     escribe SOLO por sus funciones. El archivo es privado (privado/ramp/…) y se sirve por URL firmada (lib/entrega-privada.ts), nunca por /medios/.
-- (3) alcohol_quien_lleva(negocio, clases) (la de 0442, misma firma y contrato: «repartidor» o null): ahora además exige un repartidor FIJO y activo del
--     negocio con RAMP aprobada y vigente (siempre, aunque la regla no la exija: falla cerrada), y ya no depende de exige_ramp. Con la regla que exige
--     transportista, su licencia vigente; solo las clases que la regla deja entregar. alcohol_quien_lleva_op(negocio, pedido): lo mismo para un pedido
--     (sus clases; con repartidor asignado, ESE). Drive y Uber, nunca aquí (9al-12 y BR); el independiente, Mandao y Envíos (9w), nunca.
-- (4) operations_alcohol_repartidor: un pedido con alcohol solo se asigna a un repartidor que puede llevarlo (cualquier camino que ponga driver_id).
-- (5) operations_alcohol_entregado: un pedido con alcohol no pasa a entregado ni a recogido sin la revisión «ok» que le toca (alcohol_entrega_motivo):
--     a domicilio, la del repartidor ASIGNADO, de los últimos alcohol_id_vigencia_min minutos, con su ubicación y a alcohol_id_radio_m o menos de la
--     dirección del pedido (sin ubicación de la revisión o de la dirección: no; falla cerrada); para recoger, la del equipo en el mostrador, igual de
--     reciente. Sin repartidor asignado (Drive, Uber): no, hasta que exista su revisión (9al-12, BR). Cerrar como «devuelto» exige un pedido activo, un «no»
--     de la revisión sin «ok» después (alcohol_vuelta_de) o la entrega del proveedor que volvió (returned), y nunca la etapa de entregado; «devuelto» es
--     final (no se reabre ni pasa a entregado). Mira también status_detail. El índice del barrido de la vuelta, aparte (0446, concurrente). operations_prueba (0177) se reemplaza igual salvo una línea: ese «devuelto»
--     con alcohol no pide la foto o el código de ENTREGA (no se entregó; su constancia es la revisión que no pasó). Sin alcohol, idéntica.
-- (6) Nunca «dejar en la puerta»: operations_alcohol_en_mano (un pedido con alcohol no lleva drop = 'puerta').
-- (7) operation_lines.returned_at: la línea de alcohol que volvió cerrada a la tienda (la pone lib/alcohol-entrega.ts › devueltoSinId); alcohol_class, por si
--     el pedido es anterior a la copia de la clase al insertar (9al-5): se lee coalesce(l.alcohol_class, i.alcohol_class).
-- (8) Avisos: alc_devuelto (cliente, con tarjeta: lo que vuelve), alc_devuelto_sin_cobro (cliente, en efectivo: sin prometer devolución), biz_alc_vuelve (el
--     repartidor vuelve con el alcohol) y biz_alc_devuelto (cerrado como devuelto).
-- (9) La constancia guarda quién la retiró (ended_by: el negocio, el equipo o quien subió otra); el equipo revoca una aprobada (alcohol_ramp_revocar) y nadie
--     revisa ni revoca la suya ni la de su propio negocio.
--
-- compatible: tablas, columnas (con valor de fábrica nulo), funciones, disparadores y claves nuevas. Los disparadores solo actúan con operations.alcohol =
-- true, que nadie pone todavía (la venta, 9al-5, está detrás de alcohol.venta, apagada: F1). La app anterior no las usa. Volver atrás: nada se borra; un
-- disparador se contrae en una migración propia con su motivo.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

-- ── (1) Configuración ──
insert into config_keys (key, min, max, def, unit, section, label, help, editable, bloqueo, edit_in, sort) values
  ('alcohol_id_vigencia_min', 2, 60, 15, '{"es":"minutos","en":"minutes"}', 'repartidor', '{"es":"Alcohol · minutos que vale la revisión de la identificación","en":"Alcohol · minutes an ID check stays valid"}',
    '{"es":"Pasado este tiempo desde la revisión «ok», hay que revisar la identificación otra vez para entregar o para que se lo lleven.","en":"After this long since the «ok» check, the ID has to be checked again to hand it over."}', true, null, null, 2405),
  ('alcohol_id_radio_m', 50, 1000, 200, '{"es":"metros","en":"meters"}', 'repartidor', '{"es":"Alcohol · distancia máxima de la revisión a la dirección","en":"Alcohol · max distance from the check to the address"}',
    '{"es":"La revisión de la identificación cuenta solo si se hizo a esta distancia o menos de la dirección del pedido.","en":"The ID check counts only if it was done this close to the order address or closer."}', true, null, null, 2406),
  ('alcohol_reposicion_cents', 0, 2000, 0, '{"es":"centavos","en":"cents"}', 'negocios', '{"es":"Alcohol · cargo por reponer lo devuelto","en":"Alcohol · restocking charge on returns"}',
    '{"es":"Lo que se descuenta del alcohol que volvió cerrado a la tienda cuando no se pudo entregar. De fábrica, nada.","en":"What is kept from alcohol returned sealed to the store when it could not be delivered. By default, nothing."}', true, null, null, 2407),
  ('alcohol_vuelta_espera_min', 15, 240, 45, '{"es":"minutos","en":"minutes"}', 'repartidor', '{"es":"Alcohol · minutos para cerrar la vuelta sin el aviso del repartidor","en":"Alcohol · minutes to close the return without notice from the driver"}',
    '{"es":"Pasado este tiempo desde la revisión que no pasó, el negocio puede confirmar que el alcohol volvió aunque el repartidor no lo haya avisado.","en":"After this long since the failed check, the business can confirm the alcohol came back even if the driver did not say so."}', true, null, null, 2408)
on conflict (key) do nothing;

-- ── (7) Las líneas ──
alter table operation_lines add column if not exists alcohol_class text;
alter table operation_lines add column if not exists returned_at timestamptz;

-- ── (2) La constancia RAMP ──
create table if not exists driver_alcohol_certs (
  id           bigint generated always as identity primary key,
  user_id      uuid not null references users (id),
  driver_id    bigint not null references delivery_drivers (id),
  business_id  text not null references businesses (id),
  city_id      text not null references cities (id),
  kind         text not null default 'ramp_servidor' check (kind in ('ramp_servidor')),
  object_key   text not null check (object_key ~ '^privado/ramp/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|pdf)$'),
  expires_on   date not null check (expires_on between date '2020-01-01' and date '2100-12-31'),
  status       text not null default 'review' check (status in ('review', 'approved', 'rejected', 'expired', 'withdrawn')),
  reject_code  text check (reject_code in ('ilegible', 'vencida', 'no_coincide', 'incompleta', 'otro_documento')),
  created_by   uuid not null references users (id),
  reviewed_by  uuid references users (id),
  reviewed_at  timestamptz,
  ended_at     timestamptz,
  ended_by     uuid references users (id),
  created_at   timestamptz not null default now(),
  constraint driver_alcohol_certs_revisada check (status not in ('approved', 'rejected') or (reviewed_by is not null and reviewed_at is not null)),
  constraint driver_alcohol_certs_rechazo check ((status = 'rejected') = (reject_code is not null))
);
create unique index if not exists driver_alcohol_certs_en_revision on driver_alcohol_certs (user_id, business_id, kind) where status = 'review';
create unique index if not exists driver_alcohol_certs_aprobada on driver_alcohol_certs (user_id, business_id, kind) where status = 'approved';
create unique index if not exists driver_alcohol_certs_llave on driver_alcohol_certs (object_key);
create index if not exists driver_alcohol_certs_negocio on driver_alcohol_certs (business_id, status, id desc);
create index if not exists driver_alcohol_certs_persona on driver_alcohol_certs (user_id, id desc);
create index if not exists driver_alcohol_certs_vencen on driver_alcohol_certs (expires_on) where status = 'approved';

-- Solo por sus funciones (marca local a su transacción) o por el dueño de la base (migraciones, semilla, pruebas). La hora y la ciudad las pone la base.
-- Lo único que cambia de una fila es su estado (review → approved | rejected | withdrawn; approved → withdrawn | expired) con quién y cuándo; nada se borra.
create or replace function driver_alcohol_certs_antes() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not (acceso_es_dueno() or coalesce(current_setting('tl.alc_ramp', true), '') = '1') then
    raise exception 'alcohol: la constancia RAMP se escribe solo con sus funciones / only through its functions' using errcode = '42501';
  end if;
  if tg_op = 'DELETE' then raise exception 'alcohol: la constancia RAMP no se borra / is never deleted' using errcode = 'check_violation'; end if;
  if tg_op = 'INSERT' then
    new.created_at := now();
    if new.status <> 'review' or new.reviewed_by is not null or new.ended_at is not null then
      raise exception 'alcohol: la constancia RAMP entra en revisión / starts under review' using errcode = 'check_violation';
    end if;
    select b.city_id into new.city_id from businesses b where b.id = new.business_id;
    if not exists (select 1 from delivery_drivers d where d.id = new.driver_id and d.business_id = new.business_id and d.user_id = new.user_id and d.kind = 'fixed') then
      raise exception 'alcohol: la constancia es de un repartidor de ESE negocio / of a driver of that business' using errcode = 'check_violation';
    end if;
    return new;
  end if;
  if (to_jsonb(new) - array['status', 'reject_code', 'reviewed_by', 'reviewed_at', 'ended_at', 'ended_by']) <> (to_jsonb(old) - array['status', 'reject_code', 'reviewed_by', 'reviewed_at', 'ended_at', 'ended_by'])
     or not ((old.status = 'review' and new.status in ('approved', 'rejected', 'withdrawn')) or (old.status = 'approved' and new.status in ('withdrawn', 'expired'))) then
    raise exception 'alcohol: la constancia RAMP solo cambia de estado (% → %) / only its status changes', old.status, new.status using errcode = 'check_violation';
  end if;
  -- Quién la retiró queda escrito (el negocio o el equipo); la que vence sola, sin persona.
  if new.status = 'withdrawn' and new.ended_by is null then
    raise exception 'alcohol: la constancia retirada dice quién la retiró / a withdrawn certificate records who' using errcode = 'check_violation';
  end if;
  if new.status in ('withdrawn', 'expired') then new.ended_at := now(); else new.ended_by := null; end if;
  return new;
end $$;
drop trigger if exists driver_alcohol_certs_antes on driver_alcohol_certs;
create trigger driver_alcohol_certs_antes before insert or update or delete on driver_alcohol_certs for each row execute function driver_alcohol_certs_antes();
drop trigger if exists driver_alcohol_certs_sin_vaciar on driver_alcohol_certs;
create trigger driver_alcohol_certs_sin_vaciar before truncate on driver_alcohol_certs for each statement execute function alcohol_solo_insercion();

-- ¿Puede llevar alcohol de este negocio? Repartidor DEL NEGOCIO (fijo) activo, con su constancia RAMP aprobada y vigente EN LA FECHA DE SU CIUDAD, hoy.
create or replace function repartidor_puede_alcohol(p_user uuid, p_business text) returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (
    select 1 from driver_alcohol_certs r
      join delivery_drivers d on d.id = r.driver_id and d.user_id = r.user_id and d.business_id = r.business_id
     where r.user_id = p_user and r.business_id = p_business and r.kind = 'ramp_servidor'
       and r.status = 'approved'
       and r.expires_on >= fecha_en_ciudad(r.city_id, now())
       and d.status = 'active' and d.kind = 'fixed')
$$;

-- El negocio sube la constancia de un repartidor de su equipo (dueño o miembro activo; la persona que la app declaró). Una nueva en revisión reemplaza a la
-- que estaba en revisión (queda retirada); la aprobada sigue valiendo hasta que se apruebe la nueva.
create or replace function alcohol_ramp_subir(p_by uuid, p_driver bigint, p_key text, p_expires date) returns jsonb
  language plpgsql security definer set search_path = public, pg_temp as $$
declare d record; nid bigint;
begin
  perform acceso_exigir_persona(p_by, 'alcohol_ramp_subir');
  if not (acceso_es_dueno() or (p_by is not null and acceso_usuario() is not distinct from p_by)) then
    raise exception 'alcohol_ramp: la sube una persona del negocio / uploaded by someone at the business' using errcode = '42501';
  end if;
  select dd.id, dd.business_id, dd.user_id, dd.status, b.city_id into d from delivery_drivers dd join businesses b on b.id = dd.business_id where dd.id = p_driver and dd.kind = 'fixed' for update of dd;
  if d.id is null or d.user_id is null or d.status <> 'active' then raise exception 'alcohol_ramp: ese repartidor no está activo'; end if;
  if not (exists (select 1 from businesses b where b.id = d.business_id and b.owner_user_id = p_by)
          or exists (select 1 from business_members m where m.business_id = d.business_id and m.user_id = p_by and m.status = 'active')) then
    raise exception 'alcohol_ramp: esta persona no es del negocio' using errcode = '42501';
  end if;
  if p_expires < fecha_en_ciudad(d.city_id, now()) then return jsonb_build_object('ok', false, 'motivo', 'vencida'); end if;
  perform set_config('tl.alc_ramp', '1', true);
  update driver_alcohol_certs set status = 'withdrawn', ended_by = p_by where user_id = d.user_id and business_id = d.business_id and kind = 'ramp_servidor' and status = 'review';
  insert into driver_alcohol_certs (user_id, driver_id, business_id, city_id, object_key, expires_on, created_by)
    values (d.user_id, d.id, d.business_id, d.city_id, p_key, p_expires, p_by) returning id into nid;
  perform set_config('tl.alc_ramp', '0', true);
  return jsonb_build_object('ok', true, 'id', nid);
end $$;

-- El equipo de To'Latino la revisa: una persona del equipo activa de la ciudad del negocio (o de todas), la que la app declaró, que no sea del negocio.
-- Aprobar exige que no haya vencido y retira la aprobada anterior (la renovación).
create or replace function alcohol_ramp_revisar(p_staff uuid, p_cert bigint, p_ok boolean, p_code text) returns jsonb
  language plpgsql security definer set search_path = public, pg_temp as $$
declare r driver_alcohol_certs;
begin
  perform acceso_exigir_equipo(p_staff, 'alcohol_ramp_revisar');
  select * into r from driver_alcohol_certs where id = p_cert for update;
  if r.id is null then raise exception 'alcohol_ramp: la constancia no existe'; end if;
  if not exists (select 1 from staff_members s where s.user_id = p_staff and s.status = 'active' and (cardinality(s.cities) = 0 or r.city_id = any(s.cities))) then
    raise exception 'alcohol_ramp: la revisa el equipo de la ciudad del negocio' using errcode = '42501';
  end if;
  if es_su_negocio(p_staff, array[r.business_id]) then raise exception 'alcohol_ramp: nadie revisa la constancia de su propio negocio' using errcode = '42501'; end if;
  if r.user_id = p_staff then raise exception 'alcohol_ramp: nadie aprueba su propia constancia' using errcode = '42501'; end if;
  if r.status <> 'review' then return jsonb_build_object('ok', false, 'motivo', 'ya'); end if;
  perform set_config('tl.alc_ramp', '1', true);
  if p_ok then
    if r.expires_on < fecha_en_ciudad(r.city_id, now()) then perform set_config('tl.alc_ramp', '0', true); return jsonb_build_object('ok', false, 'motivo', 'vencida'); end if;
    update driver_alcohol_certs set status = 'withdrawn', ended_by = p_staff where user_id = r.user_id and business_id = r.business_id and kind = r.kind and status = 'approved';
    update driver_alcohol_certs set status = 'approved', reviewed_by = p_staff, reviewed_at = now() where id = r.id;
  else
    if p_code is null or p_code not in ('ilegible', 'vencida', 'no_coincide', 'incompleta', 'otro_documento') then raise exception 'alcohol_ramp: falta el motivo del rechazo'; end if;
    update driver_alcohol_certs set status = 'rejected', reject_code = p_code, reviewed_by = p_staff, reviewed_at = now() where id = r.id;
  end if;
  perform set_config('tl.alc_ramp', '0', true);
  return jsonb_build_object('ok', true, 'id', r.id, 'estado', case when p_ok then 'approved' else 'rejected' end);
end $$;

-- El negocio la retira (el repartidor ya no lleva alcohol): dueño o miembro activo del negocio de la constancia.
create or replace function alcohol_ramp_retirar(p_by uuid, p_cert bigint) returns jsonb
  language plpgsql security definer set search_path = public, pg_temp as $$
declare r driver_alcohol_certs;
begin
  perform acceso_exigir_persona(p_by, 'alcohol_ramp_retirar');
  if not (acceso_es_dueno() or (p_by is not null and acceso_usuario() is not distinct from p_by)) then
    raise exception 'alcohol_ramp: la retira una persona del negocio' using errcode = '42501';
  end if;
  select * into r from driver_alcohol_certs where id = p_cert for update;
  if r.id is null then raise exception 'alcohol_ramp: la constancia no existe'; end if;
  if not (exists (select 1 from businesses b where b.id = r.business_id and b.owner_user_id = p_by)
          or exists (select 1 from business_members m where m.business_id = r.business_id and m.user_id = p_by and m.status = 'active')) then
    raise exception 'alcohol_ramp: esta persona no es del negocio' using errcode = '42501';
  end if;
  if r.status not in ('review', 'approved') then return jsonb_build_object('ok', false, 'motivo', 'ya'); end if;
  perform set_config('tl.alc_ramp', '1', true);
  update driver_alcohol_certs set status = 'withdrawn', ended_by = p_by where id = r.id;
  perform set_config('tl.alc_ramp', '0', true);
  return jsonb_build_object('ok', true, 'id', r.id);
end $$;

-- El equipo de To'Latino revoca una aprobada (la constancia resultó falsa, el estado la anuló): la misma regla que aprobarla (equipo activo de la ciudad
-- del negocio, que no sea del negocio ni el repartidor). Queda escrito quién y cuándo; desde ese momento ese repartidor no lleva alcohol de ese negocio.
create or replace function alcohol_ramp_revocar(p_staff uuid, p_cert bigint) returns jsonb
  language plpgsql security definer set search_path = public, pg_temp as $$
declare r driver_alcohol_certs;
begin
  perform acceso_exigir_equipo(p_staff, 'alcohol_ramp_revocar');
  select * into r from driver_alcohol_certs where id = p_cert for update;
  if r.id is null then raise exception 'alcohol_ramp: la constancia no existe'; end if;
  if not exists (select 1 from staff_members s where s.user_id = p_staff and s.status = 'active' and (cardinality(s.cities) = 0 or r.city_id = any(s.cities))) then
    raise exception 'alcohol_ramp: la revoca el equipo de la ciudad del negocio' using errcode = '42501';
  end if;
  if es_su_negocio(p_staff, array[r.business_id]) or r.user_id = p_staff then
    raise exception 'alcohol_ramp: nadie revoca la constancia de su propio negocio ni la suya' using errcode = '42501';
  end if;
  if r.status <> 'approved' then return jsonb_build_object('ok', false, 'motivo', 'ya'); end if;
  perform set_config('tl.alc_ramp', '1', true);
  update driver_alcohol_certs set status = 'withdrawn', ended_by = p_staff where id = r.id;
  perform set_config('tl.alc_ramp', '0', true);
  return jsonb_build_object('ok', true, 'id', r.id);
end $$;

-- Lo que ve el negocio (sus repartidores) y el equipo: sin la llave del archivo (el archivo, por URL firmada aparte).
create or replace function alcohol_ramp_de(p_business text) returns table (id bigint, driver_id bigint, user_id uuid, status text, reject_code text, expires_on date,
    vigente boolean, created_at timestamptz, reviewed_at timestamptz)
  language sql stable security definer set search_path = public, pg_temp as $$
  select r.id, r.driver_id, r.user_id, r.status, r.reject_code, r.expires_on,
         r.status = 'approved' and r.expires_on >= fecha_en_ciudad(r.city_id, now()), r.created_at, r.reviewed_at
    from driver_alcohol_certs r
   where r.business_id = p_business and (acceso_ve_todo() or acceso_negocio() = p_business or r.user_id = acceso_usuario())
   order by r.id desc limit 200
$$;

alter table driver_alcohol_certs enable row level security;
alter table driver_alcohol_certs force row level security;
drop policy if exists acceso on driver_alcohol_certs;
create policy acceso on driver_alcohol_certs to tolatino_app
  using (acceso_ve_todo() or user_id = acceso_usuario()) with check (acceso_ve_todo() or user_id = acceso_usuario());

-- ── (3) Quién puede llevarlo ──
-- 'equipo' si el negocio tiene licencia vigente, la regla de su licencia deja entregar (con transportista vigente si la exige) y hay un repartidor de su
-- equipo que puede (con pedido: SU repartidor, si ya tiene uno; y solo las clases que la regla entrega). null = nadie (el pago ofrece solo recoger).
create or replace function alcohol_quien_lleva(p_business text, p_clases text[]) returns text language sql stable as $$
  with l as (select al.* from alcohol_licenses al where al.license_id = alcohol_licencia_vigente(p_business, now())),
       r as (select x.* from l, lateral alcohol_regla(l.state, l.type_key) x where x.id is not null)
  select case when exists (select 1 from l, r
                            where p_clases <@ r.entrega_clases
                              and (not r.exige_transportista or (l.transportista and l.transportista_expires_on >= fecha_en_ciudad(l.city_id, now()))))
               and exists (select 1 from delivery_drivers d where d.business_id = p_business and d.kind = 'fixed' and d.status = 'active' and d.user_id is not null
                              and repartidor_puede_alcohol(d.user_id, p_business))
              then 'repartidor' end
$$;

-- La misma respuesta para UN pedido (sus clases, y si ya tiene repartidor, ESE repartidor con su RAMP vigente). La usa el servidor (lib/alcohol-entrega.ts).
create or replace function alcohol_quien_lleva_op(p_business text, p_op bigint) returns text
  language plpgsql stable security definer set search_path = public, pg_temp as $$
declare drv bigint; uid uuid; clases text[];
begin
  select o.driver_id into drv from operations o where o.id = p_op and o.business_id = p_business;
  if not found then return null; end if;
  select coalesce(array_agg(distinct coalesce(l.alcohol_class, i.alcohol_class)), '{}') into clases
    from operation_lines l left join items i on i.id = l.item_id where l.operation_id = p_op and coalesce(l.alcohol_class, i.alcohol_class) is not null;
  if alcohol_quien_lleva(p_business, clases) is null then return null; end if;
  if drv is null then return 'repartidor'; end if;
  select d.user_id into uid from delivery_drivers d where d.id = drv and d.business_id = p_business and d.kind = 'fixed' and d.status = 'active';
  return case when uid is not null and repartidor_puede_alcohol(uid, p_business) then 'repartidor' end;
end $$;

-- ── (4) Solo se asigna a quien puede llevarlo ──
create or replace function operations_alcohol_repartidor() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare uid uuid;
begin
  if new.alcohol and new.driver_id is not null and (tg_op = 'INSERT' or new.driver_id is distinct from old.driver_id or new.alcohol is distinct from old.alcohol) then
    select d.user_id into uid from delivery_drivers d where d.id = new.driver_id and d.business_id = new.business_id and d.kind = 'fixed';
    if uid is null or not repartidor_puede_alcohol(uid, new.business_id) then
      raise exception 'alcohol: este repartidor no puede llevar alcohol (sin constancia RAMP vigente) / this driver cannot carry alcohol' using errcode = 'check_violation', hint = 'alcohol_ramp';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists operations_alcohol_repartidor on operations;
create trigger operations_alcohol_repartidor before insert or update of driver_id, alcohol on operations for each row
  when (new.alcohol and new.driver_id is not null) execute function operations_alcohol_repartidor();

-- ── (5) Entregado o recogido, solo con la revisión «ok» que le toca ──
-- Devuelve null si se puede; si no, el motivo: sin_revision · vencida · sin_ubicacion · sin_direccion · lejos.
create or replace function alcohol_entrega_motivo(p_op bigint, p_mode text, p_driver bigint, p_details jsonb) returns text
  language plpgsql stable security definer set search_path = public, pg_temp as $$
declare c record; uid uuid; dest geography; cli uuid;
begin
  if p_mode = 'delivery' then
    -- Sin repartidor del negocio (Drive, Uber): su revisión todavía no existe (9al-12, BR). Falla cerrada.
    if p_driver is null then return 'sin_revision'; end if;
    -- Solo el repartidor DEL NEGOCIO del pedido (fijo): el independiente (9w) nunca lleva alcohol.
    select d.user_id into uid from delivery_drivers d join operations o on o.id = p_op and o.business_id = d.business_id where d.id = p_driver and d.kind = 'fixed';
    if uid is null then return 'sin_revision'; end if;
    select x.id, x.by_kind, x.where_at, x.checked_at, x.geo into c from alcohol_id_checks x where x.id = alcohol_revision_ok(p_op, uid);
    if c.id is null or c.by_kind <> 'repartidor' or c.where_at <> 'puerta' then return 'sin_revision'; end if;
    if c.checked_at < now() - make_interval(mins => cfg_int('alcohol_id_vigencia_min')) then return 'vencida'; end if;
    if c.geo is null then return 'sin_ubicacion'; end if;
    select o.user_id into cli from operations o where o.id = p_op;
    select a.geo into dest from user_addresses a where a.id = uuid_o_nulo(p_details->'to'->>'addressId') and a.user_id = cli;
    if dest is null then return 'sin_direccion'; end if;
    if not st_dwithin(c.geo, dest, cfg_int('alcohol_id_radio_m')) then return 'lejos'; end if;
    return null;
  end if;
  select x.id, x.by_kind, x.where_at, x.checked_at into c from alcohol_id_checks x where x.id = alcohol_revision_ok(p_op, null);
  if c.id is null or c.by_kind <> 'equipo' or c.where_at <> 'mostrador' then return 'sin_revision'; end if;
  if c.checked_at < now() - make_interval(mins => cfg_int('alcohol_id_vigencia_min')) then return 'vencida'; end if;
  return null;
end $$;

create or replace function operations_alcohol_entregado() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare m text;
begin
  if not new.alcohol then return new; end if;
  -- «Devuelto» es final: ni se reabre, ni pasa a entregado, ni cambia de estado.
  if old.status = 'done' and old.status_detail is not distinct from 'devuelto' then
    if new.status is distinct from old.status or new.status_detail is distinct from old.status_detail or new.stage is distinct from old.stage then
      raise exception 'alcohol: un pedido devuelto a la tienda ya no cambia / a returned order is final' using errcode = 'check_violation', hint = 'alcohol_devuelto';
    end if;
    return new;
  end if;
  if coalesce(new.stage, '') in ('delivered', 'picked_up') and new.stage is distinct from old.stage then
    m := alcohol_entrega_motivo(new.id, new.mode, new.driver_id, new.details);
  elsif new.status_detail is not distinct from 'devuelto' and (new.status_detail is distinct from old.status_detail or new.status is distinct from old.status) then
    -- Cerrar como devuelto: solo un pedido activo, cerrado (done) y nunca con la etapa de entregado; con un «no» de la revisión sin «ok» después
    -- (alcohol_vuelta_de) o con la entrega del proveedor que de verdad volvió (returned).
    if old.status <> 'confirmed' or new.status <> 'done' or coalesce(new.stage, '') in ('delivered', 'picked_up') then
      raise exception 'alcohol: solo un pedido activo se cierra como devuelto / only an active order closes as returned' using errcode = 'check_violation', hint = 'alcohol_vuelta';
    end if;
    if not (exists (select 1 from alcohol_vuelta_de(new.id, null))
            or exists (select 1 from drive_deliveries d where d.operation_id = new.id and d.status = 'returned')) then
      raise exception 'alcohol: un pedido con alcohol vuelve a la tienda solo con la revisión de la identificación que no pasó / returns only after a failed ID check'
        using errcode = 'check_violation', hint = 'alcohol_vuelta';
    end if;
    return new;
  elsif new.status = 'done' and old.status is distinct from 'done' then
    m := alcohol_entrega_motivo(new.id, new.mode, new.driver_id, new.details);
  else
    return new;
  end if;
  if m is not null then
    raise exception 'alcohol: no se entrega sin la identificación revisada (%) / not handed over without the ID check', m using errcode = 'check_violation', hint = 'alcohol_entrega';
  end if;
  return new;
end $$;
drop trigger if exists operations_alcohol_entregado on operations;
create trigger operations_alcohol_entregado before update of status, stage, status_detail on operations for each row
  when (new.alcohol and (new.status is distinct from old.status or new.stage is distinct from old.stage or new.status_detail is distinct from old.status_detail))
  execute function operations_alcohol_entregado();

-- El índice del barrido de la vuelta (operations_alcohol_devueltos) va aparte, concurrente: 0446_alcohol_devueltos_idx.sql.

-- La prueba de entrega (0144, 0177): la vuelta sin ID de un pedido con alcohol NO es una entrega y no tiene foto ni código del cliente; su constancia es la
-- revisión de la identificación que no pasó (con su ubicación), que operations_alcohol_entregado exige para cerrar como «devuelto». Lo demás, igual que 0177.
create or replace function operations_prueba() returns trigger language plpgsql as $$
begin
  if new.alcohol and new.status_detail is not distinct from 'devuelto' and coalesce(new.stage, '') not in ('delivered', 'picked_up') then
    return new;
  end if;
  if new.kind = 'order' and coalesce(new.mode, 'pickup') = 'delivery' and new.driver_id is not null and new.status = 'done' and old.status is distinct from 'done'
     and coalesce((select s.proof from delivery_settings s where s.business_id = new.business_id), false)
     and not exists (select 1 from delivery_proofs p where p.operation_id = new.id) then
    raise exception 'entrega sin prueba' using errcode = 'P0001', hint = 'sin_prueba';
  end if;
  -- El mercado con repartidor: siempre la prueba del repartidor que lo lleva (foto o el código del cliente); nunca la del panel.
  if new.kind = 'market_order' and coalesce(new.mode, 'pickup') = 'delivery' and new.driver_id is not null and new.status = 'done' and old.status is distinct from 'done'
     and not exists (select 1 from delivery_proofs p where p.operation_id = new.id and p.kind in ('foto', 'codigo') and p.driver_id = new.driver_id) then
    raise exception 'entrega del mercado sin la prueba del repartidor' using errcode = 'P0001', hint = 'sin_prueba_repartidor';
  end if;
  return new;
end $$;

-- La revisión que NO pasó y deja al pedido volver a la tienda: la última sin «ok», si no hay una «ok» vigente después (de esa persona, si se dice). La lee
-- el servidor (lib/alcohol-entrega.ts) tras comprobar quién pide: alcohol_id_checks tiene RLS «sistema» y no se lee directo.
create or replace function alcohol_vuelta_de(p_op bigint, p_by uuid default null) returns table (id bigint, result text, checked_at timestamptz)
  language sql stable security definer set search_path = public, pg_temp as $$
  select x.id, x.result, x.checked_at from alcohol_id_checks x
   where x.operation_id = p_op and x.result <> 'ok' and (p_by is null or x.by_user_id = p_by)
     and alcohol_revision_ok(p_op, null) is null
   order by x.id desc limit 1
$$;

-- ── (6) Nunca en la puerta ──
alter table operations drop constraint if exists operations_alcohol_en_mano;
alter table operations add constraint operations_alcohol_en_mano check (not alcohol or coalesce(details->'drop'->>'drop', 'mano') <> 'puerta') not valid;
alter table operations validate constraint operations_alcohol_en_mano;

-- ── (8) Avisos ──
insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, biz_pref, title, body) values
  ('alc_devuelto', 'tx', null, true, 'sin_push', true, false, null, '{"es":"No se pudo entregar el alcohol","en":"The alcohol could not be delivered"}',
    '{"es":"No se pudo revisar la identificación al entregar tu pedido {num} de {negocio}, así que {donde}. Te devolvemos el alcohol ({monto}); lo demás se cobra. Si algo no estuvo bien, escríbenos en Ayuda.","en":"The ID could not be checked when handing over your order {num} from {negocio}, so {donde}. We refund the alcohol ({monto}); the rest is charged. If something was wrong, write to us in Help."}'),
  ('alc_devuelto_sin_cobro', 'tx', null, true, 'sin_push', true, false, null, '{"es":"No se pudo entregar el alcohol","en":"The alcohol could not be delivered"}',
    '{"es":"No se pudo revisar la identificación al entregar tu pedido {num} de {negocio}, así que {donde} y ese alcohol no se te cobra. Si algo no estuvo bien, escríbenos en Ayuda.","en":"The ID could not be checked when handing over your order {num} from {negocio}, so {donde} and that alcohol is not charged to you. If something was wrong, write to us in Help."}'),
  ('biz_alc_vuelve', 'biz', null, true, 'sin_push', true, false, 'pedidos', '{"es":"Un pedido con alcohol vuelve a tu tienda","en":"An order with alcohol is coming back"}',
    '{"es":"{repartidor} no pudo entregar el pedido {num} ({motivo}) y lo trae de vuelta. Cuando llegue, confirma en el pedido que volvió a la tienda.","en":"{repartidor} could not deliver order {num} ({motivo}) and is bringing it back. When it arrives, confirm on the order that it is back at the store."}'),
  ('biz_alc_devuelto', 'biz', null, true, 'sin_push', true, false, 'pedidos', '{"es":"Pedido con alcohol devuelto","en":"Order with alcohol returned"}',
    '{"es":"El pedido {num} de {cliente} quedó cerrado como devuelto: el alcohol volvió a tu tienda y no se le cobra al cliente; lo demás se cobra. Lo que te toca está en Cobros.","en":"Order {num} for {cliente} is closed as returned: the alcohol is back at your store and the customer is not charged for it; the rest is charged. Your share is in Payouts."}')
on conflict (key) do nothing;

-- Los disparadores no los ejecuta nadie a mano; lo que llama la app, solo la app (y el dueño).
revoke execute on function driver_alcohol_certs_antes(), operations_alcohol_repartidor(), operations_alcohol_entregado() from public;
revoke execute on function repartidor_puede_alcohol(uuid, text), alcohol_ramp_subir(uuid, bigint, text, date), alcohol_ramp_revisar(uuid, bigint, boolean, text),
  alcohol_ramp_retirar(uuid, bigint), alcohol_ramp_revocar(uuid, bigint), alcohol_ramp_de(text), alcohol_quien_lleva_op(text, bigint), alcohol_entrega_motivo(bigint, text, bigint, jsonb), alcohol_vuelta_de(bigint, uuid) from public;
grant execute on function repartidor_puede_alcohol(uuid, text), alcohol_ramp_subir(uuid, bigint, text, date), alcohol_ramp_revisar(uuid, bigint, boolean, text),
  alcohol_ramp_retirar(uuid, bigint), alcohol_ramp_revocar(uuid, bigint), alcohol_ramp_de(text), alcohol_quien_lleva_op(text, bigint), alcohol_entrega_motivo(bigint, text, bigint, jsonb), alcohol_vuelta_de(bigint, uuid) to tolatino_app;
-- La constancia se escribe solo por sus funciones (corren como el dueño): la app no inserta, ni cambia, ni borra.
revoke insert, update, delete on driver_alcohol_certs from tolatino_app;

select tolatino_privilegios();

commit;
