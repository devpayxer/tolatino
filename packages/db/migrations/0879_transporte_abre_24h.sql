-- 23 dic · Transporte TR-2 (regla 10 de docs/diseno/plan/transporte-tr2-alta-catalogo.md) · «24/7» se cumple: es quien abre las 24 horas los siete días en su horario. Lo leen el filtro, lo que
-- hay en el negocio y la ficha (apps/web/lib/transporte.ts y trans-publico.ts). Solo lee; los filtros de cada negocio se ponen al día solos al mirar la categoría o al guardar su horario.
-- compatible: una función nueva; la app anterior no la llama.
-- Vuelta atrás: nada que deshacer.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

create or replace function abre_24h(p_biz text) returns boolean language sql stable as $$
  select count(*) filter (where open and ranges in ('[["00:00", "00:00"]]'::jsonb, '[["00:00", "24:00"]]'::jsonb)) = 7 from business_hours where business_id = p_biz and module = ''
$$;

select tolatino_privilegios();

commit;
