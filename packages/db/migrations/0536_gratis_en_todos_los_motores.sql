-- 0536 · 22 dic · CA-7a, porción P (regla P7, decisión CZ): «Gratis» vale en los servicios de todos los motores de reserva, no solo en Hogar.
-- La 0531 dejó items.is_free para la visita y el presupuesto en casa. Aquí el disparador decide con la categoría del negocio y la forma de cobrar: gratis_admite dice
-- lo mismo que GRATIS_K de apps/web/lib/oficios-texto.ts (guardián servicioSinPrecioOculto). Nunca en productos, platos ni extras.
-- Un precio de cualquier clase (del servicio, de una opción, de un extra, de niño, del gobierno, por tamaño o de una persona del equipo) apaga la marca en la misma
-- escritura. Lo que sigue gratis no lleva «desde» ni depósito: se guardan en cero.
--
-- Y el tope del depósito de Hogar deja de estar escrito en el código: deposit_rules, por estado (decisión DG; abajo).
--
-- compatible: reemplaza el disparador de la 0531 y su función con la misma firma, y agrega dos funciones y un disparador que solo corren en lo marcado. La app anterior
--   solo marca visita y presupuesto de Hogar, que siguen valiendo igual; no lee ni escribe nada nuevo.
-- Vuelta atrás: items_gratis_sin_precio y su disparador con el cuerpo de la 0531; drop trigger staff_gratis_sin_precio on staff_services y drop de las dos funciones
--   nuevas. Lo marcado en otras categorías se apaga con: update items set is_free = false where is_free y su forma no es visita ni pres. Nada se borra.
--   deposit_rules, estado_de_zip y estado_de_zip3 pueden quedarse: la app anterior no las lee.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

create or replace function gratis_admite(cat text, k text) returns boolean language sql immutable as $$
  select case cat
    when 'NEG-AUTO' then k in ('fijo', 'diag', 'insp')
    when 'NEG-HOGAR' then k in ('visita', 'pres')
    when 'NEG-SALUD' then k in ('cons', 'tele', 'walk', 'proc')
    when 'NEG-PRO' then k in ('cons', 'fijo', 'walk')
    when 'NEG-FIESTA' then k in ('visita', 'fijo')
    when 'NEG-TRANS' then k in ('asiento', 'priv', 'caja')
    when 'NEG-NOCHE' then k in ('lista', 'mesa')
    when 'NEG-EDU' then k in ('curso', 'mes', 'clase', 'hora')
    when 'NEG-NINOS' then k in ('curso', 'semana', 'mes', 'clase')
    when 'NEG-DEPORTE' then k in ('curso', 'mes', 'clase', 'hora')
    when 'NEG-FE' then k in ('clase', 'curso')
    when 'NEG-BELL' then k in ('', 'fijo', 'cons')
    else k = '' end
$$;

create or replace function items_gratis_sin_precio() returns trigger language plpgsql as $$
begin
  if new.price_cents > 0 or new.module <> 'svc' or new.is_extra
    or not coalesce(gratis_admite((select b.category_id from businesses b where b.id = new.business_id), coalesce(new.svc_kind, '')), false)
    or coalesce(jsonb_path_exists(new.svc_opts, '$[*].o[*].p ? (@ != 0)'), false)
    or coalesce(jsonb_path_exists(new.svc_attrs, '$.x[*].p ? (@ > 0)'), false)
    or coalesce(jsonb_path_exists(new.svc_attrs, '$.sz[*] ? (@ > 0)'), false)
    or coalesce(jsonb_path_exists(new.svc_attrs, '$.child ? (@ > 0)') or jsonb_path_exists(new.svc_attrs, '$.gov ? (@ > 0)')
      or jsonb_path_exists(new.svc_attrs, '$.alt ? (@ > 0)') or jsonb_path_exists(new.svc_attrs, '$.dep ? (@ > 0)'), false) then
    new.is_free := false;
  else
    new.price_from := false;
    new.deposit_cents := 0;
  end if;
  return new;
end $$;
drop trigger if exists items_gratis_sin_precio on items;
create trigger items_gratis_sin_precio before insert or update of is_free, price_cents, price_from, deposit_cents, module, is_extra, svc_kind, svc_opts, svc_attrs on items for each row
  when (new.is_free) execute function items_gratis_sin_precio();

-- El precio de una persona del equipo también lo apaga.
create or replace function staff_gratis_sin_precio() returns trigger language plpgsql as $$
begin
  update items set is_free = false where id = new.item_id and is_free;
  return null;
end $$;
drop trigger if exists staff_gratis_sin_precio on staff_services;
create trigger staff_gratis_sin_precio after insert or update of price_cents on staff_services for each row
  when (new.price_cents > 0) execute function staff_gratis_sin_precio();

-- Lo ya marcado en Hogar pasa por la misma regla (el presupuesto se guardaba con «desde»).
update items set is_free = true where is_free;

