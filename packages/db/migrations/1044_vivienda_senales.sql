-- 1044 · 23 dic · Bienes Raíces, Br-2 (docs/diseno/plan/bienes-raices-completa.md §5, regla 4) · Motivos cerrados al rechazar o cancelar una visita, y la señal de rechazo repetido.
--   · Dos números de Configuración: desde cuántas y desde qué parte de sus solicitudes un negocio de Bienes Raíces va a revisión (lib/vivienda-senales.ts).
--   · La nota libre de las visitas de Bienes Raíces que quedaba guardada se vacía: el negocio deja de verla y ya no se pide.
--
-- compatible: dos filas nuevas y un dato que la app anterior ya sabe leer vacío.
-- Vuelta atrás: nada que deshacer (la nota se borraba sola a los 30 días). Repetible.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

insert into config_keys (key, min, max, def, unit, section, label, help, sort) values
  ('vivienda_senal_min', 3, 50, 5, '{"es":"solicitudes","en":"requests"}', 'fe_inm_autos', '{"es":"Vivienda justa · rechazos para mirar a un negocio","en":"Fair housing · refusals before we look at a business"}',
    '{"es":"En 30 días: «no puedo ese día», solicitudes que dejó vencer y «No vino», juntas. Tiene que cumplirse también la parte de abajo.","en":"In 30 days: “I can’t that day,” requests left to expire and “No-show,” together. The share below must be met too."}', 62),
  ('vivienda_senal_pct', 20, 100, 50, '{"es":"%","en":"%"}', 'fe_inm_autos', '{"es":"Vivienda justa · qué parte de sus solicitudes","en":"Fair housing · what share of its requests"}',
    '{"es":"De todas las visitas que le pidieron en 30 días. Solo abre un caso para que una persona lo mire; no castiga solo.","en":"Of all the visits requested in 30 days. It only opens a case for a person to look at; it never penalizes on its own."}', 63)
on conflict (key) do nothing;

update operations set customer_note = null, updated_at = now() where kind = 'visit' and customer_note is not null and details->>'rubro' = 'inm';
commit;
