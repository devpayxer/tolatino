-- 1474 · S-156 · 31 dic · El historial de dueños, completo también cuando el negocio pasa un tiempo sin dueño. Al quedarse sin dueño se anota quién lo era (business_owner_exits); al llegar
-- el siguiente, el cambio entra en business_owner_changes como cualquier otro, con la fecha en que llegó. Todos los que preguntan de quién es una venta (1147, 1247, 1402, 1470, 1511) leen esa
-- lista y no cambian. Lo que se venda sin dueño sigue siendo del último que lo fue.
-- Solo guarda el id de la cuenta, que la purga ya conserva en business_owner_changes, stripe_accounts y business_members: ni nombre ni teléfono.
-- compatible: tabla, disparador y una función con la misma firma; el código de antes no la nota. Repetible.
-- Vuelta atrás: drop trigger negocio_sin_dueno on businesses; y negocio_dueno_al como en la 1147. Lo anotado se queda: solo inserción.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '2min';

-- (1) Quién dejó un negocio sin dueño, y cuándo
create table if not exists business_owner_exits (
  id bigint generated always as identity primary key,
  business_id text not null references businesses(id),
  owner uuid not null references users(id),
  at timestamptz not null default now(),
  reconstruida boolean not null default false
);
create index if not exists business_owner_exits_negocio on business_owner_exits (business_id, at desc, id desc);
create index if not exists business_owner_exits_owner on business_owner_exits (owner);
comment on table business_owner_exits is 'Quién era el dueño de un negocio cuando se quedó sin dueño (lo escribe la base; solo inserción).';
alter table business_owner_exits enable row level security;
alter table business_owner_exits force row level security;
drop policy if exists acceso on business_owner_exits;
create policy acceso on business_owner_exits to tolatino_app using ((select acceso_ve_todo())) with check ((select acceso_ve_todo()));
drop trigger if exists business_owner_exits_fija on business_owner_exits;
create trigger business_owner_exits_fija before update or delete on business_owner_exits for each row execute function business_owner_changes_fija();

-- Lo que la base escribe en su momento, y lo que la 1474 reconstruyó con lo guardado.
alter table business_owner_changes add column if not exists reconstruida boolean not null default false;
comment on column business_owner_changes.reconstruida is 'La 1474 la escribió después, con lo que constaba (la salida del anterior y el reclamo aprobado). false: la escribió la base al cambiar el dueño.';
comment on column business_owner_exits.reconstruida is 'La 1474 la escribió después, con la fila de dueño que cerró la purga. false: la escribió la base en su momento.';
-- Los negocios cuyo historial de antes no se pudo probar: los mira el equipo. Ni nombres ni cuentas: el negocio y por qué.
create table if not exists business_owner_dudas (
  business_id text primary key references businesses(id),
  motivo text not null check (motivo in ('liquidacion', 'traspaso', 'sin_papel')),
  created_at timestamptz not null default now()
);
comment on table business_owner_dudas is 'Negocios con un cambio de dueño anterior a la 1474 que no se pudo reconstruir. liquidacion: ya hay una hecha; traspaso: hubo un traspaso o una fusión en medio; sin_papel: no consta quién llegó o cuándo.';
alter table business_owner_dudas enable row level security;
alter table business_owner_dudas force row level security;
drop policy if exists acceso on business_owner_dudas;
create policy acceso on business_owner_dudas to tolatino_app using ((select acceso_ve_todo())) with check ((select acceso_ve_todo()));

create or replace function negocio_ultimo_dueno(p_negocio text) returns uuid language sql stable security definer set search_path = public, pg_temp as $$
  select x.owner from business_owner_exits x where x.business_id = p_negocio order by x.at desc, x.id desc limit 1
$$;

-- (2) Quedarse sin dueño y volver a tenerlo. De un dueño a otro lo sigue anotando negocio_cambia_cuenta (1144).
create or replace function negocio_sin_dueno() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare v uuid;
begin
  if new.owner_user_id is null then
    insert into business_owner_exits (business_id, owner) values (new.id, old.owner_user_id);
  else
    v := negocio_ultimo_dueno(new.id);
    if v is not null and cuenta_que_queda(v) <> cuenta_que_queda(new.owner_user_id) then
      insert into business_owner_changes (business_id, from_owner, to_owner) values (new.id, v, new.owner_user_id);
    end if;
  end if;
  return null;
end $$;
drop trigger if exists negocio_sin_dueno on businesses;
create trigger negocio_sin_dueno after update of owner_user_id on businesses for each row
  when ((old.owner_user_id is null) <> (new.owner_user_id is null)) execute function negocio_sin_dueno();

-- (3) La regla única de la 1147; mientras el negocio está sin dueño, contesta el último que lo fue.
create or replace function negocio_dueno_al(p_negocio text, p_at timestamptz) returns uuid language sql stable security definer set search_path = public, pg_temp as $$
  select cuenta_que_queda(coalesce((select o.from_owner from business_owner_changes o where o.business_id = p_negocio and o.at > p_at order by o.at, o.id limit 1), (select b.owner_user_id from businesses b where b.id = p_negocio), negocio_ultimo_dueno(p_negocio)))
$$;

