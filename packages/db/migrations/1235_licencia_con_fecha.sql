-- 1235 · 23 dic · La fecha de la licencia es obligatoria (docs/diseno/plan/carril-confianza.md §6; permisos). Una licencia se da por buena con hasta cuándo vale.
--   · license_kinds.no_vence: el tipo que no vence. Falso de fábrica: si no se sabe, vence. Lo cambia el Super Admin (Catálogo › Permisos por estado) con motivo y auditoría.
--   · licenses.sin_fecha_hasta: hasta qué día cuenta una verificada de antes que no tiene fecha: 30 días en su ciudad. Lo pone solo la base, una vez por licencia, y no se mueve.
--   · licenses.fecha_dicha: la fecha que escribe el negocio. La ve el equipo en su caso; no decide nada.
--   · licenses_vencimiento_fecha (disparador): el rol de la app no da por buena una licencia sin fecha si su tipo vence, ni toca el plazo. El licor va por su motor (0438).
--     Se llama así para correr después de licenses_vencimiento (0532), que es quien borra la fecha al cambiar el número.
--   · licencia_vale pide fecha, tipo que no vence o plazo. licencia_con_fecha: vale y además tiene fecha o su tipo no vence; la pregunta lo que se abre nuevo.
--   · permiso_vigente (0690): la fecha la decide licencia_vale. Sus condiciones de estado, regla y licor no cambian.
--
-- compatible: tres columnas (nulas o con valor de fábrica), funciones y cuatro disparadores nuevos. Mientras cambia la versión, la app anterior que verifique sin fecha recibe un
--   error y no guarda nada.
-- Vuelta atrás: drop trigger licenses_vencimiento_fecha on licenses; drop trigger licencias_plazo_al_volver on businesses y on business_members; licencia_vale con el cuerpo de la 1234 y permiso_vigente con el de la 0690. Las columnas se quedan.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '2min';

alter table license_kinds add column if not exists no_vence boolean not null default false;
alter table licenses add column if not exists sin_fecha_hasta date;
alter table licenses add column if not exists fecha_dicha date;
create index if not exists licenses_sin_fecha_idx on licenses (sin_fecha_hasta) where status = 'valid' and expires_on is null and sin_fecha_hasta is not null;

create or replace function licenses_vencimiento_fecha() returns trigger language plpgsql as $$
begin
  if current_user = 'tolatino_app' and new.sin_fecha_hasta is distinct from (case when tg_op = 'UPDATE' then old.sin_fecha_hasta end) then
    raise exception 'licenses.sin_fecha_hasta lo pone solo la base' using errcode = 'check_violation', constraint = 'licenses_plazo';
  end if;
  -- Otro número o quien la dio es otro documento: ni el plazo ni la fecha que se dijo eran de él.
  if tg_op = 'UPDATE' and (new.number is distinct from old.number or new.issued_by is distinct from old.issued_by) then
    if new.sin_fecha_hasta is not distinct from old.sin_fecha_hasta then new.sin_fecha_hasta := null; end if;
    if new.fecha_dicha is not distinct from old.fecha_dicha then new.fecha_dicha := null; end if;
  end if;
  if current_user = 'tolatino_app' and new.status = 'valid' and new.expires_on is null
     and (tg_op = 'INSERT' or old.status <> 'valid' or old.expires_on is not null or new.checked_at is distinct from old.checked_at or new.verified_at is distinct from old.verified_at
          or new.number is distinct from old.number or new.issued_by is distinct from old.issued_by or new.kind <> old.kind
          or new.business_id <> old.business_id or new.member_id is distinct from old.member_id)
     and not exists (select 1 from license_kinds k where k.key = new.kind and (k.no_vence or k.alcohol)) then
    raise exception 'licenses: verificar pide hasta cuándo vale (o un tipo que no vence)' using errcode = 'check_violation', constraint = 'licenses_con_fecha';
  end if;
  return new;
