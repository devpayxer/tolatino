-- 1239 · 24 dic · Seguridad · S-58. Una sola verdad entre licencia_vale (Confianza) y permiso_de_persona (Pendientes, 0807), acordado con ese carril:
--   · licencia_vale pide también lo que ya pedía un permiso: la de una autoridad local, con su fecha; la de licor, con su ficha verificada. Así el sello no sale donde no se puede vender.
-- compatible: las mismas firmas y respuestas; como mucho deja de contar una licencia que ya no servía para vender.
-- Vuelta atrás: licencia_vale con el cuerpo de la 1235.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '2min';

create or replace function licencia_vale(p_licencia bigint, p_at timestamptz default now()) returns boolean language sql stable as $$
  select exists (
    select 1 from licenses l left join license_kinds k on k.key = l.kind left join alcohol_licenses al on al.license_id = l.id
     where l.id = p_licencia and l.status = 'valid'
       and (l.expires_on is null or l.expires_on >= fecha_en_ciudad(l.city_id, p_at))
       and (l.expires_on is not null or al.license_id is not null or k.no_vence or l.sin_fecha_hasta >= fecha_en_ciudad(l.city_id, p_at))
       and (al.license_id is null or (al.verified_at is not null and al.expires_on >= fecha_en_ciudad(al.city_id, p_at)))
       and (k.alcohol is not true or al.license_id is not null)
       and (k.local_issuer is not true or k.alcohol or l.expires_on is not null))
$$;

select licencias_refrescar(x.business_id) from (select distinct l.business_id from licenses l join license_kinds k on k.key = l.kind and (k.alcohol or k.local_issuer) where l.status = 'valid' and not licencia_vale(l.id)) x;
commit;
