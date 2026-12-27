-- 1080 · 24 dic · Doctores (DO-3): «No llegó» en un consultorio.
--   · health_settings.call_after_noshow: el consultorio puede pedir que llame, para su próxima cita, quien no llegó a varias. Apagado de fábrica; vale solo en ese consultorio.
--   · sp_nollego_veces y sp_nollego_meses: cuántas veces y cuánto se guarda la marca (la ayuda promete 6 meses: Configuración solo lo puede acortar).
-- La marca vive solo en la cita (status_detail): ni la línea de tiempo ni la auditoría, que no se borran, la dicen; el barrido de citas la quita (lib/citas-flujo.ts, olvidarNoLlego).
-- compatible: columna nueva con valor de fábrica y claves nuevas; la app anterior no las usa. Vuelta atrás: se puede dejar puesta.
begin;
set local lock_timeout = '5s';

alter table health_settings add column if not exists call_after_noshow boolean not null default false;

insert into config_keys (key, min, max, def, unit, section, label, help, sort) values
  ('sp_nollego_veces', 2, 10, 3, '{"es":"veces","en":"times"}', 'salud_pro', '{"es":"Doctores · faltas para que el consultorio pida una llamada","en":"Doctors · no-shows before a clinic can ask for a call"}',
    '{"es":"Cuántas veces no llegó una persona al mismo consultorio para que este pueda pedirle que llame. Solo si el consultorio lo encendió.","en":"How many times a person missed a visit at the same clinic before it can ask them to call. Only if the clinic turned it on."}', 46),
  ('sp_nollego_meses', 1, 6, 6, '{"es":"meses","en":"months"}', 'salud_pro', '{"es":"Doctores · cuánto se guarda un «No llegó»","en":"Doctors · how long a no-show is kept"}',
    '{"es":"Pasado este plazo la marca se borra y deja de contar.","en":"After this time the mark is erased and stops counting."}', 47)
on conflict (key) do nothing;

commit;