end $$;
drop trigger if exists licenses_vencimiento_fecha on licenses;
create trigger licenses_vencimiento_fecha before insert or update on licenses for each row execute function licenses_vencimiento_fecha();

-- compatible: la misma firma; una verificada sin fecha ya no vale para siempre: hasta su plazo, o si su tipo no vence.
create or replace function licencia_vale(p_licencia bigint, p_at timestamptz default now()) returns boolean language sql stable as $$
  select exists (
    select 1 from licenses l left join license_kinds k on k.key = l.kind left join alcohol_licenses al on al.license_id = l.id
     where l.id = p_licencia and l.status = 'valid'
       and (l.expires_on is null or l.expires_on >= fecha_en_ciudad(l.city_id, p_at))
       and (l.expires_on is not null or al.license_id is not null or k.no_vence or l.sin_fecha_hasta >= fecha_en_ciudad(l.city_id, p_at))
       and (al.license_id is null or (al.verified_at is not null and al.expires_on >= fecha_en_ciudad(al.city_id, p_at))))
$$;
create or replace function licencia_con_fecha(p_licencia bigint, p_at timestamptz default now()) returns boolean language sql stable as $$
  select licencia_vale(p_licencia, p_at) and exists (
    select 1 from licenses l left join license_kinds k on k.key = l.kind left join alcohol_licenses al on al.license_id = l.id
     where l.id = p_licencia and (l.expires_on is not null or al.expires_on is not null or k.no_vence))
$$;

-- compatible: el cuerpo es el de la 0690; cambia una línea: la fecha la decide licencia_vale, en la ciudad de la licencia.
create or replace function permiso_vigente(p_business text, p_class text, p_at timestamptz default now(), p_state text default null) returns boolean language sql stable as $$
  select exists (
    select 1
      from businesses b
      join cities c on c.id = b.city_id
     where b.id = p_business
       and not exists (
         select 1 from unnest(array[c.state, coalesce(p_state, c.state)]) s(state)
          where not exists (
            select 1
              from license_rules r
              join licenses l on l.business_id = b.id and l.kind = r.kind and l.member_id is null and l.status = 'valid'
              join cities lc on lc.id = l.city_id
              join license_kinds k on k.key = l.kind
             where r.license_class = p_class and r.status = 'on'
               and r.scope = case when exists (select 1 from license_rules x where x.license_class = p_class and x.scope = s.state) then s.state else 'US' end
               and ((r.scope = 'US' and not k.local_issuer) or coalesce(l.state, lc.state) = s.state)
               and licencia_vale(l.id, p_at)
               and case when k.alcohol or p_class = 'licor' then l.id = alcohol_licencia_vigente(b.id, p_at) else true end)))
$$;

-- El plazo de las verificadas sin fecha (del negocio y de quien sigue en su equipo) y su caso en Licencias. Solo donde nunca lo hubo: repetirla no lo reinicia.
-- Corre como quien la llama: al rol de la app se lo niega el disparador de arriba.
create or replace function licencias_dar_plazo(p_kind text default null) returns integer language sql as $$
  with p as (
    update licenses l set sin_fecha_hasta = fecha_en_ciudad(l.city_id, now()) + 30
      from license_kinds k, businesses b
     where k.key = l.kind and b.id = l.business_id and (p_kind is null or k.key = p_kind) and not k.no_vence
       and l.status = 'valid' and l.expires_on is null and l.sin_fecha_hasta is null and b.status not in ('closed', 'merged')
       and not exists (select 1 from alcohol_licenses al where al.license_id = l.id)
       and (l.member_id is null or exists (select 1 from business_members m where m.id = l.member_id and m.status = 'active'))
    returning l.id, l.business_id, l.city_id),
  q as (
    insert into queue_items (queue, subject_kind, subject_id, business_id, city_id) select 'lic', 'license', p.id::text, p.business_id, p.city_id from p
    on conflict do nothing returning 1)
  select count(*)::int from p
$$;