-- (4) Lo de antes, solo lo que consta. La prueba es la fila de dueño que cerró la purga: de una cuenta purgada y con su razón ('left'; un traspaso, un reclamo o una fusión dejan la suya).
--     Quién llegó después lo dice su reclamo aprobado antes de la salida siguiente, y el cambio es del momento en que se aprobó. La cadena de un negocio se anota entera o no se anota:
--     cada quien que llegó es quien se fue después (o quien está hoy), sin otra salida ni un traspaso en medio. Con una liquidación ya hecha no se toca: partirla cambiaría lo ya pagado.
do $$
declare salidas int; cambios int; quedan int;
begin
  create temp table lo_de_antes on commit drop as
    select f.negocio, f.era, f.salio, f.sigue, f.n, coalesce(f.era_sigue, f.hoy) as queda, c.uid as llega, c.at as llego, f.hoy, f.limpia,
           exists (select 1 from business_owner_exits x where x.business_id = f.negocio) or exists (select 1 from business_owner_changes o where o.business_id = f.negocio and o.at >= f.salio) as sabido
      from (select b.id as negocio, b.owner_user_id as hoy, m.user_id as era, m.removed_at as salio, u.purged_at is not null and m.removed_reason = 'left' as limpia,
                   lead(m.removed_at) over w as sigue, lead(m.user_id) over w as era_sigue, row_number() over (partition by b.id order by m.removed_at desc, m.id desc) as n
              from businesses b join business_members m on m.business_id = b.id and m.kind = 'owner' and m.status = 'removed' and m.removed_at is not null join users u on u.id = m.user_id
            window w as (partition by b.id order by m.removed_at, m.id)) f
      left join lateral (select c.user_id as uid, c.decided_at as at from claims c where c.business_id = f.negocio and c.status = 'approved' and c.decided_at > f.salio and (f.sigue is null or c.decided_at < f.sigue)
                          order by c.decided_at, c.id limit 1) c on true;
  -- Sin dueño hoy: quién fue el último.
  with n as (insert into business_owner_exits (business_id, owner, at, reconstruida) select a.negocio, a.era, a.salio, true from lo_de_antes a where a.n = 1 and a.limpia and a.hoy is null and not a.sabido returning 1)
  select count(*) into salidas from n;
  -- Los que llegaron, si toda su cadena consta (la última salida de un negocio sin dueño no espera a nadie).
  with n as (insert into business_owner_changes (business_id, from_owner, to_owner, at, reconstruida)
  select a.negocio, a.era, a.llega, a.llego, true from lo_de_antes a
   where a.llega is not null and not a.sabido and cuenta_que_queda(a.era) <> cuenta_que_queda(a.llega)
     and not exists (select 1 from lo_de_antes z where z.negocio = a.negocio and not z.sabido
                        and (not z.limpia or z.llega is null and z.queda is not null and cuenta_que_queda(z.queda) <> cuenta_que_queda(z.era) or z.llega is not null and cuenta_que_queda(z.llega) is distinct from cuenta_que_queda(z.queda)))
     and not exists (select 1 from negocio_traspasos t where t.business_id = a.negocio and t.status = 'applied')
     and not exists (select 1 from event_settlements s where s.business_id = a.negocio)
     and not exists (select 1 from fogon_liquidaciones l where l.business_id = a.negocio)
   order by a.negocio, a.llego returning 1)
  select count(*) into cambios from n;
  -- Lo dudoso no se inventa: queda en la lista, con su porqué. Se mira al final, sobre lo que ya hay anotado: una salida sin su cambio, o un negocio sin dueño del que no consta el último.
  with n as (insert into business_owner_dudas (business_id, motivo)
  select distinct a.negocio, case when exists (select 1 from event_settlements s where s.business_id = a.negocio) or exists (select 1 from fogon_liquidaciones l where l.business_id = a.negocio) then 'liquidacion'
                                  when exists (select 1 from negocio_traspasos t where t.business_id = a.negocio and t.status = 'applied') or exists (select 1 from lo_de_antes z where z.negocio = a.negocio and not z.limpia) then 'traspaso'
                                  else 'sin_papel' end
    from lo_de_antes a
   where a.limpia and a.queda is not null and cuenta_que_queda(a.queda) <> cuenta_que_queda(a.era)
         and not exists (select 1 from business_owner_changes o where o.business_id = a.negocio and o.at >= a.salio and cuenta_que_queda(o.from_owner) = cuenta_que_queda(a.era))
      or a.n = 1 and a.hoy is null and not exists (select 1 from business_owner_exits x where x.business_id = a.negocio)
  on conflict (business_id) do nothing returning 1)
  select count(*) into quedan from n;
  raise notice '1474: % salidas y % cambios de dueño anotados; % negocios dudosos, en business_owner_dudas', salidas, cambios, quedan;
end $$;
-- (fin 4)

revoke execute on function negocio_sin_dueno(), negocio_ultimo_dueno(text), negocio_dueno_al(text, timestamptz) from public;
grant execute on function negocio_dueno_al(text, timestamptz) to tolatino_app;
select tolatino_privilegios();
revoke insert on business_owner_exits from tolatino_app; -- la escribe el disparador
revoke insert, update, delete on business_owner_dudas from tolatino_app; -- la escribe la 1474
commit;
