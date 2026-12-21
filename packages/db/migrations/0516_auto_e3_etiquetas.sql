-- 0516 · 21 dic · Auto, mandato E (E-3, LAUNCH «Auto · mandato A (2)»): los rótulos de las etiquetas ASE, inspector autorizado de PA y trabaja con seguros los
-- escribe el Super Admin (Catálogo › Etiquetas de Auto, permiso cat:editar, con motivo y auditoría) y no el código. Una fila por etiqueta (lista cerrada);
-- ES y EN siempre. Nada se borra: se cambia el texto. Sin datos de personas.
-- compatible: tabla nueva con sus valores de hoy; la app anterior sigue con los textos fijos. Vuelta atrás: se ignora. Nada se borra.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

create table if not exists esp_etiquetas (
  clave      text primary key check (clave in ('ase', 'inspector_pa', 'seguro_choques')),
  es         text not null check (char_length(es) between 3 and 60),
  en         text not null check (char_length(en) between 3 and 60),
  updated_by uuid references users (id),
  updated_at timestamptz not null default now()
);
insert into esp_etiquetas (clave, es, en) values
  ('ase', 'Certificación ASE', 'ASE certification'),
  ('inspector_pa', 'Inspector autorizado de PA', 'PA authorized inspector'),
  ('seguro_choques', 'Trabaja con seguros', 'Works with insurance')
on conflict (clave) do nothing;

select tolatino_privilegios();
commit;
