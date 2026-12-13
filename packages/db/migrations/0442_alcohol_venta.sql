-- 0442 · 9al-5 (decisión BQ, 11 dic; CA, 13 dic; plan docs/diseno/plan/alcohol.md §4.5, §4.8, §9.1 #3–#6) · Alcohol: LA DECISIÓN de venta. Lo escribe un
-- modelo y lo revisa otro (regla 14: dinero, permisos, datos personales, migración). Solo expande; nada se borra (estados); lo versionado es de solo inserción.
--
-- Una sola pregunta, alcohol_puede_vender(...), que hacen el carrito, el pago, el panel y el despacho, y que la base vuelve a exigir al confirmar. Evalúa, EN
-- ESTE ORDEN, y devuelve el PRIMER motivo (lib/alcohol-comun.ts › MOTIVOS_ALCOHOL tiene los textos ES/EN; aquí solo la clave y el dato):
--   1 produccion  el candado de producción (§4.8): en producción no se vende sin la fila platform_config('alcohol.abogado_ok'), que solo pone una migración
--                 fechada que cite la decisión del fundador tras el abogado (ninguna la pone todavía; la app no puede escribirla).
--   2 apagado     el interruptor por ciudad alcohol.venta (flag_en_ciudad), APAGADO de fábrica (F1: también en el sandbox).
--   3 licencia    alcohol_licencia_vigente(negocio) ahora y, en un pedido programado, también a esa hora; y una regla del estado para su tipo.
--   4 negocio     Restaurantes, Mercados o Noche, y el negocio lo encendió (business_alcohol_rules.vende, su última versión).
--                 (1 a 4 son del negocio: alcohol_negocio_venta los da una vez por consulta para el catálogo.)
--   5 articulo    cada línea que es alcohol por EL predicado (age_min > 0, con clase o restricted = 'alcohol'; lib/alcohol-venta.ts › esAlcoholSql es
--                 el mismo): cantidad entera ≥ 1, del negocio, vivo, se vende por la app, clasificado (clase y ml), no por peso y de una clase con límite
--                 > 0 para esa licencia (licor 0; vino y cocteles listos solo con su permiso). Tabaco, vape y alcohol sin clasificar nunca.
--   6 limite      la suma por clase (unidades × ml) no pasa el máximo de la regla.
--   7 hora        ahora y, si es programado, la hora del pedido caen dentro de las horas de la regla (zona de la ciudad; domingo con su permiso).
--   8 pago        con solo_tarjeta, el pedido se paga con tarjeta en la app (ni efectivo ni «pago en la tienda»).
--   9 edad        la persona tiene una declaración de 21+ vigente (edad_21_vigente, 0440).
--  10 modo        para recoger: el negocio lo permite; a domicilio: el negocio lo permite, alcohol.entrega encendido en la ciudad y alguien que pueda llevarlo
--                 (alcohol_quien_lleva).
--  11 direccion   a domicilio: alcohol_direccion_prohibida (0439) con la dirección de la persona. Sin dirección, sin estado guardado o con un estado
--                 guardado distinto del de su ciudad: «ubicacion» (no se adivina); fuera de PA (NJ, NY…): «fuera_de_pa».
--  12 activo      con un_pedido_activo, ninguna otra operación con alcohol viva de esa persona en ese negocio.
-- Sin ningún parámetro ni interruptor que salte un motivo: lo que entra son datos del pedido (negocio, persona, líneas, modo, pago, dirección, hora) y la
-- operación que se está revisando (para no contarse a sí misma en «activo»).
--
-- (1) Interruptores por ciudad alcohol.venta y alcohol.entrega, apagados (se encienden por ciudad: scopable). 0444 (9al-7) los lista en Configuración.
-- (2) El candado: alcohol_candado_produccion() (legal_entorno: sin la fila «entorno = pruebas» de la semilla del sandbox, es producción) y la clave
--     alcohol.abogado_ok que solo el dueño de la tabla escribe (platform_config_alcohol_abogado), como reparto_etapa (0410).
-- (3) business_alcohol_rules: el negocio enciende la venta, para recoger y a domicilio con su equipo (versiones de solo inserción, con quién y motivo).
--     drive_ok y uber_ok solo los cambia el equipo de To'Latino (el negocio solo los repite). Plan §3.5: la tabla es de 9al-6 en el plan; nace aquí porque
--     la decisión la lee (motivos 4 y 10). 0443 la usa tal cual.
-- (4) Lo que se congela con el pedido: operations.alcohol_license_id, alcohol_rule_id (la licencia y la regla con que se vendió: no retroactivo),
--     alcohol_ml (suma por clase) y alcohol_attestation_id (la declaración de 21+ que lo permitió); operation_lines.alcohol_class y alcohol_ml copiados
--     del artículo al insertar (lo que se pidió es lo que va, aunque el artículo cambie).
-- (5) Las funciones: alcohol_negocio_regla, alcohol_articulo_ok, alcohol_quien_lleva (la de esta migración solo da «el repartidor del negocio» cuando la
--     regla NO exige RAMP; con RAMP exigida, que es la de fábrica, nadie: 0443 la reemplaza con la constancia RAMP), alcohol_puede_vender,
--     alcohol_puede_vender_op (la misma pregunta con lo guardado de una operación: solo sus líneas en estado 'ok'), alcohol_negocio_venta (motivos 1–4
--     de UN negocio, una fila; el catálogo la llama una vez por consulta) y alcohol_vendible (para pintar y filtrar: alcohol_negocio_venta +
--     alcohol_articulo_ok, las MISMAS funciones). alcohol_quien_lleva tiene una sola firma: (text, text[]).
-- (6) Los disparadores: operations_alcohol_edad (una operación nace con alcohol solo de un pedido o un pedido del mercado, con 21+ vigente, con la
--     licencia y la regla vigentes; después no se le pone; ata la declaración: operations.alcohol_attestation_id y, la primera vez, su operation_id),
--     operations_alcohol_atar (la declaración es de ESA persona), operations_alcohol_congelar (licencia, regla, ml y declaración no cambian después),
--     operation_lines_alcohol (copia clase y ml; una línea de 21+ sin clase nunca; una línea con alcohol solo en una operación con alcohol) y
--     operation_lines_alcohol_venta (DIFERIDO, al insertar y al cambiar qty, item_id o status de una línea de alcohol que queda en 'ok': al confirmar, la
--     operación entera vuelve a pasar por alcohol_puede_vender_op; una línea que SALE —out, removed, la vuelta sin ID de 9al-6— no vuelve a decidir; no
--     hay marca de «ya decidido» que la app pueda escribir). Como en 0440, el dueño de la base (migraciones, semilla, pruebas que preparan datos) no pasa
--     por ellos; la app (tolatino_app) siempre.
-- Pendiente (bloqueo de encendido, no de esta migración): congelar el destino del pedido (lat/lng y estado) al crearlo; hoy la dirección se lee viva.
--     El servicio del mercado cuando todo el alcohol vuelve sin ID es de 9al-6 (operation_lines.returned_at, 0443). B5 es de 0444 (9al-7).
-- compatible: columnas nuevas con null, una tabla y funciones nuevas, dos interruptores apagados. Los disparadores solo miran operaciones con alcohol o líneas
--     de artículos con alcohol o 21+; la app anterior nunca crea una operación con alcohol y sus filtros (age_min = 0) nunca insertan una línea de 21+.
-- Volver atrás: drop trigger operation_lines_alcohol_venta on operation_lines; drop trigger operation_lines_alcohol on operation_lines;
--     drop trigger operations_alcohol_edad on operations; drop trigger operations_alcohol_atar on operations;
--     drop trigger operations_alcohol_congelar on operations. Lo demás queda (nadie lo lee en la app anterior).
begin;
set local lock_timeout = '5s';
set local statement_timeout = '2min';

-- ════════════════════ (1) Interruptores por ciudad, apagados ════════════════════
insert into feature_flags (key, enabled, scopable, note) values
  ('alcohol.venta', false, true, '9al-5 (BQ, F1) · Venta de alcohol de negocios con licencia del PLCB verificada. Apagado de fábrica, también en el sandbox; por ciudad.'),
  ('alcohol.entrega', false, true, '9al-5 (BQ) · Alcohol a domicilio con el repartidor del negocio. Apagado de fábrica; por ciudad. Sin él, el alcohol es solo para recoger.')
on conflict (key) do nothing;

-- ════════════════════ (2) El candado de producción ════════════════════
create or replace function alcohol_candado_produccion() returns boolean language sql stable as $$
  select legal_entorno() <> 'pruebas' and not exists (select 1 from platform_config c where c.key = 'alcohol.abogado_ok')
$$;

-- Las dos llaves del candado (alcohol.abogado_ok y «entorno», que decide legal_entorno) las escribe solo quien es dueño de la tabla (una migración fechada,
-- la semilla del sandbox); la app (Configuración, Super Admin) nunca: ni crearlas, ni cambiarlas, ni borrarlas, ni renombrar otra clave a una de ellas.
create or replace function platform_config_alcohol_abogado() returns trigger language plpgsql as $$
begin
  if (coalesce(case when tg_op = 'DELETE' then old.key else new.key end, '') in ('alcohol.abogado_ok', 'entorno') or (tg_op = 'UPDATE' and old.key in ('alcohol.abogado_ok', 'entorno')))
     and not pg_has_role(current_user, (select c.relowner from pg_class c where c.oid = 'platform_config'::regclass), 'member') then
    raise exception 'platform_config: alcohol.abogado_ok y entorno solo los pone una migración / alcohol.abogado_ok and entorno can only be set by a migration'
      using errcode = 'insufficient_privilege', hint = 'alc_candado';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;
drop trigger if exists platform_config_alcohol_abogado on platform_config;
create trigger platform_config_alcohol_abogado before insert or update or delete on platform_config for each row execute function platform_config_alcohol_abogado();

-- ════════════════════ (3) El negocio enciende la venta ════════════════════
create table if not exists business_alcohol_rules (
  id              bigint generated always as identity primary key,
  business_id     text not null references businesses (id),
  city_id         text not null references cities (id),
  vende           boolean not null default false,
  pickup          boolean not null default false,
  entrega_equipo  boolean not null default false,
  drive_ok        boolean not null default false,
  uber_ok         boolean not null default false,
  actor           text not null check (actor in ('negocio', 'equipo')),
  created_by      uuid not null references users (id),
  reason          text not null check (char_length(btrim(reason)) between 3 and 200),
  created_at      timestamptz not null default now()
);
create index if not exists business_alcohol_rules_negocio on business_alcohol_rules (business_id, id desc);
create index if not exists business_alcohol_rules_ciudad on business_alcohol_rules (city_id, created_at desc);

-- La ciudad es la del negocio; el negocio lo cambia su dueña (sin tocar drive_ok ni uber_ok); el equipo, una persona activa de su ciudad con su acceso.
create or replace function business_alcohol_rules_antes() returns trigger language plpgsql as $$
declare prev business_alcohol_rules;
begin
  select b.city_id into new.city_id from businesses b where b.id = new.business_id;
  if new.city_id is null then raise exception 'alcohol: ese negocio no existe' using errcode = '23514', hint = 'alc_negocio'; end if;
  new.created_at := now();
  if acceso_es_dueno() then return new; end if;
  select * into prev from business_alcohol_rules r where r.business_id = new.business_id order by r.id desc limit 1;
  if new.actor = 'negocio' then
    if not (exists (select 1 from businesses b where b.id = new.business_id and b.owner_user_id = new.created_by)
            or exists (select 1 from business_members m where m.business_id = new.business_id and m.user_id = new.created_by and m.kind = 'owner' and m.status = 'active')) then
      raise exception 'alcohol: la venta de alcohol la enciende la dueña del negocio' using errcode = '42501', hint = 'alc_negocio_quien';
    end if;
    if new.drive_ok is distinct from coalesce(prev.drive_ok, false) or new.uber_ok is distinct from coalesce(prev.uber_ok, false) then
      raise exception 'alcohol: DoorDash y Uber con alcohol los enciende solo el equipo de To''Latino' using errcode = '42501', hint = 'alc_drive_equipo';
    end if;
  else
    if not exists (select 1 from staff_members s where s.user_id = new.created_by and s.status = 'active' and (cardinality(s.cities) = 0 or new.city_id = any(s.cities))) then
      raise exception 'alcohol: lo cambia una persona del equipo de la ciudad del negocio' using errcode = '42501', hint = 'alc_negocio_equipo';
    end if;
    perform acceso_exigir_equipo(new.created_by, 'business_alcohol_rules.equipo');
    if es_su_negocio(new.created_by, array[new.business_id]) then
      raise exception 'alcohol: este negocio es tuyo; lo cambia otra persona del equipo' using errcode = '42501', hint = 'alc_negocio_suyo';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists business_alcohol_rules_antes on business_alcohol_rules;
create trigger business_alcohol_rules_antes before insert on business_alcohol_rules for each row execute function business_alcohol_rules_antes();
drop trigger if exists business_alcohol_rules_inmutable on business_alcohol_rules;
create trigger business_alcohol_rules_inmutable before update or delete on business_alcohol_rules for each row execute function reparto_solo_insercion();
drop trigger if exists business_alcohol_rules_sin_truncate on business_alcohol_rules;
create trigger business_alcohol_rules_sin_truncate before truncate on business_alcohol_rules for each statement execute function reparto_solo_insercion();

-- ════════════════════ (4) Lo que se congela con el pedido ════════════════════
alter table operations add column if not exists alcohol_license_id bigint;
alter table operations add column if not exists alcohol_rule_id bigint;
alter table operations add column if not exists alcohol_ml jsonb;
alter table operations add column if not exists alcohol_attestation_id bigint;
alter table operation_lines add column if not exists alcohol_class text;
alter table operation_lines add column if not exists alcohol_ml integer;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'operations_alcohol_license_fk') then
    alter table operations add constraint operations_alcohol_license_fk foreign key (alcohol_license_id) references licenses (id) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'operations_alcohol_rule_fk') then
    alter table operations add constraint operations_alcohol_rule_fk foreign key (alcohol_rule_id) references alcohol_rules (id) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'operations_alcohol_attestation_fk') then
    alter table operations add constraint operations_alcohol_attestation_fk foreign key (alcohol_attestation_id) references age_attestations (id) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'operations_alcohol_congelado') then
    alter table operations add constraint operations_alcohol_congelado check (
      (alcohol or (alcohol_license_id is null and alcohol_rule_id is null and alcohol_ml is null and alcohol_attestation_id is null))
      and (alcohol_ml is null or jsonb_typeof(alcohol_ml) = 'object')) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'operation_lines_alcohol_forma') then
    alter table operation_lines add constraint operation_lines_alcohol_forma check (
      (alcohol_class is null or alcohol_class in ('cerveza', 'vino', 'rtd', 'licor')) and (alcohol_class is null) = (alcohol_ml is null)
      and (alcohol_ml is null or alcohol_ml between 30 and 60000)) not valid;
  end if;