-- Decisión DG · El tope del depósito por estado, como dato: hasta ahora la regla de un estado estaba escrita en el código y se aplicaba en todo el país.
--   En un trabajo de más de over_cents no se retiene más de max_num/max_den del total (numerador y denominador, para que un tercio sea exacto al centavo).
--   Una categoría sin ninguna fila no tiene tope. Si tiene alguna, un estado sin fila propia o con la suya apagada no retiene NADA: nunca «sin tope» ni la regla de otro estado.
--   Solo NEG-HOGAR: su motor (lib/visitas.ts) es el único que la lee; otra categoría entra en el check cuando el suyo la lea. Sin negocio ni persona: es ley, no datos de nadie.
create table if not exists deposit_rules (
  scope        text not null check (scope ~ '^[A-Z]{2}$'),
  category_id  text not null references categories (id) check (category_id in ('NEG-HOGAR')),
  over_cents   integer not null check (over_cents >= 0),
  max_num      smallint not null check (max_num >= 0),
  max_den      smallint not null check (max_den > 0),
  status       text not null default 'on' check (status in ('on', 'off')),
  updated_at   timestamptz not null default now(),
  updated_by   uuid references users (id),
  primary key (scope, category_id),
  constraint deposit_rules_parte check (max_num <= max_den)
);
create index if not exists deposit_rules_categoria_idx on deposit_rules (category_id);
insert into deposit_rules (scope, category_id, over_cents, max_num, max_den) values ('PA', 'NEG-HOGAR', 100000, 1, 3) on conflict do nothing;
-- La app la lee; cambia por migración.
revoke insert, update, delete on deposit_rules from tolatino_app;

-- El estado por los 3 primeros números del código postal: los prefijos que reparte el USPS a los 50 estados y a DC (fijos; por eso no son una tabla). Los territorios, los
-- militares y los prefijos sin usar quedan nulos. Tres códigos no siguen su prefijo: Fishers Island (NY, dentro
-- del 063 de CT), Alta (WY, dentro del 834 de ID) y Samoa Americana (territorio, dentro del 967 de HI).
create or replace function estado_de_zip3(p_zip text) returns text language sql immutable parallel safe as $$
  select case when p_zip is null or p_zip !~ '^[0-9]{5}$' or p_zip = '96799' then null when p_zip = '06390' then 'NY' when p_zip = '83414' then 'WY' else (select v.st from (values
    ('AL', 350, 352), ('AL', 354, 369), ('AK', 995, 999), ('AZ', 850, 853), ('AZ', 855, 857), ('AZ', 859, 860), ('AZ', 863, 865), ('AR', 716, 729),
    ('CA', 900, 908), ('CA', 910, 928), ('CA', 930, 961), ('CO', 800, 816), ('CT', 60, 69), ('DE', 197, 199), ('DC', 200, 200), ('DC', 202, 205),
    ('DC', 569, 569), ('FL', 320, 339), ('FL', 341, 342), ('FL', 344, 344), ('FL', 346, 347), ('FL', 349, 349), ('GA', 300, 319), ('GA', 398, 399),
    ('HI', 967, 968), ('ID', 832, 838), ('IL', 600, 620), ('IL', 622, 629), ('IN', 460, 479), ('IA', 500, 516), ('IA', 520, 528), ('KS', 660, 662),
    ('KS', 664, 679), ('KY', 400, 418), ('KY', 420, 427), ('LA', 700, 701), ('LA', 703, 708), ('LA', 710, 714), ('ME', 39, 49), ('MD', 206, 212),
    ('MD', 214, 219), ('MA', 10, 27), ('MA', 55, 55), ('MI', 480, 499), ('MN', 550, 551), ('MN', 553, 567), ('MS', 386, 397), ('MO', 630, 631),
    ('MO', 633, 641), ('MO', 644, 658), ('MT', 590, 599), ('NE', 680, 681), ('NE', 683, 693), ('NV', 889, 891), ('NV', 893, 895), ('NV', 897, 898),
    ('NH', 30, 38), ('NJ', 70, 89), ('NM', 870, 871), ('NM', 873, 875), ('NM', 877, 884), ('NY', 5, 5), ('NY', 100, 149), ('NC', 270, 289),
    ('ND', 580, 588), ('OH', 430, 459), ('OK', 730, 731), ('OK', 734, 741), ('OK', 743, 749), ('OR', 970, 979), ('PA', 150, 196), ('RI', 28, 29),
    ('SC', 290, 299), ('SD', 570, 577), ('TN', 370, 385), ('TX', 733, 733), ('TX', 750, 770), ('TX', 772, 799), ('TX', 885, 885), ('UT', 840, 847),
    ('VT', 50, 54), ('VT', 56, 59), ('VA', 201, 201), ('VA', 220, 246), ('WA', 980, 986), ('WA', 988, 994), ('WV', 247, 268), ('WI', 530, 532),
    ('WI', 534, 535), ('WI', 537, 549), ('WY', 820, 831)
  ) v(st, a, b) where left(p_zip, 3)::int between v.a and v.b) end
$$;
-- El estado de un código postal: el mapa de códigos (geo_zips); si no está cargado, el de la ciudad que lo cubre; y si ninguna, el de su prefijo. Nulo = no es de ningún estado.
-- Agrega el prefijo a la de la 0532 (licencias por estado); esta corre después y es la que queda.
create or replace function estado_de_zip(p_zip text) returns text language sql stable as $$
  select coalesce((select g.state from geo_zips g where g.zip = p_zip limit 1), (select c.state from cities c where p_zip = any (c.zips) order by c.id limit 1), estado_de_zip3(p_zip))
$$;

-- Tabla y funciones nuevas: los privilegios mínimos de la app al día (guardián rolesMinimoPrivilegio).
select tolatino_privilegios();

commit;
