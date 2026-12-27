-- Alta (IV) · «¿Tienes licencia del estado?» de Niños tiene tres respuestas y solo dos tenían dónde guardarse. «Sí» crea su licencia por verificar (licenses, status review) y
-- «No aplica» no guarda nada; «Está en trámite» se queda aquí: el dueño dice que la pidió y todavía no hay papel que revisar. No abre nada (recibir familias por la app sigue
-- pidiendo una licencia válida). Una licencia presentada manda siempre sobre esto (lib/ninos.ts).
begin;
alter table insc_settings add column if not exists license_pending boolean not null default false;
comment on column insc_settings.license_pending is 'Niños: el dueño dijo que su licencia del DHS está en trámite (no es una licencia ni abre nada).';
commit;