end $$;
-- Aparte (el patrón de 0195, 0424 y 0439): las columnas son nuevas (todo null), ninguna fila falla.
alter table operations validate constraint operations_alcohol_license_fk;
alter table operations validate constraint operations_alcohol_rule_fk;
alter table operations validate constraint operations_alcohol_attestation_fk;
alter table operations validate constraint operations_alcohol_congelado;
alter table operation_lines validate constraint operation_lines_alcohol_forma;

-- ════════════════════ (5) La decisión ════════════════════
-- La última versión de lo que encendió el negocio (sin ninguna: todo apagado).
create or replace function alcohol_negocio_regla(p_business text) returns business_alcohol_rules language sql stable as $$
  select * from business_alcohol_rules r where r.business_id = p_business order by r.id desc limit 1
$$;

-- ¿Este artículo se puede vender por la app con esta licencia y esta regla? Del negocio, vivo, a la venta en la app, clasificado, no por peso, y de una clase
-- con límite mayor que 0 (licor 0; vino y cocteles listos solo con su permiso). Sin artículo: no.
create or replace function alcohol_articulo_ok(p_item bigint, p_business text, p_rule bigint, p_vino boolean, p_rtd boolean) returns boolean language sql stable as $$
  select coalesce((
    select i.business_id = p_business and i.removed_at is null and i.status = 'live' and i.sell and not i.in_store_only
       and i.restricted = 'alcohol' and i.age_min = 21 and i.alcohol_class is not null and i.alcohol_ml is not null
       and coalesce(i.shop_kind, 'unid') <> 'peso' and not i.ebt
       and alcohol_limite_ml(p_rule, i.alcohol_class, p_vino, p_rtd) > 0
      from items i where i.id = p_item), false)
