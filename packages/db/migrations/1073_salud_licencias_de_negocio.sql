-- Doctores · DO-2 (S9, IF): las licencias que son del NEGOCIO, no de una persona. Una farmacia, un laboratorio o una agencia no tenían dónde poner la suya: en Salud solo se
-- podían cargar las de cada profesional.
--   · license_kinds.holder: de quién es la licencia: «persona», «negocio» o «ambos» (las demás categorías, como hasta hoy). La de farmacia y la de dietista valen para los
--     dos: el permiso de los servicios de nutrición lo cumple la del negocio, y quien atiende lleva además la suya.
--   · Siete clases de Pennsylvania y sus reglas (license_rules, 0532): lo que pide permiso en el catálogo de Doctores sale solo con la suya verificada en PA; en un estado sin
--     regla no sale nada, hasta que el equipo la ponga en Super Admin › Permisos por estado.
-- Fuentes (23 dic 2026): Departamento de Salud de PA (cuidado en casa, salud en casa, laboratorios), Departamento de Envejecimiento (centros de día), registro de EMS y la búsqueda
-- de autoridades de la PUC. El enlace de hospicio lleva a la página general del departamento.
-- compatible: columna nueva con valor de fábrica y filas nuevas. Repetible. Vuelta atrás: license_rules a status 'off' y soltar la columna.
begin;
set local lock_timeout = '5s';
alter table license_kinds add column if not exists holder text not null default 'ambos' check (holder in ('persona', 'negocio', 'ambos'));
update license_kinds set holder = 'persona' where category_id = 'NEG-SALUD' and key not in ('rph', 'ldn') and holder = 'ambos';
insert into license_kinds (key, category_id, title, can, cannot, issuer, registry_site, registry_url, number_label, sort, holder) values
  ('pa_doh_cuidado_casa', 'NEG-SALUD', '{"es": "Agencia de cuidado en casa", "en": "Home care agency"}', '{"es": "Ayuda no médica en la casa del paciente.", "en": "Non-medical help in the patient''s home."}', null, '{"es": "Departamento de Salud de PA", "en": "PA Department of Health"}', 'pa.gov/health', 'https://www.pa.gov/agencies/health/facilities/out-patient-healthcare-facilities/home-care', 'Lic. #', 40, 'negocio'),
  ('pa_doh_salud_casa', 'NEG-SALUD', '{"es": "Agencia de salud en casa", "en": "Home health agency"}', '{"es": "Enfermería y terapia en la casa del paciente.", "en": "Nursing and therapy in the patient''s home."}', null, '{"es": "Departamento de Salud de PA", "en": "PA Department of Health"}', 'pa.gov/health', 'https://www.pa.gov/agencies/health/facilities/out-patient-healthcare-facilities/home-health', 'Lic. #', 41, 'negocio'),
  ('pa_doh_hospicio', 'NEG-SALUD', '{"es": "Agencia de hospicio", "en": "Hospice agency"}', '{"es": "Cuidado al final de la vida, en la casa o en un centro.", "en": "End-of-life care, at home or in a facility."}', null, '{"es": "Departamento de Salud de PA", "en": "PA Department of Health"}', 'pa.gov/health', 'https://www.pa.gov/agencies/health/facilities', 'Lic. #', 42, 'negocio'),
  ('pa_aging_centro_dia', 'NEG-SALUD', '{"es": "Centro de día para adultos mayores", "en": "Older adult daily living center"}', '{"es": "Cuidado de día para adultos mayores en su centro.", "en": "Daytime care for older adults at the center."}', null, '{"es": "Departamento de Envejecimiento de PA", "en": "PA Department of Aging"}', 'aging.pa.gov', 'https://www.aging.pa.gov/local-resources/adult-day-centers/Pages/default.aspx', 'Lic. #', 43, 'negocio'),
  ('pa_puc_paratransito', 'NEG-SALUD', '{"es": "Transporte de pasajeros con reserva (PUC)", "en": "Paratransit authority (PUC)"}', '{"es": "Llevar pasajeros a sus citas con reserva. No es una ambulancia.", "en": "Take passengers to their appointments by reservation. It is not an ambulance."}', null, '{"es": "Comisión de Servicios Públicos de PA (PUC)", "en": "PA Public Utility Commission (PUC)"}', 'puc.pa.gov', 'https://www.puc.pa.gov/search/utility-authority-search/', 'PUC A-', 44, 'negocio'),
  ('pa_doh_ems', 'NEG-SALUD', '{"es": "Agencia de ambulancia (EMS)", "en": "Ambulance agency (EMS)"}', '{"es": "Trasladar pacientes en camilla o ambulancia.", "en": "Move patients by stretcher or ambulance."}', null, '{"es": "Oficina de Servicios Médicos de Emergencia de PA", "en": "PA Bureau of Emergency Medical Services"}', 'ems.health.pa.gov', 'https://ems.health.pa.gov/registry/Search/AgencyPublicSearch.aspx', 'Lic. #', 45, 'negocio'),
  ('pa_doh_laboratorio', 'NEG-SALUD', '{"es": "Laboratorio clínico", "en": "Clinical laboratory"}', '{"es": "Hacer análisis de laboratorio.", "en": "Run laboratory tests."}', null, '{"es": "Oficina de Laboratorios de PA", "en": "PA Bureau of Laboratories"}', 'pa.gov/health', 'https://www.pa.gov/agencies/health/healthcare-and-public-health-professionals/laboratories', 'Lic. #', 46, 'negocio')
on conflict (key) do nothing;
insert into license_rules (license_class, scope, kind) values
  ('licencia_agencia_cuidado_casa', 'PA', 'pa_doh_cuidado_casa'),
  ('licencia_agencia_salud_casa', 'PA', 'pa_doh_salud_casa'),
  ('licencia_cuidado_adultos_mayores', 'PA', 'pa_doh_cuidado_casa'),
  ('licencia_cuidado_adultos_mayores', 'PA', 'pa_aging_centro_dia'),
  ('licencia_hospicio', 'PA', 'pa_doh_hospicio'),
  ('licencia_transporte_medico', 'PA', 'pa_puc_paratransito'),
  ('licencia_ambulancia', 'PA', 'pa_doh_ems'),
  ('licencia_dietista', 'PA', 'ldn')
on conflict do nothing;
commit;
