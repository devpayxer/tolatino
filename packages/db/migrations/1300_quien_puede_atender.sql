-- 1300 · 24 dic · Seguridad · S-58. En Doctores y Profesionales, quién puede atender una cita, por persona y por el DÍA de la cita (no el de hoy).
--   · trabaja_con_licenciados(negocio): si alguien de su equipo tiene o tuvo una licencia verificada y no la retiró, valga hoy o no. Una que nunca se verificó (esperando su primera
--     revisión, o rechazada) no cuenta: el negocio sigue como antes de subirla.
--   · clases_del_articulo(artículo, momento): los permisos que pide ese servicio, los mismos que articulo_permitido (con su plazo de lo publicado antes, mirado al día de la cita).
--   · puede_atender(negocio, artículo, persona, momento): su licencia vale ese día (licencia_vale) y cumple cada permiso del servicio (permiso_de_persona).
--   · dias_que_atiende(negocio, artículo, días): cuántos días seguidos desde hoy puede cada persona (-1 = no puede y nunca tuvo una licencia verificada). Una licencia deja de valer y no
--     vuelve sola, así que se busca el último día en vez de mirarlos todos: lo normal es una sola pregunta por persona.
-- compatible: solo funciones nuevas; la app anterior no las llama. Vuelta atrás: drop function de las cuatro.
begin;
set local lock_timeout = '5s';

create or replace function trabaja_con_licenciados(p_business text) returns boolean language sql stable as $$
  select exists (select 1 from licenses l where l.business_id = p_business and l.member_id is not null and l.status <> 'withdrawn' and (l.status = 'valid' or l.verified_at is not null))
$$;
comment on function trabaja_con_licenciados(text) is 'Si alguien de su equipo tiene o tuvo una licencia verificada, sin retirar. No dice si vale: eso lo dice licencia_vale.';

create or replace function clases_del_articulo(p_item bigint, p_at timestamptz) returns text[] language sql stable as $$
  select coalesce(array_agg(distinct x.clase), '{}') from (
    select t.license_need as clase from items i join service_templates t on t.id = i.template_id where i.id = p_item and t.control = 'permiso'
    union all
    select p.license_need from items i join businesses b on b.id = i.business_id join subcategorias_controladas p
        on case when i.subcategory_id is not null then p.subcategory_id = i.subcategory_id
                else p.subcategory_id = any (b.subcategory_ids)
                     and (b.category_id = 'NEG-PRO' or not exists (select 1 from unnest(b.subcategory_ids) u(id) where not exists (select 1 from subcategorias_controladas q where q.subcategory_id = u.id))) end
     where i.id = p_item and p.control = 'permiso'
       and not (coalesce(i.created_at < p.control_at, false) and (p.control_grace_until is null or p_at < p.control_grace_until))) x
   where x.clase is not null
$$;
comment on function clases_del_articulo(bigint, timestamptz) is 'Los permisos que pide un servicio para hacerse ese día, los mismos que mira articulo_permitido.';

create or replace function puede_atender(p_business text, p_item bigint, p_member uuid, p_at timestamptz) returns boolean language sql stable as $$
  select (not trabaja_con_licenciados(p_business)
          or exists (select 1 from licenses l join business_members m on m.id = l.member_id and m.business_id = p_business and m.status = 'active'
                      where l.business_id = p_business and l.member_id = p_member and l.status = 'valid' and licencia_vale(l.id, p_at)))
     and not exists (select 1 from unnest(clases_del_articulo(p_item, p_at)) k(clase) where permiso_de_persona(p_business, k.clase, p_member, p_at) is not true)
$$;
comment on function puede_atender(text, bigint, uuid, timestamptz) is 'Doctores y Profesionales: si esa persona puede atender ese servicio en ese momento. Sin servicio (nulo), solo su licencia.';

create or replace function dias_que_atiende(p_business text, p_item bigint, p_dias int) returns table (member_id uuid, dias int) language plpgsql stable as $$
declare n int := least(greatest(p_dias, 1), 60); hoy date; tz text; a int; z int; d int;
begin
  select (now() at time zone c.timezone)::date, c.timezone into hoy, tz from businesses b join cities c on c.id = b.city_id where b.id = p_business;
  if hoy is null or not (trabaja_con_licenciados(p_business) or cardinality(clases_del_articulo(p_item, (hoy + n - 1 + time '12:00') at time zone tz)) > 0) then return; end if;
  for member_id in select m.id from business_members m where m.business_id = p_business and m.status = 'active' loop
    -- a = días que ya se sabe que puede; z = el primero en que ya no
    if puede_atender(p_business, p_item, member_id, (hoy + n - 1 + time '12:00') at time zone tz) then a := n; z := n; else a := 0; z := n - 1; end if;
    while a < z loop
      d := (a + z) / 2;
      if puede_atender(p_business, p_item, member_id, (hoy + d + time '12:00') at time zone tz) then a := d + 1; else z := d; end if;
    end loop;
    dias := case when a = 0 and not exists (select 1 from licenses l where l.business_id = p_business and l.member_id = dias_que_atiende.member_id and l.status <> 'withdrawn' and (l.status = 'valid' or l.verified_at is not null)) then -1 else a end;
    return next;
  end loop;
end $$;
comment on function dias_que_atiende(text, bigint, int) is 'Cuántos días seguidos desde hoy puede atender cada persona (-1: nunca tuvo licencia verificada). Sin filas: ese negocio no trabaja con licenciados y el servicio no pide permiso.';

commit;