$$;

-- ¿Quién puede llevar a domicilio estas clases de alcohol de este negocio? 'repartidor' (el repartidor del negocio) o null (nadie). El independiente,
-- Mandao y Envíos nunca (solo delivery_drivers DEL negocio). Esta versión: solo clases que la regla entrega, transportista vigente si la regla lo exige y,
-- mientras no exista la constancia RAMP (0443, 9al-6, la reemplaza con la misma firma), solo cuando la regla NO exige RAMP: con la regla de fábrica
-- (exige_ramp = true) nadie lleva alcohol y el pedido es solo para recoger.
create or replace function alcohol_quien_lleva(p_business text, p_clases text[]) returns text language sql stable as $$
  with l as (select al.* from alcohol_licenses al where al.license_id = alcohol_licencia_vigente(p_business, now())),
       r as (select x.* from l, lateral alcohol_regla(l.state, l.type_key) x where x.id is not null)
  select case when exists (select 1 from l, r
                            where p_clases <@ r.entrega_clases and not r.exige_ramp
                              and (not r.exige_transportista or (l.transportista and l.transportista_expires_on >= fecha_en_ciudad(l.city_id, now()))))
               and exists (select 1 from delivery_drivers d where d.business_id = p_business and d.kind = 'fixed' and d.status = 'active' and d.user_id is not null)
              then 'repartidor' end
