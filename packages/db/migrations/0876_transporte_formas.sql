-- 0876 · 23 dic · Transporte TR-2 (plan docs/diseno/plan/transporte-tr2-alta-catalogo.md, regla 2). Qué permiso pide cada forma de cobrar nueva de Transporte: precio fijo, por unidad,
--   por semana, por mes, visita y grúa. Todas son 'por_telefono' (se enseñan y se piden llamando: su reserva llega con su mandato) y, además, piden el permiso de lo que se lleva.
--   Un tipo sin fila para esa forma no la vende (sin_regla, como en 0870).
--
-- compatible: el check admite más formas y las filas son nuevas; la app anterior no guarda servicios con ellas.
-- Vuelta atrás: nada que deshacer; la app anterior no las usa.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

-- La forma la hace cumplir charge_kinds (0525), no una lista escrita aquí.
alter table transport_permits drop constraint if exists transport_permits_form_check;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'transport_permits_form_fk') then
    alter table transport_permits add constraint transport_permits_form_fk foreign key (form) references charge_kinds (key);
  end if;
end $$;

insert into transport_permits (kind, form, reach, license_class)
select t.kind, f.form, a.reach, c.clase
  from (values ('taxi', 'pasajeros'), ('air', 'pasajeros'), ('van', 'pasajeros'), ('emp', 'pasajeros'), ('med', 'pasajeros'), ('escolar', 'escolar'), ('mud', 'carga'), ('cdl', 'cdl'),
               ('courier', 'courier'), ('caja', 'caja'), ('grua', 'telefono'), ('renta', 'telefono')) t(kind, que)
  join (values ('fijo', array['taxi', 'air', 'van', 'emp', 'med', 'mud', 'cdl', 'courier', 'caja', 'grua', 'renta']), ('unid', array['taxi', 'air', 'van', 'emp', 'med', 'mud', 'cdl', 'courier', 'caja']),
               ('semana', array['taxi', 'air', 'van', 'emp', 'med', 'escolar']), ('mes', array['taxi', 'air', 'van', 'emp', 'med', 'escolar']), ('visita', array['mud']), ('grua', array['grua'])) f(form, tipos) on t.kind = any (f.tipos)
 cross join (values ('dentro'), ('entre'), ('fuera')) a(reach)
 cross join lateral unnest(case
    when t.que = 'pasajeros' and a.reach = 'dentro' then array['pasajeros_en_el_estado', 'por_telefono']
    when t.que = 'pasajeros' and a.reach = 'entre' then array['pasajeros_entre_estados', 'por_telefono']
    when t.que = 'escolar' and a.reach = 'dentro' then array['transporte_escolar', 'por_telefono']
    when t.que = 'carga' and a.reach = 'dentro' then array['carga_en_el_estado', 'por_telefono']
    when t.que = 'cdl' and a.reach = 'dentro' then array['carga_comercial', 'por_telefono']
    when t.que in ('carga', 'cdl', 'courier') and a.reach = 'entre' then array['carga_entre_estados', 'por_telefono']
    when t.que = 'courier' and a.reach = 'dentro' then array['por_telefono']
    when t.que = 'caja' then array['envio_al_extranjero', 'por_telefono']
    when t.que = 'telefono' and a.reach in ('dentro', 'entre') then array['por_telefono'] end) c(clase)
on conflict do nothing;

commit;
