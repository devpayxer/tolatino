-- 0757 · 23 dic · Hogar H-2, pieza 2: una empresa de mudanza recibe solicitudes (presupuesto a hasta 3 y pre-estimado) solo si declaró su licencia. Su reserva directa sigue igual.
--   · Qué licencia vale sale de license_rules, como los demás permisos: la clase «licencia_mudanza», por estado y, donde no hay fila propia, la federal.
--   · Declarada = con su número, sin vencer y no rechazada (en revisión o verificada). El equipo la comprueba por la cola de Licencias de siempre.
--   · solicitud_admitida(negocio, subcategoría): la única pregunta; la usan la lista, el envío y «Mandar otra vez». Una subcategoría sin exigencia da sí.
-- compatible: filas y una función nuevas que la app anterior no lee. Vuelta atrás: pueden quedarse. Repetible.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

insert into license_rules (license_class, scope, kind) values
  ('licencia_mudanza', 'US', 'usdot'), ('licencia_mudanza', 'US', 'fmcsa_mc'),
  ('licencia_mudanza', 'PA', 'pa_puc'), ('licencia_mudanza', 'PA', 'usdot'), ('licencia_mudanza', 'PA', 'fmcsa_mc')
on conflict do nothing;

create or replace function solicitud_admitida(p_negocio text, p_sub text) returns boolean language sql stable set search_path = public, pg_temp as $$
  select case when p_sub is distinct from 'NEG-HOGAR-47' then true else exists (
    select 1 from businesses b join cities ci on ci.id = b.city_id join licenses l on l.business_id = b.id
      join license_rules r on r.kind = l.kind and r.license_class = 'licencia_mudanza' and r.status = 'on'
       and r.scope = case when exists (select 1 from license_rules x where x.license_class = 'licencia_mudanza' and x.scope = ci.state) then ci.state else 'US' end
     where b.id = p_negocio and l.member_id is null and l.status in ('review', 'valid') and btrim(coalesce(l.number, '')) <> ''
       and coalesce(l.expires_on >= fecha_en_ciudad(l.city_id, now()), true)) end
$$;

select tolatino_privilegios();
commit;