$$;

-- LA DECISIÓN. p_lineas: [{"item": "<id>", "q": <unidades>}] (lo que el servidor va a guardar); p_modo: pickup | delivery; p_pago: tarjeta | efectivo |
-- local; p_direccion: la dirección de la persona (a domicilio); p_cuando: la hora programada (null = ahora); p_excluir: la operación que se revisa (no se
-- cuenta a sí misma en «activo»). Sin líneas de alcohol ni 21+: {ok, alcohol: false}. Si no: el PRIMER motivo, o {ok, alcohol: true, licencia, regla, ml}.
create or replace function alcohol_puede_vender(p_business text, p_user uuid, p_lineas jsonb, p_modo text, p_pago text, p_direccion uuid, p_cuando timestamptz, p_excluir bigint)
  returns jsonb language plpgsql stable as $$
declare
  b record; lic bigint; al alcohol_licenses; r alcohol_rules; nr business_alcohol_rules; d record; x record;
  lin jsonb; items jsonb; malos jsonb; ml jsonb := '{}'::jsonb; clases text[]; prohibida jsonb; ahora timestamptz := now();
  prog timestamptz := case when p_cuando > now() then p_cuando end;
begin
  -- Las líneas que deciden: las de un artículo de alcohol (EL predicado: de 21+, con clase o marcado alcohol; lib/alcohol-venta.ts › esAlcoholSql es el
  -- mismo), sumadas por artículo. Lo demás no se decide aquí.
  select coalesce(jsonb_agg(jsonb_build_object('item', a.item, 'q', a.q) order by a.item), '[]'::jsonb) into lin
    from (select (e->>'item')::bigint as item, sum(case when (e->>'q') ~ '^[0-9]{1,4}(\.[0-9]{1,3})?$' then (e->>'q')::numeric else 0 end) as q
            from jsonb_array_elements(case when jsonb_typeof(p_lineas) = 'array' then p_lineas else '[]'::jsonb end) e
           where (e->>'item') ~ '^[0-9]{1,18}$' group by 1) a
    join items i on i.id = a.item
   where (i.age_min > 0 or i.alcohol_class is not null or i.restricted = 'alcohol');
  select coalesce(jsonb_agg(a.item::text order by a.item), '[]'::jsonb) into items from jsonb_to_recordset(lin) as a(item bigint, q numeric);
  if jsonb_array_length(items) = 0 then return jsonb_build_object('ok', true, 'alcohol', false); end if;

  -- 1 · produccion
  if alcohol_candado_produccion() then
    return jsonb_build_object('ok', false, 'motivo', 'produccion', 'dato', null, 'items', items);
  end if;
  select bz.id, bz.city_id, bz.category_id, coalesce(ci.timezone, 'America/New_York') as tz into b
    from businesses bz join cities ci on ci.id = bz.city_id where bz.id = p_business and bz.status = 'active';
  -- 2 · apagado
  if b.id is null or not flag_en_ciudad('alcohol.venta', b.city_id) then
    return jsonb_build_object('ok', false, 'motivo', 'apagado', 'dato', null, 'items', items);
  end if;
  -- 3 · licencia (ahora y a la hora del pedido programado) y la regla de su tipo
  lic := alcohol_licencia_vigente(b.id, ahora);
  if lic is not null and prog is not null and alcohol_licencia_vigente(b.id, prog) is distinct from lic then lic := null; end if;
  if lic is not null then
    select * into al from alcohol_licenses a where a.license_id = lic;
    r := alcohol_regla(al.state, al.type_key);
  end if;
  if lic is null or r.id is null then
    return jsonb_build_object('ok', false, 'motivo', 'licencia', 'dato', case when lic is null then 'sin_licencia' else 'sin_regla' end, 'items', items);
  end if;
  -- 4 · negocio
  nr := alcohol_negocio_regla(b.id);
  if b.category_id not in ('NEG-FOOD', 'NEG-MERC', 'NEG-NOCHE') or not coalesce(nr.vende, false) then
    return jsonb_build_object('ok', false, 'motivo', 'negocio', 'dato', null, 'items', items);
  end if;
  -- 5 · articulo
  select coalesce(jsonb_agg(a.item::text order by a.item), '[]'::jsonb) into malos from jsonb_to_recordset(lin) as a(item bigint, q numeric)
   where a.q < 1 or a.q <> trunc(a.q) or not alcohol_articulo_ok(a.item, b.id, r.id, al.permiso_vino, al.permiso_rtd);
  if jsonb_array_length(malos) > 0 then
    return jsonb_build_object('ok', false, 'motivo', 'articulo', 'dato', jsonb_build_object('items', malos), 'items', items);
  end if;
  -- 6 · limite (por clase: unidades × ml de una unidad)
  for x in select i.alcohol_class as clase, sum(a.q * i.alcohol_ml)::integer as total from jsonb_to_recordset(lin) as a(item bigint, q numeric) join items i on i.id = a.item group by i.alcohol_class order by 1 loop
    if x.total > alcohol_limite_ml(r.id, x.clase, al.permiso_vino, al.permiso_rtd) then
      return jsonb_build_object('ok', false, 'motivo', 'limite', 'dato', jsonb_build_object('clase', x.clase, 'ml', x.total, 'max', alcohol_limite_ml(r.id, x.clase, al.permiso_vino, al.permiso_rtd)), 'items', items);
    end if;
    ml := ml || jsonb_build_object(x.clase, x.total);
  end loop;
  -- 7 · hora (ahora y, si es programado, a esa hora)
  if not alcohol_en_horas(r.id, al.permiso_domingo, ahora, b.tz) then
    return jsonb_build_object('ok', false, 'motivo', 'hora', 'dato', jsonb_build_object('cuando', 'ahora'), 'items', items);
  end if;
  if prog is not null and not alcohol_en_horas(r.id, al.permiso_domingo, prog, b.tz) then
    return jsonb_build_object('ok', false, 'motivo', 'hora', 'dato', jsonb_build_object('cuando', 'programado'), 'items', items);
  end if;
  -- 8 · pago
  if r.solo_tarjeta and p_pago is distinct from 'tarjeta' then
    return jsonb_build_object('ok', false, 'motivo', 'pago', 'dato', null, 'items', items);
  end if;
  -- 9 · edad
  if p_user is null or not edad_21_vigente(p_user) then
    return jsonb_build_object('ok', false, 'motivo', 'edad', 'dato', null, 'items', items);
  end if;
  -- 10 · modo
  select coalesce(array_agg(distinct i.alcohol_class), '{}') into clases from jsonb_to_recordset(lin) as a(item bigint, q numeric) join items i on i.id = a.item;
  if p_modo = 'pickup' then
    if not nr.pickup then return jsonb_build_object('ok', false, 'motivo', 'modo', 'dato', jsonb_build_object('modo', 'pickup'), 'items', items); end if;
  elsif p_modo = 'delivery' then
    if not nr.entrega_equipo or not flag_en_ciudad('alcohol.entrega', b.city_id) or alcohol_quien_lleva(b.id, clases) is null then
      return jsonb_build_object('ok', false, 'motivo', 'modo', 'dato', jsonb_build_object('modo', 'delivery'), 'items', items);
    end if;
  else
    return jsonb_build_object('ok', false, 'motivo', 'modo', 'dato', jsonb_build_object('modo', p_modo), 'items', items);
  end if;
  -- 11 · direccion (a domicilio: la dirección DE ESA PERSONA; su ciudad dice el estado)
  if p_modo = 'delivery' then
    select a.geo, a.zip, a.geo_quality, a.state, ci.state as estado_ciudad into d from user_addresses a left join cities ci on ci.id = a.city_id
     where a.id = p_direccion and a.user_id = p_user and a.removed_at is null;
    prohibida := case when not found or d.state is null then jsonb_build_object('motivo', 'ubicacion', 'zona', null, 'nombre', null)
                      else alcohol_direccion_prohibida(d.geo, d.zip, d.state, d.geo_quality) end;
    -- El estado guardado manda (fuera de PA: fuera_de_pa); si no coincide con el de su ciudad, la dirección no se sabe: ubicacion.
    if prohibida is null and d.state is distinct from d.estado_ciudad then prohibida := jsonb_build_object('motivo', 'ubicacion', 'zona', null, 'nombre', null); end if;
    if prohibida is not null then
      return jsonb_build_object('ok', false, 'motivo', 'direccion', 'dato', prohibida, 'items', items);
    end if;
  end if;
  -- 12 · activo
  if r.un_pedido_activo and exists (select 1 from operations o where o.user_id = p_user and o.business_id = b.id and o.alcohol and o.status in ('pending', 'confirmed')
                                       and o.id is distinct from p_excluir) then
    return jsonb_build_object('ok', false, 'motivo', 'activo', 'dato', null, 'items', items);
  end if;
  return jsonb_build_object('ok', true, 'alcohol', true, 'licencia', lic::text, 'regla', r.id::text, 'ml', ml, 'items', items);
