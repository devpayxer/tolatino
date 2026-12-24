-- 23 dic (Seguridad · S-58) · Una sola respuesta a «¿esta licencia vale?»: licencia_vale(licencia [, momento]).
--   Vale si el equipo la verificó (status 'valid') y su fecha no ha pasado en la ciudad del negocio, ese día incluido. La fecha que manda es expires_on (hasta cuándo vale);
--   next_review es cuándo la vuelve a mirar el equipo y nunca decide si vale. Sin fecha declarada, vale mientras siga verificada (la misma cuenta de permiso_vigente, 0532).
--   La de licor manda por su ficha (alcohol_licenses): verificada y con su propia fecha; una de antes de esa ficha, por la regla general. Vender alcohol lo decide
--   alcohol_licencia_vigente (0438), que pide la ficha siempre: aquí solo se dice si la licencia se puede enseñar como vigente.
--   momento: el de ahora, o el de la cita o el servicio que se va a hacer. Sirve igual para la licencia del negocio y la de una persona del equipo (member_id).
--   licencias_refrescar pone las marcas «con licencia» de la tarjeta y del filtro con esta función, y el barrido las rehace al pasar la fecha (lib/licencias.ts).
begin;
set local lock_timeout = '5s';
set local statement_timeout = '60s';
create or replace function licencia_vale(p_licencia bigint, p_at timestamptz default now()) returns boolean language sql stable as $$
  select exists (
    select 1 from licenses l left join alcohol_licenses al on al.license_id = l.id
     where l.id = p_licencia and l.status = 'valid'
       and (l.expires_on is null or l.expires_on >= fecha_en_ciudad(l.city_id, p_at))
       and (al.license_id is null or (al.verified_at is not null and al.expires_on >= fecha_en_ciudad(al.city_id, p_at))))
$$;
-- compatible: la misma firma y lo mismo que escribe (0438); una licencia con la fecha pasada deja de contar como verificada.
create or replace function licencias_refrescar(bid text) returns void language sql as $$
  update business_stats_cache s set lic_valid = coalesce((select array_agg(l.kind order by l.sort) from licenses l where l.business_id = bid and l.status = 'valid' and licencia_vale(l.id)), '{}'), updated_at = now()
   where s.business_id = bid;
  update businesses b set filter_values = case
      when exists (select 1 from licenses l where l.business_id = bid and l.status = 'valid' and licencia_vale(l.id) and (b.category_id = 'NEG-PRO' or l.kind = 'pa_dhs_childcare'))
        then (case when 'lic' = any(b.filter_values) then b.filter_values else b.filter_values || 'lic'::text end)
      else array_remove(b.filter_values, 'lic') end
   where b.id = bid and b.category_id in ('NEG-PRO', 'NEG-NINOS');
  select alcohol_ok_refrescar(bid);
$$;
select licencias_refrescar(x.business_id) from (select distinct business_id from licenses l where l.status = 'valid' and not licencia_vale(l.id)) x;
commit;