-- Quitarle «no vence» a un tipo da ese plazo a las suyas que nunca lo tuvieron; en los dos sentidos se rehacen las marcas «con licencia». Corre como el dueño: el plazo lo pone la base.
create or replace function license_kinds_no_vence() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not new.no_vence then perform licencias_dar_plazo(new.key); end if;
  perform licencias_refrescar(x.business_id) from (select distinct l.business_id from licenses l where l.kind = new.key and l.status = 'valid' and l.expires_on is null) x;
  return null;
end $$;
revoke all on function license_kinds_no_vence() from public;
drop trigger if exists license_kinds_no_vence on license_kinds;
create trigger license_kinds_no_vence after update of no_vence on license_kinds for each row when (old.no_vence is distinct from new.no_vence) execute function license_kinds_no_vence();

-- Un negocio que reabre o una persona que vuelve al equipo: su verificada de antes, sin fecha, empieza ahí el mismo plazo (si nunca lo tuvo). Corre como el dueño: el plazo lo pone la base.
create or replace function licencias_plazo_al_volver() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare neg text := case when tg_table_name = 'businesses' then to_jsonb(new)->>'id' else to_jsonb(new)->>'business_id' end;
begin
  if exists (select 1 from licenses l where l.business_id = neg and l.status = 'valid' and l.expires_on is null and l.sin_fecha_hasta is null) then
    if licencias_dar_plazo() > 0 then perform licencias_refrescar(neg); end if;
  end if;
  return null;
end $$;
revoke all on function licencias_plazo_al_volver() from public;
drop trigger if exists licencias_plazo_al_volver on businesses;
create trigger licencias_plazo_al_volver after update of status on businesses for each row when (old.status in ('closed', 'merged') and new.status not in ('closed', 'merged')) execute function licencias_plazo_al_volver();
drop trigger if exists licencias_plazo_al_volver on business_members;
create trigger licencias_plazo_al_volver after update of status on business_members for each row when (old.status <> 'active' and new.status = 'active') execute function licencias_plazo_al_volver();

insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, biz_pref, app, title, body) values
  ('biz_licencia_fecha', 'biz', null, false, 'nunca', true, false, null, 'negocio', '{"es":"Falta la fecha de tu licencia","en":"Your license needs its date"}',
    '{"es":"«{licencia}» de {negocio} cuenta hasta el {fecha}. Escribe hasta cuándo vale en {donde}: el equipo la confirma.","en":"“{licencia}” for {negocio} counts until {fecha}. Enter its expiration date in {donde}: the team confirms it."}'),
  ('biz_licencia_fecha_7', 'biz', null, false, 'nunca', true, false, null, 'negocio', '{"es":"Tu licencia deja de contar el {fecha}","en":"Your license stops counting after {fecha}"}',
    '{"es":"A «{licencia}» de {negocio} le falta su fecha. Cuenta hasta el {fecha}; después, lo que la pide deja de salir. Escríbela en {donde}.","en":"“{licencia}” for {negocio} is missing its date. It counts until {fecha}; after that, what needs it stops showing. Enter it in {donde}."}'),
  ('biz_licencia_fecha_paso', 'biz', null, false, 'nunca', true, false, null, 'negocio', '{"es":"Tu licencia dejó de contar: falta su fecha","en":"Your license stopped counting: its date is missing"}',
    '{"es":"«{licencia}» de {negocio} contó hasta el {fecha}. Escribe hasta cuándo vale en {donde}; vuelve a contar cuando el equipo la confirme.","en":"“{licencia}” for {negocio} counted until {fecha}. Enter its expiration date in {donde}; it counts again once the team confirms it."}')
on conflict (key) do nothing;

select licencias_dar_plazo();
select licencias_refrescar(x.business_id) from (select distinct business_id from licenses l where l.status = 'valid' and not licencia_vale(l.id)) x;
-- Analítica (tolatino_lectura) pregunta a licencia_vale, que mira la ficha de licor: solo esas columnas.
grant select (license_id, city_id, expires_on, verified_at) on alcohol_licenses to tolatino_lectura;
select tolatino_privilegios();
commit;