end $$;

-- La misma pregunta con lo GUARDADO de una operación (al confirmar, al aceptar un sustituto): sus líneas vivas, su modo, su pago (en la app = tarjeta), la
-- dirección que guardó y su hora programada si todavía no llegó.
create or replace function alcohol_puede_vender_op(p_op bigint) returns jsonb language sql stable as $$
  select alcohol_puede_vender(o.business_id, o.user_id,
           (select coalesce(jsonb_agg(jsonb_build_object('item', l.item_id::text, 'q', l.qty)), '[]'::jsonb)
              from operation_lines l where l.operation_id = o.id and l.item_id is not null and l.status = 'ok'),
           o.mode, case when o.pay_mode = 'app' then 'tarjeta' else 'efectivo' end,
           case when (o.details #>> '{to,addressId}') ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then (o.details #>> '{to,addressId}')::uuid end,
           case when o.scheduled_at > now() then o.scheduled_at end, o.id)
    from operations o where o.id = p_op
$$;

-- Para pintar y filtrar el catálogo (el menú, el mercado, la ficha, los sustitutos): los motivos 1 a 4 de UN negocio con las mismas funciones que
-- alcohol_puede_vender, y que tenga encendida al menos una forma (recoger o a domicilio). Una fila (regla y permisos) si vende; ninguna si no. Se evalúa UNA
-- vez por consulta (left join lateral alcohol_negocio_venta($negocio)); por fila solo alcohol_articulo_ok con esos datos (sin N+1). El carrito, la hora,
-- la edad y la dirección los decide alcohol_puede_vender al pedir.
create or replace function alcohol_negocio_venta(p_business text) returns table (regla bigint, vino boolean, rtd boolean)
  language plpgsql stable as $$
declare bz record; lic bigint; al alcohol_licenses; r alcohol_rules; nr business_alcohol_rules;
begin
  select b.id, b.city_id, b.category_id into bz from businesses b where b.id = p_business and b.status = 'active';
  if bz.id is null then return; end if;
  if alcohol_candado_produccion() then return; end if;
  if not flag_en_ciudad('alcohol.venta', bz.city_id) then return; end if;
  lic := alcohol_licencia_vigente(bz.id, now());
  if lic is null then return; end if;
  select * into al from alcohol_licenses a where a.license_id = lic;
  r := alcohol_regla(al.state, al.type_key);
  if r.id is null then return; end if;
  nr := alcohol_negocio_regla(bz.id);
  if bz.category_id not in ('NEG-FOOD', 'NEG-MERC', 'NEG-NOCHE') or not coalesce(nr.vende, false) or not (nr.pickup or nr.entrega_equipo) then return; end if;
  regla := r.id; vino := al.permiso_vino; rtd := al.permiso_rtd;
  return next;
end $$;

-- Un artículo suelto (la ficha, aceptar un sustituto): lo mismo, con su negocio.
create or replace function alcohol_vendible(p_item bigint) returns boolean language sql stable as $$
  select coalesce((select alcohol_articulo_ok(i.id, i.business_id, v.regla, v.vino, v.rtd) from items i cross join lateral alcohol_negocio_venta(i.business_id) v
                    where i.id = p_item), false)
$$;

-- ════════════════════ (6) La base lo vuelve a exigir ════════════════════
-- Una operación nace con alcohol solo si es un pedido (comida o mercado) de alguien con 21+ vigente, con la licencia y la regla vigentes de su negocio; la
-- declaración que lo permitió queda en la operación. Después no se le pone alcohol (lo de quitarlo: 0440 y 0441). Corre como su dueño: lee las
-- declaraciones (RLS forzada) sin que la app las vea.
create or replace function operations_alcohol_edad() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare att bigint; al alcohol_licenses; r alcohol_rules;
begin
  if acceso_es_dueno() then return new; end if;
  if tg_op = 'UPDATE' then
    if old.alcohol then return new; end if;
    raise exception 'alcohol: un pedido nace con o sin alcohol; no se le pone después / an order is created with or without alcohol' using errcode = '23514', hint = 'alc_congelado';
  end if;
  if new.kind not in ('order', 'market_order') then
    raise exception 'alcohol: solo un pedido lleva alcohol / only an order carries alcohol' using errcode = '23514', hint = 'alc_tipo';
  end if;
  if new.user_id is null or not edad_21_vigente(new.user_id) then
    raise exception 'alcohol: sin declaración de 21 o más vigente / no current 21+ statement' using errcode = '23514', hint = 'alc_edad';
  end if;
  select a.id into att from age_attestations a
   where a.user_id = new.user_id and a.result = 'ok' and a.declared_at > now() - make_interval(days => cfg_int('alcohol_edad_recordar_dias'))
     and not exists (select 1 from age_attestations m where m.user_id = new.user_id and m.result = 'menor' and m.id > a.id)
   order by a.id desc limit 1;
  new.alcohol_attestation_id := att;
  if new.alcohol_license_id is null or new.alcohol_license_id is distinct from alcohol_licencia_vigente(new.business_id, now()) then
    raise exception 'alcohol: la licencia del pedido no es la vigente del negocio / not the business''s current license' using errcode = '23514', hint = 'alc_licencia';
  end if;
  select * into al from alcohol_licenses a where a.license_id = new.alcohol_license_id;
  r := alcohol_regla(al.state, al.type_key);
  if r.id is null or new.alcohol_rule_id is distinct from r.id then
    raise exception 'alcohol: la regla del pedido no es la vigente / not the current rule' using errcode = '23514', hint = 'alc_regla';
  end if;
  return new;
end $$;
drop trigger if exists operations_alcohol_edad on operations;
create trigger operations_alcohol_edad before insert or update of alcohol on operations for each row when (new.alcohol) execute function operations_alcohol_edad();

-- La declaración queda atada al pedido: la primera vez que se usa, su operation_id (0440 deja ponerlo una vez, de vacío a un pedido de la misma persona).
create or replace function operations_alcohol_atar() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  update age_attestations a set operation_id = new.id where a.id = new.alcohol_attestation_id and a.operation_id is null and a.user_id = new.user_id;
  return null;
end $$;
drop trigger if exists operations_alcohol_atar on operations;
create trigger operations_alcohol_atar after insert on operations for each row when (new.alcohol_attestation_id is not null) execute function operations_alcohol_atar();

-- Lo que se congeló con el pedido (la licencia y la regla con que se vendió, los ml y la declaración de 21+) no cambia una vez puesto: ni la app ni nadie.
create or replace function operations_alcohol_congelar() returns trigger language plpgsql as $$
begin
  if (old.alcohol_license_id is not null and new.alcohol_license_id is distinct from old.alcohol_license_id)
     or (old.alcohol_rule_id is not null and new.alcohol_rule_id is distinct from old.alcohol_rule_id)
     or (old.alcohol_ml is not null and new.alcohol_ml is distinct from old.alcohol_ml)
     or (old.alcohol_attestation_id is not null and new.alcohol_attestation_id is distinct from old.alcohol_attestation_id) then
    raise exception 'alcohol: la licencia, la regla, los ml y la declaración del pedido no cambian / an order''s alcohol license, rule, ml and statement do not change'
      using errcode = '23514', hint = 'alc_congelado';
  end if;
  return new;
end $$;
drop trigger if exists operations_alcohol_congelar on operations;
create trigger operations_alcohol_congelar before update of alcohol_license_id, alcohol_rule_id, alcohol_ml, alcohol_attestation_id on operations
  for each row execute function operations_alcohol_congelar();

-- Cada línea copia la clase y el contenido del artículo. Un artículo de alcohol (de 21+, con clase o marcado alcohol: el mismo predicado que
-- alcohol_puede_vender) entra solo si está clasificado y solo en una operación con alcohol (ahí la revisa entera operation_lines_alcohol_venta).
create or replace function operation_lines_alcohol() returns trigger language plpgsql as $$
declare i record;
begin
  if new.item_id is null then new.alcohol_class := null; new.alcohol_ml := null; return new; end if;
  select it.alcohol_class, it.alcohol_ml, it.age_min, it.restricted into i from items it where it.id = new.item_id;
  new.alcohol_class := i.alcohol_class; new.alcohol_ml := i.alcohol_ml;
  if acceso_es_dueno() then return new; end if;
  if (coalesce(i.age_min, 0) > 0 or i.alcohol_class is not null or i.restricted = 'alcohol') and i.alcohol_class is null then
    raise exception 'alcohol: un artículo de 21+ sin clasificar no se vende por la app / an unclassified 21+ item is not sold in the app' using errcode = '23514', hint = 'alc_linea';
  end if;
  if (coalesce(i.age_min, 0) > 0 or i.alcohol_class is not null or i.restricted = 'alcohol')
     and not coalesce((select o.alcohol from operations o where o.id = new.operation_id), false) then
    raise exception 'alcohol: un artículo de 21+ solo va en un pedido con alcohol / a 21+ item only goes in an order with alcohol' using errcode = '23514', hint = 'alc_linea';
  end if;
  return new;
end $$;
drop trigger if exists operation_lines_alcohol on operation_lines;
create trigger operation_lines_alcohol before insert or update of item_id on operation_lines for each row execute function operation_lines_alcohol();

-- Al confirmar, la operación entera vuelve a pasar por LA decisión: al insertar una línea de alcohol y al cambiarle la cantidad, el artículo o el estado
-- (un sustituto, una línea que vuelve). Sin atajos ni marcas que la app pueda escribir: cada línea pregunta. Un «no» deshace todo. Una línea que SALE
-- (out: no había; removed: devuelta, también la vuelta sin ID de 9al-6) no vuelve a decidir: quitar alcohol nunca hace ilegal un pedido, y con la venta ya
-- apagada el pedido igual tiene que poder cerrarse.
create or replace function operation_lines_alcohol_venta() returns trigger language plpgsql as $$
declare d jsonb;
begin
  if acceso_es_dueno() then return null; end if;
  d := alcohol_puede_vender_op(new.operation_id);
  if not coalesce((d->>'ok')::boolean, false) then
    raise exception 'alcohol: el pedido % no se puede vender (%)', new.operation_id, coalesce(d->>'motivo', '?') using errcode = '23514', hint = 'alc_venta';
  end if;
  return null;
end $$;
drop trigger if exists operation_lines_alcohol_venta on operation_lines;
create constraint trigger operation_lines_alcohol_venta after insert or update of qty, item_id, status on operation_lines deferrable initially deferred
  for each row when (new.alcohol_class is not null and new.status = 'ok') execute function operation_lines_alcohol_venta();

-- Los disparadores no los llama nadie suelto.
revoke execute on function operations_alcohol_edad(), operations_alcohol_atar() from public;

select tolatino_privilegios();

commit;
