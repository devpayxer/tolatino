-- 0430 · 9dd-8 (revisión) · La PAUSA de DoorDash a un negocio es un CANDADO del equipo, no una regla del negocio. Antes (44a22885) la pausa era una regla
-- nueva del negocio en «off» que el propio negocio podía volver a encender desde su panel. Ahora:
-- (1) drive_business_pauses: el historial de pausas (paused = true) y reanudaciones (paused = false) que decide el Super Admin, SOLO DE INSERCIÓN, con
--     quién, su motivo (3 a 200) y la ciudad (la pone la base: la del negocio). El estado vigente es la última fila del negocio (drive_pausado). La base
--     no deja pausar a uno ya pausado ni reanudar a uno que no lo está (hint drive_pausa_igual), con el negocio bloqueado (pg_advisory_xact_lock
--     'drive-pausa:<negocio>', la misma llave que usa lib/drive-admin.ts): dos personas a la vez no dejan dos pausas.
-- (2) drive_puede_negocio (la que decide si un negocio puede llevar DoorDash: al guardar su regla, al congelar el reparto del pedido, al crear la entrega y
--     en el despacho) exige además que NO esté pausado. Nada de Drive corre para un negocio pausado aunque su regla diga «siempre» o «de respaldo».
--     Lo que está en vuelo y todavía no se aceptó en DoorDash (requesting / quote) se corta: lib/drive-despacho.ts › cotizarYAceptar vuelve a mirar
--     drive_puede_negocio, la pasa a quote_rejected y el pedido vuelve al equipo del negocio. Lo ya aceptado sigue su curso hasta terminar.
--     El alta de la tienda en DoorDash (drive_stores) no mira la pausa: no manda pedidos ni mueve dinero.
-- (3) business_drive_rules_0_pausa: con la pausa, la base no acepta una regla del negocio con DoorDash encendido (hint drive_pausado; «off» sí). Corre
--     antes que business_drive_rules_antes (los disparadores de la misma tabla y momento corren por orden de nombre: «0_pausa» < «antes»), así el
--     negocio pausado lee por qué y no «drive_categoria».
-- Las reglas del negocio no se tocan: al reanudar, rige la que tenía (con los límites de su ciudad de ese día, como siempre).
-- compatible: tabla nueva, función nueva y un disparador nuevo; drive_puede_negocio cambia de cuerpo (misma firma) y sin ninguna pausa devuelve lo mismo que antes: la app anterior no escribe la tabla nueva y nada cambia para ella mientras nadie pause.
-- Volver atrás: la app anterior no lee las pausas; un negocio pausado sigue sin DoorDash en la base (drive_puede_negocio) hasta que se reanude.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

-- ════════════════════ (1) Las pausas ════════════════════
create table if not exists drive_business_pauses (
  id           bigint generated always as identity primary key,
  business_id  text not null references businesses (id),
  city_id      text not null references cities (id),
  paused       boolean not null,
  reason       text not null check (char_length(btrim(reason)) between 3 and 200),
  created_by   uuid not null references users (id),
  created_at   timestamptz not null default now()
);
create index if not exists drive_business_pauses_vigente on drive_business_pauses (business_id, id desc);
create index if not exists drive_business_pauses_ciudad on drive_business_pauses (city_id, id desc);
-- La lista de pausados de una ciudad (lib/drive-admin.ts › pausadosDe) solo mira las filas de pausa.
create index if not exists drive_business_pauses_ciudad_pausa on drive_business_pauses (city_id, id desc) where paused;

-- ¿Está pausado? La última fila del negocio (sin ninguna: no).
create or replace function drive_pausado(p_business text) returns boolean language sql stable as $$
  select coalesce((select p.paused from drive_business_pauses p where p.business_id = p_business order by p.id desc limit 1), false)
$$;

create or replace function drive_business_pauses_antes() returns trigger language plpgsql as $$
declare b businesses;
begin
  select * into b from businesses where id = new.business_id;
  if b.id is null then raise exception 'drive: ese negocio no existe' using errcode = '23514', hint = 'drive_pausa'; end if;
  -- La ciudad y la hora las pone la base; el negocio, bloqueado: la que llega segunda ve la primera.
  new.city_id := b.city_id; new.created_at := now();
  perform pg_advisory_xact_lock(hashtext('drive-pausa:' || new.business_id));
  if drive_pausado(new.business_id) = new.paused then
    raise exception 'drive: ese negocio ya está %', case when new.paused then 'pausado' else 'sin pausa' end using errcode = '23514', hint = 'drive_pausa_igual';
  end if;
  return new;
end $$;
drop trigger if exists drive_business_pauses_antes on drive_business_pauses;
create trigger drive_business_pauses_antes before insert on drive_business_pauses for each row execute function drive_business_pauses_antes();
drop trigger if exists drive_business_pauses_inmutable on drive_business_pauses;
create trigger drive_business_pauses_inmutable before update or delete on drive_business_pauses for each row execute function reparto_solo_insercion();
drop trigger if exists drive_business_pauses_sin_truncate on drive_business_pauses;
create trigger drive_business_pauses_sin_truncate before truncate on drive_business_pauses for each statement execute function reparto_solo_insercion();

-- ════════════════════ (2) Quién puede llevar DoorDash ════════════════════
-- Vende productos con pedido en la app (su categoría admite el módulo de pedidos y el negocio lo tiene encendido), si es una cocina de casa su ciudad no
-- tiene encendido «reparto.drive_sin_cocinas_casa», y el equipo NO lo pausó.
create or replace function drive_puede_negocio(p_business text) returns boolean language sql stable as $$
  select exists (select 1 from businesses b join categories c on c.id = b.category_id
                  where b.id = p_business and c.allowed_modules ? 'pedidos' and 'pedidos' = any (b.modules_on)
                    and not (drive_cocina_casa(b.id) and flag_en_ciudad('reparto.drive_sin_cocinas_casa', b.city_id))
                    and not drive_pausado(b.id))
$$;

-- ════════════════════ (3) La regla del negocio con la pausa ════════════════════
create or replace function business_drive_rules_pausa() returns trigger language plpgsql as $$
begin
  if new.drive_mode <> 'off' and drive_pausado(new.business_id) then
    raise exception 'drive: To''Latino pausó DoorDash para este negocio' using errcode = '23514', hint = 'drive_pausado';
  end if;
  return new;
end $$;
drop trigger if exists business_drive_rules_0_pausa on business_drive_rules;
create trigger business_drive_rules_0_pausa before insert on business_drive_rules for each row execute function business_drive_rules_pausa();

select tolatino_privilegios();

commit;
