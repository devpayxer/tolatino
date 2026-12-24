-- Semilla de pruebas · Profesionales, PR-2a · SOLO SANDBOX (regla 13). 18 oficinas de ejemplo tienen una persona que recibe citas, para que se vea la reserva (con las 4
-- que ya la tenían, 22 de 29); donde el oficio la pide, con su licencia de muestra vigente. Las otras 7 se quedan con «Llamar» a propósito. Personas inventadas, sin cuenta
-- ni teléfono. Idempotente (solo donde no hay nadie); nada se borra. Si la base no dice que es de pruebas, no hace nada.
begin;
do $$
declare r record; m uuid;
begin
  if not exists (select 1 from platform_config where key = 'entorno' and value = '"pruebas"'::jsonb) then return; end if;
  for r in select v.*, b.city_id from (values
      ('centro-legal-comunitario', 'Rosa Marte', '{"es":"Representante acreditada","en":"Accredited representative"}', 'acreditado', '{"es":"Representante acreditada por el DOJ","en":"DOJ-accredited representative"}'),
      ('rosario-tax-itin', 'Juana Rosario', '{"es":"Preparadora de impuestos","en":"Tax preparer"}', 'ptin', '{"es":"Preparadora con PTIN","en":"PTIN tax preparer"}'),
      ('mercedes-guzman-cpa', 'Mercedes Guzmán', '{"es":"Contadora pública","en":"Accountant"}', 'cpa', '{"es":"Contadora pública certificada (CPA) en PA","en":"PA Certified Public Accountant"}'),
      ('lcda-ines-cabrera', 'Inés Cabrera', '{"es":"Abogada","en":"Attorney"}', 'abogado', '{"es":"Abogada con licencia en PA","en":"Licensed PA attorney"}'),
      ('lopez-defensa-penal', 'Marcos López', '{"es":"Abogado","en":"Attorney"}', 'abogado', '{"es":"Abogado con licencia en PA","en":"Licensed PA attorney"}'),
      ('peguero-law', 'Andrés Peguero', '{"es":"Abogado","en":"Attorney"}', 'abogado', '{"es":"Abogado con licencia en PA","en":"Licensed PA attorney"}'),
      ('seguros-el-cibao', 'Yudelka Santos', '{"es":"Agente de seguros","en":"Insurance agent"}', 'agente', '{"es":"Agente con licencia de seguros en PA","en":"PA licensed insurance agent"}'),
      ('traducciones-ana-beltre', 'Ana Beltré', '{"es":"Traductora","en":"Translator"}', 'ata', '{"es":"Traductora certificada","en":"Certified translator"}'),
      ('hazleton-notary-tags', 'Ramón Vargas', '{"es":"Notario","en":"Notary"}', 'notario', '{"es":"Notario comisionado en PA","en":"PA commissioned notary"}'),
      ('hogar-propio-prestamos', 'Carolina Mejía', '{"es":"Originadora de préstamos","en":"Loan originator"}', 'nmls', '{"es":"Originadora con licencia NMLS","en":"NMLS licensed loan originator"}'),
      ('ventura-arquitectura', 'Diego Ventura', '{"es":"Arquitecto","en":"Architect"}', 'arq', '{"es":"Arquitecto con licencia en PA","en":"PA licensed architect"}'),
      ('ortega-consultoria', 'Patricia Ortega', '{"es":"Consultora","en":"Consultant"}', null, null),
      ('nunez-software', 'Rafael Núñez', '{"es":"Programador","en":"Developer"}', null, null),
      ('latino-web-studio', 'Karina Polanco', '{"es":"Diseñadora web","en":"Web designer"}', null, null),
      ('imprenta-quisqueya', 'Félix Tavárez', '{"es":"Diseño e impresión","en":"Design and print"}', null, null),
      ('solis-foto-video', 'Nelson Solís', '{"es":"Fotógrafo","en":"Photographer"}', null, null),
      ('rev-carmen-soto', 'Carmen Soto', '{"es":"Oficiante","en":"Officiant"}', null, null),
      ('agencia-progreso', 'Miguelina Reynoso', '{"es":"Recursos humanos","en":"Human resources"}', null, null)) v (id, nombre, rol, lic, titulo)
    join businesses b on b.id = v.id and b.is_demo and b.category_id = 'NEG-PRO'
   where not exists (select 1 from business_members x where x.business_id = v.id)
  loop
    insert into business_members (business_id, kind, display_name, role, status, show_on_page, panel_access, sort, same_as_business_hours, languages, takes_bookings)
      values (r.id, 'staff', r.nombre, r.rol::jsonb, 'active', true, '{}', 0, true, '{es,en}', true) returning id into m;
    if r.lic is not null then
      insert into licenses (business_id, city_id, member_id, kind, title, status, source, sort, checked_at, next_review, expires_on)
        values (r.id, r.city_id, m, r.lic, r.titulo::jsonb, 'valid', 'semilla', 10, now(), (now() + interval '3 months')::date, (now() + interval '1 year')::date);
    end if;
  end loop;
  -- Las que ya estaban sin su fecha: toda licencia verificada la lleva.
  update licenses l set expires_on = (now() + interval '1 year')::date, checked_at = clock_timestamp(), updated_at = now() from businesses b
   where b.id = l.business_id and b.is_demo and b.category_id = 'NEG-PRO' and l.source = 'semilla' and l.status = 'valid' and l.expires_on is null;
end $$;
commit;
