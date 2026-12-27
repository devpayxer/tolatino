-- 0821 · 23 dic · Profesionales (decisión GK 4 del fundador; permisos) · Los servicios de abogado que estaban en control «normal» piden su licencia verificada.
--   · clase «inmigracion» (NEG-PRO-01): abogado con licencia o representante acreditado. Es práctica federal: una regla 'US' para los dos tipos, sirva el estado que sirva.
--   · clase «abogado» (NEG-PRO-04 a 13): abogado con licencia, por ESTADO. Una fila por estado con ciudades abiertas (hoy PA); un estado sin fila = no se ofrece.
--   · Esas licencias son de una PERSONA (licenses.member_id). license_rules.persona_basta dice en qué clases basta, para PUBLICAR, la del negocio o la de una persona activa de su equipo.
--     Es de la clase entera (una fila encendida la pone); falsa por defecto: todas las demás siguen pidiendo la del negocio. Quién atiende una cita lo contesta permiso_de_persona, que no cambia.
--   · Lo que ya tenía control (abogado o permiso) no se toca, y ninguna categoría se enciende. Sin licencia vigente, un sugerido de estos no sale ni se reserva.
-- compatible: una columna nueva con valor por defecto y filas de catálogo; la app anterior no la lee. Vuelta atrás: permiso_vigente con el cuerpo de la 0807 y, en service_templates,
--   control 'normal' con control_reason y license_need nulos donde license_need in ('inmigracion', 'abogado').
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

alter table license_rules add column if not exists persona_basta boolean not null default false;
comment on column license_rules.persona_basta is 'La licencia es de una persona: para publicar basta la de alguien activo del equipo (vale para toda la clase). Falsa: solo la del negocio.';

-- Los dos tipos ya se cargan con la semilla del catálogo (packages/db/seeds/licencias.sql), que corre DESPUÉS de las migraciones: aquí los mismos, para que la regla tenga a qué apuntar en una base nueva.
insert into license_kinds (key, category_id, title, can, cannot, issuer, registry_site, registry_url, number_label, sort) values
 ('abogado', 'NEG-PRO', '{"es":"Abogado con licencia","en":"Licensed attorney"}', '{"es":"Da consejo legal y te representa en corte y ante USCIS.","en":"Gives legal advice and represents you in court and before USCIS."}', null,
  '{"es":"Disciplinary Board · Corte Suprema de PA","en":"Disciplinary Board · PA Supreme Court"}', 'padisciplinaryboard.org', 'https://www.padisciplinaryboard.org/for-the-public/find-attorney', 'PA ID #', 1),
 ('acreditado', 'NEG-PRO', '{"es":"Representante acreditado (DOJ)","en":"Accredited representative (DOJ)"}', '{"es":"Puede aconsejarte y llenar formularios de inmigración. Trabaja en una organización reconocida.","en":"Can advise you and file immigration forms. Works at a recognized organization."}', '{"es":"Solo trabaja a través de su organización reconocida.","en":"Only works through its recognized organization."}',
  '{"es":"Departamento de Justicia (EOIR)","en":"Department of Justice (EOIR)"}', 'justice.gov/eoir', 'https://www.justice.gov/eoir/recognized-organizations-and-accredited-representatives-roster-state-and-city', 'DOJ #', 2)
on conflict (key) do nothing;
insert into license_rules (license_class, scope, kind, persona_basta)
select v.clase, v.ambito, v.tipo, true from (values ('inmigracion', 'US', 'abogado'), ('inmigracion', 'US', 'acreditado'), ('abogado', 'PA', 'abogado')) v(clase, ambito, tipo)
on conflict do nothing;

create or replace function permiso_vigente(p_business text, p_class text, p_at timestamptz default now(), p_state text default null) returns boolean language sql stable as $$
  select permiso_de_persona(p_business, p_class, null::uuid, p_at, p_state)
      or (exists (select 1 from license_rules r where r.license_class = p_class and r.status = 'on' and r.persona_basta)
          and exists (select 1 from business_members m where m.business_id = p_business and m.status = 'active'
                         and exists (select 1 from licenses l where l.business_id = p_business and l.member_id = m.id and l.status = 'valid' and licencia_vale(l.id, p_at))
                         and permiso_de_persona(p_business, p_class, m.id, p_at, p_state)))
$$;
comment on function permiso_vigente(text, text, timestamptz, text) is 'Si el negocio puede PUBLICAR lo que pide esa clase: la licencia del negocio o, solo en las clases con persona_basta, la de una persona activa de su equipo.';

update service_templates t set control = 'permiso', updated_at = now(),
       license_need = case when t.subcategory_id = 'NEG-PRO-01' then 'inmigracion' else 'abogado' end,
       control_reason = case when t.subcategory_id = 'NEG-PRO-01'
         then '{"es":"Un caso de inmigración solo lo puede llevar un abogado con licencia o un representante acreditado por el Departamento de Justicia.","en":"An immigration case can only be handled by a licensed attorney or a representative accredited by the Department of Justice."}'::jsonb
         else '{"es":"Dar consejo legal y representar a una persona solo lo puede hacer un abogado con licencia en ese estado.","en":"Only an attorney licensed in that state can give legal advice and represent someone."}'::jsonb end
 where t.control = 'normal' and t.subcategory_id in ('NEG-PRO-01', 'NEG-PRO-04', 'NEG-PRO-05', 'NEG-PRO-06', 'NEG-PRO-07', 'NEG-PRO-08', 'NEG-PRO-09', 'NEG-PRO-10', 'NEG-PRO-11', 'NEG-PRO-12', 'NEG-PRO-13');

commit;
