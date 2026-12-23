-- 0593 · 23 dic · Hogar H-1b (P4): las ayudas y rótulos de Configuración del carro dejan de nombrar un estado. Solo si el texto sigue como venía (where sobre el texto viejo).
-- compatible: cambia textos; ningún valor ni regla. Vuelta atrás: se edita en el mismo sitio. Repetible.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';
update config_keys set help = '{"es":"Cada cuánto se le recuerda. Cada estado pide lo suyo.","en":"How often to send the reminder. Each state has its own rule."}'
 where key = 'veh_int_insp_m' and help->>'es' = 'En Pennsylvania, una vez al año.' and help->>'en' = 'In Pennsylvania, once a year.';
update config_keys set label = '{"es":"Tope del cargo del dealer","en":"Dealer document fee cap"}'
 where key = 'dealer_doc_fee_cap_cents' and label->>'es' = 'Tope del cargo del dealer en PA' and label->>'en' = 'PA dealer document fee cap';
update platform_config set note = 'Tope del estado para el cargo del dealer (documentary fee con trámite electrónico). A VERIFICAR cada año con la junta de vehículos del estado.'
 where key = 'dealer_doc_fee_cap_cents' and note = 'Tope del cargo del dealer en PA (documentary fee con trámite electrónico). A VERIFICAR con el Board of Vehicles el valor del año.';
commit;
