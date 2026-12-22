-- 0536 · 22 dic · CA-7a, porción P (regla P7, decisión CZ): «Gratis» vale en los servicios de todos los motores de reserva, no solo en Hogar.
-- La 0531 dejó items.is_free para la visita y el presupuesto en casa. Aquí el disparador decide con la categoría del negocio y la forma de cobrar: gratis_admite dice
-- lo mismo que GRATIS_K de apps/web/lib/oficios-texto.ts (guardián servicioSinPrecioOculto). Nunca en productos, platos ni extras.
-- Un precio de cualquier clase (del servicio, de una opción, de un extra, de niño, del gobierno, por tamaño o de una persona del equipo) apaga la marca en la misma
-- escritura. Lo que sigue gratis no lleva «desde» ni depósito: se guardan en cero.
--
-- compatible: reemplaza el disparador de la 0531 y su función con la misma firma, y agrega dos funciones y un disparador que solo corren en lo marcado. La app anterior
--   solo marca visita y presupuesto de Hogar, que siguen valiendo igual; no lee ni escribe nada nuevo.
-- Vuelta atrás: items_gratis_sin_precio y su disparador con el cuerpo de la 0531; drop trigger staff_gratis_sin_precio on staff_services y drop de las dos funciones
--   nuevas. Lo marcado en otras categorías se apaga con: update items set is_free = false where is_free y su forma no es visita ni pres. Nada se borra.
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

-- Funciones nuevas: los privilegios mínimos de la app al día (guardián rolesMinimoPrivilegio).
select tolatino_privilegios();

commit;
