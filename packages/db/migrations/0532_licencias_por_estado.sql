-- 0532 · 22 dic · CA-7a, porción P (docs/diseno/plan/ca7a.md, Parte 1 punto 3 y P4; decisiones DG y DH; permisos). Quién tiene el permiso que pide algo del catálogo.
--   · license_kind_categories (kind, category_id): una licencia deja de ser de una sola categoría. license_kinds.category_id se queda (la app la lee); la copia la
--     mantiene un disparador, porque el catálogo de licencias también se siembra (seeds/licencias.sql) después de las migraciones.
--   · license_rules (license_class, scope, kind, status): qué licencia concreta cumple una clase general (service_templates.license_need) en 'US' (la da el gobierno
--     federal) o en un estado. Si el estado tiene filas propias para la clase mandan ellas y las de 'US' no cuentan (entre dos, la más estricta: DH); una fila apagada
--     ('off') cierra. SIN FILA PARA EL ESTADO NI PARA 'US' = NO SE CUMPLE: nunca se aplica la de otro estado ni un valor por defecto (DG).
--     Solo se siembra lo que un motor ya exige: el alcohol en PA (alcohol_licencia_vigente, 0438). Las demás clases quedan sin regla, o sea apagadas.
--   · licenses.expires_on: hasta cuándo vale (nulo = sin fecha declarada). Solo entra en la misma escritura en que el equipo la verifica, y se borra si cambia el
--     número: las dos cosas las hace cumplir la base (licenses_vencimiento).
--   · permiso_vigente(negocio, clase [, momento [, estado]]): LA respuesta, comparando la fecha en cada consulta: licencia del NEGOCIO (member_id nulo), 'valid', sin
--     vencer en la fecha de su ciudad, sacada en el estado del negocio y de una clave que la regla acepta. El licor lo decide alcohol_licencia_vigente. Al vencer deja de
--     cumplirse sola, aunque ningún barrido corra. El cuarto dato es el estado del cliente en un servicio a domicilio (P4): entonces el permiso se exige en los dos
--     estados. licenses.state es el estado que dio la licencia cuando no es el de la ciudad del negocio; estado_de_zip saca el del cliente de su dirección.
--
-- compatible: dos tablas nuevas, dos columnas nulas, dos disparadores y dos funciones nuevos. La app anterior no los lee; su disparador solo borra una
--   fecha que ella no escribe.
-- Vuelta atrás: drop trigger licenses_vencimiento on licenses y license_kinds_categoria on license_kinds; las tablas, la columna y la función pueden quedarse.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

create table if not exists license_kind_categories (
  kind         text not null references license_kinds (key),
  category_id  text not null references categories (id),
  primary key (kind, category_id)
);
create index if not exists license_kind_categories_cat_idx on license_kind_categories (category_id);
insert into license_kind_categories (kind, category_id) select key, category_id from license_kinds on conflict do nothing;

create or replace function license_kinds_categoria() returns trigger language plpgsql as $$
begin
  insert into license_kind_categories (kind, category_id) values (new.key, new.category_id) on conflict do nothing;
  return null;
end $$;
drop trigger if exists license_kinds_categoria on license_kinds;
create trigger license_kinds_categoria after insert or update of category_id on license_kinds for each row execute function license_kinds_categoria();

create table if not exists license_rules (
  license_class text not null check (license_class ~ '^[a-z0-9_]{2,40}$'),
  scope         text not null check (scope ~ '^[A-Z]{2}$'),
  kind          text not null references license_kinds (key),
  status        text not null default 'on' check (status in ('on', 'off')),
  updated_at    timestamptz not null default now(),
  updated_by    uuid references users (id),
  primary key (license_class, scope, kind)
);
create index if not exists license_rules_kind_idx on license_rules (kind);
insert into license_rules (license_class, scope, kind) values
  ('licor', 'PA', 'pa_plcb'), ('licor', 'PA', 'pa_plcb_food'), ('licor', 'PA', 'pa_plcb_merc')
on conflict do nothing;
-- De qué categorías es una licencia cambia por migración. Las reglas por estado las agrega, enciende y apaga el equipo (app/admin/acciones-permisos.ts: cat:encender, motivo
-- y auditoría); ninguna se borra: apagada, cierra.
revoke insert, update, delete on license_kind_categories from tolatino_app;
revoke delete on license_rules from tolatino_app;

alter table licenses add column if not exists expires_on date;
-- El estado que dio la licencia, si no es el de la ciudad del negocio (nulo = el de su ciudad). Lo pone el servidor, sacado de la regla que la acepta.
alter table licenses add column if not exists state text check (state is null or state ~ '^[A-Z]{2}$');
create or replace function licenses_vencimiento() returns trigger language plpgsql as $$
begin
  if tg_op = 'UPDATE' and new.number is distinct from old.number and new.expires_on is not distinct from old.expires_on then new.expires_on := null; end if;
  if new.expires_on is not null and (tg_op = 'INSERT' or new.expires_on is distinct from old.expires_on)
     and (new.status <> 'valid' or new.checked_at is null or (tg_op = 'UPDATE' and new.checked_at is not distinct from old.checked_at)) then
    raise exception 'licenses.expires_on la pone el equipo al verificar la licencia (status valid y checked_at en la misma escritura)' using errcode = 'check_violation';
  end if;
  return new;
end $$;
drop trigger if exists licenses_vencimiento on licenses;
create trigger licenses_vencimiento before insert or update of number, expires_on on licenses for each row execute function licenses_vencimiento();

-- El estado de un código postal: el mapa de códigos (geo_zips) y, si no está cargado, el de la ciudad de To'Latino que lo cubre. Nulo = no se sabe (y sin saberlo, lo que pide permiso no sale).
create or replace function estado_de_zip(p_zip text) returns text language sql stable as $$
  select coalesce((select g.state from geo_zips g where g.zip = p_zip limit 1), (select c.state from cities c where p_zip = any (c.zips) order by c.id limit 1))
$$;

-- Con p_state (servicio a domicilio), el permiso tiene que estar vigente EN LOS DOS estados: el del negocio y el del cliente, cada uno con su regla (o la federal).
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
               and (r.scope = 'US' or coalesce(l.state, lc.state) = s.state)
               and (l.expires_on is null or l.expires_on >= fecha_en_ciudad(b.city_id, p_at))
               and case when k.alcohol or p_class = 'licor' then l.id = alcohol_licencia_vigente(b.id, p_at) else true end)))
$$;

-- Tablas y función nuevas: los privilegios mínimos de la app al día (guardián rolesMinimoPrivilegio).
select tolatino_privilegios();

commit;
